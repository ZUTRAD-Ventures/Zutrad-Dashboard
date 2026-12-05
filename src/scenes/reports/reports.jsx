import {
  Box,
  Typography,
  Button,
  ButtonBase,
  TextField,
  MenuItem,
  IconButton,
  Snackbar,
  Alert,
  Tooltip,
  Drawer,
  CircularProgress,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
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
import WarningAmberOutlinedIcon from "@mui/icons-material/WarningAmberOutlined";
import DownloadOutlinedIcon from "@mui/icons-material/DownloadOutlined";
import UploadFileOutlinedIcon from "@mui/icons-material/UploadFileOutlined";
import CloseIcon from "@mui/icons-material/Close";
import PictureAsPdfOutlinedIcon from "@mui/icons-material/PictureAsPdfOutlined";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import TableChartOutlinedIcon from "@mui/icons-material/TableChartOutlined";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import { useState } from "react";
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
  formatFileSize,
  useReportsPage,
} from "./reports.logic";
import {
  visuallyHidden,
  useReducedMotion,
  useReportTokens,
  buttonSx,
  StatusBadge,
  FileChip,
  ClampedText,
  ReportDialog,
  StatePanel,
  LoadErrorPanel,
  ListSkeleton,
  shortId,
} from "./reports.parts";
import { useDateFormat } from "../settings/dateFormat.logic";

/* =========================================================================
   Static UI maps. Status icons live in this UI file (not reports.logic) so the
   logic file never has to import icons or JSX.
   ========================================================================= */

const statusIconMap = {
  approved: <TaskAltOutlinedIcon />,
  rejected: <DoNotDisturbOutlinedIcon />,
  pending: <PendingOutlinedIcon />,
  withdrawn: <UndoOutlinedIcon />,
};

const fileIcon = (filename) => {
  const ext = (filename ?? "").split(".").pop()?.toLowerCase();
  if (ext === "pdf") return PictureAsPdfOutlinedIcon;
  if (ext === "doc" || ext === "docx") return DescriptionOutlinedIcon;
  if (ext === "xls" || ext === "xlsx") return TableChartOutlinedIcon;
  return InsertDriveFileOutlinedIcon; // fallback for any other type
};

const person = (u) => (u ? `${u.firstName ?? ""} ${u.surname ?? ""}`.trim() : "");

/* =========================================================================
   REPORT ROW — one report in the list. Status, date and id sit in a narrow
   left column; the narrative, files and actions read top to bottom beside it.
   ========================================================================= */

