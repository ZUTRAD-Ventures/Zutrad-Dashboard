// Archive view (FSR-SCH-023) and archive period setting (FSR-SCH-022).
// Read-only: completed and cancelled tasks older than the archive period, with
// their full history. Admins and Super Admins search everyone's; everyone else
// only ever gets their own (the server enforces this, not this file).
import { useState, useEffect, useCallback, useRef } from "react";
import {
  Box, Typography, useTheme, Button, TextField, MenuItem, Chip, Stack, Collapse,
  CircularProgress, TablePagination, Alert,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import SearchOutlinedIcon from "@mui/icons-material/SearchOutlined";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import { tokens } from "../../theme";
import { readableColors } from "./schedule.a11y";
import { getToken } from "../../utils/auth";
import { useDateFormat } from "../settings/dateFormat.logic";
import { PAGE_SIZES, DEFAULT_PAGE_SIZE, fullName, setArchiveDays } from "./schedule.logic";

const API_BASE = process.env.REACT_APP_API_BASE || "http://localhost:5000";
const call = async (path, options = {}) => {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` }, ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `Request failed (HTTP ${res.status}).`);
  return data;
};

const HISTORY_TITLES = {
  created: "Created", correction_proposed: "Correction proposed", correction_applied: "Correction applied",
  correction_rejected: "Correction rejected", correction_stale: "Correction out of date",
  completion_submitted: "Completion submitted", completion_returned: "Returned for correction",
  submission_cleared: "Submission cleared", completion_approved: "Completion approved",
  cancellation_requested: "Cancellation requested", cancellation_approved: "Cancellation approved",
  cancellation_rejected: "Cancellation rejected", cancellation_stale: "Cancellation out of date",
  replacement_created: "Replacement task created",
};

const ArchiveRow = ({ t, colors, a11y, canSeeCorrections, formatDate, formatDateTime }) => {
  const [open, setOpen] = useState(false);
  const [hist, setHist] = useState({ loading: false, error: "", events: null });
  const loadHistory = async () => {
    setHist((h) => ({ ...h, loading: true, error: "" }));
    try {
      const data = await call(`/schedules/${t._id ?? t.id}/history`);
      setHist({ loading: false, error: "", events: data.events ?? [] });
    } catch (e) {
      setHist({ loading: false, error: e.message || "Could not load the history.", events: null });
    }
  };
  const cancelled = t.status === "cancelled";
  const closedAt = cancelled ? t.cancelledAt : t.completedAt;
  const border = cancelled ? colors.grey[600] : colors.greenAccent[600];
  const log = t.submissionLog ?? [];
  const corrs = t.corrections ?? [];
  const line = { color: a11y.muted, fontSize: "12px", mt: "4px" };
  return (
    <Box backgroundColor={colors.primary[400]} borderRadius="6px" borderLeft={`4px solid ${border}`} overflow="hidden">
      <Box display="flex" alignItems="center" gap="12px" p="12px 16px" sx={{ cursor: "pointer" }} onClick={() => setOpen((o) => !o)}>
        <Box flex={1} minWidth={0}>
          <Typography color={colors.grey[100]} fontWeight="700" fontSize="14px" sx={{ wordBreak: "break-word" }}>{t.title}</Typography>
          <Typography color={a11y.muted} fontSize="12px">
            {fullName(t.assignedTo)} · due {formatDate(t.dueDate)} · {cancelled ? "cancelled" : "completed"} {formatDate(closedAt)}
          </Typography>
        </Box>
        <Chip size="small" label={cancelled ? "Cancelled" : "Completed"} sx={{ fontWeight: 600, fontSize: "11px" }} />
        {open ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
      </Box>
      <Collapse in={open} unmountOnExit>
        <Box p="0 16px 14px">
          {t.description && <Typography sx={line}>{t.description}</Typography>}
          <Typography sx={line}>Created by {fullName(t.createdBy)} on {formatDateTime(t.createdAt)}</Typography>
          {!cancelled && (
            <Typography sx={line}>
              Completed {formatDateTime(t.completedAt)}; approved by {fullName(t.completedBy)}
              {t.completionNote ? ` · note: ${t.completionNote}` : ""}
            </Typography>
          )}
          {cancelled && (
            <Typography sx={line}>
              Cancelled {formatDateTime(t.cancelledAt)}; approved by {fullName(t.cancelledBy)}
              {t.cancellationRequestedBy ? `, requested by ${fullName(t.cancellationRequestedBy)}` : ""}
              {t.cancellationReason ? ` · reason: ${t.cancellationReason}` : ""}
            </Typography>
          )}
          {log.length > 0 && (
            <Box mt="8px">
              <Typography sx={{ ...line, fontWeight: 700 }}>Earlier submissions</Typography>
              {log.map((l, i) => (
                <Typography key={i} sx={line}>
                  {formatDateTime(l.submittedAt)} by {fullName(l.submittedBy)}{l.note ? ` ("${l.note}")` : ""} → returned {formatDateTime(l.rejectedAt)}
                  {l.rejectedBy ? ` by ${fullName(l.rejectedBy)}` : ""}{l.reason ? `: ${l.reason}` : ""}
                </Typography>
              ))}
            </Box>
          )}
          <Box mt="8px">
            <Button size="small" onClick={loadHistory} disabled={hist.loading} sx={{ textTransform: "none", fontSize: "12px", p: 0 }}>
              {hist.events ? "Refresh full history" : hist.loading ? "Loading history…" : "Show full history"}
            </Button>
            {hist.error && <Typography sx={{ ...line, color: a11y.danger }}>{hist.error}</Typography>}
            {(hist.events ?? []).map((ev, i) => (
              <Typography key={i} sx={line}>
                {formatDateTime(ev.at)} · {HISTORY_TITLES[ev.type] ?? ev.type}{ev.actor ? ` · ${ev.actor.name}` : ""}{ev.reason ? ` · ${ev.reason}` : ""}
              </Typography>
            ))}
          </Box>
          {canSeeCorrections && corrs.length > 0 && (
            <Box mt="8px">
              <Typography sx={{ ...line, fontWeight: 700 }}>Corrections</Typography>
              {corrs.map((c) => (
                <Typography key={c._id} sx={line}>
                  {formatDateTime(c.createdAt)} proposed by {fullName(c.proposedBy)} ({(c.kinds ?? []).join(", ")}) · {c.status}
                  {c.reason ? `: ${c.reason}` : ""}
                </Typography>
              ))}
            </Box>
          )}
        </Box>
      </Collapse>
    </Box>
  );
};

// selectProps / menuProps / filterField / ui come from SchedulePage so the dropdowns,
// filter boxes and pagination here match the Active tasks view exactly.
const ScheduleArchive = ({ canManage, canConfigure, archiveDays, onArchiveDaysChange, selectProps, menuProps, filterField, ui }) => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  const a11y = readableColors(colors);
  const { formatDate, formatDateTime } = useDateFormat();

  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [assignee, setAssignee] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [people, setPeople] = useState([]);
  const [data, setData] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const rangeBad = !!from && !!to && from > to;
  const reqId = useRef(0);

  useEffect(() => {
    if (canManage) call("/schedules/assignees").then(setPeople).catch(() => setPeople([]));
  }, [canManage]);

  const load = useCallback(async () => {
    if (rangeBad) return;
    const id = ++reqId.current;
    setLoading(true); setError("");
    const p = new URLSearchParams({ page: String(page + 1), limit: String(limit) });
    if (q.trim()) p.set("q", q.trim());
    if (status) p.set("status", status);
    if (canManage && assignee) p.set("assignee", assignee);
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    try {
      const res = await call(`/schedules/archive?${p}`);
      if (id === reqId.current) { setData(res); if (res.archiveAfterDays) { setArchiveDays(res.archiveAfterDays); } }
    } catch (e) {
      if (id === reqId.current) setError(e.message);
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [q, status, assignee, from, to, page, limit, canManage, rangeBad]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const change = (setter) => (v) => { setter(v); setPage(0); };

  // FSR-SCH-022: archive period (Super Admins)
  const [days, setDays] = useState(String(archiveDays));
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState(null);
  useEffect(() => setDays(String(archiveDays)), [archiveDays]);
  const saveDays = async () => {
    setSaving(true); setSaveMsg(null);
    try {
      const n = Number(days);
      const res = await call("/schedules/settings", { method: "PATCH", body: JSON.stringify({ archiveAfterDays: n }) });
      setArchiveDays(res.archiveAfterDays);
      onArchiveDaysChange?.(res.archiveAfterDays);
      setSaveMsg({ severity: "success", text: `Tasks now move to the archive ${res.archiveAfterDays} day(s) after they are completed or cancelled.` });
      load();
    } catch (e) { setSaveMsg({ severity: "error", text: e.message }); }
    finally { setSaving(false); }
  };

  // Same filter-box look as the Active tasks view (falls back to the old look if not passed in).
  const field = { "& .MuiOutlinedInput-root": filterField ?? { backgroundColor: colors.primary[400], fontSize: "13px" } };
  // If SchedulePage did not pass menuProps, build the same styled menu here so the
  // archive never falls back to the default MUI dropdown.
  const lineStrong = alpha(colors.grey[100], 0.26);
  const hoverBg = alpha(colors.grey[100], 0.08);
  const ownMenuProps = {
    PaperProps: {
      sx: {
        mt: "6px", backgroundColor: colors.primary[400], backgroundImage: "none", borderRadius: "10px",
        border: `1px solid ${lineStrong}`, boxShadow: `0 12px 32px ${alpha("#000", 0.35)}`, maxHeight: 320,
        "& .MuiList-root": { p: "6px" },
        "& .MuiMenuItem-root": {
          borderRadius: "6px", minHeight: 40, px: "12px", fontSize: "14px", color: colors.grey[100],
          "&:hover, &.Mui-focusVisible": { backgroundColor: hoverBg },
          "&.Mui-selected": { backgroundColor: alpha(colors.blueAccent[500], 0.22), fontWeight: 600 },
          "&.Mui-selected:hover": { backgroundColor: alpha(colors.blueAccent[500], 0.32) },
        },
      },
    },
  };
  const usedMenuProps = menuProps ?? selectProps?.MenuProps ?? ownMenuProps;
  const selProps = { MenuProps: usedMenuProps, displayEmpty: true };
  const paginationMenu = { MenuProps: usedMenuProps };
  return (
    <Box mt="24px">
      <Typography color={a11y.muted} fontSize="12px" mb="12px">
        Read-only history of completed and cancelled tasks older than {archiveDays} day{archiveDays === 1 ? "" : "s"}.
        {canManage ? "" : " You can only see your own archived tasks."}
      </Typography>

      {canConfigure && (
        <Box backgroundColor={colors.primary[400]} borderRadius="6px" p="12px 16px" mb="16px">
          <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography color={colors.grey[200]} fontSize="13px">Move tasks to the archive after</Typography>
            <TextField size="small" type="number" value={days} onChange={(e) => setDays(e.target.value)} inputProps={{ min: 1, max: 3650 }} sx={{ width: 90 }} />
            <Typography color={colors.grey[200]} fontSize="13px">days (default 21)</Typography>
            <Button size="small" variant="outlined" disabled={saving || String(archiveDays) === days} onClick={saveDays} sx={{ textTransform: "none", fontSize: "12px" }}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </Stack>
          {saveMsg && <Alert severity={saveMsg.severity} sx={{ mt: "10px", fontSize: "12px" }}>{saveMsg.text}</Alert>}
        </Box>
      )}

      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap mb="16px">
        <TextField
          size="small" placeholder="Search title, description, person…" inputProps={{ "aria-label": "Search archived tasks" }} value={q} onChange={(e) => change(setQ)(e.target.value)}
          InputProps={{ startAdornment: <SearchOutlinedIcon sx={{ color: a11y.muted, mr: "6px", fontSize: "18px" }} /> }}
          sx={{ width: { xs: "100%", sm: 260 }, ...field }}
        />
        <TextField
          select size="small" label="Status" value={status} onChange={(e) => change(setStatus)(e.target.value)}
          SelectProps={selProps} InputLabelProps={{ shrink: true }} sx={{ minWidth: 140, ...field }}
        >
          <MenuItem value="">All</MenuItem>
          <MenuItem value="completed">Completed</MenuItem>
          <MenuItem value="cancelled">Cancelled</MenuItem>
        </TextField>
        {canManage && (
          <TextField
            select size="small" label="Assignee" value={assignee} onChange={(e) => change(setAssignee)(e.target.value)}
            SelectProps={selProps} InputLabelProps={{ shrink: true }} sx={{ minWidth: 180, ...field }}
          >
            <MenuItem value="">Everyone</MenuItem>
            {people.map((u) => <MenuItem key={u._id} value={u._id}>{fullName(u)}</MenuItem>)}
          </TextField>
        )}
        <TextField size="small" type="date" label="Due from" value={from} onChange={(e) => change(setFrom)(e.target.value)} InputLabelProps={{ shrink: true }} error={rangeBad} sx={{ width: 160, ...field }} />
        <TextField size="small" type="date" label="Due to" value={to} onChange={(e) => change(setTo)(e.target.value)} InputLabelProps={{ shrink: true }} error={rangeBad}
          helperText={rangeBad ? "Must not be before 'Due from'" : ""} sx={{ width: 160, ...field }} />
        <Typography color={a11y.muted} fontSize="12px">{data.total} {data.total === 1 ? "result" : "results"}</Typography>
      </Stack>

      <Box display="flex" flexDirection="column" gap="10px">
        {loading ? (
          <Box py="50px" display="flex" justifyContent="center" backgroundColor={colors.primary[400]} borderRadius="6px"><CircularProgress size={26} color="secondary" /></Box>
        ) : error ? (
          <Alert severity="error">{error}</Alert>
        ) : data.items.length === 0 ? (
          <Box py="50px" display="flex" flexDirection="column" alignItems="center" backgroundColor={colors.primary[400]} borderRadius="6px">
            <Inventory2OutlinedIcon sx={{ fontSize: 40, color: colors.grey[600] }} />
            <Typography color={a11y.muted} fontSize="14px" mt="10px">No archived tasks found</Typography>
          </Box>
        ) : (
          data.items.map((t) => (
            <ArchiveRow key={t._id} t={t} colors={colors} a11y={a11y} canSeeCorrections={canManage} formatDate={formatDate} formatDateTime={formatDateTime} />
          ))
        )}
      </Box>

      {!error && data.total > 0 && (
        <TablePagination
          component="div" count={data.total} page={page} onPageChange={(_, p) => setPage(p)}
          rowsPerPage={limit} rowsPerPageOptions={PAGE_SIZES} onRowsPerPageChange={(e) => { setLimit(Number(e.target.value)); setPage(0); }}
          labelRowsPerPage="Rows per page"
          SelectProps={paginationMenu}
          sx={{
            mt: "8px", color: colors.grey[200], backgroundColor: colors.primary[400], borderRadius: "6px",
            ...(ui ? { border: `1px solid ${ui.line}` } : {}),
            fontVariantNumeric: "tabular-nums",
            "& .MuiTablePagination-selectLabel, & .MuiTablePagination-displayedRows": { fontSize: "12.5px", m: 0 },
            "& .MuiSelect-select, & .MuiSvgIcon-root": { color: colors.grey[200], fontSize: "13px" },
            "& .MuiToolbar-root": { flexWrap: "wrap", justifyContent: { xs: "center", sm: "flex-end" }, rowGap: "4px" },
          }}
        />
      )}
    </Box>
  );
};

export default ScheduleArchive;