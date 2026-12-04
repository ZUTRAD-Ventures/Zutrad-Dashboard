// ─────────────────────────────────────────────────────────────────────────────
// SchedulePage.jsx – Pure UI. All logic/state lives in useSchedulePage.
//
// Internal task-assignment & accountability page (admins + superadmins only).
// Visual language mirrors ReportsPage: stat tiles, collapsible create form,
// status tabs + search toolbar, left-bordered cards, same dialogs/toast.
//
// BACKEND: this page needs a /schedules API that does NOT exist yet. The full
// contract (collection fields, endpoints, role guard, completion stamping,
// 21-day archive job) is documented at the top of schedule.logic.jsx.
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect, useRef } from "react";
import {
  Box, Typography, useTheme, Button, TextField, MenuItem, Collapse,
  IconButton, Chip, Snackbar, Alert, Stack, Divider, CircularProgress,
  Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions,
  Table, TableHead, TableBody, TableRow, TableCell, TableContainer,
  LinearProgress, FormControlLabel, Checkbox, TablePagination,
} from "@mui/material";
import { tokens } from "../../theme";
import { readableColors, firstInvalidFieldId } from "./schedule.a11y";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import SearchOutlinedIcon from "@mui/icons-material/SearchOutlined";
import AddOutlinedIcon from "@mui/icons-material/AddOutlined";
import EventNoteOutlinedIcon from "@mui/icons-material/EventNoteOutlined";
import PendingOutlinedIcon from "@mui/icons-material/PendingOutlined";
import TaskAltOutlinedIcon from "@mui/icons-material/TaskAltOutlined";
import WarningAmberOutlinedIcon from "@mui/icons-material/WarningAmberOutlined";
import PersonOutlineOutlinedIcon from "@mui/icons-material/PersonOutlineOutlined";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import EventAvailableOutlinedIcon from "@mui/icons-material/EventAvailableOutlined";
import UploadFileOutlinedIcon from "@mui/icons-material/UploadFileOutlined";
import DownloadOutlinedIcon from "@mui/icons-material/DownloadOutlined";
import HistoryOutlinedIcon from "@mui/icons-material/HistoryOutlined";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import BlockOutlinedIcon from "@mui/icons-material/BlockOutlined";
import AutorenewOutlinedIcon from "@mui/icons-material/AutorenewOutlined";
import Header from "../../components/Header";
import ScheduleArchive from "./schedule.archive";
import { useDateFormat } from "../settings/dateFormat.logic";
import {
  STATUS_TABS, PAGE_SIZES, TITLE_MAX, DESCRIPTION_MAX, NOTE_MAX,
  statusStyles, getTabColor, getDisplayState, isDueToday, isOverdue, isAwaitingApproval, fullName,
  daysUntilRemoval, removalDate, useSchedulePage,
  DAY_LABELS,
} from "./schedule.logic";

// visually hidden but read by screen readers (live-region text)
const visuallyHidden = { border: 0, clip: "rect(0 0 0 0)", height: "1px", margin: "-1px", overflow: "hidden", padding: 0, position: "absolute", whiteSpace: "nowrap", width: "1px" };

/* ── StatCard (same shape as Reports/Supply) ─────────────────────────────── */
const StatCard = ({ icon, label, value, accent, colors }) => {
  const a11y = readableColors(colors);
  return (
  <Box
    display="flex" alignItems="center" gap="12px" px="18px" py="12px"
    backgroundColor={colors.primary[400]} borderRadius="6px"
    borderLeft={`3px solid ${accent}`} minWidth="150px"
  >
    <Box color={accent} display="flex">{icon}</Box>
    <Box>
      <Typography fontSize="20px" fontWeight="700" color={colors.grey[100]} lineHeight={1}>{value}</Typography>
      <Typography fontSize="11px" color={a11y.muted} mt="2px">{label}</Typography>
    </Box>
  </Box>
  );
};

/* ── Small labelled value used in each card's detail grid ────────────────── */
const Meta = ({ label, children, colors }) => {
  const a11y = readableColors(colors);
  return (
  <Box minWidth={0}>
    <Typography fontSize="11px" color={a11y.muted} sx={{ textTransform: "uppercase", letterSpacing: "0.05em" }}>
      {label}
    </Typography>
    <Typography fontSize="13px" color={colors.grey[100]} fontWeight={500} sx={{ wordBreak: "break-word" }}>
      {children}
    </Typography>
  </Box>
  );
};

// FSR-SCH-013: "On time" or "N calendar days late". Judged by when staff submitted
// against the deadline then in force; the approval time never changes it.
const timelinessText = (t) =>
  t.onTime ? "On time" : `${t.daysLate} calendar day${t.daysLate === 1 ? "" : "s"} late`;

// FSR-SCH-016: heading for each kind of history entry.
const EVENT_TITLES = {
  created: "Task created",
  correction_proposed: "Change proposed",
  correction_applied: "Change approved and applied",
  correction_rejected: "Change rejected",
  correction_stale: "Change not applied (out of date)",
  completion_submitted: "Completion submitted",
  completion_returned: "Returned for correction",
  submission_cleared: "Submission cleared (task reassigned)",
  completion_approved: "Completion approved",
  cancellation_requested: "Cancellation requested",
  cancellation_approved: "Cancellation approved: task cancelled",
  cancellation_rejected: "Cancellation request rejected",
  cancellation_stale: "Cancellation request not applied (out of date)",
  replacement_created: "Replacement task created",
};