const ReportRow = ({ report, h, t, formatDate }) => {
  const { colors } = t;
  const titleId = `report-${report.id}-title`;
  const bodyId = `report-${report.id}-body`;
  const refs = [["Invoice", report.invoiceNumber], ["PO", report.poNumber], ["Waybill", report.waybillNumber]].filter(([, v]) => v);
  const files = report.attachments || []; // reports created before attachments existed have none
  const isPending = report.status === "pending";
  const filedBy = person(report.user);

  const canApprove = isPending && h.canApprove(report);
  const canReject = isPending && h.canReject(report);
  const hasOwnActions = h.canEdit(report) || h.canWithdraw(report) || h.canResubmit(report);
  const showFooter = isPending || hasOwnActions;
  const holdActive = !!report.legalHold?.active;
  const deletionRequested = report.deletion?.status === "requested";
  const requester = deletionRequested && h.isDeletionRequester(report);

  const help = { fontSize: 14, color: t.muted };

  return (
    <Box
      component="li"
      sx={{
        contentVisibility: "auto", containIntrinsicSize: "auto 190px", // large lists: skip rendering off-screen rows
        transition: "background-color 120ms ease-out",
        "&:not(:first-of-type)": { borderTop: `1px solid ${t.hairline}` },
        "&:hover": { backgroundColor: t.hover },
        "@media (prefers-reduced-motion: reduce)": { transition: "none" },
      }}
    >
      <Box
        component="article" aria-labelledby={titleId}
        sx={{
          display: "grid", gridTemplateColumns: { xs: "minmax(0,1fr)", md: "176px minmax(0,1fr)" },
          columnGap: 3, rowGap: 1.5, p: { xs: 2, sm: 2.5 },
        }}
      >
        {/* ── left: status, date, id ─────────────────────────────────── */}
        <Box sx={{ display: "flex", flexDirection: { xs: "row", md: "column" }, flexWrap: "wrap", alignItems: { xs: "center", md: "flex-start" }, gap: { xs: "6px 12px", md: 1 }, minWidth: 0 }}>
          <StatusBadge status={report.status} iconMap={statusIconMap} t={t} />
          {report.archived && (
            <StatusBadge status="archived" tone="archived" t={t}>
              <ArchiveOutlinedIcon /> Archived · read-only
            </StatusBadge>
          )}
          <Typography sx={{ fontSize: 14, color: t.body, fontVariantNumeric: "tabular-nums" }}>
            <Box component="span" sx={visuallyHidden}>Filed </Box>
            {formatDate(report.createdAt)}
          </Typography>
          <Typography
            title={String(report.id)}
            sx={{ fontSize: 13, color: t.muted, fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", overflowWrap: "anywhere" }}
          >
            #{shortId(report.id)}
          </Typography>
        </Box>

        {/* ── right: content ─────────────────────────────────────────── */}
        <Box sx={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 1.5 }}>
          <Box sx={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 1 }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography component="h3" id={titleId} sx={{ fontSize: 17, fontWeight: 700, lineHeight: 1.3, color: t.text, overflowWrap: "anywhere" }}>
                {report.client?.companyName ?? "Unknown client"}
                {report.lineNumber ? (
                  <Box component="span" sx={{ fontWeight: 400, color: t.muted }}> · Line {report.lineNumber}</Box>
                ) : null}
              </Typography>
              {filedBy && <Typography sx={{ fontSize: 14, color: t.muted, mt: 0.25 }}>Filed by {filedBy}</Typography>}
            </Box>
            <Box sx={{ display: "flex", gap: 0.5, flexShrink: 0, mt: "-4px", mr: "-8px" }}>
              <Button
                size="small" startIcon={<VisibilityOutlinedIcon />}
                aria-label={`View details for report ${shortId(report.id)}`}
                onClick={() => h.openDetails(report)}
                sx={{ ...buttonSx(t, "link"), "& .MuiButton-startIcon": { mr: { xs: 0, sm: "6px" } }, "& .label": { display: { xs: "none", sm: "inline" } } }}
              >
                <span className="label">Details</span>
              </Button>
              {h.canArchive(report) && (
                <Button
                  size="small" startIcon={<ArchiveOutlinedIcon />}
                  aria-label={`Archive report ${shortId(report.id)}`}
                  onClick={() => h.handleArchive(report)}
                  sx={{ ...buttonSx(t, "quiet"), "& .MuiButton-startIcon": { mr: { xs: 0, sm: "6px" } }, "& .label": { display: { xs: "none", sm: "inline" } } }}
                >
                  <span className="label">Archive</span>
                </Button>
              )}
            </Box>
          </Box>

          {refs.length > 0 && (
            <Box component="dl" sx={{ m: 0, display: "flex", flexWrap: "wrap", gap: "4px 20px" }}>
              {refs.map(([label, value]) => (
                <Box key={label} sx={{ display: "flex", gap: "6px", minWidth: 0 }}>
                  <Box component="dt" sx={{ fontSize: 14, color: t.muted }}>{label}</Box>
                  <Box component="dd" sx={{ m: 0, fontSize: 14, color: t.text, fontVariantNumeric: "tabular-nums", overflowWrap: "anywhere" }}>{value}</Box>
                </Box>
              ))}
            </Box>
          )}

          <ClampedText id={bodyId} text={report.reportDetails} t={t} />

          {/* Attachments: file names are visible, so nobody has to hover to learn what a file is. */}
          {files.length > 0 && (
            <Box role="group" aria-label={`Attachments (${files.length})`} sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1 }}>
              {files.map((file, i) => (
                <FileChip
                  key={`${file.storedName ?? file.name}-${i}`}
                  file={file} Icon={fileIcon(file.name)} t={t}
                  canDownload={h.canDownload}
                  onDownload={() => h.handleFileClick(file, report.id)}
                />
              ))}
            </Box>
          )}

          {report.status === "rejected" && report.rejectionReason && (
            <Box
              role="note"
              sx={{
                display: "flex", gap: 1.25, p: "10px 12px", borderRadius: "6px",
                backgroundColor: colors.redAccent[900], border: `1px solid ${alpha(colors.redAccent[500], 0.45)}`,
              }}
            >
              <ErrorOutlineIcon aria-hidden="true" sx={{ fontSize: 18, mt: "2px", color: colors.redAccent[300], flexShrink: 0 }} />
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontSize: 14, fontWeight: 700, color: colors.redAccent[300] }}>Rejection reason</Typography>
                <Typography sx={{ fontSize: 14, color: colors.redAccent[200], whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{report.rejectionReason}</Typography>
              </Box>
            </Box>
          )}

          {report.resubmissionOf && (
            <Typography sx={help}>Resubmission of rejected report #{shortId(report.resubmissionOf)}</Typography>
          )}

          {/* Legal hold and two-person permanent deletion: Super Admin, archived reports only. */}
          {h.canDelete && report.archived && (
            <Box sx={{ border: `1px solid ${t.hairline}`, borderRadius: "6px", p: 1.5, display: "flex", flexDirection: "column", gap: 1.25 }}>
              <Typography component="h4" sx={{ fontSize: 14, fontWeight: 700, color: t.text }}>Retention and legal hold</Typography>
              <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1 }}>
                {holdActive ? (
                  <>
                    <Button variant="outlined" startIcon={<GavelOutlinedIcon />} onClick={() => h.handleReleaseHold(report)} sx={buttonSx(t, "danger")}>
                      Release legal hold
                    </Button>
                    <Typography sx={help}>A legal hold is active, so this report cannot be permanently deleted.</Typography>
                  </>
                ) : (
                  <Button variant="outlined" startIcon={<GavelOutlinedIcon />} onClick={() => h.openReasonDialog("hold", report)} sx={buttonSx(t, "neutral")}>
                    Place legal hold
                  </Button>
                )}
              </Box>
              <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1 }}>
                {deletionRequested ? (
                  <>
                    <Typography sx={{ ...help, flexBasis: "100%", overflowWrap: "anywhere" }}>
                      Deletion requested{requester ? " by you" : ""}: {report.deletion.reason}
                    </Typography>
                    <Button
                      variant="contained" disableElevation startIcon={<DeleteOutlineOutlinedIcon />}
                      disabled={requester || holdActive}
                      onClick={() => h.handleApproveDeletion(report)}
                      sx={buttonSx(t, "dangerSolid")}
                    >
                      Approve deletion
                    </Button>
                    <Button onClick={() => h.handleCancelDeletion(report)} sx={buttonSx(t, "quiet")}>Cancel request</Button>
                    {requester && <Typography sx={help}>A different Super Admin must approve.</Typography>}
                  </>
                ) : (
                  <Button
                    variant="outlined" startIcon={<DeleteOutlineOutlinedIcon />}
                    disabled={holdActive}
                    onClick={() => h.openReasonDialog("deletion", report)}
                    sx={buttonSx(t, "danger")}
                  >
                    Request permanent deletion
                  </Button>
                )}
              </Box>
            </Box>
          )}

          {/* Actions. Review (Super Admin) on the left, the submitter's own actions on the right. */}
          {showFooter && (
            <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1, pt: 0.5 }}>
              {isPending && h.canModerate && (
                <>
                  {canApprove && (
                    <Button variant="contained" color="secondary" disableElevation startIcon={<CheckCircleOutlineIcon />} onClick={() => h.handleApprove(report)} sx={buttonSx(t)}>
                      Approve
                    </Button>
                  )}
                  {canReject && (
                    <Button variant="outlined" startIcon={<CancelOutlinedIcon />} onClick={() => h.openRejectDialog(report)} sx={buttonSx(t, "danger")}>
                      Reject
                    </Button>
                  )}
                  {!canApprove && !canReject && (
                    <Typography sx={{ ...help, display: "flex", alignItems: "center", gap: 0.75 }}>
                      <LockOutlinedIcon aria-hidden="true" sx={{ fontSize: 16 }} />
                      You filed this report, so a different Super Admin has to review it.
                    </Typography>
                  )}
                </>
              )}
              {isPending && !h.canModerate && <Typography sx={help}>Awaiting review by a Super Admin.</Typography>}

              {hasOwnActions && (
                <Box sx={{ ml: { sm: "auto" }, display: "flex", flexWrap: "wrap", gap: 1 }}>
                  {h.canEdit(report) && (
                    <Button variant="outlined" startIcon={<EditOutlinedIcon />} onClick={() => h.openRevisionDialog("edit", report)} sx={buttonSx(t, "neutral")}>
                      Correct
                    </Button>
                  )}
                  {h.canWithdraw(report) && (
                    <Button startIcon={<UndoOutlinedIcon />} onClick={() => h.handleWithdraw(report)} sx={buttonSx(t, "quiet")}>
                      Withdraw
                    </Button>
                  )}
                  {h.canResubmit(report) && (
                    <Button variant="outlined" startIcon={<ReplayOutlinedIcon />} onClick={() => h.openRevisionDialog("resubmit", report)} sx={buttonSx(t, "neutral")}>
                      Resubmit as new report
                    </Button>
                  )}
                </Box>
              )}
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  );
};

