// ─────────────────────────────────────────────────────────────────────────────
// supply.workflow.jsx – everything for the approval workflow (FSR-SUP-002 … 017).
//
// Every action here only SENDS A REQUEST. Stock and debt change when a different
// Super Admin approves it (see backend services/supply/). The server re-checks every
// rule; the checks in these dialogs only save the user a round trip.
//
// Dialogs: SupplyRequestDialog · RepaymentDialog · ReversalDialog ·
//          SettlementReversalDialog · ApprovalsDialog
// To support another kind of approval, add its API call to `api` and a small dialog.
// ─────────────────────────────────────────────────────────────────────────────
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Box, Button, Checkbox, CircularProgress, FormControlLabel, MenuItem, Radio, RadioGroup,
  Switch, Tooltip, Typography,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import LocalShippingOutlinedIcon from "@mui/icons-material/LocalShippingOutlined";
import AddOutlinedIcon from "@mui/icons-material/AddOutlined";
import FactCheckOutlinedIcon from "@mui/icons-material/FactCheckOutlined";
import UndoOutlinedIcon from "@mui/icons-material/UndoOutlined";
import SwapHorizOutlinedIcon from "@mui/icons-material/SwapHorizOutlined";
import ReplayOutlinedIcon from "@mui/icons-material/ReplayOutlined";
import RefreshOutlinedIcon from "@mui/icons-material/RefreshOutlined";
import AttachFileOutlinedIcon from "@mui/icons-material/AttachFileOutlined";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import { useDateFormat } from "../settings/dateFormat.logic";
import { API_BASE } from "./supply.owed";
import { matchingRepaymentObligations } from "./repaymentSelection";
import {
  useKit, DialogFrame, Field, Notice, SectionHeading, Block, FileDrop, CancelButton, PrimaryButton,
  SecondaryButton, LinkButton, Meta, Tag, statusLook, btnDangerOutline, btnPositive, NUMERIC, calm,
} from "./supply.ui";
import { isSuperAdmin, isAdminOrSuper } from "../../utils/auth";
import { sendRequest, sharedTransfer } from "../../utils/uploadTransfer";
import { ITEM_TYPES, newLine, nextLine, formatElapsed, itemsOfType, itemLabel, itemTypeOf, hasPartNumber, lineProblems, lineErrorMap, MAX_LINES } from "./supply.lines";

// Africa/Lagos is the business day for supply dates (FSR-SUP-003).
export const lagosToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
const daysBetween = (fromKey, toKey) => Math.round((Date.parse(`${toKey}T00:00:00Z`) - Date.parse(`${fromKey}T00:00:00Z`)) / 86400000);
export const BACKDATE_FREE_DAYS = 30;

const bearer = () => ({ Authorization: `Bearer ${localStorage.getItem("token")}` });
const call = async (path, { method = "GET", body } = {}) => {
  // Requests that carry files report progress / allow cancel (NFSR-SUP-006); the rest are plain fetch().
  const res = await sendRequest(`${API_BASE}${path}`, {
    method,
    headers: body instanceof FormData || body === undefined ? bearer() : { ...bearer(), "Content-Type": "application/json" },
    body: body === undefined || body instanceof FormData ? body : JSON.stringify(body),
    transfer: sharedTransfer,
  });
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch { data = { message: "The server sent an unexpected reply." }; }
  if (!res.ok) throw Object.assign(new Error(data.message || "Request failed."), { code: data.code, lineErrors: data.lineErrors });
  return data;
};
const form = (fields, files = []) => {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => v !== undefined && v !== null && fd.append(k, typeof v === "string" ? v : JSON.stringify(v)));
  files.forEach((f) => fd.append("files", f));
  return fd;
};

export const api = {
  sources: (clientId) => call(`/supply/sources${clientId ? `?clientId=${encodeURIComponent(clientId)}` : ""}`),
  obligations: () => call("/supply/obligations"),
  settlements: (obligationId) => call(`/supply/settlements${obligationId ? `?obligationId=${obligationId}` : ""}`),
  approvals: (status = "pending") => call(`/supply/approvals?status=${status}`),
  withdraw: (id, note) => call(`/supply/approvals/${id}/withdraw`, { method: "POST", body: { note } }),
  decide: (id, decision, note) => call(`/supply/approvals/${id}/${decision}`, { method: "POST", body: { note } }),
  submitSupply: (fields, files) => call("/supply", { method: "POST", body: form(fields, files) }),
  submitReversal: (id, fields, files) => call(`/supply/${id}/reversals`, { method: "POST", body: form(fields, files) }),
  submitRepayment: (fields, files) => call("/supply/owed/repay", { method: "POST", body: form(fields, files) }),
  submitSettlementReversal: (id, fields, files) => call(`/supply/settlements/${id}/reversals`, { method: "POST", body: form(fields, files) }),
};

const newKey = () => (crypto?.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());

// ── shared bits ──────────────────────────────────────────────────────────────
const LIMITS = "Maximum 10 files, 100 MB each / 250 MB total.";

// File picker used by every dialog here (kept under its old name for the callers below).
const EvidenceInput = ({ files, setFiles, label, required }) => (
  <FileDrop
    files={files} setFiles={setFiles} label={label} required={required}
    hint={`Click to choose files, or drag them here. ${LIMITS}`}
  />
);

const useBusy = () => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (fn) => {
    setBusy(true); setError("");
    try { return await fn(); } catch (e) { setError(e.message); return undefined; } finally { setBusy(false); }
  };
  return { busy, error, setError, run };
};

// Every dialog on this page goes through one frame so they all look alike.
const Shell = ({ open, onClose, title, subtitle, icon, busy, children, actions }) => (
  <DialogFrame open={open} onClose={onClose} busy={busy} title={title} subtitle={subtitle} icon={icon} actions={actions}>
    {children}
  </DialogFrame>
);

