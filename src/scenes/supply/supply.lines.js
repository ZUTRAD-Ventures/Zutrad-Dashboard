// Pure helpers for multi-line supply entries (no React), so they can be tested.
// Mirrors the backend: models/itemTypes.js (item types) and utils/supplyRules.js (limits).
// A new kind of item is added here AND in backend models/itemTypes.js, nowhere else.
export const ITEM_TYPES = [
  { value: "part",       label: "Parts",       hasPartNumber: true },
  { value: "consumable", label: "Consumables", hasPartNumber: false },
];
export const DEFAULT_ITEM_TYPE = "part";
export const MAX_LINES = 50;

export const itemTypeOf = (value) => value || DEFAULT_ITEM_TYPE;
export const hasPartNumber = (type) => ITEM_TYPES.find((t) => t.value === itemTypeOf(type))?.hasPartNumber !== false;

let nextKey = 0;
export const newLine = (values = {}) => ({
  key: ++nextKey, itemType: DEFAULT_ITEM_TYPE, storeItemId: "", quantity: "", transferNote: "", sourceKind: "general_stock", machineId: "", impactAssessment: "", ...values,
});

// NFSR-SUP-021: a new line starts like the previous one (item type, source, machine), so a five-line entry from one
// source needs no repeated dropdown changes. Quantity and item are always chosen again.
export const nextLine = (lines = []) => {
  const p = lines[lines.length - 1];
  return newLine(p ? { itemType: itemTypeOf(p.itemType), sourceKind: p.sourceKind, machineId: p.machineId ?? "" } : {});
};

// Opt-in stopwatch for the NFSR-SUP-021 user study (localStorage.zutradStudy = "1"); never shown otherwise.
export const formatElapsed = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)} min ${s % 60} s`; };

// The selector for one line lists only items of the chosen type (FSR-SUP-031).
export const itemsOfType = (items, type) => items.filter((i) => itemTypeOf(i.itemType) === type);

// How an item is named in a selector. Consumables are chosen by serial number and show no
// part number (FSR-SUP-033, 035); parts keep their part number.
export const itemLabel = (i) =>
  `${i.serialNumber}${i.stockCode?` · ${i.stockCode}`:""} · ${i.goodsSupplied}${hasPartNumber(i.itemType) && i.partNumber ? ` · ${i.partNumber}` : ""} · ` +
  `${i.available} available · ${i.sourceKind === "machine" ? `${i.owner.companyName} / ${i.machineSerial}` : i.owner ? i.owner.companyName : "General Stock"}`;

// Entry statuses as the server names them. A line of a posted entry may itself be Reversed.
export const STATUS_LABEL = {
  pending_approval: "Pending approval", rejected: "Rejected", withdrawn: "Withdrawn", expired:"Expired", posted: "Posted", reversed: "Reversed",
};
export const lineStatusOf = (entry, line) =>
  entry.status === "posted" && line.status === "reversed" ? "reversed" : entry.status;

// History and export show one row per line; entry data (recipient, date, shared
// attachments, status, correction links) repeats on each (FSR-SUP-038, 043).
export const historyRows = (entries) =>
  entries.flatMap((entry) => (entry.lines ?? []).map((line, i) => {
    const status = lineStatusOf(entry, line);
    return {
      ...line,
      id: line._id, entryId: entry._id, refNo: entry.refNo, lineNo: i + 1,
      entry, status, displayStatus: status === "reversed" ? "Reversed" : STATUS_LABEL[status] ?? status,
      partNumber: hasPartNumber(line.itemType) ? line.partNumber ?? "" : "",
      client: entry.client, supplyDate: entry.supplyDate, user: entry.user,
      attachments: entry.attachments ?? [], hasPendingReversal: entry.hasPendingReversal,
    };
  }));

// → { [line index]: message }. The server re-checks everything, including stock.
export const lineProblems = (lines, sources = []) => {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const used = new Map(); const seen=new Set();
  return Object.fromEntries(lines.flatMap((l, i) => {
    const s = byId.get(l.storeItemId);
    const q = Number(l.quantity);
    const duplicate=seen.has(l.storeItemId);seen.add(l.storeItemId);
    used.set(l.storeItemId, (used.get(l.storeItemId) ?? 0) + (Number.isInteger(q) ? q : 0));
    const message =
      !s ? "Select an item." :
      duplicate ? "Adjust the quantity on the first line for this item and source." :
      !Number.isInteger(q) || q <= 0 ? "Quantity must be a positive whole number." :
      used.get(l.storeItemId) > s.available ? `Only ${s.available} available for this item (all lines together).` :
      ["other_client", "machine"].includes(s.sourceKind) && (l.transferNote.trim().length < 3 || l.transferNote.trim().length > 500) ? "Add a note explaining why stock is taken (3 to 500 characters)." :
      s.sourceKind === "machine" && ((l.impactAssessment ?? "").trim().length < 3 || (l.impactAssessment ?? "").trim().length > 500) ? "Record the machine impact (3 to 500 characters)." : "";
    return message ? [[i, message]] : [];
  }));
};

// A server answer carries { lineErrors: [{ line, message }] } -> { [line index]: message }
export const lineErrorMap = (lineErrors = []) => Object.fromEntries(lineErrors.map((e) => [e.line, e.message]));

const cell = (v) => {
  const s = String(v ?? "");
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s; // stop spreadsheet formulas
  return `"${safe.replace(/"/g, '""')}"`;
};

export const exportRecords = (rows, idOf) =>
  rows.map((r) => ({
    "ID": idOf(r), "Line": r.lineNo, "Status": r.displayStatus, "Item Type": itemTypeOf(r.itemType),
    "Goods Supplied": r.goodsSupplied, "Serial Number": r.serialNumber,
    "Part Number": r.partNumber, "Stock Code": r.stockCode ?? "", "Qty": r.quantity,
    "Client": r.client?.companyName ?? "", "Supply Date": r.supplyDate,
    "Taken From": r.sourceMachineSerial ? `${r.takenFrom?.companyName ?? ""} / ${r.sourceMachineSerial}` : r.takenFrom?.companyName ?? r.sourceKind ?? "", "Impact Assessment": r.impactAssessment ?? "", "Transfer Note": r.transferNote ?? "",
    "Logged By": r.user ? `${r.user.firstName} ${r.user.surname}` : "",
    "Replaces": r.entry?.replaces?.refNo ?? "", "Replaced By": r.entry?.replacedBy?.refNo ?? "",
    "Attachments": (r.attachments ?? []).map((f) => f.name).join("; "),
  }));

export const toCsv = (records) => {
  if (!records.length) return "";
  const headers = Object.keys(records[0]);
  return [headers, ...records.map((r) => headers.map((h) => r[h]))]
    .map((row) => row.map(cell).join(",")).join("\n");
};
