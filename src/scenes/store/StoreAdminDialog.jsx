import { useCallback, useEffect, useState } from "react";
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Tab, Tabs, Table, TableBody,
  TableCell, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { api } from "./storeApi";

// Super Admin only: low-stock thresholds (FSR-STO-015/073), machine master data
// (FSR-STO-028/054..056) and the legacy-data exception queue (FSR-STO-051/057).
const Msg = ({ error, note }) => (<>{error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}{note && <Alert severity="success" sx={{ mb: 1 }}>{note}</Alert>}</>);

const Thresholds = () => {
  const [v, setV] = useState({ partLowStockThreshold: "", consumableLowStockThreshold: "" });
  const [error, setError] = useState(""); const [note, setNote] = useState("");
  useEffect(() => { api("/store/settings").then((s) => setV({ partLowStockThreshold: String(s.partLowStockThreshold), consumableLowStockThreshold: String(s.consumableLowStockThreshold) })).catch((e) => setError(e.message)); }, []);
  const save = async (key) => {
    setError(""); setNote("");
    try { const s = await api("/store/settings", { method: "PUT", body: { [key]: Number(v[key]) } }); setV({ partLowStockThreshold: String(s.partLowStockThreshold), consumableLowStockThreshold: String(s.consumableLowStockThreshold) }); setNote("Saved."); }
    catch (e) { setError(e.message); }
  };
  return (<Box>
    <Msg error={error} note={note} />
    <Typography variant="body2" mb={1}>An allocation is flagged when its available quantity is at or below its threshold. The two thresholds are independent.</Typography>
    <Box display="flex" gap={1} mb={1}><TextField size="small" type="number" label="Parts: low-stock threshold" value={v.partLowStockThreshold} onChange={(e) => setV({ ...v, partLowStockThreshold: e.target.value })} inputProps={{ min: 0, step: 1 }} /><Button variant="outlined" onClick={() => save("partLowStockThreshold")}>Save parts</Button></Box>
    <Box display="flex" gap={1}><TextField size="small" type="number" label="Consumables: low-stock threshold" value={v.consumableLowStockThreshold} onChange={(e) => setV({ ...v, consumableLowStockThreshold: e.target.value })} inputProps={{ min: 0, step: 1 }} /><Button variant="outlined" onClick={() => save("consumableLowStockThreshold")}>Save consumables</Button></Box>
  </Box>);
};