/* =========================================================================
   DETAILS BODY — read-only view of one report inside the details dialog
   ========================================================================= */

const SectionHeading = ({ children, t }) => (
  <Typography component="h3" sx={{ fontSize: 14, fontWeight: 700, color: t.text, mt: 2.5, mb: 1, pt: 2, borderTop: `1px solid ${t.hairline}` }}>
    {children}
  </Typography>
);

const DetailsBody = ({ dialog, t, formatDate, canDownload, onDownload }) => {
  const { colors } = t;
  if (dialog.loading) {
    return (
      <Box role="status" aria-live="polite" sx={{ py: 1 }}>
        <Typography sx={{ fontSize: 15, color: t.muted }}>Loading…</Typography>
      </Box>
    );
  }
  if (dialog.error) return <Alert severity="error" sx={{ fontSize: 14 }}>{dialog.error}</Alert>;
  if (!dialog.report) return null;

  const r = dialog.report;
  const reviewed = [...(r.reviews || [])].reverse().find((v) => !v.invalidated);
  // A missing optional value is shown as an empty dash, never as an error.
  const rows = [
    ["Client", r.client?.companyName],
    ["Status", <StatusBadge key="s" status={r.status} iconMap={statusIconMap} t={t}>{r.archived ? `${r.status} (archived, read-only)` : r.status}</StatusBadge>],
    ["Submitted by", person(r.user)],
    ["Submitted", r.createdAt ? formatDate(r.createdAt) : ""],
    ["Last updated", r.updatedAt ? formatDate(r.updatedAt) : ""],
    ["Reviewed", reviewed?.reviewedAt ? `${formatDate(reviewed.reviewedAt)}${person(reviewed.reviewer) ? ` by ${person(reviewed.reviewer)}` : ""}` : ""],
    ["Archived", r.archivedAt ? formatDate(r.archivedAt) : ""],
    ["Line number", r.lineNumber],
    ["Invoice number", r.invoiceNumber],
    ["PO number", r.poNumber],
    ["Waybill number", r.waybillNumber],
    ["Report ID", r.id],
  ];

  return (
    <Box>
      <Box component="dl" sx={{ m: 0, display: "grid", gridTemplateColumns: { xs: "104px minmax(0,1fr)", sm: "148px minmax(0,1fr)" }, columnGap: 2, rowGap: 1 }}>
        {rows.map(([label, value]) => (
          <Box key={label} sx={{ display: "contents" }}>
            <Box component="dt" sx={{ fontSize: 14, color: t.muted }}>{label}</Box>
            <Box component="dd" sx={{ m: 0, fontSize: 15, color: t.text, overflowWrap: "anywhere", fontVariantNumeric: "tabular-nums", ...(label === "Report ID" ? { fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", fontSize: 13.5 } : {}) }}>
              {value || "—"}
            </Box>
          </Box>
        ))}
      </Box>

      <SectionHeading t={t}>Details</SectionHeading>
      <Typography sx={{ fontSize: 15, lineHeight: 1.65, color: t.body, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{r.reportDetails}</Typography>

      {r.status === "rejected" && r.rejectionReason && (
        <Box role="note" sx={{ display: "flex", gap: 1.25, p: "10px 12px", mt: 2, borderRadius: "6px", backgroundColor: colors.redAccent[900], border: `1px solid ${alpha(colors.redAccent[500], 0.45)}` }}>
          <ErrorOutlineIcon aria-hidden="true" sx={{ fontSize: 18, mt: "2px", color: colors.redAccent[300], flexShrink: 0 }} />
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 14, fontWeight: 700, color: colors.redAccent[300] }}>Rejection reason</Typography>
            <Typography sx={{ fontSize: 14, color: colors.redAccent[200], whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{r.rejectionReason}</Typography>
          </Box>
        </Box>
      )}
      {r.resubmissionOf && (
        <Typography sx={{ fontSize: 14, color: t.muted, mt: 2 }}>Resubmission of rejected report #{shortId(r.resubmissionOf)}</Typography>
      )}
      {r.status === "withdrawn" && r.withdrawal?.at && (
        <Typography sx={{ fontSize: 14, color: t.muted, mt: 2 }}>
          Withdrawn {formatDate(r.withdrawal.at)}{r.withdrawal.reason ? `: ${r.withdrawal.reason}` : ""}
        </Typography>
      )}

      {(r.revisions || []).length > 0 && (
        <>
          <SectionHeading t={t}>Earlier versions (before corrections)</SectionHeading>
          <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: "column", gap: 1 }}>
            {[...r.revisions].reverse().map((v) => (
              <Box component="li" key={v.version} sx={{ p: "8px 12px", borderRadius: "6px", border: `1px solid ${t.hairline}` }}>
                <Typography sx={{ fontSize: 13.5, color: t.muted }}>Version {v.version} · replaced {formatDate(v.changedAt)}</Typography>
                <Typography sx={{ fontSize: 14, color: t.body, whiteSpace: "pre-wrap", overflowWrap: "anywhere", my: 0.5 }}>{v.reportDetails}</Typography>
                <Typography sx={{ fontSize: 13.5, color: t.muted }}>
                  {[["Line", v.lineNumber], ["Invoice", v.invoiceNumber], ["PO", v.poNumber], ["Waybill", v.waybillNumber]].map(([l, x]) => `${l}: ${x || "—"}`).join(" · ")}
                </Typography>
              </Box>
            ))}
          </Box>
        </>
      )}

      <SectionHeading t={t}>Attachments</SectionHeading>
      {(r.attachments || []).length === 0 ? (
        <Typography sx={{ fontSize: 15, color: t.muted }}>None</Typography>
      ) : (
        <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: "column", gap: 0.5 }}>
          {r.attachments.map((file) => {
            const Icon = fileIcon(file.name);
            return (
              <Box component="li" key={file.storedName ?? file.name} sx={{ display: "flex", alignItems: "center", gap: 1.25, minWidth: 0 }}>
                <Icon aria-hidden="true" sx={{ fontSize: 20, color: t.link, flexShrink: 0 }} />
                <Typography sx={{ flex: 1, minWidth: 0, fontSize: 15, color: t.body, overflowWrap: "anywhere" }}>{file.name}</Typography>
                <Button
                  size="small" startIcon={<DownloadOutlinedIcon />} disabled={!canDownload}
                  aria-label={`Download ${file.name}`}
                  onClick={() => onDownload(file, r.id)}
                  sx={buttonSx(t, "link")}
                >
                  Download
                </Button>
              </Box>
            );
          })}
        </Box>
      )}
    </Box>
  );
};

/* =========================================================================
   CREATE-REPORT DRAWER
   ========================================================================= */

const NewReportDrawer = ({ h, t }) => {
  const reduceMotion = useReducedMotion();
  const [dragOver, setDragOver] = useState(false);
  const { form, formError, attachments, clients, submitting } = h;
  const detailsMissing = !!formError && !form.reportDetails;
  const clientMissing = !!formError && !form.clientId;
  const fieldSx = { "& .MuiFilledInput-root": { borderRadius: "6px 6px 0 0" }, "& input, & textarea": { fontSize: { xs: 16, sm: 15 } } };
  const sectionTitle = { component: "h3", sx: { fontSize: 14, fontWeight: 700, color: t.text } };

  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    // handleFileChange only reads `e.target.files`, so a dropped FileList goes through the exact same validation.
    if (e.dataTransfer?.files?.length) h.handleFileChange({ target: { files: e.dataTransfer.files } });
  };

  return (
    <Drawer
      anchor="right" open={h.formOpen} onClose={() => h.setFormOpen(false)}
      transitionDuration={reduceMotion ? 0 : undefined}
      PaperProps={{
        id: "create-report-form", role: "dialog", "aria-modal": "true", "aria-labelledby": "create-report-title",
        sx: { width: { xs: "100%", sm: 520 }, maxWidth: "100%", backgroundImage: "none", backgroundColor: t.surface, borderLeft: `1px solid ${t.hairline}` },
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 3, py: 2, borderBottom: `1px solid ${t.hairline}` }}>
        <Typography component="h2" id="create-report-title" sx={{ fontSize: 20, fontWeight: 700, color: t.text }}>New report</Typography>
        <IconButton aria-label="Close form (your draft is kept)" onClick={() => h.setFormOpen(false)} sx={{ color: t.muted, "&.Mui-focusVisible": { outline: `2px solid ${t.focus}` }, "@media (pointer: coarse)": { width: 44, height: 44 } }}>
          <CloseIcon />
        </IconButton>
      </Box>

      <Box
        component="form" noValidate aria-busy={submitting}
        onSubmit={(e) => { e.preventDefault(); h.handleSubmit(); }}
        sx={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}
      >
        <Box sx={{ flex: 1, overflowY: "auto", overscrollBehavior: "contain", p: 3, display: "grid", gap: 2.5, alignContent: "start" }}>
          <TextField
            variant="filled" label="Report details" name="reportDetails"
            value={form.reportDetails} onChange={h.handleChange}
            multiline minRows={4} fullWidth required sx={fieldSx}
            error={detailsMissing} helperText={detailsMissing ? "Report details are required." : undefined}
          />
          <TextField
            select variant="filled" label="Client" name="clientId"
            value={form.clientId} onChange={h.handleChange} fullWidth required sx={fieldSx}
            error={clientMissing}
            helperText={clientMissing ? "Choose a client." : clients.length === 0 ? "No clients are available to choose." : undefined}
          >
            {clients.map((c) => (<MenuItem key={c.id} value={c.id}>{c.companyName}</MenuItem>))}
          </TextField>

          <Box>
            <Typography {...sectionTitle}>Reference numbers</Typography>
            <Typography sx={{ fontSize: 14, color: t.muted, mb: 1.5 }}>All optional. A repeated Invoice, PO or Waybill number for the same client is flagged before saving.</Typography>
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0,1fr))" }, gap: 2 }}>
              {REF_FIELDS.map(({ name, label }) => {
                const tooLong = form[name].trim().length > REF_MAX_LENGTH;
                return (
                  <TextField
                    key={name} variant="filled" label={`${label} (optional)`} name={name}
                    value={form[name]} onChange={h.handleChange} fullWidth sx={fieldSx}
                    inputProps={{ maxLength: REF_MAX_LENGTH + 50, autoComplete: "off" }}
                    error={tooLong} helperText={tooLong ? `Max ${REF_MAX_LENGTH} characters` : " "}
                  />
                );
              })}
            </Box>
          </Box>

          <Box>
            <Typography {...sectionTitle}>Attachments (optional)</Typography>
            {/* A <label> around the visually hidden input: clicking, Enter/Space on the focused input, or dropping files all work. */}
            <Box
              component="label"
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              sx={{
                mt: 1, display: "flex", alignItems: "center", gap: 1.5, p: 2, cursor: "pointer",
                border: `1.5px dashed ${dragOver ? t.focus : t.control}`, borderRadius: "8px",
                backgroundColor: dragOver ? t.hover : "transparent",
                transition: "background-color 120ms ease-out, border-color 120ms ease-out",
                "&:hover": { backgroundColor: t.hover },
                "&:focus-within": { outline: `2px solid ${t.focus}`, outlineOffset: 2 },
                "@media (prefers-reduced-motion: reduce)": { transition: "none" },
              }}
            >
              <UploadFileOutlinedIcon aria-hidden="true" sx={{ color: t.muted, flexShrink: 0 }} />
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontSize: 15, fontWeight: 600, color: t.text }}>Choose files or drop them here</Typography>
                <Typography sx={{ fontSize: 14, color: t.muted }}>
                  {ALLOWED_FORMATS_TEXT} · up to {MAX_FILES} files · {MAX_FILE_SIZE_MB}&nbsp;MB each, {MAX_TOTAL_SIZE_MB}&nbsp;MB in total. Files are scanned before they are made available.
                </Typography>
              </Box>
              <input
                type="file" multiple style={visuallyHidden}
                aria-label={`Attach files (optional, up to ${MAX_FILES})`}
                accept={ALLOWED_EXTENSIONS.join(",")} onChange={h.handleFileChange}
              />
            </Box>
            {/* read out by screen readers when the selection changes */}
            <Box role="status" aria-live="polite" sx={visuallyHidden}>
              {attachments.length > 0 ? `${attachments.length} file${attachments.length !== 1 ? "s" : ""} selected` : ""}
            </Box>

            {attachments.length > 0 && (
              <Box sx={{ mt: 1.5 }}>
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 0.5 }}>
                  <Typography aria-hidden="true" sx={{ fontSize: 14, color: t.muted, fontVariantNumeric: "tabular-nums" }}>{attachments.length} of {MAX_FILES} files</Typography>
                  <Button size="small" onClick={() => h.setAttachments([])} sx={buttonSx(t, "quiet")}>Clear all</Button>
                </Box>
                <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, border: `1px solid ${t.hairline}`, borderRadius: "6px" }}>
                  {attachments.map((f, i) => {
                    const Icon = fileIcon(f.name);
                    return (
                      <Box component="li" key={`${f.name}-${i}`} sx={{ display: "flex", alignItems: "center", gap: 1.25, pl: 1.5, pr: 0.5, py: 0.5, "&:not(:first-of-type)": { borderTop: `1px solid ${t.hairline}` } }}>
                        <Icon aria-hidden="true" sx={{ fontSize: 20, color: t.link, flexShrink: 0 }} />
                        <Typography title={f.name} sx={{ flex: 1, minWidth: 0, fontSize: 15, color: t.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.name}</Typography>
                        <Typography sx={{ fontSize: 14, color: t.muted, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{formatFileSize(f.size)}</Typography>
                        <IconButton
                          size="small" aria-label={`Remove ${f.name}`} onClick={() => h.removeAttachment(i)}
                          sx={{ color: t.muted, "&:hover": { color: t.text }, "&.Mui-focusVisible": { outline: `2px solid ${t.focus}` }, "@media (pointer: coarse)": { width: 44, height: 44 } }}
                        >
                          <CloseIcon sx={{ fontSize: 18 }} />
                        </IconButton>
                      </Box>
                    );
                  })}
                </Box>
              </Box>
            )}
          </Box>
        </Box>

        {/* Footer stays visible while the form scrolls, so the error and the Submit button are never off-screen. */}
        <Box sx={{ px: 3, py: 2, borderTop: `1px solid ${t.hairline}`, display: "flex", flexDirection: "column", gap: 1.5 }}>
          {formError && <Alert severity="error" sx={{ fontSize: 14, alignItems: "center" }}>{formError}</Alert>}
          <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1.5 }}>
            <Button type="button" onClick={h.handleCancelForm} sx={buttonSx(t, "quiet")}>Cancel</Button>
            <Button
              type="submit" variant="contained" color="secondary" disableElevation disabled={submitting}
              startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : null}
              sx={{ ...buttonSx(t), px: 3 }}
            >
              {submitting ? "Submitting…" : "Submit report"}
            </Button>
          </Box>
        </Box>
      </Box>
    </Drawer>
  );
};

