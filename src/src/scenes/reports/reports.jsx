// ─────────────────────────────────────────────────────────────────────────────
// reports.jsx: pure UI. All logic and state live in useReportsPage (reports.logic).
//
// Same hooks, handlers, permissions checks and copy as before. This file only
// changes how things look and how they are laid out, so it now shares one design
// language with the Schedule page:
//  - Colours still come from the shared `tokens` palette. Dividers, hover and raised
//    surfaces are derived from grey[100] with alpha, so they work in light and dark
//    mode without new theme tokens.
//  - One button language: positive (green), neutral (outlined), ghost (link colour),
//    destructive (red, outlined, kept apart from everyday actions).
//  - Motion is limited to short hover/press feedback and is switched off when the
//    user prefers reduced motion.
// ─────────────────────────────────────────────────────────────────────────────

import {
  Box,
  Typography,
  useTheme,
  Button,
  TextField,
  MenuItem,
  Collapse,
  IconButton,
  Chip,
  Snackbar,
  Alert,
  Stack,
  Tooltip,
  Divider,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { tokens } from "../../theme";
import { displayId } from "../../utils/displayId";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import SearchOutlinedIcon from "@mui/icons-material/SearchOutlined";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import AddOutlinedIcon from "@mui/icons-material/AddOutlined";
import AssignmentOutlinedIcon from "@mui/icons-material/AssignmentOutlined";
import PendingOutlinedIcon from "@mui/icons-material/PendingOutlined";
import TaskAltOutlinedIcon from "@mui/icons-material/TaskAltOutlined";
import DoNotDisturbOutlinedIcon from "@mui/icons-material/DoNotDisturbOutlined";
import DeleteOutlineOutlinedIcon from "@mui/icons-material/DeleteOutlineOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import UndoOutlinedIcon from "@mui/icons-material/UndoOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import ArchiveOutlinedIcon from "@mui/icons-material/ArchiveOutlined";
import GavelOutlinedIcon from "@mui/icons-material/GavelOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import ReplayOutlinedIcon from "@mui/icons-material/ReplayOutlined";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import AttachFileOutlinedIcon from "@mui/icons-material/AttachFileOutlined";
import DownloadOutlinedIcon from "@mui/icons-material/DownloadOutlined";
import PictureAsPdfOutlinedIcon from "@mui/icons-material/PictureAsPdfOutlined";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import TableChartOutlinedIcon from "@mui/icons-material/TableChartOutlined";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import Header from "../../components/Header";
import {
  STATUS_TABS,
  REF_FIELDS,
  MAX_FILES,
  MAX_FILE_SIZE_MB,
  MAX_TOTAL_SIZE_MB,
  ALLOWED_EXTENSIONS,
  ALLOWED_FORMATS_TEXT,
  REF_MAX_LENGTH,
  REASON_MAX_LENGTH,
  statusStyles,
  getStatusIcon,
  getTabColor,
  useReportsPage,
} from "./reports.logic";
import { useDateFormat } from "../settings/dateFormat.logic";

// Visually hidden but still read by screen readers and reachable with the keyboard
// (a `hidden` / display:none input cannot be focused, so the file picker would be
// unusable without a mouse).
const visuallyHidden = {
  border: 0, clip: "rect(0 0 0 0)", height: "1px", margin: "-1px", overflow: "hidden",
  padding: 0, position: "absolute", whiteSpace: "nowrap", width: "1px",
};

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
const btnGhost = (colors, ui) => ({
  ...btnBase, color: colors.blueAccent[300],
  "&:hover": { backgroundColor: ui.hover },
});
const btnQuiet = (colors, ui) => ({
  ...btnBase, color: colors.grey[200],
  "&:hover": { backgroundColor: ui.hover },
});
const btnPositive = (colors) => ({
  ...btnBase, backgroundColor: colors.greenAccent[700], color: colors.greenAccent[100],
  "&:hover": { backgroundColor: colors.greenAccent[600] },
  "&.Mui-disabled": { backgroundColor: colors.grey[700], color: colors.grey[300] },
});
const btnDanger = (colors) => ({
  ...btnBase, borderColor: colors.redAccent[500], color: colors.redAccent[300],
  "&:hover": { borderColor: colors.redAccent[300], backgroundColor: alpha(colors.redAccent[500], 0.14) },
  "&.Mui-disabled": { borderColor: alpha(colors.grey[100], 0.12), color: colors.grey[500] },
});

/* =========================================================================
   FILE ICON: picks an icon from the file extension.
   Lives in this UI file (not reports.logic) so the logic file never has to
   import icons/JSX, matching how statusIconMap is handled.
   ========================================================================= */

const fileIcon = (filename) => {
  const ext = (filename ?? "").split(".").pop()?.toLowerCase();
  if (ext === "pdf") return PictureAsPdfOutlinedIcon;
  if (ext === "doc" || ext === "docx") return DescriptionOutlinedIcon;
  if (ext === "xls" || ext === "xlsx") return TableChartOutlinedIcon;
  return InsertDriveFileOutlinedIcon; // fallback for any other type
};

/* ── StatCard ─────────────────────────────────────────────────────────────── */
const StatCard = ({ icon, label, value, accent, colors }) => {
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
        <Typography fontSize="12px" color={colors.grey[300]} mt="2px">{label}</Typography>
      </Box>
    </Box>
  );
};

/* ── Small labelled value used in each card's detail list ────────────────── */
const Meta = ({ label, children, colors }) => (
  <Box minWidth={0}>
    <Typography component="dt" fontSize="12px" fontWeight={500} color={colors.grey[300]} sx={{ m: 0 }}>
      {label}
    </Typography>
    <Typography component="dd" fontSize="13px" color={colors.grey[100]} fontWeight={500} sx={{ m: 0, mt: "2px", wordBreak: "break-word", ...NUMERIC }}>
      {children}
    </Typography>
  </Box>
);

/* ── Small status tag (rectangular, not a pill, so it reads as a label) ──── */
const Tag = ({ icon, label, bg, color, border }) => (
  <Box
    component="span"
    sx={{
      display: "inline-flex", alignItems: "center", gap: "4px", height: 24, px: "8px",
      borderRadius: "4px", fontSize: "12px", fontWeight: 600, lineHeight: 1, whiteSpace: "nowrap",
      textTransform: "capitalize",
      backgroundColor: bg ?? "transparent", color,
      border: `1px solid ${border ?? "transparent"}`,
      "& .MuiSvgIcon-root": { color: "inherit" },
    }}
  >
    {icon}{label}
  </Box>
);

/* =========================================================================
   MAIN COMPONENT
   ========================================================================= */

