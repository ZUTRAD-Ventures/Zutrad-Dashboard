import { useCallback, useEffect, useState } from "react";
import { Alert, Box, Chip, MenuItem, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography, LinearProgress } from "@mui/material";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, useStoreUi } from "./store.ui";
import SwapHorizOutlinedIcon from "@mui/icons-material/SwapHorizOutlined";
import { api, downloadFile, qs } from "./storeApi";

// FSR-STO-024: outstanding stock by part and client / machine type, with filters for
// client, machine, part, status and date. Totals come from the same SupplyLedger that Supply uses.
// FSR-STO-025: Admins / Super Admins open the SHARED repayment workflow from here (onSettle).
// FSR-STO-026: Admins / Super Admins export exactly what is on screen.
const EMPTY = { client: "", machine: "", part: "", status: "outstanding", from: "", to: "" };

const StoreOwedDialog = ({ open, onClose, clients, categories, canSettle, canExport, onSettle }) => {
  const { panelSx, a11y } = useStoreUi();
  const [f, setF] = useState(EMPTY);
  const [data, setData] = useState({ rows: [], totalOwed: 0 });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const params = { client: f.client, machine: f.machine, part: f.part.trim(), status: f.status, from: f.from, to: f.to };

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setData(await api(`/store/owed${qs(params)}`)); } catch (e) { setError(e.message); } finally { setLoading(false); }
    // eslint-disable-next-line
  }, [f]);
  useEffect(() => { if (open) load(); }, [open, load]);
  const set = (k) => (e) => setF((v) => ({ ...v, [k]: e.target.value }));

  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth aria-labelledby="owed-title">
      <DialogTitle id="owed-title" icon={<SwapHorizOutlinedIcon />} subtitle="Review outstanding obligations and request repayments.">Stock owed to clients</DialogTitle>
      <DialogContent>
        <Typography variant="body2" mb={1.5}>Same ledger as the Supply page. Filter by machine type and inspect the individual machine when available.</Typography>
        <Box display="grid" gap={1.5} gridTemplateColumns={{ xs: "1fr", sm: "repeat(2,minmax(0,1fr))", md: "repeat(3,minmax(0,1fr))" }} sx={{ ...panelSx, p: 2, mb: 2 }}>
          <TextField select size="small" label="Client" value={f.client} onChange={set("client")}>
            <MenuItem value="">All clients</MenuItem>{clients.map((c) => <MenuItem key={c.id} value={c.id}>{c.companyName}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Machine type" value={f.machine} onChange={set("machine")}>
            <MenuItem value="">All machine types</MenuItem>{categories.map((c) => <MenuItem key={c.id} value={c.name}>{c.name}</MenuItem>)}
          </TextField>
          <TextField size="small" label="Part (serial, stock code or description)" value={f.part} onChange={set("part")} />
          <TextField select size="small" label="Status" value={f.status} onChange={set("status")}>
            <MenuItem value="outstanding">Outstanding</MenuItem><MenuItem value="settled">Settled</MenuItem><MenuItem value="all">All</MenuItem>
          </TextField>
          <TextField size="small" type="date" label="Taken from" InputLabelProps={{ shrink: true }} value={f.from} onChange={set("from")} />
          <TextField size="small" type="date" label="Taken until" InputLabelProps={{ shrink: true }} value={f.to} onChange={set("to")} />
        </Box>
        {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
        <Box display="flex" alignItems="center" gap={1} mb={2} flexWrap="wrap" role="status">
          <Chip color={data.totalOwed ? "warning" : "default"} label={`${data.totalOwed} unit${data.totalOwed === 1 ? "" : "s"} owed`} />
          <Typography variant="body2">{loading ? "Loading…" : `${data.rows.length} line${data.rows.length === 1 ? "" : "s"}`}</Typography>
          <Box flexGrow={1} />
          <Button size="small" onClick={() => setF(EMPTY)}>Reset filters</Button>
          {canExport && <Button size="small" variant="outlined" disabled={!data.rows.length} onClick={() => downloadFile(`/store/owed/export${qs(params)}`, "owed-stock.csv").catch((e) => setError(e.message))}>Export CSV</Button>}
        </Box>
        {loading && <LinearProgress color="secondary" sx={{ mb: 1 }} />}
        <TableContainer sx={{ maxHeight: 420 }}>
          <Table size="small" stickyHeader aria-label="Owed stock">
            <TableHead><TableRow><TableCell>Client</TableCell><TableCell>Part</TableCell><TableCell>Serial</TableCell><TableCell>Machine type</TableCell><TableCell align="right">Owed</TableCell><TableCell>Status</TableCell><TableCell>Last taken</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>
              {data.rows.length === 0 && <TableRow><TableCell colSpan={8}>{loading ? "Loading obligations…" : "Nothing matches these filters."}</TableCell></TableRow>}
              {data.rows.map((r) => (
                <TableRow key={`${r.clientId}-${r.serialNumber}-${r.machineAssignment ?? "client"}-${r.sourceAllocation??"legacy"}`} hover>
                  <TableCell>{r.clientName}{r.sourceMachineSerial ? ` / ${r.sourceMachineSerial}` : ""}</TableCell><TableCell>{r.part}{r.stockCode ? ` (${r.stockCode})` : ""}</TableCell><TableCell>{r.serialNumber}</TableCell><TableCell>{r.machine || "—"}</TableCell>
                  <TableCell align="right"><Typography fontWeight={700} color={r.owed ? a11y.danger : a11y.muted}>{r.owed}</Typography></TableCell><TableCell><Chip size="small" variant="outlined" color={r.status === "outstanding" ? "warning" : "success"} label={r.status === "outstanding" ? "Outstanding" : "Settled"} /></TableCell>
                  <TableCell>{r.lastTakenAt ? new Date(r.lastTakenAt).toLocaleDateString() : "—"}</TableCell>
                  <TableCell align="right">{canSettle && r.owed > 0 && <Button size="small" onClick={() => onSettle(r.serialNumber, r.part, r.clientId, r.machineAssignment)}>Request repayment</Button>}</TableCell>
                </TableRow>))}
            </TableBody>
          </Table>
        </TableContainer>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  );
};
export default StoreOwedDialog;