/* =========================================================================
   MAIN COMPONENT
   ========================================================================= */

const ReportsPage = () => {
  const t = useReportTokens();
  const { colors } = t;
  const h = useReportsPage();
  const { formatDate } = useDateFormat();
  const {
    filtered, reports, counts, clients, loading, loadError, search, setSearch, activeTab, setActiveTab, clearFilters,
    revisionDialog, confirmDialog, rejectDialog, reasonDialog, duplicateDialog, downloadDialog, errorDialog, detailsDialog, toast,
  } = h;

  const isFiltered = !!search.trim() || activeTab !== "all";
  const total = counts[activeTab] ?? counts.all;

  // The icon and button colour of a confirmation follow what it does (it used to be a green tick even for "Delete permanently").
  const confirmTone = confirmDialog.confirmColor || "error";
  const confirmIcon = {
    success: <CheckCircleOutlineIcon sx={{ color: colors.greenAccent[300] }} />,
    warning: <UndoOutlinedIcon sx={{ color: t.warn }} />,
    primary: <ArchiveOutlinedIcon sx={{ color: t.link }} />,
    error: <DeleteOutlineOutlinedIcon sx={{ color: colors.redAccent[400] }} />,
  }[confirmTone] ?? <ErrorOutlineIcon sx={{ color: colors.redAccent[400] }} />;
  const confirmButton =
    confirmTone === "warning" ? { sx: buttonSx(t, "warnSolid") }
      : confirmTone === "error" ? { sx: buttonSx(t, "dangerSolid") }
        : { color: "secondary", sx: buttonSx(t) };

  const filtersEmpty = (
    <StatePanel
      t={t} icon={isFiltered ? <SearchOutlinedIcon /> : <AssignmentOutlinedIcon />}
      title={search.trim() ? `No reports match “${search.trim()}”` : isFiltered ? `No ${activeTab} reports` : "No reports yet"}
      action={
        isFiltered ? (
          <Button onClick={clearFilters} sx={buttonSx(t, "link")}>Clear filters</Button>
        ) : h.canCreateReport ? (
          <Button variant="contained" color="secondary" disableElevation startIcon={<AddOutlinedIcon />} onClick={h.openFormIfAuthorised} sx={buttonSx(t)}>New report</Button>
        ) : null
      }
    >
      {isFiltered ? "Try a different search, or clear the filters to see every report." : "Reports you can see will appear here."}
    </StatePanel>
  );

  return (
    <Box component="section" aria-labelledby="reports-title" sx={{ p: { xs: 2, sm: 3 }, maxWidth: 1240, mx: "auto" }}>
      {/* ── header: title left, actions right ───────────────────────── */}
      <Box component="header" sx={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 2, mb: 3 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h1" id="reports-title" sx={{ fontSize: { xs: 26, sm: 30 }, fontWeight: 700, lineHeight: 1.15, letterSpacing: "-0.01em", color: t.text }}>
            Reports
          </Typography>
          <Typography sx={{ mt: 0.5, fontSize: 15, color: t.muted }}>Incident and field reports</Typography>
        </Box>
        <Box sx={{ display: "flex", gap: 1.25, width: { xs: "100%", sm: "auto" } }}>
          {/* Visible to everyone; handleExport / openFormIfAuthorised explain what is missing, as before. */}
          <Tooltip describeChild title={h.canExport ? "Export the current list to CSV" : "Export permission required"}>
            <Button
              variant="outlined" onClick={h.handleExport}
              startIcon={h.canExport ? <FileDownloadOutlinedIcon /> : <LockOutlinedIcon />}
              sx={{ ...buttonSx(t, "neutral"), flex: { xs: 1, sm: "none" } }}
            >
              Export CSV
            </Button>
          </Tooltip>
          <Tooltip describeChild title={h.canCreateReport ? "" : "Report submission access required"}>
            <Button
              variant={h.canCreateReport ? "contained" : "outlined"} color="secondary" disableElevation
              aria-haspopup="dialog" aria-expanded={h.formOpen} aria-controls="create-report-form"
              onClick={h.openFormIfAuthorised}
              startIcon={h.canCreateReport ? <AddOutlinedIcon /> : <LockOutlinedIcon />}
              sx={{ ...(h.canCreateReport ? buttonSx(t) : buttonSx(t, "neutral")), flex: { xs: 1, sm: "none" } }}
            >
              New report
            </Button>
          </Tooltip>
        </Box>
      </Box>

      {/* ── status filter with live counts (replaces the duplicate stat tiles) ── */}
      <Box
        role="group" aria-label="Filter reports by status"
        sx={{ display: "flex", gap: { xs: 0, sm: 0.5 }, overflowX: "auto", borderBottom: `1px solid ${t.hairline}`, scrollbarWidth: "thin" }}
      >
        {STATUS_TABS.map((tab) => {
          const active = activeTab === tab;
          const n = loading ? "–" : (counts[tab] ?? 0);
          const hot = tab === "pending" && !loading && counts.pending > 0;
          const ss = statusStyles("pending", colors);
          return (
            <ButtonBase
              key={tab} aria-pressed={active} onClick={() => setActiveTab(tab)}
              sx={{
                position: "relative", flexShrink: 0, display: "flex", alignItems: "center", gap: "8px",
                px: { xs: 1.5, sm: 2 }, minHeight: { xs: 44, sm: 42 }, fontSize: 15, textTransform: "capitalize",
                fontWeight: 600, color: active ? t.text : t.muted,
                transition: "color 120ms ease-out",
                "&:hover": { color: t.text },
                "&::after": { content: '""', position: "absolute", left: 8, right: 8, bottom: -1, height: 2, backgroundColor: active ? t.text : "transparent", transition: "background-color 120ms ease-out" },
                "&.Mui-focusVisible": { outline: `2px solid ${t.focus}`, outlineOffset: -2, borderRadius: "4px" },
                "@media (prefers-reduced-motion: reduce)": { transition: "none", "&::after": { transition: "none" } },
              }}
            >
              {tab}
              <Box
                component="span"
                sx={{
                  minWidth: 22, px: "6px", textAlign: "center", borderRadius: "4px", fontSize: 13, fontWeight: 600, lineHeight: "20px",
                  fontVariantNumeric: "tabular-nums",
                  ...(hot ? { backgroundColor: ss.bg, color: ss.text } : { color: active ? t.text : t.muted }),
                }}
              >
                {n}
              </Box>
            </ButtonBase>
          );
        })}
      </Box>

      {/* ── search + result count ───────────────────────────────────── */}
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2, py: 2 }}>
        <TextField
          variant="outlined" size="small" value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="Search client, details, numbers, engineer…"
          inputProps={{ "aria-label": "Search reports", autoComplete: "off", spellCheck: false, enterKeyHint: "search" }}
          InputProps={{
            startAdornment: <SearchOutlinedIcon aria-hidden="true" sx={{ color: t.muted, mr: 1, fontSize: 20 }} />,
            endAdornment: search ? (
              <IconButton size="small" aria-label="Clear search" onClick={() => setSearch("")} edge="end" sx={{ color: t.muted, "@media (pointer: coarse)": { width: 44, height: 44 } }}>
                <CloseIcon sx={{ fontSize: 18 }} />
              </IconButton>
            ) : null,
          }}
          sx={{
            flex: "1 1 280px", maxWidth: 460,
            "& .MuiOutlinedInput-root": {
              backgroundColor: t.surface, borderRadius: "6px", color: t.text,
              "& fieldset": { borderColor: t.control },
              "&:hover fieldset": { borderColor: t.text },
              "&.Mui-focused fieldset": { borderColor: t.focus, borderWidth: 2 },
            },
            "& input": { fontSize: { xs: 16, sm: 15 }, "&::placeholder": { color: t.muted, opacity: 1 } },
          }}
        />
        {/* announced politely whenever a search or filter changes the result */}
        <Typography role="status" aria-live="polite" aria-atomic="true" sx={{ fontSize: 14, color: t.muted, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
          {!loading && !loadError ? `Showing ${filtered.length} of ${total}` : ""}
        </Typography>
      </Box>

      {/* ── list: loading, error, empty, or reports ─────────────────── */}
      <Box aria-busy={loading}>
        {loading ? (
          <>
            <Box role="status" sx={visuallyHidden}>Loading reports…</Box>
            <ListSkeleton t={t} />
          </>
        ) : loadError && reports.length === 0 ? (
          <LoadErrorPanel t={t} message={loadError} onRetry={h.reload} />
        ) : filtered.length === 0 ? (
          filtersEmpty
        ) : (
          <Box
            component="ul" aria-label="Reports"
            sx={{ listStyle: "none", m: 0, p: 0, border: `1px solid ${t.hairline}`, borderRadius: "8px", backgroundColor: t.surface, overflow: "hidden" }}
          >
            {filtered.map((report) => (
              <ReportRow key={report.id} report={report} h={h} t={t} formatDate={formatDate} />
            ))}
          </Box>
        )}
      </Box>

      {/* Reports load a page at a time (NFSR-REP-005); this fetches the next page. */}
      {h.hasMore && filtered.length > 0 && (
        <Box sx={{ display: "flex", justifyContent: "center", mt: 2 }}>
          <Button
            variant="outlined" onClick={h.loadMore} disabled={h.loadingMore}
            startIcon={h.loadingMore ? <CircularProgress size={16} color="inherit" /> : null}
            sx={buttonSx(t, "neutral")}
          >
            {h.loadingMore ? "Loading…" : "Load more reports"}
          </Button>
        </Box>
      )}

      <NewReportDrawer h={h} t={t} />

      {/* ----------------------------------------------------------------
          DIALOGS — all use ReportDialog, so title, surface and actions match
          ---------------------------------------------------------------- */}

      {/* reject: a reason is mandatory (FSR-REP-006) */}
      <ReportDialog
        open={rejectDialog.open} onClose={h.closeRejectDialog} labelId="reject-title" title="Reject report"
        icon={<CancelOutlinedIcon sx={{ color: colors.redAccent[400] }} />}
        actions={
          <>
            <Button onClick={h.closeRejectDialog} sx={buttonSx(t, "quiet")}>Cancel</Button>
            <Button variant="contained" disableElevation onClick={h.handleReject} disabled={!rejectDialog.reason.trim()} sx={buttonSx(t, "dangerSolid")}>Confirm reject</Button>
          </>
        }
      >
        <Typography sx={{ fontSize: 15, color: t.muted, mb: 2 }}>A reason is required. It is saved on the report and sent to the person who submitted it.</Typography>
        <TextField
          fullWidth variant="filled" label="Reason" multiline minRows={3} required autoFocus
          inputProps={{ maxLength: REASON_MAX_LENGTH }}
          value={rejectDialog.reason} onChange={(e) => h.setRejectReason(e.target.value)}
          error={!!rejectDialog.error} helperText={rejectDialog.error || " "}
        />
      </ReportDialog>

      {/* correct a Pending report / resubmit a Rejected one (FSR-REP-012) */}
      <ReportDialog
        open={revisionDialog.open} onClose={h.closeRevisionDialog} labelId="revision-title" maxWidth="sm" fullScreenOnMobile
        title={revisionDialog.mode === "edit" ? "Correct report" : "Resubmit rejected report"}
        icon={revisionDialog.mode === "edit" ? <EditOutlinedIcon sx={{ color: t.link }} /> : <ReplayOutlinedIcon sx={{ color: t.link }} />}
        actions={
          <>
            <Button onClick={h.closeRevisionDialog} sx={buttonSx(t, "quiet")}>Cancel</Button>
            <Button variant="contained" color="secondary" disableElevation disabled={revisionDialog.saving} onClick={() => h.submitRevision(false)}
              startIcon={revisionDialog.saving ? <CircularProgress size={16} color="inherit" /> : null} sx={buttonSx(t)}>
              {revisionDialog.saving ? "Saving…" : revisionDialog.mode === "edit" ? "Save correction" : "Resubmit"}
            </Button>
          </>
        }
      >
        <Typography sx={{ fontSize: 15, color: t.muted, mb: 2 }}>
          {revisionDialog.mode === "edit"
            ? "The values you replace are kept in the report's history, and any review is made on the corrected version only."
            : "A new report is created and linked to the rejected one, which stays unchanged. Its attachments are copied over."}
        </Typography>
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0,1fr))" }, gap: 2 }}>
          <TextField
            variant="filled" label="Report details" multiline minRows={3} fullWidth required sx={{ gridColumn: { sm: "span 2" } }}
            value={revisionDialog.form.reportDetails} onChange={(e) => h.setRevisionField("reportDetails", e.target.value)}
          />
          <TextField
            select variant="filled" label="Client" fullWidth required sx={{ gridColumn: { sm: "span 2" } }}
            value={revisionDialog.form.clientId} onChange={(e) => h.setRevisionField("clientId", e.target.value)}
          >
            {clients.map((c) => (<MenuItem key={c.id} value={c.id}>{c.companyName}</MenuItem>))}
          </TextField>
          {REF_FIELDS.map(({ name, label }) => {
            const tooLong = revisionDialog.form[name].trim().length > REF_MAX_LENGTH;
            return (
              <TextField
                key={name} variant="filled" label={`${label} (optional)`} fullWidth
                value={revisionDialog.form[name]} onChange={(e) => h.setRevisionField(name, e.target.value)}
                inputProps={{ maxLength: REF_MAX_LENGTH + 50, autoComplete: "off" }}
                error={tooLong} helperText={tooLong ? `Max ${REF_MAX_LENGTH} characters` : " "}
              />
            );
          })}
        </Box>
        {revisionDialog.error && <Alert severity="error" sx={{ mt: 1, fontSize: 14 }}>{revisionDialog.error}</Alert>}
      </ReportDialog>

      {/* duplicate reference warning (FSR-REP-013): confirm to save anyway */}
      <ReportDialog
        open={duplicateDialog.open} onClose={h.closeDuplicateDialog} labelId="duplicate-title" title="Possible duplicate"
        icon={<WarningAmberOutlinedIcon sx={{ color: t.warn }} />}
        actions={
          <>
            <Button onClick={h.closeDuplicateDialog} sx={buttonSx(t, "quiet")}>Go back</Button>
            <Button variant="contained" color="secondary" disableElevation onClick={h.confirmDuplicateDialog} sx={buttonSx(t)}>Save anyway</Button>
          </>
        }
      >
        <Typography sx={{ fontSize: 15, color: t.body, overflowWrap: "anywhere" }}>{duplicateDialog.message}</Typography>
      </ReportDialog>

      {/* reason dialog: legal hold / permanent deletion request */}
      <ReportDialog
        open={reasonDialog.open} onClose={h.closeReasonDialog} labelId="reason-title"
        title={reasonDialog.kind === "hold" ? "Place legal hold" : "Request permanent deletion"}
        icon={reasonDialog.kind === "hold" ? <GavelOutlinedIcon sx={{ color: t.link }} /> : <DeleteOutlineOutlinedIcon sx={{ color: colors.redAccent[400] }} />}
        actions={
          <>
            <Button onClick={h.closeReasonDialog} sx={buttonSx(t, "quiet")}>Cancel</Button>
            <Button
              variant="contained" disableElevation disabled={!reasonDialog.reason.trim()} onClick={h.submitReasonDialog}
              {...(reasonDialog.kind === "hold" ? { color: "secondary", sx: buttonSx(t) } : { sx: buttonSx(t, "dangerSolid") })}
            >
              {reasonDialog.kind === "hold" ? "Place hold" : "Request deletion"}
            </Button>
          </>
        }
      >
        <Typography sx={{ fontSize: 15, color: t.muted, mb: 2 }}>
          {reasonDialog.kind === "hold"
            ? "While a legal hold is active the report cannot be permanently deleted."
            : "The report and its files are only deleted if a different Super Admin approves, the retention period has passed and no legal hold applies."}
        </Typography>
        <TextField
          fullWidth variant="filled" label="Reason" multiline minRows={3} required autoFocus
          inputProps={{ maxLength: REASON_MAX_LENGTH }}
          value={reasonDialog.reason} onChange={(e) => h.setReasonText(e.target.value)}
          error={!!reasonDialog.error} helperText={reasonDialog.error || " "}
        />
      </ReportDialog>

      {/* report details (FSR-REP-009) */}
      <ReportDialog
        open={detailsDialog.open} onClose={h.closeDetails} labelId="details-title" title="Report details" maxWidth="sm" fullScreenOnMobile
        actions={<Button onClick={h.closeDetails} sx={buttonSx(t, "neutral")} variant="outlined">Close</Button>}
      >
        <DetailsBody dialog={detailsDialog} t={t} formatDate={formatDate} canDownload={h.canDownload} onDownload={h.handleFileClick} />
      </ReportDialog>

      {/* download confirmation */}
      <ReportDialog
        open={downloadDialog.open} onClose={h.closeDownloadDialog} labelId="download-title" title="Download file"
        icon={<DownloadOutlinedIcon sx={{ color: t.link }} />}
        actions={
          <>
            <Button onClick={h.closeDownloadDialog} sx={buttonSx(t, "quiet")}>Cancel</Button>
            <Button variant="contained" color="secondary" disableElevation startIcon={<DownloadOutlinedIcon />} onClick={h.handleDownloadConfirm} sx={buttonSx(t)}>Download</Button>
          </>
        }
      >
        <Typography sx={{ fontSize: 15, color: t.body, overflowWrap: "anywhere" }}>
          Download <Box component="strong" sx={{ color: t.text }}>{downloadDialog.file?.name}</Box>?
        </Typography>
      </ReportDialog>

      {/* access denied / action not allowed / failure */}
      <ReportDialog
        open={errorDialog.open} onClose={h.closeErrorDialog} labelId="error-title" title={errorDialog.title}
        icon={<ErrorOutlineIcon sx={{ color: colors.redAccent[400] }} />}
        actions={<Button variant="contained" color="secondary" disableElevation onClick={h.closeErrorDialog} sx={buttonSx(t)}>OK</Button>}
      >
        <Typography sx={{ fontSize: 15, color: t.body, overflowWrap: "anywhere" }}>{errorDialog.message}</Typography>
      </ReportDialog>

      {/* confirmation: approve, withdraw, archive, permanent delete */}
      <ReportDialog
        open={confirmDialog.open} onClose={h.closeConfirmDialog} labelId="confirm-title" title={confirmDialog.title}
        icon={confirmIcon}
        actions={
          <>
            <Button onClick={h.closeConfirmDialog} sx={buttonSx(t, "quiet")}>Cancel</Button>
            <Button variant="contained" disableElevation onClick={h.submitConfirmDialog} {...confirmButton}>
              {confirmDialog.confirmLabel || "Delete"}
            </Button>
          </>
        }
      >
        <Typography sx={{ fontSize: 15, color: t.body }}>{confirmDialog.message}</Typography>
      </ReportDialog>

      {/* toast: polite for success, assertive only for errors; stays long enough to read */}
      <Snackbar
        open={toast.open} autoHideDuration={toast.severity === "error" ? 8000 : 5000}
        onClose={(_, reason) => { if (reason !== "clickaway") h.closeToast(); }}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert role={toast.severity === "error" ? "alert" : "status"} severity={toast.severity} onClose={h.closeToast} sx={{ fontSize: 15 }}>
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default ReportsPage;