const ReportsPage = () => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  const ui = makeUi(colors);
  const muted = colors.grey[300];
  const link = colors.blueAccent[300];

  // status icons live here (UI file) and get resolved per-report via
  // getStatusIcon, so reports.logic.js never needs to import JSX/icons
  const statusIconMap = {
    approved: <TaskAltOutlinedIcon sx={{ fontSize: 14 }} />,
    rejected: <DoNotDisturbOutlinedIcon sx={{ fontSize: 14 }} />,
    pending: <PendingOutlinedIcon sx={{ fontSize: 14 }} />,
    withdrawn: <UndoOutlinedIcon sx={{ fontSize: 14 }} />,
  };

  const {
    filtered,
    counts,
    clients,
    search,
    setSearch,
    activeTab,
    setActiveTab,
    clearFilters,
    formOpen,
    setFormOpen,
    openFormIfAuthorised,
    form,
    formError,
    handleChange,
    handleSubmit,
    handleCancelForm,
    attachments,
    handleFileChange,
    removeAttachment,
    setAttachments,
    handleFileClick,
    downloadDialog,
    closeDownloadDialog,
    handleDownloadConfirm,
    handleApprove,
    handleWithdraw,
    canApprove,
    canReject,
    canWithdraw,
    canEdit,
    canResubmit,
    revisionDialog,
    openRevisionDialog,
    closeRevisionDialog,
    setRevisionField,
    submitRevision,
    duplicateDialog,
    closeDuplicateDialog,
    confirmDuplicateDialog,
    canArchive,
    handleArchive,
    handleApproveDeletion,
    handleCancelDeletion,
    handleReleaseHold,
    isDeletionRequester,
    reasonDialog,
    openReasonDialog,
    closeReasonDialog,
    setReasonText,
    submitReasonDialog,
    detailsDialog,
    openDetails,
    closeDetails,
    handleExport,
    confirmDialog,
    closeConfirmDialog,
    submitConfirmDialog,
    rejectDialog,
    openRejectDialog,
    closeRejectDialog,
    setRejectReason,
    handleReject,
    toast,
    closeToast,
    errorDialog,
    closeErrorDialog,
    canCreateReport,
    canExport,
    canDelete,
    canDownload,
    hasMore,
    loadingMore,
    loadMore,
  } = useReportsPage();
  const { formatDate } = useDateFormat();

  // Shared dialog styling
  const titleSx = { display: "flex", alignItems: "center", gap: "10px", fontSize: "16px", fontWeight: 700, color: colors.grey[100], px: "24px", py: "16px", borderBottom: `1px solid ${ui.line}` };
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
      "&.Mui-focused": { backgroundColor: ui.wash, borderColor: link, boxShadow: `0 0 0 3px ${alpha(link, 0.28)}` },
      "&.Mui-error": { borderColor: colors.redAccent[400] },
      "&.Mui-disabled": { opacity: 0.6 },
      ...calm,
    },
    "& .MuiFilledInput-input": { fontSize: "14px" },
    // the field box already shows focus (border plus glow), so skip the extra outline on the inner input
    "& .MuiFilledInput-input:focus-visible, & .MuiSelect-select:focus-visible": { outline: "none" },
    "& .MuiFormLabel-root": { color: muted, fontSize: "14px" },
    "& .MuiFormLabel-root.Mui-focused": { color: link },
    "& .MuiFormLabel-root.Mui-error": { color: colors.redAccent[300] },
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

  const span2 = { gridColumn: { xs: "span 1", sm: "span 2" } };
  const createDisabledLook = !canCreateReport;

  return (
    <Box
      m="20px" component="section" aria-label="Reports"
      sx={{
        // a clearly visible focus ring that is not hidden by the sticky top bar
        "& :focus-visible": { outline: `3px solid ${link}`, outlineOffset: "2px" },
        "& [id^='report-']": { scrollMarginTop: "90px" },
        ...fieldStyles,
      }}
    >
      <Header title="REPORTS" subtitle="Incident & Field Reports" />

      {/* ----------------------------------------------------------------
          STATS
          ---------------------------------------------------------------- */}
      <Box
        mt="24px" display="grid" gap="10px"
        gridTemplateColumns={{ xs: "repeat(2, minmax(0, 1fr))", sm: "repeat(3, minmax(0, 1fr))", lg: "repeat(6, minmax(0, 1fr))" }}
      >
        <StatCard icon={<AssignmentOutlinedIcon />} label="Active Reports" value={counts.all} accent={colors.grey[400]} colors={colors} />
        <StatCard icon={<PendingOutlinedIcon />} label="Pending" value={counts.pending} accent={colors.blueAccent[400]} colors={colors} />
        <StatCard icon={<TaskAltOutlinedIcon />} label="Approved" value={counts.approved} accent={colors.greenAccent[400]} colors={colors} />
        <StatCard icon={<DoNotDisturbOutlinedIcon />} label="Rejected" value={counts.rejected} accent={counts.rejected > 0 ? colors.redAccent[400] : colors.grey[500]} colors={colors} />
        <StatCard icon={<UndoOutlinedIcon />} label="Withdrawn" value={counts.withdrawn} accent={colors.grey[500]} colors={colors} />
        <StatCard icon={<ArchiveOutlinedIcon />} label="Archived" value={counts.archived} accent={colors.grey[600]} colors={colors} />
      </Box>

      {/* ----------------------------------------------------------------
          CREATE REPORT FORM (collapsible), always visible to everyone.
          Header click uses openFormIfAuthorised so users without "reports"
          permission get the access-denied dialog rather than the form
          opening silently.
          ---------------------------------------------------------------- */}
      <Box id="report-create-panel" mt="20px" mb="16px" backgroundColor={colors.primary[400]} overflow="hidden" sx={{ borderRadius: "8px", border: `1px solid ${ui.line}` }}>
        {/* A real button for the keyboard and screen readers: Tab to it, Enter or Space toggles. */}
        <Box
          component="button" type="button"
          aria-expanded={formOpen} aria-controls="create-report-form"
          display="flex" justifyContent="space-between" alignItems="center" width="100%"
          sx={{
            cursor: "pointer", background: "none", border: 0, textAlign: "left", font: "inherit", color: "inherit",
            px: "16px", minHeight: 52, transition: "background-color .15s ease",
            "&:hover": { backgroundColor: ui.hover }, ...calm,
          }}
          onClick={() => (formOpen ? setFormOpen(false) : openFormIfAuthorised())}
        >
          <Box display="flex" alignItems="center" gap="10px" flexWrap="wrap">
            <AddOutlinedIcon sx={{ color: createDisabledLook ? muted : colors.greenAccent[400], fontSize: "20px" }} aria-hidden="true" />
            <Typography component="span" color={createDisabledLook ? colors.grey[200] : colors.grey[100]} fontWeight="700" fontSize="14px">
              Create New Report
            </Typography>
            {!canCreateReport && (
              <Typography component="span" fontSize="12px" color={muted} sx={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <LockOutlinedIcon aria-hidden="true" sx={{ fontSize: 14 }} />
                Report submission access required
              </Typography>
            )}
          </Box>
          {/* decorative: the whole header is the button, so this must not be a second focus stop */}
          <Box component="span" aria-hidden="true" sx={{ display: "inline-flex", color: createDisabledLook ? muted : colors.greenAccent[400] }}>
            {formOpen ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
          </Box>
        </Box>

        <Collapse in={formOpen} id="create-report-form">
          <Box
            p="20px" display="grid" gridTemplateColumns={{ xs: "1fr", sm: "repeat(2, 1fr)" }} gap="16px"
            borderTop={`1px solid ${ui.line}`}
          >
            <TextField
              variant="filled" label="Report Details" name="reportDetails"
              value={form.reportDetails} onChange={handleChange}
              multiline rows={3} fullWidth sx={span2} required
              error={!!formError && !form.reportDetails}
              helperText={!!formError && !form.reportDetails ? "Report details are required." : undefined}
            />
            <TextField
              select variant="filled" label="Client" name="clientId" SelectProps={selectProps}
              value={form.clientId} onChange={handleChange} fullWidth required
              error={!!formError && !form.clientId}
              helperText={!!formError && !form.clientId ? "Choose a client." : undefined}
            >
              {clients.length === 0 && (
                <MenuItem disabled value="">No clients available</MenuItem>
              )}
              {clients.map((c) => (
                <MenuItem key={c.id} value={c.id}>{c.companyName}</MenuItem>
              ))}
            </TextField>
            {REF_FIELDS.map(({ name, label }) => (
              <TextField
                key={name}
                variant="filled" label={`${label} (optional)`} name={name}
                value={form[name]} onChange={handleChange} fullWidth
                inputProps={{ maxLength: REF_MAX_LENGTH + 50 }}
                error={form[name].trim().length > REF_MAX_LENGTH}
                helperText={form[name].trim().length > REF_MAX_LENGTH ? `Max ${REF_MAX_LENGTH} characters` : " "}
              />
            ))}

            {/* ── file attachments: real file picker ─────────────────────── */}
            <Box sx={span2}>
              <Box display="flex" alignItems="center" gap="8px">
                {/* component="label" renders the Button as a <label>, so clicking
                    it opens the hidden <input type="file"> inside it. No ref needed
                    and no ugly native file input. */}
                <Button
                  component="label"
                  variant="outlined"
                  startIcon={<AttachFileOutlinedIcon />}
                  sx={{
                    ...btnNeutral(colors, ui),
                    minHeight: 48, flex: 1, justifyContent: "flex-start", px: "16px",
                    borderStyle: "dashed", whiteSpace: "normal", textAlign: "left",
                    "&:focus-within": { outline: `3px solid ${link}`, outlineOffset: "2px" },
                  }}
                >
                  {attachments.length > 0
                    ? `${attachments.length} file${attachments.length !== 1 ? "s" : ""} selected`
                    : `Attach files (optional, up to ${MAX_FILES})`}
                  {/* "multiple" allows several files at once; visually hidden keeps it keyboard reachable */}
                  <input
                    type="file" multiple style={visuallyHidden} aria-label={`Attach files (optional, up to ${MAX_FILES})`}
                    accept={ALLOWED_EXTENSIONS.join(",")} onChange={handleFileChange}
                  />
                </Button>
                {/* read out by screen readers when the selection changes */}
                <Box role="status" aria-live="polite" sx={visuallyHidden}>
                  {attachments.length > 0 ? `${attachments.length} file${attachments.length !== 1 ? "s" : ""} selected` : ""}
                </Box>
                {attachments.length > 0 && (
                  <Tooltip title="Clear all selected files">
                    <IconButton
                      aria-label="Clear all selected files"
                      onClick={() => setAttachments([])}
                      sx={{ color: colors.redAccent[300], width: 44, height: 44, "&:hover": { backgroundColor: alpha(colors.redAccent[500], 0.14) } }}
                    >
                      <DeleteOutlineOutlinedIcon sx={{ fontSize: "20px" }} />
                    </IconButton>
                  </Tooltip>
                )}
              </Box>
              <Typography fontSize="12px" color={muted} mt="8px">
                {ALLOWED_FORMATS_TEXT} · max {MAX_FILE_SIZE_MB} MB per file · {MAX_TOTAL_SIZE_MB} MB in total. Files are scanned before they are made available.
              </Typography>
            </Box>

            {/* Chips show the chosen files so the user can confirm (or remove
                individual files) before submitting */}
            {attachments.length > 0 && (
              <Box sx={{ ...span2, display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {attachments.map((f, i) => (
                  <Chip
                    key={`${f.name}-${i}`}
                    label={f.name}
                    size="small" aria-label={`${f.name}. Press Delete to remove this file.`}
                    onDelete={() => removeAttachment(i)}
                    sx={{
                      backgroundColor: colors.blueAccent[800],
                      color: colors.blueAccent[200],
                      fontSize: "12px", maxWidth: "100%", borderRadius: "6px",
                    }}
                  />
                ))}
              </Box>
            )}

            {formError && (
              <Box sx={span2}>
                <Alert severity="error" sx={{ fontSize: "13px", py: "2px" }}>{formError}</Alert>
              </Box>
            )}
            <Box sx={span2} display="flex" justifyContent="flex-end" gap="10px" flexWrap="wrap">
              <Button
                size="small" variant="outlined"
                onClick={handleCancelForm}
                sx={btnNeutral(colors, ui)}
              >
                Cancel
              </Button>
              <Button
                variant="contained" color="secondary" onClick={handleSubmit}
                sx={{ ...btnBase, px: "28px" }}
              >
                Submit Report
              </Button>
            </Box>
          </Box>
        </Collapse>
      </Box>

      {/* ----------------------------------------------------------------
          TABS (status) with the page level action on the right.
          Export button always visible; gated inside handleExport.
          ---------------------------------------------------------------- */}
      <Box
        display="flex" alignItems="flex-end" justifyContent="space-between" flexWrap="wrap" gap="8px 16px" mt="24px" mb="16px"
        sx={{ borderBottom: `1px solid ${ui.line}` }}
      >
        <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap role="group" aria-label="Filter reports by status">
          {STATUS_TABS.map((tab) => {
            const active = activeTab === tab;
            return (
              <Button
                key={tab} size="small" aria-pressed={active}
                onClick={() => setActiveTab(tab)}
                sx={{
                  ...btnBase, textTransform: "capitalize", px: "14px", borderRadius: "6px 6px 0 0", mb: "-1px",
                  minHeight: { xs: 44, sm: 40 }, ...NUMERIC,
                  // the active tab is shown by weight and a thick underline as well as colour
                  fontWeight: active ? 700 : 500,
                  backgroundColor: "transparent",
                  color: active ? colors.grey[100] : muted,
                  borderBottom: active ? `3px solid ${getTabColor(tab, colors)}` : "3px solid transparent",
                  "&:hover": { backgroundColor: ui.hover, color: colors.grey[100] },
                }}
              >
                {tab} {tab !== "all" && `(${counts[tab]})`}
              </Button>
            );
          })}
        </Stack>

        <Box pb="6px">
          {/* Export: always visible; access-denied dialog fires for non-admins */}
          <Tooltip title={canExport ? "Export the current list to CSV" : "Export permission required"}>
            <span>
              <Button
                size="small" variant="outlined"
                startIcon={canExport ? <FileDownloadOutlinedIcon /> : <LockOutlinedIcon />}
                onClick={handleExport}
                sx={canExport ? btnNeutral(colors, ui) : { ...btnNeutral(colors, ui), color: muted }}
              >
                Export CSV
              </Button>
            </span>
          </Tooltip>
        </Box>
      </Box>

      {/* ----------------------------------------------------------------
          SEARCH
          ---------------------------------------------------------------- */}
      <Box display="flex" alignItems="center" flexWrap="wrap" gap="12px" mb="16px">
        <TextField
          variant="outlined" size="small"
          placeholder="Search client, details, numbers, engineer…"
          value={search} onChange={(e) => setSearch(e.target.value)}
          inputProps={{ "aria-label": "Search reports" }}
          InputProps={{
            startAdornment: <SearchOutlinedIcon aria-hidden="true" sx={{ color: muted, mr: "6px", fontSize: "18px" }} />,
          }}
          sx={{
            width: { xs: "100%", sm: 340 },
            "& .MuiOutlinedInput-root": filterField,
          }}
        />
        {/* announced politely whenever a search or filter changes the result */}
        <Typography role="status" aria-live="polite" aria-atomic="true" color={muted} fontSize="12.5px" sx={{ whiteSpace: "nowrap", ml: { sm: "auto" }, ...NUMERIC }}>
          Showing {filtered.length} of {counts[activeTab] ?? counts.all}
        </Typography>
      </Box>

      {/* ----------------------------------------------------------------
          REPORT CARDS
          ---------------------------------------------------------------- */}
      <Box display="flex" flexDirection="column" gap="12px">
        {filtered.length === 0 ? (
          <Box
            py="60px" px="20px" display="flex" flexDirection="column" alignItems="center" textAlign="center"
            backgroundColor={colors.primary[400]} sx={{ borderRadius: "8px", border: `1px solid ${ui.line}` }}
          >
            <AssignmentOutlinedIcon sx={{ fontSize: 40, color: colors.grey[500] }} aria-hidden="true" />
            <Typography color={colors.grey[200]} fontSize="15px" fontWeight={600} mt="10px" sx={{ wordBreak: "break-word" }}>
              {search.trim() ? `No reports match "${search.trim()}"` : "No reports match your filters"}
            </Typography>
            <Button size="small" variant="outlined" onClick={clearFilters} sx={{ ...btnNeutral(colors, ui), mt: "14px" }}>
              Clear filters
            </Button>
          </Box>
        ) : (
          filtered.map((report) => {
            const ss = statusStyles(report.status, colors);
            const refs = [["Invoice", report.invoiceNumber], ["PO", report.poNumber], ["Waybill", report.waybillNumber]].filter(([, v]) => v);
            const files = report.attachments || [];
            const isPending = report.status === "pending";
            return (
              <Box
                key={report.id}
                id={`report-${report.id}`}
                component="article"
                aria-label={`Report ${displayId(report)} for ${report.client?.companyName ?? "unknown client"}, status ${report.status}`}
                backgroundColor={colors.primary[400]}
                overflow="hidden"
                sx={{
                  borderRadius: "8px", border: `1px solid ${ui.line}`, borderLeft: `4px solid ${ss.border}`,
                  transition: "border-color .15s ease",
                  "&:hover": { borderColor: ui.lineStrong, borderLeftColor: ss.border },
                  ...calm,
                }}
              >
                <Box sx={{ p: { xs: "16px", sm: "18px 22px" } }}>
                  {/* header: who and what, with the status tags */}
                  <Box display="flex" justifyContent="space-between" alignItems="flex-start" gap="10px 16px" flexWrap="wrap">
                    <Box minWidth={0} flex="1 1 260px">
                      <Typography
                        component="h3" color={colors.greenAccent[400]} fontWeight="700" fontSize="16px" lineHeight={1.35}
                        sx={{ wordBreak: "break-word" }}
                      >
                        {report.client?.companyName}{report.lineNumber ? ` · Line ${report.lineNumber}` : ""}
                      </Typography>
                      <Typography color={muted} fontSize="12.5px" mt="4px" sx={{ wordBreak: "break-word", ...NUMERIC }}>
                        {displayId(report)} · Filed by {report.user?.firstName} {report.user?.surname} · {formatDate(report.createdAt)}
                      </Typography>
                    </Box>
                    <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap justifyContent={{ sm: "flex-end" }}>
                      <Tag
                        icon={getStatusIcon(report.status, statusIconMap)}
                        label={report.status}
                        bg={ss.bg} color={ss.text}
                      />
                      {report.archived && (
                        <Tag
                          icon={<ArchiveOutlinedIcon sx={{ fontSize: 14 }} />}
                          label="Archived · read-only"
                          bg={ui.wash} color={muted} border={ui.lineStrong}
                        />
                      )}
                    </Stack>
                  </Box>

                  {/* body */}
                  <Typography
                    color={colors.grey[200]} fontSize="13.5px" lineHeight={1.65} mt="12px"
                    sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word", maxWidth: "78ch" }}
                  >
                    {report.reportDetails}
                  </Typography>

                  {/* optional reference numbers: shown only when filled in */}
                  {refs.length > 0 && (
                    <Box
                      component="dl" display="grid" gap="14px 20px" m={0} mt="16px"
                      gridTemplateColumns="repeat(auto-fit, minmax(150px, 1fr))"
                    >
                      {refs.map(([label, v]) => (
                        <Meta key={label} label={label} colors={colors}>{v}</Meta>
                      ))}
                    </Box>
                  )}

                  {report.resubmissionOf && (
                    <Typography color={muted} fontSize="12.5px" mt="12px">
                      Resubmission of rejected report #{report.resubmissionOf}
                    </Typography>
                  )}

                  {/* attachments: one button per file, with its name. Users who can download get a
                      working button; everyone else sees a disabled one (same lock pattern as delete).
                      Reports created before this feature have no `attachments`, hence `|| []`. */}
                  {files.length > 0 && (
                    <Box mt="16px">
                      <Typography fontSize="12px" fontWeight={500} color={muted} mb="6px">
                        Attachments ({files.length})
                      </Typography>
                      <Box display="flex" alignItems="center" flexWrap="wrap" gap="8px">
                        {files.map((file, i) => {
                          const Icon = fileIcon(file.name);
                          const label = (
                            <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: { xs: 180, sm: 260 } }}>
                              {file.name}
                            </Box>
                          );
                          return canDownload ? (
                            <Tooltip key={i} title={`Download: ${file.name}`}>
                              <Button
                                size="small" variant="outlined"
                                startIcon={<Icon sx={{ fontSize: "18px" }} />}
                                aria-label={`Download ${file.name}`}
                                onClick={() => handleFileClick(file, report.id)}
                                sx={{ ...btnNeutral(colors, ui), fontWeight: 500, minHeight: { xs: 40, sm: 32 }, maxWidth: "100%" }}
                              >
                                {label}
                              </Button>
                            </Tooltip>
                          ) : (
                            <Tooltip key={i} title={`${file.name} (you cannot download this file)`}>
                              {/* <span> needed: MUI tooltips don't fire on disabled buttons */}
                              <span>
                                <Button
                                  size="small" variant="outlined" disabled
                                  startIcon={<Icon sx={{ fontSize: "18px" }} />}
                                  aria-label={`${file.name} (you cannot download this file)`}
                                  sx={{ ...btnNeutral(colors, ui), fontWeight: 500, minHeight: { xs: 40, sm: 32 }, maxWidth: "100%" }}
                                >
                                  {label}
                                </Button>
                              </span>
                            </Tooltip>
                          );
                        })}
                      </Box>
                    </Box>
                  )}

                  {/* rejection reason */}
                  {report.status === "rejected" && report.rejectionReason && (
                    <Box
                      p="10px 14px" mt="16px"
                      backgroundColor={colors.redAccent[900]}
                      sx={{ borderRadius: "6px", borderLeft: `3px solid ${colors.redAccent[500]}` }}
                    >
                      <Typography color={colors.redAccent[300]} fontSize="12.5px" fontWeight={700}>
                        Rejection reason
                      </Typography>
                      <Typography color={colors.redAccent[200]} fontSize="13px" mt="2px" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                        {report.rejectionReason}
                      </Typography>
                    </Box>
                  )}

                  {/* Legal hold and two-person permanent deletion: Super Admin, archived reports only.
                      Kept apart from the everyday actions below. */}
                  {canDelete && report.archived && (
                    <Box mt="16px" pt="14px" sx={{ borderTop: `1px solid ${ui.line}` }}>
                      <Typography fontSize="12px" fontWeight={500} color={muted} mb="8px">Retention</Typography>
                      <Box display="flex" flexWrap="wrap" alignItems="center" gap="10px">
                        {report.legalHold?.active ? (
                          <Button size="small" variant="outlined" startIcon={<GavelOutlinedIcon />}
                            onClick={() => handleReleaseHold(report)}
                            sx={btnDanger(colors)}>
                            Legal hold: release
                          </Button>
                        ) : (
                          <Button size="small" variant="outlined" startIcon={<GavelOutlinedIcon />}
                            onClick={() => openReasonDialog("hold", report)}
                            sx={btnNeutral(colors, ui)}>
                            Place legal hold
                          </Button>
                        )}
                        {report.deletion?.status === "requested" ? (
                          <>
                            <Typography color={muted} fontSize="12.5px" sx={{ wordBreak: "break-word", flex: "1 1 220px" }}>
                              Deletion requested{isDeletionRequester(report) ? " by you" : ""}: {report.deletion.reason}
                            </Typography>
                            <Tooltip title={isDeletionRequester(report) ? "A different Super Admin must approve" : ""}>
                              <span>
                                <Button size="small" variant="contained" color="error"
                                  disabled={isDeletionRequester(report) || report.legalHold?.active}
                                  onClick={() => handleApproveDeletion(report)}
                                  sx={btnBase}>
                                  Approve deletion
                                </Button>
                              </span>
                            </Tooltip>
                            <Button size="small" onClick={() => handleCancelDeletion(report)}
                              sx={btnQuiet(colors, ui)}>
                              Cancel request
                            </Button>
                          </>
                        ) : (
                          <Button size="small" variant="outlined" startIcon={<DeleteOutlineOutlinedIcon />}
                            disabled={!!report.legalHold?.active}
                            onClick={() => openReasonDialog("deletion", report)}
                            sx={{ ...btnDanger(colors), ml: { sm: "auto !important" } }}>
                            Request permanent deletion
                          </Button>
                        )}
                      </Box>
                    </Box>
                  )}

                  {/* actions: review steps first, then secondary, with details and archive to the side.
                      openRejectDialog and handleApprove are gated via the access-denied dialog for non-admins. */}
                  <Stack
                    direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center"
                    sx={{ mt: "16px", pt: "14px", borderTop: `1px solid ${ui.line}` }}
                  >
                    {isPending && (
                      <>
                        {/* Approve: Super Admin only, never on your own report.
                            Locked (not hidden) for everyone else, like Reject/Delete. */}
                        <Tooltip title={canApprove(report) ? "" : "Only a Super Admin other than the submitter can approve"}>
                          <span>
                            <Button
                              size="small" variant="contained"
                              disabled={!canApprove(report)}
                              startIcon={canApprove(report) ? <CheckCircleOutlineIcon /> : <LockOutlinedIcon />}
                              onClick={() => handleApprove(report)}
                              sx={btnPositive(colors)}
                            >
                              Approve
                            </Button>
                          </span>
                        </Tooltip>
                        <Tooltip title={canReject(report) ? "" : "You cannot reject this report"}>
                          <span>
                            <Button
                              size="small" variant="outlined"
                              disabled={!canReject(report)}
                              startIcon={canReject(report) ? <CancelOutlinedIcon /> : <LockOutlinedIcon />}
                              onClick={() => openRejectDialog(report)}
                              sx={btnDanger(colors)}
                            >
                              Reject
                            </Button>
                          </span>
                        </Tooltip>
                        {canEdit(report) && (
                          <Button
                            size="small" variant="outlined"
                            startIcon={<EditOutlinedIcon />}
                            onClick={() => openRevisionDialog("edit", report)}
                            sx={btnNeutral(colors, ui)}
                          >
                            Correct
                          </Button>
                        )}
                        {canWithdraw(report) && (
                          <Button
                            size="small" variant="outlined"
                            startIcon={<UndoOutlinedIcon />}
                            onClick={() => handleWithdraw(report)}
                            sx={btnNeutral(colors, ui)}
                          >
                            Withdraw
                          </Button>
                        )}
                      </>
                    )}
                    {canResubmit(report) && (
                      <Button
                        size="small" variant="outlined"
                        startIcon={<ReplayOutlinedIcon />}
                        onClick={() => openRevisionDialog("resubmit", report)}
                        sx={btnNeutral(colors, ui)}
                      >
                        Resubmit as new report
                      </Button>
                    )}
                    <Button
                      size="small" startIcon={<VisibilityOutlinedIcon />}
                      onClick={() => openDetails(report)}
                      aria-label={`View details of report ${displayId(report)}`}
                      sx={btnGhost(colors, ui)}
                    >
                      Details
                    </Button>
                    {canArchive(report) && (
                      <Button
                        size="small" startIcon={<ArchiveOutlinedIcon />}
                        onClick={() => handleArchive(report)}
                        aria-label={`Archive report ${displayId(report)}`}
                        sx={btnQuiet(colors, ui)}
                      >
                        Archive
                      </Button>
                    )}
                  </Stack>
                </Box>
              </Box>
            );
          })
        )}
      </Box>

      {/* Reports load a page at a time (NFSR-REP-005); this fetches the next page. */}
      {hasMore && filtered.length > 0 && (
        <Box display="flex" justifyContent="center" mt="16px">
          <Button
            onClick={loadMore} disabled={loadingMore} variant="outlined" size="small"
            startIcon={loadingMore ? <CircularProgress size={14} color="inherit" /> : null}
            sx={{ ...btnNeutral(colors, ui), px: "24px" }}
          >
            {loadingMore ? "Loading…" : "Load more reports"}
          </Button>
        </Box>
      )}

      {/* ----------------------------------------------------------------
          REJECTION REASON DIALOG
          ---------------------------------------------------------------- */}
      <Dialog
        open={rejectDialog.open}
        onClose={closeRejectDialog}
        maxWidth="xs" fullWidth
        PaperProps={{ sx: paperSx }}
      >
        <DialogTitle sx={titleSx}>
          <CancelOutlinedIcon sx={{ color: colors.redAccent[400] }} />
          Reject Report
        </DialogTitle>
        <DialogContent sx={contentSx}>
          <Typography color={muted} fontSize="13px" mb="16px" lineHeight={1.55}>
            A reason is required. It is saved on the report and sent to the person who submitted it.
          </Typography>
          <TextField
            fullWidth variant="filled" label="Reason (required)"
            multiline rows={3} required autoFocus
            inputProps={{ maxLength: REASON_MAX_LENGTH }}
            value={rejectDialog.reason}
            onChange={(e) => setRejectReason(e.target.value)}
            error={!!rejectDialog.error}
            helperText={rejectDialog.error || " "}
          />
        </DialogContent>
        <DialogActions sx={actionsSx}>
          <Button size="small" onClick={closeRejectDialog} sx={btnQuiet(colors, ui)}>
            Cancel
          </Button>
          <Button
            size="small" variant="contained"
            onClick={handleReject}
            disabled={!rejectDialog.reason.trim()}
            sx={{
              ...btnBase, px: "20px", backgroundColor: colors.redAccent[700], color: colors.redAccent[100],
              "&:hover": { backgroundColor: colors.redAccent[600] },
              "&.Mui-disabled": { backgroundColor: colors.grey[700], color: colors.grey[300] },
            }}
          >
            Confirm Reject
          </Button>
        </DialogActions>
      </Dialog>

      {/* ── correct a Pending report / resubmit a Rejected one (FSR-REP-012) ── */}
      <Dialog open={revisionDialog.open} onClose={closeRevisionDialog} maxWidth="sm" fullWidth
        PaperProps={{ sx: paperSx }}>
        <DialogTitle sx={titleSx}>
          {revisionDialog.mode === "edit" ? <EditOutlinedIcon sx={{ color: link }} /> : <ReplayOutlinedIcon sx={{ color: link }} />}
          {revisionDialog.mode === "edit" ? "Correct report" : "Resubmit rejected report"}
        </DialogTitle>
        <DialogContent sx={contentSx}>
          <Typography color={muted} fontSize="13px" mb="16px" lineHeight={1.55}>
            {revisionDialog.mode === "edit"
              ? "The values you replace are kept in the report's history, and any review is made on the corrected version only."
              : "A new report is created and linked to the rejected one, which stays unchanged. Its attachments are copied over."}
          </Typography>
          <Box display="grid" gridTemplateColumns={{ xs: "1fr", sm: "repeat(2, 1fr)" }} gap="14px">
            <TextField
              variant="filled" label="Report Details" multiline rows={3} fullWidth sx={span2}
              value={revisionDialog.form.reportDetails}
              onChange={(e) => setRevisionField("reportDetails", e.target.value)}
            />
            <TextField
              select variant="filled" label="Client" fullWidth SelectProps={selectProps}
              value={revisionDialog.form.clientId}
              onChange={(e) => setRevisionField("clientId", e.target.value)}
            >
              {clients.length === 0 && (<MenuItem disabled value="">No clients available</MenuItem>)}
              {clients.map((c) => (<MenuItem key={c.id} value={c.id}>{c.companyName}</MenuItem>))}
            </TextField>
            {REF_FIELDS.map(({ name, label }) => (
              <TextField
                key={name} variant="filled" label={`${label} (optional)`} fullWidth
                value={revisionDialog.form[name]}
                onChange={(e) => setRevisionField(name, e.target.value)}
                inputProps={{ maxLength: REF_MAX_LENGTH + 50 }}
                error={revisionDialog.form[name].trim().length > REF_MAX_LENGTH}
              />
            ))}
          </Box>
          {revisionDialog.error && <Alert severity="error" sx={{ mt: "16px", fontSize: "13px", py: "2px" }}>{revisionDialog.error}</Alert>}
        </DialogContent>
        <DialogActions sx={actionsSx}>
          <Button size="small" onClick={closeRevisionDialog} sx={btnQuiet(colors, ui)}>Cancel</Button>
          <Button size="small" variant="contained" color="secondary" disabled={revisionDialog.saving}
            startIcon={revisionDialog.saving ? <CircularProgress size={14} color="inherit" /> : null}
            onClick={() => submitRevision(false)} sx={{ ...btnBase, px: "20px" }}>
            {revisionDialog.mode === "edit" ? "Save correction" : "Resubmit"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* ── duplicate reference warning (FSR-REP-013): confirm to save anyway ── */}
      <Dialog open={duplicateDialog.open} onClose={closeDuplicateDialog} maxWidth="xs" fullWidth PaperProps={{ sx: paperSx }}>
        <DialogTitle sx={titleSx}>
          <ErrorOutlineIcon sx={{ color: link }} />
          Possible duplicate
        </DialogTitle>
        <DialogContent sx={contentSx}>
          <DialogContentText sx={{ color: colors.grey[200], fontSize: "14px", lineHeight: 1.6 }}>{duplicateDialog.message}</DialogContentText>
        </DialogContent>
        <DialogActions sx={actionsSx}>
          <Button size="small" onClick={closeDuplicateDialog} sx={btnQuiet(colors, ui)}>Go back</Button>
          <Button size="small" variant="contained" color="secondary" onClick={confirmDuplicateDialog} sx={{ ...btnBase, px: "20px" }}>Save anyway</Button>
        </DialogActions>
      </Dialog>

      {/* ── reason dialog: legal hold / permanent deletion request ───────── */}
      <Dialog open={reasonDialog.open} onClose={closeReasonDialog} maxWidth="xs" fullWidth PaperProps={{ sx: paperSx }}>
        <DialogTitle sx={titleSx}>
          {reasonDialog.kind === "hold"
            ? <GavelOutlinedIcon sx={{ color: link }} />
            : <DeleteOutlineOutlinedIcon sx={{ color: colors.redAccent[400] }} />}
          {reasonDialog.kind === "hold" ? "Place legal hold" : "Request permanent deletion"}
        </DialogTitle>
        <DialogContent sx={contentSx}>
          <Typography color={muted} fontSize="13px" mb="16px" lineHeight={1.55}>
            {reasonDialog.kind === "hold"
              ? "While a legal hold is active the report cannot be permanently deleted."
              : "The report and its files are only deleted if a different Super Admin approves, the retention period has passed and no legal hold applies."}
          </Typography>
          <TextField
            fullWidth variant="filled" label="Reason (required)" multiline rows={3} required autoFocus
            inputProps={{ maxLength: REASON_MAX_LENGTH }}
            value={reasonDialog.reason} onChange={(e) => setReasonText(e.target.value)}
            error={!!reasonDialog.error} helperText={reasonDialog.error || " "}
          />
        </DialogContent>
        <DialogActions sx={actionsSx}>
          <Button size="small" onClick={closeReasonDialog} sx={btnQuiet(colors, ui)}>Cancel</Button>
          <Button size="small" variant="contained" color={reasonDialog.kind === "hold" ? "primary" : "error"}
            disabled={!reasonDialog.reason.trim()} onClick={submitReasonDialog} sx={{ ...btnBase, px: "20px" }}>
            {reasonDialog.kind === "hold" ? "Place hold" : "Request deletion"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* ── report details dialog (FSR-REP-009) ───────────────────────────── */}
      <Dialog open={detailsDialog.open} onClose={closeDetails} maxWidth="sm" fullWidth
        PaperProps={{ sx: paperSx }}>
        <DialogTitle sx={titleSx}>
          <VisibilityOutlinedIcon sx={{ color: link }} />
          Report details
        </DialogTitle>
        <DialogContent sx={contentSx}>
          {detailsDialog.loading && (
            <Box display="flex" alignItems="center" gap="10px" py="16px" justifyContent="center" role="status">
              <CircularProgress size={20} color="secondary" aria-hidden="true" />
              <Typography color={muted} fontSize="13px">Loading…</Typography>
            </Box>
          )}
          {detailsDialog.error && <Alert severity="error" sx={{ fontSize: "13px" }}>{detailsDialog.error}</Alert>}
          {detailsDialog.report && (() => {
            const r = detailsDialog.report;
            const reviewed = [...(r.reviews || [])].reverse().find((v) => !v.invalidated);
            const person = (u) => (u ? `${u.firstName ?? ""} ${u.surname ?? ""}`.trim() : "");
            // A missing optional value is shown as an empty dash, never as an error.
            const rows = [
              ["Client", r.client?.companyName],
              ["Status", r.archived ? `${r.status} (archived, read-only)` : r.status],
              ["Submitted by", person(r.user)],
              ["Submitted", r.createdAt ? formatDate(r.createdAt) : ""],
              ["Last updated", r.updatedAt ? formatDate(r.updatedAt) : ""],
              ["Reviewed", reviewed?.reviewedAt ? `${formatDate(reviewed.reviewedAt)}${person(reviewed.reviewer) ? ` by ${person(reviewed.reviewer)}` : ""}` : ""],
              ["Archived", r.archivedAt ? formatDate(r.archivedAt) : ""],
              ["Line number", r.lineNumber],
              ["Invoice number", r.invoiceNumber],
              ["PO number", r.poNumber],
              ["Waybill number", r.waybillNumber],
            ];
            const sectionLabel = { fontSize: "13px", fontWeight: 700, color: colors.grey[100], mb: "6px" };
            return (
              <Box>
                <Box component="dl" m={0} display="grid" gridTemplateColumns={{ xs: "96px 1fr", sm: "130px 1fr" }} gap="8px 12px">
                  {rows.map(([label, value]) => (
                    <Box key={label} display="contents">
                      <Typography component="dt" color={muted} fontSize="12.5px" sx={{ m: 0 }}>{label}</Typography>
                      <Typography component="dd" color={colors.grey[100]} fontSize="13px" sx={{ m: 0, wordBreak: "break-word", textTransform: label === "Status" ? "capitalize" : "none", ...NUMERIC }}>
                        {value || "N/A"}
                      </Typography>
                    </Box>
                  ))}
                </Box>
                <Divider sx={{ borderColor: ui.line, my: "16px" }} />
                <Typography sx={sectionLabel}>Details</Typography>
                <Typography color={colors.grey[200]} fontSize="13.5px" lineHeight={1.65} sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{r.reportDetails}</Typography>
                {r.status === "rejected" && r.rejectionReason && (
                  <Box p="10px 14px" mt="16px" backgroundColor={colors.redAccent[900]} sx={{ borderRadius: "6px", borderLeft: `3px solid ${colors.redAccent[500]}` }}>
                    <Typography color={colors.redAccent[300]} fontSize="12.5px" fontWeight={700}>Rejection reason</Typography>
                    <Typography color={colors.redAccent[200]} fontSize="13px" mt="2px" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{r.rejectionReason}</Typography>
                  </Box>
                )}
                {r.resubmissionOf && (
                  <Typography color={muted} fontSize="12.5px" mt="12px">Resubmission of rejected report #{r.resubmissionOf}</Typography>
                )}
                {r.status === "withdrawn" && r.withdrawal?.at && (
                  <Typography color={muted} fontSize="12.5px" mt="12px" sx={{ wordBreak: "break-word" }}>
                    Withdrawn {formatDate(r.withdrawal.at)}{r.withdrawal.reason ? `: ${r.withdrawal.reason}` : ""}
                  </Typography>
                )}
                {(r.revisions || []).length > 0 && (
                  <Box mt="16px">
                    <Typography sx={sectionLabel}>Earlier versions (before corrections)</Typography>
                    <Stack spacing="8px">
                      {[...r.revisions].reverse().map((v) => (
                        <Box key={v.version} p="10px 14px" backgroundColor={ui.wash} sx={{ borderRadius: "6px", border: `1px solid ${ui.line}` }}>
                          <Typography color={muted} fontSize="12px" sx={NUMERIC}>Version {v.version} · replaced {formatDate(v.changedAt)}</Typography>
                          <Typography color={colors.grey[200]} fontSize="13px" mt="2px" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{v.reportDetails}</Typography>
                          <Typography color={muted} fontSize="12px" mt="4px" sx={{ wordBreak: "break-word" }}>
                            {[["Line", v.lineNumber], ["Invoice", v.invoiceNumber], ["PO", v.poNumber], ["Waybill", v.waybillNumber]]
                              .map(([l, x]) => `${l}: ${x || "N/A"}`).join(" · ")}
                          </Typography>
                        </Box>
                      ))}
                    </Stack>
                  </Box>
                )}
                <Divider sx={{ borderColor: ui.line, my: "16px" }} />
                <Typography sx={sectionLabel}>Attachments</Typography>
                {(r.attachments || []).length === 0 ? (
                  <Typography color={muted} fontSize="13px">None</Typography>
                ) : (
                  <Stack spacing="4px">
                    {(r.attachments).map((file) => {
                      const Icon = fileIcon(file.name);
                      return (
                        <Box key={file.storedName} display="flex" alignItems="center" gap="10px" flexWrap="wrap">
                          <Icon aria-hidden="true" sx={{ fontSize: "20px", color: link }} />
                          <Typography color={colors.grey[200]} fontSize="13px" sx={{ flex: "1 1 160px", minWidth: 0, wordBreak: "break-word" }}>{file.name}</Typography>
                          <Button size="small" startIcon={<DownloadOutlinedIcon />} disabled={!canDownload}
                            aria-label={`Download ${file.name}`}
                            onClick={() => handleFileClick(file, r.id)}
                            sx={btnGhost(colors, ui)}>
                            Download
                          </Button>
                        </Box>
                      );
                    })}
                  </Stack>
                )}
              </Box>
            );
          })()}
        </DialogContent>
        <DialogActions sx={actionsSx}><Button size="small" onClick={closeDetails} sx={btnQuiet(colors, ui)}>Close</Button></DialogActions>
      </Dialog>

      {/* ── download confirmation dialog ─────────────────────────────────── */}
      <Dialog
        open={downloadDialog.open}
        onClose={closeDownloadDialog}
        maxWidth="xs" fullWidth
        PaperProps={{ sx: paperSx }}
      >
        <DialogTitle sx={titleSx}>
          <DownloadOutlinedIcon sx={{ color: link }} />
          Download File
        </DialogTitle>
        <DialogContent sx={contentSx}>
          <DialogContentText sx={{ color: colors.grey[200], fontSize: "14px", lineHeight: 1.6, wordBreak: "break-word" }}>
            Download{" "}
            <Typography component="span" fontWeight={700} color={colors.greenAccent[300]}>
              {downloadDialog.file?.name}
            </Typography>
            ?
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={actionsSx}>
          <Button size="small" onClick={closeDownloadDialog} sx={btnQuiet(colors, ui)}>
            Cancel
          </Button>
          <Button
            size="small" variant="contained"
            startIcon={<DownloadOutlinedIcon />}
            onClick={handleDownloadConfirm}
            sx={{
              ...btnBase, px: "20px",
              backgroundColor: colors.blueAccent[700],
              color: colors.blueAccent[100],
              "&:hover": { backgroundColor: colors.blueAccent[600] },
            }}
          >
            Download
          </Button>
        </DialogActions>
      </Dialog>

      {/* ── access denied / error dialog ─────────────────────────────────── */}
      <Dialog open={errorDialog.open} onClose={closeErrorDialog} maxWidth="xs" fullWidth PaperProps={{ sx: paperSx }}>
        <DialogTitle sx={titleSx}>
          <ErrorOutlineIcon sx={{ color: colors.redAccent[400] }} />
          {errorDialog.title}
        </DialogTitle>
        <DialogContent sx={contentSx}>
          <DialogContentText sx={{ color: colors.grey[200], fontSize: "14px", lineHeight: 1.6 }}>
            {errorDialog.message}
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={actionsSx}>
          <Button onClick={closeErrorDialog} variant="contained" color="error" size="small" sx={{ ...btnBase, px: "24px" }}>
            OK
          </Button>
        </DialogActions>
      </Dialog>

      {/* ── confirm dialog (approve / archive / withdraw / delete decisions) ── */}
      <Dialog open={confirmDialog.open} onClose={closeConfirmDialog} maxWidth="xs" fullWidth PaperProps={{ sx: paperSx }}>
        <DialogTitle sx={titleSx}>
          {confirmDialog.confirmLabel
            ? <CheckCircleOutlineIcon sx={{ color: colors.greenAccent[400] }} />
            : <DeleteOutlineOutlinedIcon sx={{ color: colors.redAccent[400] }} />}
          {confirmDialog.title}
        </DialogTitle>
        <DialogContent sx={contentSx}>
          <DialogContentText sx={{ color: colors.grey[200], fontSize: "14px", lineHeight: 1.6 }}>
            {confirmDialog.message}
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={actionsSx}>
          <Button onClick={closeConfirmDialog} size="small" sx={btnQuiet(colors, ui)}>
            Cancel
          </Button>
          <Button onClick={submitConfirmDialog} variant="contained" color={confirmDialog.confirmColor || "error"} size="small" sx={{ ...btnBase, px: "20px" }}>
            {confirmDialog.confirmLabel || "Delete"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* ----------------------------------------------------------------
          TOAST
          ---------------------------------------------------------------- */}
      <Snackbar
        open={toast.open} autoHideDuration={3000}
        onClose={closeToast}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          severity={toast.severity} onClose={closeToast} closeText="Dismiss message"
          role={toast.severity === "error" ? "alert" : "status"}
          sx={{ fontSize: "13px" }}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default ReportsPage;