const SchedulePage = () => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  // NFSR-SCH-010: text colours that meet WCAG AA contrast (4.5:1) in both themes.
  const a11y = readableColors(colors);

  const {
    visible, filtered, paged, counts, tabCounts, assignees, loading, loadError, fetchSchedules,
    search, setSearch, activeTab, setActiveTab, clearFilters, hasFilters,
    assigneeFilter, setAssigneeFilter, assigneeOptions, dueFrom, setDueFrom, dueTo, setDueTo, dueRangeInvalid,
    page, setPage, pageSize, setPageSize,
    formOpen, setFormOpen, form, formError, submitting,
    handleChange, handleSubmit, handleCancelForm,
    importState, importParsing, importing, importSummary,
    canExport, exportOpen, exportForm, exporting, exportError, openExport, closeExport, handleExportChange, handleExport,
    isSuper, calOpen, calForm, calLoading, calSaving, calError, newHoliday, setNewHoliday,
    openCalendar, closeCalendar, handleCalChange, toggleCalDay, addHoliday, removeHoliday, saveCalendar,
    canImport, openImport, closeImport, handleImportFile, confirmImport, handleDownloadTemplate,
    handleSubmitCompletion, handleApproveCompletion, handleSendBack, completingId,
    confirmDialog, closeConfirmDialog, submitConfirmDialog, confirmError, completionNote, handleNoteChange,
    cancellations, pendingCancellationFor, canDecideCancellation,
    handleRequestCancellation, handleApproveCancellation, handleRejectCancellation,
    historyState, openHistory, closeHistory, replaceInfo, openReplacement, clearReplacement,
    corrections, pendingCorrectionFor, canDecideCorrection, handleApproveCorrection, handleRejectCorrection,
    corrTarget, corrForm, corrError, corrFieldErrors, corrSubmitting, openCorrection, closeCorrection, handleCorrChange, submitCorrection,
    toast, closeToast, errorDialog, closeErrorDialog,
    canManage, canReview, canConfigure, archiveDays, changeArchiveDays, myId, now, focusId,
  } = useSchedulePage();
  const [view, setView] = useState("active"); // "active" | "archive" (FSR-SCH-023)
  const { formatDate, formatDateTime } = useDateFormat();
  const showKey = (key) => (key ? formatDate(`${String(key).slice(0, 10)}T12:00:00.000Z`) : "—"); // "YYYY-MM-DD" → user's date format
  const assigneeName = (id) => {
    const u = assignees.find((x) => x.id === id);
    return u ? fullName(u) : "";
  };

  // What a screen-reader user hears after a change (polite live region above).
  const announcement = loading
    ? "Loading schedules"
    : corrSubmitting
      ? "Sending the correction for approval"
      : toast.open ? toast.message : `${filtered.length} ${filtered.length === 1 ? "task" : "tasks"} shown`;

  // WCAG 3.3.1: after "Send for approval" fails validation, focus goes to the first
  // field with an error (the person just pressed the button, so this is expected).
  const submittedOnce = useRef(false);
  useEffect(() => {
    if (!corrTarget) { submittedOnce.current = false; return; }
    if (!submittedOnce.current) return;
    const id = firstInvalidFieldId(corrFieldErrors, ["title", "description", "assignedTo", "dueDate", "reason"], "corr-");
    if (id) document.getElementById(id)?.focus();
    else if (corrError) document.getElementById("corr-error")?.focus();
  }, [corrFieldErrors, corrError, corrTarget]);
  const sendCorrection = () => { submittedOnce.current = true; submitCorrection(); };

  const stateIcon = {
    completed: <TaskAltOutlinedIcon sx={{ fontSize: 14 }} />,
    overdue: <WarningAmberOutlinedIcon sx={{ fontSize: 14 }} />,
    pending: <PendingOutlinedIcon sx={{ fontSize: 14 }} />,
    cancelled: <ErrorOutlineIcon sx={{ fontSize: 14 }} />,
  };
  // Overdue is NOT a state: it is a Pending task past its deadline, shown as an extra chip.
  const stateLabel = { completed: "Completed", overdue: "Pending", pending: "Pending", cancelled: "Cancelled" };

  const subtitle = canManage ? "Task Assignments & Accountability" : "Your assigned tasks";

  return (
    <Box
      m="20px" component="section" aria-label="Schedule"
      sx={{
        // WCAG 2.4.7 / 2.4.11: a clearly visible focus ring that is not hidden by the sticky top bar
        "& :focus-visible": { outline: `3px solid ${a11y.link}`, outlineOffset: "2px" },
        "& [id^='task-']": { scrollMarginTop: "90px" },
      }}
    >
      <Header title="SCHEDULE" subtitle={subtitle} />
      {/* WCAG 4.1.3: save results, loading and result counts are announced without moving focus */}
      <Box role="status" aria-live="polite" aria-atomic="true" sx={visuallyHidden}>{announcement}</Box>

      {/* STATS BAR */}
      <Stack direction="row" mt="24px" flexWrap="wrap" gap="12px">
        <StatCard icon={<EventNoteOutlinedIcon />} label="Total Tasks" value={counts.all} accent={a11y.muted} colors={colors} />
        <StatCard icon={<PendingOutlinedIcon />} label="Pending" value={counts.pending} accent={colors.blueAccent[400]} colors={colors} />
        <StatCard icon={<WarningAmberOutlinedIcon />} label="Overdue" value={counts.overdue} accent={counts.overdue > 0 ? colors.redAccent[400] : a11y.muted} colors={colors} />
        <StatCard icon={<TaskAltOutlinedIcon />} label="Completed" value={counts.completed} accent={a11y.accent} colors={colors} />
        <StatCard icon={<BlockOutlinedIcon />} label="Cancelled" value={counts.cancelled} accent={a11y.muted} colors={colors} />
      </Stack>

      {/* VIEW SWITCH: active tasks / read-only archive */}
      <Stack direction="row" spacing={1} mt="20px">
        {[["active", "Active tasks"], ["archive", "Archive"]].map(([key, label]) => (
          <Button
            key={key} size="small" variant={view === key ? "contained" : "outlined"} onClick={() => setView(key)}
            sx={{ textTransform: "none", fontSize: "12px", ...(view === key ? { backgroundColor: colors.blueAccent[700], color: colors.grey[100] } : { borderColor: colors.grey[600], color: colors.grey[300] }) }}
          >
            {label}
          </Button>
        ))}
      </Stack>

      {view === "archive" && (
        <ScheduleArchive canManage={canManage} canConfigure={canConfigure} archiveDays={archiveDays} onArchiveDaysChange={changeArchiveDays} />
      )}

      {view === "active" && (<>
      {/* CREATE FORM (collapsible) — admins and super admins only */}
      {canManage && (
        <>
        <Box mt="24px" mb="16px" backgroundColor={colors.primary[400]} borderRadius="6px" overflow="hidden">
          <Box
            component="button" type="button" aria-expanded={formOpen} aria-controls="schedule-create-form"
            display="flex" justifyContent="space-between" alignItems="center" width="100%"
            p="12px 16px" sx={{ cursor: "pointer", background: "none", border: 0, textAlign: "left", font: "inherit", color: "inherit" }}
            onClick={() => (formOpen ? handleCancelForm() : setFormOpen(true))}
          >
            <Box display="flex" alignItems="center" gap="8px">
              <AddOutlinedIcon sx={{ color: a11y.accent, fontSize: "18px" }} />
              <Typography color={colors.grey[100]} fontWeight="600" fontSize="14px">{replaceInfo ? "Create Replacement Task" : "Assign New Task"}</Typography>
            </Box>
            <Box component="span" aria-hidden="true" sx={{ color: a11y.accent, display: "flex" }}>
              {formOpen ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
            </Box>
          </Box>

          <Collapse in={formOpen} id="schedule-create-form">
            <Box
              p="16px" display="grid" gap="16px"
              gridTemplateColumns={{ xs: "1fr", sm: "repeat(2, 1fr)" }}
              borderTop={`1px solid ${colors.primary[300]}`}
            >
              {replaceInfo && (
                <Box sx={{ gridColumn: { sm: "span 2" } }}>
                  <Alert severity="info" onClose={clearReplacement} sx={{ fontSize: "12px", py: "2px" }}>
                    This is a replacement for “{replaceInfo.title}”. The original task and its history stay exactly as they are.
                  </Alert>
                </Box>
              )}
              <TextField
                variant="filled" label="Task Title" name="title" value={form.title} onChange={handleChange}
                fullWidth sx={{ gridColumn: { sm: "span 2" } }} inputProps={{ maxLength: TITLE_MAX }}
                error={!!formError && !form.title.trim()} disabled={submitting}
              />
              <TextField
                variant="filled" label="Description / Instructions (optional)" name="description"
                value={form.description} onChange={handleChange} multiline rows={3} fullWidth
                sx={{ gridColumn: { sm: "span 2" } }} inputProps={{ maxLength: DESCRIPTION_MAX }}
                disabled={submitting}
              />
              <TextField
                select variant="filled" label="Assigned To" name="assignedTo"
                value={form.assignedTo} onChange={handleChange} fullWidth
                error={!!formError && !form.assignedTo} disabled={submitting}
                helperText={assignees.length === 0 ? "No users could be loaded." : ""}
              >
                {assignees.map((u) => (
                  <MenuItem key={u.id} value={u.id}>
                    {fullName(u)}{u.role ? ` · ${u.role}` : ""}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                variant="filled" label="Due Date" name="dueDate" type="date"
                value={form.dueDate} onChange={handleChange} fullWidth
                InputLabelProps={{ shrink: true }} error={!!formError && !form.dueDate} disabled={submitting}
              />
              {formError && (
                <Box sx={{ gridColumn: { sm: "span 2" } }}>
                  <Alert severity="error" sx={{ fontSize: "12px", py: "2px" }}>{formError}</Alert>
                </Box>
              )}
              <Box sx={{ gridColumn: { sm: "span 2" } }} display="flex" justifyContent="flex-end" gap="10px">
                <Button
                  size="small" variant="outlined" onClick={handleCancelForm} disabled={submitting}
                  sx={{ borderColor: colors.grey[600], color: colors.grey[300], textTransform: "none" }}
                >
                  Cancel
                </Button>
                <Button
                  variant="contained" color="secondary" onClick={handleSubmit} disabled={submitting}
                  startIcon={submitting ? <CircularProgress size={14} color="inherit" /> : null}
                  sx={{ px: "28px", textTransform: "none" }}
                >
                  {submitting ? "Saving…" : "Assign Task"}
                </Button>
              </Box>
            </Box>
          </Collapse>
        </Box>

        </>
      )}

      {/* CORRECTIONS WAITING FOR APPROVAL — admins see them; Super Admins (other than the proposer) decide */}
      {canManage && corrections.length > 0 && (
        <Box mb="16px" backgroundColor={colors.primary[400]} borderRadius="6px" borderLeft={`4px solid ${colors.blueAccent[400]}`} p="14px 16px">
          <Typography color={colors.grey[100]} fontWeight="600" fontSize="14px" mb="8px">
            Corrections awaiting approval ({corrections.length})
          </Typography>
          <Stack spacing={1.5} divider={<Divider sx={{ borderColor: colors.primary[300] }} />}>
            {corrections.map((c) => {
              const names = { title: "Title", description: "Description", dueDate: "Due date", assignedTo: "Assignee" };
              const show = (k, v) => (k === "assignedTo" ? (assigneeName(v) || "—") : (v === "" ? "(blank)" : String(v)));
              return (
                <Box key={c._id}>
                  <Typography color={a11y.accent} fontWeight="600" fontSize="13px">
                    {c.schedule?.title ?? "Task"} · {c.kinds?.join(" + ")}
                  </Typography>
                  <Typography color={a11y.muted} fontSize="12px">
                    Proposed by {fullName(c.proposedBy)} · Reason: {c.reason}
                  </Typography>
                  <Box mt="6px">
                    {Object.keys(c.after || {}).map((k) => (
                      <Typography key={k} fontSize="12px" color={colors.grey[200]} sx={{ wordBreak: "break-word" }}>
                        <b>{names[k] ?? k}:</b> {show(k, c.before?.[k])} → {show(k, c.after[k])}
                      </Typography>
                    ))}
                  </Box>
                  {canDecideCorrection(c) ? (
                    <Box display="flex" gap="8px" mt="8px">
                      <Button size="small" variant="contained" onClick={() => handleApproveCorrection(c)} sx={{ textTransform: "none", fontSize: "12px", backgroundColor: colors.greenAccent[700], "&:hover": { backgroundColor: colors.greenAccent[600] } }}>
                        Approve
                      </Button>
                      <Button size="small" variant="outlined" color="error" onClick={() => handleRejectCorrection(c)} sx={{ textTransform: "none", fontSize: "12px" }}>
                        Reject
                      </Button>
                    </Box>
                  ) : (
                    <Typography color={a11y.muted} fontSize="11px" mt="6px">
                      {String(c.proposedBy?._id ?? c.proposedBy) === myId
                        ? "You proposed this. A different Super Admin must approve it."
                        : "Waiting for a Super Admin to approve."}
                    </Typography>
                  )}
                </Box>
              );
            })}
          </Stack>
        </Box>
      )}

      {/* CANCELLATION REQUESTS WAITING FOR APPROVAL — a second Super Admin decides (FSR-SCH-014) */}
      {canManage && cancellations.length > 0 && (
        <Box mb="16px" backgroundColor={colors.primary[400]} borderRadius="6px" borderLeft={`4px solid ${colors.redAccent[400]}`} p="14px 16px">
          <Typography color={colors.grey[100]} fontWeight="600" fontSize="14px" mb="8px">
            Cancellation requests awaiting approval ({cancellations.length})
          </Typography>
          <Stack spacing={1.5} divider={<Divider sx={{ borderColor: colors.primary[300] }} />}>
            {cancellations.map((c) => (
              <Box key={c._id}>
                <Typography color={a11y.accent} fontWeight="600" fontSize="13px">
                  {c.schedule?.title ?? "Task"}
                </Typography>
                <Typography color={a11y.muted} fontSize="12px" sx={{ wordBreak: "break-word" }}>
                  Requested by {fullName(c.requestedBy)} · Reason: {c.reason}
                </Typography>
                {canDecideCancellation(c) ? (
                  <Box display="flex" gap="8px" mt="8px">
                    <Button size="small" variant="contained" color="error" onClick={() => handleApproveCancellation(c)} sx={{ textTransform: "none", fontSize: "12px" }}>
                      Approve cancellation
                    </Button>
                    <Button size="small" variant="outlined" onClick={() => handleRejectCancellation(c)} sx={{ textTransform: "none", fontSize: "12px", borderColor: colors.grey[600], color: colors.grey[300] }}>
                      Reject
                    </Button>
                  </Box>
                ) : (
                  <Typography color={a11y.muted} fontSize="11px" mt="6px">
                    {String(c.requestedBy?._id ?? c.requestedBy) === myId
                      ? "You requested this. A different Super Admin must approve it."
                      : "Waiting for a Super Admin to approve."}
                  </Typography>
                )}
              </Box>
            ))}
          </Stack>
        </Box>
      )}

      {/* TOOLBAR: tabs + search */}
      <Box display="flex" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap="12px" mb="16px">
        <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap role="group" aria-label="Filter tasks by status">
          {STATUS_TABS.map((tab) => {
            const active = activeTab === tab;
            return (
              <Button
                key={tab} size="small" onClick={() => setActiveTab(tab)} aria-pressed={active}
                sx={{
                  textTransform: "capitalize", fontSize: "12px", px: "12px", borderRadius: "4px", minHeight: 30,
                  // the active tab is shown by weight and a thick underline as well as colour (WCAG 1.4.1)
                  fontWeight: active ? 700 : 500,
                  backgroundColor: "transparent",
                  color: active ? colors.grey[100] : a11y.muted,
                  borderBottom: active ? `3px solid ${getTabColor(tab, colors)}` : "3px solid transparent",
                  "&:hover": { backgroundColor: colors.primary[300] },
                }}
              >
                {tab} ({tabCounts[tab]})
              </Button>
            );
          })}
        </Stack>

        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ width: { xs: "100%", sm: "auto" } }}>
          <TextField
            variant="outlined" size="small" placeholder="Search title, description, person…"
            value={search} onChange={(e) => setSearch(e.target.value)}
            inputProps={{ "aria-label": "Search tasks by title, description or person" }}
            InputProps={{ startAdornment: <SearchOutlinedIcon aria-hidden="true" sx={{ color: a11y.muted, mr: "6px", fontSize: "18px" }} /> }}
            sx={{
              width: { xs: "100%", sm: 250 },
              "& .MuiOutlinedInput-root": { backgroundColor: colors.primary[400], fontSize: "13px" },
            }}
          />
          <Typography color={a11y.muted} fontSize="12px" sx={{ whiteSpace: "nowrap" }} aria-hidden="true">
            {filtered.length} {filtered.length === 1 ? "result" : "results"}
          </Typography>
          {canImport && (
          <Button
            size="small" variant="outlined" startIcon={<UploadFileOutlinedIcon />}
            onClick={openImport}
            sx={{
              borderColor: colors.greenAccent[600], color: a11y.accent,
              fontSize: "12px", textTransform: "none", whiteSpace: "nowrap",
              "&:hover": { borderColor: a11y.accent, backgroundColor: colors.greenAccent[900] },
            }}
          >
            Import file
          </Button>
          )}
          {canExport && (
          <Button
            size="small" variant="outlined" startIcon={<FileDownloadOutlinedIcon />} onClick={openExport}
            sx={{ borderColor: colors.grey[600], color: colors.grey[200], fontSize: "12px", textTransform: "none", whiteSpace: "nowrap" }}
          >
            Export CSV
          </Button>
          )}
          {isSuper && (
          <Button
            size="small" variant="outlined" startIcon={<EventAvailableOutlinedIcon />} onClick={openCalendar}
            sx={{ borderColor: colors.grey[600], color: colors.grey[200], fontSize: "12px", textTransform: "none", whiteSpace: "nowrap" }}
          >
            Business calendar
          </Button>
          )}
        </Stack>
      </Box>

      {/* FILTERS: assignee + due-date range (FSR-SCH-020) */}
      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap mb="16px">
        {canManage && (
          <TextField
            select size="small" label="Assignee" value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            sx={{ minWidth: 180, "& .MuiOutlinedInput-root": { backgroundColor: colors.primary[400], fontSize: "13px" } }}
          >
            <MenuItem value="">Everyone</MenuItem>
            {assigneeOptions.map((o) => <MenuItem key={o.id} value={o.id}>{o.name}</MenuItem>)}
          </TextField>
        )}
        <TextField
          size="small" type="date" label="Due from" value={dueFrom}
          onChange={(e) => setDueFrom(e.target.value)} InputLabelProps={{ shrink: true }}
          error={dueRangeInvalid}
          sx={{ width: 160, "& .MuiOutlinedInput-root": { backgroundColor: colors.primary[400], fontSize: "13px" } }}
        />
        <TextField
          size="small" type="date" label="Due to" value={dueTo}
          onChange={(e) => setDueTo(e.target.value)} InputLabelProps={{ shrink: true }}
          error={dueRangeInvalid} helperText={dueRangeInvalid ? "Must not be before 'Due from'" : ""}
          sx={{ width: 160, "& .MuiOutlinedInput-root": { backgroundColor: colors.primary[400], fontSize: "13px" } }}
        />
        {hasFilters && (
          <Button size="small" onClick={clearFilters} sx={{ color: a11y.link, fontSize: "12px", textTransform: "none" }}>
            Clear filters
          </Button>
        )}
      </Stack>

      {/* LIST: loading / error / empty / cards */}
      <Box display="flex" flexDirection="column" gap="10px">
        {loading ? (
          <Box py="60px" display="flex" flexDirection="column" alignItems="center" backgroundColor={colors.primary[400]} borderRadius="6px" role="status">
            <CircularProgress size={28} color="secondary" aria-hidden="true" />
            <Typography color={a11y.muted} fontSize="13px" mt="12px">Loading schedules…</Typography>
          </Box>
        ) : loadError ? (
          <Box py="50px" px="20px" display="flex" flexDirection="column" alignItems="center" textAlign="center" backgroundColor={colors.primary[400]} borderRadius="6px" role="alert">
            <ErrorOutlineIcon sx={{ fontSize: 40, color: colors.redAccent[400] }} />
            <Typography color={colors.grey[200]} fontSize="14px" mt="10px">Couldn't load schedules</Typography>
            <Typography color={a11y.muted} fontSize="12px" mt="4px">{loadError}</Typography>
            <Button size="small" onClick={fetchSchedules} sx={{ mt: "10px", color: a11y.link, fontSize: "12px", textTransform: "none" }}>
              Try again
            </Button>
          </Box>
        ) : filtered.length === 0 ? (
          <Box py="60px" display="flex" flexDirection="column" alignItems="center" backgroundColor={colors.primary[400]} borderRadius="6px">
            <EventNoteOutlinedIcon sx={{ fontSize: 40, color: colors.grey[600] }} />
            <Typography color={a11y.muted} fontSize="14px" mt="10px">
              {visible.length === 0 ? (canManage ? "No tasks have been assigned yet" : "No tasks are assigned to you") : "No tasks match your filters"}
            </Typography>
            {visible.length === 0 ? (canManage ? (
              <Button size="small" onClick={() => setFormOpen(true)} sx={{ mt: "8px", color: a11y.link, fontSize: "12px", textTransform: "none" }}>
                Assign the first task
              </Button>
            ) : null) : (
              <Button size="small" onClick={clearFilters} sx={{ mt: "8px", color: a11y.link, fontSize: "12px", textTransform: "none" }}>
                Clear filters
              </Button>
            )}
          </Box>
        ) : (
          paged.map((s) => {
            const state = getDisplayState(s, now);
            const awaiting = isAwaitingApproval(s);
            const ss = statusStyles(awaiting ? "awaiting" : state, colors);
            const done = s.status === "completed" || s.status === "cancelled";
            const left = daysUntilRemoval(s);
            const assigneeId = String(s.assignedTo?._id ?? s.assignedTo?.id ?? s.assignedTo ?? "");
            const isMine = assigneeId === myId;
            const proposal = canManage ? pendingCorrectionFor(s.id) : null;
            const cancelRequest = canManage ? pendingCancellationFor(s.id) : null;
            const tl = s.timeliness;
            const isSubmitter = String(s.submission?.by?._id ?? s.submission?.by ?? "") === myId;
            const busy = completingId === s.id;
            return (
              <Box
                key={s.id} id={`task-${s.id}`} component="article" aria-label={`Task: ${s.title}`} backgroundColor={colors.primary[400]} borderRadius="6px"
                borderLeft={`4px solid ${ss.border}`} overflow="hidden"
                sx={{
                  opacity: 1, transition: "box-shadow 0.15s",
                  outline: focusId === s.id ? `2px solid ${colors.blueAccent[400]}` : "none",
                  "&:hover": { boxShadow: `0 2px 12px ${colors.primary[200]}22` },
                }}
              >
                <Box p="16px 20px">
                  {/* header */}
                  <Box display="flex" justifyContent="space-between" alignItems="flex-start" gap="12px" mb="10px" flexWrap="wrap">
                    <Box minWidth={0} flex={1}>
                      <Typography
                        color={done ? a11y.muted : a11y.accent} fontWeight="700" fontSize="15px"
                        sx={{ textDecoration: done ? "line-through" : "none", wordBreak: "break-word" }}
                      >
                        {s.title}
                      </Typography>
                      <Typography color={a11y.muted} fontSize="12px" mt="2px" display="flex" alignItems="center" gap="4px">
                        <PersonOutlineOutlinedIcon sx={{ fontSize: 14 }} />
                        Assigned to {fullName(s.assignedTo)}
                      </Typography>
                      {s.replacesSchedule?.title && (
                        <Typography color={a11y.muted} fontSize="11px" mt="2px">
                          Replaces: {s.replacesSchedule.title} ({s.replacesSchedule.status})
                        </Typography>
                      )}
                    </Box>
                    <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap justifyContent="flex-end">
                      <Chip
                        icon={stateIcon[state === "overdue" ? "pending" : state]} label={stateLabel[state]} size="small"
                        sx={{
                          backgroundColor: statusStyles(state === "overdue" ? "pending" : state, colors).bg,
                          color: statusStyles(state === "overdue" ? "pending" : state, colors).text,
                          fontWeight: 600, fontSize: "11px",
                          "& .MuiChip-icon": { color: statusStyles(state === "overdue" ? "pending" : state, colors).text },
                        }}
                      />
                      {state === "overdue" && (
                        <Chip
                          icon={stateIcon.overdue} label="Overdue" size="small"
                          sx={{ backgroundColor: colors.redAccent[700], color: a11y.danger, fontWeight: 600, fontSize: "11px", "& .MuiChip-icon": { color: a11y.danger } }}
                        />
                      )}
                      {s.status === "pending" && isDueToday(s, now) && (
                        <Chip label="Due today" size="small" sx={{ backgroundColor: colors.blueAccent[700], color: colors.blueAccent[200], fontWeight: 600, fontSize: "11px" }} />
                      )}
                      {s.assigneeInactive && (
                        <Chip label="Assignee deactivated" size="small" sx={{ backgroundColor: colors.redAccent[800] ?? colors.redAccent[700], color: colors.redAccent[200], fontWeight: 600, fontSize: "11px" }} />
                      )}
                      {awaiting && (
                        <Chip label="Awaiting approval" size="small" sx={{ backgroundColor: colors.blueAccent[800] ?? colors.blueAccent[700], color: colors.blueAccent[100], fontWeight: 600, fontSize: "11px" }} />
                      )}
                      {cancelRequest && (
                        <Chip label="Cancellation pending" size="small" variant="outlined" sx={{ color: a11y.danger, borderColor: colors.redAccent[500], fontSize: "11px" }} />
                      )}
                      {proposal && (
                        <Chip label="Correction pending" size="small" variant="outlined" sx={{ color: colors.grey[300], borderColor: colors.grey[600], fontSize: "11px" }} />
                      )}
                    </Stack>
                  </Box>

                  <Divider sx={{ borderColor: colors.primary[300], mb: "10px" }} />

                  {s.description && (
                    <Typography color={colors.grey[200]} fontSize="13px" lineHeight={1.7} mb="12px" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                      {s.description}
                    </Typography>
                  )}

                  {/* detail grid */}
                  <Box display="grid" gap="12px" mb={done ? "0" : "12px"} gridTemplateColumns={{ xs: "repeat(2, 1fr)", md: "repeat(4, 1fr)" }}>
                    <Meta label="Due" colors={colors}>
                      <Box component="span" color={isOverdue(s, now) ? a11y.danger : "inherit"}>
                        {formatDate(s.dueDate)}
                        {state === "overdue" && " · overdue"}
                      </Box>
                    </Meta>
                    <Meta label="Created by" colors={colors}>
                      {fullName(s.createdBy)}
                      <Typography component="span" display="block" fontSize="11px" color={a11y.muted}>
                        {formatDate(s.createdAt)}
                      </Typography>
                    </Meta>
                    {s.deadlineRevised && (
                      <Meta label="Original deadline" colors={colors}>
                        {formatDate(s.originalDueDate)}
                        <Typography component="span" display="block" fontSize="11px" color={a11y.muted}>
                          Revised {s.deadlineHistory.length - 1} time{s.deadlineHistory.length - 1 === 1 ? "" : "s"} · see History
                        </Typography>
                      </Meta>
                    )}
                    {/* FSR-SCH-013: submission time, approval time and lateness are shown separately */}
                    {tl && (
                      <>
                        <Meta label="Submitted" colors={colors}>
                          {formatDateTime(tl.submittedAt)}
                          {s.submission?.by && (
                            <Typography component="span" display="block" fontSize="11px" color={a11y.muted}>by {fullName(s.submission.by)}</Typography>
                          )}
                        </Meta>
                        <Meta label="Approved" colors={colors}>
                          {tl.approvedAt ? formatDateTime(tl.approvedAt) : "Not approved"}
                          {s.status === "completed" && (
                            <Typography component="span" display="block" fontSize="11px" color={a11y.muted}>by {fullName(s.completedBy)}</Typography>
                          )}
                        </Meta>
                        <Meta label="Timeliness" colors={colors}>
                          <Box component="span" color={tl.onTime ? a11y.accent : a11y.danger}>{timelinessText(tl)}</Box>
                          <Typography component="span" display="block" fontSize="11px" color={a11y.muted}>
                            Deadline then: {showKey(tl.dueDate)}
                          </Typography>
                        </Meta>
                      </>
                    )}
                    {s.status === "cancelled" && (
                      <>
                        <Meta label="Cancelled" colors={colors}>
                          {formatDateTime(s.cancelledAt)}
                          <Typography component="span" display="block" fontSize="11px" color={a11y.muted}>approved by {fullName(s.cancelledBy)}</Typography>
                        </Meta>
                        <Meta label="Requested by" colors={colors}>{fullName(s.cancellationRequestedBy)}</Meta>
                        {s.cancellationReason && (
                          <Box sx={{ gridColumn: "1 / -1" }}>
                            <Meta label="Cancellation reason" colors={colors}>
                              <Box component="span" sx={{ whiteSpace: "pre-wrap" }}>{s.cancellationReason}</Box>
                            </Meta>
                          </Box>
                        )}
                      </>
                    )}
                    {s.status === "completed" && (
                      <>
                        {s.completionNote && (
                          <Box sx={{ gridColumn: "1 / -1" }}>
                            <Meta label="Completion note" colors={colors}>
                              <Box component="span" sx={{ whiteSpace: "pre-wrap" }}>{s.completionNote}</Box>
                            </Meta>
                          </Box>
                        )}
                      </>
                    )}
                  </Box>

                  {done && (
                    <Typography color={a11y.muted} fontSize="11px" mt="10px">
                      Leaves this page on {formatDate(removalDate(s))} ({left === 0 ? "today" : `in ${left} day${left === 1 ? "" : "s"}`}) · kept {archiveDays} days after completion
                    </Typography>
                  )}

                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center" mt={done ? "10px" : 0}>
                      {/* the assignee submits; it is not Completed until a reviewer approves */}
                      {s.status === "pending" && isMine && !awaiting && (
                        <Button
                          size="small" variant="contained" disabled={busy}
                          startIcon={busy ? <CircularProgress size={14} color="inherit" /> : <CheckCircleOutlineIcon />}
                          onClick={() => handleSubmitCompletion(s.id)}
                          sx={{ backgroundColor: colors.greenAccent[700], color: colors.greenAccent[100], textTransform: "none", fontSize: "12px", "&:hover": { backgroundColor: colors.greenAccent[600] } }}
                        >
                          Submit as completed
                        </Button>
                      )}
                      {s.status === "pending" && awaiting && (
                        <Typography color={a11y.muted} fontSize="12px">
                          Submitted by {fullName(s.submission?.by)} {formatDateTime(s.submission?.at)}
                          {s.submission?.note ? ` · "${s.submission.note}"` : ""}
                        </Typography>
                      )}
                      {/* FSR-SCH-011: Super Admins only, never the assignee or the submitter */}
                      {awaiting && canReview && !isSubmitter && !isMine && (
                        <>
                          <Button size="small" variant="contained" disabled={busy} onClick={() => handleApproveCompletion(s.id)} aria-label={`Approve completion of: ${s.title}`}
                            sx={{ backgroundColor: colors.greenAccent[700], color: colors.greenAccent[100], textTransform: "none", fontSize: "12px", "&:hover": { backgroundColor: colors.greenAccent[600] } }}>
                            Approve completion
                          </Button>
                          <Button size="small" variant="outlined" color="warning" disabled={busy} onClick={() => handleSendBack(s.id)} aria-label={`Return for correction: ${s.title}`} sx={{ textTransform: "none", fontSize: "12px" }}>
                            Return for correction
                          </Button>
                        </>
                      )}
                      {s.status === "pending" && canManage && !proposal && (
                        <Button size="small" variant="outlined" onClick={() => openCorrection(s)} aria-label={`Edit or reassign task: ${s.title}`}
                          sx={{ borderColor: colors.grey[600], color: colors.grey[300], textTransform: "none", fontSize: "12px" }}>
                          Edit / Reassign
                        </Button>
                      )}
                      {/* FSR-SCH-014: a Super Admin asks; a different Super Admin approves */}
                      {s.status === "pending" && isSuper && !cancelRequest && (
                        <Button size="small" variant="outlined" color="error" startIcon={<CancelOutlinedIcon />} onClick={() => handleRequestCancellation(s.id)} aria-label={`Request cancellation of: ${s.title}`}
                          sx={{ textTransform: "none", fontSize: "12px" }}>
                          Request cancellation
                        </Button>
                      )}
                      {/* FSR-SCH-015: Completed/Cancelled are final; a replacement is a new, linked task */}
                      {done && canManage && (
                        <Button size="small" variant="outlined" startIcon={<AutorenewOutlinedIcon />} onClick={() => openReplacement(s)}
                          sx={{ borderColor: colors.grey[600], color: colors.grey[300], textTransform: "none", fontSize: "12px" }}>
                          Create replacement task
                        </Button>
                      )}
                      {/* FSR-SCH-016 */}
                      <Button size="small" startIcon={<HistoryOutlinedIcon />} onClick={() => openHistory(s)} aria-label={`History of task: ${s.title}`}
                        sx={{ color: a11y.link, textTransform: "none", fontSize: "12px" }}>
                        History
                      </Button>
                  </Stack>
                </Box>
              </Box>
            );
          })
        )}
      </Box>

      {/* PAGINATION (FSR-SCH-021): 10 / 25 / 50 / 100 rows, range and total */}
      {!loading && !loadError && filtered.length > 0 && (
        <TablePagination
          component="div"
          count={filtered.length}
          page={page}
          onPageChange={(_, p) => setPage(p)}
          rowsPerPage={pageSize}
          rowsPerPageOptions={PAGE_SIZES}
          onRowsPerPageChange={(e) => setPageSize(e.target.value)}
          labelRowsPerPage="Rows per page"
          sx={{
            mt: "8px", color: colors.grey[300], backgroundColor: colors.primary[400], borderRadius: "6px",
            "& .MuiTablePagination-selectLabel, & .MuiTablePagination-displayedRows": { fontSize: "12px", m: 0 },
            "& .MuiSelect-select, & .MuiSvgIcon-root": { color: colors.grey[300], fontSize: "13px" },
          }}
        />
      )}

      </>)}

      {/* EXCEL IMPORT — bulk upload of tasks (POST /schedules/bulk) */}
      <Dialog
        open={importState.open} onClose={closeImport} maxWidth="md" fullWidth
        PaperProps={{ sx: { backgroundColor: colors.primary[400] } }}
      >
        <DialogTitle sx={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "15px", fontWeight: 700 }}>
          <UploadFileOutlinedIcon sx={{ color: a11y.accent }} />
          Import Tasks from Excel
        </DialogTitle>

        <DialogContent>
          {/* step 1 — choose file */}
          {importState.rows.length === 0 && !importParsing && (
            <Box display="flex" flexDirection="column" gap="14px" py="4px">
              <Typography color={colors.grey[300]} fontSize="13px">
                Upload an <b>.xlsx</b> or <b>.csv</b> file (up to 500 rows and 5 MB). The first row must be a header with these
                columns (any order): <b>Title, Description, Assigned To, Due Date</b>. Description is optional.
                Assigned To is a person's full name or email (see the People sheet in the template).
                Due Date can be an Excel date or text like 2026-12-31 or 31/12/2026, and cannot be in the past.
              </Typography>

              <Box
                component="label"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); handleImportFile(e.dataTransfer.files?.[0]); }}
                sx={{
                  display: "flex", flexDirection: "column", alignItems: "center", gap: "8px",
                  p: "28px", cursor: "pointer", borderRadius: "6px",
                  border: `2px dashed ${colors.grey[600]}`,
                  "&:hover": { borderColor: a11y.accent },
                }}
              >
                <UploadFileOutlinedIcon sx={{ fontSize: 36, color: a11y.accent }} />
                <Typography color={colors.grey[200]} fontSize="13px">
                  Click to choose a file, or drag it here
                </Typography>
                <input
                  type="file" hidden accept=".xlsx,.csv"
                  onChange={(e) => { handleImportFile(e.target.files?.[0]); e.target.value = ""; }}
                />
              </Box>

              {importState.error && (
                <Alert severity="error" sx={{ fontSize: "12px" }}>
                  {importState.fileName ? `${importState.fileName}: ` : ""}{importState.error}
                </Alert>
              )}

              <Box>
                <Button
                  size="small" startIcon={<DownloadOutlinedIcon />} onClick={handleDownloadTemplate}
                  sx={{ color: a11y.link, textTransform: "none", fontSize: "12px" }}
                >
                  Download blank template
                </Button>
              </Box>
            </Box>
          )}

          {/* parsing */}
          {importParsing && (
            <Box display="flex" alignItems="center" gap="12px" py="24px" justifyContent="center">
              <CircularProgress size={20} color="secondary" />
              <Typography color={colors.grey[300]} fontSize="13px">Reading {importState.fileName}…</Typography>
            </Box>
          )}

          {/* step 2 — preview */}
          {importState.rows.length > 0 && (
            <Box display="flex" flexDirection="column" gap="12px">
              <Typography color={colors.grey[300]} fontSize="13px">
                <b>{importState.fileName}</b> — {importSummary.total.toLocaleString()} row{importSummary.total !== 1 ? "s" : ""} found
              </Typography>

              <Box display="flex" gap="8px" flexWrap="wrap">
                <Chip
                  icon={<CheckCircleOutlineIcon />}
                  label={`${importSummary.toImport.toLocaleString()} ready to import`}
                  size="small"
                  sx={{ backgroundColor: colors.greenAccent[800], color: colors.greenAccent[200] }}
                />
                {importSummary.invalid > 0 && (
                  <Chip
                    icon={<ErrorOutlineIcon />}
                    label={`${importSummary.invalid} with errors (skipped)`}
                    size="small"
                    sx={{ backgroundColor: colors.redAccent[800], color: colors.redAccent[200] }}
                  />
                )}
                {importSummary.duplicates > 0 && (
                  <Chip
                    icon={<WarningAmberOutlinedIcon />}
                    label={`${importSummary.duplicates} duplicate${importSummary.duplicates !== 1 ? "s" : ""} (rejected)`}
                    size="small"
                    sx={{ backgroundColor: colors.grey[700], color: colors.grey[100] }}
                  />
                )}
              </Box>

              {importState.missingColumns.length > 0 && (
                <Alert severity="warning" sx={{ fontSize: "12px" }}>
                  Column(s) not found: {importState.missingColumns.join(", ")}. Rows will be marked as errors until they are added.
                </Alert>
              )}

              {importSummary.duplicates > 0 && (
                <Alert severity="info" sx={{ fontSize: "12px" }}>
                  Rows that match a Pending task (same title, person and due date), or repeat earlier in this file, are rejected and left out.
                </Alert>
              )}
              {importSummary.nonWorking > 0 && (
                <Alert severity="warning" sx={{ fontSize: "12px" }}>
                  {importSummary.nonWorking} row{importSummary.nonWorking === 1 ? " is" : "s are"} due on a holiday or non-working day. Dates are never moved automatically; you will be asked to confirm before importing.
                </Alert>
              )}
              <Typography color={a11y.muted} fontSize="11px">
                All ready rows are saved together as one batch. If anything fails, nothing is saved.
              </Typography>

              <TableContainer sx={{ maxHeight: 340, border: `1px solid ${colors.primary[300]}`, borderRadius: "4px" }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      {["Row", "Title", "Assigned To", "Due Date", "Description", "Status"].map((h) => (
                        <TableCell key={h} sx={{ backgroundColor: colors.blueAccent[700], color: colors.grey[100], fontSize: "11px", fontWeight: 700 }}>
                          {h}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {importState.rows.slice(0, 200).map((r) => {
                      const bad = r.errors.length > 0;
                      const cell = { fontSize: "12px", color: bad ? a11y.muted : colors.grey[100], borderBottom: `1px solid ${colors.primary[300]}` };
                      return (
                        <TableRow key={r.rowNum} sx={bad ? { backgroundColor: `${colors.redAccent[900]}66` } : undefined}>
                          <TableCell sx={cell}>{r.rowNum}</TableCell>
                          <TableCell sx={cell}>{r.data.title || "—"}</TableCell>
                          <TableCell sx={cell}>{r.data.assigneeName || r.data.assigneeText || "—"}</TableCell>
                          <TableCell sx={cell}>{r.data.dueDate || "—"}</TableCell>
                          <TableCell sx={{ ...cell, maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {r.data.description || "—"}
                          </TableCell>
                          <TableCell sx={{ ...cell, color: bad ? a11y.danger : r.duplicate ? colors.grey[300] : colors.greenAccent[300] }}>
                            {bad ? r.errors.join("; ") : r.duplicate ? "Duplicate (rejected)" : r.nonWorking ? `OK, due on ${r.nonWorking}` : "OK"}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
              {importState.rows.length > 200 && (
                <Typography color={a11y.muted} fontSize="11px">
                  Showing the first 200 of {importState.rows.length.toLocaleString()} rows. All valid rows will be imported.
                </Typography>
              )}

              {importing && <LinearProgress color="secondary" />}
            </Box>
          )}
        </DialogContent>

        <DialogActions sx={{ px: "24px", pb: "16px", gap: "8px" }}>
          <Button size="small" onClick={closeImport} disabled={importing} sx={{ color: a11y.muted, textTransform: "none" }}>
            Cancel
          </Button>
          {importState.rows.length > 0 && (
            <>
              <Button
                size="small" variant="outlined" component="label" disabled={importing}
                sx={{ borderColor: colors.grey[600], color: colors.grey[300], textTransform: "none" }}
              >
                Choose different file
                <input
                  type="file" hidden accept=".xlsx,.csv"
                  onChange={(e) => { handleImportFile(e.target.files?.[0]); e.target.value = ""; }}
                />
              </Button>
              <Button
                size="small" variant="contained" color="secondary"
                disabled={importing || importSummary.toImport === 0}
                onClick={confirmImport}
                sx={{ textTransform: "none" }}
              >
                Import {importSummary.toImport.toLocaleString()} task{importSummary.toImport === 1 ? "" : "s"}
              </Button>
            </>
          )}
        </DialogActions>
      </Dialog>

      {/* EDIT / REASSIGN A PENDING TASK — sent for approval by a different Super Admin */}
      <Dialog open={!!corrTarget} onClose={closeCorrection} maxWidth="sm" fullWidth PaperProps={{ sx: { backgroundColor: colors.primary[400] } }}>
        <DialogTitle sx={{ fontSize: "15px", fontWeight: 700 }}>Edit / Reassign task</DialogTitle>
        <DialogContent>
          <Typography color={a11y.muted} fontSize="12px" mb="14px">
            The task stays as it is until a different Super Admin approves this change. The affected assignee(s) are notified once it is applied.
          </Typography>
          <Box display="grid" gap="14px" gridTemplateColumns={{ xs: "1fr", sm: "repeat(2, 1fr)" }}>
            <TextField variant="filled" label="Task Title" name="title" id="corr-title" value={corrForm.title} onChange={handleCorrChange}
              fullWidth sx={{ gridColumn: { sm: "span 2" } }} inputProps={{ maxLength: TITLE_MAX }} disabled={corrSubmitting}
              error={!!corrFieldErrors.title} helperText={corrFieldErrors.title || ""} />
            <TextField variant="filled" label="Description" name="description" id="corr-description" value={corrForm.description} onChange={handleCorrChange}
              multiline rows={3} fullWidth sx={{ gridColumn: { sm: "span 2" } }} inputProps={{ maxLength: DESCRIPTION_MAX }} disabled={corrSubmitting}
              error={!!corrFieldErrors.description} helperText={corrFieldErrors.description || ""} />
            <TextField select variant="filled" label="Assigned To" name="assignedTo" id="corr-assignedTo" value={corrForm.assignedTo} onChange={handleCorrChange} fullWidth disabled={corrSubmitting}
              error={!!corrFieldErrors.assignedTo} helperText={corrFieldErrors.assignedTo || "Picking a different person reassigns the task."}>
              {assignees.map((u) => (
                <MenuItem key={u.id} value={u.id}>{fullName(u)}{u.role ? ` · ${u.role}` : ""}</MenuItem>
              ))}
            </TextField>
            <TextField variant="filled" label="Due Date" name="dueDate" id="corr-dueDate" type="date" value={corrForm.dueDate} onChange={handleCorrChange}
              fullWidth InputLabelProps={{ shrink: true }} disabled={corrSubmitting}
              error={!!corrFieldErrors.dueDate} helperText={corrFieldErrors.dueDate || ""} />
            <TextField variant="filled" label="Reason for this change" name="reason" id="corr-reason" required value={corrForm.reason} onChange={handleCorrChange}
              multiline rows={2} fullWidth sx={{ gridColumn: { sm: "span 2" } }} inputProps={{ maxLength: NOTE_MAX }}
              error={!!corrFieldErrors.reason}
              helperText={corrFieldErrors.reason || `3–${NOTE_MAX} characters · ${corrForm.reason.length}/${NOTE_MAX}`} disabled={corrSubmitting} />
            {corrError && (
              <Box sx={{ gridColumn: { sm: "span 2" } }}>
                <Alert id="corr-error" tabIndex={-1} role="alert" severity="error" sx={{ fontSize: "12px", py: "2px" }}>{corrError}</Alert>
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: "24px", pb: "16px", gap: "8px" }}>
          <Button onClick={closeCorrection} size="small" disabled={corrSubmitting} sx={{ color: colors.grey[300], textTransform: "none" }}>Cancel</Button>
          <Button onClick={sendCorrection} variant="contained" color="secondary" size="small" disabled={corrSubmitting} aria-busy={corrSubmitting} sx={{ textTransform: "none", px: "20px" }}
            startIcon={corrSubmitting ? <CircularProgress size={14} color="inherit" /> : null}>
            {corrSubmitting ? "Sending…" : "Send for approval"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* EXPORT CSV (FSR-SCH-024) */}
      <Dialog open={exportOpen} onClose={closeExport} maxWidth="xs" fullWidth PaperProps={{ sx: { backgroundColor: colors.primary[400] } }}>
        <DialogTitle sx={{ fontSize: "15px", fontWeight: 700 }}>Export tasks to CSV</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ color: a11y.muted, fontSize: "12.5px", mb: "14px" }}>
            Includes active and archived tasks you are allowed to see. The date range is on the due date. Every export is logged.
          </DialogContentText>
          <Stack spacing="14px">
            <TextField variant="filled" size="small" label="From (due date)" name="from" type="date" value={exportForm.from} onChange={handleExportChange} InputLabelProps={{ shrink: true }} fullWidth disabled={exporting} />
            <TextField variant="filled" size="small" label="To (due date)" name="to" type="date" value={exportForm.to} onChange={handleExportChange} InputLabelProps={{ shrink: true }} fullWidth disabled={exporting} />
            <TextField select variant="filled" size="small" label="Status" name="status" value={exportForm.status} onChange={handleExportChange} fullWidth disabled={exporting}>
              {["all", "pending", "overdue", "completed", "cancelled"].map((v) => (
                <MenuItem key={v} value={v} sx={{ textTransform: "capitalize" }}>{v}</MenuItem>
              ))}
            </TextField>
            {exportError && <Alert severity="error" sx={{ fontSize: "12px" }}>{exportError}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: "24px", pb: "16px" }}>
          <Button onClick={closeExport} disabled={exporting} size="small" sx={{ color: colors.grey[300], textTransform: "none" }}>Cancel</Button>
          <Button onClick={handleExport} disabled={exporting} variant="contained" color="secondary" size="small" sx={{ textTransform: "none", px: "20px" }}
            startIcon={exporting ? <CircularProgress size={14} color="inherit" /> : null}>
            {exporting ? "Preparing…" : "Download CSV"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* BUSINESS CALENDAR (FSR-SCH-031) — Super Admins only */}
      <Dialog open={calOpen} onClose={closeCalendar} maxWidth="sm" fullWidth PaperProps={{ sx: { backgroundColor: colors.primary[400] } }}>
        <DialogTitle sx={{ fontSize: "15px", fontWeight: 700 }}>Business calendar</DialogTitle>
        <DialogContent>
          {calLoading ? (
            <Box display="flex" justifyContent="center" py="20px"><CircularProgress size={22} /></Box>
          ) : (
            <Stack spacing="16px" mt="4px">
              <Typography fontSize="12px" color={a11y.muted}>
                Used for deadlines, end-of-day alerts and the timezone. Due dates are never moved automatically: a deadline on a holiday or non-working day needs an explicit confirmation.
              </Typography>
              <Box>
                <Typography fontSize="12px" color={colors.grey[300]} mb="6px">Working days</Typography>
                <Stack direction="row" gap="6px" flexWrap="wrap">
                  {DAY_LABELS.map((label, d) => (
                    <Chip key={d} label={label} size="small" clickable onClick={() => toggleCalDay(d)}
                      color={calForm.workingDays.includes(d) ? "secondary" : "default"}
                      variant={calForm.workingDays.includes(d) ? "filled" : "outlined"} />
                  ))}
                </Stack>
              </Box>
              <Box display="grid" gap="12px" gridTemplateColumns={{ xs: "1fr 1fr", sm: "repeat(4, 1fr)" }}>
                <TextField variant="filled" size="small" label="Day starts" name="workdayStart" type="time" value={calForm.workdayStart} onChange={handleCalChange} InputLabelProps={{ shrink: true }} />
                <TextField variant="filled" size="small" label="Day ends" name="workdayEnd" type="time" value={calForm.workdayEnd} onChange={handleCalChange} InputLabelProps={{ shrink: true }} />
                <TextField variant="filled" size="small" label="Reminder (min before end)" name="reminderLeadMinutes" type="number" value={calForm.reminderLeadMinutes} onChange={handleCalChange} />
                <TextField variant="filled" size="small" label="Timezone" name="timezone" value={calForm.timezone} onChange={handleCalChange} helperText="e.g. Africa/Lagos" />
              </Box>
              <Divider />
              <Box>
                <Typography fontSize="12px" color={colors.grey[300]} mb="6px">Public holidays ({calForm.holidays.length})</Typography>
                <Stack direction="row" gap="8px" mb="8px" flexWrap="wrap">
                  <TextField variant="filled" size="small" label="Date" type="date" value={newHoliday.date} onChange={(e) => setNewHoliday((p) => ({ ...p, date: e.target.value }))} InputLabelProps={{ shrink: true }} />
                  <TextField variant="filled" size="small" label="Name" value={newHoliday.name} onChange={(e) => setNewHoliday((p) => ({ ...p, name: e.target.value }))} inputProps={{ maxLength: 80 }} sx={{ flex: 1, minWidth: 140 }} />
                  <Button size="small" variant="outlined" onClick={addHoliday} sx={{ textTransform: "none" }}>Add</Button>
                </Stack>
                <Box sx={{ maxHeight: 180, overflowY: "auto" }}>
                  {calForm.holidays.length === 0 && <Typography fontSize="12px" color={a11y.muted}>No holidays added yet.</Typography>}
                  {calForm.holidays.map((h) => (
                    <Box key={h.date} display="flex" justifyContent="space-between" alignItems="center" py="3px">
                      <Typography fontSize="12.5px" color={colors.grey[200]}>{h.date} · {h.name}</Typography>
                      <Button size="small" onClick={() => removeHoliday(h.date)} sx={{ textTransform: "none", color: a11y.danger, minWidth: 0 }}>Remove</Button>
                    </Box>
                  ))}
                </Box>
              </Box>
            </Stack>
          )}
          {calError && <Alert severity="error" sx={{ fontSize: "12px", mt: "12px" }}>{calError}</Alert>}
        </DialogContent>
        <DialogActions sx={{ px: "24px", pb: "16px" }}>
          <Button onClick={closeCalendar} disabled={calSaving} size="small" sx={{ color: colors.grey[300], textTransform: "none" }}>Cancel</Button>
          <Button onClick={saveCalendar} disabled={calSaving || calLoading} variant="contained" color="secondary" size="small" sx={{ textTransform: "none", px: "20px" }}
            startIcon={calSaving ? <CircularProgress size={14} color="inherit" /> : null}>
            {calSaving ? "Saving…" : "Save calendar"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* CONFIRM (submit / approve / send back / correction decisions) */}
      <Dialog open={confirmDialog.open} onClose={closeConfirmDialog} maxWidth="xs" fullWidth PaperProps={{ sx: { backgroundColor: colors.primary[400] } }}>
        <DialogTitle sx={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "15px", fontWeight: 700 }}>
          <CheckCircleOutlineIcon sx={{ color: a11y.accent }} />
          {confirmDialog.title}
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ color: colors.grey[300] }}>{confirmDialog.message}</DialogContentText>
          {confirmDialog.noteLabel && (
            <TextField
              variant="filled" label={confirmDialog.noteLabel} value={completionNote}
              onChange={handleNoteChange} multiline rows={3} fullWidth sx={{ mt: "14px" }}
              InputLabelProps={{ sx: { color: colors.grey[300] } }}
              inputProps={{ maxLength: NOTE_MAX }}
              error={!!confirmError}
              helperText={confirmError || `${completionNote.length}/${NOTE_MAX}`}
            />
          )}
        </DialogContent>
        <DialogActions sx={{ px: "24px", pb: "16px", gap: "8px" }}>
          <Button onClick={closeConfirmDialog} size="small" sx={{ color: colors.grey[300], textTransform: "none" }}>Cancel</Button>
          <Button onClick={submitConfirmDialog} variant="contained" color={confirmDialog.color || "success"} size="small" sx={{ textTransform: "none", px: "20px" }}>{confirmDialog.confirmLabel || "Confirm"}</Button>
        </DialogActions>
      </Dialog>

      {/* TASK HISTORY — every transition with who, when and why (FSR-SCH-016) */}
      <Dialog open={historyState.open} onClose={closeHistory} maxWidth="sm" fullWidth PaperProps={{ sx: { backgroundColor: colors.primary[400] } }}>
        <DialogTitle sx={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "15px", fontWeight: 700 }}>
          <HistoryOutlinedIcon sx={{ color: a11y.link }} />
          <Box component="span" sx={{ wordBreak: "break-word" }}>History · {historyState.title}</Box>
        </DialogTitle>
        <DialogContent>
          {historyState.loading && (
            <Box display="flex" justifyContent="center" py="24px"><CircularProgress size={22} color="secondary" /></Box>
          )}
          {historyState.error && <Alert severity="error" sx={{ fontSize: "12px" }}>{historyState.error}</Alert>}

          {!historyState.loading && !historyState.error && (
            <>
              {historyState.deadlineHistory.length > 1 && (
                <Box mb="16px" p="10px 12px" borderRadius="4px" backgroundColor={colors.primary[500]}>
                  <Typography fontSize="12px" fontWeight={700} color={colors.grey[100]} mb="4px">Deadline history</Typography>
                  {historyState.deadlineHistory.map((d, i) => (
                    <Typography key={i} fontSize="12px" color={colors.grey[300]} sx={{ wordBreak: "break-word" }}>
                      {formatDate(d.dueDate)} · {i === 0 ? "original" : "revised"}
                      {i > 0 ? ` ${formatDateTime(d.effectiveFrom)}${d.setBy ? ` by ${fullName(d.setBy)}` : ""}` : ""}
                      {i > 0 && d.reason ? ` · ${d.reason}` : ""}
                    </Typography>
                  ))}
                </Box>
              )}

              {/* FSR-SCH-034: each applied edit / reassignment, with previous and updated values (admins only) */}
              {(historyState.corrections ?? []).length > 0 && (
                <Box mb="16px">
                  <Typography fontSize="12px" fontWeight={700} color={colors.grey[100]} mb="6px">Applied corrections</Typography>
                  <Stack spacing="10px">
                    {historyState.corrections.map((h) => (
                      <Box key={h._id} sx={{ border: `1px solid ${colors.grey[700]}`, borderRadius: "8px", p: "10px 12px" }}>
                        <Typography fontSize="13px" fontWeight={600} color={colors.grey[100]}>
                          {(h.kinds || []).includes("reassign") && (h.kinds || []).includes("edit") ? "Edited and reassigned" : (h.kinds || []).includes("reassign") ? "Reassigned" : "Edited"}
                          {" by "}{h.actedBy?.name || "—"}
                        </Typography>
                        <Typography fontSize="11.5px" color={a11y.muted} mb="6px">
                          {formatDateTime(h.at)} · approved by {h.approvedBy?.name || "—"}
                        </Typography>
                        <Typography fontSize="12.5px" color={colors.grey[300]} mb="6px">Reason: {h.reason}</Typography>
                        {(h.changes || []).map((c) => {
                          const label = { title: "Title", description: "Description", dueDate: "Due date", assignedTo: "Assigned to" }[c.field] || c.field;
                          const from = c.field === "assignedTo" ? c.fromLabel : String(c.from ?? "") || "(empty)";
                          const to = c.field === "assignedTo" ? c.toLabel : String(c.to ?? "") || "(empty)";
                          return (
                            <Typography key={c.field} fontSize="12.5px" color={colors.grey[200]} sx={{ wordBreak: "break-word" }}>
                              <b>{label}:</b> {from} → {to}
                            </Typography>
                          );
                        })}
                      </Box>
                    ))}
                  </Stack>
                </Box>
              )}

              <Stack spacing={0} divider={<Divider sx={{ borderColor: colors.primary[300], my: "10px" }} />}>
                {historyState.events.map((ev, i) => {
                  const d = ev.details ?? {};
                  return (
                    <Box key={i}>
                      <Typography fontSize="13px" fontWeight={700} color={a11y.accent}>{EVENT_TITLES[ev.type] ?? ev.type}</Typography>
                      <Typography fontSize="11px" color={a11y.muted}>
                        {ev.actor ? `${ev.actor.name} · ` : "System · "}{formatDateTime(ev.at)}
                      </Typography>
                      {ev.type === "created" && (
                        <Typography fontSize="12px" color={colors.grey[200]} mt="4px" sx={{ wordBreak: "break-word" }}>
                          Assigned to {d.assignee?.name ?? "—"} · Due {showKey(d.dueDate)}
                          {d.replaces?.title ? ` · Replaces “${d.replaces.title}”` : ""}
                        </Typography>
                      )}
                      {(ev.type === "correction_proposed" || ev.type === "correction_applied" || ev.type === "correction_rejected" || ev.type === "correction_stale") &&
                        (d.changes ?? []).map((c) => (
                          <Typography key={c.field} fontSize="12px" color={colors.grey[200]} mt="2px" sx={{ wordBreak: "break-word" }}>
                            <b>{c.label}:</b> {c.field === "dueDate" ? showKey(c.from) : c.from} → {c.field === "dueDate" ? showKey(c.to) : c.to}
                          </Typography>
                        ))}
                      {ev.type === "correction_applied" && d.proposedBy && (
                        <Typography fontSize="12px" color={a11y.muted} mt="2px">Proposed by {d.proposedBy.name}</Typography>
                      )}
                      {ev.type === "completion_submitted" && (
                        <Typography fontSize="12px" color={colors.grey[200]} mt="4px" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                          {d.note ? `Note: ${d.note}` : "No note"}
                          {d.deadlineAt ? ` · Deadline then: ${formatDate(d.deadlineAt)}` : ""}
                        </Typography>
                      )}
                      {ev.type === "completion_approved" && d.submittedAt && (
                        <Typography fontSize="12px" color={colors.grey[200]} mt="4px">
                          Submitted {formatDateTime(d.submittedAt)} · Approved {formatDateTime(d.approvedAt)} ·{" "}
                          <Box component="span" color={d.onTime ? a11y.accent : a11y.danger}>{timelinessText(d)}</Box>
                        </Typography>
                      )}
                      {ev.type === "cancellation_approved" && d.requestedBy && (
                        <Typography fontSize="12px" color={a11y.muted} mt="2px">Requested by {d.requestedBy.name}</Typography>
                      )}
                      {ev.type === "replacement_created" && (
                        <Typography fontSize="12px" color={colors.grey[200]} mt="4px" sx={{ wordBreak: "break-word" }}>
                          “{d.title}” · assigned to {d.assignee?.name ?? "—"}
                        </Typography>
                      )}
                      {ev.reason && (
                        <Typography fontSize="12px" color={colors.grey[300]} mt="2px" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                          {ev.type === "completion_approved" ? "Note" : "Reason"}: {ev.reason}
                        </Typography>
                      )}
                    </Box>
                  );
                })}
              </Stack>
            </>
          )}
        </DialogContent>
        <DialogActions sx={{ px: "24px", pb: "16px" }}>
          <Button onClick={closeHistory} size="small" sx={{ color: colors.grey[300], textTransform: "none" }}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* ACCESS DENIED / ERROR */}
      <Dialog open={errorDialog.open} onClose={closeErrorDialog} maxWidth="xs" fullWidth PaperProps={{ sx: { backgroundColor: colors.primary[400] } }}>
        <DialogTitle sx={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "15px", fontWeight: 700 }}>
          <ErrorOutlineIcon sx={{ color: colors.redAccent[400] }} />
          {errorDialog.title}
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ color: colors.grey[300] }}>{errorDialog.message}</DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: "24px", pb: "16px", gap: "8px" }}>
          <Button onClick={closeErrorDialog} variant="contained" color="error" size="small" sx={{ textTransform: "none", px: "20px" }}>OK</Button>
        </DialogActions>
      </Dialog>

      {/* TOAST */}
      <Snackbar open={toast.open} autoHideDuration={toast.severity === "error" ? null : 8000} onClose={(e, reason) => { if (reason !== "clickaway") closeToast(e, reason); }} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity={toast.severity} role={toast.severity === "error" ? "alert" : "status"} onClose={closeToast} sx={{ fontSize: "13px" }}
          closeText="Dismiss message">{toast.message}</Alert>
      </Snackbar>
    </Box>
  );
};

export default SchedulePage;