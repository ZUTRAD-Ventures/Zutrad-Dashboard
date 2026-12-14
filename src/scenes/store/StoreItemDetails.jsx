import { useCallback, useEffect, useState } from "react";
import { Alert, Box, Checkbox, Divider, FormControlLabel, IconButton, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography, Chip, CircularProgress, TableContainer } from "@mui/material";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Section, useStoreUi } from "./store.ui";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import { api } from "./storeApi";

// FSR-STO-011 details, FSR-STO-061..069 assignments, FSR-STO-010 archive/restore,
// FSR-STO-077 machine-type correction request. All rules are enforced by the
// server; this screen only offers the actions and shows the server's reasons.
const fmt = (d) => (d ? new Date(d).toLocaleString() : "—");


const StoreItemDetails = ({ itemId, open, onClose, clients, categories, canAssign, canRequest, isSuper, onChanged }) => {
  const { panelSx, a11y } = useStoreUi();
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [assign, setAssign] = useState({ allocationId: "", machineId: "", quantity: "1" });
  const [act, setAct] = useState(null); // { kind: "release"|"move", assignment }
  const [actForm, setActForm] = useState({ quantity: "1", reason: "", toMachineId: "" });
  const [contact, setContact] = useState(null);
  const [contactUsers, setContactUsers] = useState([]);
  const [archiveAck, setArchiveAck] = useState(false);
  const [corr, setCorr] = useState({ open: false, targetMachine: "", newStockCode: "", reason: "", evidence: "" });

  const load = useCallback(async () => {
    if (!itemId) return;
    setError("");
    try { setD(await api(`/store/${itemId}`)); } catch (e) { setError(e.message); }
  }, [itemId]);
  useEffect(() => { if (open) { setD(null); setNote(""); setAct(null); setContact(null); load(); } }, [open, load]);

  const run = async (fn, okMsg) => {
    setBusy(true); setError(""); setNote("");
    try { await fn(); setNote(okMsg); await load(); onChanged?.(); }
    catch (e) { setError(e.blockers?.length ? `${e.message}` : e.message); }
    finally { setBusy(false); }
  };

  const chooseContact = async (assignment) => {
    setError("");
    try { setContactUsers(await api("/store/assignments/notification-contacts")); setContact({ assignmentId: assignment.assignmentId, serial: assignment.serial, ownerUser: assignment.ownerUser ?? "" }); }
    catch(e) { setError(e.message); }
  };

  const ownerAllocs = (d?.allocations ?? []).filter((a) => a.ownerType === "client");
  const selectedAlloc = ownerAllocs.find((a) => String(a.allocationId) === String(assign.allocationId));
  const ownerClient = clients.find((c) => String(c.id) === String(selectedAlloc?.ownerId));
  const sameType = (m) => String(m.machine ?? "").toLowerCase() === String(d?.machine ?? "").toLowerCase();
  const eligibleMachines = (ownerClient?.machines ?? []).filter((m) => sameType(m) && !["not in use", "inactive", "decommissioned", "retired"].includes(String(m.usageStatus ?? "").toLowerCase()));
  const moveTargets = (a) => {
    const alloc = d.allocations.find((x) => String(x.allocationId) === String(a.allocationId));
    const c = clients.find((x) => String(x.id) === String(alloc?.ownerId));
    return (c?.machines ?? []).filter((m) => sameType(m) && String(m._id) !== String(a.machineId));
  };

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="md" fullWidth aria-labelledby="details-title">
      <DialogTitle id="details-title" subtitle={d ? `${d.serialNumber} · ${d.stockCode || "No stock code"}` : "Catalog identity, balances, machines and lifecycle."}>Stock item details</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
        {note && <Alert severity="success" sx={{ mb: 1 }}>{note}</Alert>}
        {!d && !error && <Box display="flex" gap={1.5} alignItems="center" p={2} role="status"><CircularProgress size={20} />Loading stock details…</Box>}
        {d && <>
          <Box sx={{ ...panelSx, p: 2, mb: 2 }}>
          <Box display="flex" justifyContent="space-between" gap={1} alignItems="center" flexWrap="wrap" mb={2}>
            <Box minWidth={0}><Typography component="h3" fontWeight={700} fontSize="19px" sx={{ overflowWrap: "anywhere" }}>{d.description}</Typography><Typography color={a11y.muted} fontSize="13px">{d.machine} · {d.itemType}</Typography></Box>
            <Chip size="small" variant="outlined" label={d.supersededBy ? "Superseded" : d.archived ? "Archived" : "Active"} color={d.archived || d.supersededBy ? "default" : "success"} />
          </Box>
          <Box display="grid" gridTemplateColumns={{ xs: "1fr", sm: "1fr 1fr" }} gap={1.5} sx={{ "& .MuiTypography-caption": { color: a11y.muted }, "& .MuiTypography-root": { overflowWrap: "anywhere" } }}>
            <Box><Typography variant="caption">Record ID</Typography>
              <Typography sx={{ wordBreak: "break-all" }}>{d.recordId}
                <Tooltip title="Copy full record ID"><IconButton size="small" aria-label="Copy record ID" onClick={() => navigator.clipboard?.writeText(d.recordId)}><ContentCopyIcon fontSize="inherit" /></IconButton></Tooltip>
              </Typography></Box>
            <Box><Typography variant="caption">System serial</Typography><Typography>{d.serialNumber}</Typography></Box>
            <Box><Typography variant="caption">Item type</Typography><Typography>{d.itemType}</Typography></Box>
            <Box><Typography variant="caption">Classification</Typography>
              <Typography>{d.itemType === "Consumable" ? "Not applicable" : d.classification ?? "Awaiting Super Admin review"}</Typography></Box>
            <Box><Typography variant="caption">Stock code</Typography><Typography>{d.stockCode || "—"}</Typography></Box>
            <Box><Typography variant="caption">Machine type</Typography><Typography>{d.machine}</Typography></Box>
            <Box sx={{ gridColumn: "1 / -1" }}><Typography variant="caption">Description</Typography><Typography>{d.description}</Typography></Box>
            <Box><Typography variant="caption">Created</Typography><Typography>{fmt(d.created.at)} by {d.created.by || "unknown (legacy record)"}</Typography></Box>
            <Box><Typography variant="caption">Last updated</Typography><Typography>{fmt(d.lastUpdated.at)} by {d.lastUpdated.by || "unknown"}</Typography></Box>
          </Box>
          </Box>
          {d.archived && <Alert severity="info" sx={{ mt: 1 }}>This item is archived. It stays readable, but no stock operations are possible.</Alert>}
          {d.supersededBy && <Alert severity="warning" sx={{ mt: 1 }}>Replaced by a corrected item after a machine-type correction.</Alert>}
          {d.correctionLink && <Alert severity="info" sx={{ mt: 1 }}>Corrected from {d.correctionLink.fromSerial} ({d.correctionLink.fromStockCode}, {d.correctionLink.fromMachine}).</Alert>}
          {d.classificationStatus === "pending_review" && <Alert severity="warning" sx={{ mt: 1 }}>Main/Spare was not recorded for this legacy part. It cannot be assigned until a Super Admin classifies it.</Alert>}

          <Section title="Stock by owner" hint="Available and assigned quantities are separate balances." sx={{ mt: 2 }}>
            <TableContainer>
            <Table size="small" aria-label="Stock by owner"><TableHead><TableRow><TableCell>Owner</TableCell><TableCell align="right">Available</TableCell><TableCell align="right">Assigned</TableCell></TableRow></TableHead>
              <TableBody>{d.allocations.map((a) => <TableRow key={String(a.allocationId ?? a.id)}><TableCell>{a.clientName || "General Stock"}</TableCell><TableCell align="right">{a.quantity}</TableCell><TableCell align="right">{a.assignedQuantity}</TableCell></TableRow>)}</TableBody></Table></TableContainer>
          </Section>

          {d.itemType === "Part" && !d.archived && !d.supersededBy && <Section title="Machine assignments">
            {d.assignedMachines.length === 0 ? <Typography variant="body2">Not assigned to any machine.</Typography> : (
              <TableContainer><Table size="small" aria-label="Assigned machines"><TableHead><TableRow><TableCell>Machine</TableCell><TableCell align="right">Quantity</TableCell><TableCell /></TableRow></TableHead>
                <TableBody>{d.assignedMachines.map((a) => <TableRow key={String(a.assignmentId)}>
                  <TableCell>{a.serial}</TableCell><TableCell align="right">{a.quantity}</TableCell>
                  <TableCell align="right">{canAssign && <>
                    <Button size="small" onClick={() => { setAct({ kind: "release", assignment: a }); setActForm({ quantity: "1", reason: "", toMachineId: "" }); }}>Release</Button>
                    <Button size="small" onClick={() => { setAct({ kind: "move", assignment: a }); setActForm({ quantity: "1", reason: "", toMachineId: "" }); }}>Move</Button></>}{isSuper && <Button size="small" disabled={busy} onClick={() => chooseContact(a)}>{a.ownerUser ? "Change contact" : "Set contact"}</Button>}</TableCell>
                </TableRow>)}</TableBody></Table></TableContainer>)}
            {contact && isSuper && <Box mt={1} display="flex" gap={1} alignItems="center" flexWrap="wrap">
              <TextField select size="small" sx={{ minWidth: 0, flex: "1 1 220px" }} label={`Notification contact — ${contact.serial}`} value={contact.ownerUser} onChange={e=>setContact({...contact,ownerUser:e.target.value})}>
                <MenuItem value="" disabled>Select an active, approved user</MenuItem>
                {contactUsers.map(u=><MenuItem key={u._id} value={u._id}>{u.firstName} {u.surname} ({u.role})</MenuItem>)}
              </TextField>
              <Button disabled={busy||!contact.ownerUser} variant="outlined" onClick={()=>run(()=>api(`/store/assignments/${contact.assignmentId}/notification-contact`,{method:"PATCH",body:{ownerUser:contact.ownerUser}}).then(()=>setContact(null)),"Notification contact updated.")}>Save contact</Button>
              <Button disabled={busy} onClick={()=>setContact(null)}>Cancel</Button>
              <Typography variant="caption">Confirm the person responsible for this machine before enabling borrowing.</Typography>
            </Box>}
            {act && <Box mt={1} p={1.5} border="1px solid" borderColor="divider" borderRadius={1} display="grid" gap={1} gridTemplateColumns={{ xs: "1fr", sm: "1fr 1fr" }}>
              <Typography sx={{ gridColumn: "1 / -1" }} fontWeight={600}>{act.kind === "release" ? "Release to available stock" : "Move to another machine"} — {act.assignment.serial}</Typography>
              <TextField size="small" type="number" label="Quantity" value={actForm.quantity} onChange={(e) => setActForm({ ...actForm, quantity: e.target.value })} inputProps={{ min: 1, step: 1 }} />
              {act.kind === "move" && <TextField select size="small" label="To machine" value={actForm.toMachineId} onChange={(e) => setActForm({ ...actForm, toMachineId: e.target.value })}>
                {moveTargets(act.assignment).map((m) => <MenuItem key={m._id} value={m._id}>{m.serialNumber}</MenuItem>)}</TextField>}
              <TextField size="small" label="Reason *" sx={{ gridColumn: "1 / -1" }} value={actForm.reason} onChange={(e) => setActForm({ ...actForm, reason: e.target.value })} />
              <Box sx={{ gridColumn: "1 / -1" }} display="flex" gap={1} justifyContent="flex-end">
                <Button onClick={() => setAct(null)}>Cancel</Button>
                <Button variant="contained" disabled={busy} onClick={() => run(() => api(`/store/assignments/${act.assignment.assignmentId}/${act.kind}`, { method: "POST", body: { quantity: Number(actForm.quantity), reason: actForm.reason, ...(act.kind === "move" ? { toMachineId: actForm.toMachineId } : {}) } }).then(() => setAct(null)), act.kind === "release" ? "Released." : "Moved.")}>Confirm</Button>
              </Box>
            </Box>}
            {canAssign && ownerAllocs.length > 0 && <Box mt={1.5} display="grid" gap={1} gridTemplateColumns={{ xs: "1fr", sm: "repeat(2,minmax(0,1fr))" }} alignItems="center">
              <TextField select size="small" label="Owner allocation" value={assign.allocationId} onChange={(e) => setAssign({ allocationId: e.target.value, machineId: "", quantity: assign.quantity })}>
                {ownerAllocs.map((a) => <MenuItem key={a.allocationId} value={a.allocationId}>{a.clientName} (available {a.quantity})</MenuItem>)}</TextField>
              <TextField select size="small" label="Machine" value={assign.machineId} onChange={(e) => setAssign({ ...assign, machineId: e.target.value })} disabled={!selectedAlloc}
                helperText={selectedAlloc && eligibleMachines.length === 0 ? "No active machine of this type" : " "}>
                {eligibleMachines.map((m) => <MenuItem key={m._id} value={m._id}>{m.serialNumber}</MenuItem>)}</TextField>
              <TextField size="small" type="number" label="Qty" value={assign.quantity} onChange={(e) => setAssign({ ...assign, quantity: e.target.value })} inputProps={{ min: 1, step: 1 }} />
              <Button variant="outlined" disabled={busy || !assign.allocationId || !assign.machineId} onClick={() => run(() => api(`/store/${d.recordId}/assignments`, { method: "POST", body: { allocationId: assign.allocationId, machineId: assign.machineId, quantity: Number(assign.quantity) } }), "Assigned.")}>Assign</Button>
            </Box>}
            {ownerAllocs.length === 0 && <Typography variant="caption">General Stock has no owner and cannot be assigned to a client machine.</Typography>}
          </Section>}

          <Divider sx={{ my: 2 }} />
          <Section title="Item lifecycle" hint="Corrections, archiving and restoration retain the existing audit history.">
          <Box display="flex" gap={1} flexWrap="wrap">
            {canRequest && !d.archived && !d.supersededBy && <Button variant="outlined" onClick={() => setCorr({ ...corr, open: !corr.open })}>Request machine-type correction</Button>}
            {isSuper && !d.archived && !d.supersededBy && <FormControlLabel control={<Checkbox checked={archiveAck} onChange={(e) => setArchiveAck(e.target.checked)} />} label="I confirm archiving this item" />}
            {isSuper && !d.archived && !d.supersededBy && <Button color="warning" variant="outlined" disabled={!archiveAck || busy} onClick={() => run(() => api(`/store/${d.recordId}/archive`, { method: "POST", body: { confirmed: true } }), "Archived.")}>Archive</Button>}
            {isSuper && d.archived && !d.supersededBy && <Button variant="outlined" disabled={busy} onClick={() => run(() => api(`/store/${d.recordId}/restore`, { method: "POST" }), "Restored. The serial and history are unchanged.")}>Restore</Button>}
          </Box>
          {corr.open && <Box mt={1.5} display="grid" gap={1} gridTemplateColumns={{ xs: "1fr", sm: "1fr 1fr" }}>
            <Typography sx={{ gridColumn: "1 / -1" }} variant="body2">A wrong machine type is never edited. An administrator approves a correction, the system issues a new serial for the right machine, and stock moves across. Assignments and owed stock must be cleared first.</Typography>
            <TextField select size="small" label="Correct machine type" value={corr.targetMachine} onChange={(e) => setCorr({ ...corr, targetMachine: e.target.value })}>
              {categories.filter((c) => c.isActive && c.name !== d.machine).map((c) => <MenuItem key={c.id} value={c.name}>{c.name}</MenuItem>)}</TextField>
            <TextField size="small" label="New unique stock code *" value={corr.newStockCode} onChange={(e) => setCorr({ ...corr, newStockCode: e.target.value })} />
            <TextField size="small" label="Reason *" value={corr.reason} onChange={(e) => setCorr({ ...corr, reason: e.target.value })} />
            <TextField size="small" label="Evidence *" value={corr.evidence} onChange={(e) => setCorr({ ...corr, evidence: e.target.value })} />
            <Box sx={{ gridColumn: "1 / -1" }} display="flex" justifyContent="flex-end">
              <Button variant="contained" disabled={busy} onClick={() => run(() => api("/store/requests", { method: "POST", body: { type: "machine_correction", itemId: d.recordId, targetMachine: corr.targetMachine, newStockCode: corr.newStockCode, reason: corr.reason, evidenceDescription: corr.evidence } }).then(() => setCorr({ open: false, targetMachine: "", newStockCode: "", reason: "", evidence: "" })), "Correction request submitted for approval.")}>Submit request</Button>
            </Box>
          </Box>}
          </Section>
        </>}
      </DialogContent>
      <DialogActions><Button disabled={busy} onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  );
};

export default StoreItemDetails;
