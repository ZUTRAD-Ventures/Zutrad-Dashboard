import { useState, useMemo, useEffect, useRef } from "react";
import { displayId } from "../../utils/displayId";
import { hasPermission, isAdminOrSuper, isSuperAdmin } from "../../utils/auth";
import { formatDate } from "../../utils/dateFormat";
import { notifyStoreChanged } from "../../utils/eventbus";
import { parseStoreFile, downloadStoreTemplate } from "./store.excel";
import { fetchOwedList, repayOwed, owedByPart, partKey, canRecordTransfers } from "../supply/supply.owed";

const API_BASE = process.env.REACT_APP_API_BASE || "http://localhost:5000";

const authHeaders = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${localStorage.getItem("token")}`,
});

// Parses a Response as JSON; a crash page / proxy error (HTML) becomes a plain
// { message } instead of throwing "unexpected character at line 1 column 1".
const safeJson = async (res) => {
  const body = await res.text();
  try {
    return JSON.parse(body);
  } catch {
    console.error("[store] Non-JSON response from server:", body.slice(0, 300));
    return { message: "Server returned an unexpected response. Check the backend console." };
  }
};

/*
 * Store data model: StoreItem is the stable catalog identity; owner-specific
 * balances live in StockAllocation. Every quantity change is a StockMovement.
 * Transfers and adjustments go through two-person approval requests. Receipts
 * post a receipt movement. Borrowing remains on the shared Supply workflow and
 * uses system serials rather than manufacturer part numbers as item identity.
 * See docs/FSR-STO-traceability.md for the requirement-to-implementation map.
 */

// One request per import: the backend validates and commits the full batch atomically.
const IMPORT_CHUNK = 500;

/* =========================================================================
   CONSTANTS
   ========================================================================= */

export const MACHINE_TYPES = ["Macsa ID", "Savema", "Sojet", "BestCode", "HITACHI", "EIDOS", "MARKEM IMARJE"];
export const ALL_TAB_INDEX = MACHINE_TYPES.length; // "All" tab sits after the machine tabs
export const LOW_STOCK_THRESHOLD = 2;

/* =========================================================================
   CSV EXPORT HELPERS
   ========================================================================= */

const escapeCsvCell = (val) => {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
};

const downloadCsv = (rows, filename) => {
  const headers = [
    "ID",
    "Item Type",
    "Stock Code",
    "Serial Number",
    "Manufacturer Part Number",
    "Description",
    "Machine",
    "Classification",
    "Client",
    "Quantity",
    "Last Updated",
  ];
  const lines = [
    headers.join(","),
    ...rows.map((r) =>
      [
        displayId(r),
        r.itemType,
        r.stockCode,
        r.serialNumber,
        r.partNumber,
        r.machinePart,
        r.machine,
        r.classification,
        r.client?.companyName ?? "",
        r.quantity,
        formatDate(r.updatedAt),
      ]
        .map(escapeCsvCell)
        .join(",")
    ),
  ];
  const csvContent = lines.join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

/* =========================================================================
   MAIN HOOK — all state, derived data, and event handlers for the page.
   The UI file just calls this and renders whatever it returns.
   ========================================================================= */

export const useStorePage = () => {
  // ---- permission flags ------------------------------------------------------
  // Registration and metadata editing require the existing Store permission.
  // canDelete: superadmin only
  // canExport: administrator or superadmin only
  const canAddPart = hasPermission("store");
  // Excel import: superadmin only
  const canImport = isSuperAdmin();
  const canEditMetadata = hasPermission("store");
  const canDelete = isSuperAdmin();
  const canExport = isAdminOrSuper();

  // ---- raw state ----------------------------------------------------------
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [activeTab, setActiveTab] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [serialPreview, setSerialPreview] = useState({ value: "", loading: false, error: "" });
  const [search, setSearch] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [owedOnly, setOwedOnly] = useState(false);

  // owed: [{ client, partNumber, goodsSupplied, owed, lastTakenAt }] from GET /supply/owed
  const [owed, setOwed] = useState([]);
  // Real clients for the "Client" dropdown and for checking the import file.
  const [clients, setClients] = useState([]);
  // settleDialog.options: [{ clientId, companyName, owed, quantity (string) }]
  const [settleDialog, setSettleDialog] = useState({
    open: false, partNumber: "", description: "", restocked: null, options: [], error: "",
  });
  const [settling, setSettling] = useState(false);
  const canSettle = canRecordTransfers();
  const [submitting, setSubmitting] = useState(false);
  const [savingMetadata, setSavingMetadata] = useState(false);
  const [metadataDialog, setMetadataDialog] = useState({ open: false, itemId: "", itemType: "Part", stockCode: "", description: "", partNumber: "", classification: "Main" });
  const [confirmDialog, setConfirmDialog] = useState({ open: false, title: "", message: "" });
  const confirmDialogAction = useRef(null);

  const [form, setForm] = useState({
    itemType: "",
    stockCode: "",
    partNumber: "",
    machinePart: "",
    machine: MACHINE_TYPES[0],
    classification: "Main",
    quantity: "",
    clientId: "", // blank means General Stock
  });

  // FSR-STO-041: preview is informational only; the backend allocates the serial on save.
  useEffect(() => {
    if (!formOpen || !form.machine) return;
    let cancelled = false;
    setSerialPreview((prev) => ({ ...prev, loading: true, error: "" }));
    fetch(`${API_BASE}/store/next-serial?machine=${encodeURIComponent(form.machine)}`, { headers: authHeaders() })
      .then(async (res) => {
        const data = await safeJson(res);
        if (!res.ok) throw new Error(data.message || "Could not load the next serial.");
        if (!cancelled) setSerialPreview({ value: data.serial || "", loading: false, error: "" });
      })
      .catch((err) => { if (!cancelled) setSerialPreview({ value: "", loading: false, error: err.message }); });
    return () => { cancelled = true; };
  }, [formOpen, form.machine]);

  // ---- error / access-denied dialog ------------------------------------------
  // Mirrors the pattern used on the Client Machines page: forms/buttons stay
  // visible to everyone, but opening/submitting them when unauthorized pops
  // this dialog instead of silently hiding the control.
  const [errorDialog, setErrorDialog] = useState({ open: false, title: "", message: "" });
  const closeErrorDialog = () => setErrorDialog({ open: false, title: "", message: "" });
  const showErrorDialog = (title, message) => setErrorDialog({ open: true, title, message });

  // Opens the Add Part form — guard runs against live permission state.
  const openFormIfAuthorised = () => {
    if (!canAddPart) {
      showErrorDialog(
        "Access Denied",
        "You don't have permission to register stock items. Ask an administrator to grant you Store access."
      );
      return;
    }
    setFormOpen(true);
  };

  // ---- fetch inventory on mount ---------------------------------------------
  const fetchItems = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await fetch(`${API_BASE}/store`, { headers: authHeaders() });
      if (!res.ok) throw new Error("Failed to load inventory.");
      const data = await res.json();
      setItems(data);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Owed stock is extra info — if it can't be loaded (endpoint not built yet,
  // or the user lacks permission) the Store keeps working without it.
  const fetchOwed = async () => {
    try {
      setOwed(await fetchOwedList());
    } catch (err) {
      console.warn("[store] could not load owed stock:", err.message);
      setOwed([]);
    }
  };

  const fetchClients = async () => {
    try {
      const res = await fetch(`${API_BASE}/clients`, { headers: authHeaders() });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.message || "Failed to load clients.");
      setClients((Array.isArray(data) ? data : []).filter((c) => c.isActive !== false).map((c) => ({ ...c, id: c._id ?? c.id })));
    } catch (err) {
      // The Store still works without it; the Client dropdown is just empty.
      console.warn("[store] could not load clients:", err.message);
    }
  };

  useEffect(() => {
    fetchItems();
    fetchOwed();
    fetchClients();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- tab state -----------------------------------------------------------
  const isAllTab = activeTab === ALL_TAB_INDEX;
  const currentMachineType = isAllTab ? null : MACHINE_TYPES[activeTab];

  const handleTabChange = (_, newTab) => {
    setActiveTab(newTab);
    if (newTab !== ALL_TAB_INDEX) {
      setForm((prev) => ({ ...prev, machine: MACHINE_TYPES[newTab] }));
    }
    setSearch("");
  };

  // ---- add-part form handlers -----------------------------------------------
  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value, ...(name === "itemType" && value === "Consumable" ? { partNumber: "" } : {}) }));
  };

  const handleAdd = async () => {
    if (!canAddPart) {
      showErrorDialog(
        "Access Denied",
        "You don't have permission to register stock items. Ask an administrator to grant you Store access."
      );
      return;
    }

    const { itemType, stockCode, partNumber, machinePart, machine, classification, quantity } = form;
    if (!itemType || !stockCode.trim() || !machinePart.trim() || !machine || quantity === "") {
      setFormErrorOrAlert("Item type, stock code, description, machine type and opening quantity are required.");
      return;
    }
    if (itemType === "Part" && !["Main", "Spare"].includes(classification)) {
      setFormErrorOrAlert("Choose Main or Spare classification.");
      return;
    }
    const qtyNum = Number(quantity);
    if (!Number.isSafeInteger(qtyNum) || qtyNum < 0) {
      setFormErrorOrAlert("Opening quantity must be a non-negative whole number.");
      return;
    }
    if (itemType === "Consumable" && partNumber.trim()) {
      setFormErrorOrAlert("Consumables cannot have a manufacturer part number.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/store`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          itemType,
          stockCode: stockCode.trim(),
          ...(itemType === "Part" && partNumber.trim() ? { manufacturerPartNumber: partNumber.trim() } : {}),
          description: machinePart.trim(),
          machine,
          classification,
          openingQuantity: qtyNum,
          ownerId: form.clientId || undefined,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.message || "Failed to add part.");

      setItems((prev) => [data, ...prev]);
      notifyStoreChanged();
      if (qtyNum > 0) offerSettle(data.serialNumber, data.machinePart, qtyNum);
      setForm({
        itemType: "",
        stockCode: "",
        partNumber: "",
        machinePart: "",
        machine: MACHINE_TYPES[activeTab] ?? MACHINE_TYPES[0],
        classification: "Main",
        quantity: "",
        clientId: "",
      });
      setFormOpen(false);
      setSuccessMsg("Stock item added to inventory.");
      setTimeout(() => setSuccessMsg(""), 3000);
    } catch (err) {
      setFormErrorOrAlert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // small helper so validation/server errors still surface even though the
  // form has no dedicated inline error UI in this page (kept as alert() to
  // match original behavior; swap for setFormError state if you add one)
  const setFormErrorOrAlert = (msg) => alert(msg);

  // ---- metadata editing: stable item identity, auditable changes ------------
  const openMetadataEditor = (row) => {
    if (!canEditMetadata) {
      showErrorDialog("Access Denied", "You do not have permission to edit stock item metadata.");
      return;
    }
    setMetadataDialog({
      open: true,
      itemId: row.itemId ?? row._id,
      itemType: row.itemType || "Part",
      stockCode: row.stockCode || "",
      description: row.machinePart || row.description || "",
      partNumber: row.partNumber || row.manufacturerPartNumber || "",
      classification: row.classification || "Main",
    });
  };

  const changeMetadata = (field, value) => setMetadataDialog((current) => ({ ...current, [field]: value }));
  const closeMetadataEditor = () => {
    if (!savingMetadata) setMetadataDialog({ open: false, itemId: "", itemType: "Part", stockCode: "", description: "", partNumber: "", classification: "Main" });
  };

  const saveMetadata = async () => {
    if (!canEditMetadata || !metadataDialog.itemId) return;
    if (!metadataDialog.stockCode.trim() || !metadataDialog.description.trim()) {
      alert("Stock code and description are required.");
      return;
    }
    if (metadataDialog.itemType === "Part" && !["Main", "Spare"].includes(metadataDialog.classification)) {
      alert("Choose Main or Spare classification.");
      return;
    }
    setSavingMetadata(true);
    try {
      const payload = {
        stockCode: metadataDialog.stockCode.trim(),
        description: metadataDialog.description.trim(),
        ...(metadataDialog.itemType === "Part" ? {
          manufacturerPartNumber: metadataDialog.partNumber.trim(),
          classification: metadataDialog.classification,
        } : {}),
      };
      const response = await fetch(`${API_BASE}/store/${metadataDialog.itemId}`, {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify(payload),
      });
      const data = await safeJson(response);
      if (!response.ok) throw new Error(data.message || "Unable to update stock metadata.");
      await fetchItems();
      notifyStoreChanged();
      setMetadataDialog({ open: false, itemId: "", itemType: "Part", stockCode: "", description: "", partNumber: "", classification: "Main" });
      setSuccessMsg("Stock item details updated. The change was added to item history.");
      setTimeout(() => setSuccessMsg(""), 3500);
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingMetadata(false);
    }
  };

  // ---- delete --------------------------------------------------------------
  const handleDelete = (id) => {
    if (!canDelete) {
      showErrorDialog(
        "Access Denied",
        "Only Super Admins can delete unused stock items. Contact your Super Admin if you need this action performed."
      );
      return;
    }

    setConfirmDialog({
      open: true,
      title: "Delete part?",
      message: "Delete this stock item? Permanent deletion is only possible when it has no stock, supply, request, or audit history.",
    });
    confirmDialogAction.current = async () => {
      try {
        const res = await fetch(`${API_BASE}/store/${id}`, {
          method: "DELETE",
          headers: authHeaders(),
        });
        const data = await safeJson(res);
        if (!res.ok) throw new Error(data.message || "Failed to delete part.");
        setItems((prev) => prev.filter((item) => item.itemId !== id));
        notifyStoreChanged();
        setSuccessMsg("Stock item deleted.");
        setTimeout(() => setSuccessMsg(""), 3000);
      } catch (err) {
        alert(err.message);
      }
    };
  };

  const closeConfirmDialog = () => {
    setConfirmDialog({ open: false, title: "", message: "" });
    confirmDialogAction.current = null;
  };

  const submitConfirmDialog = async () => {
    if (confirmDialogAction.current) {
      await confirmDialogAction.current();
    }
    closeConfirmDialog();
  };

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
      return { clientId: e.clientId, companyName: e.companyName, goodsSupplied: e.goodsSupplied, partNumber: e.partNumber, owed: e.owed, quantity: String(q) };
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

    setSettling(true);
    try {
      for (const o of picks) {
        await repayOwed({
          clientId: o.clientId,
          partNumber: o.partNumber,
          goodsSupplied: o.goodsSupplied,
          quantity: o.qty,
          note: "Replaced from Store restock",
        });
      }
      await fetchOwed();
      setSettleDialog({ open: false, partNumber: "", description: "", restocked: null, options: [], error: "" });
      setSuccessMsg(`Recorded ${total} unit${total !== 1 ? "s" : ""} as replaced.`);
      setTimeout(() => setSuccessMsg(""), 3000);
    } catch (err) {
      // some clients may already have been settled before the error
      await fetchOwed();
      setSettleDialog((d) => ({ ...d, error: err.message }));
    } finally {
      setSettling(false);
    }
  };

  // ---- derived data: summary counts (always across ALL items) ----------------
  const summary = useMemo(() => {
    const totalParts = new Set(items.map((i) => String(i.itemId ?? i._id))).size;
    const totalQuantity = items.reduce((sum, i) => sum + i.quantity, 0);
    const lowStockCount = items.filter((i) => i.quantity <= LOW_STOCK_THRESHOLD).length;
    return { totalParts, totalQuantity, lowStockCount };
  }, [items]);

  // ---- derived data: filtering by tab + search + low-stock toggle ------------
  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return items.filter((item) => {
      const matchesMachine = isAllTab || item.machine === currentMachineType;
      const matchesSearch =
        !q ||
        String(item.machinePart ?? "").toLowerCase().includes(q) ||
        String(item.stockCode ?? "").toLowerCase().includes(q) ||
        String(item.partNumber ?? "").toLowerCase().includes(q) ||
        String(item.itemType ?? "").toLowerCase().includes(q) ||
        String(item.serialNumber ?? "").toLowerCase().includes(q) ||
        String(item.machine ?? "").toLowerCase().includes(q) ||
        (item.client?.companyName ?? "").toLowerCase().includes(q);
      const matchesLowStock = !lowStockOnly || item.quantity <= LOW_STOCK_THRESHOLD;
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
          id: item.allocationId ?? item._id,
          allocationId: item.allocationId ?? null,
          itemId: item.itemId ?? item._id,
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

  // ---- excel import ------------------------------------------------------------
  // Flow: pick file → parse + validate in the browser → preview dialog →
  // confirm → POST valid rows to /store/bulk in chunks (backend guide above).
  const EMPTY_IMPORT = { open: false, fileName: "", rows: [], missingColumns: [], error: "" };
  const [importState, setImportState] = useState(EMPTY_IMPORT);
  const [importParsing, setImportParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [skipDuplicates, setSkipDuplicates] = useState(true);

  const openImportIfAuthorised = () => {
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
        ...(data.serialNumber ? { serialNumber: data.serialNumber } : {}),
        itemType: data.itemType,
        stockCode: data.stockCode,
        ...(data.itemType === "Part" && data.partNumber ? { manufacturerPartNumber: data.partNumber } : {}),
        description: data.machinePart,
        machine: data.machine,
        classification: data.classification,
        openingQuantity: data.quantity,
        ownerId: data.client || undefined,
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
      setSuccessMsg(`${created.length} stock item${created.length === 1 ? "" : "s"} imported.`);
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

  const handleDownloadTemplate = async () => {
    try {
      await downloadStoreTemplate(MACHINE_TYPES);
    } catch {
      showErrorDialog("Template failed", 'Could not create the template. Make sure "xlsx" is installed (npm install xlsx).');
    }
  };

  // ---- low-stock filter toggle -------------------------------------------------
  const toggleLowStockOnly = () => setLowStockOnly((v) => !v);
  const clearLowStockOnly = () => setLowStockOnly(false);
  const toggleOwedOnly = () => setOwedOnly((v) => !v);
  const clearOwedOnly = () => setOwedOnly(false);

  // ---- public API returned to the UI component --------------------------------
  return {
    // data
    clients,
    items,
    reloadItems: fetchItems,
    rows,
    filtered,
    summary,
    isAllTab,
    currentMachineType,
    loading,
    loadError,

    // tabs
    activeTab,
    handleTabChange,

    // form state + handlers
    formOpen,
    setFormOpen,
    openFormIfAuthorised,
    form,
    serialPreview,
    submitting,
    handleFormChange,
    handleAdd,

    // row actions
    handleDelete,
    openMetadataEditor,
    metadataDialog,
    changeMetadata,
    closeMetadataEditor,
    saveMetadata,
    savingMetadata,

    // search
    search,
    setSearch,

    // owed to clients
    owedOnly,
    toggleOwedOnly,
    clearOwedOnly,
    totalOwed,
    canSettle,
    openSettle,
    settleDialog,
    settling,
    closeSettle,
    changeSettleQty,
    confirmSettle,

    // low stock filter
    lowStockOnly,
    toggleLowStockOnly,
    clearLowStockOnly,

    // confirm dialog
    confirmDialog,
    closeConfirmDialog,
    submitConfirmDialog,

    // export
    handleExport,

    // excel import
    importState,
    importParsing,
    importing,
    importProgress,
    importSummary,
    skipDuplicates,
    setSkipDuplicates,
    openImportIfAuthorised,
    closeImport,
    handleImportFile,
    confirmImport,
    handleDownloadTemplate,

    // feedback
    successMsg,

    // error / access-denied dialog
    errorDialog,
    closeErrorDialog,

    // permissions
    canAddPart,
    canImport,
    canEditMetadata,
    canDelete,
    canExport,
  };
};