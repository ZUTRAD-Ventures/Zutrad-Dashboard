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
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
} from "@mui/material";
import { tokens } from "../../theme";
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

/* =========================================================================
   FILE ICON — picks an icon from the file extension.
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

/* =========================================================================
   STAT CARD — small presentational sub-component for the 4 stat tiles
   ========================================================================= */

const StatCard = ({ icon, label, value, accent, colors }) => (
  <Box
    display="flex" alignItems="center" gap="12px"
    px="18px" py="12px"
    backgroundColor={colors.primary[400]}
    borderRadius="6px"
    borderLeft={`3px solid ${accent}`}
    minWidth="150px"
  >
    <Box color={accent} display="flex">{icon}</Box>
    <Box>
      <Typography fontSize="20px" fontWeight="700" color={colors.grey[100]} lineHeight={1}>
        {value}
      </Typography>
      <Typography fontSize="11px" color={colors.grey[300]} mt="2px">{label}</Typography>
    </Box>
  </Box>
);

/* =========================================================================
   MAIN COMPONENT
   ========================================================================= */

const ReportsPage = () => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);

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

  return (
    <Box m="20px">
      <Header title="REPORTS" subtitle="Incident & Field Reports" />

      {/* ----------------------------------------------------------------
          STATS BAR
          ---------------------------------------------------------------- */}
      <Stack direction="row" spacing={2} mt="24px" flexWrap="wrap" gap="12px">
        <StatCard icon={<AssignmentOutlinedIcon />} label="Active Reports" value={counts.all} accent={colors.grey[400]} colors={colors} />
        <StatCard icon={<PendingOutlinedIcon />} label="Pending" value={counts.pending} accent={colors.blueAccent[400]} colors={colors} />
        <StatCard icon={<TaskAltOutlinedIcon />} label="Approved" value={counts.approved} accent={colors.greenAccent[400]} colors={colors} />
        <StatCard icon={<DoNotDisturbOutlinedIcon />} label="Rejected" value={counts.rejected} accent={counts.rejected > 0 ? colors.redAccent[400] : colors.grey[500]} colors={colors} />
        <StatCard icon={<UndoOutlinedIcon />} label="Withdrawn" value={counts.withdrawn} accent={colors.grey[500]} colors={colors} />
        <StatCard icon={<ArchiveOutlinedIcon />} label="Archived" value={counts.archived} accent={colors.grey[600]} colors={colors} />
      </Stack>

      {/* ----------------------------------------------------------------
          CREATE REPORT FORM (collapsible) — always visible to everyone.
          Header click uses openFormIfAuthorised so users without "reports"
          permission get the access-denied dialog rather than the form
          opening silently.
          ---------------------------------------------------------------- */}
      <Box mt="24px" mb="16px" backgroundColor={colors.primary[400]} borderRadius="6px" overflow="hidden">
        {/* A real button for the keyboard and screen readers: Tab to it, Enter or Space toggles. */}
        <Box
          role="button" tabIndex={0}
          aria-expanded={formOpen} aria-controls="create-report-form"
          display="flex" justifyContent="space-between" alignItems="center"
          p="12px 16px"
          sx={{ cursor: "pointer", "&:focus-visible": { outline: `2px solid ${colors.blueAccent[300]}`, outlineOffset: "-2px" } }}
          onClick={() => (formOpen ? setFormOpen(false) : openFormIfAuthorised())}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              formOpen ? setFormOpen(false) : openFormIfAuthorised();
            }
          }}
        >
          <Box display="flex" alignItems="center" gap="8px">
            <AddOutlinedIcon sx={{ color: canCreateReport ? colors.greenAccent[400] : colors.grey[300], fontSize: "18px" }} aria-hidden="true" />
            <Typography color={canCreateReport ? colors.grey[100] : colors.grey[500]} fontWeight="600" fontSize="14px">
              Create New Report
              {!canCreateReport && (
                <Typography component="span" fontSize="11px" color={colors.grey[300]} ml="8px">
                  (report submission access required)
                </Typography>
              )}
            </Typography>
          </Box>
          {/* decorative: the whole header is the button, so this must not be a second focus stop */}
          <Box component="span" aria-hidden="true" sx={{ display: "inline-flex", color: canCreateReport ? colors.greenAccent[400] : colors.grey[300] }}>
            {formOpen ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
          </Box>
        </Box>

        <Collapse in={formOpen} id="create-report-form">
          <Box p="16px" display="grid" gridTemplateColumns={{ xs: "1fr", sm: "repeat(2, 1fr)" }} gap="16px"
            borderTop={`1px solid ${colors.primary[300]}`}>
            <TextField
              variant="filled" label="Report Details" name="reportDetails"
              value={form.reportDetails} onChange={handleChange}
              multiline rows={3} fullWidth sx={{ gridColumn: { xs: "span 1", sm: "span 2" } }} required
              error={!!formError && !form.reportDetails}
              helperText={!!formError && !form.reportDetails ? "Report details are required." : undefined}
            />
            <TextField
              select variant="filled" label="Client" name="clientId"
              value={form.clientId} onChange={handleChange} fullWidth required
              error={!!formError && !form.clientId}
              helperText={!!formError && !form.clientId ? "Choose a client." : undefined}
            >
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
            <Box sx={{ gridColumn: { xs: "span 1", sm: "span 2" } }} display="flex" alignItems="center" gap="8px">
              {/* component="label" renders the Button as a <label>, so clicking
                  it opens the hidden <input type="file"> inside it. No ref needed
                  and no ugly native file input. */}
              <Button
                component="label"
                variant="outlined"
                startIcon={<AttachFileOutlinedIcon />}
                sx={{
                  height: "56px", flex: 1,
                  borderColor: colors.grey[600], color: colors.grey[300],
                  textTransform: "none", fontSize: "13px",
                  justifyContent: "flex-start", px: "14px",
                  "&:focus-within": { outline: `2px solid ${colors.blueAccent[300]}`, outlineOffset: "2px" },
                }}
              >
                {attachments.length > 0
                  ? `${attachments.length} file${attachments.length !== 1 ? "s" : ""} selected`
                  : `Attach Files (optional, up to ${MAX_FILES})`}
                {/* "multiple" allows several files at once; "hidden" hides the native input */}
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
                    size="small" aria-label="Clear all selected files"
                    onClick={() => setAttachments([])}
                    sx={{ color: colors.redAccent[400] }}
                  >
                    <DeleteOutlineOutlinedIcon sx={{ fontSize: "18px" }} />
                  </IconButton>
                </Tooltip>
              )}
            </Box>

            <Typography sx={{ gridColumn: { xs: "span 1", sm: "span 2" } }} fontSize="11px" color={colors.grey[300]} mt="-8px">
              {ALLOWED_FORMATS_TEXT} · max {MAX_FILE_SIZE_MB} MB per file · {MAX_TOTAL_SIZE_MB} MB in total. Files are scanned before they are made available.
            </Typography>

            {/* Chips show the chosen files so the user can confirm (or remove
                individual files) before submitting */}
            {attachments.length > 0 && (
              <Box sx={{ gridColumn: { xs: "span 1", sm: "span 2" }, display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {attachments.map((f, i) => (
                  <Chip
                    key={`${f.name}-${i}`}
                    label={f.name}
                    size="small" aria-label={`${f.name}. Press Delete to remove this file.`}
                    onDelete={() => removeAttachment(i)}
                    sx={{
                      backgroundColor: colors.blueAccent[800],
                      color: colors.blueAccent[200],
                      fontSize: "11px",
                    }}
                  />
                ))}
              </Box>
            )}

            {formError && (
              <Box sx={{ gridColumn: { xs: "span 1", sm: "span 2" } }}>
                <Alert severity="error" sx={{ fontSize: "12px", py: "2px" }}>{formError}</Alert>
              </Box>
            )}
            <Box sx={{ gridColumn: { xs: "span 1", sm: "span 2" } }} display="flex" justifyContent="flex-end" gap="10px">
              <Button
                size="small" variant="outlined"
                onClick={handleCancelForm}
                sx={{ borderColor: colors.grey[600], color: colors.grey[300], textTransform: "none" }}
              >
                Cancel
              </Button>
              <Button
                variant="contained" color="secondary" onClick={handleSubmit}
                sx={{ px: "28px", textTransform: "none" }}
              >
                Submit Report
              </Button>
            </Box>
          </Box>
        </Collapse>
      </Box>

      {/* ----------------------------------------------------------------
          TOOLBAR: status tabs + search + export
          Export button always visible; gated inside handleExport.
          ---------------------------------------------------------------- */}
      <Box display="flex" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap="12px" mb="16px">
        {/* status tabs */}
        <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap" role="group" aria-label="Filter reports by status">
          {STATUS_TABS.map((tab) => {
            const active = activeTab === tab;
            return (
              <Button
                key={tab}
                size="small" aria-pressed={active}
                onClick={() => setActiveTab(tab)}
                sx={{
                  textTransform: "capitalize",
                  fontSize: "12px",
                  px: "12px",
                  borderRadius: "4px",
                  backgroundColor: active ? colors.primary[500] : "transparent",
                  color: active ? getTabColor(tab, colors) : colors.grey[200],
                  borderBottom: active ? `2px solid ${getTabColor(tab, colors)}` : "2px solid transparent",
                  "&:hover": { backgroundColor: colors.primary[500] },
                }}
              >
                {tab} {tab !== "all" && `(${counts[tab]})`}
              </Button>
            );
          })}
        </Stack>

        <Stack direction="row" spacing={1.5} alignItems="center" useFlexGap flexWrap="wrap" sx={{ width: { xs: "100%", sm: "auto" } }}>
          <TextField
            variant="outlined" size="small"
            placeholder="Search client, details, numbers, engineer…"
            value={search} onChange={(e) => setSearch(e.target.value)}
            inputProps={{ "aria-label": "Search reports" }}
            InputProps={{
              startAdornment: <SearchOutlinedIcon aria-hidden="true" sx={{ color: colors.grey[300], mr: "6px", fontSize: "18px" }} />,
            }}
            sx={{
              width: { xs: "100%", sm: 250 },
              "& .MuiOutlinedInput-root": { backgroundColor: colors.primary[400], fontSize: "13px" },
            }}
          />
          {/* announced politely whenever a search or filter changes the result */}
          <Typography role="status" aria-live="polite" aria-atomic="true" color={colors.grey[300]} fontSize="12px" sx={{ whiteSpace: "nowrap" }}>
            Showing {filtered.length} of {counts[activeTab] ?? counts.all}
          </Typography>

          {/* Export — always visible; access-denied dialog fires for non-admins */}
          <Tooltip title={canExport ? "Export the current list to CSV" : "Export permission required"}>
            <span>
              <Button
                size="small" variant="outlined"
                startIcon={<FileDownloadOutlinedIcon />}
                onClick={handleExport}
                sx={{
                  borderColor: canExport ? colors.blueAccent[500] : colors.grey[700],
                  color: canExport ? colors.blueAccent[300] : colors.grey[300],
                  fontSize: "12px", textTransform: "none",
                  "&:hover": {
                    borderColor: canExport ? colors.blueAccent[300] : colors.grey[600],
                    backgroundColor: canExport ? colors.blueAccent[900] : "transparent",
                  },
                }}
              >
                Export CSV
              </Button>
            </span>
          </Tooltip>
        </Stack>
      </Box>

      {/* ----------------------------------------------------------------
          REPORT CARDS
          ---------------------------------------------------------------- */}
      <Box display="flex" flexDirection="column" gap="10px">
        {filtered.length === 0 ? (
          <Box py="60px" display="flex" flexDirection="column" alignItems="center"
            backgroundColor={colors.primary[400]} borderRadius="6px">
            <AssignmentOutlinedIcon sx={{ fontSize: 40, color: colors.grey[600] }} />
            <Typography color={colors.grey[300]} fontSize="14px" mt="10px">
              {search.trim() ? `No reports match "${search.trim()}"` : "No reports match your filters"}
            </Typography>
            <Button size="small" onClick={clearFilters}
              sx={{ mt: "8px", color: colors.blueAccent[300], fontSize: "12px", textTransform: "none" }}>
              Clear filters
            </Button>
          </Box>
        ) : (
          filtered.map((report) => {
            const ss = statusStyles(report.status, colors);
            return (
              <Box
                key={report.id}
                component="article"
                aria-label={`Report ${report.id} for ${report.client?.companyName ?? "unknown client"}, status ${report.status}`}
                backgroundColor={colors.primary[400]}
                borderRadius="6px"
                borderLeft={`4px solid ${ss.border}`}
                overflow="hidden"
                sx={{ transition: "box-shadow 0.15s", "&:hover": { boxShadow: `0 2px 12px ${colors.primary[200]}22` } }}
              >
                <Box p="16px 20px">
                  {/* header row */}
                  <Box display="flex" justifyContent="space-between" alignItems="flex-start" mb="10px">
                    <Box>
                      <Typography color={colors.greenAccent[400]} fontWeight="700" fontSize="15px">
                        {report.client?.companyName}{report.lineNumber ? ` — Line ${report.lineNumber}` : ""}
                      </Typography>
                      <Typography color={colors.grey[300]} fontSize="12px" mt="2px">
                        #{report.id} · Filed by {report.user?.firstName} {report.user?.surname} · {formatDate(report.createdAt)}
                      </Typography>
                    </Box>
                    <Box display="flex" alignItems="center" gap="8px">
                      <Chip
                        icon={getStatusIcon(report.status, statusIconMap)}
                        label={report.status}
                        size="small"
                        sx={{
                          backgroundColor: ss.bg,
                          color: ss.text,
                          fontWeight: "600",
                          textTransform: "capitalize",
                          fontSize: "11px",
                          "& .MuiChip-icon": { color: ss.text },
                        }}
                      />
                      {report.archived && (
                        <Chip
                          icon={<ArchiveOutlinedIcon sx={{ fontSize: 14 }} />}
                          label="Archived · read-only" size="small"
                          sx={{ backgroundColor: colors.grey[800], color: colors.grey[300], fontSize: "11px", "& .MuiChip-icon": { color: colors.grey[300] } }}
                        />
                      )}
                      <Tooltip title="View details">
                        <IconButton size="small" onClick={() => openDetails(report)} sx={{ color: colors.blueAccent[300] }}>
                          <VisibilityOutlinedIcon sx={{ fontSize: "16px" }} />
                        </IconButton>
                      </Tooltip>
                      {canArchive(report) && (
                        <Tooltip title="Archive report">
                          <IconButton size="small" onClick={() => handleArchive(report)} sx={{ color: colors.grey[300] }}>
                            <ArchiveOutlinedIcon sx={{ fontSize: "16px" }} />
                          </IconButton>
                        </Tooltip>
                      )}
                    </Box>
                  </Box>

                  <Divider sx={{ borderColor: colors.primary[300], mb: "10px" }} />

                  {/* optional reference numbers: shown only when filled in */}
                  {[["Invoice", report.invoiceNumber], ["PO", report.poNumber], ["Waybill", report.waybillNumber]]
                    .filter(([, v]) => v)
                    .length > 0 && (
                    <Typography color={colors.grey[300]} fontSize="12px" mb="8px">
                      {[["Invoice", report.invoiceNumber], ["PO", report.poNumber], ["Waybill", report.waybillNumber]]
                        .filter(([, v]) => v)
                        .map(([label, v]) => `${label}: ${v}`)
                        .join(" · ")}
                    </Typography>
                  )}

                  {/* body */}
                  <Typography color={colors.grey[200]} fontSize="13px" lineHeight={1.7} mb="12px">
                    {report.reportDetails}
                  </Typography>

                  {/* attachments — one icon per file. Admins can click to download;
                      everyone else sees a disabled icon (same lock pattern as delete).
                      Reports created before this feature have no `attachments`, hence `|| []`. */}
                  {(report.attachments || []).length > 0 && (
                    <Box display="flex" alignItems="center" flexWrap="wrap" gap="4px" mb="12px">
                      <AttachFileOutlinedIcon sx={{ fontSize: "14px", color: colors.grey[300] }} />
                      {report.attachments.map((file, i) => {
                        const Icon = fileIcon(file.name);
                        return canDownload ? (
                          <Tooltip key={i} title={`Download: ${file.name}`}>
                            <IconButton
                              size="small"
                              onClick={() => handleFileClick(file, report.id)}
                              sx={{
                                color: colors.blueAccent[300],
                                "&:hover": { color: colors.blueAccent[100] },
                              }}
                            >
                              <Icon sx={{ fontSize: "18px" }} />
                            </IconButton>
                          </Tooltip>
                        ) : (
                          <Tooltip key={i} title={`${file.name} (you cannot download this file)`}>
                            {/* <span> needed: MUI tooltips don't fire on disabled buttons */}
                            <span>
                              <IconButton size="small" disabled sx={{ color: colors.grey[600] }}>
                                <Icon sx={{ fontSize: "18px" }} />
                              </IconButton>
                            </span>
                          </Tooltip>
                        );
                      })}
                    </Box>
                  )}

                  {/* rejection reason */}
                  {report.status === "rejected" && report.rejectionReason && (
                    <Box
                      p="8px 12px" mb="10px"
                      backgroundColor={colors.redAccent[900]}
                      borderRadius="4px"
                      borderLeft={`3px solid ${colors.redAccent[500]}`}
                    >
                      <Typography color={colors.redAccent[300]} fontSize="12px" fontWeight={600}>
                        Rejection reason:
                      </Typography>
                      <Typography color={colors.redAccent[200]} fontSize="12px">
                        {report.rejectionReason}
                      </Typography>
                    </Box>
                  )}

                  {canResubmit(report) && (
                    <Box mb="10px">
                      <Button
                        size="small" variant="outlined"
                        startIcon={<ReplayOutlinedIcon />}
                        onClick={() => openRevisionDialog("resubmit", report)}
                        sx={{ borderColor: colors.blueAccent[500], color: colors.blueAccent[300], textTransform: "none", fontSize: "12px" }}
                      >
                        Resubmit as new report
                      </Button>
                    </Box>
                  )}
                  {report.resubmissionOf && (
                    <Typography color={colors.grey[300]} fontSize="12px" mb="8px">
                      Resubmission of rejected report #{report.resubmissionOf}
                    </Typography>
                  )}

                  {/* Legal hold and two-person permanent deletion: Super Admin, archived reports only */}
                  {canDelete && report.archived && (
                    <Box display="flex" flexWrap="wrap" alignItems="center" gap="10px" mb="4px">
                      {report.legalHold?.active ? (
                        <Button size="small" variant="outlined" startIcon={<GavelOutlinedIcon />}
                          onClick={() => handleReleaseHold(report)}
                          sx={{ borderColor: colors.redAccent[500], color: colors.redAccent[300], textTransform: "none", fontSize: "12px" }}>
                          Legal hold: release
                        </Button>
                      ) : (
                        <Button size="small" variant="outlined" startIcon={<GavelOutlinedIcon />}
                          onClick={() => openReasonDialog("hold", report)}
                          sx={{ borderColor: colors.grey[600], color: colors.grey[300], textTransform: "none", fontSize: "12px" }}>
                          Place legal hold
                        </Button>
                      )}
                      {report.deletion?.status === "requested" ? (
                        <>
                          <Typography color={colors.grey[300]} fontSize="12px">
                            Deletion requested{isDeletionRequester(report) ? " by you" : ""}: {report.deletion.reason}
                          </Typography>
                          <Tooltip title={isDeletionRequester(report) ? "A different Super Admin must approve" : ""}>
                            <span>
                              <Button size="small" variant="contained" color="error"
                                disabled={isDeletionRequester(report) || report.legalHold?.active}
                                onClick={() => handleApproveDeletion(report)}
                                sx={{ textTransform: "none", fontSize: "12px" }}>
                                Approve deletion
                              </Button>
                            </span>
                          </Tooltip>
                          <Button size="small" onClick={() => handleCancelDeletion(report)}
                            sx={{ color: colors.grey[300], textTransform: "none", fontSize: "12px" }}>
                            Cancel request
                          </Button>
                        </>
                      ) : (
                        <Button size="small" variant="outlined" startIcon={<DeleteOutlineOutlinedIcon />}
                          disabled={!!report.legalHold?.active}
                          onClick={() => openReasonDialog("deletion", report)}
                          sx={{ borderColor: colors.redAccent[600], color: colors.redAccent[300], textTransform: "none", fontSize: "12px" }}>
                          Request permanent deletion
                        </Button>
                      )}
                    </Box>
                  )}

                  {/* Approve/Reject — always visible on pending reports;
                      openRejectDialog and handleApprove are gated via the
                      access-denied dialog for non-admins */}
                  {report.status === "pending" && (
                    <Box display="flex" gap="10px">
                      {/* Approve: Super Admin only, never on your own report.
                          Locked (not hidden) for everyone else, like Reject/Delete. */}
                      <Tooltip title={canApprove(report) ? "" : "Only a Super Admin other than the submitter can approve"}>
                        <span>
                          <Button
                            size="small" variant="contained"
                            disabled={!canApprove(report)}
                            startIcon={canApprove(report) ? <CheckCircleOutlineIcon /> : <LockOutlinedIcon />}
                            onClick={() => handleApprove(report)}
                            sx={{
                              backgroundColor: colors.greenAccent[700],
                              color: colors.greenAccent[100],
                              textTransform: "none", fontSize: "12px",
                              "&:hover": { backgroundColor: colors.greenAccent[600] },
                              "&.Mui-disabled": { backgroundColor: colors.grey[700], color: colors.grey[300] },
                            }}
                          >
                            Approve
                          </Button>
                        </span>
                      </Tooltip>
                      <Tooltip title={canReject(report) ? "" : "You cannot reject this report"}>
                        <span>
                          <Button
                            size="small" variant="contained"
                            disabled={!canReject(report)}
                            startIcon={canReject(report) ? <CancelOutlinedIcon /> : <LockOutlinedIcon />}
                            onClick={() => openRejectDialog(report)}
                            sx={{
                              backgroundColor: colors.redAccent[700],
                              color: colors.redAccent[100],
                              textTransform: "none", fontSize: "12px",
                              "&:hover": { backgroundColor: colors.redAccent[600] },
                              "&.Mui-disabled": { backgroundColor: colors.grey[700], color: colors.grey[300] },
                            }}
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
                          sx={{ borderColor: colors.blueAccent[500], color: colors.blueAccent[300], textTransform: "none", fontSize: "12px" }}
                        >
                          Correct
                        </Button>
                      )}
                      {canWithdraw(report) && (
                        <Button
                          size="small" variant="outlined"
                          startIcon={<UndoOutlinedIcon />}
                          onClick={() => handleWithdraw(report)}
                          sx={{ borderColor: colors.grey[600], color: colors.grey[300], textTransform: "none", fontSize: "12px" }}
                        >
                          Withdraw
                        </Button>
                      )}
                    </Box>
                  )}
                </Box>
              </Box>
            );
          })
        )}
      </Box>

      {/* Reports load a page at a time (NFSR-REP-005); this fetches the next page. */}
      {hasMore && filtered.length > 0 && (
        <Box display="flex" justifyContent="center" mt="14px">
          <Button
            onClick={loadMore} disabled={loadingMore} variant="outlined" size="small"
            sx={{ borderColor: colors.blueAccent[500], color: colors.blueAccent[300], textTransform: "none", fontSize: "12px" }}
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
        PaperProps={{ sx: { backgroundColor: colors.primary[400], minWidth: { xs: 0, sm: 360 } } }}
      >
        <DialogTitle sx={{ color: colors.grey[100], fontSize: "15px", fontWeight: 700 }}>
          Reject Report
        </DialogTitle>
        <DialogContent>
          <Typography color={colors.grey[300]} fontSize="13px" mb="12px">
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
        <DialogActions sx={{ px: "24px", pb: "16px" }}>
          <Button
            size="small" onClick={closeRejectDialog}
            sx={{ color: colors.grey[300], textTransform: "none" }}
          >
            Cancel
          </Button>
          <Button
            size="small" variant="contained"
            onClick={handleReject}
            disabled={!rejectDialog.reason.trim()}
            sx={{ backgroundColor: colors.redAccent[700], color: colors.redAccent[100], textTransform: "none", "&:hover": { backgroundColor: colors.redAccent[600] } }}
          >
            Confirm Reject
          </Button>
        </DialogActions>
      </Dialog>

      {/* ----------------------------------------------------------------
          ACCESS DENIED / ERROR DIALOG
          ---------------------------------------------------------------- */}
      {/* ── correct a Pending report / resubmit a Rejected one (FSR-REP-012) ── */}
      <Dialog open={revisionDialog.open} onClose={closeRevisionDialog} maxWidth="sm" fullWidth
        PaperProps={{ sx: { backgroundColor: colors.primary[400] } }}>
        <DialogTitle sx={{ color: colors.grey[100], fontSize: "15px", fontWeight: 700 }}>
          {revisionDialog.mode === "edit" ? "Correct report" : "Resubmit rejected report"}
        </DialogTitle>
        <DialogContent>
          <Typography color={colors.grey[300]} fontSize="12px" mb="12px">
            {revisionDialog.mode === "edit"
              ? "The values you replace are kept in the report's history, and any review is made on the corrected version only."
              : "A new report is created and linked to the rejected one, which stays unchanged. Its attachments are copied over."}
          </Typography>
          <Box display="grid" gridTemplateColumns={{ xs: "1fr", sm: "repeat(2, 1fr)" }} gap="12px">
            <TextField
              variant="filled" label="Report Details" multiline rows={3} fullWidth sx={{ gridColumn: { xs: "span 1", sm: "span 2" } }}
              value={revisionDialog.form.reportDetails}
              onChange={(e) => setRevisionField("reportDetails", e.target.value)}
            />
            <TextField
              select variant="filled" label="Client" fullWidth
              value={revisionDialog.form.clientId}
              onChange={(e) => setRevisionField("clientId", e.target.value)}
            >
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
          {revisionDialog.error && <Alert severity="error" sx={{ mt: "12px", fontSize: "12px", py: "2px" }}>{revisionDialog.error}</Alert>}
        </DialogContent>
        <DialogActions>
          <Button size="small" onClick={closeRevisionDialog}>Cancel</Button>
          <Button size="small" variant="contained" color="secondary" disabled={revisionDialog.saving}
            onClick={() => submitRevision(false)}>
            {revisionDialog.mode === "edit" ? "Save correction" : "Resubmit"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* ── duplicate reference warning (FSR-REP-013): confirm to save anyway ── */}
      <Dialog open={duplicateDialog.open} onClose={closeDuplicateDialog} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <ErrorOutlineIcon sx={{ color: colors.blueAccent[300] }} />
          Possible duplicate
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ color: colors.grey[300] }}>{duplicateDialog.message}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button size="small" onClick={closeDuplicateDialog}>Go back</Button>
          <Button size="small" variant="contained" color="secondary" onClick={confirmDuplicateDialog}>Save anyway</Button>
        </DialogActions>
      </Dialog>

      {/* ── reason dialog: legal hold / permanent deletion request ───────── */}
      <Dialog open={reasonDialog.open} onClose={closeReasonDialog} maxWidth="xs" fullWidth>
        <DialogTitle>{reasonDialog.kind === "hold" ? "Place legal hold" : "Request permanent deletion"}</DialogTitle>
        <DialogContent>
          <Typography color={colors.grey[300]} fontSize="13px" mb="12px">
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
        <DialogActions>
          <Button size="small" onClick={closeReasonDialog}>Cancel</Button>
          <Button size="small" variant="contained" color={reasonDialog.kind === "hold" ? "primary" : "error"}
            disabled={!reasonDialog.reason.trim()} onClick={submitReasonDialog}>
            {reasonDialog.kind === "hold" ? "Place hold" : "Request deletion"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* ── report details dialog (FSR-REP-009) ───────────────────────────── */}
      <Dialog open={detailsDialog.open} onClose={closeDetails} maxWidth="sm" fullWidth
        PaperProps={{ sx: { backgroundColor: colors.primary[400] } }}>
        <DialogTitle sx={{ color: colors.grey[100], fontSize: "15px", fontWeight: 700 }}>Report details</DialogTitle>
        <DialogContent>
          {detailsDialog.loading && <Typography color={colors.grey[300]} fontSize="13px">Loading…</Typography>}
          {detailsDialog.error && <Alert severity="error" sx={{ fontSize: "12px" }}>{detailsDialog.error}</Alert>}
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
            return (
              <Box>
                {rows.map(([label, value]) => (
                  <Box key={label} display="flex" gap="12px" py="4px">
                    <Typography color={colors.grey[300]} fontSize="12px" sx={{ width: { xs: 96, sm: 130 }, flexShrink: 0 }}>{label}</Typography>
                    <Typography color={colors.grey[100]} fontSize="13px" sx={{ textTransform: label === "Status" ? "capitalize" : "none" }}>
                      {value || "—"}
                    </Typography>
                  </Box>
                ))}
                <Divider sx={{ borderColor: colors.primary[300], my: "10px" }} />
                <Typography color={colors.grey[300]} fontSize="12px" mb="4px">Details</Typography>
                <Typography color={colors.grey[200]} fontSize="13px" lineHeight={1.7} sx={{ whiteSpace: "pre-wrap" }}>{r.reportDetails}</Typography>
                {r.status === "rejected" && r.rejectionReason && (
                  <Box p="8px 12px" mt="12px" backgroundColor={colors.redAccent[900]} borderRadius="4px" borderLeft={`3px solid ${colors.redAccent[500]}`}>
                    <Typography color={colors.redAccent[300]} fontSize="12px" fontWeight={600}>Rejection reason:</Typography>
                    <Typography color={colors.redAccent[200]} fontSize="12px">{r.rejectionReason}</Typography>
                  </Box>
                )}
                {r.resubmissionOf && (
                  <Typography color={colors.grey[300]} fontSize="12px" mt="12px">Resubmission of rejected report #{r.resubmissionOf}</Typography>
                )}
                {r.status === "withdrawn" && r.withdrawal?.at && (
                  <Typography color={colors.grey[300]} fontSize="12px" mt="12px">
                    Withdrawn {formatDate(r.withdrawal.at)}{r.withdrawal.reason ? `: ${r.withdrawal.reason}` : ""}
                  </Typography>
                )}
                {(r.revisions || []).length > 0 && (
                  <Box mt="12px">
                    <Typography color={colors.grey[300]} fontSize="12px" mb="4px">Earlier versions (before corrections)</Typography>
                    {[...r.revisions].reverse().map((v) => (
                      <Box key={v.version} p="6px 10px" mb="6px" backgroundColor={colors.primary[500]} borderRadius="4px">
                        <Typography color={colors.grey[300]} fontSize="11px">Version {v.version} · replaced {formatDate(v.changedAt)}</Typography>
                        <Typography color={colors.grey[300]} fontSize="12px" sx={{ whiteSpace: "pre-wrap" }}>{v.reportDetails}</Typography>
                        <Typography color={colors.grey[300]} fontSize="11px">
                          {[["Line", v.lineNumber], ["Invoice", v.invoiceNumber], ["PO", v.poNumber], ["Waybill", v.waybillNumber]]
                            .map(([l, x]) => `${l}: ${x || "—"}`).join(" · ")}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                )}
                <Divider sx={{ borderColor: colors.primary[300], my: "10px" }} />
                <Typography color={colors.grey[300]} fontSize="12px" mb="4px">Attachments</Typography>
                {(r.attachments || []).length === 0 ? (
                  <Typography color={colors.grey[300]} fontSize="13px">None</Typography>
                ) : (
                  (r.attachments).map((file) => {
                    const Icon = fileIcon(file.name);
                    return (
                      <Box key={file.storedName} display="flex" alignItems="center" gap="8px" py="2px">
                        <Icon sx={{ fontSize: "18px", color: colors.blueAccent[300] }} />
                        <Typography color={colors.grey[200]} fontSize="13px" sx={{ flex: 1 }}>{file.name}</Typography>
                        <Button size="small" startIcon={<DownloadOutlinedIcon />} disabled={!canDownload}
                          onClick={() => handleFileClick(file, r.id)}
                          sx={{ textTransform: "none", fontSize: "12px", color: colors.blueAccent[300] }}>
                          Download
                        </Button>
                      </Box>
                    );
                  })
                )}
              </Box>
            );
          })()}
        </DialogContent>
        <DialogActions><Button size="small" onClick={closeDetails}>Close</Button></DialogActions>
      </Dialog>

      {/* ── download confirmation dialog ─────────────────────────────────── */}
      <Dialog
        open={downloadDialog.open}
        onClose={closeDownloadDialog}
        PaperProps={{ sx: { backgroundColor: colors.primary[400], minWidth: { xs: 0, sm: 340 } } }}
      >
        <DialogTitle sx={{ display: "flex", alignItems: "center", gap: "10px", color: colors.grey[100], fontSize: "15px", fontWeight: 700 }}>
          <DownloadOutlinedIcon sx={{ color: colors.blueAccent[300] }} />
          Download File
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ color: colors.grey[300], fontSize: "13px" }}>
            Download{" "}
            <Typography component="span" fontWeight={700} color={colors.greenAccent[300]}>
              {downloadDialog.file?.name}
            </Typography>
            ?
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: "24px", pb: "16px", gap: "8px" }}>
          <Button
            size="small" onClick={closeDownloadDialog}
            sx={{ color: colors.grey[300], textTransform: "none" }}
          >
            Cancel
          </Button>
          <Button
            size="small" variant="contained"
            startIcon={<DownloadOutlinedIcon />}
            onClick={handleDownloadConfirm}
            sx={{
              backgroundColor: colors.blueAccent[700],
              color: colors.blueAccent[100],
              textTransform: "none",
              "&:hover": { backgroundColor: colors.blueAccent[600] },
            }}
          >
            Download
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={errorDialog.open} onClose={closeErrorDialog} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <ErrorOutlineIcon sx={{ color: colors.redAccent[400] }} />
          {errorDialog.title}
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ color: colors.grey[300] }}>
            {errorDialog.message}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeErrorDialog} variant="contained" color="error" size="small">
            OK
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={confirmDialog.open} onClose={closeConfirmDialog} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ display: "flex", alignItems: "center", gap: "10px" }}>
          {confirmDialog.confirmLabel
            ? <CheckCircleOutlineIcon sx={{ color: colors.greenAccent[400] }} />
            : <DeleteOutlineOutlinedIcon sx={{ color: colors.redAccent[400] }} />}
          {confirmDialog.title}
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ color: colors.grey[300] }}>
            {confirmDialog.message}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeConfirmDialog} size="small">
            Cancel
          </Button>
          <Button onClick={submitConfirmDialog} variant="contained" color={confirmDialog.confirmColor || "error"} size="small">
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
        <Alert severity={toast.severity} onClose={closeToast} sx={{ fontSize: "13px" }}>
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default ReportsPage;