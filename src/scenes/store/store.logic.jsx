import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { hasPermission, isAdminOrSuper, isSuperAdmin } from "../../utils/auth";
import { formatDate } from "../../utils/dateFormat";
import { notifyStoreChanged } from "../../utils/eventbus";
import { fetchOwedList, owedByPart, partKey, canRecordTransfers } from "../supply/supply.owed";
import { API_BASE, api, downloadFile, fetchCategories, fetchSettings, qs } from "./storeApi";
import { emptyLine, MAX_LINES } from "./ConsumableLines";

const authHeaders = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${localStorage.getItem("token")}`,
});

const safeJson = async (res) => {
  const body = await res.text();
  try { return JSON.parse(body); } catch {
    console.error("[store] Non-JSON response from server:", body.slice(0, 300));
    return { message: "Server returned an unexpected response. Check the backend console." };
  }
};

/*
 * Store data model: StoreItem is the stable catalog identity; owner-specific
 * balances live in StockAllocation. Every quantity change is a StockMovement.
 * The list, search, paging and summary cards are computed by the server
 * (GET /store/list) so they always cover every matching record, not only the
 * rows on screen (FSR-STO-012/013/014). Machine types come from the server too
 * (FSR-STO-028); nothing about them is hard-coded here any more.
 * See docs/FSR-STO-update-traceability.md for the requirement-to-implementation map.
 */

export const PAGE_SIZES = [10, 25, 50, 100];
export const ALL_TAB = "all";
const emptyForm = (machine = "") => ({
  itemType: "", stockCode: "", partNumber: "", machinePart: "", machine,
  classification: "", // FSR-STO-057: the user must choose; there is no default
  quantity: "", clientId: "", assignMachineId: "", assignQuantity: "1",
});

export const useStorePage = () => {
  // ---- permission flags (the server is the authority; these only shape the UI) --
  const canAddPart = hasPermission("store");
  const canImport = hasPermission("store:import");          // FSR-STO-020: explicit grant (Super Admin implicit)
  const canEditMetadata = hasPermission("store");
  const canDelete = isSuperAdmin();
  const canExport = isAdminOrSuper() || hasPermission("store:export"); // FSR-STO-017
  const canAssign = hasPermission("store");                 // FSR-STO-067
  const isSuper = isSuperAdmin();

  // ---- server data ------------------------------------------------------------
  const [categories, setCategories] = useState([]);            // machine master data
  const [settings, setSettings] = useState({ partLowStockThreshold: 2, consumableLowStockThreshold: 10 });
  const [items, setItems] = useState([]);                      // every row, for the stock-operations panel
  const [list, setList] = useState({ rows: [], total: 0, page: 1, pageSize: 25, rangeStart: 0, rangeEnd: 0, summary: null });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // ---- query state (tab + search + filters + paging) --------------------------
  const [activeTab, setActiveTab] = useState(ALL_TAB);         // category name, or "all"
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [itemTypeFilter, setItemTypeFilter] = useState("");
  const [classificationFilter, setClassificationFilter] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [owedOnly, setOwedOnly] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [paging, setPaging] = useState({ page: 1, pageSize: 25 });
  const [sort, setSort] = useState({ field: "createdAt", dir: "desc" });

  const [formOpen, setFormOpen] = useState(false);
  const [serialPreview, setSerialPreview] = useState({ value: "", loading: false, error: "" });
  const [successMsg, setSuccessMsg] = useState("");
  const [owed, setOwed] = useState([]);
  const [clients, setClients] = useState([]);
  const [settleDialog, setSettleDialog] = useState({ open: false, item: null });
  const canSettle = canRecordTransfers();
  const [submitting, setSubmitting] = useState(false);
  const [savingMetadata, setSavingMetadata] = useState(false);
  const EMPTY_META = { open: false, itemId: "", itemType: "Part", stockCode: "", description: "", partNumber: "", classification: "", pendingReview: false };
  const [metadataDialog, setMetadataDialog] = useState(EMPTY_META);
  const [confirmDialog, setConfirmDialog] = useState({ open: false, title: "", message: "" });
  const confirmDialogAction = useRef(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [consumableLines, setConsumableLines] = useState([]);
  const [importOpen, setImportOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [detailsId, setDetailsId] = useState("");
  const flash = (msg, ms = 3500) => { setSuccessMsg(msg); setTimeout(() => setSuccessMsg(""), ms); };

  const [errorDialog, setErrorDialog] = useState({ open: false, title: "", message: "" });
  const closeErrorDialog = () => setErrorDialog({ open: false, title: "", message: "" });
  const showErrorDialog = (title, message) => setErrorDialog({ open: true, title, message });
  const setFormErrorOrAlert = (msg) => showErrorDialog("Unable to register stock", msg);

  const activeCategories = useMemo(() => categories.filter((c) => c.isActive), [categories]);
  const isAllTab = activeTab === ALL_TAB;
  const currentMachineType = isAllTab ? null : activeTab;

  // ---- loaders ------------------------------------------------------------------
  const loadCategories = useCallback(async () => {
    try { const c = await fetchCategories(); setCategories(c); return c; } catch (e) { console.warn("[store] machine types:", e.message); return []; }
  }, []);
  const loadSettings = useCallback(async () => { try { setSettings(await fetchSettings()); } catch (e) { console.warn("[store] settings:", e.message); } }, []);
  const fetchAllItems = useCallback(async () => {
    try { const res = await fetch(`${API_BASE}/store`, { headers: authHeaders() }); if (res.ok) setItems(await res.json()); } catch { /* the grid still works */ }
  }, []);

  const queryParams = useMemo(() => ({
    tab: activeTab === ALL_TAB ? "" : activeTab, q: debouncedSearch, itemType: itemTypeFilter, classification: classificationFilter,
    lowStock: lowStockOnly, owedOnly, status: showArchived ? "archived" : "", sort: sort.field, dir: sort.dir,
  }), [activeTab, debouncedSearch, itemTypeFilter, classificationFilter, lowStockOnly, owedOnly, showArchived, sort]);

  const fetchRows = useCallback(async () => {
    setLoading(true); setLoadError("");
    try {
      const data = await api(`/store/list${qs({ ...queryParams, page: paging.page, pageSize: paging.pageSize })}`);
      setList(data);
      if (data.page !== paging.page) setPaging((p) => ({ ...p, page: data.page })); // the server clamps an out-of-range page
    } catch (err) { setLoadError(err.message); } finally { setLoading(false); }
  }, [queryParams, paging.page, paging.pageSize]);

  const reloadItems = useCallback(async () => { await Promise.all([fetchRows(), fetchAllItems()]); }, [fetchRows, fetchAllItems]);

  const fetchOwed = async () => {
    try { setOwed(await fetchOwedList()); } catch (err) { console.warn("[store] could not load owed stock:", err.message); setOwed([]); }
  };
  const fetchClients = async () => {
    try {
      const res = await fetch(`${API_BASE}/clients`, { headers: authHeaders() });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.message || "Failed to load clients.");
      setClients((Array.isArray(data) ? data : []).filter((c) => c.isActive !== false).map((c) => ({ ...c, id: c._id ?? c.id })));
    } catch (err) { console.warn("[store] could not load clients:", err.message); }
  };

  useEffect(() => { loadCategories(); loadSettings(); fetchAllItems(); fetchOwed(); fetchClients(); /* eslint-disable-next-line */ }, []);
  useEffect(() => { const t = setTimeout(() => setDebouncedSearch(search.trim()), 250); return () => clearTimeout(t); }, [search]);
  useEffect(() => { setPaging((p) => (p.page === 1 ? p : { ...p, page: 1 })); }, [queryParams]); // any filter change starts at page 1
  useEffect(() => { fetchRows(); }, [fetchRows]);
  useEffect(() => { // new machine type for the form follows the selected tab
    if (!isAllTab) setForm((f) => ({ ...f, machine: activeTab }));
    else if (!form.machine && activeCategories[0]) setForm((f) => ({ ...f, machine: activeCategories[0].name }));
    // eslint-disable-next-line
  }, [activeTab, activeCategories]);

  // FSR-STO-041/042/043: preview only; the server issues the serial on save. Provisional.
  useEffect(() => {
    if (!formOpen || !form.machine) return;
    let cancelled = false;
    setSerialPreview((prev) => ({ ...prev, loading: true, error: "" }));
    api(`/store/next-serial?machine=${encodeURIComponent(form.machine)}`)
      .then((data) => { if (!cancelled) setSerialPreview({ value: data.serial || "", loading: false, error: "" }); })
      .catch((err) => { if (!cancelled) setSerialPreview({ value: "", loading: false, error: err.message }); });
    return () => { cancelled = true; };
  }, [formOpen, form.machine]);

  const openFormIfAuthorised = () => {
    if (!canAddPart) { showErrorDialog("Access Denied", "You don't have permission to register stock items. Ask an administrator to grant you Store access."); return; }
    setFormOpen(true);
  };

  const handleTabChange = (_, value) => { setActiveTab(value); setSearch(""); };

  // ---- add form ------------------------------------------------------------------
  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({
      ...prev, [name]: value,
      ...(name === "itemType" && value === "Consumable" ? { partNumber: "", classification: "", assignMachineId: "" } : {}), // FSR-STO-060 / 066
      ...(name === "itemType" && value !== "Part" ? {} : {}),
      ...(name === "clientId" || name === "machine" ? { assignMachineId: "" } : {}),
    }));
    if (name === "itemType" && value !== "Part") setConsumableLines([]);
  };

  // Machines this part may be assigned to: the owner's, of the same type, not "not in use" (the server re-checks).
  const owner = clients.find((c) => String(c.id) === String(form.clientId));
  const assignableMachines = useMemo(() => (owner?.machines ?? []).filter((m) =>
    String(m.machine ?? "").toLowerCase() === String(form.machine ?? "").toLowerCase() &&
    !["not in use", "inactive", "decommissioned", "retired"].includes(String(m.usageStatus ?? "").toLowerCase())), [owner, form.machine]);

  const handleAdd = async () => {
    if (!canAddPart) { showErrorDialog("Access Denied", "You don't have permission to register stock items. Ask an administrator to grant you Store access."); return; }
    const { itemType, stockCode, partNumber, machinePart, machine, classification, quantity } = form;
    if (!itemType || !stockCode.trim() || !machinePart.trim() || !machine || quantity === "") { setFormErrorOrAlert("Item type, stock code, description, machine type and opening quantity are required."); return; }
    if (stockCode.trim().length < 3 || stockCode.trim().length > 100) { setFormErrorOrAlert("Stock code must be 3 to 100 characters."); return; }
    if (machinePart.trim().length < 3 || machinePart.trim().length > 500) { setFormErrorOrAlert("Description must be 3 to 500 characters."); return; }
    if (itemType === "Part" && !["Main", "Spare"].includes(classification)) { setFormErrorOrAlert("Choose Main or Spare."); return; }
    if (!/^\d+$/.test(String(quantity).trim())) { setFormErrorOrAlert("Opening quantity must be a whole number of 0 or more."); return; }
    if (itemType === "Consumable" && partNumber.trim()) { setFormErrorOrAlert("Consumables cannot have a manufacturer part number."); return; }
    for (const [i, l] of consumableLines.entries()) {
      if (l.stockCode.trim().length < 3 || l.description.trim().length < 3 || !/^\d+$/.test(String(l.quantity).trim())) { setFormErrorOrAlert(`Consumable line ${i + 1}: stock code and description need at least 3 characters and quantity must be a whole number.`); return; }
    }
    setSubmitting(true);
    try {
      const data = await api("/store", { method: "POST", body: {
        itemType, stockCode: stockCode.trim(),
        ...(itemType === "Part" && partNumber.trim() ? { manufacturerPartNumber: partNumber.trim() } : {}),
        description: machinePart.trim(), machine,
        ...(itemType === "Part" ? { classification } : {}),
        openingQuantity: Number(quantity), ownerId: form.clientId || undefined,
        ...(itemType === "Part" && form.assignMachineId ? { assignment: { machineId: form.assignMachineId, quantity: Number(form.assignQuantity || 1) } } : {}),
        ...(itemType === "Part" && consumableLines.length ? { consumables: consumableLines.map((l) => ({ stockCode: l.stockCode.trim(), description: l.description.trim(), quantity: Number(l.quantity) })) } : {}),
      } });
      notifyStoreChanged();
      await reloadItems();
      setForm(emptyForm(machine)); setConsumableLines([]); setFormOpen(false);
      // FSR-STO-043: show the serial that was actually issued, and say so if another record took the previewed one.
      const previewed = serialPreview.value;
      const issued = data.serialNumber;
      const drift = previewed && issued && previewed !== issued ? ` The previewed serial ${previewed} had already been issued to someone else.` : "";
      flash(`${data.consumables?.length ? `Part and ${data.consumables.length} consumable line(s) registered.` : "Stock item added to inventory."} Serial issued: ${issued}.${drift}`, 8000);
    } catch (err) { setFormErrorOrAlert(err.message); } finally { setSubmitting(false); }
  };

  const addLine = () => setConsumableLines((l) => (l.length < MAX_LINES ? [...l, emptyLine()] : l));

  // ---- metadata editing ----------------------------------------------------------
  const openMetadataEditor = (row) => {
    if (!canEditMetadata) { showErrorDialog("Access Denied", "You do not have permission to edit stock item metadata."); return; }
    setMetadataDialog({ open: true, itemId: row.itemId ?? row._id, itemType: row.itemType || "Part", stockCode: row.stockCode || "",
      description: row.machinePart || row.description || "", partNumber: row.partNumber || row.manufacturerPartNumber || "",
      classification: row.classification || "", pendingReview: row.classificationStatus === "pending_review" });
  };
  const changeMetadata = (field, value) => setMetadataDialog((c) => ({ ...c, [field]: value }));
  const closeMetadataEditor = () => { if (!savingMetadata) setMetadataDialog(EMPTY_META); };
  const saveMetadata = async () => {
    if (!canEditMetadata || !metadataDialog.itemId) return;
    const m = metadataDialog;
    if (m.stockCode.trim().length < 3 || m.description.trim().length < 3) { showErrorDialog("Check item metadata", "Stock code and description must be at least 3 characters."); return; }
    if (m.itemType === "Part" && !m.pendingReview && !["Main", "Spare"].includes(m.classification)) { showErrorDialog("Check item metadata", "Choose Main or Spare."); return; }
    setSavingMetadata(true);
    try {
      await api(`/store/${m.itemId}`, { method: "PATCH", body: {
        stockCode: m.stockCode.trim(), description: m.description.trim(),
        ...(m.itemType === "Part" ? { manufacturerPartNumber: m.partNumber.trim(), ...(m.pendingReview ? {} : { classification: m.classification }) } : {}),
      } });
      await reloadItems(); notifyStoreChanged(); setMetadataDialog(EMPTY_META);
      flash("Stock item details updated. The change was added to item history.");
    } catch (err) { showErrorDialog("Unable to save changes", err.message); } finally { setSavingMetadata(false); }
  };

  // ---- delete --------------------------------------------------------------------
  const handleDelete = (id) => {
    if (!canDelete) { showErrorDialog("Access Denied", "Only Super Admins can delete unused stock items. Contact your Super Admin if you need this action performed."); return; }
    setConfirmDialog({ open: true, title: "Delete part?", message: "Delete this stock item? Permanent deletion is only possible when it has no stock, supply, request, or audit history. Otherwise archive it from the details screen." });
    confirmDialogAction.current = async () => {
      try { await api(`/store/${id}`, { method: "DELETE" }); await reloadItems(); notifyStoreChanged(); flash("Stock item deleted."); }
      catch (err) { showErrorDialog("Unable to delete stock item", err.message); }
    };
  };
  const closeConfirmDialog = () => { if (confirmBusy) return; setConfirmDialog({ open: false, title: "", message: "" }); confirmDialogAction.current = null; };
  const submitConfirmDialog = async () => {
    if (confirmBusy || !confirmDialogAction.current) return;
    setConfirmBusy(true);
    try { await confirmDialogAction.current(); } finally { setConfirmBusy(false); setConfirmDialog({ open: false, title: "", message: "" }); confirmDialogAction.current = null; }
  };

  // ---- owed stock: lookup + settle flow ---------------------------------------
  const owedMap = useMemo(() => owedByPart(owed), [owed]);
  const totalOwed = useMemo(() => owed.reduce((sum, o) => sum + (Number(o.owed) || 0), 0), [owed]);

  // FSR-STO-025 / SUP-011: open the same obligation-based request dialog as Supply.
  // A registration or receipt is never implicitly treated as a repayment.
  const openSettle = (serialNumber, description, clientId = null, machineAssignment = undefined) => {
    if (!canSettle || !serialNumber) return;
    setSettleDialog({ open: true, item: {
      serialNumber, goodsSupplied: description,
      ...(clientId ? { client: { id: clientId }, allowAnyMachine: machineAssignment === undefined } : {}),
      ...(machineAssignment !== undefined ? { machineAssignment } : {}),
    } });
  };
  const closeSettle = () => setSettleDialog({ open: false, item: null });
  const onRepaymentSubmitted = (message) => {
    flash(message || "Repayment requested. Stock changes only after independent approval.");
  };

  // ---- rows: the server's page + owed information -------------------------------
  const rows = useMemo(() => list.rows.map((item) => {
    const ids=new Set((item.allocations??[item]).map(a=>a.allocationId).filter(Boolean).map(String));
    const entries=owed.filter(o=>ids.has(String(o.sourceAllocation)));
    const owedQty=item.owedQty??entries.reduce((n,o)=>n+(Number(o.owed)||0),0);
    return {...item,id:item.allocationId??item._id,updatedAtDisplay:formatDate(item.updatedAt),owedQty,owedEntries:entries.map(o=>({companyName:o.client?.companyName,owed:o.owed})),freeQty:item.quantity};
  }), [list.rows, owed]);

  // FSR-STO-014: cards come from the server and cover every matching record, split by item type.
  const summary = list.summary ?? { Part: {}, Consumable: {}, total: {} };

  // ---- export: server-side, every matching row on every page, permission-checked and logged
  const handleExport = async () => {
    if (!canExport) { showErrorDialog("Access Denied", "You do not have permission to export Store records. Ask a Super Admin to grant Store export."); return; }
    if (list.total === 0) { showErrorDialog("No records to export", "There's nothing to export with the current filters."); return; }
    try { await downloadFile(`/store/export${qs({ ...queryParams, sort: sort.field })}`, "store-inventory.csv"); }
    catch (err) { showErrorDialog("Export failed", err.message); }
  };

  // ---- import: the dialog owns its own flow (preview -> confirm) -----------------------
  const openImportIfAuthorised = () => {
    if (!canImport) { showErrorDialog("Access Denied", "You need the Store import permission. Ask a Super Admin to grant it."); return; }
    setImportOpen(true);
  };
  const closeImport = async (imported) => {
    setImportOpen(false);
    if (imported) { await reloadItems(); notifyStoreChanged(); fetchOwed(); flash("Import finished."); }
  };

  const toggleLowStockOnly = () => setLowStockOnly((v) => !v);
  const clearLowStockOnly = () => setLowStockOnly(false);
  const toggleOwedOnly = () => setOwedOnly((v) => !v);
  const clearOwedOnly = () => setOwedOnly(false);

  return {
    clients, items, reloadItems, rows, list, summary, isAllTab, currentMachineType, loading, loadError,
    categories, activeCategories, settings, loadCategories, loadSettings,
    activeTab, handleTabChange,
    paging, setPaging, sort, setSort,
    itemTypeFilter, setItemTypeFilter, classificationFilter, setClassificationFilter, showArchived, setShowArchived,
    formOpen, setFormOpen, openFormIfAuthorised, form, serialPreview, submitting, handleFormChange, handleAdd,
    consumableLines, setConsumableLines, addLine, assignableMachines,
    handleDelete, openMetadataEditor, metadataDialog, changeMetadata, closeMetadataEditor, saveMetadata, savingMetadata,
    search, setSearch,
    owedOnly, toggleOwedOnly, clearOwedOnly, totalOwed, canSettle, openSettle, settleDialog, closeSettle, onRepaymentSubmitted,
    lowStockOnly, toggleLowStockOnly, clearLowStockOnly,
    confirmDialog, confirmBusy, closeConfirmDialog, submitConfirmDialog,
    handleExport,
    importOpen, openImportIfAuthorised, closeImport,
    adminOpen, setAdminOpen, detailsId, setDetailsId,
    successMsg, errorDialog, closeErrorDialog,
    canAddPart, canImport, canEditMetadata, canDelete, canExport, canAssign, isSuper,
  };
};
