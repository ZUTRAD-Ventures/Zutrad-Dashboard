import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { hasPermission, isAdminOrSuper, isSuperAdmin } from "../../utils/auth";
import { formatDate } from "../../utils/dateFormat";
import { notifyStoreChanged } from "../../utils/eventbus";
import { fetchOwedList, repayOwed, owedByPart, partKey, canRecordTransfers } from "../supply/supply.owed";
import { API_BASE, api, downloadFile, fetchCategories, fetchSettings, qs } from "./storeApi";
import { emptyLine, MAX_LINES } from "./ConsumableLines";
import { parseStoreFile, downloadStoreTemplate } from "./store.excel";
import { fetchOwedList, owedByPart, partKey, canRecordTransfers } from "../supply/supply.owed";

const API_BASE = process.env.REACT_APP_API_BASE || "http://localhost:5000";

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
  const [settleDialog, setSettleDialog] = useState({ open: false, partNumber: "", description: "", restocked: null, options: [], error: "" });
  const [settling, setSettling] = useState(false);
  // settleDialog.options: [{ clientId, companyName, owed, quantity (string) }]
  const [settleDialog, setSettleDialog] = useState({
    open: false, partNumber: "", description: "", restocked: null, options: [], error: "",
  });
  const [settling] = useState(false);
  const canSettle = canRecordTransfers();
  const [submitting, setSubmitting] = useState(false);
  const [savingMetadata, setSavingMetadata] = useState(false);
  const EMPTY_META = { open: false, itemId: "", itemType: "Part", stockCode: "", description: "", partNumber: "", classification: "", pendingReview: false };
  const [metadataDialog, setMetadataDialog] = useState(EMPTY_META);
  const [confirmDialog, setConfirmDialog] = useState({ open: false, title: "", message: "" });
  const confirmDialogAction = useRef(null);
  const [form, setForm] = useState(emptyForm());
  const [consumableLines, setConsumableLines] = useState([]);
  const [importOpen, setImportOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [detailsId, setDetailsId] = useState("");
  const flash = (msg, ms = 3500) => { setSuccessMsg(msg); setTimeout(() => setSuccessMsg(""), ms); };

  const [form, setForm] = useState({
    itemType: "part",
    serialNumber: "",
    partNumber: "",
    machinePart: "",
    machine: MACHINE_TYPES[0],
    quantity: "",
    clientId: "", // optional: the client this part belongs to
  });

  // ---- error / access-denied dialog ------------------------------------------
  // Mirrors the pattern used on the Client Machines page: forms/buttons stay
  // visible to everyone, but opening/submitting them when unauthorized pops
  // this dialog instead of silently hiding the control.
  const [errorDialog, setErrorDialog] = useState({ open: false, title: "", message: "" });
  const closeErrorDialog = () => setErrorDialog({ open: false, title: "", message: "" });
  const showErrorDialog = (title, message) => setErrorDialog({ open: true, title, message });
  const setFormErrorOrAlert = (msg) => alert(msg);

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
      if (Number(quantity) > 0) offerSettle(data.serialNumber, data.machinePart, Number(quantity));
      setForm(emptyForm(machine)); setConsumableLines([]); setFormOpen(false);
      // FSR-STO-043: show the serial that was actually issued, and say so if another record took the previewed one.
      const previewed = serialPreview.value;
      const issued = data.serialNumber;
      const drift = previewed && issued && previewed !== issued ? ` The previewed serial ${previewed} had already been issued to someone else.` : "";
      flash(`${data.consumables?.length ? `Part and ${data.consumables.length} consumable line(s) registered.` : "Stock item added to inventory."} Serial issued: ${issued}.${drift}`, 8000);
    } catch (err) { setFormErrorOrAlert(err.message); } finally { setSubmitting(false); }

    const { itemType, serialNumber, partNumber, machinePart, machine, quantity } = form;
    const needsPartNumber = itemType !== "consumable";
    if (!serialNumber || (needsPartNumber && !partNumber) || !machinePart || !machine || quantity === "") {
      setFormErrorOrAlert("All fields are required.");
      return;
    }
    const qtyNum = Number(quantity);
    if (Number.isNaN(qtyNum) || qtyNum < 0) {
      setFormErrorOrAlert("Quantity must be a number that is 0 or greater.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/store`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          itemType,
          serialNumber,
          partNumber: needsPartNumber ? partNumber : "",
          machinePart,
          machine,
          quantity: qtyNum,
          clientId: form.clientId || undefined,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.message || "Failed to add part.");

      setItems((prev) => [data, ...prev]);
      notifyStoreChanged();
      if (qtyNum > 0) offerSettle(data.serialNumber, data.machinePart, qtyNum);
      setForm({
        itemType,
        serialNumber: "",
        partNumber: "",
        machinePart: "",
        machine: MACHINE_TYPES[activeTab] ?? MACHINE_TYPES[0],
        quantity: "",
        clientId: "",
      });
      setFormOpen(false);
      setSuccessMsg("Part added to inventory.");
      setTimeout(() => setSuccessMsg(""), 3000);
    } catch (err) {
      setFormErrorOrAlert(err.message);
    } finally {
      setSubmitting(false);
    }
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
    if (m.stockCode.trim().length < 3 || m.description.trim().length < 3) { alert("Stock code and description must be at least 3 characters."); return; }
    if (m.itemType === "Part" && !m.pendingReview && !["Main", "Spare"].includes(m.classification)) { alert("Choose Main or Spare."); return; }
    setSavingMetadata(true);
    try {
      await api(`/store/${m.itemId}`, { method: "PATCH", body: {
        stockCode: m.stockCode.trim(), description: m.description.trim(),
        ...(m.itemType === "Part" ? { manufacturerPartNumber: m.partNumber.trim(), ...(m.pendingReview ? {} : { classification: m.classification }) } : {}),
      } });
      await reloadItems(); notifyStoreChanged(); setMetadataDialog(EMPTY_META);
      flash("Stock item details updated. The change was added to item history.");
    } catch (err) { alert(err.message); } finally { setSavingMetadata(false); }
      const res = await fetch(`${API_BASE}/store/${id}/quantity`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify({ delta }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.message || "Failed to update quantity.");
      setItems((prev) => prev.map((item) => (item._id === id ? data : item)));
      notifyStoreChanged();
      // Stock went UP for a part we owe clients → ask if it's the replacement
      if (delta > 0) offerSettle(data.serialNumber, data.machinePart, delta);
    } catch (err) {
      setItems(prevItems); // rollback
      alert(err.message);
    }
  };

  // ---- delete --------------------------------------------------------------------
  const handleDelete = (id) => {
    if (!canDelete) { showErrorDialog("Access Denied", "Only Super Admins can delete unused stock items. Contact your Super Admin if you need this action performed."); return; }
    setConfirmDialog({ open: true, title: "Delete part?", message: "Delete this stock item? Permanent deletion is only possible when it has no stock, supply, request, or audit history. Otherwise archive it from the details screen." });
    confirmDialogAction.current = async () => {
      try { await api(`/store/${id}`, { method: "DELETE" }); await reloadItems(); notifyStoreChanged(); flash("Stock item deleted."); }
      catch (err) { alert(err.message); }
    };
  };
  const closeConfirmDialog = () => { setConfirmDialog({ open: false, title: "", message: "" }); confirmDialogAction.current = null; };
  const submitConfirmDialog = async () => { if (confirmDialogAction.current) await confirmDialogAction.current(); closeConfirmDialog(); };

  // ---- owed stock: lookup + settle flow ---------------------------------------
  const owedMap = useMemo(() => owedByPart(owed), [owed]);
  const totalOwed = useMemo(() => owed.reduce((sum, o) => sum + (Number(o.owed) || 0), 0), [owed]);

  // Open the "is this replacing owed stock?" dialog for a part.
  //   restocked = how many units were just added (caps the total you can settle),
  //               or null when opened manually from the Owed chip (no cap).
  // Only users allowed to record repayments see it (the backend enforces the
  // same rule); everyone else just sees the owed chip as information.
  const openSettle = (serialNumber, description, restocked = null) => {
    if (!canSettle) return;
    const group = owedMap.get(partKey(serialNumber));
    if (!group || group.total <= 0) return;
    let left = restocked ?? Infinity;
    const options = group.entries.map((e) => {
      const q = Math.min(e.owed, left);
      left -= q;
      return { clientId: e.clientId, companyName: e.companyName, goodsSupplied: e.goodsSupplied, serialNumber: e.serialNumber, owed: e.owed, quantity: String(q) };
    });
    setSettleDialog({ open: true, partNumber: partKey(serialNumber), description, restocked, options, error: "" });
  };

  // Called after stock is added: only opens when that part is actually owed.
  function offerSettle(partNumber, description, addedQty) {
    openSettle(partNumber, description, addedQty);
  }

  const closeSettle = () => {
    if (settling) return;
    setSettleDialog({ open: false, partNumber: "", description: "", restocked: null, options: [], error: "" });
  };

  const changeSettleQty = (clientId, value) =>
    setSettleDialog((d) => ({
      ...d,
      error: "",
      options: d.options.map((o) => (String(o.clientId) === String(clientId) ? { ...o, quantity: value } : o)),
    }));

  const confirmSettle = async () => {
    const picks = settleDialog.options
      .map((o) => ({ ...o, qty: Number(o.quantity) || 0 }))
      .filter((o) => o.qty > 0);
    if (picks.length === 0) {
      setSettleDialog((d) => ({ ...d, error: "Enter a quantity for at least one client, or choose 'No, keep as general stock'." }));
      return;
    }
    const over = picks.find((o) => o.qty > o.owed);
    if (over) {
      setSettleDialog((d) => ({ ...d, error: `You only owe ${over.owed} to ${over.companyName}.` }));
      return;
    }
    const total = picks.reduce((s, o) => s + o.qty, 0);
    if (settleDialog.restocked != null && total > settleDialog.restocked) {
      setSettleDialog((d) => ({ ...d, error: `You only added ${d.restocked} unit${d.restocked !== 1 ? "s" : ""}, so you can't settle ${total}.` }));
      return;
    }

    // A repayment now needs a receipt or a stock source and a different Super Admin's
    // approval (FSR-SUP-011), so it is requested from the Supply page, not settled here.
    setSettleDialog((d) => ({
      ...d,
      error: "Repayments are now requested from the Supply page (Owed to clients > Repay). They need a receipt or a stock source and a different Super Admin's approval.",
    }));
  };

  // ---- rows: the server's page + owed information -------------------------------
  const rows = useMemo(() => list.rows.map((item) => {
    const group = owedMap.get(partKey(item.serialNumber));
    const owedQty = group?.total ?? 0;
    return { ...item, id: item.allocationId ?? item._id, updatedAtDisplay: formatDate(item.updatedAt), owedQty, owedEntries: group?.entries ?? [], freeQty: item.quantity - owedQty };
  }), [list.rows, owedMap]);

  // FSR-STO-014: cards come from the server and cover every matching record, split by item type.
  const summary = list.summary ?? { Part: {}, Consumable: {}, total: {} };

  // ---- export: server-side, every matching row on every page, permission-checked and logged
  const handleExport = async () => {
    if (!canExport) { showErrorDialog("Access Denied", "You do not have permission to export Store records. Ask a Super Admin to grant Store export."); return; }
    if (list.total === 0) { alert("There's nothing to export with the current filters."); return; }
    try { await downloadFile(`/store/export${qs({ ...queryParams, sort: sort.field })}`, "store-inventory.csv"); }
    catch (err) { showErrorDialog("Export failed", err.message); }
  // ---- derived data: summary counts (always across ALL items) ----------------
  const summary = useMemo(() => {
    const totalParts = items.length;
    const totalQuantity = items.reduce((sum, i) => sum + i.quantity, 0);
    const lowStockCount = items.filter((i) => i.quantity <= (i.lowStockThreshold??LOW_STOCK_THRESHOLD)).length;
    return { totalParts, totalQuantity, lowStockCount };
  }, [items]);

  // ---- derived data: filtering by tab + search + low-stock toggle ------------
  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return items.filter((item) => {
      const matchesMachine = isAllTab || item.machine === currentMachineType;
      const matchesSearch =
        !q ||
        item.machinePart.toLowerCase().includes(q) ||
        (item.partNumber ?? "").toLowerCase().includes(q) ||
        item.serialNumber.toLowerCase().includes(q) ||
        item.machine.toLowerCase().includes(q) ||
        (item.client?.companyName ?? "").toLowerCase().includes(q);
      const matchesLowStock = !lowStockOnly || item.quantity <= (item.lowStockThreshold??LOW_STOCK_THRESHOLD);
      const matchesOwed = !owedOnly || (owedMap.get(partKey(item.serialNumber))?.total ?? 0) > 0;
      return matchesMachine && matchesSearch && matchesLowStock && matchesOwed;
    });
  }, [items, isAllTab, currentMachineType, search, lowStockOnly, owedOnly, owedMap]);

  // pre-format the date on the row itself, and give DataGrid an `id` field
  // since Mongo documents use `_id`
  const rows = useMemo(
    () =>
      filtered.map((item) => {
        const group = owedMap.get(partKey(item.serialNumber));
        const owedQty = group?.total ?? 0;
        return {
          ...item,
          id: item._id,
          clientName: item.client?.companyName ?? "", // "" = general stock
          updatedAtDisplay: formatDate(item.updatedAt),
          owedQty,                          // units we owe clients for this part
          owedEntries: group?.entries ?? [], // who we owe, for the tooltip / dialog
          freeQty: item.quantity - owedQty,  // on hand minus already-promised (can be < 0)
        };
      }),
    [filtered, owedMap]
  );

  // ---- export ----------------------------------------------------------------
  const handleExport = () => {
    if (!canExport) {
      showErrorDialog(
        "Access Denied",
        "Only administrators and superadmins can export data."
      );
      return;
    }
    if (filtered.length === 0) {
      alert("There's nothing to export with the current filters.");
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    const scope = isAllTab ? "all-machines" : currentMachineType.toLowerCase().replace(/\s+/g, "-");
    downloadCsv(filtered, `store-inventory-${scope}-${stamp}.csv`);
  };

  // ---- import: the dialog owns its own flow (preview -> confirm) -----------------------
  const openImportIfAuthorised = () => {
    if (!canImport) { showErrorDialog("Access Denied", "You need the Store import permission. Ask a Super Admin to grant it."); return; }
    setImportOpen(true);
    if (!canImport) {
      showErrorDialog("Access Denied", "Only superadmins can import parts from Excel.");
      return;
    }
    setImportState({ ...EMPTY_IMPORT, open: true });
  };

  const closeImport = () => {
    if (importing) return; // don't close mid-upload
    setImportState(EMPTY_IMPORT);
    setImportProgress(0);
  };

  const handleImportFile = async (file) => {
    if (!file) return;
    setImportParsing(true);
    setImportState({ ...EMPTY_IMPORT, open: true, fileName: file.name });
    try {
      const { rows: parsed, missingColumns } = await parseStoreFile(file, MACHINE_TYPES, items, {
        // On a machine tab, a file with no Machine column imports into that machine.
        defaultMachine: currentMachineType || "",
        clientNames: clients.map((c) => c.companyName),
      });
      setImportState({ open: true, fileName: file.name, rows: parsed, missingColumns, error: "" });
    } catch (err) {
      setImportState({ ...EMPTY_IMPORT, open: true, fileName: file.name, error: err.message });
    } finally {
      setImportParsing(false);
    }
  };

  const importSummary = useMemo(() => {
    const total = importState.rows.length;
    const invalid = importState.rows.filter((r) => r.errors.length).length;
    const duplicates = importState.rows.filter((r) => !r.errors.length && r.duplicate).length;
    const toImport = importState.rows.filter(
      (r) => !r.errors.length && !(skipDuplicates && r.duplicate)
    ).length;
    return { total, invalid, duplicates, toImport };
  }, [importState.rows, skipDuplicates]);

  const confirmImport = async () => {
    if (!canImport) return;
    const entries = importState.rows
      .filter((r) => !r.errors.length && !(skipDuplicates && r.duplicate))
      .map(({ data }) => ({
        serialNumber: data.serialNumber,
        itemType: data.itemType,
        partNumber: data.partNumber,
        machinePart: data.machinePart,
        machine: data.machine,
        quantity: data.quantity,
        client: data.client || undefined,
      }));
    if (entries.length === 0) return;

    setImporting(true);
    setImportProgress(0);
    const created = [];
    try {
      for (let i = 0; i < entries.length; i += IMPORT_CHUNK) {
        const chunk = entries.slice(i, i + IMPORT_CHUNK);

        const res = await fetch(`${API_BASE}/store/bulk`, {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({ items: chunk }),
        });
        const data = await safeJson(res);
        if (!res.ok) throw new Error(data.message || "Bulk import failed.");
        created.push(...(data.created || []));
        setImportProgress(Math.round(((i + chunk.length) / entries.length) * 100));
      }
      setItems((prev) => [...created, ...prev]);
      notifyStoreChanged();
      fetchOwed(); // new stock may replace owed stock — refresh the Owed chips
      setImportState(EMPTY_IMPORT);
      setSuccessMsg(`${created.length} part${created.length === 1 ? "" : "s"} imported.`);
      setTimeout(() => setSuccessMsg(""), 3000);
    } catch (err) {
      // Earlier chunks may already be saved — show them and say so.
      if (created.length) {
        setItems((prev) => [...created, ...prev]);
        notifyStoreChanged();
        fetchOwed();
      }
      setImportState(EMPTY_IMPORT);
      showErrorDialog(
        "Import stopped",
        `${err.message}${created.length ? ` ${created.length} of ${entries.length} parts were saved before the error. Re-importing the same file will skip those (duplicates are detected).` : " Nothing was saved."}`
      );
    } finally {
      setImporting(false);
      setImportProgress(0);
    }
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
    owedOnly, toggleOwedOnly, clearOwedOnly, totalOwed, canSettle, openSettle, settleDialog, settling, closeSettle, changeSettleQty, confirmSettle,
    lowStockOnly, toggleLowStockOnly, clearLowStockOnly,
    confirmDialog, closeConfirmDialog, submitConfirmDialog,
    handleExport,
    importOpen, openImportIfAuthorised, closeImport,
    adminOpen, setAdminOpen, detailsId, setDetailsId,
    successMsg, errorDialog, closeErrorDialog,
    canAddPart, canImport, canEditMetadata, canDelete, canExport, canAssign, isSuper,
  };
};