// A bordered choice row for radios and checkboxes.
const ChoiceRow = ({ selected, children, ...props }) => {
  const { colors, ui, a11y } = useKit();
  return (
    <FormControlLabel
      {...props} label={children}
      sx={{
        m: 0, px: "12px", py: "4px", borderRadius: "8px", alignItems: "center",
        border: `1px solid ${selected ? a11y.link : ui.line}`,
        backgroundColor: selected ? alpha(colors.blueAccent[500], 0.12) : "transparent",
        transition: "border-color .15s ease, background-color .15s ease", ...calm,
        "&:hover": { backgroundColor: selected ? alpha(colors.blueAccent[500], 0.16) : ui.hover },
      }}
    />
  );
};

// ── new supply (FSR-SUP-002 … 007, 018, 031, 033, 035, 036, 038, 039, 043) ───────
// Recipient, date and evidence files are entered ONCE for the whole entry (038, 043). Each
// line has an Item type dropdown (Parts by default) that switches its selector (031);
// consumables are picked by serial number and never ask for a part number (033, 035).
// 1 to 50 lines (036). With `replaceFrom` the entry is a linked correction of a reversed one (018).
export const SupplyRequestDialog = ({ open, onClose, clients, onSubmitted, replaceFrom = null }) => {
  const { colors, a11y } = useKit();
  const { busy, error, setError, run } = useBusy();
  const [clientId, setClientId] = useState("");
  const [supplyDate, setSupplyDate] = useState(lagosToday());
  const [lines, setLines] = useState([newLine()]);
  const [lineErrors, setLineErrors] = useState({});
  const [backdateReason, setBackdateReason] = useState("");
  const [files, setFiles] = useState([]);
  const [sources, setSources] = useState([]);
  const idem = useRef(newKey());
  const openedAt = useRef(0);
  const [focusKey, setFocusKey] = useState(null);

  useEffect(() => {
    if (!open) return;
    idem.current = newKey(); openedAt.current = Date.now(); setFocusKey(null);
    setError(""); setLineErrors({}); setBackdateReason(""); setFiles([]);
    if (replaceFrom) {
      // prefilled from the reversed original; the Super Admin can change anything before sending
      setClientId(String(replaceFrom.client?._id ?? replaceFrom.client?.id ?? ""));
      setSupplyDate(lagosToday());
      setLines((replaceFrom.lines ?? []).map((l) => newLine({ itemType: itemTypeOf(l.itemType), sourceKind: l.sourceKind ?? (l.takenFrom ? "other_client" : l.sourceOwner ? "own_allocation" : "general_stock"), machineId: String(l.sourceMachineId ?? ""), impactAssessment: l.impactAssessment ?? "", storeItemId: String(l.machineAssignment ?? l.storeAllocation?._id ?? l.storeAllocation ?? ""), quantity: String(l.quantity), transferNote: l.transferNote ?? "" })));
    } else {
      setClientId(""); setSupplyDate(lagosToday()); setLines([newLine()]);
    }
  }, [open, replaceFrom]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
    let current = true;
    setSources([]);
    api.sources(clientId).then(data => { if (current) setSources(data); }).catch(e => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [open, clientId]); // eslint-disable-line react-hooks/exhaustive-deps

  const sourceKinds = [{ value: "general_stock", label: "General Stock" }, { value: "own_allocation", label: "Recipient allocation" }, ...(isAdminOrSuper() ? [{ value: "other_client", label: "Another client allocation" }, { value: "machine", label: "Existing machine" }] : [])];
  const byId = useMemo(() => new Map(sources.map((s) => [s.id, s])), [sources]);
  const daysAgo = supplyDate ? daysBetween(supplyDate, lagosToday()) : 0;
  const future = daysAgo < 0;
  const needsEvidence = daysAgo > BACKDATE_FREE_DAYS;
  const setLine = (key, patch) => { setLineErrors({}); setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l))); };
  // stock already used by earlier lines on the same row (039)
  const usedBefore = (idx, id) => lines.slice(0, idx).reduce((n, l) => (l.storeItemId === id ? n + (Number(l.quantity) || 0) : n), 0);

  const submit = () => run(async () => {
    if (!clientId) throw new Error("Choose the client receiving the supply.");
    if (future) throw new Error("The supply date cannot be in the future.");
    if (needsEvidence && (backdateReason.trim().length < 3 || !files.length)) throw new Error("A supply dated more than 30 days ago needs a reason and at least one evidence file.");
    const problems = lineProblems(lines, sources);
    lines.forEach((l, i) => { const s = byId.get(l.storeItemId); if (s && (s.sourceKind !== l.sourceKind || (l.sourceKind === "machine" && s.machineId !== l.machineId))) problems[i] = "Choose an item from the selected source."; });
    if (Object.keys(problems).length) { setLineErrors(problems); throw new Error("Some lines need attention. Nothing was sent."); }
    // only the choice is sent; the server copies description, serial, part number and stock code from the Store
    const payload = lines.map((l) => {
      const s = byId.get(l.storeItemId);
      const cross = s.sourceKind === "other_client";
      return { storeItemId: s.storeItemId, storeAllocationId:s.storeAllocationId, sourceKind: s.sourceKind, itemType: itemTypeOf(l.itemType), quantity: Number(l.quantity), ...(cross ? { takenFromClientId: s.owner.id, transferNote: l.transferNote.trim() } : {}), ...(s.sourceKind === "machine" ? { machineAssignmentId: s.id, transferNote: l.transferNote.trim(), impactAssessment: l.impactAssessment.trim() } : {}) };
    });
    try {
      const r = await api.submitSupply({
        clientId, supplyDate, lines: payload, backdateReason: needsEvidence ? backdateReason.trim() : undefined,
        idempotencyKey: idem.current, ...(replaceFrom ? { replacesId: replaceFrom._id } : {}),
      }, files);
      // NFSR-SUP-021 study mode only: append the elapsed time to the confirmation
      const study = localStorage.getItem("zutradStudy") === "1" ? ` Study timer: ${formatElapsed(Date.now() - openedAt.current)} for ${lines.length} line(s), ${files.length} attachment(s).` : "";
      onSubmitted(`${r.message ?? ""}${study}`);
      onClose();
    } catch (e) {
      if (e.lineErrors?.length) setLineErrors(lineErrorMap(e.lineErrors)); // each failing line shows its own error
      throw e;
    }
  });

  const dirty = Boolean(clientId || files.length || backdateReason || supplyDate !== lagosToday() || lines.length > 1 || lines.some(l => l.storeItemId || l.quantity || l.transferNote));
  const cancelForm = () => { if (!dirty || window.confirm("Discard unsaved supply and selected files?")) { setFiles([]); onClose(); } };
  const grid = { display: "grid", gap: "14px", gridTemplateColumns: { xs: "1fr", sm: "repeat(4, minmax(0, 1fr))" } };
  const span = (n) => ({ gridColumn: { sm: `span ${n}` } });

  return (
    <Shell
      open={open} onClose={cancelForm} busy={busy} icon={<LocalShippingOutlinedIcon />}
      title={replaceFrom ? `Log a replacement for ${replaceFrom.refNo ?? "the reversed entry"}` : "Log a new supply"}
      subtitle="Sent for approval"
      actions={<>
        <CancelButton onClick={cancelForm} disabled={busy} />
        <PrimaryButton onClick={submit} disabled={busy} busy={busy}>{busy ? "Sending…" : "Send for approval"}</PrimaryButton>
      </>}
    >
      <Notice severity="info">
        {replaceFrom ? "This corrects a reversed entry and stays linked to it. " : ""}Nothing is taken out of the Store until a different Super Admin approves this.
      </Notice>

      <SectionHeading>Entry details</SectionHeading>
      <Box sx={{ display: "grid", gap: "14px", gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" } }}>
        <Field select label="Client receiving the supply" value={clientId} onChange={(e) => setClientId(e.target.value)}>
          {clients.filter((c) => c.isActive !== false).map((c) => <MenuItem key={c.id} value={c.id}>{c.companyName}</MenuItem>)}
        </Field>
        <Field
          type="date" label="Supply date" value={supplyDate} onChange={(e) => setSupplyDate(e.target.value)}
          error={future} helperText={future ? "Cannot be in the future" : "Applies to every line"}
        />
      </Box>

      {needsEvidence && (
        <Block accent={colors.redAccent[400]} title="Backdated supply">
          <Notice severity="warning">This date is more than 30 days ago. Give a reason and attach the source evidence.</Notice>
          <Field label="Backdate reason (3 to 500 characters)" value={backdateReason} onChange={(e) => setBackdateReason(e.target.value)} multiline minRows={2} inputProps={{ maxLength: 500 }} />
          <EvidenceInput files={files} setFiles={setFiles} label="Attach evidence" required />
        </Block>
      )}

      <SectionHeading right={<Typography role="status" aria-live="polite" fontSize="12px" color={a11y.muted} sx={NUMERIC}>{lines.length} of {MAX_LINES} {lines.length === 1 ? "line" : "lines"}</Typography>}>
        Supply lines
      </SectionHeading>

      {lines.map((l, idx) => {
        const s = byId.get(l.storeItemId);
        const left = s ? s.available - usedBefore(idx, l.storeItemId) : null;
        const cross = s?.sourceKind === "other_client";
        const machine = l.sourceKind === "machine";
        const machines = [...new Map(sources.filter(p => p.sourceKind === "machine").map(p => [p.machineId, p])).values()];
        const options = itemsOfType(sources, itemTypeOf(l.itemType)).filter(p => p.sourceKind === l.sourceKind && (!machine || p.machineId === l.machineId));
        const lineError = lineErrors[idx];
        const itemLabelText = machine ? "Assigned machine part" : hasPartNumber(l.itemType) ? "Part from the Store" : "Consumable (by serial number)";
        return (
          <Block
            key={l.key} aria-label={`Supply line ${idx + 1} of ${lines.length}`} title={`Line ${idx + 1}`}
            accent={lineError ? colors.redAccent[400] : a11y.link}
            right={lines.length > 1 && (
              <Button size="small" aria-label={`Remove line ${idx + 1}`} sx={btnDangerOutline(colors, a11y)}
                onClick={() => { setLineErrors({}); setLines((ls) => ls.filter((x) => x.key !== l.key)); }}>
                Remove
              </Button>
            )}
          >
            <Box sx={grid}>
              <Field select label="Taken from" value={l.sourceKind} sx={span(2)}
                onChange={e => setLine(l.key, { sourceKind: e.target.value, storeItemId: "", machineId: "", transferNote: "", impactAssessment: "", ...(e.target.value === "machine" ? { itemType: "part" } : {}) })}>
                {sourceKinds.map(k => <MenuItem key={k.value} value={k.value}>{k.label}</MenuItem>)}
              </Field>
              <Field select label="Item type" value={itemTypeOf(l.itemType)}
                onChange={(e) => { if (!l.storeItemId || window.confirm("Change item type and clear the selected item?")) setLine(l.key, { itemType: e.target.value, storeItemId: "", transferNote: "", search: "" }); }}>
                {ITEM_TYPES.filter(t => !machine || t.value === "part").map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}
              </Field>
              <Field label="Quantity" type="number" value={l.quantity} inputProps={{ min: 1, step: 1 }}
                onChange={(e) => setLine(l.key, { quantity: e.target.value })}
                error={!!s && Number(l.quantity) > left} helperText={s ? `${left} available` : ""} />

              {machine && !machines.length && <Box sx={span(4)}><Notice severity="info">No machine with available assigned parts is configured.</Notice></Box>}
              {machine && (
                <Field select label="Source machine" value={l.machineId} sx={span(4)}
                  onChange={e => setLine(l.key, { machineId: e.target.value, storeItemId: "", transferNote: "", impactAssessment: "" })}>
                  {machines.map(m => <MenuItem key={m.machineId} value={m.machineId}>{m.owner.companyName} · {m.machineSerial}</MenuItem>)}
                </Field>
              )}

              <Field label="Search serial, description or stock code" value={l.search ?? ""} sx={span(1)} onChange={e => setLine(l.key, { search: e.target.value })} />
              <Field select label={itemLabelText} value={l.storeItemId} sx={span(3)} autoFocus={l.key === focusKey}
                onChange={(e) => setLine(l.key, { storeItemId: e.target.value, transferNote: "" })}>
                {options.filter(p => p.id === l.storeItemId || [p.serialNumber, p.goodsSupplied, p.stockCode, p.partNumber].some(v => String(v ?? "").toLowerCase().includes(String(l.search ?? "").toLowerCase()))).map((p) => <MenuItem key={p.id} value={p.id}>{itemLabel(p)}</MenuItem>)}
              </Field>
            </Box>

            {s && (
              <Typography fontSize="12.5px" color={a11y.muted} lineHeight={1.55}>
                Description{hasPartNumber(s.itemType) ? ", part number" : ""}, machine and stock code come from the Store: {s.goodsSupplied}{hasPartNumber(s.itemType) && s.partNumber ? ` · ${s.partNumber}` : ""}{s.machine ? ` · ${s.machine}` : ""}{s.stockCode ? ` · ${s.stockCode}` : ""}
              </Typography>
            )}

            {(cross || machine) && (
              <>
                <Notice severity="warning">{machine ? "The borrowed quantity must be restored to this machine." : `This is ${s.owner.companyName}’s stock. We will owe them the same quantity back.`}</Notice>
                <Field label="Justification (3 to 500 characters)" value={l.transferNote} multiline minRows={2} inputProps={{ maxLength: 500 }}
                  onChange={(e) => setLine(l.key, { transferNote: e.target.value })} />
              </>
            )}
            {machine && (
              <Field label="Impact on the source machine (3 to 500 characters)" value={l.impactAssessment} multiline minRows={2} inputProps={{ maxLength: 500 }}
                onChange={e => setLine(l.key, { impactAssessment: e.target.value })} />
            )}

            {s && Number(l.quantity) > left && (() => {
              const alts = sources.filter(p => p.id !== s.id && itemTypeOf(p.itemType) === itemTypeOf(s.itemType) && (hasPartNumber(s.itemType) ? p.partNumber && p.partNumber === s.partNumber : p.goodsSupplied === s.goodsSupplied) && p.machine === s.machine && p.available - usedBefore(idx, p.id) >= Number(l.quantity));
              return (
                <Box>
                  <Typography fontSize="12.5px" color={a11y.muted} mb="8px">Eligible alternatives (choose explicitly):</Typography>
                  <Box display="flex" flexWrap="wrap" gap="8px">
                    {alts.map(p => (
                      <SecondaryButton key={p.id} onClick={() => setLine(l.key, { storeItemId: p.id, sourceKind: p.sourceKind, machineId: p.machineId ?? "", transferNote: "", impactAssessment: "" })}>
                        {p.owner?.companyName ?? "General Stock"} {p.machineSerial ?? ""} · {p.available} available
                      </SecondaryButton>
                    ))}
                  </Box>
                </Box>
              );
            })()}

            {lineError && <Notice severity="error" role="alert">{lineError}</Notice>}
          </Block>
        );
      })}

      <Box>
        <SecondaryButton startIcon={<AddOutlinedIcon />} onClick={() => { const nl = nextLine(lines); setFocusKey(nl.key); setLines((ls) => [...ls, nl]); }} disabled={lines.length >= MAX_LINES}>
          Add line ({lines.length}/{MAX_LINES})
        </SecondaryButton>
      </Box>

      {!needsEvidence && (
        <>
          <SectionHeading>Attachments</SectionHeading>
          <EvidenceInput files={files} setFiles={setFiles} label="Attach files (optional, shared by every line)" />
        </>
      )}
      {error && <Notice severity="error" role="alert">{error}</Notice>}
    </Shell>
  );
};

// ── repayment (FSR-SUP-011, 012) ─────────────────────────────────────────────
export const RepaymentDialog = ({ open, item, onClose, onSubmitted }) => {
  const { a11y, colors } = useKit();
  const { busy, error, setError, run } = useBusy();
  const [obligations, setObligations] = useState([]);
  const [obId, setObId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [sourceKind, setSourceKind] = useState("external_receipt");
  const [sourceItemId, setSourceItemId] = useState("");
  const [receiptRef, setReceiptRef] = useState("");
  const [receiptMachineType, setReceiptMachineType] = useState("");
  const [note, setNote] = useState("");
  const [files, setFiles] = useState([]);
  const idem = useRef(newKey());

  useEffect(() => {
    if (!open || !item) return;
    idem.current = newKey();
    setQuantity(""); setSourceKind("external_receipt"); setSourceItemId(""); setReceiptRef(""); setReceiptMachineType(""); setNote(""); setFiles([]); setError("");
    let cancelled = false;
    setObligations([]); setObId("");
    api.obligations().then((all) => {
      if (cancelled) return;
      const mine = matchingRepaymentObligations(all, item);
      setObligations(mine); setObId(mine[0]?.id ?? "");
    }).catch((e) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [open, item]); // eslint-disable-line react-hooks/exhaustive-deps

  const ob = obligations.find((o) => o.id === obId);
  const candidates = (ob?.candidates ?? []).filter((c) => c.sourceKind === sourceKind);
  const submit = () => run(async () => {
    if (!ob) throw new Error("Choose the obligation being repaid.");
    const q = Number(quantity);
    if (!Number.isInteger(q) || q <= 0) throw new Error("Enter a positive whole number.");
    if (q > ob.outstanding) throw new Error(`Only ${ob.outstanding} is outstanding.`);
    if (sourceKind === "external_receipt" && (!receiptRef.trim() || !files.length)) throw new Error("Enter the receipt reference and attach the receipt.");
    if (sourceKind !== "external_receipt" && !sourceItemId) throw new Error("Choose the stock the repayment comes from.");
    const r = await api.submitRepayment({
      obligationId: ob.id, quantity: q, sourceKind, note: note.trim() || undefined, idempotencyKey: idem.current,
      ...(sourceKind === "external_receipt" ? { receiptRef: receiptRef.trim(), receiptMachineType } : { sourceAllocationId:sourceItemId }),
    }, sourceKind === "external_receipt" ? files : []);
    onSubmitted(r.message);
    onClose();
  });

  const sourceChoices = [
    ["external_receipt", "Stock received from outside (receipt)"],
    ["general_stock", "From General Stock"],
    ["borrower_stock", "From the borrower's own stock"],
  ];

  return (
    <Shell open={open} onClose={onClose} busy={busy} icon={<SwapHorizOutlinedIcon />} title="Request a repayment" subtitle="Sent for approval"
      actions={<>
        <CancelButton onClick={onClose} disabled={busy} />
        <PrimaryButton onClick={submit} disabled={busy || !ob} busy={busy}>{busy ? "Sending…" : "Send for approval"}</PrimaryButton>
      </>}>
      <Block accent={a11y.accent}>
        <Box component="dl" m={0} display="grid" gap="12px 20px" gridTemplateColumns={{ xs: "repeat(2, minmax(0, 1fr))", sm: "repeat(3, minmax(0, 1fr))" }}>
          <Meta label="Owed to" colors={colors} muted={a11y.muted}>{ob?.sourceClient?.companyName ?? item?.client?.companyName ?? "Choose an obligation"}{(ob?.sourceMachineSerial ?? item?.sourceMachineSerial) ? ` / machine ${ob?.sourceMachineSerial ?? item?.sourceMachineSerial}` : ""}</Meta>
          <Meta label="Goods" colors={colors} muted={a11y.muted}>{item?.goodsSupplied}</Meta>
          <Meta label="Serial" colors={colors} muted={a11y.muted}>{item?.serialNumber}</Meta>
          {ob && <Meta label={ob.refNo} colors={colors} muted={a11y.muted} wide>{ob.settlementStatus ?? "Outstanding"}: {ob.outstanding} of {ob.quantity}</Meta>}
        </Box>
      </Block>

      {obligations.length > 1 && (
        <Field select label="Obligation" value={obId} onChange={(e) => setObId(e.target.value)}>
          {obligations.map((o) => <MenuItem key={o.id} value={o.id}>{o.refNo} · {o.sourceClient?.companyName ?? "Unknown lender"}{o.sourceMachineSerial ? ` / ${o.sourceMachineSerial}` : ""} · {o.outstanding} outstanding · borrowed by {o.borrowerClient?.companyName ?? "unknown"}</MenuItem>)}
        </Field>
      )}
      {!obligations.length && !error && <Notice severity="info">No open obligation was found for this part.</Notice>}

      <Field type="number" label="Quantity" value={quantity} onChange={(e) => setQuantity(e.target.value)} inputProps={{ min: 1, max: ob?.outstanding, step: 1 }} />

      <SectionHeading>Where the repayment comes from</SectionHeading>
      <RadioGroup value={sourceKind} onChange={(e) => { setSourceKind(e.target.value); setSourceItemId(""); }} sx={{ gap: "8px" }}>
        {sourceChoices.map(([v, label]) => (
          <ChoiceRow key={v} value={v} selected={sourceKind === v} control={<Radio size="small" />}>{label}</ChoiceRow>
        ))}
      </RadioGroup>

      {sourceKind === "external_receipt" ? (
        <>
          <Field label="Unique receipt line reference" helperText="For example INV-123/01; do not reuse a Store receipt line." value={receiptRef} onChange={(e) => setReceiptRef(e.target.value)} inputProps={{ maxLength: 100 }} />
          {ob?.machineAssignment && <Field label="Received part machine type" value={receiptMachineType} onChange={e => setReceiptMachineType(e.target.value)} />}
          <EvidenceInput files={files} setFiles={setFiles} label="Attach receipt" required />
        </>
      ) : (
        <>
          <Field select label="Source stock (same part number)" value={sourceItemId} onChange={(e) => setSourceItemId(e.target.value)}>
            {candidates.map((c) => <MenuItem key={c.id} value={c.id}>{c.serialNumber} · {c.available} available</MenuItem>)}
          </Field>
          {!candidates.length && (
            <Typography fontSize="12.5px" color={a11y.muted} lineHeight={1.55}>
              No matching stock is available. Stock held for another client can only be used through an approved borrowing transaction.
            </Typography>
          )}
        </>
      )}
      <Field label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} multiline minRows={2} inputProps={{ maxLength: 500 }} />
      {error && <Notice severity="error" role="alert">{error}</Notice>}
    </Shell>
  );
};

// ── reverse a posted supply (FSR-SUP-016) ────────────────────────────────────
export const ReversalDialog = ({ open, supply, onClose, onSubmitted }) => {
  const { busy, error, setError, run } = useBusy();
  const [picked, setPicked] = useState([]);
  const [reasonType, setReasonType] = useState("returned_goods");
  const [reason, setReason] = useState("");
  const [restoreStock, setRestoreStock] = useState(true);
  const [confirmed, setConfirmed] = useState(false);
  const [files, setFiles] = useState([]);
  const idem = useRef(newKey());
  const postedLines = (supply?.lines ?? []).filter((l) => l.status === "posted");
  const mustRestore = postedLines.some(l => picked.includes(l._id) && l.machineAssignment);

  useEffect(() => {
    if (!open) return;
    idem.current = newKey();
    setPicked(postedLines.map((l) => l._id)); setReasonType("returned_goods"); setReason(""); setRestoreStock(true); setConfirmed(false); setFiles([]); setError("");
  }, [open, supply]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = () => run(async () => {
    if (!picked.length) throw new Error("Choose at least one line.");
    if (reason.trim().length < 3) throw new Error("Enter a reason (3 to 500 characters).");
    if (!files.length) throw new Error("Attach evidence of the returned goods or the erroneous posting.");
    if (!confirmed) throw new Error("Tick the box to confirm.");
    const r = await api.submitReversal(supply._id, { lineIds: picked, reasonType, reason: reason.trim(), restoreStock: String(mustRestore || restoreStock), confirmed: "true", idempotencyKey: idem.current }, files);
    onSubmitted(r.message);
    onClose();
  });

  return (
    <Shell open={open} onClose={onClose} busy={busy} icon={<UndoOutlinedIcon />} title={`Reverse supply ${supply?.refNo ?? ""}`} subtitle="Sent for approval"
      actions={<>
        <CancelButton onClick={onClose} disabled={busy} />
        <PrimaryButton danger onClick={submit} disabled={busy} busy={busy}>{busy ? "Sending…" : "Send reversal for approval"}</PrimaryButton>
      </>}>
      <Notice severity="info">The original entry stays visible, marked Reversed, once a different Super Admin approves.</Notice>
      <SectionHeading>Lines to reverse</SectionHeading>
      <Box display="flex" flexDirection="column" gap="8px">
        {postedLines.map((l) => (
          <ChoiceRow key={l._id} selected={picked.includes(l._id)}
            control={<Checkbox size="small" checked={picked.includes(l._id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, l._id] : p.filter((x) => x !== l._id)))} />}>
            {`${l.serialNumber} · ${l.goodsSupplied} · qty ${l.quantity}${l.takenFrom ? " · borrowed" : ""}`}
          </ChoiceRow>
        ))}
      </Box>
      <Field select label="Why" value={reasonType} onChange={(e) => { setReasonType(e.target.value); setRestoreStock(e.target.value === "returned_goods"); }}>
        <MenuItem value="returned_goods">The goods were returned</MenuItem>
        <MenuItem value="erroneous_posting">The posting was a mistake</MenuItem>
      </Field>
      <Field label="Reason (3 to 500 characters)" value={reason} onChange={(e) => setReason(e.target.value)} multiline minRows={2} inputProps={{ maxLength: 500 }} />
      <ChoiceRow selected={mustRestore || restoreStock} control={<Switch size="small" checked={mustRestore || restoreStock} disabled={mustRestore} onChange={(e) => setRestoreStock(e.target.checked)} />}>
        Put the stock back at its source
      </ChoiceRow>
      <EvidenceInput files={files} setFiles={setFiles} label="Attach evidence" required />
      <ChoiceRow selected={confirmed} control={<Checkbox size="small" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />}>
        I confirm this supply should be reversed
      </ChoiceRow>
      {error && <Notice severity="error" role="alert">{error}</Notice>}
    </Shell>
  );
};

// ── reverse a repayment (FSR-SUP-017) ────────────────────────────────────────
export const SettlementReversalDialog = ({ open, onClose, onSubmitted }) => {
  const { busy, error, setError, run } = useBusy();
  const [rows, setRows] = useState([]);
  const [pick, setPick] = useState("");
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [files, setFiles] = useState([]);
  const idem = useRef(newKey());
  useEffect(() => {
    if (!open) return;
    idem.current = newKey(); setPick(""); setReason(""); setConfirmed(false); setFiles([]); setError("");
    api.settlements().then((r) => setRows(r.filter((x) => !x.reversed))).catch((e) => setError(e.message));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = () => run(async () => {
    if (!pick) throw new Error("Choose the repayment to reverse.");
    if (reason.trim().length < 3) throw new Error("Enter a reason (3 to 500 characters).");
    if (!files.length) throw new Error("Attach evidence documenting the reversal.");
    if (!confirmed) throw new Error("Tick the box to confirm.");
    const r = await api.submitSettlementReversal(pick, { reason: reason.trim(), confirmed: "true", idempotencyKey: idem.current }, files);
    onSubmitted(r.message); onClose();
  });
  return (
    <Shell open={open} onClose={onClose} busy={busy} icon={<ReplayOutlinedIcon />} title="Reverse a repayment" subtitle="Sent for approval"
      actions={<>
        <CancelButton onClick={onClose} disabled={busy} />
        <PrimaryButton danger onClick={submit} disabled={busy} busy={busy}>{busy ? "Sending…" : "Send for approval"}</PrimaryButton>
      </>}>
      <Notice severity="info">The stock the repayment added is taken back out, so there must be enough of it. A different Super Admin must approve.</Notice>
      <Field select label="Repayment" value={pick} onChange={(e) => setPick(e.target.value)}>
        {rows.map((r) => <MenuItem key={r._id} value={r._id}>{r.serialNumber} · {r.qtyChange} units · {r.sourceKind || "recorded"}{r.receiptRef ? ` · ${r.receiptRef}` : ""} · {new Date(r.createdAt).toLocaleDateString()}</MenuItem>)}
      </Field>
      <Field label="Reason (3 to 500 characters)" value={reason} onChange={(e) => setReason(e.target.value)} multiline minRows={2} inputProps={{ maxLength: 500 }} />
      <EvidenceInput files={files} setFiles={setFiles} label="Attach evidence" required />
      <ChoiceRow selected={confirmed} control={<Checkbox size="small" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />}>
        I confirm this repayment should be reversed
      </ChoiceRow>
      {error && <Notice severity="error" role="alert">{error}</Notice>}
    </Shell>
  );
};

// ── approvals queue ──────────────────────────────────────────────────────────
const KIND_LABEL = { write_off: "Debt write-off", bulk_reversal: "Bulk reversal", supply: "New supply", supply_reversal: "Supply reversal", repayment: "Repayment", settlement_reversal: "Repayment reversal" };
const REQUEST_STATUS = { pending: ["Awaiting approval", "pending_approval"], approved: ["Approved", "posted"], rejected: ["Rejected", "rejected"], withdrawn: ["Cancelled", "withdrawn"], expired:["Expired","withdrawn"] };
const fullNameOf = (u) => `${u?.firstName ?? ""} ${u?.surname ?? ""}`.trim() || "-";

export const ApprovalsDialog = ({ open, onClose, currentUserId, onChanged }) => {
  const { colors, a11y, ui } = useKit();
  const { formatDateTime } = useDateFormat();
  const { busy, error, setError, run } = useBusy();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [rejecting, setRejecting] = useState(null);
  const [requestStatus, setRequestStatus] = useState("pending");
  const [note, setNote] = useState("");
  const sa = isSuperAdmin();

  const load = async () => {
    setLoading(true);
    try { setRows(await api.approvals(requestStatus)); } catch (e) { setError(e.message); } finally { setLoading(false); }
  };
  useEffect(() => { if (open) { setError(""); setRejecting(null); setNote(""); load(); } }, [open, requestStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  const decide = (id, decision, n) => run(async () => {
    await api.decide(id, decision, n);
    setRejecting(null); setNote("");
    await load(); onChanged?.();
  });
  const download = (a, e) => run(async () => {
    const r = await fetch(`${API_BASE}/supply/approvals/${a.id}/evidence/${encodeURIComponent(e.storedName)}`, { headers: bearer() });
    if (!r.ok) throw new Error("Evidence could not be downloaded.");
    const url = URL.createObjectURL(await r.blob());
    const link = document.createElement("a"); link.href = url; link.download = e.name; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const text = { fontSize: "13px", color: colors.grey[200], lineHeight: 1.6 };
  const label = { fontWeight: 600, color: colors.grey[100] };

  return (
    <Shell open={open} onClose={onClose} busy={busy} icon={<FactCheckOutlinedIcon />}
      title={sa ? "Waiting for approval" : "Your requests waiting for approval"}
      subtitle={sa ? "A different Super Admin must decide each request" : "Requests you have sent and where they stand"}
      actions={<CancelButton onClick={onClose}>Close</CancelButton>}>
      <Box display="flex" alignItems="center" gap="12px" flexWrap="wrap">
        <Box flex="1 1 220px" maxWidth={{ sm: 300 }}>
          <Field select label="Request status" value={requestStatus} onChange={e => setRequestStatus(e.target.value)}>
            {[["pending", "Awaiting approval"], ["approved", "Approved"], ["rejected", "Rejected"], ["withdrawn", "Cancelled"], ["expired","Expired"], ["all", "All"]].map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
          </Field>
        </Box>
        <SecondaryButton startIcon={<RefreshOutlinedIcon />} onClick={load} disabled={loading}>Refresh</SecondaryButton>
        <Typography fontSize="12.5px" color={a11y.muted} ml="auto" sx={NUMERIC} role="status">
          {loading ? "Loading…" : `${rows.length} ${rows.length === 1 ? "request" : "requests"}`}
        </Typography>
      </Box>

      {loading && <Box display="flex" justifyContent="center" py="24px" role="status"><CircularProgress size={22} color="secondary" /></Box>}
      {!loading && !rows.length && (
        <Box textAlign="center" py="32px" sx={{ border: `1px dashed ${ui.lineStrong}`, borderRadius: "8px" }}>
          <FactCheckOutlinedIcon sx={{ fontSize: 36, color: colors.grey[500] }} />
          <Typography fontSize="14px" color={colors.grey[200]} mt="6px">Nothing is waiting.</Typography>
        </Box>
      )}

      <Box display="flex" flexDirection="column" gap="12px">
        {rows.map((a) => {
          const mine = String(a.requestedBy?._id) === String(currentUserId);
          const s = a.summary;
          const [statusLabel, statusKey] = REQUEST_STATUS[a.status] ?? [a.status, "withdrawn"];
          const look = statusLook(statusKey, colors, a11y);
          const headline = s?.recipient ?? s?.owedTo ?? KIND_LABEL[a.kind] ?? a.kind;
          return (
            <Box key={a.id} component="article" aria-label={`${KIND_LABEL[a.kind] ?? a.kind} ${a.refNo ?? ""}`}
              sx={{ borderRadius: "8px", border: `1px solid ${ui.line}`, borderLeft: `4px solid ${look.edge}`, backgroundColor: ui.wash, overflow: "hidden" }}>
              <Box sx={{ p: { xs: "14px", sm: "16px 20px" } }}>
                <Box display="flex" justifyContent="space-between" alignItems="flex-start" gap="10px 16px" flexWrap="wrap">
                  <Box minWidth={0} flex="1 1 240px">
                    <Typography component="h3" color={a11y.accent} fontWeight={700} fontSize="15px" lineHeight={1.35} sx={{ wordBreak: "break-word" }}>{headline}</Typography>
                    <Typography color={a11y.muted} fontSize="12.5px" mt="3px" sx={{ ...NUMERIC, wordBreak: "break-all" }}>{a.refNo} · {a.id}</Typography>
                  </Box>
                  <Box display="flex" gap="6px" flexWrap="wrap">
                    <Tag label={KIND_LABEL[a.kind] ?? a.kind} color={colors.grey[200]} border={ui.lineStrong} />
                    <Tag label={statusLabel} bg={look.bg} color={look.text} />
                  </Box>
                </Box>

                <Box component="dl" m={0} mt="14px" display="grid" gap="12px 20px" gridTemplateColumns={{ xs: "repeat(2, minmax(0, 1fr))", md: "repeat(3, minmax(0, 1fr))" }}>
                  <Meta label="Requested by" colors={colors} muted={a11y.muted}>{fullNameOf(a.requestedBy)}</Meta>
                  <Meta label="Requested on" colors={colors} muted={a11y.muted}>{formatDateTime(a.createdAt)}</Meta>
                  {a.decidedBy && <Meta label="Reviewed by" colors={colors} muted={a11y.muted}>{fullNameOf(a.decidedBy)}</Meta>}
                  {s && (a.kind === "supply" || a.kind === "supply_reversal") && <Meta label="Supply date" colors={colors} muted={a11y.muted}>{s.supplyDate}</Meta>}
                  {s?.refNo && (a.kind === "supply" || a.kind === "supply_reversal") && <Meta label="Supply" colors={colors} muted={a11y.muted}>{s.refNo}</Meta>}
                </Box>

                {s && (a.kind === "supply" || a.kind === "supply_reversal") && s.lines?.length > 0 && (
                  <Box mt="14px" sx={{ border: `1px solid ${ui.line}`, borderRadius: "6px" }}>
                    {s.lines.map((l, i) => (
                      <Box key={l.id} sx={{ ...text, px: "12px", py: "8px", borderTop: i ? `1px solid ${ui.line}` : "none", ...NUMERIC }}>
                        <Box component="span" sx={label}>{l.itemType === "consumable" ? "Consumable " : ""}{l.serialNumber} · {l.goodsSupplied}</Box> · qty {l.quantity}
                        {l.sourceMachineSerial ? ` · machine ${l.sourceMachineSerial} · impact: ${l.impactAssessment} · justification: ${l.transferNote}` : l.takenFrom ? " · from another client’s stock" : ""}
                        {l.status === "reversed" ? " (reversed)" : ""}
                      </Box>
                    ))}
                  </Box>
                )}
                {s && a.kind === "repayment" && (
                  <Typography sx={{ ...text, mt: "14px" }}>
                    <Box component="span" sx={label}>{a.payload.quantity} × {s.goodsSupplied} ({s.serialNumber})</Box> to {s.owedTo}, borrowed by {s.borrower ?? "unknown"} · {String(a.payload.sourceKind).replace("_", " ")}{a.payload.receiptRef ? ` · receipt ${a.payload.receiptRef}` : ""}
                  </Typography>
                )}
                {a.kind === "write_off" && (
                  <Typography sx={{ ...text, mt: "14px" }}>
                    <Box component="span" sx={label}>{a.payload.quantity} units · {s?.owedTo} · {s?.goodsSupplied}</Box> · {a.payload.stockTreatment} · {a.payload.authorityType}: {a.payload.authorityReference} · Recovery: {a.payload.recoveryEvidence} · Financial reference: {a.payload.financialReference || "not supplied"}
                  </Typography>
                )}
                {a.kind === "bulk_reversal" && (
                  <Box mt="14px">
                    <Typography sx={{ ...text, ...label }}>{a.result?.processing || "Preview"} · {a.payload.reasonType} · restore stock: {String(a.payload.restoreStock)}</Typography>
                    <Box mt="8px" sx={{ border: `1px solid ${ui.line}`, borderRadius: "6px" }}>
                      {(a.result?.items ?? a.payload.items ?? []).map((i, n) => (
                        <Typography key={n} sx={{ ...text, fontSize: "12.5px", px: "12px", py: "6px", borderTop: n ? `1px solid ${ui.line}` : "none" }}>
                          {i.supplyId} / {i.lineId || "entry"}: {i.status ?? (i.eligible ? "eligible" : "ineligible")} {i.outcome?.message || i.message || ""}
                        </Typography>
                      ))}
                    </Box>
                  </Box>
                )}

                {s?.backdateReason && <Typography sx={{ ...text, mt: "12px" }}><Box component="span" sx={label}>Backdate reason: </Box>{s.backdateReason}</Typography>}
                {a.reason && <Typography sx={{ ...text, mt: "8px" }}><Box component="span" sx={label}>Reason: </Box>{a.reason}</Typography>}

                {a.evidence?.length > 0 && (
                  <Box mt="12px" display="flex" alignItems="center" gap="6px" flexWrap="wrap">
                    <Typography fontSize="12.5px" color={a11y.muted} mr="4px">Evidence</Typography>
                    {a.evidence.map(e => (
                      <LinkButton key={e.storedName} startIcon={<AttachFileOutlinedIcon sx={{ fontSize: 16 }} />} onClick={() => download(a, e)}>{e.name}</LinkButton>
                    ))}
                  </Box>
                )}

                {a.status === "pending" && ((sa) || mine) && (
                  <Box display="flex" justifyContent="space-between" alignItems="center" gap="8px" flexWrap="wrap" mt="16px" pt="14px" sx={{ borderTop: `1px solid ${ui.line}` }}>
                    <Box>
                      {mine && (
                        <Tooltip title="Take your own request back. Nothing was posted, so no second Super Admin is needed.">
                          <span><SecondaryButton disabled={busy} onClick={() => run(async () => { await api.withdraw(a.id); await load(); onChanged?.(); })}>Withdraw my request</SecondaryButton></span>
                        </Tooltip>
                      )}
                    </Box>
                    {sa && (
                      <Box display="flex" gap="8px" flexWrap="wrap">
                        <Tooltip title={mine ? "A different Super Admin must decide your own request" : ""}>
                          <span><Button size="small" startIcon={<CancelOutlinedIcon />} disabled={busy || mine} sx={btnDangerOutline(colors, a11y)} variant="outlined" onClick={() => { setRejecting(a.id); setNote(""); }}>Reject</Button></span>
                        </Tooltip>
                        <Tooltip title={mine ? "A different Super Admin must decide your own request" : ""}>
                          <span><Button size="small" startIcon={<CheckCircleOutlineIcon />} disabled={busy || mine} sx={btnPositive(colors)} variant="contained" onClick={() => decide(a.id, "approve")}>Approve</Button></span>
                        </Tooltip>
                      </Box>
                    )}
                  </Box>
                )}

                {rejecting === a.id && (
                  <Box display="flex" gap="8px" mt="12px" alignItems="flex-start" flexWrap="wrap">
                    <Box flex="1 1 260px"><Field label="Why is it rejected? (3 to 500 characters)" value={note} onChange={(e) => setNote(e.target.value)} /></Box>
                    <PrimaryButton danger disabled={busy} onClick={() => decide(a.id, "reject", note)} sx={{ mt: "10px" }}>Confirm</PrimaryButton>
                    <CancelButton onClick={() => setRejecting(null)} sx={{ mt: "10px" }} />
                  </Box>
                )}
              </Box>
            </Box>
          );
        })}
      </Box>
      {error && <Notice severity="error" role="alert">{error}</Notice>}
    </Shell>
  );
};
