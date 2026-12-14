import { useState } from "react";
import { Alert, Box, Checkbox, Chip, CircularProgress, FormControlLabel, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography, Stepper, Step, StepLabel } from "@mui/material";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, useStoreUi } from "./store.ui";
import UploadFileOutlinedIcon from "@mui/icons-material/UploadFileOutlined";
import { API_BASE, api, downloadFile } from "./storeApi";

// FSR-STO-018..022: choose a CSV/XLSX file -> server preview (nothing is saved) ->
// tick the valid rows to import -> confirm -> report. Cancel at any point saves nothing.
const MAX_MB = 5;

const StoreImportDialog = ({ open, onClose, defaultMachine, onImported }) => {
  const { panelSx, a11y, ui } = useStoreUi();
  const [step, setStep] = useState("choose"); // choose | preview | report
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [ack, setAck] = useState(false);
  const [report, setReport] = useState(null);

  const reset = () => { setStep("choose"); setBusy(false); setError(""); setPreview(null); setSelected(new Set()); setAck(false); setReport(null); };
  const close = async () => {
    if (busy) return;
    if (step === "preview" && preview) await api(`/store/import/${preview.batchId}/cancel`, { method: "POST" }).catch(() => {}); // leave nothing pending
    const imported = step === "report" && report?.counts?.imported > 0;
    reset(); onClose(imported);
  };

  const chooseFile = async (file) => {
    if (!file) return;
    setError("");
    if (!/\.(csv|xlsx)$/i.test(file.name)) { setError("Choose a .csv or .xlsx file."); return; }
    if (file.size > MAX_MB * 1024 * 1024) { setError(`The file is larger than ${MAX_MB} MB.`); return; }
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      if (defaultMachine) form.append("defaultMachine", defaultMachine);
      const data = await api("/store/import/preview", { method: "POST", form });
      setPreview(data);
      setSelected(new Set(data.rows.filter((r) => r.status === "valid").map((r) => r.rowNumber)));
      setStep("preview");
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const toggle = (n) => setSelected((s) => { const x = new Set(s); x.has(n) ? x.delete(n) : x.add(n); return x; });
  const validRows = preview?.rows.filter((r) => r.status === "valid") ?? [];

  const confirm = async () => {
    setBusy(true); setError("");
    try {
      const data = await api(`/store/import/${preview.batchId}/confirm`, { method: "POST", body: { rowNumbers: [...selected], acknowledgeRegistrationOnly: ack } });
      setReport(data); setStep("report");
    } catch (e) {
      setError(e.message);
      if (e.code === "IMPORT_CONFLICT") { try { setReport(await api(`/store/import/${preview.batchId}`)); setStep("report"); } catch { /* keep the error */ } }
    } finally { setBusy(false); }
  };

  const errorsCsv = () => downloadFile(`/store/import/${(report?.batchId ?? preview?.batchId)}/errors.csv`, "import-errors.csv").catch((e) => setError(e.message));

  return (
    <Dialog open={open} onClose={busy ? undefined : close} maxWidth="lg" fullWidth aria-labelledby="import-title">
      <DialogTitle id="import-title" icon={<UploadFileOutlinedIcon />} subtitle="Upload, review and confirm new inventory registrations.">Import stock items</DialogTitle>
      <DialogContent>
        <Stepper activeStep={["choose", "preview", "report"].indexOf(step)} alternativeLabel sx={{ mb: 3, "& .MuiStepLabel-label": { fontSize: "12px" }, "& .MuiStepIcon-root.Mui-active, & .MuiStepIcon-root.Mui-completed": { color: a11y.accent } }}>{["Choose file", "Review rows", "Results"].map(label => <Step key={label}><StepLabel>{label}</StepLabel></Step>)}</Stepper>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        {step === "choose" && (
          <Box>
            <Typography sx={{ mb: 1 }}>
              Upload a CSV or XLSX file (up to {MAX_MB} MB and 500 rows). You will see a preview first; nothing is saved until you confirm.
              Import registers <b>new</b> items only. It cannot change stock that already exists.
            </Typography>
            <Box display="flex" gap={1} mb={2} flexWrap="wrap">
              <Button size="small" variant="outlined" onClick={() => downloadFile("/store/import/template?format=csv", "store-import-template.csv").catch((e) => setError(e.message))}>Download CSV template</Button>
              <Button size="small" variant="outlined" onClick={() => downloadFile("/store/import/template?format=xlsx", "store-import-template.xlsx").catch((e) => setError(e.message))}>Download XLSX template</Button>
            </Box>
            <Box sx={{ ...panelSx, p: 3, textAlign: "center", border: `1px dashed ${ui.lineStrong}`, backgroundColor: ui.wash }}>
            <UploadFileOutlinedIcon sx={{ fontSize: 36, color: a11y.accent, mb: 1 }} />
            <Typography fontWeight={700} mb={1}>Select an inventory spreadsheet</Typography>
            <Button variant="contained" component="label" disabled={busy}>
              {busy ? "Checking…" : "Choose file"}
              <input hidden type="file" accept=".csv,.xlsx" onChange={(e) => { chooseFile(e.target.files?.[0]); e.target.value = ""; }} />
            </Button>
            </Box>
            {busy && <CircularProgress size={20} sx={{ ml: 2, verticalAlign: "middle" }} />}
            <Typography variant="caption" display="block" sx={{ mt: 2 }}>
              Leave Serial blank to have the system issue it. A serial missing its zero padding (for example MC-7) is corrected to MC-0007 and flagged in the preview.
            </Typography>
          </Box>
        )}

        {step === "preview" && preview && (
          <Box>
            <Box display="flex" gap={1} flexWrap="wrap" mb={1} role="status">
              <Chip label={`${preview.counts.total} rows`} />
              <Chip color="success" label={`${preview.counts.valid} valid`} />
              <Chip color={preview.counts.invalid ? "error" : "default"} label={`${preview.counts.invalid} with errors`} />
              <Chip label={`${selected.size} selected to import`} variant="outlined" />
            </Box>
            <Typography variant="caption" display="block" mb={1}>{preview.provisionalNote}</Typography>
            <TableContainer sx={{ maxHeight: 380 }}>
              <Table size="small" stickyHeader aria-label="Import preview">
                <TableHead><TableRow>
                  <TableCell padding="checkbox"><Checkbox size="small" inputProps={{ "aria-label": "Select all valid rows" }} checked={validRows.length > 0 && selected.size === validRows.length} indeterminate={selected.size > 0 && selected.size < validRows.length}
                    onChange={(e) => setSelected(e.target.checked ? new Set(validRows.map((r) => r.rowNumber)) : new Set())} /></TableCell>
                  <TableCell>Row</TableCell><TableCell>Status</TableCell><TableCell>Type</TableCell><TableCell>Stock code</TableCell><TableCell>Machine</TableCell><TableCell>Main/Spare</TableCell><TableCell>Serial</TableCell><TableCell>Issues</TableCell>
                </TableRow></TableHead>
                <TableBody>
                  {preview.rows.map((r) => (
                    <TableRow key={r.rowNumber} hover selected={selected.has(r.rowNumber)}>
                      <TableCell padding="checkbox"><Checkbox size="small" disabled={r.status !== "valid"} checked={selected.has(r.rowNumber)} onChange={() => toggle(r.rowNumber)} inputProps={{ "aria-label": `Import row ${r.rowNumber}` }} /></TableCell>
                      <TableCell>{r.rowNumber}</TableCell>
                      <TableCell>{r.status === "valid" ? "✔ Valid" : "✖ Error"}</TableCell>
                      <TableCell>{r.raw.itemType}</TableCell><TableCell>{r.raw.stockCode}</TableCell><TableCell>{r.data?.machine ?? r.raw.machine}</TableCell>
                      <TableCell>{r.raw.classification || "—"}</TableCell>
                      <TableCell>{r.data?.serial ?? (r.provisionalSerial ? `${r.provisionalSerial} (provisional)` : r.raw.serial || "—")}</TableCell>
                      <TableCell>
                        {r.errors.map((e, i) => <Typography key={`e${i}`} variant="caption" display="block" color="error"><b>{e.field}:</b> {e.reason}</Typography>)}
                        {r.warnings.map((w, i) => <Typography key={`w${i}`} variant="caption" display="block" color="warning.main">⚠ {w.reason}</Typography>)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            <FormControlLabel sx={{ mt: 1 }} control={<Checkbox checked={ack} onChange={(e) => setAck(e.target.checked)} />}
              label="I understand this import only registers new items and cannot change existing quantities or owners." />
          </Box>
        )}

        {step === "report" && report && (
          <Box role="status">
            <Alert severity={report.status === "committed" ? "success" : "warning"} sx={{ mb: 2 }}>
              {report.status === "committed" ? "Import finished." : report.failure || `Import ${report.status}.`}
            </Alert>
            <Box display="flex" gap={1} flexWrap="wrap" mb={1}>
              <Chip color="success" label={`Imported ${report.counts.imported}`} />
              <Chip label={`Skipped ${report.counts.skipped}`} />
              <Chip color={report.counts.failed ? "error" : "default"} label={`Failed ${report.counts.failed}`} />
              <Chip variant="outlined" label={`Total ${report.counts.total}`} />
            </Box>
            {report.counts.failed > 0 && <Button size="small" variant="outlined" onClick={errorsCsv}>Download row errors (CSV)</Button>}
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        {step === "preview" && <Button onClick={async () => { await close(); }} disabled={busy}>Cancel import</Button>}
        {step === "preview" && <Button variant="contained" disabled={busy || !ack || selected.size === 0} onClick={confirm}>{busy ? "Importing…" : `Import ${selected.size} row${selected.size === 1 ? "" : "s"}`}</Button>}
        {step === "preview" && preview?.counts.invalid > 0 && <Button onClick={errorsCsv}>Download errors</Button>}
        {step !== "preview" && <Button onClick={close} disabled={busy}>Close</Button>}
      </DialogActions>
    </Dialog>
  );
};

export default StoreImportDialog;
export { API_BASE };
