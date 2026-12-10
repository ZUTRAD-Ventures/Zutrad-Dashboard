// ─────────────────────────────────────────────────────────────────────────────
// supply.owed.jsx – the "owed to clients" ledger, shared by the Supply page
// and the Store page so both always agree.
//
//   fetchOwedList()  → GET  /supply/owed            (what we owe, aggregated)
//   owedByPart(list) → Map keyed by normalised serial number (for the Store page)
//
// The backend contract for these endpoints and the ledger collection is written
// up in the BACKEND GUIDE at the top of supply.logic.jsx (and the Store side in
// store.logic.jsx). Backend: routes/supply.js, models/SupplyLedger.js.
// ─────────────────────────────────────────────────────────────────────────────

import { hasPermission, isAdminOrSuper } from "../../utils/auth";

export const API_BASE = process.env.REACT_APP_API_BASE || "http://localhost:5000";

// Moving stock from one client's holding to another client creates an "owed"
// record for the client it was taken from. true = only administrators and
// superadmins may take stock from another client or record a repayment
// (recommended, it creates / clears a debt). false = anyone with the "supply"
// permission. The backend MUST enforce the same rule.
export const TRANSFER_REQUIRES_ADMIN = true;
export const canRecordTransfers = () =>
  TRANSFER_REQUIRES_ADMIN ? isAdminOrSuper() : hasPermission("supply");

// "pr-1001 " and "PR-1001" are the same part. The backend must normalise the
// same way (trim + uppercase) when saving ledger rows and comparing parts.
export const partKey = (p) => String(p ?? "").trim().toUpperCase();

const authBearer = () => ({ Authorization: `Bearer ${localStorage.getItem("token")}` });

const safeJson = async (res) => {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    console.error("[owed] Non-JSON response from server:", text.slice(0, 300));
    return { message: "Server returned an unexpected response. Check the backend console." };
  }
};

// ── API ──────────────────────────────────────────────────────────────────────

// → [{ client, serialNumber, goodsSupplied, owed, lastTakenAt }]. Throws on error.
export const fetchOwedList = async (detail = false) => {
  const res = await fetch(`${API_BASE}/supply/owed${detail ? "?detail=obligations" : ""}`, { headers: authBearer() });
  const data = await safeJson(res);
  if (!res.ok) throw new Error(data.message || "Failed to load owed stock.");
  return Array.isArray(data) ? data : [];
};

// Repayments are now REQUESTS that a different Super Admin approves, and they need a
// receipt or a stock source. They are made from the Supply page (RepaymentDialog in
// supply.workflow.jsx, POST /supply/owed/repay). There is no one-line repay any more.

// Group the owed list by part so the Store page can look a part up quickly.
// → Map( "PR-1001" → { total: 6, entries: [{ clientId, companyName, partNumber, goodsSupplied, owed }] } )
export const owedByPart = (list) => {
  const map = new Map();
  (list || []).forEach((o) => {
    const k = partKey(o.serialNumber);
    const g = map.get(k) || { total: 0, entries: [] };
    g.total += Number(o.owed) || 0;
    g.entries.push({
      clientId: o.client?.id ?? o.client?._id,
      companyName: o.sourceMachineSerial ? `${o.client?.companyName} / machine ${o.sourceMachineSerial}` : o.client?.companyName,
      serialNumber: o.serialNumber,
      goodsSupplied: o.goodsSupplied,
      owed: Number(o.owed) || 0,
    });
    map.set(k, g);
  });
  return map;
};