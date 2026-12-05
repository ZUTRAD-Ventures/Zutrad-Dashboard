// ─────────────────────────────────────────────────────────────────────────────
// SchedulePage.jsx: pure UI. All logic and state live in useSchedulePage.
//
// Internal task assignment and accountability page (admins and super admins only).
// Same hooks, handlers, ids, aria attributes and copy as before. This file only
// changes how things look and how they are laid out.
//
// Design notes:
//  - Colours still come from the shared `tokens` palette. Dividers, hover and
//    raised surfaces are derived from grey[100] with alpha, so they stay correct
//    in both light and dark mode without needing new theme tokens.
//  - One button language: primary (filled), positive (green), neutral (outlined),
//    ghost (link colour). Destructive actions sit apart from the rest.
//  - Motion is limited to short hover/press feedback and is switched off when the
//    user prefers reduced motion.
//
// BACKEND: this page needs a /schedules API. The full contract (collection fields,
// endpoints, role guard, completion stamping, 21 day archive job) is documented at
// the top of schedule.logic.jsx.
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect, useRef } from "react";
import {
  Box, Typography, useTheme, Button, TextField, MenuItem, Collapse,
  IconButton, Chip, Snackbar, Alert, Stack, Divider, CircularProgress,
  Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions,
  Table, TableHead, TableBody, TableRow, TableCell, TableContainer,
  LinearProgress, TablePagination, Skeleton,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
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

const NUMERIC = { fontVariantNumeric: "tabular-nums" };

/* ── Shared look: hairlines and washes that work in light and dark mode ───── */
const makeUi = (colors) => ({
  line: alpha(colors.grey[100], 0.12),
  lineStrong: alpha(colors.grey[100], 0.26),
  lineHover: alpha(colors.grey[100], 0.45),
  wash: alpha(colors.grey[100], 0.04),
  hover: alpha(colors.grey[100], 0.08),
});

// Short press and hover feedback. Switched off for people who ask for less motion.
const calm = {
  "@media (prefers-reduced-motion: reduce)": {
    transition: "none",
    "&:active:not(:disabled)": { transform: "none" },
  },
};

/* ── Button language ───────────────────────────────────────────────────────── */
const btnBase = {
  textTransform: "none", fontSize: "13px", fontWeight: 600, borderRadius: "6px", px: "14px",
  minHeight: { xs: 40, sm: 34 }, whiteSpace: "nowrap",
  transition: "background-color .15s ease, border-color .15s ease, color .15s ease, transform .1s ease",
  "&:active:not(:disabled)": { transform: "scale(0.98)" },
  ...calm,
};
const btnNeutral = (colors, ui) => ({
  ...btnBase, borderColor: ui.lineStrong, color: colors.grey[200],
  "&:hover": { borderColor: ui.lineHover, backgroundColor: ui.hover },
});
const btnGhost = (a11y, ui) => ({
  ...btnBase, color: a11y.link,
  "&:hover": { backgroundColor: ui.hover },
});
const btnPositive = (colors) => ({
  ...btnBase, backgroundColor: colors.greenAccent[700], color: colors.greenAccent[100],
  "&:hover": { backgroundColor: colors.greenAccent[600] },
});

/* ── StatCard (same shape as Reports/Supply) ─────────────────────────────── */
const StatCard = ({ icon, label, value, accent, colors }) => {
  const a11y = readableColors(colors);
  const ui = makeUi(colors);
  return (
  <Box
    display="flex" alignItems="center" gap="14px" px="16px" py="12px"
    backgroundColor={colors.primary[400]}
    sx={{ borderRadius: "8px", border: `1px solid ${ui.line}`, borderLeft: `3px solid ${accent}`, minWidth: 0 }}
  >
    <Box color={accent} display="flex" aria-hidden="true">{icon}</Box>
    <Box minWidth={0}>
      <Typography fontSize="22px" fontWeight="700" color={colors.grey[100]} lineHeight={1.1} sx={NUMERIC}>{value}</Typography>
      <Typography fontSize="12px" color={a11y.muted} mt="2px">{label}</Typography>
    </Box>
  </Box>
  );
};

/* ── Small labelled value used in each card's detail list ────────────────── */
const Meta = ({ label, children, colors, wide }) => {
  const a11y = readableColors(colors);
  return (
  <Box minWidth={0} sx={wide ? { gridColumn: "1 / -1" } : undefined}>
    <Typography component="dt" fontSize="12px" fontWeight={500} color={a11y.muted} sx={{ m: 0 }}>
      {label}
    </Typography>
    <Typography component="dd" fontSize="13px" color={colors.grey[100]} fontWeight={500} sx={{ m: 0, mt: "2px", wordBreak: "break-word", ...NUMERIC }}>
      {children}
    </Typography>
  </Box>
  );
};

/* ── Small status tag (rectangular, not a pill, so it reads as a label) ──── */
const Tag = ({ icon, label, bg, color, border }) => (
  <Box
    component="span"
    sx={{
      display: "inline-flex", alignItems: "center", gap: "4px", height: 24, px: "8px",
      borderRadius: "4px", fontSize: "12px", fontWeight: 600, lineHeight: 1, whiteSpace: "nowrap",
      backgroundColor: bg ?? "transparent", color,
      border: `1px solid ${border ?? "transparent"}`,
    }}
  >
    {icon}{label}
  </Box>
);

/* ── Panel for items that wait for someone's decision ────────────────────── */
const Panel = ({ accent, title, colors, ui, children }) => (
  <Box
    mb="16px" backgroundColor={colors.primary[400]}
    sx={{ borderRadius: "8px", border: `1px solid ${ui.line}`, borderLeft: `4px solid ${accent}`, p: "16px 20px" }}
  >
    <Typography component="h2" color={colors.grey[100]} fontWeight="700" fontSize="14px" mb="12px">
      {title}
    </Typography>
    {children}
  </Box>
);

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
  const ui = makeUi(colors);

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
  const showKey = (key) => (key ? formatDate(`${String(key).slice(0, 10)}T12:00:00.000Z`) : "—"); // "YYYY-MM-DD" to the user's date format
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
  // Overdue is NOT a state: it is a Pending task past its deadline, shown as an extra tag.
  const stateLabel = { completed: "Completed", overdue: "Pending", pending: "Pending", cancelled: "Cancelled" };

  const subtitle = canManage ? "Task Assignments & Accountability" : "Your assigned tasks";

  // Shared dialog styling
  const titleSx = { display: "flex", alignItems: "center", gap: "10px", fontSize: "16px", fontWeight: 700, px: "24px", py: "16px", borderBottom: `1px solid ${ui.line}` };
  const contentSx = { pt: "20px !important" };
  const actionsSx = { px: "24px", py: "14px", gap: "8px", borderTop: `1px solid ${ui.line}` };
  const filterField = { backgroundColor: colors.primary[400], fontSize: "13px" };

  // Form fields: soft rounded boxes, no heavy underline, one clear focus ring.
  // Applied by selector so it also reaches dialogs, which render outside this section.
  const fieldStyles = {
    "& .MuiFilledInput-root": {
      borderRadius: "8px", backgroundColor: ui.wash, border: `1px solid ${ui.lineStrong}`, overflow: "hidden",
      transition: "background-color .15s ease, border-color .15s ease, box-shadow .15s ease",
      "&:before, &:after": { display: "none" },
      "&:hover": { backgroundColor: ui.hover, borderColor: ui.lineHover },
      "&.Mui-focused": { backgroundColor: ui.wash, borderColor: a11y.link, boxShadow: `0 0 0 3px ${alpha(a11y.link, 0.28)}` },
      "&.Mui-error": { borderColor: colors.redAccent[400] },
      "&.Mui-disabled": { opacity: 0.6 },
      ...calm,
    },
    "& .MuiFilledInput-input": { fontSize: "14px" },
    // the field box already shows focus (border plus glow), so skip the extra outline on the inner input
    "& .MuiFilledInput-input:focus-visible, & .MuiSelect-select:focus-visible": { outline: "none" },
    "& .MuiFormLabel-root": { color: a11y.muted, fontSize: "14px" },
    "& .MuiFormLabel-root.Mui-focused": { color: a11y.link },
    "& .MuiFormLabel-root.Mui-error": { color: a11y.danger },
    "& .MuiFormHelperText-root": { mx: "2px", fontSize: "12px" },
  };

  // Dropdown menus: same surface as the cards, soft selection, roomy rows.
  const menuProps = {
    PaperProps: {
      sx: {
        mt: "6px", backgroundColor: colors.primary[400], backgroundImage: "none", borderRadius: "10px",
        border: `1px solid ${ui.lineStrong}`, boxShadow: `0 12px 32px ${alpha("#000", 0.35)}`, maxHeight: 320,
        "& .MuiList-root": { p: "6px" },
        "& .MuiMenuItem-root": {
          borderRadius: "6px", minHeight: 40, px: "12px", fontSize: "14px", color: colors.grey[100],
          transition: "background-color .12s ease", ...calm,
          "&:hover, &.Mui-focusVisible": { backgroundColor: ui.hover },
          "&.Mui-selected": { backgroundColor: alpha(colors.blueAccent[500], 0.22), fontWeight: 600 },
          "&.Mui-selected:hover": { backgroundColor: alpha(colors.blueAccent[500], 0.32) },
        },
      },
    },
  };
  const selectProps = { MenuProps: menuProps };
  const paperSx = { backgroundColor: colors.primary[400], backgroundImage: "none", borderRadius: "10px", border: `1px solid ${ui.line}`, m: { xs: "12px", sm: "32px" }, ...fieldStyles };

  // Replacement flow: open the form, bring it into view and put the cursor in the title.
  const goToReplacement = (s) => {
    openReplacement(s);
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    setTimeout(() => document.getElementById("schedule-create-panel")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }), 60);
    setTimeout(() => document.getElementById("schedule-title")?.focus({ preventScroll: true }), 380);
  };

  return (
    <Box
      m="20px" component="section" aria-label="Schedule"
      sx={{
        // WCAG 2.4.7 / 2.4.11: a clearly visible focus ring that is not hidden by the sticky top bar
        "& :focus-visible": { outline: `3px solid ${a11y.link}`, outlineOffset: "2px" },
        "& [id^='task-']": { scrollMarginTop: "90px" },
        "& #schedule-create-panel": { scrollMarginTop: "90px" },
        ...fieldStyles,
      }}
    >
      <Header title="SCHEDULE" subtitle={subtitle} />
      {/* WCAG 4.1.3: save results, loading and result counts are announced without moving focus */}
      <Box role="status" aria-live="polite" aria-atomic="true" sx={visuallyHidden}>{announcement}</Box>

      {/* STATS */}
      <Box
        mt="24px" display="grid" gap="10px"
        gridTemplateColumns={{ xs: "repeat(2, minmax(0, 1fr))", sm: "repeat(3, minmax(0, 1fr))", lg: "repeat(5, minmax(0, 1fr))" }}
      >
        <StatCard icon={<EventNoteOutlinedIcon />} label="Total Tasks" value={counts.all} accent={a11y.muted} colors={colors} />
        <StatCard icon={<PendingOutlinedIcon />} label="Pending" value={counts.pending} accent={colors.blueAccent[400]} colors={colors} />
        <StatCard icon={<WarningAmberOutlinedIcon />} label="Overdue" value={counts.overdue} accent={counts.overdue > 0 ? colors.redAccent[400] : a11y.muted} colors={colors} />
        <StatCard icon={<TaskAltOutlinedIcon />} label="Completed" value={counts.completed} accent={a11y.accent} colors={colors} />
        <StatCard icon={<BlockOutlinedIcon />} label="Cancelled" value={counts.cancelled} accent={a11y.muted} colors={colors} />
      </Box>

      {/* VIEW SWITCH: active tasks / read-only archive */}
      <Box
        role="group" aria-label="Task view"
        sx={{ display: "inline-flex", mt: "20px", p: "3px", gap: "2px", borderRadius: "8px", backgroundColor: ui.wash, border: `1px solid ${ui.line}` }}
      >
        {[["active", "Active tasks"], ["archive", "Archive"]].map(([key, label]) => (
          <Button
            key={key} size="small" aria-pressed={view === key} onClick={() => setView(key)}
            sx={{
              ...btnBase, px: "16px", borderRadius: "6px",
              ...(view === key
                ? { backgroundColor: colors.blueAccent[700], color: colors.grey[100], "&:hover": { backgroundColor: colors.blueAccent[600] } }
                : { color: colors.grey[200], "&:hover": { backgroundColor: ui.hover } }),
            }}
          >
            {label}
          </Button>
        ))}
      </Box>

      {view === "archive" && (
        <ScheduleArchive canManage={canManage} canConfigure={canConfigure} archiveDays={archiveDays} onArchiveDaysChange={changeArchiveDays} />
      )}

      {view === "active" && (<>
      {/* CREATE FORM (collapsible), admins and super admins only */}
      {canManage && (
        <>
        <Box id="schedule-create-panel" mt="20px" mb="16px" backgroundColor={colors.primary[400]} overflow="hidden" sx={{ borderRadius: "8px", border: `1px solid ${ui.line}` }}>
          <Box
            component="button" type="button" aria-expanded={formOpen} aria-controls="schedule-create-form"
            display="flex" justifyContent="space-between" alignItems="center" width="100%"
            sx={{
              cursor: "pointer", background: "none", border: 0, textAlign: "left", font: "inherit", color: "inherit",
              px: "16px", minHeight: 52, transition: "background-color .15s ease",
              "&:hover": { backgroundColor: ui.hover }, ...calm,
            }}
            onClick={() => (formOpen ? handleCancelForm() : setFormOpen(true))}
          >
            <Box display="flex" alignItems="center" gap="10px">
              <AddOutlinedIcon sx={{ color: a11y.accent, fontSize: "20px" }} />
              <Typography color={colors.grey[100]} fontWeight="700" fontSize="14px">{replaceInfo ? "Create Replacement Task" : "Assign New Task"}</Typography>
            </Box>
            <Box component="span" aria-hidden="true" sx={{ color: a11y.accent, display: "flex" }}>
              {formOpen ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
            </Box>
          </Box>

          <Collapse in={formOpen} id="schedule-create-form">
            <Box
              p="20px" display="grid" gap="16px"
              gridTemplateColumns={{ xs: "1fr", sm: "repeat(2, 1fr)" }}
              borderTop={`1px solid ${ui.line}`}
            >
              {replaceInfo && (
                <Box sx={{ gridColumn: { sm: "span 2" } }}>
                  <Alert severity="info" onClose={clearReplacement} sx={{ fontSize: "13px", py: "2px" }}>
                    This is a replacement for “{replaceInfo.title}”. The original task and its history stay exactly as they are.
                  </Alert>
                </Box>
              )}
              <TextField
                variant="filled" label="Task Title" name="title" id="schedule-title" value={form.title} onChange={handleChange}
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
                select variant="filled" label="Assigned To" name="assignedTo" SelectProps={selectProps}
                value={form.assignedTo} onChange={handleChange} fullWidth
                error={!!formError && !form.assignedTo} disabled={submitting}
                helperText={assignees.length === 0 ? "No users could be loaded." : ""}
              >
                {assignees.map((u) => (
                  <MenuItem key={u.id} value={u.id}>
                    {fullName(u)}{u.role ? <Box component="span" sx={{ color: a11y.muted, fontWeight: 400, whiteSpace: "pre" }}>{` · ${u.role}`}</Box> : ""}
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
                  <Alert severity="error" sx={{ fontSize: "13px", py: "2px" }}>{formError}</Alert>
                </Box>
              )}
              <Box sx={{ gridColumn: { sm: "span 2" } }} display="flex" justifyContent="flex-end" gap="10px" flexWrap="wrap">
                <Button
                  size="small" variant="outlined" onClick={handleCancelForm} disabled={submitting}
                  sx={btnNeutral(colors, ui)}
                >
                  Cancel
                </Button>
                <Button
                  variant="contained" color="secondary" onClick={handleSubmit} disabled={submitting}
                  startIcon={submitting ? <CircularProgress size={14} color="inherit" /> : null}
                  sx={{ ...btnBase, px: "28px" }}
                >
                  {submitting ? "Saving…" : "Assign Task"}
                </Button>
              </Box>
            </Box>
          </Collapse>
        </Box>

        </>
      )}

      {/* CORRECTIONS WAITING FOR APPROVAL: admins see them; Super Admins (other than the proposer) decide */}
      {canManage && corrections.length > 0 && (
        <Panel accent={colors.blueAccent[400]} title={`Corrections awaiting approval (${corrections.length})`} colors={colors} ui={ui}>
          <Stack spacing={2} divider={<Divider sx={{ borderColor: ui.line }} />}>
            {corrections.map((c) => {
              const names = { title: "Title", description: "Description", dueDate: "Due date", assignedTo: "Assignee" };
              const show = (k, v) => (k === "assignedTo" ? (assigneeName(v) || "—") : (v === "" ? "(blank)" : String(v)));
              return (
                <Box key={c._id}>
                  <Typography color={a11y.accent} fontWeight="700" fontSize="13.5px">
                    {c.schedule?.title ?? "Task"} · {c.kinds?.join(" + ")}
                  </Typography>
                  <Typography color={a11y.muted} fontSize="12.5px" mt="2px">
                    Proposed by {fullName(c.proposedBy)} · Reason: {c.reason}
                  </Typography>
                  <Box mt="8px" sx={{ borderLeft: `2px solid ${ui.lineStrong}`, pl: "12px" }}>
                    {Object.keys(c.after || {}).map((k) => (
                      <Typography key={k} fontSize="12.5px" color={colors.grey[200]} sx={{ wordBreak: "break-word", lineHeight: 1.6 }}>
                        <b>{names[k] ?? k}:</b> {show(k, c.before?.[k])} → {show(k, c.after[k])}
                      </Typography>
                    ))}
                  </Box>
                  {canDecideCorrection(c) ? (
                    <Box display="flex" gap="8px" mt="12px" flexWrap="wrap">
                      <Button size="small" variant="contained" onClick={() => handleApproveCorrection(c)} sx={btnPositive(colors)}>
                        Approve
                      </Button>
                      <Button size="small" variant="outlined" color="error" onClick={() => handleRejectCorrection(c)} sx={btnBase}>
                        Reject
                      </Button>
                    </Box>
                  ) : (
                    <Typography color={a11y.muted} fontSize="12px" mt="8px">
                      {String(c.proposedBy?._id ?? c.proposedBy) === myId
                        ? "You proposed this. A different Super Admin must approve it."
                        : "Waiting for a Super Admin to approve."}
                    </Typography>
                  )}
                </Box>
              );
            })}
          </Stack>
        </Panel>
      )}

      {/* CANCELLATION REQUESTS WAITING FOR APPROVAL: a second Super Admin decides (FSR-SCH-014) */}
      {canManage && cancellations.length > 0 && (
        <Panel accent={colors.redAccent[400]} title={`Cancellation requests awaiting approval (${cancellations.length})`} colors={colors} ui={ui}>
          <Stack spacing={2} divider={<Divider sx={{ borderColor: ui.line }} />}>
            {cancellations.map((c) => (
              <Box key={c._id}>
                <Typography color={a11y.accent} fontWeight="700" fontSize="13.5px">
                  {c.schedule?.title ?? "Task"}
                </Typography>
                <Typography color={a11y.muted} fontSize="12.5px" mt="2px" sx={{ wordBreak: "break-word" }}>
                  Requested by {fullName(c.requestedBy)} · Reason: {c.reason}
                </Typography>
                {canDecideCancellation(c) ? (
                  <Box display="flex" gap="8px" mt="12px" flexWrap="wrap">
                    <Button size="small" variant="contained" color="error" onClick={() => handleApproveCancellation(c)} sx={btnBase}>
                      Approve cancellation
                    </Button>
                    <Button size="small" variant="outlined" onClick={() => handleRejectCancellation(c)} sx={btnNeutral(colors, ui)}>
                      Reject
                    </Button>
                  </Box>
                ) : (
                  <Typography color={a11y.muted} fontSize="12px" mt="8px">
                    {String(c.requestedBy?._id ?? c.requestedBy) === myId
                      ? "You requested this. A different Super Admin must approve it."
                      : "Waiting for a Super Admin to approve."}
                  </Typography>
                )}
              </Box>
            ))}
          </Stack>
        </Panel>
      )}

      {/* TABS (status) with the page level actions on the right */}
      <Box
        display="flex" alignItems="flex-end" justifyContent="space-between" flexWrap="wrap" gap="8px 16px" mt="24px" mb="16px"
        sx={{ borderBottom: `1px solid ${ui.line}` }}
      >
        <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap role="group" aria-label="Filter tasks by status">
          {STATUS_TABS.map((tab) => {
            const active = activeTab === tab;
            return (
              <Button
                key={tab} size="small" onClick={() => setActiveTab(tab)} aria-pressed={active}
                sx={{
                  ...btnBase, textTransform: "capitalize", px: "14px", borderRadius: "6px 6px 0 0", mb: "-1px",
                  minHeight: { xs: 44, sm: 40 }, ...NUMERIC,
                  // the active tab is shown by weight and a thick underline as well as colour (WCAG 1.4.1)
                  fontWeight: active ? 700 : 500,
                  backgroundColor: "transparent",
                  color: active ? colors.grey[100] : a11y.muted,
                  borderBottom: active ? `3px solid ${getTabColor(tab, colors)}` : "3px solid transparent",
                  "&:hover": { backgroundColor: ui.hover, color: colors.grey[100] },
                }}
              >
                {tab} ({tabCounts[tab]})
              </Button>
            );
          })}
        </Stack>

        <Stack direction="row" gap="8px" flexWrap="wrap" pb="6px">
          {canImport && (
          <Button
            size="small" variant="outlined" startIcon={<UploadFileOutlinedIcon />}
            onClick={openImport}
            sx={{
              ...btnBase, borderColor: colors.greenAccent[600], color: a11y.accent,
              "&:hover": { borderColor: a11y.accent, backgroundColor: colors.greenAccent[900] },
            }}
          >
            Import file
          </Button>
          )}
          {canExport && (
          <Button
            size="small" variant="outlined" startIcon={<FileDownloadOutlinedIcon />} onClick={openExport}
            sx={btnNeutral(colors, ui)}
          >
            Export CSV
          </Button>
          )}
          {isSuper && (
          <Button
            size="small" variant="outlined" startIcon={<EventAvailableOutlinedIcon />} onClick={openCalendar}
            sx={btnNeutral(colors, ui)}
          >
            Business calendar
          </Button>
          )}
        </Stack>
      </Box>

      {/* FILTERS: search, assignee and due-date range (FSR-SCH-020) */}
      <Box display="flex" alignItems="flex-start" flexWrap="wrap" gap="12px" mb="16px">
        <TextField
          variant="outlined" size="small" placeholder="Search title, description, person…"
          value={search} onChange={(e) => setSearch(e.target.value)}
          inputProps={{ "aria-label": "Search tasks by title, description or person" }}
          InputProps={{ startAdornment: <SearchOutlinedIcon aria-hidden="true" sx={{ color: a11y.muted, mr: "6px", fontSize: "18px" }} /> }}
          sx={{
            width: { xs: "100%", sm: 280 },
            "& .MuiOutlinedInput-root": filterField,
          }}
        />
        {canManage && (
          <TextField
            select size="small" label="Assignee" value={assigneeFilter} SelectProps={{ ...selectProps, displayEmpty: true }} InputLabelProps={{ shrink: true }}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            sx={{ minWidth: { xs: "100%", sm: 180 }, "& .MuiOutlinedInput-root": filterField }}
          >
            <MenuItem value="">Everyone</MenuItem>
            {assigneeOptions.map((o) => <MenuItem key={o.id} value={o.id}>{o.name}</MenuItem>)}
          </TextField>
        )}
        <TextField
          size="small" type="date" label="Due from" value={dueFrom}
          onChange={(e) => setDueFrom(e.target.value)} InputLabelProps={{ shrink: true }}
          error={dueRangeInvalid}
          sx={{ width: { xs: "calc(50% - 6px)", sm: 160 }, "& .MuiOutlinedInput-root": filterField }}
        />
        <TextField
          size="small" type="date" label="Due to" value={dueTo}
          onChange={(e) => setDueTo(e.target.value)} InputLabelProps={{ shrink: true }}
          error={dueRangeInvalid} helperText={dueRangeInvalid ? "Must not be before 'Due from'" : ""}
          sx={{ width: { xs: "calc(50% - 6px)", sm: 160 }, "& .MuiOutlinedInput-root": filterField }}
        />
        <Box display="flex" alignItems="center" gap="12px" sx={{ minHeight: 40, ml: { sm: "auto" } }}>
          {hasFilters && (
            <Button size="small" onClick={clearFilters} sx={btnGhost(a11y, ui)}>
              Clear filters
            </Button>
          )}
          <Typography color={a11y.muted} fontSize="12.5px" sx={{ whiteSpace: "nowrap", ...NUMERIC }} aria-hidden="true">
            {filtered.length} {filtered.length === 1 ? "result" : "results"}
          </Typography>
        </Box>
      </Box>

      {/* LIST: loading / error / empty / cards */}
      <Box display="flex" flexDirection="column" gap="12px">
        {loading ? (
          <Box role="status" display="flex" flexDirection="column" gap="12px">
            <Box display="flex" alignItems="center" gap="10px" py="4px">
              <CircularProgress size={18} color="secondary" aria-hidden="true" />
              <Typography color={a11y.muted} fontSize="13px">Loading schedules…</Typography>
            </Box>
            {[0, 1, 2].map((i) => (
              <Box key={i} aria-hidden="true" backgroundColor={colors.primary[400]} sx={{ borderRadius: "8px", border: `1px solid ${ui.line}`, borderLeft: `4px solid ${ui.lineStrong}`, p: "18px 20px" }}>
                <Skeleton variant="text" width="45%" height={24} />
                <Skeleton variant="text" width="25%" height={18} />
                <Skeleton variant="rounded" height={44} sx={{ mt: "14px" }} />
              </Box>
            ))}
          </Box>
        ) : loadError ? (
          <Box py="50px" px="20px" display="flex" flexDirection="column" alignItems="center" textAlign="center" backgroundColor={colors.primary[400]} role="alert" sx={{ borderRadius: "8px", border: `1px solid ${ui.line}` }}>
            <ErrorOutlineIcon sx={{ fontSize: 40, color: colors.redAccent[400] }} />
            <Typography color={colors.grey[100]} fontSize="15px" fontWeight={600} mt="10px">Couldn't load schedules</Typography>
            <Typography color={a11y.muted} fontSize="13px" mt="4px" sx={{ maxWidth: 420 }}>{loadError}</Typography>
            <Button size="small" variant="outlined" onClick={fetchSchedules} sx={{ ...btnNeutral(colors, ui), mt: "14px" }}>
              Try again
            </Button>
          </Box>
        ) : filtered.length === 0 ? (
          <Box py="60px" px="20px" display="flex" flexDirection="column" alignItems="center" textAlign="center" backgroundColor={colors.primary[400]} sx={{ borderRadius: "8px", border: `1px solid ${ui.line}` }}>
            <EventNoteOutlinedIcon sx={{ fontSize: 40, color: colors.grey[500] }} />
            <Typography color={colors.grey[200]} fontSize="15px" fontWeight={600} mt="10px">
              {visible.length === 0 ? (canManage ? "No tasks have been assigned yet" : "No tasks are assigned to you") : "No tasks match your filters"}
            </Typography>
            {visible.length === 0 ? (canManage ? (
              <Button size="small" variant="outlined" onClick={() => setFormOpen(true)} sx={{ ...btnNeutral(colors, ui), mt: "14px" }}>
                Assign the first task
              </Button>
            ) : null) : (
              <Button size="small" variant="outlined" onClick={clearFilters} sx={{ ...btnNeutral(colors, ui), mt: "14px" }}>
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
            const stateStyle = statusStyles(state === "overdue" ? "pending" : state, colors);
            return (
              <Box
                key={s.id} id={`task-${s.id}`} component="article" aria-label={`Task: ${s.title}`} backgroundColor={colors.primary[400]}
                overflow="hidden"
                sx={{
                  borderRadius: "8px", border: `1px solid ${ui.line}`, borderLeft: `4px solid ${ss.border}`,
                  transition: "border-color .15s ease, background-color .15s ease",
                  outline: focusId === s.id ? `2px solid ${colors.blueAccent[400]}` : "none",
                  "&:hover": { borderColor: ui.lineStrong, borderLeftColor: ss.border },
                  ...calm,
                }}
              >
                <Box sx={{ p: { xs: "16px", sm: "18px 22px" } }}>
                  {/* header: title and who, with the status tags */}
                  <Box display="flex" justifyContent="space-between" alignItems="flex-start" gap="10px 16px" flexWrap="wrap">
                    <Box minWidth={0} flex="1 1 260px">
                      <Typography
                        component="h3" color={done ? a11y.muted : a11y.accent} fontWeight="700" fontSize="16px" lineHeight={1.35}
                        sx={{ textDecoration: done ? "line-through" : "none", wordBreak: "break-word" }}
                      >
                        {s.title}
                      </Typography>
                      <Typography color={a11y.muted} fontSize="12.5px" mt="4px" display="flex" alignItems="center" gap="4px">
                        <PersonOutlineOutlinedIcon aria-hidden="true" sx={{ fontSize: 15 }} />
                        Assigned to {fullName(s.assignedTo)}
                      </Typography>
                      {s.replacesSchedule?.title && (
                        <Typography color={a11y.muted} fontSize="12px" mt="2px">
                          Replaces: {s.replacesSchedule.title} ({s.replacesSchedule.status})
                        </Typography>
                      )}
                    </Box>
                    <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap justifyContent={{ sm: "flex-end" }}>
                      <Tag
                        icon={stateIcon[state === "overdue" ? "pending" : state]} label={stateLabel[state]}
                        bg={stateStyle.bg} color={stateStyle.text}
                      />
                      {state === "overdue" && (
                        <Tag icon={stateIcon.overdue} label="Overdue" bg={colors.redAccent[700]} color={a11y.danger} />
                      )}
                      {s.status === "pending" && isDueToday(s, now) && (
                        <Tag label="Due today" bg={colors.blueAccent[700]} color={colors.blueAccent[200]} />
                      )}
                      {s.assigneeInactive && (
                        <Tag label="Assignee deactivated" bg={colors.redAccent[800] ?? colors.redAccent[700]} color={colors.redAccent[200]} />
                      )}
                      {awaiting && (
                        <Tag label="Awaiting approval" bg={colors.blueAccent[800] ?? colors.blueAccent[700]} color={colors.blueAccent[100]} />
                      )}
                      {cancelRequest && (
                        <Tag label="Cancellation pending" color={a11y.danger} border={colors.redAccent[500]} />
                      )}
                      {proposal && (
                        <Tag label="Correction pending" color={colors.grey[200]} border={ui.lineStrong} />
                      )}
                    </Stack>
                  </Box>

                  {s.description && (
                    <Typography color={colors.grey[200]} fontSize="13.5px" lineHeight={1.65} mt="12px" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word", maxWidth: "78ch" }}>
                      {s.description}
                    </Typography>
                  )}

                  {/* details */}
                  <Box
                    component="dl" display="grid" gap="14px 20px" m={0} mt="16px"
                    gridTemplateColumns="repeat(auto-fit, minmax(150px, 1fr))"
                  >
                    <Meta label="Due" colors={colors}>
                      <Box component="span" color={isOverdue(s, now) ? a11y.danger : "inherit"}>
                        {formatDate(s.dueDate)}
                        {state === "overdue" && " · overdue"}
                      </Box>
                    </Meta>
                    <Meta label="Created by" colors={colors}>
                      {fullName(s.createdBy)}
                      <Typography component="span" display="block" fontSize="12px" color={a11y.muted}>
                        {formatDate(s.createdAt)}
                      </Typography>
                    </Meta>
                    {s.deadlineRevised && (
                      <Meta label="Original deadline" colors={colors}>
                        {formatDate(s.originalDueDate)}
                        <Typography component="span" display="block" fontSize="12px" color={a11y.muted}>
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
                            <Typography component="span" display="block" fontSize="12px" color={a11y.muted}>by {fullName(s.submission.by)}</Typography>
                          )}
                        </Meta>
                        <Meta label="Approved" colors={colors}>
                          {tl.approvedAt ? formatDateTime(tl.approvedAt) : "Not approved"}
                          {s.status === "completed" && (
                            <Typography component="span" display="block" fontSize="12px" color={a11y.muted}>by {fullName(s.completedBy)}</Typography>
                          )}
                        </Meta>
                        <Meta label="Timeliness" colors={colors}>
                          <Box component="span" color={tl.onTime ? a11y.accent : a11y.danger}>{timelinessText(tl)}</Box>
                          <Typography component="span" display="block" fontSize="12px" color={a11y.muted}>
                            Deadline then: {showKey(tl.dueDate)}
                          </Typography>
                        </Meta>
                      </>
                    )}
                    {s.status === "cancelled" && (
                      <>
                        <Meta label="Cancelled" colors={colors}>
                          {formatDateTime(s.cancelledAt)}
                          <Typography component="span" display="block" fontSize="12px" color={a11y.muted}>approved by {fullName(s.cancelledBy)}</Typography>
                        </Meta>
                        <Meta label="Requested by" colors={colors}>{fullName(s.cancellationRequestedBy)}</Meta>
                        {s.cancellationReason && (
                          <Meta label="Cancellation reason" colors={colors} wide>
                            <Box component="span" sx={{ whiteSpace: "pre-wrap" }}>{s.cancellationReason}</Box>
                          </Meta>
                        )}
                      </>
                    )}
                    {s.status === "completed" && (
                      <>
                        {s.completionNote && (
                          <Meta label="Completion note" colors={colors} wide>
                            <Box component="span" sx={{ whiteSpace: "pre-wrap" }}>{s.completionNote}</Box>
                          </Meta>
                        )}
                      </>
                    )}
                  </Box>

                  {done && (
                    <Typography color={a11y.muted} fontSize="12px" mt="14px">
                      Leaves this page on {formatDate(removalDate(s))} ({left === 0 ? "today" : `in ${left} day${left === 1 ? "" : "s"}`}) · kept {archiveDays} days after completion
                    </Typography>
                  )}

                  {/* actions: workflow steps first, destructive and history to the side */}
                  <Stack
                    direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center"
                    sx={{ mt: "16px", pt: "14px", borderTop: `1px solid ${ui.line}` }}
                  >
                      {/* the assignee submits; it is not Completed until a reviewer approves */}
                      {s.status === "pending" && isMine && !awaiting && (
                        <Button
                          size="small" variant="contained" disabled={busy}
                          startIcon={busy ? <CircularProgress size={14} color="inherit" /> : <CheckCircleOutlineIcon />}
                          onClick={() => handleSubmitCompletion(s.id)}
                          sx={btnPositive(colors)}
                        >
                          Submit as completed
                        </Button>
                      )}
                      {s.status === "pending" && awaiting && (
                        <Typography color={a11y.muted} fontSize="12.5px" sx={{ wordBreak: "break-word", ...NUMERIC }}>
                          Submitted by {fullName(s.submission?.by)} {formatDateTime(s.submission?.at)}
                          {s.submission?.note ? ` · "${s.submission.note}"` : ""}
                        </Typography>
                      )}
                      {/* FSR-SCH-011: Super Admins only, never the assignee or the submitter */}
                      {awaiting && canReview && !isSubmitter && !isMine && (
                        <>
                          <Button size="small" variant="contained" disabled={busy} onClick={() => handleApproveCompletion(s.id)} aria-label={`Approve completion of: ${s.title}`}
                            sx={btnPositive(colors)}>
                            Approve completion
                          </Button>
                          <Button size="small" variant="outlined" color="warning" disabled={busy} onClick={() => handleSendBack(s.id)} aria-label={`Return for correction: ${s.title}`} sx={btnBase}>
                            Return for correction
                          </Button>
                        </>
                      )}
                      {s.status === "pending" && canManage && !proposal && (
                        <Button size="small" variant="outlined" onClick={() => openCorrection(s)} aria-label={`Edit or reassign task: ${s.title}`}
                          sx={btnNeutral(colors, ui)}>
                          Edit / Reassign
                        </Button>
                      )}
                      {/* FSR-SCH-015: Completed/Cancelled are final; a replacement is a new, linked task */}
                      {done && canManage && (
                        <Button size="small" variant="outlined" startIcon={<AutorenewOutlinedIcon />} onClick={() => goToReplacement(s)}
                          sx={btnNeutral(colors, ui)}>
                          Create replacement task
                        </Button>
                      )}
                      {/* FSR-SCH-016 */}
                      <Button size="small" startIcon={<HistoryOutlinedIcon />} onClick={() => openHistory(s)} aria-label={`History of task: ${s.title}`}
                        sx={btnGhost(a11y, ui)}>
                        History
                      </Button>
                      {/* FSR-SCH-014: a Super Admin asks; a different Super Admin approves. Kept apart from the everyday actions. */}
                      {s.status === "pending" && isSuper && !cancelRequest && (
                        <Button size="small" variant="outlined" color="error" startIcon={<CancelOutlinedIcon />} onClick={() => handleRequestCancellation(s.id)} aria-label={`Request cancellation of: ${s.title}`}
                          sx={{ ...btnBase, ml: { sm: "auto !important" } }}>
                          Request cancellation
                        </Button>
                      )}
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
            mt: "12px", color: colors.grey[200], backgroundColor: colors.primary[400], borderRadius: "8px", border: `1px solid ${ui.line}`,
            ...NUMERIC,
            "& .MuiTablePagination-selectLabel, & .MuiTablePagination-displayedRows": { fontSize: "12.5px", m: 0 },
            "& .MuiSelect-select, & .MuiSvgIcon-root": { color: colors.grey[200], fontSize: "13px" },
            "& .MuiTablePagination-actions": { ml: { xs: 0, sm: "20px" } },
            "& .MuiToolbar-root": { flexWrap: "wrap", justifyContent: { xs: "center", sm: "flex-end" }, rowGap: "4px" },
          }}
        />
      )}

      </>)}

      {/* EXCEL IMPORT: bulk upload of tasks (POST /schedules/bulk) */}
      <Dialog
        open={importState.open} onClose={closeImport} maxWidth="md" fullWidth
        PaperProps={{ sx: paperSx }}
      >
        <DialogTitle sx={titleSx}>
          <UploadFileOutlinedIcon sx={{ color: a11y.accent }} />
          Import Tasks from Excel
        </DialogTitle>

        <DialogContent sx={contentSx}>
          {/* step 1: choose file */}
          {importState.rows.length === 0 && !importParsing && (
            <Box display="flex" flexDirection="column" gap="16px">
              <Typography color={colors.grey[200]} fontSize="13.5px" lineHeight={1.6}>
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
                  display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", textAlign: "center",
                  p: "32px 20px", cursor: "pointer", borderRadius: "8px",
                  border: `2px dashed ${ui.lineStrong}`, backgroundColor: ui.wash,
                  transition: "border-color .15s ease, background-color .15s ease",
                  "&:hover": { borderColor: a11y.accent, backgroundColor: ui.hover },
                  "&:focus-within": { borderColor: a11y.accent },
                  ...calm,
                }}
              >
                <UploadFileOutlinedIcon sx={{ fontSize: 36, color: a11y.accent }} />
                <Typography color={colors.grey[100]} fontSize="14px" fontWeight={600}>
                  Click to choose a file, or drag it here
                </Typography>
                <input
                  type="file" hidden accept=".xlsx,.csv"
                  onChange={(e) => { handleImportFile(e.target.files?.[0]); e.target.value = ""; }}
                />
              </Box>

              {importState.error && (
                <Alert severity="error" sx={{ fontSize: "13px" }}>
                  {importState.fileName ? `${importState.fileName}: ` : ""}{importState.error}
                </Alert>
              )}

              <Box>
                <Button
                  size="small" startIcon={<DownloadOutlinedIcon />} onClick={handleDownloadTemplate}
                  sx={btnGhost(a11y, ui)}
                >
                  Download blank template
                </Button>
              </Box>
            </Box>
          )}

          {/* parsing */}
          {importParsing && (
            <Box display="flex" alignItems="center" gap="12px" py="24px" justifyContent="center" role="status">
              <CircularProgress size={20} color="secondary" />
              <Typography color={colors.grey[200]} fontSize="13.5px">Reading {importState.fileName}…</Typography>
            </Box>
          )}

          {/* step 2: preview */}
          {importState.rows.length > 0 && (
            <Box display="flex" flexDirection="column" gap="14px">
              <Typography color={colors.grey[200]} fontSize="13.5px" sx={{ wordBreak: "break-word" }}>
                <b>{importState.fileName}</b>: {importSummary.total.toLocaleString()} row{importSummary.total !== 1 ? "s" : ""} found
              </Typography>

              <Box display="flex" gap="8px" flexWrap="wrap">
                <Chip
                  icon={<CheckCircleOutlineIcon />}
                  label={`${importSummary.toImport.toLocaleString()} ready to import`}
                  size="small"
                  sx={{ backgroundColor: colors.greenAccent[800], color: colors.greenAccent[200], fontWeight: 600, borderRadius: "4px", "& .MuiChip-icon": { color: "inherit" } }}
                />
                {importSummary.invalid > 0 && (
                  <Chip
                    icon={<ErrorOutlineIcon />}
                    label={`${importSummary.invalid} with errors (skipped)`}
                    size="small"
                    sx={{ backgroundColor: colors.redAccent[800], color: colors.redAccent[200], fontWeight: 600, borderRadius: "4px", "& .MuiChip-icon": { color: "inherit" } }}
                  />
                )}
                {importSummary.duplicates > 0 && (
                  <Chip
                    icon={<WarningAmberOutlinedIcon />}
                    label={`${importSummary.duplicates} duplicate${importSummary.duplicates !== 1 ? "s" : ""} (rejected)`}
                    size="small"
                    sx={{ backgroundColor: colors.grey[700], color: colors.grey[100], fontWeight: 600, borderRadius: "4px", "& .MuiChip-icon": { color: "inherit" } }}
                  />
                )}
              </Box>

              {importState.missingColumns.length > 0 && (
                <Alert severity="warning" sx={{ fontSize: "13px" }}>
                  Column(s) not found: {importState.missingColumns.join(", ")}. Rows will be marked as errors until they are added.
                </Alert>
              )}

              {importSummary.duplicates > 0 && (
                <Alert severity="info" sx={{ fontSize: "13px" }}>
                  Rows that match a Pending task (same title, person and due date), or repeat earlier in this file, are rejected and left out.
                </Alert>
              )}
              {importSummary.nonWorking > 0 && (
                <Alert severity="warning" sx={{ fontSize: "13px" }}>
                  {importSummary.nonWorking} row{importSummary.nonWorking === 1 ? " is" : "s are"} due on a holiday or non-working day. Dates are never moved automatically; you will be asked to confirm before importing.
                </Alert>
              )}
              <Typography color={a11y.muted} fontSize="12px">
                All ready rows are saved together as one batch. If anything fails, nothing is saved.
              </Typography>

              <TableContainer sx={{ maxHeight: 340, border: `1px solid ${ui.line}`, borderRadius: "6px" }}>
                <Table size="small" stickyHeader aria-label="Import preview">
                  <TableHead>
                    <TableRow>
                      {["Row", "Title", "Assigned To", "Due Date", "Description", "Status"].map((h) => (
                        <TableCell key={h} sx={{ backgroundColor: colors.blueAccent[700], color: colors.grey[100], fontSize: "12px", fontWeight: 700, whiteSpace: "nowrap" }}>
                          {h}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {importState.rows.slice(0, 200).map((r) => {
                      const bad = r.errors.length > 0;
                      const cell = { fontSize: "12.5px", color: bad ? a11y.muted : colors.grey[100], borderBottom: `1px solid ${ui.line}`, ...NUMERIC };
                      return (
                        <TableRow key={r.rowNum} sx={bad ? { backgroundColor: `${colors.redAccent[900]}66` } : undefined}>
                          <TableCell sx={cell}>{r.rowNum}</TableCell>
                          <TableCell sx={cell}>{r.data.title || "—"}</TableCell>
                          <TableCell sx={cell}>{r.data.assigneeName || r.data.assigneeText || "—"}</TableCell>
                          <TableCell sx={cell}>{r.data.dueDate || "—"}</TableCell>
                          <TableCell sx={{ ...cell, maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {r.data.description || "—"}
                          </TableCell>
                          <TableCell sx={{ ...cell, minWidth: 140, color: bad ? a11y.danger : r.duplicate ? colors.grey[200] : colors.greenAccent[300] }}>
                            {bad ? r.errors.join("; ") : r.duplicate ? "Duplicate (rejected)" : r.nonWorking ? `OK, due on ${r.nonWorking}` : "OK"}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
              {importState.rows.length > 200 && (
                <Typography color={a11y.muted} fontSize="12px">
                  Showing the first 200 of {importState.rows.length.toLocaleString()} rows. All valid rows will be imported.
                </Typography>
              )}

              {importing && <LinearProgress color="secondary" />}
            </Box>
          )}
        </DialogContent>

        <DialogActions sx={actionsSx}>
          <Button size="small" onClick={closeImport} disabled={importing} sx={{ ...btnBase, color: colors.grey[200], "&:hover": { backgroundColor: ui.hover } }}>
            Cancel
          </Button>
          {importState.rows.length > 0 && (
            <>
              <Button
                size="small" variant="outlined" component="label" disabled={importing}
                sx={btnNeutral(colors, ui)}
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
                sx={btnBase}
              >
                Import {importSummary.toImport.toLocaleString()} task{importSummary.toImport === 1 ? "" : "s"}
              </Button>
            </>
          )}
        </DialogActions>
      </Dialog>

      {/* EDIT / REASSIGN A PENDING TASK: sent for approval by a different Super Admin */}
      <Dialog open={!!corrTarget} onClose={closeCorrection} maxWidth="sm" fullWidth PaperProps={{ sx: paperSx }}>
        <DialogTitle sx={titleSx}>Edit / Reassign task</DialogTitle>
        <DialogContent sx={contentSx}>
          <Typography color={a11y.muted} fontSize="13px" mb="16px" lineHeight={1.55}>
            The task stays as it is until a different Super Admin approves this change. The affected assignee(s) are notified once it is applied.
          </Typography>
          <Box display="grid" gap="14px" gridTemplateColumns={{ xs: "1fr", sm: "repeat(2, 1fr)" }}>
            <TextField variant="filled" label="Task Title" name="title" id="corr-title" value={corrForm.title} onChange={handleCorrChange}
              fullWidth sx={{ gridColumn: { sm: "span 2" } }} inputProps={{ maxLength: TITLE_MAX }} disabled={corrSubmitting}
              error={!!corrFieldErrors.title} helperText={corrFieldErrors.title || ""} />
            <TextField variant="filled" label="Description" name="description" id="corr-description" value={corrForm.description} onChange={handleCorrChange}
              multiline rows={3} fullWidth sx={{ gridColumn: { sm: "span 2" } }} inputProps={{ maxLength: DESCRIPTION_MAX }} disabled={corrSubmitting}
              error={!!corrFieldErrors.description} helperText={corrFieldErrors.description || ""} />
            <TextField select variant="filled" label="Assigned To" name="assignedTo" id="corr-assignedTo" SelectProps={selectProps} value={corrForm.assignedTo} onChange={handleCorrChange} fullWidth disabled={corrSubmitting}
              error={!!corrFieldErrors.assignedTo} helperText={corrFieldErrors.assignedTo || "Picking a different person reassigns the task."}>
              {assignees.map((u) => (
                <MenuItem key={u.id} value={u.id}>{fullName(u)}{u.role ? <Box component="span" sx={{ color: a11y.muted, fontWeight: 400, whiteSpace: "pre" }}>{` · ${u.role}`}</Box> : ""}</MenuItem>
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
                <Alert id="corr-error" tabIndex={-1} role="alert" severity="error" sx={{ fontSize: "13px", py: "2px" }}>{corrError}</Alert>
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions sx={actionsSx}>
          <Button onClick={closeCorrection} size="small" disabled={corrSubmitting} sx={{ ...btnBase, color: colors.grey[200], "&:hover": { backgroundColor: ui.hover } }}>Cancel</Button>
          <Button onClick={sendCorrection} variant="contained" color="secondary" size="small" disabled={corrSubmitting} aria-busy={corrSubmitting} sx={{ ...btnBase, px: "20px" }}
            startIcon={corrSubmitting ? <CircularProgress size={14} color="inherit" /> : null}>
            {corrSubmitting ? "Sending…" : "Send for approval"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* EXPORT CSV (FSR-SCH-024) */}
      <Dialog open={exportOpen} onClose={closeExport} maxWidth="xs" fullWidth PaperProps={{ sx: paperSx }}>
        <DialogTitle sx={titleSx}>Export tasks to CSV</DialogTitle>
        <DialogContent sx={contentSx}>
          <DialogContentText sx={{ color: a11y.muted, fontSize: "13px", mb: "16px", lineHeight: 1.55 }}>
            Includes active and archived tasks you are allowed to see. The date range is on the due date. Every export is logged.
          </DialogContentText>
          <Stack spacing="14px">
            <TextField variant="filled" size="small" label="From (due date)" name="from" type="date" value={exportForm.from} onChange={handleExportChange} InputLabelProps={{ shrink: true }} fullWidth disabled={exporting} />
            <TextField variant="filled" size="small" label="To (due date)" name="to" type="date" value={exportForm.to} onChange={handleExportChange} InputLabelProps={{ shrink: true }} fullWidth disabled={exporting} />
            <TextField select variant="filled" size="small" label="Status" name="status" SelectProps={selectProps} value={exportForm.status} onChange={handleExportChange} fullWidth disabled={exporting}>
              {["all", "pending", "overdue", "completed", "cancelled"].map((v) => (
                <MenuItem key={v} value={v} sx={{ textTransform: "capitalize" }}>{v}</MenuItem>
              ))}
            </TextField>
            {exportError && <Alert severity="error" sx={{ fontSize: "13px" }}>{exportError}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions sx={actionsSx}>
          <Button onClick={closeExport} disabled={exporting} size="small" sx={{ ...btnBase, color: colors.grey[200], "&:hover": { backgroundColor: ui.hover } }}>Cancel</Button>
          <Button onClick={handleExport} disabled={exporting} variant="contained" color="secondary" size="small" sx={{ ...btnBase, px: "20px" }}
            startIcon={exporting ? <CircularProgress size={14} color="inherit" /> : null}>
            {exporting ? "Preparing…" : "Download CSV"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* BUSINESS CALENDAR (FSR-SCH-031): Super Admins only */}
      <Dialog open={calOpen} onClose={closeCalendar} maxWidth="sm" fullWidth PaperProps={{ sx: paperSx }}>
        <DialogTitle sx={titleSx}>Business calendar</DialogTitle>
        <DialogContent sx={contentSx}>
          {calLoading ? (
            <Box display="flex" justifyContent="center" py="20px" role="status"><CircularProgress size={22} /></Box>
          ) : (
            <Stack spacing="20px">
              <Typography fontSize="13px" color={a11y.muted} lineHeight={1.55}>
                Used for deadlines, end-of-day alerts and the timezone. Due dates are never moved automatically: a deadline on a holiday or non-working day needs an explicit confirmation.
              </Typography>
              <Box>
                <Typography fontSize="13px" fontWeight={600} color={colors.grey[100]} mb="8px">Working days</Typography>
                <Stack direction="row" gap="8px" flexWrap="wrap">
                  {DAY_LABELS.map((label, d) => (
                    <Chip key={d} label={label} size="medium" clickable onClick={() => toggleCalDay(d)}
                      aria-pressed={calForm.workingDays.includes(d)}
                      color={calForm.workingDays.includes(d) ? "secondary" : "default"}
                      variant={calForm.workingDays.includes(d) ? "filled" : "outlined"}
                      sx={{ borderRadius: "6px", fontWeight: 600, minWidth: 52 }} />
                  ))}
                </Stack>
              </Box>
              <Box display="grid" gap="12px" gridTemplateColumns={{ xs: "1fr 1fr", sm: "repeat(4, 1fr)" }}>
                <TextField variant="filled" size="small" label="Day starts" name="workdayStart" type="time" value={calForm.workdayStart} onChange={handleCalChange} InputLabelProps={{ shrink: true }} />
                <TextField variant="filled" size="small" label="Day ends" name="workdayEnd" type="time" value={calForm.workdayEnd} onChange={handleCalChange} InputLabelProps={{ shrink: true }} />
                <TextField variant="filled" size="small" label="Reminder (min before end)" name="reminderLeadMinutes" type="number" value={calForm.reminderLeadMinutes} onChange={handleCalChange} />
                <TextField variant="filled" size="small" label="Timezone" name="timezone" value={calForm.timezone} onChange={handleCalChange} helperText="e.g. Africa/Lagos" />
              </Box>
              <Divider sx={{ borderColor: ui.line }} />
              <Box>
                <Typography fontSize="13px" fontWeight={600} color={colors.grey[100]} mb="8px">Public holidays ({calForm.holidays.length})</Typography>
                <Stack direction="row" gap="8px" mb="10px" flexWrap="wrap">
                  <TextField variant="filled" size="small" label="Date" type="date" value={newHoliday.date} onChange={(e) => setNewHoliday((p) => ({ ...p, date: e.target.value }))} InputLabelProps={{ shrink: true }} />
                  <TextField variant="filled" size="small" label="Name" value={newHoliday.name} onChange={(e) => setNewHoliday((p) => ({ ...p, name: e.target.value }))} inputProps={{ maxLength: 80 }} sx={{ flex: 1, minWidth: 140 }} />
                  <Button size="small" variant="outlined" onClick={addHoliday} sx={btnNeutral(colors, ui)}>Add</Button>
                </Stack>
                <Box sx={{ maxHeight: 180, overflowY: "auto", border: calForm.holidays.length ? `1px solid ${ui.line}` : "none", borderRadius: "6px" }}>
                  {calForm.holidays.length === 0 && <Typography fontSize="13px" color={a11y.muted}>No holidays added yet.</Typography>}
                  {calForm.holidays.map((h) => (
                    <Box key={h.date} display="flex" justifyContent="space-between" alignItems="center" gap="8px" px="12px" py="2px" sx={{ "& + &": { borderTop: `1px solid ${ui.line}` } }}>
                      <Typography fontSize="13px" color={colors.grey[200]} sx={{ wordBreak: "break-word", ...NUMERIC }}>{h.date} · {h.name}</Typography>
                      <Button size="small" onClick={() => removeHoliday(h.date)} sx={{ ...btnBase, color: a11y.danger, minWidth: 0, "&:hover": { backgroundColor: ui.hover } }}>Remove</Button>
                    </Box>
                  ))}
                </Box>
              </Box>
            </Stack>
          )}
          {calError && <Alert severity="error" sx={{ fontSize: "13px", mt: "16px" }}>{calError}</Alert>}
        </DialogContent>
        <DialogActions sx={actionsSx}>
          <Button onClick={closeCalendar} disabled={calSaving} size="small" sx={{ ...btnBase, color: colors.grey[200], "&:hover": { backgroundColor: ui.hover } }}>Cancel</Button>
          <Button onClick={saveCalendar} disabled={calSaving || calLoading} variant="contained" color="secondary" size="small" sx={{ ...btnBase, px: "20px" }}
            startIcon={calSaving ? <CircularProgress size={14} color="inherit" /> : null}>
            {calSaving ? "Saving…" : "Save calendar"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* CONFIRM (submit / approve / send back / correction decisions) */}
      <Dialog open={confirmDialog.open} onClose={closeConfirmDialog} maxWidth="xs" fullWidth PaperProps={{ sx: paperSx }}>
        <DialogTitle sx={titleSx}>
          <CheckCircleOutlineIcon sx={{ color: a11y.accent }} />
          {confirmDialog.title}
        </DialogTitle>
        <DialogContent sx={contentSx}>
          <DialogContentText sx={{ color: colors.grey[200], fontSize: "14px", lineHeight: 1.6 }}>{confirmDialog.message}</DialogContentText>
          {confirmDialog.noteLabel && (
            <TextField
              variant="filled" label={confirmDialog.noteLabel} value={completionNote}
              onChange={handleNoteChange} multiline rows={3} fullWidth sx={{ mt: "16px" }}
              InputLabelProps={{ sx: { color: colors.grey[300] } }}
              inputProps={{ maxLength: NOTE_MAX }}
              error={!!confirmError}
              helperText={confirmError || `${completionNote.length}/${NOTE_MAX}`}
            />
          )}
        </DialogContent>
        <DialogActions sx={actionsSx}>
          <Button onClick={closeConfirmDialog} size="small" sx={{ ...btnBase, color: colors.grey[200], "&:hover": { backgroundColor: ui.hover } }}>Cancel</Button>
          <Button onClick={submitConfirmDialog} variant="contained" color={confirmDialog.color || "success"} size="small" sx={{ ...btnBase, px: "20px" }}>{confirmDialog.confirmLabel || "Confirm"}</Button>
        </DialogActions>
      </Dialog>

      {/* TASK HISTORY: every transition with who, when and why (FSR-SCH-016) */}
      <Dialog open={historyState.open} onClose={closeHistory} maxWidth="sm" fullWidth PaperProps={{ sx: paperSx }}>
        <DialogTitle sx={titleSx}>
          <HistoryOutlinedIcon sx={{ color: a11y.link }} />
          <Box component="span" sx={{ wordBreak: "break-word" }}>History · {historyState.title}</Box>
        </DialogTitle>
        <DialogContent sx={contentSx}>
          {historyState.loading && (
            <Box display="flex" justifyContent="center" py="24px" role="status"><CircularProgress size={22} color="secondary" /></Box>
          )}
          {historyState.error && <Alert severity="error" sx={{ fontSize: "13px" }}>{historyState.error}</Alert>}

          {!historyState.loading && !historyState.error && (
            <>
              {historyState.deadlineHistory.length > 1 && (
                <Box mb="20px" p="12px 14px" borderRadius="6px" backgroundColor={ui.wash} sx={{ border: `1px solid ${ui.line}` }}>
                  <Typography fontSize="13px" fontWeight={700} color={colors.grey[100]} mb="4px">Deadline history</Typography>
                  {historyState.deadlineHistory.map((d, i) => (
                    <Typography key={i} fontSize="12.5px" color={colors.grey[200]} sx={{ wordBreak: "break-word", lineHeight: 1.6, ...NUMERIC }}>
                      {formatDate(d.dueDate)} · {i === 0 ? "original" : "revised"}
                      {i > 0 ? ` ${formatDateTime(d.effectiveFrom)}${d.setBy ? ` by ${fullName(d.setBy)}` : ""}` : ""}
                      {i > 0 && d.reason ? ` · ${d.reason}` : ""}
                    </Typography>
                  ))}
                </Box>
              )}

              {/* FSR-SCH-034: each applied edit / reassignment, with previous and updated values (admins only) */}
              {(historyState.corrections ?? []).length > 0 && (
                <Box mb="20px">
                  <Typography fontSize="13px" fontWeight={700} color={colors.grey[100]} mb="8px">Applied corrections</Typography>
                  <Stack spacing="10px">
                    {historyState.corrections.map((h) => (
                      <Box key={h._id} sx={{ border: `1px solid ${ui.line}`, borderRadius: "8px", p: "12px 14px" }}>
                        <Typography fontSize="13.5px" fontWeight={600} color={colors.grey[100]}>
                          {(h.kinds || []).includes("reassign") && (h.kinds || []).includes("edit") ? "Edited and reassigned" : (h.kinds || []).includes("reassign") ? "Reassigned" : "Edited"}
                          {" by "}{h.actedBy?.name || "—"}
                        </Typography>
                        <Typography fontSize="12px" color={a11y.muted} mb="6px" sx={NUMERIC}>
                          {formatDateTime(h.at)} · approved by {h.approvedBy?.name || "—"}
                        </Typography>
                        <Typography fontSize="12.5px" color={colors.grey[200]} mb="6px">Reason: {h.reason}</Typography>
                        {(h.changes || []).map((c) => {
                          const label = { title: "Title", description: "Description", dueDate: "Due date", assignedTo: "Assigned to" }[c.field] || c.field;
                          const from = c.field === "assignedTo" ? c.fromLabel : String(c.from ?? "") || "(empty)";
                          const to = c.field === "assignedTo" ? c.toLabel : String(c.to ?? "") || "(empty)";
                          return (
                            <Typography key={c.field} fontSize="12.5px" color={colors.grey[200]} sx={{ wordBreak: "break-word", lineHeight: 1.6 }}>
                              <b>{label}:</b> {from} → {to}
                            </Typography>
                          );
                        })}
                      </Box>
                    ))}
                  </Stack>
                </Box>
              )}

              {/* the events are a real sequence, so a timeline rail is meaningful here */}
              <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0 }}>
                {historyState.events.map((ev, i) => {
                  const d = ev.details ?? {};
                  return (
                    <Box
                      component="li" key={i}
                      sx={{
                        position: "relative", pl: "22px", pb: "18px",
                        "&::before": { content: '""', position: "absolute", left: "2px", top: "5px", width: 9, height: 9, borderRadius: "50%", backgroundColor: a11y.accent },
                        "&::after": { content: '""', position: "absolute", left: "6px", top: "18px", bottom: "-4px", width: "1px", backgroundColor: ui.lineStrong },
                        "&:last-of-type": { pb: 0, "&::after": { display: "none" } },
                      }}
                    >
                      <Typography fontSize="13.5px" fontWeight={700} color={a11y.accent}>{EVENT_TITLES[ev.type] ?? ev.type}</Typography>
                      <Typography fontSize="12px" color={a11y.muted} sx={NUMERIC}>
                        {ev.actor ? `${ev.actor.name} · ` : "System · "}{formatDateTime(ev.at)}
                      </Typography>
                      {ev.type === "created" && (
                        <Typography fontSize="12.5px" color={colors.grey[200]} mt="4px" sx={{ wordBreak: "break-word" }}>
                          Assigned to {d.assignee?.name ?? "—"} · Due {showKey(d.dueDate)}
                          {d.replaces?.title ? ` · Replaces “${d.replaces.title}”` : ""}
                        </Typography>
                      )}
                      {(ev.type === "correction_proposed" || ev.type === "correction_applied" || ev.type === "correction_rejected" || ev.type === "correction_stale") &&
                        (d.changes ?? []).map((c) => (
                          <Typography key={c.field} fontSize="12.5px" color={colors.grey[200]} mt="2px" sx={{ wordBreak: "break-word" }}>
                            <b>{c.label}:</b> {c.field === "dueDate" ? showKey(c.from) : c.from} → {c.field === "dueDate" ? showKey(c.to) : c.to}
                          </Typography>
                        ))}
                      {ev.type === "correction_applied" && d.proposedBy && (
                        <Typography fontSize="12.5px" color={a11y.muted} mt="2px">Proposed by {d.proposedBy.name}</Typography>
                      )}
                      {ev.type === "completion_submitted" && (
                        <Typography fontSize="12.5px" color={colors.grey[200]} mt="4px" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                          {d.note ? `Note: ${d.note}` : "No note"}
                          {d.deadlineAt ? ` · Deadline then: ${formatDate(d.deadlineAt)}` : ""}
                        </Typography>
                      )}
                      {ev.type === "completion_approved" && d.submittedAt && (
                        <Typography fontSize="12.5px" color={colors.grey[200]} mt="4px" sx={NUMERIC}>
                          Submitted {formatDateTime(d.submittedAt)} · Approved {formatDateTime(d.approvedAt)} ·{" "}
                          <Box component="span" color={d.onTime ? a11y.accent : a11y.danger}>{timelinessText(d)}</Box>
                        </Typography>
                      )}
                      {ev.type === "cancellation_approved" && d.requestedBy && (
                        <Typography fontSize="12.5px" color={a11y.muted} mt="2px">Requested by {d.requestedBy.name}</Typography>
                      )}
                      {ev.type === "replacement_created" && (
                        <Typography fontSize="12.5px" color={colors.grey[200]} mt="4px" sx={{ wordBreak: "break-word" }}>
                          “{d.title}” · assigned to {d.assignee?.name ?? "—"}
                        </Typography>
                      )}
                      {ev.reason && (
                        <Typography fontSize="12.5px" color={colors.grey[200]} mt="2px" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                          {ev.type === "completion_approved" ? "Note" : "Reason"}: {ev.reason}
                        </Typography>
                      )}
                    </Box>
                  );
                })}
              </Box>
            </>
          )}
        </DialogContent>
        <DialogActions sx={actionsSx}>
          <Button onClick={closeHistory} size="small" sx={{ ...btnBase, color: colors.grey[200], "&:hover": { backgroundColor: ui.hover } }}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* ACCESS DENIED / ERROR */}
      <Dialog open={errorDialog.open} onClose={closeErrorDialog} maxWidth="xs" fullWidth PaperProps={{ sx: paperSx }}>
        <DialogTitle sx={titleSx}>
          <ErrorOutlineIcon sx={{ color: colors.redAccent[400] }} />
          {errorDialog.title}
        </DialogTitle>
        <DialogContent sx={contentSx}>
          <DialogContentText sx={{ color: colors.grey[200], fontSize: "14px", lineHeight: 1.6 }}>{errorDialog.message}</DialogContentText>
        </DialogContent>
        <DialogActions sx={actionsSx}>
          <Button onClick={closeErrorDialog} variant="contained" color="error" size="small" sx={{ ...btnBase, px: "24px" }}>OK</Button>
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