const Categories = ({ onChanged }) => {
  const [rows, setRows] = useState([]); const [error, setError] = useState(""); const [note, setNote] = useState("");
  const [nu, setNu] = useState({ name: "", prefix: "", aliases: "" }); const [edit, setEdit] = useState({});
  const load = useCallback(() => api("/store/machine-categories").then(setRows).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  const run = async (fn, msg) => { setError(""); setNote(""); try { await fn(); setNote(msg); await load(); onChanged?.(); } catch (e) { setError(e.message); } };
  return (<Box>
    <Msg error={error} note={note} />
    <Table size="small" aria-label="Machine categories"><TableHead><TableRow><TableCell>Name</TableCell><TableCell>Prefix</TableCell><TableCell>Aliases</TableCell><TableCell>Status</TableCell><TableCell /></TableRow></TableHead>
      <TableBody>{rows.map((c) => (<TableRow key={c.id}>
        <TableCell><TextField size="small" value={edit[c.id]?.name ?? c.name} onChange={(e) => setEdit({ ...edit, [c.id]: { ...edit[c.id], name: e.target.value } })} /></TableCell>
        <TableCell>{c.prefix}</TableCell><TableCell>{c.aliases.join(", ") || "—"}</TableCell>
        <TableCell><Chip size="small" label={c.isActive ? "Active" : "Inactive"} color={c.isActive ? "success" : "default"} /></TableCell>
        <TableCell align="right">
          <Button size="small" disabled={(edit[c.id]?.name ?? c.name) === c.name} onClick={() => run(() => api(`/store/machine-categories/${c.id}`, { method: "PATCH", body: { name: edit[c.id].name } }), "Renamed. The old name still works as an alias.")}>Rename</Button>
          <Button size="small" onClick={() => run(() => api(`/store/machine-categories/${c.id}/${c.isActive ? "deactivate" : "reactivate"}`, { method: "POST" }), c.isActive ? "Deactivated." : "Reactivated.")}>{c.isActive ? "Deactivate" : "Reactivate"}</Button>
        </TableCell></TableRow>))}</TableBody></Table>
    <Typography variant="subtitle2" mt={2}>Add a machine category</Typography>
    <Box display="flex" gap={1} mt={1} flexWrap="wrap">
      <TextField size="small" label="Name" value={nu.name} onChange={(e) => setNu({ ...nu, name: e.target.value })} />
      <TextField size="small" label="Serial prefix (2–4 letters)" value={nu.prefix} onChange={(e) => setNu({ ...nu, prefix: e.target.value.toUpperCase() })} inputProps={{ maxLength: 4 }} />
      <TextField size="small" label="Aliases (comma separated)" value={nu.aliases} onChange={(e) => setNu({ ...nu, aliases: e.target.value })} />
      <Button variant="contained" onClick={() => run(() => api("/store/machine-categories", { method: "POST", body: { name: nu.name, prefix: nu.prefix, aliases: nu.aliases.split(",").map((a) => a.trim()).filter(Boolean) } }).then(() => setNu({ name: "", prefix: "", aliases: "" })), "Category added. Its serials start at 0001.")}>Add</Button>
    </Box>
    <Typography variant="caption" display="block" mt={1}>A prefix can no longer be changed once any serial uses it.</Typography>
  </Box>);
};

const Exceptions = ({ onChanged }) => {
  const [rows, setRows] = useState([]); const [error, setError] = useState(""); const [note, setNote] = useState("");
  const [prev, setPrev] = useState(null); const [form, setForm] = useState({});
  const load = useCallback(() => api("/store/exceptions?status=open").then(setRows).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  const run = async (fn, msg) => { setError(""); setNote(""); try { await fn(); setNote(msg); await load(); onChanged?.(); } catch (e) { setError(e.message); } };
  return (<Box>
    <Msg error={error} note={note} />
    <Box display="flex" gap={1} mb={1} flexWrap="wrap">
      <Button variant="outlined" onClick={() => run(async () => setPrev(await api("/store/migration/preview")), "Preview only. Nothing was changed.")}>Preview legacy-data migration</Button>
      <Button variant="outlined" color="warning" onClick={() => run(() => api("/store/migration/apply", { method: "POST" }), "Migration applied. Legacy serials were kept exactly as they are.")}>Apply migration</Button>
    </Box>
    {prev && <Alert severity="info" sx={{ mb: 1 }}>{prev.items} items · {prev.serialDiscrepancies.length} serial discrepancies · {prev.classification.quarantined} parts need classification · new registrations will {prev.issuanceWillBeBlocked ? "be blocked until resolved" : "stay open"}.</Alert>}
    {rows.length === 0 ? <Typography variant="body2">No open exceptions.</Typography> : (
      <Table size="small" aria-label="Open exceptions"><TableHead><TableRow><TableCell>Item</TableCell><TableCell>Issue</TableCell><TableCell>Resolution</TableCell></TableRow></TableHead>
        <TableBody>{rows.map((x) => (<TableRow key={x._id}>
          <TableCell>{x.item?.serialNumber}<br /><small>{x.item?.stockCode} · {x.item?.machinePart}</small></TableCell>
          <TableCell>{x.kind === "serial" ? x.details?.reason ?? x.code : `Main/Spare unknown (old value: ${x.details?.legacyValue ?? "none"})`}</TableCell>
          <TableCell><Box display="flex" gap={1} flexWrap="wrap">
            {x.kind === "classification" && <TextField select size="small" label="Classify as" value={form[x._id]?.classification ?? ""} onChange={(e) => setForm({ ...form, [x._id]: { ...form[x._id], classification: e.target.value } })} sx={{ minWidth: 110 }}><MenuItem value="Main">Main</MenuItem><MenuItem value="Spare">Spare</MenuItem></TextField>}
            <TextField size="small" label="Evidence *" value={form[x._id]?.evidence ?? ""} onChange={(e) => setForm({ ...form, [x._id]: { ...form[x._id], evidence: e.target.value } })} />
            <Button size="small" variant="contained" onClick={() => run(() => api(`/store/exceptions/${x._id}/resolve`, { method: "POST", body: x.kind === "classification" ? { classification: form[x._id]?.classification, evidence: form[x._id]?.evidence } : { resolution: "accepted_legacy_serial", evidence: form[x._id]?.evidence } }), "Resolved.")}>{x.kind === "serial" ? "Keep serial as is" : "Save"}</Button>
          </Box></TableCell></TableRow>))}</TableBody></Table>)}
  </Box>);
};

const StoreAdminDialog = ({ open, onClose, onChanged }) => {
  const [tab, setTab] = useState(0);
  return (<Dialog open={open} onClose={onClose} maxWidth="md" fullWidth aria-labelledby="store-admin-title">
    <DialogTitle id="store-admin-title">Store settings</DialogTitle>
    <DialogContent>
      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}><Tab label="Low-stock thresholds" /><Tab label="Machine types" /><Tab label="Legacy data review" /></Tabs>
      {tab === 0 && <Thresholds />}{tab === 1 && <Categories onChanged={onChanged} />}{tab === 2 && <Exceptions onChanged={onChanged} />}
    </DialogContent>
    <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
  </Dialog>);
};
export default StoreAdminDialog;
