import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Box, Chip, MenuItem, Stack, Typography, Tabs, Tab } from "@mui/material";
import { Button, TextField, Dialog, DialogTitle, DialogContent, DialogActions, useStoreUi } from "./store.ui";
import { getCurrentUser, hasPermission, isAdminOrSuper } from "../../utils/auth";

const API_BASE = process.env.REACT_APP_API_BASE || "http://localhost:5000";
const authHeaders = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${localStorage.getItem("token")}`,
});
const RESPONSE_TIMEOUT_MS = 15000; // the server's own budget for a decision is 15 s (NFSR-STO-006)
const OUTCOME_TEXT = {
  pending_review: "Request submitted. It is waiting for review; no stock has changed yet.",
  committed: "Approved. The stock change is saved and the movements are posted.",
  rejected: "Rejected. No stock was changed.",
  failed: "Failed. Nothing was saved.",
};
const safeJson = async (response) => {
  const text = await response.text();
  try { return JSON.parse(text); }
  catch { return { message: "The server returned an unreadable response." }; }
};
const today = () => new Date().toISOString().slice(0, 10);
const allocationLabel = (row) => `${row.stockCode || "No stock code"} · ${row.serialNumber || "No serial"} · ${row.client?.companyName || "General Stock"} · Qty ${row.quantity}`;
const ownerOptions = (clients) => [
  { id: "", label: "General Stock" },
  ...clients.filter((client) => client.isActive !== false).map((client) => ({ id: client.id ?? client._id, label: client.companyName })),
];

/**
 * Store quantity changes are deliberately routed through this panel:
 * transfers and adjustments create approval requests; receipts create a
 * receipt movement; the shared Supply workflow remains the borrowing path.
 */
const StockOperationsPanel = ({ open, onClose, onPendingCount, inventory = [], clients = [], reloadItems, onReceiptPosted }) => {
  const canUseStore = hasPermission("store");
  const canReview = isAdminOrSuper();
  const me = getCurrentUser();
  const myId = String(me?.id ?? me?._id ?? "");
  const owners = useMemo(() => ownerOptions(clients), [clients]);
  const allocationRows = useMemo(() => inventory.filter((row) => Boolean(row.allocationId)), [inventory]);
  const catalogItems = useMemo(() => {
    const byId = new Map();
    allocationRows.forEach((row) => {
      const itemId = row.itemId ?? row._id;
      if (itemId && !byId.has(String(itemId))) byId.set(String(itemId), { ...row, itemId });
    });
    return [...byId.values()];
  }, [allocationRows]);

  const { panelSx, a11y, ui, colors } = useStoreUi();
  const [tab, setTab] = useState("requests");
  const [requests, setRequests] = useState([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState({ severity: "", message: "" });
  const [transfer, setTransfer] = useState({ sourceAllocationId: "", destinationAllocationId: "", quantity: "", reason: "" });
  const [adjustment, setAdjustment] = useState({ allocationId: "", delta: "", reason: "", evidenceDescription: "" });
  const [receipt, setReceipt] = useState({ itemId: "", ownerId: "", quantity: "", receiptDate: today(), receiptReference: "", sourceReference: "", evidenceDescription: "" });
  const [allocation, setAllocation] = useState({ itemId: "", ownerId: "" });
  const [rejecting, setRejecting] = useState({ open: false, requestId: "", reason: "" });

  const loadRequests = useCallback(async () => {
    if (!canUseStore && !canReview) return;
    const response = await fetch(`${API_BASE}/store/requests`, { headers: authHeaders() });
    const data = await safeJson(response);
    if (!response.ok) throw new Error(data.message || "Unable to load stock requests.");
    setRequests(Array.isArray(data) ? data : []);
  }, [canUseStore, canReview]);

  useEffect(() => {
    loadRequests().catch((error) => setNotice({ severity: "warning", message: error.message }));
  }, [loadRequests, open]);

  const selectedSource = inventory.find((row) => String(row.allocationId ?? row._id) === String(transfer.sourceAllocationId));
  const destinations = selectedSource
    ? allocationRows.filter((row) => String(row.itemId ?? row._id) === String(selectedSource.itemId ?? selectedSource._id)
      && String(row.allocationId) !== String(transfer.sourceAllocationId)
      && row.client?.isActive !== false)
    : [];

  // NFSR-STO-006: the screen reports the server's explicit outcome (pending_review, committed,
  // rejected, failed) and only AFTER the server answered, so it never shows success before commit.
  // If no answer arrives in time the result is "unconfirmed", not "failed": the change may have committed.
  const submit = async (url, method, payload, successMessage, refresh = true) => {
    setBusy(true);
    setNotice({ severity: "", message: "" });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), RESPONSE_TIMEOUT_MS);
    try {
      const response = await fetch(`${API_BASE}${url}`, {
        method,
        headers: authHeaders(),
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const data = await safeJson(response);
      if (!response.ok) throw new Error(`${OUTCOME_TEXT.failed} ${data.message || "The operation could not be completed."}`);
      if (refresh) {
        await Promise.all([reloadItems?.(), loadRequests()]);
      }
      const outcome = data?.outcome;
      setNotice({ severity: outcome === "pending_review" ? "info" : "success", message: OUTCOME_TEXT[outcome] || successMessage });
      return data;
    } catch (error) {
      if (error.name === "AbortError") setNotice({ severity: "warning", message: "No confirmation was received. The change may or may not have been saved: check the request list before trying again." });
      else setNotice({ severity: "error", message: error.message });
      return null;
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  };

  const submitTransfer = async () => {
    const qty = Number(transfer.quantity);
    if (!transfer.sourceAllocationId || !transfer.destinationAllocationId || !Number.isSafeInteger(qty) || qty <= 0 || transfer.reason.trim().length < 3) {
      setNotice({ severity: "error", message: "Choose source and destination allocations, enter a positive whole quantity, and provide a reason (3–500 characters)." });
      return;
    }
    const result = await submit("/store/requests", "POST", { type: "transfer", ...transfer, quantity: qty }, "Transfer request submitted for approval.", false);
    if (result) {
      setTransfer({ sourceAllocationId: "", destinationAllocationId: "", quantity: "", reason: "" });
      await loadRequests().catch(() => {});
    }
  };

  const submitAdjustment = async () => {
    const delta = Number(adjustment.delta);
    if (!adjustment.allocationId || !Number.isSafeInteger(delta) || delta === 0 || adjustment.reason.trim().length < 3 || adjustment.evidenceDescription.trim().length < 3) {
      setNotice({ severity: "error", message: "Select an allocation, enter a non-zero signed whole-number adjustment, and complete the reason and discrepancy evidence (3–500 characters each)." });
      return;
    }
    const result = await submit("/store/requests", "POST", { type: "adjustment", ...adjustment, delta }, "Adjustment request submitted for approval.", false);
    if (result) {
      setAdjustment({ allocationId: "", delta: "", reason: "", evidenceDescription: "" });
      await loadRequests().catch(() => {});
    }
  };

  const submitReceipt = async () => {
    const quantity = Number(receipt.quantity);
    if (!receipt.itemId || !Number.isSafeInteger(quantity) || quantity <= 0 || !receipt.receiptDate || !receipt.receiptReference.trim() || !receipt.sourceReference.trim() || receipt.evidenceDescription.trim().length < 3) {
      setNotice({ severity: "error", message: "Select an item, enter a positive whole quantity, receipt date, unique receipt reference, source reference, and evidence description (3–500 characters)." });
      return;
    }
    const result = await submit("/store/receipts", "POST", { ...receipt, quantity, ownerId: receipt.ownerId || null }, "Stock receipt recorded.");
    if (result) {
      setReceipt({ itemId: "", ownerId: "", quantity: "", receiptDate: today(), receiptReference: "", sourceReference: "", evidenceDescription: "" });
      // Keep receipt posting separate from repayment: administrators are
      // offered the existing explicit owed-stock settlement flow afterwards.
      onReceiptPosted?.(result.row, quantity);
    }
  };

  const submitAllocation = async () => {
    if (!allocation.itemId) {
      setNotice({ severity: "error", message: "Select an item for the new owner allocation." });
      return;
    }
    const result = await submit(`/store/${allocation.itemId}/allocations`, "POST", { ownerId: allocation.ownerId || null }, "Zero-balance owner allocation created.");
    if (result) setAllocation({ itemId: "", ownerId: "" });
  };

  const reviewRequest = async (requestId, action, payload = {}) => {
    const result = await submit(`/store/requests/${requestId}/${action}`, "PATCH", payload,
      action === "approve" ? "Stock request approved and movements posted." : "Stock request rejected.");
    if (result) setRejecting({ open: false, requestId: "", reason: "" });
  };

  const pendingRequests = requests.filter((request) => request.status === "Pending");
  useEffect(() => { onPendingCount?.(pendingRequests.length); }, [pendingRequests.length, onPendingCount]);
  if (!canUseStore && !canReview) return null;

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="md" fullWidth aria-labelledby="stock-operations-title">
      <DialogTitle id="stock-operations-title" subtitle="Manage stock changes and review requests without leaving the inventory.">Stock Operations</DialogTitle>
      <DialogContent>
      <Typography variant="body2" color="text.secondary" mb={2}>
        Transfers and adjustments require separate administrator approval. Receipts post a stock movement directly. Cross-client borrowing remains in the Supply workflow.
      </Typography>
      {notice.message && <Alert severity={notice.severity || "info"} sx={{ mb: 2 }} onClose={() => setNotice({ severity: "", message: "" })}>{notice.message}</Alert>}
      {inventory.some((row) => row.legacy) && <Alert severity="warning" sx={{ mb: 2 }}>Some legacy stock rows have not been migrated to owner allocations. Run <code>npm run migrate:store</code> on the backend before using stock operations for those items.</Alert>}

      <Tabs variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile value={tab} onChange={(_, next) => setTab(next)} aria-label="Stock operation type" sx={{ mb: 2, borderBottom: `1px solid ${ui.line}`, pt: 0.5, "& .MuiTabs-indicator": { display: "none" }, "& .MuiTab-root": { textTransform: "none", fontWeight: 700, color: a11y.muted, minHeight: 42, px: 1.75, borderTopLeftRadius: 10, borderTopRightRadius: 10, transition: "background-color 0.15s ease, color 0.15s ease" }, "& .MuiTab-root:hover": { backgroundColor: ui.hover, color: colors.grey[100] }, "& .Mui-selected": { color: `${colors.grey[100]} !important`, backgroundColor: ui.wash, boxShadow: `inset 0 -2px 0 ${colors.greenAccent[500]}` } }}>
        <Tab value="requests" label={`Requests (${pendingRequests.length} pending)`} />
        {canUseStore && <Tab value="receipt" label="Record receipt" />}
        {canUseStore && <Tab value="transfer" label="Transfer" />}
        {canUseStore && <Tab value="adjustment" label="Adjustment" />}
        {canUseStore && <Tab value="allocation" label="Owner allocation" />}
      </Tabs>
      {canUseStore && tab !== "requests" && <Box display="grid" gridTemplateColumns="minmax(0,1fr)" gap={2}>
        {tab === "transfer" && <Box sx={{ ...panelSx, p: { xs: 1.5, sm: 2 } }}>
          <Typography component="h3" fontSize="16px" fontWeight={700} mb={1}>Request Stock Transfer</Typography>
          <Stack spacing={1.5}>
            <TextField select size="small" label="Source allocation" value={transfer.sourceAllocationId} onChange={(e) => setTransfer((v) => ({ ...v, sourceAllocationId: e.target.value, destinationAllocationId: "" }))}>
              {allocationRows.map((row) => <MenuItem key={row.allocationId} value={row.allocationId}>{allocationLabel(row)}</MenuItem>)}
            </TextField>
            <TextField select size="small" label="Destination allocation" value={transfer.destinationAllocationId} disabled={!selectedSource} onChange={(e) => setTransfer((v) => ({ ...v, destinationAllocationId: e.target.value }))}>
              {destinations.map((row) => <MenuItem key={row.allocationId ?? row._id} value={row.allocationId ?? row._id}>{allocationLabel(row)}</MenuItem>)}
            </TextField>
            <TextField size="small" label="Quantity to transfer" type="number" inputProps={{ min: 1, step: 1 }} value={transfer.quantity} onChange={(e) => setTransfer((v) => ({ ...v, quantity: e.target.value }))} />
            <TextField size="small" label="Reason (3–500 characters)" multiline minRows={2} value={transfer.reason} onChange={(e) => setTransfer((v) => ({ ...v, reason: e.target.value }))} />
            <Button disabled={busy} variant="contained" onClick={submitTransfer}>Submit Transfer Request</Button>
          </Stack>
        </Box>}

        {tab === "adjustment" && <Box sx={{ ...panelSx, p: { xs: 1.5, sm: 2 } }}>
          <Typography component="h3" fontSize="16px" fontWeight={700} mb={1}>Request Stock Adjustment</Typography>
          <Stack spacing={1.5}>
            <TextField select size="small" label="Stock allocation" value={adjustment.allocationId} onChange={(e) => setAdjustment((v) => ({ ...v, allocationId: e.target.value }))}>
              {allocationRows.map((row) => <MenuItem key={row.allocationId} value={row.allocationId}>{allocationLabel(row)}</MenuItem>)}
            </TextField>
            <TextField size="small" label="Signed quantity change (+ or −)" type="number" inputProps={{ step: 1 }} value={adjustment.delta} onChange={(e) => setAdjustment((v) => ({ ...v, delta: e.target.value }))} />
            <TextField size="small" label="Reason (3–500 characters)" multiline minRows={2} value={adjustment.reason} onChange={(e) => setAdjustment((v) => ({ ...v, reason: e.target.value }))} />
            <TextField size="small" label="Count discrepancy evidence (3–500 characters)" multiline minRows={2} value={adjustment.evidenceDescription} onChange={(e) => setAdjustment((v) => ({ ...v, evidenceDescription: e.target.value }))} />
            <Button disabled={busy} variant="contained" onClick={submitAdjustment}>Submit Adjustment Request</Button>
          </Stack>
        </Box>}

        {tab === "receipt" && <Box sx={{ ...panelSx, p: { xs: 1.5, sm: 2 } }}>
          <Typography component="h3" fontSize="16px" fontWeight={700} mb={1}>Record Stock Receipt</Typography>
          <Stack spacing={1.5}>
            <TextField select size="small" label="Existing item / serial number" value={receipt.itemId} onChange={(e) => setReceipt((v) => ({ ...v, itemId: e.target.value }))}>
              {catalogItems.map((item) => <MenuItem key={item.itemId} value={item.itemId}>{item.stockCode} · {item.serialNumber} · {item.itemType} · {item.machinePart}</MenuItem>)}
            </TextField>
            <TextField select size="small" label="Owner allocation" value={receipt.ownerId} onChange={(e) => setReceipt((v) => ({ ...v, ownerId: e.target.value }))}>
              {owners.map((owner) => <MenuItem key={owner.id || "general"} value={owner.id}>{owner.label}</MenuItem>)}
            </TextField>
            <TextField size="small" label="Quantity received" type="number" inputProps={{ min: 1, step: 1 }} value={receipt.quantity} onChange={(e) => setReceipt((v) => ({ ...v, quantity: e.target.value }))} />
            <TextField size="small" label="Receipt date" type="date" InputLabelProps={{ shrink: true }} value={receipt.receiptDate} onChange={(e) => setReceipt((v) => ({ ...v, receiptDate: e.target.value }))} />
            <TextField size="small" label="Unique receipt line reference" helperText="For example INV-123/01; use the same ID for the same physical receipt line." value={receipt.receiptReference} onChange={(e) => setReceipt((v) => ({ ...v, receiptReference: e.target.value }))} />
            <TextField size="small" label="Source reference" value={receipt.sourceReference} onChange={(e) => setReceipt((v) => ({ ...v, sourceReference: e.target.value }))} />
            <TextField size="small" label="Receipt evidence (3–500 characters)" multiline minRows={2} value={receipt.evidenceDescription} onChange={(e) => setReceipt((v) => ({ ...v, evidenceDescription: e.target.value }))} />
            <Button disabled={busy} variant="contained" onClick={submitReceipt}>Record Receipt</Button>
          </Stack>
        </Box>}

        {tab === "allocation" && <Box sx={{ ...panelSx, p: { xs: 1.5, sm: 2 } }}>
          <Typography component="h3" fontSize="16px" fontWeight={700} mb={1}>Add Owner Allocation</Typography>
          <Typography variant="body2" color="text.secondary" mb={1.5}>Creates a separate zero-quantity balance for an existing item. Use a receipt or approved adjustment to add stock.</Typography>
          <Stack spacing={1.5}>
            <TextField select size="small" label="Existing item" value={allocation.itemId} onChange={(e) => setAllocation((v) => ({ ...v, itemId: e.target.value }))}>
              {catalogItems.map((item) => <MenuItem key={item.itemId} value={item.itemId}>{item.stockCode} · {item.serialNumber} · {item.itemType}</MenuItem>)}
            </TextField>
            <TextField select size="small" label="Owner" value={allocation.ownerId} onChange={(e) => setAllocation((v) => ({ ...v, ownerId: e.target.value }))}>
              {owners.map((owner) => <MenuItem key={owner.id || "general"} value={owner.id}>{owner.label}</MenuItem>)}
            </TextField>
            <Button disabled={busy} variant="outlined" onClick={submitAllocation}>Create Allocation</Button>
          </Stack>
        </Box>}
      </Box>}

      {tab === "requests" && <>
      <Box display="flex" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1}>
        <Typography variant="h6" fontWeight={700}>Stock Operation Requests</Typography>
        <Chip size="small" label={`${pendingRequests.length} pending`} color={pendingRequests.length ? "warning" : "default"} />
      </Box>
      {requests.length === 0 ? (
        <Typography color="text.secondary" variant="body2" mt={1}>No stock operation requests found.</Typography>
      ) : (
        <Stack spacing={1} mt={1.5}>
          {requests.map((request) => {
            const item = request.item || {};
            const source = request.sourceAllocation;
            const destination = request.destinationAllocation;
            const allocationDetails = request.allocation;
            const amount = request.quantity;
            const isOwn = myId && String(request.requestedBy?._id ?? request.requestedBy ?? "") === myId; // the server refuses self-approval; do not offer it
            const correction = request.type === "machine_correction" ? request.correction : null;
            return (
              <Box key={request._id} sx={{ ...panelSx, p: 2, borderLeft: `3px solid ${request.status === "Approved" ? a11y.accent : request.status === "Rejected" ? a11y.danger : a11y.link}` }}>
                <Stack direction={{ xs: "column", md: "row" }} alignItems={{ md: "center" }} justifyContent="space-between" gap={1}>
                  <Box minWidth={0}>
                    <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
                      <Typography fontWeight={700}>{item.stockCode || "Stock item"} · {item.serialNumber || ""}</Typography>
                      <Chip size="small" label={request.type === "machine_correction" ? "machine-type correction" : request.type} />
                      <Chip size="small" label={request.status} color={request.status === "Approved" ? "success" : request.status === "Rejected" ? "error" : "warning"} />
                    </Stack>
                    <Typography variant="body2" color="text.secondary">
                      {request.type === "machine_correction" ? `Correct machine type from ${item.machine || "current type"} to ${correction?.targetMachine || "?"} with new stock code ${correction?.newStockCode || "?"}. Approving issues a NEW serial, moves every balance across with paired movements and links the two records.` : request.type === "transfer" ? `Transfer ${amount} from ${source?.ownerId?.companyName || (source?.ownerType === "general" ? "General Stock" : "Source client")} to ${destination?.ownerId?.companyName || (destination?.ownerType === "general" ? "General Stock" : "Destination client")}` : `Adjustment ${amount > 0 ? "+" : ""}${amount} in ${allocationDetails?.ownerId?.companyName || (allocationDetails?.ownerType === "general" ? "General Stock" : "Client allocation")}`}
                    </Typography>
                    <Typography variant="body2">Reason: {request.reason}</Typography>
                    {request.evidenceDescription && <Typography variant="body2" color="text.secondary">Evidence: {request.evidenceDescription}</Typography>}
                    {request.rejectionReason && <Typography variant="body2" color="error">Rejection: {request.rejectionReason}</Typography>}
                  </Box>
                  {request.status === "Pending" && canReview && isOwn && <Typography variant="caption" color="text.secondary">Another administrator must review your request.</Typography>}
                  {canReview && !isOwn && request.status === "Pending" && (
                    <Stack direction="row" gap={1}>
                      <Button size="small" variant="contained" disabled={busy} onClick={() => reviewRequest(request._id, "approve")}>Approve</Button>
                      <Button size="small" color="error" variant="outlined" disabled={busy} onClick={() => setRejecting({ open: true, requestId: request._id, reason: "" })}>Reject</Button>
                    </Stack>
                  )}
                </Stack>
                <Typography variant="caption" color="text.secondary" display="block" mt={0.5}>
                  Requested {request.createdAt ? new Date(request.createdAt).toLocaleString() : ""} · {request.requestedBy?.firstName || "User"} {request.requestedBy?.surname || ""}
                  {request.reviewedAt ? ` · Reviewed ${new Date(request.reviewedAt).toLocaleString()}` : ""}
                  {request.reviewedBy ? ` by ${request.reviewedBy.firstName || ""} ${request.reviewedBy.surname || ""}` : ""}
                </Typography>
              </Box>
            );
          })}
        </Stack>
      )}

      </>}
      </DialogContent>
      <DialogActions><Button disabled={busy} onClick={onClose}>Close</Button></DialogActions>
      <Dialog open={rejecting.open} onClose={busy ? undefined : () => setRejecting({ open: false, requestId: "", reason: "" })} fullWidth maxWidth="sm">
        <DialogTitle subtitle="Record why the request cannot be approved.">Reject Stock Request</DialogTitle>
        <DialogContent>
          {notice.message && notice.severity === "error" && <Alert severity="error" sx={{ mb: 1 }}>{notice.message}</Alert>}
          <TextField autoFocus fullWidth multiline minRows={3} sx={{ mt: 1 }} label="Rejection reason (3–500 characters)" value={rejecting.reason} onChange={(e) => setRejecting((v) => ({ ...v, reason: e.target.value }))} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRejecting({ open: false, requestId: "", reason: "" })} disabled={busy}>Cancel</Button>
          <Button color="error" variant="contained" disabled={busy || rejecting.reason.trim().length < 3 || rejecting.reason.trim().length > 500} onClick={() => reviewRequest(rejecting.requestId, "reject", { reason: rejecting.reason.trim() })}>Confirm Rejection</Button>
        </DialogActions>
      </Dialog>
    </Dialog>
  );
};

export default StockOperationsPanel;
