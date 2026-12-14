// ─────────────────────────────────────────────────────────────────────────────
// SupplyPage.jsx  –  Pure UI. All logic and state lives in useSupply.
// ─────────────────────────────────────────────────────────────────────────────

import {
  Box, Typography, useTheme, Button, TextField, MenuItem,
  Collapse, IconButton, Snackbar, Alert, Stack, Tooltip, Chip,
  Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions,
  Table, TableHead, TableBody, TableRow, TableCell, TableContainer,
} from "@mui/material";
import {
  DataGrid,
  GridToolbarColumnsButton,
  GridToolbarDensitySelector,
} from "@mui/x-data-grid";
import { tokens } from "../../theme";
import { displayId } from "../../utils/displayId";

// ── icons ─────────────────────────────────────────────────────────────────────
import KeyboardArrowDownIcon      from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowUpIcon        from "@mui/icons-material/KeyboardArrowUp";
import AddOutlinedIcon            from "@mui/icons-material/AddOutlined";
import SearchOutlinedIcon         from "@mui/icons-material/SearchOutlined";
import FileDownloadOutlinedIcon   from "@mui/icons-material/FileDownloadOutlined";
import DeleteSweepOutlinedIcon    from "@mui/icons-material/DeleteSweepOutlined";
import DeleteOutlineOutlinedIcon  from "@mui/icons-material/DeleteOutlineOutlined";
import Inventory2OutlinedIcon     from "@mui/icons-material/Inventory2Outlined";
import AttachFileOutlinedIcon     from "@mui/icons-material/AttachFileOutlined";
import LocalShippingOutlinedIcon  from "@mui/icons-material/LocalShippingOutlined";
import NumbersOutlinedIcon        from "@mui/icons-material/NumbersOutlined";
import LockOutlinedIcon           from "@mui/icons-material/LockOutlined";
import ErrorOutlineIcon           from "@mui/icons-material/ErrorOutline";
import DownloadOutlinedIcon       from "@mui/icons-material/DownloadOutlined";
import CheckCircleOutlineIcon     from "@mui/icons-material/CheckCircleOutline";
import SwapHorizOutlinedIcon      from "@mui/icons-material/SwapHorizOutlined";

// ── logic ─────────────────────────────────────────────────────────────────────
import { useSupply, fileIcon } from "./supply.logic";
import Header from "../../components/Header";
import { useDateFormat } from "../settings/dateFormat.logic";


// ── StatCard ──────────────────────────────────────────────────────────────────
const StatCard = ({ icon, label, value, accent, colors }) => (
  <Box
    display="flex" alignItems="center" gap="12px"
    px="18px" py="12px"
    backgroundColor={colors.primary[400]}
    borderRadius="6px"
    borderLeft={`3px solid ${accent}`}
    minWidth="160px"
  >
    <Box color={accent} display="flex">{icon}</Box>
    <Box>
      <Typography fontSize="20px" fontWeight="700" color={colors.grey[100]} lineHeight={1}>
        {value}
      </Typography>
      <Typography fontSize="11px" color={colors.grey[400]} mt="2px">{label}</Typography>
    </Box>
  </Box>
);
// SupplyPage.jsx: pure UI. All logic and state lives in useSupply.
//
// Same hooks, handlers, permissions, dialogs and API calls as before. This file
// only changes how things look and how they are laid out, to match the Reports
// and Schedule pages:
//  - stat cards in a responsive grid, each with a coloured left edge
//  - one clear primary action, with the rarely used admin tools in a Manage menu
//  - a "waiting for approval" panel for Super Admins
//  - status tabs with counts, a view switch, and one tidy filter row
//  - a calmer grid (hairlines, tags, two-line goods cell) and entry cards for
//    the "By entry" view
//  - loading, error and empty states, and dialogs that share one look
//
// Shared pieces (tags, panels, buttons, hairlines) live in supply.ui.jsx.
// ─────────────────────────────────────────────────────────────────────────────

import { useState } from "react";
import {
  Box, Typography, useTheme, Button, TextField, MenuItem, Menu, ListItemIcon,
  Collapse, IconButton, Snackbar, Alert, Stack, Tooltip, Skeleton,
  CircularProgress, TablePagination,
  Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions,
  Table, TableHead, TableBody, TableRow, TableCell, TableContainer,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { DataGrid, GridToolbarColumnsButton, GridToolbarDensitySelector } from "@mui/x-data-grid";
import { tokens } from "../../theme";
import { displayId } from "../../utils/displayId";
import { readableColors } from "../schedule/schedule.a11y";

// ── icons ─────────────────────────────────────────────────────────────────────
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
import AddOutlinedIcon from "@mui/icons-material/AddOutlined";
import SearchOutlinedIcon from "@mui/icons-material/SearchOutlined";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import DeleteOutlineOutlinedIcon from "@mui/icons-material/DeleteOutlineOutlined";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import LocalShippingOutlinedIcon from "@mui/icons-material/LocalShippingOutlined";
import NumbersOutlinedIcon from "@mui/icons-material/NumbersOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import DownloadOutlinedIcon from "@mui/icons-material/DownloadOutlined";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import SwapHorizOutlinedIcon from "@mui/icons-material/SwapHorizOutlined";
import UndoOutlinedIcon from "@mui/icons-material/UndoOutlined";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import ReplayOutlinedIcon from "@mui/icons-material/ReplayOutlined";
import FactCheckOutlinedIcon from "@mui/icons-material/FactCheckOutlined";
import TuneOutlinedIcon from "@mui/icons-material/TuneOutlined";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import UploadFileOutlinedIcon from "@mui/icons-material/UploadFileOutlined";
import RemoveCircleOutlineOutlinedIcon from "@mui/icons-material/RemoveCircleOutlineOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import NotificationsActiveOutlinedIcon from "@mui/icons-material/NotificationsActiveOutlined";
import EventAvailableOutlinedIcon from "@mui/icons-material/EventAvailableOutlined";
import AttachFileOutlinedIcon from "@mui/icons-material/AttachFileOutlined";
import ContentCopyOutlinedIcon from "@mui/icons-material/ContentCopyOutlined";

// ── logic and pieces ──────────────────────────────────────────────────────────
import { useSupply, fileIcon } from "./supply.logic";
import Header from "../../components/Header";
import { useDateFormat } from "../settings/dateFormat.logic";
import { itemTypeOf, hasPartNumber } from "./supply.lines";
import {
  supplyCall, SupplyImportDialog, WriteOffDialog, BulkReversalDialog,
  SupplyLedgerDialog, ReminderSettingsDialog, AccountingPeriodsDialog,
} from "./supply.additional";
import { getCurrentUser, isSuperAdmin, hasPermission } from "../../utils/auth";
import {
  SupplyRequestDialog, RepaymentDialog, ReversalDialog, SettlementReversalDialog, ApprovalsDialog,
} from "./supply.workflow";
import {
  visuallyHidden, NUMERIC, makeUi, calm, btnBase, btnNeutral, btnGhost, btnPositiveOutline,
  btnDangerOutline, StatCard, Meta, Tag, Panel, statusLook,
} from "./supply.ui";

const STATUS_TABS = [["all", "All"], ["posted", "Posted"], ["reversed", "Reversed"]];
const SOURCE_LABEL = { general_stock: "General stock", own_allocation: "Own allocation", other_client: "Other client", machine: "Machine" };
const EMPTY_FILTERS = { itemType: "all", source: "all", status: "all", from: "", to: "" };
const person = (u) => (u ? `${u.firstName ?? ""} ${u.surname ?? ""}`.trim() : "") || "-";


// ── SupplyPage ────────────────────────────────────────────────────────────────
const SupplyPage = () => {
  const theme  = useTheme();
  const colors = tokens(theme.palette.mode);

  const {
    rows, filteredRows, selectedIds, setSelectedIds,
    totalQty, uniqueClients,
    search, setSearch, clientFilter, setClientFilter, clearFilters,
    form, formOpen, setFormOpen, openFormIfAuthorised,
    formError, attachments, setAttachments,
    handleChange, handleFileChange, handleSubmit, handleCancelForm,
    handleDelete, handleBulkDelete,
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
  const a11y = readableColors(colors);
  const ui = makeUi(colors);

  const {
    rows, filteredRows, selectedIds, setSelectedIds, loading, loadError,
    totalQty, postedCount, unitsByType, uniqueClients,
    search, setSearch, clientFilter, setClientFilter, historyFilters, setHistoryFilters, clearFilters,
    openFormIfAuthorised, handleCancelForm, formOpen, replaceFrom, withdrawEntry, deleteEntry, isMine,
    confirmDialog, closeConfirmDialog, submitConfirmDialog,
    handleExportCSV, handleExportJSON,
    handleFileClick, downloadDialog, closeDownloadDialog, handleDownloadConfirm,
    toast, closeToast,
    errorDialog, closeErrorDialog,
    canLogSupply, canDelete, canExport, canDownload,
    owed, totalOwed, owedOpen, setOwedOpen,
    repayDialog, repaying, openRepay, closeRepay, changeRepay, confirmRepay,
    repayDialog, openRepay, closeRepay,
    pendingCount, refreshAll, workflowDone,
    canTransfer,
    clients,
  } = useSupply();

  const { formatDate } = useDateFormat();


  // ── column definitions ─────────────────────────────────────────────────────
  const columns = [
    { field: "refNo", headerName: "ID", width: 90, renderCell: ({ row }) => displayId(row) },

    {
      field: "goodsSupplied",
      headerName: "Goods Supplied",
      flex: 1.2,
      renderCell: ({ value }) => (
        <Typography color={colors.greenAccent[300]} fontWeight={600} fontSize="13px">
          {value}
        </Typography>
      ),
    },

    {
      field: "serialNumber",
      headerName: "System Serial",
      flex: 0.9,
      renderCell: ({ value }) => (
        <Chip
          label={value}
          size="small"
          sx={{
            backgroundColor: colors.blueAccent[800],
            color: colors.blueAccent[200],
            fontSize: "11px",
            fontFamily: "monospace",
            height: "22px",
          }}
        />
      ),
    },

    {
      field: "quantity",
      headerName: "Qty",
      width: 80,
      type: "number",
      headerAlign: "left",
      align: "left",
      renderCell: ({ value }) => (
        <Typography fontWeight={700} color={colors.grey[100]} fontSize="13px">
          {value}
        </Typography>
      ),
    },

    {
      field: "client",
      headerName: "Client",
      flex: 1,
      valueGetter: (params) => params.row.client?.companyName || "—",
    },

    {
      field: "supplyDate",
      headerName: "Supply Date",
      flex: 0.8,
      renderCell: ({ value }) => (
        <Typography color={colors.grey[300]} fontSize="12px">
          {value ? formatDate(value) : "—"}
        </Typography>
      ),
    },

    {
      field: "takenFrom",
      headerName: "Taken From",
      flex: 1,
      valueGetter: (params) => params.row.takenFrom?.companyName || "",
      renderCell: ({ row }) =>
        row.takenFrom ? (
          <Tooltip title={row.transferNote || "Taken from this client's holding"}>
            <Chip
              icon={<SwapHorizOutlinedIcon />}
              label={row.takenFrom.companyName}
              size="small"
              sx={{
                backgroundColor: colors.redAccent[800],
                color: colors.redAccent[200],
                fontSize: "11px", height: "22px",
                "& .MuiChip-icon": { color: colors.redAccent[300], fontSize: "14px" },
              }}
            />
          </Tooltip>
        ) : (
          <Typography color={colors.grey[600]} fontSize="12px">—</Typography>
        ),
    },

    {
      field: "loggedBy",
      headerName: "Logged By",
      flex: 0.9,
      valueGetter: (params) =>
        params.row.user
          ? `${params.row.user.firstName} ${params.row.user.surname}`
          : "—",
    },

    // ── attachments column ──────────────────────────────────────────────────
    // Each file icon is clickable for admins/superadmins and triggers the
    // download confirmation dialog. Non-admins see a dimmed lock icon instead.
    {
      field: "attachments",
      headerName: "Files",
      flex: 1,
      sortable: false,
      renderCell: ({ row }) => {
        const atts = row.attachments || [];
        if (atts.length === 0)
          return <Typography color={colors.grey[600]} fontSize="12px">—</Typography>;

        return (
          <Box display="flex" gap="4px" alignItems="center" flexWrap="wrap">
            {atts.map((file, i) => {
              const Icon = fileIcon(file.name);
              return canDownload ? (
                <Tooltip key={i} title={`Download: ${file.name}`}>
                  <IconButton
                    size="small"
                    onClick={() => handleFileClick(file)}
                    sx={{
                      color: colors.blueAccent[300],
                      "&:hover": { color: colors.blueAccent[100] },
                    }}
                  >
                    <Icon sx={{ fontSize: "16px" }} />
                  </IconButton>
                </Tooltip>
              ) : (
                <Tooltip key={i} title={`${file.name} (admin access required to download)`}>
                  <span>
                    <IconButton size="small" disabled sx={{ color: colors.grey[600] }}>
                      <Icon sx={{ fontSize: "16px" }} />
                    </IconButton>
                  </span>
  const { formatDate, formatDateTime } = useDateFormat();
  const superAdmin = isSuperAdmin();

  const [reversalRow, setReversalRow] = useState(null);
  const [approvalsOpen, setApprovalsOpen] = useState(false);
  const [settlementOpen, setSettlementOpen] = useState(false);
  const [additional, setAdditional] = useState(null);
  const [detail, setDetail] = useState(null);
  const [groupedHistory, setGroupedHistory] = useState(true); // "By entry" is the default view
  const [entryPage, setEntryPage] = useState(0);
  const [entrySize, setEntrySize] = useState(25);
  const [openEntries, setOpenEntries] = useState({});
  const [owedType, setOwedType] = useState("all");
  const [attachmentError, setAttachmentError] = useState("");
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const [manageAnchor, setManageAnchor] = useState(null);
  const [removeTarget, setRemoveTarget] = useState(null); // storedName of the attachment being removed
  const [removeReason, setRemoveReason] = useState("");
  const [copied, setCopied] = useState(false);

  const groups = [...new Map(filteredRows.map((r) => [r.entryId, r.entry])).values()];
  const currentPage = Math.min(entryPage, Math.max(0, Math.ceil(groups.length / entrySize) - 1));
  const pagedGroups = groups.slice(currentPage * entrySize, (currentPage + 1) * entrySize);

  const manage = async (fn) => {
    setAttachmentBusy(true); setAttachmentError("");
    try { await fn(); await refreshAll(); setDetail(null); setRemoveTarget(null); setRemoveReason(""); }
    catch (e) { setAttachmentError(e.message); }
    finally { setAttachmentBusy(false); }
  };
  const openDetail = (entry) => { setAttachmentError(""); setRemoveTarget(null); setRemoveReason(""); setCopied(false); setDetail(entry); };
  const closeDetail = () => { setDetail(null); setRemoveTarget(null); setRemoveReason(""); };

  // ── small helpers ──────────────────────────────────────────────────────────
  const showKey = (key) => (key ? formatDate(`${String(key).slice(0, 10)}T12:00:00.000Z`) : "-"); // "YYYY-MM-DD" in the user's date format
  const entryDate = (e) => (e?.supplyDateKey ? showKey(e.supplyDateKey) : e?.supplyDate ? formatDate(e.supplyDate) : "-");
  const sourceText = (l) =>
    [SOURCE_LABEL[l.sourceKind] ?? l.sourceKind, l.sourceMachineSerial || l.takenFrom?.companyName].filter(Boolean).join(" · ") || "-";
  const itemTypeLabel = (t) => (itemTypeOf(t) === "consumable" ? "Consumable" : "Part");

  const counts = {
    all: rows.length,
    posted: rows.filter((r) => r.status === "posted").length,
    reversed: rows.filter((r) => r.status === "reversed").length,
  };
  const hasFilters = !!search || clientFilter !== "all" || Object.keys(EMPTY_FILTERS).some((k) => historyFilters[k] !== EMPTY_FILTERS[k]);
  const setFilter = (k, v) => setHistoryFilters((f) => ({ ...f, [k]: v }));

  const announcement = loading
    ? "Loading supply history"
    : toast.open ? toast.message
    : groupedHistory ? `${groups.length} ${groups.length === 1 ? "entry" : "entries"} shown`
    : `${filteredRows.length} ${filteredRows.length === 1 ? "line" : "lines"} shown`;

  // ── shared dialog and field styling ────────────────────────────────────────
  const titleSx = { display: "flex", alignItems: "center", gap: "10px", fontSize: "16px", fontWeight: 700, px: "24px", py: "16px", borderBottom: `1px solid ${ui.line}` };
  const contentSx = { pt: "20px !important" };
  const actionsSx = { px: "24px", py: "14px", gap: "8px", borderTop: `1px solid ${ui.line}` };
  const filterField = { backgroundColor: colors.primary[400], fontSize: "13px" };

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
    "& .MuiFilledInput-input:focus-visible, & .MuiSelect-select:focus-visible": { outline: "none" },
    "& .MuiFormLabel-root": { color: a11y.muted, fontSize: "14px" },
    "& .MuiFormLabel-root.Mui-focused": { color: a11y.link },
    "& .MuiFormLabel-root.Mui-error": { color: a11y.danger },
    "& .MuiFormHelperText-root": { mx: "2px", fontSize: "12px" },
  };
  const menuPaper = {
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
  };
  const selectProps = { MenuProps: { PaperProps: { sx: menuPaper } } };
  const paperSx = { backgroundColor: colors.primary[400], backgroundImage: "none", borderRadius: "10px", border: `1px solid ${ui.line}`, m: { xs: "12px", sm: "32px" }, ...fieldStyles };

  // ── Manage menu: the admin tools that are not used every day ───────────────
  const manageItems = [
    canLogSupply && hasPermission("supply:import") && { key: "import", label: "Import supplies", icon: <UploadFileOutlinedIcon fontSize="small" />, run: () => setAdditional("import") },
    canTransfer && { key: "writeoff", label: "Request write-off", icon: <RemoveCircleOutlineOutlinedIcon fontSize="small" />, run: () => setAdditional("writeoff") },
    canTransfer && { key: "ledger", label: "Obligation ledger", icon: <ReceiptLongOutlinedIcon fontSize="small" />, run: () => setAdditional("ledger") },
    superAdmin && { key: "settlement", label: "Reverse a repayment", icon: <UndoOutlinedIcon fontSize="small" />, run: () => setSettlementOpen(true) },
    superAdmin && { key: "reminders", label: "Reminder settings", icon: <NotificationsActiveOutlinedIcon fontSize="small" />, run: () => setAdditional("reminders") },
    superAdmin && { key: "periods", label: "Accounting periods", icon: <EventAvailableOutlinedIcon fontSize="small" />, run: () => setAdditional("periods") },
  ].filter(Boolean);

  // ── grid columns ───────────────────────────────────────────────────────────
  const mono = { fontFamily: "monospace" };
  const columns = [
    {
      field: "refNo", headerName: "ID", width: 150,
      renderCell: ({ row }) => (
        <Tooltip title={row.entry?.replaces ? `Replaces ${row.entry.replaces.refNo}` : row.entry?.replacedBy ? `Replaced by ${row.entry.replacedBy.refNo}` : "Open entry details"}>
          <Button size="small" onClick={() => openDetail(row.entry)} sx={{ ...btnGhost(a11y, ui), px: "8px", minHeight: 30 }}>
            <span style={NUMERIC}>{displayId(row)}</span>{row.entry?.replaces ? " ↺" : ""}{row.entry?.replacedBy ? " ⇢" : ""}
            <Typography component="span" fontSize="11px" color={a11y.muted} sx={{ ml: "6px", fontWeight: 500 }}>
              {row.lineNo}/{row.entry?.lines?.length}
            </Typography>
          </Button>
        </Tooltip>
      ),
    },
    {
      field: "goodsSupplied", headerName: "Goods Supplied", flex: 1.4, minWidth: 200,
      renderCell: ({ row }) => {
        const reversed = row.status === "reversed";
        const sub = [itemTypeLabel(row.itemType), row.stockCode, hasPartNumber(row.itemType) && row.partNumber].filter(Boolean).join(" · ");
        return (
          <Box minWidth={0} py="4px">
            <Typography noWrap fontWeight={700} fontSize="13.5px" color={reversed ? a11y.muted : a11y.accent} sx={{ textDecoration: reversed ? "line-through" : "none" }}>
              {row.goodsSupplied}
            </Typography>
            <Typography noWrap fontSize="12px" color={a11y.muted}>{sub}</Typography>
          </Box>
        );
      },
    },
    {
      field: "serialNumber", headerName: "Serial No.", flex: 0.9, minWidth: 130,
      renderCell: ({ value }) => (value ? (
        <Box sx={mono}><Tag label={value} bg={ui.wash} color={colors.grey[100]} border={ui.line} /></Box>
      ) : <Typography color={a11y.muted} fontSize="12px">-</Typography>),
    },
    {
      field: "quantity", headerName: "Qty", width: 80, type: "number", headerAlign: "left", align: "left",
      renderCell: ({ value }) => <Typography fontWeight={700} color={colors.grey[100]} fontSize="14px" sx={NUMERIC}>{value}</Typography>,
    },
    {
      field: "client", headerName: "Client", flex: 1.1, minWidth: 150,
      valueGetter: (params) => params.row.client?.companyName || "-",
      renderCell: ({ value }) => <Typography noWrap fontSize="13px" color={colors.grey[100]} fontWeight={500}>{value}</Typography>,
    },
    {
      field: "supplyDate", headerName: "Supply Date", flex: 0.8, minWidth: 120,
      renderCell: ({ value }) => <Typography color={colors.grey[200]} fontSize="12.5px" sx={NUMERIC}>{value ? formatDate(value) : "-"}</Typography>,
    },
    {
      field: "takenFrom", headerName: "Taken From", flex: 1.1, minWidth: 170,
      valueGetter: (params) => params.row.sourceMachineSerial || params.row.takenFrom?.companyName || params.row.sourceKind || "",
      renderCell: ({ row }) =>
        row.takenFrom ? (
          <Tooltip title={[row.transferNote, row.impactAssessment && `Impact: ${row.impactAssessment}`].filter(Boolean).join(" · ") || "Taken from this client's holding"}>
            <span>
              <Tag
                icon={<SwapHorizOutlinedIcon sx={{ fontSize: 14 }} />}
                label={row.sourceMachineSerial ? `${row.takenFrom.companyName} / ${row.sourceMachineSerial}` : row.takenFrom.companyName}
                bg={colors.redAccent[800]} color={colors.redAccent[200]}
              />
            </span>
          </Tooltip>
        ) : (
          <Typography color={a11y.muted} fontSize="12.5px">
            {row.sourceKind === "own_allocation" ? "Recipient allocation" : row.sourceKind === "general_stock" ? "General stock" : "-"}
          </Typography>
        ),
    },
    {
      field: "loggedBy", headerName: "Logged By", flex: 0.9, minWidth: 130,
      valueGetter: (params) => (params.row.user ? `${params.row.user.firstName} ${params.row.user.surname}` : "-"),
      renderCell: ({ value }) => <Typography noWrap fontSize="12.5px" color={colors.grey[200]}>{value}</Typography>,
    },
    {
      // Each file icon is clickable when downloads are allowed and the file is clean.
      field: "attachments", headerName: "Files", flex: 0.8, minWidth: 110, sortable: false,
      renderCell: ({ row }) => {
        const atts = row.attachments || [];
        if (atts.length === 0) return <Typography color={a11y.muted} fontSize="12px">-</Typography>;
        return (
          <Box display="flex" gap="2px" alignItems="center" flexWrap="wrap">
            {atts.map((file, i) => {
              const Icon = fileIcon(file.name);
              const info = `${file.name} · ${file.mimetype ?? "Unknown type"} · ${file.size ?? "Unknown"} bytes · ${file.scanStatus ?? "pending"}`;
              return canDownload && file.scanStatus === "clean" ? (
                <Tooltip key={i} title={info}>
                  <IconButton size="small" aria-label={`Download ${file.name}`} onClick={() => handleFileClick(file)} sx={{ color: a11y.link, "&:hover": { backgroundColor: ui.hover } }}>
                    <Icon sx={{ fontSize: "17px" }} />
                  </IconButton>
                </Tooltip>
              ) : (
                <Tooltip key={i} title={`${info} (not downloadable)`}>
                  <span><IconButton size="small" disabled aria-label={`${file.name}, not downloadable`}><Icon sx={{ fontSize: "17px", color: colors.grey[600] }} /></IconButton></span>
                </Tooltip>
              );
            })}
          </Box>
        );
      },
    },

    // ── row-level delete — lock icon for non-superadmins ───────────────────
    {
      field: "actions",
      headerName: "",
      width: 60,
      sortable: false,
      renderCell: ({ row }) =>
        canDelete ? (
          <Tooltip title="Delete entry">
            <IconButton
              size="small"
              onClick={() => handleDelete(row._id)}
              sx={{ color: colors.redAccent[400] }}
            >
              <DeleteOutlineOutlinedIcon sx={{ fontSize: "16px" }} />
            </IconButton>
          </Tooltip>
        ) : (
          <Tooltip title="Superadmin access required to delete">
            <span>
              <IconButton size="small" disabled sx={{ color: colors.grey[700] }}>
                <LockOutlinedIcon sx={{ fontSize: "16px" }} />
              </IconButton>
            </span>
          </Tooltip>
        ),
    },
  ];


  // ── render ─────────────────────────────────────────────────────────────────
  return (
    <Box m="20px">
      <Header title="SUPPLY" subtitle="Goods Supplied to Clients" />

      

      {/* ── stats bar ──────────────────────────────────────────────────────── */}
      <Stack direction="row" spacing={2} mt="24px" flexWrap="wrap" gap="12px">
        <StatCard
          icon={<Inventory2OutlinedIcon />}
          label="Total Entries"
          value={rows.length}
          accent={colors.greenAccent[500]}
          colors={colors}
        />
        <StatCard
          icon={<NumbersOutlinedIcon />}
          label="Total Units Supplied"
          value={totalQty.toLocaleString()}
          accent={colors.blueAccent[400]}
          colors={colors}
        />
        <StatCard
          icon={<LocalShippingOutlinedIcon />}
          label="Clients Served"
          value={uniqueClients}
          accent={colors.grey[400]}
          colors={colors}
        />
        <StatCard
          icon={<SwapHorizOutlinedIcon />}
          label="Units Owed to Clients"
          value={totalOwed.toLocaleString()}
          accent={totalOwed > 0 ? colors.redAccent[400] : colors.grey[500]}
          colors={colors}
        />
      </Stack>

      {/* ── log new supply form — always visible ───────────────────────────── */}
      <Box
        mt="24px" mb="16px"
        backgroundColor={colors.primary[400]}
        borderRadius="6px"
        overflow="hidden"
      >
        <Box
          display="flex" justifyContent="space-between" alignItems="center"
          p="12px 16px"
          sx={{ cursor: "pointer" }}
          onClick={() => (formOpen ? setFormOpen(false) : openFormIfAuthorised())}
        >
          <Box display="flex" alignItems="center" gap="8px">
            <AddOutlinedIcon sx={{ color: canLogSupply ? colors.greenAccent[400] : colors.grey[600], fontSize: "18px" }} />
            <Typography color={canLogSupply ? colors.grey[100] : colors.grey[500]} fontWeight="600" fontSize="14px">
              Log New Supply
              {!canLogSupply && (
                <Typography component="span" fontSize="11px" color={colors.grey[600]} ml="8px">
                  (supply access required)
                </Typography>
              )}
            </Typography>
          </Box>
          <IconButton size="small" sx={{ color: canLogSupply ? colors.greenAccent[400] : colors.grey[600] }}>
            {formOpen ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
          </IconButton>
        </Box>

        <Collapse in={formOpen}>
          <Box
            p="16px"
            display="grid"
            gridTemplateColumns="repeat(3, 1fr)"
            gap="16px"
            borderTop={`1px solid ${colors.primary[300]}`}
          >
            <TextField
              variant="filled" label="Goods Supplied" name="goodsSupplied"
              value={form.goodsSupplied} onChange={handleChange} fullWidth
              error={!!formError && !form.goodsSupplied}
            />
            <TextField
              variant="filled" label="Serial Number" name="serialNumber"
              value={form.serialNumber} onChange={handleChange} fullWidth
              error={!!formError && !form.serialNumber}
            />
            <TextField
              variant="filled" label="Quantity" name="quantity" type="number"
              value={form.quantity} onChange={handleChange} fullWidth
              error={!!formError && (!form.quantity || Number(form.quantity) <= 0)}
            />
            <TextField
              variant="filled" label="Supply Date" name="supplyDate" type="date"
              InputLabelProps={{ shrink: true }}
              value={form.supplyDate} onChange={handleChange}
              fullWidth error={!!formError && !form.supplyDate}
            />
            <TextField
              select variant="filled" label="Client" name="clientId"
              value={form.clientId} onChange={handleChange}
              fullWidth error={!!formError && !form.clientId}
            >
              {clients.map((c) => (
                <MenuItem key={c.id} value={c.id}>{c.companyName}</MenuItem>
              ))}
            </TextField>

            {/* ── file attachments — real file picker ──────────────────────── */}
            <Box display="flex" alignItems="center" gap="8px">
              <Button
                component="label"
                variant="outlined"
                startIcon={<AttachFileOutlinedIcon />}
                sx={{
                  height: "56px", flex: 1,
                  borderColor: colors.grey[600], color: colors.grey[300],
                  textTransform: "none", fontSize: "13px",
                  justifyContent: "flex-start", px: "14px",
                }}
              >
                {attachments.length > 0
                  ? `${attachments.length} file${attachments.length !== 1 ? "s" : ""} selected`
                  : "Attach Files (optional)"}
                <input type="file" multiple hidden onChange={handleFileChange} />
              </Button>
              {attachments.length > 0 && (
                <Tooltip title="Clear selected files">
                  <IconButton
                    size="small"
                    onClick={() => setAttachments([])}
                    sx={{ color: colors.redAccent[400] }}
                  >
                    <DeleteOutlineOutlinedIcon sx={{ fontSize: "18px" }} />
                  </IconButton>
                </Tooltip>
              )}
            </Box>

            {/* Show selected filenames so user can confirm before submitting */}
            {attachments.length > 0 && (
              <Box sx={{ gridColumn: "span 3", display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {attachments.map((f, i) => (
                  <Chip
                    key={i}
                    label={f.name}
                    size="small"
                    onDelete={() => setAttachments((prev) => prev.filter((_, idx) => idx !== i))}
                    sx={{
                      backgroundColor: colors.blueAccent[800],
                      color: colors.blueAccent[200],
                      fontSize: "11px",
                    }}
                  />
                ))}
              </Box>
            )}

            {/* ── select which owner allocation supplies the stock ──────── */}
            <TextField
              select variant="filled" label="Stock Source Allocation" name="sourceOwnerId"
              value={form.sourceOwnerId} onChange={handleChange}
              fullWidth
              helperText="Blank uses General Stock. Select the receiving client to issue from its own allocation. Selecting another client creates a cross-client borrowing obligation."
            >
              <MenuItem value="">General Stock</MenuItem>
              {clients
                .filter((c) => canTransfer || String(c.id) === String(form.clientId))
                .map((c) => (
                  <MenuItem key={c.id} value={c.id}>{c.companyName}{String(c.id) === String(form.clientId) ? " (receiving client)" : ""}</MenuItem>
                ))}
            </TextField>
            {form.sourceOwnerId && String(form.sourceOwnerId) !== String(form.clientId) && (
              <TextField
                variant="filled" label="Cross-client borrowing reason (required)" name="transferNote"
                value={form.transferNote} onChange={handleChange}
                fullWidth sx={{ gridColumn: "span 2" }}
                inputProps={{ maxLength: 300 }}
                error={!!formError && !form.transferNote.trim()}
                helperText={canTransfer
                  ? "The source client will be recorded as owed this quantity until stock is replaced."
                  : "Only administrators and superadmins can use another client's allocation."}
              />
            )}

            <Box
              display="flex" alignItems="center" justifyContent="flex-end"
              gap="10px" sx={{ gridColumn: "span 3" }}
            >
              <Button
                size="small" variant="outlined"
                onClick={handleCancelForm}
                sx={{ borderColor: colors.grey[600], color: colors.grey[300], textTransform: "none" }}
              >
                Cancel
              </Button>
              <Button
                variant="contained" color="secondary"
                onClick={handleSubmit}
                disabled={false}
                sx={{ height: "40px", px: "24px", textTransform: "none" }}
              >
                Log Supply
              </Button>
            </Box>

            {formError && (
              <Box sx={{ gridColumn: "span 3" }}>
                <Alert severity="error" sx={{ fontSize: "12px", py: "2px" }}>
                  {formError}
                </Alert>
              </Box>
            )}
          </Box>
        </Collapse>
      </Box>

      {/* ── owed to clients ───────────────────────────────────────────────── */}
      <Box
        mb="16px"
        backgroundColor={colors.primary[400]}
        borderRadius="6px"
        overflow="hidden"
        borderLeft={`3px solid ${owed.length > 0 ? colors.redAccent[400] : colors.grey[600]}`}
      >
        <Box
          display="flex" justifyContent="space-between" alignItems="center"
          p="12px 16px" sx={{ cursor: "pointer" }}
          onClick={() => setOwedOpen(!owedOpen)}
        >
          <Box display="flex" alignItems="center" gap="8px">
            <SwapHorizOutlinedIcon sx={{ color: owed.length > 0 ? colors.redAccent[400] : colors.grey[500], fontSize: "18px" }} />
            <Typography color={colors.grey[100]} fontWeight="600" fontSize="14px">
              Owed to Clients
            </Typography>
            {owed.length > 0 && (
              <Chip
                label={`${owed.length} item${owed.length !== 1 ? "s" : ""} · ${totalOwed.toLocaleString()} units`}
                size="small"
                sx={{ backgroundColor: colors.redAccent[800], color: colors.redAccent[200], fontSize: "11px", height: "20px" }}
              />
            )}
          </Box>
          <IconButton size="small" sx={{ color: colors.grey[400] }}>
            {owedOpen ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
          </IconButton>
        </Box>

        <Collapse in={owedOpen}>
          <Box borderTop={`1px solid ${colors.primary[300]}`} p="8px 16px 16px">
            {owed.length === 0 ? (
              <Typography color={colors.grey[500]} fontSize="13px" py="12px">
                Nothing owed. When stock held for one client is supplied to another, it appears here until it is replaced.
              </Typography>
            ) : (
              <TableContainer sx={{ maxHeight: 280 }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      {["Client we owe", "System Serial", "Goods", "Owed", "Last Taken", ""].map((h) => (
                        <TableCell
                          key={h || "action"}
                          sx={{ backgroundColor: colors.primary[400], color: colors.grey[300], fontSize: "11px", fontWeight: 700, borderBottom: `1px solid ${colors.primary[300]}` }}
                        >
                          {h}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {owed.map((o) => {
                      const cell = { fontSize: "12px", color: colors.grey[100], borderBottom: `1px solid ${colors.primary[300]}` };
                      return (
                        <TableRow key={`${o.client?.id ?? o.client?._id}-${o.partNumber}`}>
                          <TableCell sx={cell}>{o.client?.companyName}</TableCell>
                          <TableCell sx={{ ...cell, fontFamily: "monospace" }}>{o.partNumber}</TableCell>
                          <TableCell sx={cell}>{o.goodsSupplied}</TableCell>
                          <TableCell sx={{ ...cell, color: colors.redAccent[300], fontWeight: 700 }}>
                            -{Number(o.owed).toLocaleString()}
                          </TableCell>
                          <TableCell sx={{ ...cell, color: colors.grey[400] }}>
                            {o.lastTakenAt ? formatDate(o.lastTakenAt) : "—"}
                          </TableCell>
                          <TableCell sx={{ ...cell, textAlign: "right" }}>
                            <Tooltip title={canTransfer ? "" : "Administrator access required"}>
                              <span>
                                <Button
                                  size="small" variant="outlined"
                                  startIcon={<CheckCircleOutlineIcon />}
                                  onClick={() => openRepay(o)}
                                  sx={{
                                    fontSize: "11px", textTransform: "none",
                                    borderColor: canTransfer ? colors.greenAccent[600] : colors.grey[700],
                                    color: canTransfer ? colors.greenAccent[400] : colors.grey[600],
                                  }}
    {
      field: "displayStatus", headerName: "Status", flex: 1, minWidth: 150,
      renderCell: ({ row }) => {
        const look = statusLook(row.status, colors, a11y);
        return (
          <Tooltip title={row.hasPendingReversal ? "A reversal is waiting for approval" : ""}>
            <span><Tag label={row.hasPendingReversal ? `${row.displayStatus} · reversal pending` : row.displayStatus} bg={look.bg} color={look.text} /></span>
          </Tooltip>
        );
      },
    },
    // reverse / replace (Super Admin), withdraw (requester), delete (never posted only)
    {
      field: "actions", headerName: "", width: 110, sortable: false, hideable: false,
      renderCell: ({ row }) => {
        const e = row.entry;
        const act = (title, onClick, icon, color) => (
          <Tooltip title={title}><IconButton size="small" aria-label={title} onClick={onClick} sx={{ color, "&:hover": { backgroundColor: ui.hover } }}>{icon}</IconButton></Tooltip>
        );
        const buttons = [];
        const reversible = e.status === "posted" && e.lines?.some((l) => l.status === "posted" && !l.legacy) && !row.hasPendingReversal;
        if (reversible) {
          buttons.push(canDelete
            ? act("Reverse this supply", () => setReversalRow(e), <UndoOutlinedIcon sx={{ fontSize: "17px" }} />, a11y.danger)
            : <Tooltip key="lock" title="Super Admin access required to reverse"><span><IconButton size="small" disabled aria-label="Super Admin access required to reverse"><LockOutlinedIcon sx={{ fontSize: "17px", color: colors.grey[600] }} /></IconButton></span></Tooltip>);
        }
        // a correction is a linked replacement of a fully reversed entry
        if (canDelete && e.status === "reversed" && !e.replacedBy) {
          buttons.push(act("Log a replacement", () => openFormIfAuthorised(e), <ReplayOutlinedIcon sx={{ fontSize: "17px" }} />, a11y.accent));
        }
        if (e.status === "pending_approval" && isMine(e)) {
          buttons.push(act("Withdraw this request", () => withdrawEntry(e), <CancelOutlinedIcon sx={{ fontSize: "17px" }} />, colors.grey[200]));
        }
        if (canDelete && (e.status === "rejected" || e.status === "withdrawn")) {
          buttons.push(act("Delete (never posted)", () => deleteEntry(e), <DeleteOutlineOutlinedIcon sx={{ fontSize: "17px" }} />, a11y.danger));
        }
        return <Box display="flex">{buttons.map((b, i) => <span key={i}>{b}</span>)}</Box>;
      },
    },
    // Still available from the Columns menu; hidden by default because the Goods cell already shows them.
    { field: "itemType", headerName: "Type", width: 100, valueGetter: (params) => itemTypeLabel(params.row.itemType) },
    { field: "partNumber", headerName: "Part No.", flex: 0.8, renderCell: ({ row }) => (hasPartNumber(row.itemType) && row.partNumber ? row.partNumber : "") },
    { field: "stockCode", headerName: "Stock code", width: 110 },
  ];

  // ── reusable fragments ─────────────────────────────────────────────────────
  const emptyBox = (icon, title, action) => (
    <Box py="60px" px="20px" display="flex" flexDirection="column" alignItems="center" textAlign="center" backgroundColor={colors.primary[400]} sx={{ borderRadius: "8px", border: `1px solid ${ui.line}` }}>
      {icon}
      <Typography color={colors.grey[200]} fontSize="15px" fontWeight={600} mt="10px">{title}</Typography>
      {action}
    </Box>
  );

  const errorBox = (
    <Box py="50px" px="20px" display="flex" flexDirection="column" alignItems="center" textAlign="center" backgroundColor={colors.primary[400]} role="alert" sx={{ borderRadius: "8px", border: `1px solid ${ui.line}` }}>
      <ErrorOutlineIcon sx={{ fontSize: 40, color: colors.redAccent[400] }} />
      <Typography color={colors.grey[100]} fontSize="15px" fontWeight={600} mt="10px">Couldn't load supply history</Typography>
      <Typography color={a11y.muted} fontSize="13px" mt="4px" sx={{ maxWidth: 420 }}>{String(loadError)}</Typography>
      <Button size="small" variant="outlined" onClick={refreshAll} sx={{ ...btnNeutral(colors, ui), mt: "14px" }}>Try again</Button>
    </Box>
  );

  const skeletons = (
    <Box role="status" display="flex" flexDirection="column" gap="12px">
      <Box display="flex" alignItems="center" gap="10px" py="4px">
        <CircularProgress size={18} color="secondary" aria-hidden="true" />
        <Typography color={a11y.muted} fontSize="13px">Loading supply history…</Typography>
      </Box>
      {[0, 1, 2].map((i) => (
        <Box key={i} aria-hidden="true" backgroundColor={colors.primary[400]} sx={{ borderRadius: "8px", border: `1px solid ${ui.line}`, borderLeft: `4px solid ${ui.lineStrong}`, p: "18px 20px" }}>
          <Skeleton variant="text" width="40%" height={24} />
          <Skeleton variant="text" width="22%" height={18} />
          <Skeleton variant="rounded" height={40} sx={{ mt: "14px" }} />
        </Box>
      ))}
    </Box>
  );

  const owedRows = owed.filter((o) => owedType === "all" || (o.owedToType ?? (o.machineAssignment ? "machine" : "client")) === owedType);
  const th = { backgroundColor: colors.primary[400], color: a11y.muted, fontSize: "12px", fontWeight: 700, borderBottom: `1px solid ${ui.lineStrong}`, whiteSpace: "nowrap" };
  const td = { fontSize: "13px", color: colors.grey[100], borderBottom: `1px solid ${ui.line}`, ...NUMERIC };


  // ── render ─────────────────────────────────────────────────────────────────
  return (
    <Box
      m="20px" component="section" aria-label="Supply"
      sx={{
        "& :focus-visible": { outline: `3px solid ${a11y.link}`, outlineOffset: "2px" },
        ...fieldStyles,
      }}
    >
      <Header title="SUPPLY" subtitle="Goods Supplied to Clients" />
      <Box role="status" aria-live="polite" aria-atomic="true" sx={visuallyHidden}>{announcement}</Box>

      {/* STATS */}
      <Box
        mt="24px" display="grid" gap="10px"
        gridTemplateColumns={{ xs: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" }}
      >
        <StatCard
          icon={<Inventory2OutlinedIcon />} label="Posted entries" value={postedCount}
          accent={colors.greenAccent[500]} colors={colors} ui={ui} muted={a11y.muted}
        />
        <StatCard
          icon={<NumbersOutlinedIcon />} label="Net units" value={totalQty}
          hint={`${unitsByType.part ?? 0} parts · ${unitsByType.consumable ?? 0} consumables`}
          accent={colors.blueAccent[400]} colors={colors} ui={ui} muted={a11y.muted}
        />
        <StatCard
          icon={<LocalShippingOutlinedIcon />} label="Clients served" value={uniqueClients}
          accent={a11y.muted} colors={colors} ui={ui} muted={a11y.muted}
        />
        <StatCard
          icon={<SwapHorizOutlinedIcon />} label="Outstanding units"
          value={canTransfer ? totalOwed.toLocaleString() : "-"}
          hint={canTransfer ? undefined : "Restricted"}
          accent={totalOwed > 0 && canTransfer ? colors.redAccent[400] : a11y.muted}
          colors={colors} ui={ui} muted={a11y.muted}
        />
      </Box>
      <Typography fontSize="12px" color={a11y.muted} mt="8px">
        Totals cover the supply history you are authorized to see.
      </Typography>

      {/* ACTIONS: one primary action, approvals, and the rarely used tools in a menu */}
      <Box mt="20px" display="flex" gap="10px" flexWrap="wrap" alignItems="center">
        <Button
          variant="contained" color="secondary" startIcon={<AddOutlinedIcon />}
          onClick={() => openFormIfAuthorised()} sx={{ ...btnBase, px: "20px", minHeight: { xs: 44, sm: 40 } }}
        >
          Log New Supply
        </Button>
        <Button
          variant="outlined" startIcon={<FactCheckOutlinedIcon />} onClick={() => setApprovalsOpen(true)}
          sx={{ ...btnNeutral(colors, ui), minHeight: { xs: 44, sm: 40 } }}
        >
          {superAdmin ? "Waiting for approval" : "My requests"}
          {pendingCount > 0 && (
            <Box
              component="span" sx={{
                ml: "8px", minWidth: 20, height: 20, px: "6px", borderRadius: "10px", display: "inline-flex",
                alignItems: "center", justifyContent: "center", fontSize: "11.5px", fontWeight: 700,
                backgroundColor: colors.blueAccent[700], color: colors.blueAccent[100], ...NUMERIC,
              }}
            >
              {pendingCount}
            </Box>
          )}
        </Button>
        {manageItems.length > 0 && (
          <>
            <Button
              variant="outlined" startIcon={<TuneOutlinedIcon />} endIcon={<KeyboardArrowDownIcon />}
              aria-haspopup="menu" aria-expanded={!!manageAnchor} aria-controls="supply-manage-menu"
              onClick={(e) => setManageAnchor(e.currentTarget)}
              sx={{ ...btnNeutral(colors, ui), minHeight: { xs: 44, sm: 40 } }}
            >
              Manage
            </Button>
            <Menu
              id="supply-manage-menu" anchorEl={manageAnchor} open={!!manageAnchor} onClose={() => setManageAnchor(null)}
              PaperProps={{ sx: { ...menuPaper, minWidth: 220 } }}
            >
              {manageItems.map((m) => (
                <MenuItem key={m.key} onClick={() => { setManageAnchor(null); m.run(); }}>
                  <ListItemIcon sx={{ color: a11y.muted, minWidth: "32px !important" }}>{m.icon}</ListItemIcon>
                  {m.label}
                </MenuItem>
              ))}
            </Menu>
          </>
        )}
        {!canLogSupply && (
          <Typography fontSize="12px" color={a11y.muted} display="inline-flex" alignItems="center" gap="4px">
            <LockOutlinedIcon aria-hidden="true" sx={{ fontSize: 14 }} />
            Supply access required to log a supply
          </Typography>
        )}
      </Box>

      <Box
        mt="12px" mb="16px" display="flex" alignItems="flex-start" gap="8px" px="12px" py="8px"
        sx={{ borderRadius: "8px", backgroundColor: ui.wash, border: `1px solid ${ui.line}`, maxWidth: "fit-content" }}
      >
        <InfoOutlinedIcon aria-hidden="true" sx={{ fontSize: 16, mt: "1px", color: a11y.link }} />
        <Typography fontSize="12.5px" color={colors.grey[200]}>
          A new supply, repayment or reversal changes stock only after a different Super Admin approves it.
        </Typography>
      </Box>

      {/* WAITING FOR APPROVAL: Super Admins see it at a glance */}
      {superAdmin && pendingCount > 0 && (
        <Panel
          accent={colors.blueAccent[400]} colors={colors} ui={ui}
          title={`${pendingCount} ${pendingCount === 1 ? "request is" : "requests are"} waiting for approval`}
          action={
            <Button size="small" variant="outlined" onClick={() => setApprovalsOpen(true)} sx={btnNeutral(colors, ui)}>
              Review requests
            </Button>
          }
        >
          <Typography fontSize="12.5px" color={a11y.muted} mt="2px">
            You can approve requests that someone else raised. Your own need a different Super Admin.
          </Typography>
        </Panel>
      )}

      {/* OWED TO CLIENTS AND MACHINES (collapsible) */}
      <Box mb="20px" backgroundColor={colors.primary[400]} overflow="hidden" sx={{ borderRadius: "8px", border: `1px solid ${ui.line}`, borderLeft: `4px solid ${owed.length > 0 ? colors.redAccent[400] : ui.lineStrong}` }}>
        <Box
          component="button" type="button" aria-expanded={owedOpen} aria-controls="supply-owed-body"
          display="flex" justifyContent="space-between" alignItems="center" width="100%"
          sx={{
            cursor: "pointer", background: "none", border: 0, textAlign: "left", font: "inherit", color: "inherit",
            px: "16px", minHeight: 52, transition: "background-color .15s ease",
            "&:hover": { backgroundColor: ui.hover }, ...calm,
          }}
          onClick={() => setOwedOpen(!owedOpen)}
        >
          <Box display="flex" alignItems="center" gap="10px" flexWrap="wrap">
            <SwapHorizOutlinedIcon aria-hidden="true" sx={{ color: owed.length > 0 ? colors.redAccent[400] : a11y.muted, fontSize: "20px" }} />
            <Typography component="span" color={colors.grey[100]} fontWeight="700" fontSize="14px">Owed to clients and machines</Typography>
            {owed.length > 0 ? (
              <Tag label={`${owed.length} item${owed.length !== 1 ? "s" : ""} · ${totalOwed.toLocaleString()} units`} bg={colors.redAccent[800]} color={colors.redAccent[200]} />
            ) : (
              <Typography component="span" fontSize="12.5px" color={a11y.muted}>Nothing owed</Typography>
            )}
          </Box>
          <Box component="span" aria-hidden="true" sx={{ color: a11y.muted, display: "flex" }}>
            {owedOpen ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
          </Box>
        </Box>

        <Collapse in={owedOpen} id="supply-owed-body">
          <Box borderTop={`1px solid ${ui.line}`} p="16px 20px 20px">
            {owed.length === 0 ? (
              <Typography color={a11y.muted} fontSize="13px" py="8px" sx={{ maxWidth: "70ch" }}>
                Nothing owed. When stock held for one client is supplied to another, it appears here until it is replaced.
              </Typography>
            ) : (
              <>
                <TextField
                  select size="small" label="Owed-to type" value={owedType} onChange={(e) => setOwedType(e.target.value)}
                  SelectProps={selectProps} sx={{ minWidth: 170, mb: "12px", "& .MuiOutlinedInput-root": filterField }}
                >
                  {[["all", "All"], ["client", "Client"], ["machine", "Machine"]].map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
                </TextField>
                <TableContainer sx={{ maxHeight: 320, border: `1px solid ${ui.line}`, borderRadius: "8px" }}>
                  <Table size="small" stickyHeader>
                    <TableHead>
                      <TableRow>
                        {["Client / machine owed", "Stock code / serial", "Goods", "Owed", "Status", "Original borrow", "Latest movement", ""].map((h) => (
                          <TableCell key={h || "action"} sx={th}>{h}</TableCell>
                        ))}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {owedRows.map((o) => (
                        <TableRow key={o.id ?? `${o.client?.id ?? o.client?._id}-${o.serialNumber}-${o.machineAssignment ?? "stock"}`} hover>
                          <TableCell sx={td}>
                            <Typography component="span" fontSize="12px" color={a11y.muted}>{o.machineAssignment ? "Machine: " : "Client: "}</Typography>
                            {o.client?.companyName}{o.sourceMachineSerial ? ` / machine ${o.sourceMachineSerial}` : ""}
                          </TableCell>
                          <TableCell sx={{ ...td, ...mono }}>{o.stockCode || o.serialNumber}</TableCell>
                          <TableCell sx={td}>{o.goodsSupplied}</TableCell>
                          <TableCell sx={{ ...td, color: a11y.danger, fontWeight: 700 }}>-{Number(o.owed).toLocaleString()}</TableCell>
                          <TableCell sx={td}>
                            <Tag label={o.settlementStatus ?? "Outstanding"} color={colors.grey[200]} border={ui.lineStrong} />
                          </TableCell>
                          <TableCell sx={{ ...td, color: a11y.muted }}>{o.firstTakenAt ? formatDate(o.firstTakenAt) : "-"}</TableCell>
                          <TableCell sx={td}>{o.latestMovementAt ? formatDate(o.latestMovementAt) : "-"}</TableCell>
                          <TableCell sx={{ ...td, textAlign: "right" }}>
                            <Tooltip title={canTransfer ? "" : "Administrator access required"}>
                              <span>
                                <Button
                                  size="small" variant="outlined" startIcon={<CheckCircleOutlineIcon />}
                                  onClick={() => openRepay(o)} sx={btnPositiveOutline(colors, a11y)}
                                >
                                  Record repayment
                                </Button>
                              </span>
                            </Tooltip>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
                      ))}
                      {owedRows.length === 0 && (
                        <TableRow><TableCell colSpan={8} sx={{ ...td, color: a11y.muted, textAlign: "center", py: "20px" }}>Nothing owed to this type.</TableCell></TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              </>
            )}
          </Box>
        </Collapse>
      </Box>

      {/* ── search / filter toolbar ────────────────────────────────────────── */}
      <Box
        display="flex" alignItems="center" justifyContent="space-between"
        flexWrap="wrap" gap="12px" mb="12px"
      >
        <Stack direction="row" spacing={1.5} alignItems="center">
          <TextField
            variant="outlined" size="small"
            placeholder="Search goods, part number, client…"
            value={search} onChange={(e) => setSearch(e.target.value)}
            InputProps={{
              startAdornment: (
                <SearchOutlinedIcon sx={{ color: colors.grey[400], mr: "6px", fontSize: "18px" }} />
              ),
            }}
            sx={{
              width: 260,
              "& .MuiOutlinedInput-root": { backgroundColor: colors.primary[400], fontSize: "13px" },
            }}
          />
          <TextField
            select variant="outlined" size="small" label="Client"
            value={clientFilter} onChange={(e) => setClientFilter(e.target.value)}
            sx={{
              minWidth: 160,
              "& .MuiOutlinedInput-root": { backgroundColor: colors.primary[400], fontSize: "13px" },
            }}
          >
            <MenuItem value="all">All Clients</MenuItem>
            {clients.map((c) => (
              <MenuItem key={c.id} value={String(c.id)}>{c.companyName}</MenuItem>
            ))}
          </TextField>
          <Typography color={colors.grey[500]} fontSize="12px" sx={{ whiteSpace: "nowrap" }}>
            {filteredRows.length} / {rows.length} entries
          </Typography>
        </Stack>

        <Stack direction="row" spacing={1} alignItems="center">
          {selectedIds.length > 0 && (
            <>
              <Tooltip title={canDelete ? "" : "Superadmin access required to delete"}>
                <span>
                  <Button
                    size="small" variant="contained"
                    startIcon={<DeleteSweepOutlinedIcon />}
                    onClick={handleBulkDelete}
                    sx={{
                      backgroundColor: canDelete ? colors.redAccent[700] : colors.grey[700],
                      "&:hover": { backgroundColor: canDelete ? colors.redAccent[600] : colors.grey[700] },
                      fontSize: "12px", textTransform: "none",
                    }}
                  >
                    Delete {selectedIds.length} selected
                  </Button>
                </span>
              </Tooltip>
              <Box sx={{ width: "1px", height: "24px", backgroundColor: colors.grey[600] }} />
            </>
          )}

          <Tooltip title={canExport ? "" : "Admin access required to export"}>
            <span>
              <Button
                size="small" variant="outlined"
                startIcon={<FileDownloadOutlinedIcon />}
                onClick={handleExportCSV}
                sx={{
                  borderColor: canExport ? colors.blueAccent[500] : colors.grey[700],
                  color: canExport ? colors.blueAccent[300] : colors.grey[600],
                  fontSize: "12px", textTransform: "none",
                  "&:hover": {
                    borderColor: canExport ? colors.blueAccent[300] : colors.grey[600],
                    backgroundColor: canExport ? colors.blueAccent[900] : "transparent",
                  },
                }}
              >
      {/* VIEW SWITCH */}
      <Box
        role="group" aria-label="History view"
        sx={{ display: "inline-flex", p: "3px", gap: "2px", borderRadius: "8px", backgroundColor: ui.wash, border: `1px solid ${ui.line}` }}
      >
        {[[true, "By entry"], [false, "By line"]].map(([grouped, label]) => (
          <Button
            key={label} size="small" aria-pressed={groupedHistory === grouped} onClick={() => setGroupedHistory(grouped)}
            sx={{
              ...btnBase, px: "16px",
              ...(groupedHistory === grouped
                ? { backgroundColor: colors.blueAccent[700], color: colors.grey[100], "&:hover": { backgroundColor: colors.blueAccent[600] } }
                : { color: colors.grey[200], "&:hover": { backgroundColor: ui.hover } }),
            }}
          >
            {label}
          </Button>
        ))}
      </Box>

      {/* STATUS TABS with exports on the right */}
      <Box
        display="flex" alignItems="flex-end" justifyContent="space-between" flexWrap="wrap" gap="8px 16px" mt="16px" mb="16px"
        sx={{ borderBottom: `1px solid ${ui.line}` }}
      >
        <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap role="group" aria-label="Filter history by status">
          {STATUS_TABS.map(([key, label]) => {
            const active = historyFilters.status === key;
            const tint = key === "posted" ? colors.greenAccent[500] : key === "reversed" ? colors.redAccent[400] : colors.blueAccent[400];
            return (
              <Button
                key={key} size="small" aria-pressed={active} onClick={() => setFilter("status", key)}
                sx={{
                  ...btnBase, px: "14px", borderRadius: "6px 6px 0 0", mb: "-1px", minHeight: { xs: 44, sm: 40 }, ...NUMERIC,
                  fontWeight: active ? 700 : 500, backgroundColor: "transparent",
                  color: active ? colors.grey[100] : a11y.muted,
                  borderBottom: active ? `3px solid ${tint}` : "3px solid transparent",
                  "&:hover": { backgroundColor: ui.hover, color: colors.grey[100] },
                }}
              >
                {label} ({counts[key]})
              </Button>
            );
          })}
        </Stack>
        <Stack direction="row" gap="8px" flexWrap="wrap" pb="6px">
          <Tooltip title={canExport ? "" : "Admin access required to export"}>
            <span>
              <Button size="small" variant="outlined" startIcon={<FileDownloadOutlinedIcon />} onClick={handleExportCSV} disabled={!canExport} sx={btnNeutral(colors, ui)}>
                Export CSV
              </Button>
            </span>
          </Tooltip>

          <Tooltip title={canExport ? "" : "Admin access required to export"}>
            <span>
              <Button
                size="small" variant="outlined"
                startIcon={<FileDownloadOutlinedIcon />}
                onClick={handleExportJSON}
                sx={{
                  borderColor: canExport ? colors.greenAccent[600] : colors.grey[700],
                  color: canExport ? colors.greenAccent[400] : colors.grey[600],
                  fontSize: "12px", textTransform: "none",
                  "&:hover": {
                    borderColor: canExport ? colors.greenAccent[400] : colors.grey[600],
                    backgroundColor: canExport ? colors.greenAccent[900] : "transparent",
                  },
                }}
              >
          <Tooltip title={canExport ? "" : "Admin access required to export"}>
            <span>
              <Button size="small" variant="outlined" startIcon={<FileDownloadOutlinedIcon />} onClick={handleExportJSON} disabled={!canExport} sx={btnNeutral(colors, ui)}>
                Export JSON
              </Button>
            </span>
          </Tooltip>
        </Stack>
      </Box>

      {/* ── data grid ─────────────────────────────────────────────────────── */}
      <Box
        height="60vh"
        sx={{
          "& .MuiDataGrid-root": { border: "none" },
          "& .MuiDataGrid-cell": { borderBottom: "none" },
          "& .MuiDataGrid-columnHeaders": {
            backgroundColor: colors.blueAccent[700],
            borderBottom: "none",
            fontSize: "13px",
          },
          "& .MuiDataGrid-virtualScroller": { backgroundColor: colors.primary[400] },
          "& .MuiDataGrid-footerContainer": {
            borderTop: "none",
            backgroundColor: colors.blueAccent[700],
          },
          "& .MuiCheckbox-root": { color: `${colors.greenAccent[200]} !important` },
          "& .MuiDataGrid-row:hover": { backgroundColor: `${colors.primary[300]}55` },
          "& .MuiDataGrid-overlay": { backgroundColor: colors.primary[400] },
        }}
      >
        <DataGrid
          checkboxSelection
          disableRowSelectionOnClick
          rows={filteredRows}
          columns={columns}
          rowHeight={52}
          getRowId={(row) => row._id}
          onRowSelectionModelChange={(ids) => setSelectedIds(ids)}
          rowSelectionModel={selectedIds}
          slots={{
            toolbar: () => (
              <Box px="8px" pt="6px" display="flex" gap="4px">
                <GridToolbarColumnsButton />
                <GridToolbarDensitySelector />
              </Box>
            ),
            noRowsOverlay: () => (
              <Box
                display="flex" flexDirection="column" alignItems="center"
                justifyContent="center" height="100%" gap="8px"
              >
                <Inventory2OutlinedIcon sx={{ fontSize: 40, color: colors.grey[600] }} />
                <Typography color={colors.grey[500]} fontSize="14px">
                  No supply entries match your filters
                </Typography>
                <Button
                  size="small" onClick={clearFilters}
                  sx={{ color: colors.blueAccent[300], fontSize: "12px", textTransform: "none" }}
                >
                  Clear filters
                </Button>
              </Box>
            ),
          }}
        />
      </Box>

      {/* ── record repayment dialog ──────────────────────────────────────── */}
      <Dialog
        open={repayDialog.open}
        onClose={closeRepay}
        maxWidth="xs"
        fullWidth
        PaperProps={{ sx: { backgroundColor: colors.primary[400] } }}
      >
        <DialogTitle sx={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "15px", fontWeight: 700 }}>
          <CheckCircleOutlineIcon sx={{ color: colors.greenAccent[400] }} />
          Record repayment
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ color: colors.grey[300], fontSize: "13px", mb: "14px" }}>
            Stock replaced for{" "}
            <b>{repayDialog.item?.client?.companyName}</b> —{" "}
            <b>{repayDialog.item?.partNumber}</b> (currently owed: {repayDialog.item?.owed}).
          </DialogContentText>
          <Box display="flex" flexDirection="column" gap="12px">
            <TextField
              variant="filled" label="Quantity replaced" type="number" fullWidth
              value={repayDialog.quantity}
              onChange={(e) => changeRepay("quantity", e.target.value)}
              inputProps={{ min: 1, max: repayDialog.item?.owed }}
            />
            <TextField
              variant="filled" label="Note (optional)" fullWidth
              value={repayDialog.note}
              onChange={(e) => changeRepay("note", e.target.value)}
              inputProps={{ maxLength: 300 }}
            />
            {repayDialog.error && (
              <Alert severity="error" sx={{ fontSize: "12px", py: "2px" }}>{repayDialog.error}</Alert>
            )}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: "24px", pb: "16px", gap: "8px" }}>
          <Button size="small" onClick={closeRepay} disabled={repaying} sx={{ color: colors.grey[400], textTransform: "none" }}>
            Cancel
          </Button>
          <Button
            size="small" variant="contained" color="secondary"
            onClick={confirmRepay} disabled={repaying}
            sx={{ textTransform: "none" }}
          >
            {repaying ? "Saving…" : "Record repayment"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* ── download confirmation dialog ─────────────────────────────────── */}
      <Dialog
        open={downloadDialog.open}
        onClose={closeDownloadDialog}
        PaperProps={{ sx: { backgroundColor: colors.primary[400], minWidth: 340 } }}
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
            sx={{ color: colors.grey[400], textTransform: "none" }}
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

      <Dialog open={confirmDialog.open} onClose={closeConfirmDialog} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <DeleteOutlineOutlinedIcon sx={{ color: colors.redAccent[400] }} />
          {confirmDialog.title}
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ color: colors.grey[300] }}>
            {confirmDialog.message}
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: "24px", pb: "16px", gap: "8px" }}>
          <Button
            size="small" onClick={closeConfirmDialog}
            sx={{ color: colors.grey[400], textTransform: "none" }}
          >
            Cancel
          </Button>
          <Button
            size="small" variant="contained" color="error"
            onClick={submitConfirmDialog}
            sx={{ textTransform: "none" }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* ── access denied / error dialog ─────────────────────────────────── */}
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

      {/* ── toast ────────────────────────────────────────────────────────── */}
      <Snackbar
        open={toast.open}
        autoHideDuration={3000}
        onClose={closeToast}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert severity={toast.severity} onClose={closeToast} sx={{ fontSize: "13px" }}>
          {toast.message}
        </Alert>
      {/* FILTERS */}
      <Box display="flex" alignItems="flex-start" flexWrap="wrap" gap="12px" mb="16px">
        <TextField
          variant="outlined" size="small" placeholder="Search goods, codes, serial, part number, client…"
          value={search} onChange={(e) => setSearch(e.target.value)}
          inputProps={{ "aria-label": "Search supply history by goods, stock code, serial number, part number or client" }}
          InputProps={{ startAdornment: <SearchOutlinedIcon aria-hidden="true" sx={{ color: a11y.muted, mr: "6px", fontSize: "18px" }} /> }}
          sx={{ width: { xs: "100%", sm: 300 }, "& .MuiOutlinedInput-root": filterField }}
        />
        <TextField
          select size="small" label="Client" value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} SelectProps={selectProps}
          sx={{ minWidth: { xs: "100%", sm: 170 }, "& .MuiOutlinedInput-root": filterField }}
        >
          <MenuItem value="all">All clients</MenuItem>
          {clients.map((c) => <MenuItem key={c.id} value={String(c.id)}>{c.companyName}</MenuItem>)}
        </TextField>
        {[
          ["itemType", "Item type", [["all", "All"], ["part", "Part"], ["consumable", "Consumable"]]],
          ["source", "Source", [["all", "All"], ["general_stock", "General stock"], ["own_allocation", "Own allocation"], ["other_client", "Other client"], ["machine", "Machine"]]],
        ].map(([k, label, opts]) => (
          <TextField
            key={k} select size="small" label={label} value={historyFilters[k]} onChange={(e) => setFilter(k, e.target.value)} SelectProps={selectProps}
            sx={{ minWidth: { xs: "100%", sm: 150 }, "& .MuiOutlinedInput-root": filterField }}
          >
            {opts.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
          </TextField>
        ))}
        {[["from", "From"], ["to", "To"]].map(([k, label]) => (
          <TextField
            key={k} type="date" size="small" label={label} InputLabelProps={{ shrink: true }}
            value={historyFilters[k]} onChange={(e) => setFilter(k, e.target.value)}
            sx={{ width: { xs: "calc(50% - 6px)", sm: 160 }, "& .MuiOutlinedInput-root": filterField }}
          />
        ))}
        <Box display="flex" alignItems="center" gap="12px" sx={{ minHeight: 40, ml: { md: "auto" } }}>
          {hasFilters && (
            <Button size="small" onClick={clearFilters} sx={btnGhost(a11y, ui)}>Clear filters</Button>
          )}
          <Typography color={a11y.muted} fontSize="12.5px" sx={{ whiteSpace: "nowrap", ...NUMERIC }} aria-hidden="true">
            {groupedHistory
              ? `${groups.length} ${groups.length === 1 ? "entry" : "entries"}`
              : `${filteredRows.length} of ${rows.length} lines`}
          </Typography>
        </Box>
      </Box>

      {/* BULK ACTIONS (Super Admin, line view) */}
      {superAdmin && !groupedHistory && (
        selectedIds.length > 0 ? (
          <Box
            role="region" aria-label="Bulk actions" display="flex" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap="10px 16px"
            mb="12px" px="16px" py="10px" backgroundColor={colors.primary[400]}
            sx={{ borderRadius: "8px", border: `1px solid ${ui.line}`, borderLeft: `4px solid ${colors.blueAccent[400]}` }}
          >
            <Typography fontSize="13px" fontWeight={600} color={colors.grey[100]} sx={NUMERIC}>
              {selectedIds.length} {selectedIds.length === 1 ? "line" : "lines"} selected
              <Typography component="span" fontSize="12px" color={a11y.muted} sx={{ ml: "8px", fontWeight: 400 }}>up to 100 posted lines per batch</Typography>
            </Typography>
            <Stack direction="row" gap="8px">
              <Button size="small" variant="outlined" onClick={() => setSelectedIds([])} sx={btnNeutral(colors, ui)}>Clear selection</Button>
              <Button size="small" variant="outlined" startIcon={<UndoOutlinedIcon />} onClick={() => setAdditional("bulk")} sx={btnDangerOutline(colors, a11y)}>
                Reverse selected ({selectedIds.length})
              </Button>
            </Stack>
          </Box>
        ) : (
          <Typography fontSize="12px" color={a11y.muted} mb="8px">
            Tick posted lines to reverse them together as one batch.
          </Typography>
        )
      )}

      {/* HISTORY */}
      {loadError && !loading ? errorBox : groupedHistory ? (
        /* ── by entry: one card per supply entry ─────────────────────────── */
        loading ? skeletons : pagedGroups.length === 0 ? (
          rows.length === 0
            ? emptyBox(<Inventory2OutlinedIcon sx={{ fontSize: 40, color: colors.grey[500] }} />, "No supplies have been logged yet", canLogSupply && (
                <Button size="small" variant="outlined" onClick={() => openFormIfAuthorised()} sx={{ ...btnNeutral(colors, ui), mt: "14px" }}>Log the first supply</Button>
              ))
            : emptyBox(<Inventory2OutlinedIcon sx={{ fontSize: 40, color: colors.grey[500] }} />, "No supply entries match your filters", (
                <Button size="small" variant="outlined" onClick={clearFilters} sx={{ ...btnNeutral(colors, ui), mt: "14px" }}>Clear filters</Button>
              ))
        ) : (
          <Box display="flex" flexDirection="column" gap="12px">
            {pagedGroups.map((e) => {
              const look = statusLook(e.status, colors, a11y);
              const open = !!openEntries[e._id];
              const units = (e.lines ?? []).reduce((n, l) => n + (Number(l.quantity) || 0), 0);
              return (
                <Box
                  key={e._id} component="article" aria-label={`Supply entry ${e.refNo}`} backgroundColor={colors.primary[400]} overflow="hidden"
                  sx={{
                    borderRadius: "8px", border: `1px solid ${ui.line}`, borderLeft: `4px solid ${look.edge}`,
                    transition: "border-color .15s ease", "&:hover": { borderColor: ui.lineStrong, borderLeftColor: look.edge }, ...calm,
                  }}
                >
                  <Box sx={{ p: { xs: "16px", sm: "18px 22px" } }}>
                    <Box display="flex" justifyContent="space-between" alignItems="flex-start" gap="10px 16px" flexWrap="wrap">
                      <Box minWidth={0} flex="1 1 260px">
                        <Typography component="h3" color={a11y.accent} fontWeight="700" fontSize="16px" lineHeight={1.35} sx={{ wordBreak: "break-word" }}>
                          {e.client?.companyName ?? "Unknown client"}
                        </Typography>
                        <Typography color={a11y.muted} fontSize="12.5px" mt="4px" sx={NUMERIC}>
                          {e.refNo}
                          {e.replaces ? ` · Replaces ${e.replaces.refNo}` : ""}{e.replacedBy ? ` · Replaced by ${e.replacedBy.refNo}` : ""}
                        </Typography>
                      </Box>
                      <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap justifyContent={{ sm: "flex-end" }}>
                        <Tag label={e.displayStatus ?? e.status} bg={look.bg} color={look.text} />
                        {e.hasPendingReversal && <Tag label="Reversal pending" color={a11y.danger} border={colors.redAccent[500]} />}
                        {(e.attachments?.length ?? 0) > 0 && (
                          <Tag icon={<AttachFileOutlinedIcon sx={{ fontSize: 14 }} />} label={`${e.attachments.length} ${e.attachments.length === 1 ? "file" : "files"}`} color={colors.grey[200]} border={ui.lineStrong} />
                        )}
                      </Stack>
                    </Box>

                    <Box
                      component="dl" m={0} mt="14px" display="grid" gap="12px 20px"
                      gridTemplateColumns={{ xs: "repeat(2, minmax(0, 1fr))", md: "repeat(4, minmax(0, 1fr))" }}
                    >
                      <Meta label="Supply date" colors={colors} muted={a11y.muted}>{entryDate(e)}</Meta>
                      <Meta label="Lines" colors={colors} muted={a11y.muted}>{e.lines?.length ?? 0}</Meta>
                      <Meta label="Total units" colors={colors} muted={a11y.muted}>{units.toLocaleString()}</Meta>
                      <Meta label="Logged by" colors={colors} muted={a11y.muted}>{person(e.user)}</Meta>
                    </Box>

                    <Box display="flex" justifyContent="space-between" alignItems="center" gap="8px" flexWrap="wrap" mt="14px">
                      <Button size="small" variant="outlined" onClick={() => openDetail(e)} sx={btnNeutral(colors, ui)}>
                        Entry details / attachments
                      </Button>
                      <Button
                        size="small" aria-expanded={open} aria-controls={`entry-lines-${e._id}`}
                        endIcon={open ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
                        onClick={() => setOpenEntries((o) => ({ ...o, [e._id]: !o[e._id] }))} sx={{ ...btnGhost(a11y, ui), mr: "-10px" }}
                      >
                        {open ? "Hide lines" : `Show ${e.lines?.length ?? 0} ${e.lines?.length === 1 ? "line" : "lines"}`}
                      </Button>
                    </Box>
                  </Box>

                  <Collapse in={open} id={`entry-lines-${e._id}`}>
                    <TableContainer sx={{ borderTop: `1px solid ${ui.line}` }}>
                      <Table size="small">
                        <TableHead>
                          <TableRow>{["Goods", "Type", "Stock code", "Serial", "Part No.", "Qty", "Source", "Status"].map((h) => <TableCell key={h} sx={{ ...th, backgroundColor: ui.wash }}>{h}</TableCell>)}</TableRow>
                        </TableHead>
                        <TableBody>
                          {e.lines?.map((l) => {
                            const ls = statusLook(l.status === "reversed" ? "reversed" : e.status, colors, a11y);
                            return (
                              <TableRow key={l._id}>
                                <TableCell sx={{ ...td, fontWeight: 600, color: l.status === "reversed" ? a11y.muted : a11y.accent, textDecoration: l.status === "reversed" ? "line-through" : "none" }}>{l.goodsSupplied}</TableCell>
                                <TableCell sx={td}>{itemTypeLabel(l.itemType)}</TableCell>
                                <TableCell sx={td}>{l.stockCode || "-"}</TableCell>
                                <TableCell sx={{ ...td, ...mono }}>{l.serialNumber || "-"}</TableCell>
                                <TableCell sx={td}>{(hasPartNumber(l.itemType) && l.partNumber) || "-"}</TableCell>
                                <TableCell sx={{ ...td, fontWeight: 700 }}>{l.quantity}</TableCell>
                                <TableCell sx={td}>{sourceText(l)}</TableCell>
                                <TableCell sx={td}><Tag label={l.status === "reversed" ? "Reversed" : e.displayStatus ?? l.status} bg={ls.bg} color={ls.text} /></TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  </Collapse>
                </Box>
              );
            })}
            <TablePagination
              component="div" count={groups.length} page={currentPage} rowsPerPage={entrySize}
              rowsPerPageOptions={[10, 25, 50, 100]} labelRowsPerPage="Entries per page"
              onPageChange={(_, p) => setEntryPage(p)}
              onRowsPerPageChange={(e) => { setEntrySize(Number(e.target.value)); setEntryPage(0); }}
              SelectProps={selectProps}
              sx={{ color: a11y.muted, borderTop: `1px solid ${ui.line}`, "& .MuiTablePagination-toolbar": { px: 0 } }}
            />
          </Box>
        )
      ) : (
        /* ── by line: the grid ───────────────────────────────────────────── */
        <Box
          height="64vh" minHeight={420} backgroundColor={colors.primary[400]}
          sx={{
            borderRadius: "8px", border: `1px solid ${ui.line}`, overflow: "hidden",
            "& .MuiDataGrid-root": { border: "none" },
            "& .MuiDataGrid-columnHeaders": { backgroundColor: ui.wash, borderBottom: `1px solid ${ui.lineStrong}`, color: a11y.muted, fontSize: "12px" },
            "& .MuiDataGrid-columnHeaderTitle": { fontWeight: 700 },
            "& .MuiDataGrid-iconSeparator": { color: ui.line },
            "& .MuiDataGrid-columnHeader:focus-within, & .MuiDataGrid-cell:focus-within": { outline: `2px solid ${a11y.link}`, outlineOffset: "-2px" },
            "& .MuiDataGrid-cell": { borderBottom: `1px solid ${ui.line}`, display: "flex", alignItems: "center" },
            "& .MuiDataGrid-virtualScroller": { backgroundColor: colors.primary[400] },
            "& .MuiDataGrid-row:hover": { backgroundColor: ui.hover },
            "& .MuiDataGrid-row.Mui-selected, & .MuiDataGrid-row.Mui-selected:hover": { backgroundColor: alpha(colors.blueAccent[500], 0.16) },
            "& .MuiDataGrid-footerContainer": { borderTop: `1px solid ${ui.line}`, color: a11y.muted },
            "& .MuiTablePagination-root": { color: a11y.muted },
            "& .MuiCheckbox-root": { color: `${a11y.muted} !important` },
            "& .MuiCheckbox-root.Mui-checked, & .MuiCheckbox-root.MuiCheckbox-indeterminate": { color: `${a11y.link} !important` },
            "& .MuiDataGrid-toolbarContainer .MuiButton-root": { color: a11y.link, textTransform: "none", fontSize: "12px", fontWeight: 600 },
            "& .MuiDataGrid-overlay": { backgroundColor: alpha(colors.primary[400], 0.85) },
          }}
        >
          <DataGrid
            disableRowSelectionOnClick
            checkboxSelection={superAdmin}
            isRowSelectable={(params) => params.row.status === "posted" && params.row.entry?.status === "posted" && !params.row.legacy && !params.row.hasPendingReversal}
            rows={filteredRows}
            columns={columns}
            loading={loading}
            rowHeight={60}
            initialState={{
              pagination: { paginationModel: { pageSize: 25, page: 0 } },
              columns: { columnVisibilityModel: { itemType: false, partNumber: false, stockCode: false } },
            }}
            pageSizeOptions={[10, 25, 50, 100]}
            getRowId={(row) => row._id}
            onRowSelectionModelChange={(ids) => setSelectedIds(ids)}
            rowSelectionModel={selectedIds}
            slots={{
              toolbar: () => (
                <Box px="8px" pt="6px" display="flex" gap="4px">
                  <GridToolbarColumnsButton />
                  <GridToolbarDensitySelector />
                </Box>
              ),
              noRowsOverlay: () => (
                <Box display="flex" flexDirection="column" alignItems="center" justifyContent="center" height="100%" gap="8px">
                  <Inventory2OutlinedIcon sx={{ fontSize: 40, color: colors.grey[500] }} />
                  <Typography color={colors.grey[200]} fontSize="15px" fontWeight={600}>
                    {rows.length === 0 ? "No supplies have been logged yet" : "No supply entries match your filters"}
                  </Typography>
                  {rows.length === 0 ? (
                    canLogSupply && <Button size="small" variant="outlined" onClick={() => openFormIfAuthorised()} sx={{ ...btnNeutral(colors, ui), mt: "6px" }}>Log the first supply</Button>
                  ) : (
                    <Button size="small" variant="outlined" onClick={clearFilters} sx={{ ...btnNeutral(colors, ui), mt: "6px" }}>Clear filters</Button>
                  )}
                </Box>
              ),
            }}
          />
        </Box>
      )}

      {/* ── ENTRY DETAILS ─────────────────────────────────────────────────── */}
      {detail && (() => {
        const look = statusLook(detail.status, colors, a11y);
        const reviewer = person(detail.approval?.decidedBy);
        return (
          <Dialog open onClose={closeDetail} fullWidth maxWidth="md" PaperProps={{ sx: paperSx }} aria-labelledby="supply-detail-title">
            <DialogTitle id="supply-detail-title" component="div" sx={{ ...titleSx, justifyContent: "space-between", flexWrap: "wrap" }}>
              <Box display="flex" alignItems="center" gap="12px" flexWrap="wrap" minWidth={0}>
                <Typography component="h2" fontSize="16px" fontWeight={700} sx={NUMERIC}>Supply entry {detail.refNo}</Typography>
                <Tag label={detail.displayStatus ?? detail.status} bg={look.bg} color={look.text} />
              </Box>
            </DialogTitle>
            <DialogContent sx={contentSx}>
              <Box component="dl" m={0} display="grid" gap="14px 24px" gridTemplateColumns={{ xs: "repeat(2, minmax(0, 1fr))", md: "repeat(3, minmax(0, 1fr))" }}>
                <Meta label="Recipient" colors={colors} muted={a11y.muted}>{detail.client?.companyName ?? "-"}</Meta>
                <Meta label="Supplied" colors={colors} muted={a11y.muted}>{entryDate(detail)}</Meta>
                <Meta label="Posted" colors={colors} muted={a11y.muted}>{detail.postedAt ? formatDateTime(detail.postedAt) : "-"}</Meta>
                <Meta label="Initiator" colors={colors} muted={a11y.muted}>{person(detail.user)}</Meta>
                <Meta label="Approval" colors={colors} muted={a11y.muted}>{detail.approval?.status ?? "Legacy"}</Meta>
                <Meta label="Reviewer" colors={colors} muted={a11y.muted}>{reviewer}</Meta>
                <Meta label="Approval ID" colors={colors} muted={a11y.muted}><span style={{ fontFamily: "monospace", fontSize: 12 }}>{detail.approval?._id ?? "-"}</span></Meta>
                <Meta label="Complete ID" colors={colors} muted={a11y.muted} wide>
                  <Box display="flex" alignItems="center" gap="8px" flexWrap="wrap">
                    <span style={{ fontFamily: "monospace", fontSize: 12, wordBreak: "break-all" }}>{detail._id}</span>
                    <Button
                      size="small" startIcon={<ContentCopyOutlinedIcon sx={{ fontSize: 14 }} />} sx={{ ...btnGhost(a11y, ui), minHeight: 28 }}
                      onClick={() => navigator.clipboard.writeText(String(detail._id)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }).catch((e) => setAttachmentError(e.message))}
                    >
                      {copied ? "Copied" : "Copy ID"}
                    </Button>
                  </Box>
                </Meta>
              </Box>

              <Typography component="h3" fontSize="14px" fontWeight={700} color={colors.grey[100]} mt="24px" mb="8px">
                Lines ({detail.lines?.length ?? 0})
              </Typography>
              <Box sx={{ border: `1px solid ${ui.line}`, borderRadius: "8px", overflow: "hidden" }}>
                {detail.lines?.map((l, i) => {
                  const ls = statusLook(l.status === "reversed" ? "reversed" : detail.status, colors, a11y);
                  return (
                    <Box key={l._id} display="flex" justifyContent="space-between" alignItems="flex-start" gap="8px 16px" flexWrap="wrap" p="12px 16px" sx={{ borderTop: i ? `1px solid ${ui.line}` : "none" }}>
                      <Box minWidth={0} flex="1 1 260px">
                        <Typography fontSize="13.5px" fontWeight={700} color={l.status === "reversed" ? a11y.muted : a11y.accent} sx={{ textDecoration: l.status === "reversed" ? "line-through" : "none" }}>
                          {l.goodsSupplied} <Typography component="span" fontSize="13px" fontWeight={600} color={colors.grey[100]} sx={NUMERIC}>× {l.quantity}</Typography>
                        </Typography>
                        <Typography fontSize="12px" color={a11y.muted} mt="2px" sx={{ wordBreak: "break-word" }}>
                          {[itemTypeLabel(l.itemType), l.stockCode, l.serialNumber && `serial ${l.serialNumber}`, hasPartNumber(l.itemType) && l.partNumber && `part ${l.partNumber}`, `source: ${sourceText(l)}`].filter(Boolean).join(" · ")}
                        </Typography>
                      </Box>
                      <Tag label={l.status === "reversed" ? "Reversed" : detail.displayStatus ?? l.status} bg={ls.bg} color={ls.text} />
                    </Box>
                  );
                })}
              </Box>

              <Typography component="h3" fontSize="14px" fontWeight={700} color={colors.grey[100]} mt="24px" mb="8px">
                Attachments ({detail.attachments?.length ?? 0})
              </Typography>
              {(detail.attachments?.length ?? 0) === 0 ? (
                <Typography fontSize="13px" color={a11y.muted}>No files attached to this entry.</Typography>
              ) : (
                <Box sx={{ border: `1px solid ${ui.line}`, borderRadius: "8px", overflow: "hidden" }}>
                  {detail.attachments.map((f, i) => {
                    const Icon = fileIcon(f.name);
                    const key = f.storedName ?? f.name;
                    const removing = removeTarget === key;
                    return (
                      <Box key={key} sx={{ borderTop: i ? `1px solid ${ui.line}` : "none" }}>
                        <Box display="flex" alignItems="center" justifyContent="space-between" gap="8px 16px" flexWrap="wrap" p="10px 16px">
                          <Box display="flex" alignItems="center" gap="10px" minWidth={0} flex="1 1 240px">
                            <Icon aria-hidden="true" sx={{ color: a11y.link, fontSize: 20 }} />
                            <Box minWidth={0}>
                              <Typography fontSize="13px" fontWeight={600} color={colors.grey[100]} sx={{ wordBreak: "break-word" }}>{f.name}</Typography>
                              <Typography fontSize="12px" color={a11y.muted} sx={NUMERIC}>
                                {f.mimetype ?? "Unknown type"} · {f.size ?? "Unknown"} bytes · {f.scanStatus ?? "pending"}
                              </Typography>
                            </Box>
                          </Box>
                          <Stack direction="row" gap="6px">
                            <Button size="small" variant="outlined" startIcon={<DownloadOutlinedIcon />} disabled={!canDownload || f.scanStatus !== "clean"} onClick={() => handleFileClick(f)} sx={btnNeutral(colors, ui)}>
                              Download
                            </Button>
                            {superAdmin && (
                              <Button size="small" variant="outlined" disabled={attachmentBusy || removing} onClick={() => { setRemoveTarget(key); setRemoveReason(""); }} sx={btnDangerOutline(colors, a11y)}>
                                Remove
                              </Button>
                            )}
                          </Stack>
                        </Box>
                        {removing && (
                          <Box p="4px 16px 16px" display="grid" gap="10px">
                            <TextField
                              variant="filled" label="Reason for hiding this attachment" value={removeReason} autoFocus multiline minRows={2} fullWidth
                              onChange={(e) => setRemoveReason(e.target.value)}
                              helperText="The file is hidden, not deleted. The evidence is retained."
                            />
                            <Box display="flex" justifyContent="flex-end" gap="8px" flexWrap="wrap">
                              <Button size="small" variant="outlined" disabled={attachmentBusy} onClick={() => { setRemoveTarget(null); setRemoveReason(""); }} sx={btnNeutral(colors, ui)}>Cancel</Button>
                              <Button
                                size="small" variant="contained" color="error" disabled={attachmentBusy || !removeReason.trim()} sx={btnBase}
                                onClick={() => manage(() => supplyCall(`/supply/${detail._id}/attachments/${encodeURIComponent(f.storedName)}/remove`, "POST", { reason: removeReason.trim(), confirmed: true }))}
                              >
                                Confirm removal
                              </Button>
                            </Box>
                          </Box>
                        )}
                      </Box>
                    );
                  })}
                </Box>
              )}
              {attachmentError && <Alert severity="error" sx={{ mt: "16px", fontSize: "13px" }}>{attachmentError}</Alert>}
            </DialogContent>
            <DialogActions sx={{ ...actionsSx, justifyContent: "space-between" }}>
              <Box>
                {canTransfer && (
                  <Button component="label" size="small" variant="outlined" startIcon={<AttachFileOutlinedIcon />} disabled={attachmentBusy} sx={btnNeutral(colors, ui)}>
                    Add files
                    <input
                      hidden multiple type="file" accept=".pdf,.png,.jpg,.jpeg,.docx,.xlsx"
                      onChange={(e) => {
                        const data = new FormData();
                        Array.from(e.target.files ?? []).forEach((f) => data.append("files", f));
                        manage(() => supplyCall(`/supply/${detail._id}/attachments`, "POST", data));
                      }}
                    />
                  </Button>
                )}
              </Box>
              <Button onClick={closeDetail} variant="outlined" sx={btnNeutral(colors, ui)}>Close</Button>
            </DialogActions>
          </Dialog>
        );
      })()}

      {/* ── approval workflow dialogs ─────────────────────────────────────── */}
      <SupplyRequestDialog open={formOpen} onClose={handleCancelForm} clients={clients} replaceFrom={replaceFrom} onSubmitted={workflowDone} />
      <RepaymentDialog open={repayDialog.open} item={repayDialog.item} onClose={closeRepay} onSubmitted={workflowDone} />
      <ReversalDialog open={!!reversalRow} supply={reversalRow} onClose={() => setReversalRow(null)} onSubmitted={workflowDone} />
      <SettlementReversalDialog open={settlementOpen} onClose={() => setSettlementOpen(false)} onSubmitted={workflowDone} />
      <ApprovalsDialog open={approvalsOpen} onClose={() => setApprovalsOpen(false)} currentUserId={getCurrentUser()?._id ?? getCurrentUser()?.id} onChanged={refreshAll} />

      {additional === "import" && <SupplyImportDialog onClose={() => setAdditional(null)} onSubmitted={workflowDone} />}
      {additional === "writeoff" && <WriteOffDialog onClose={() => setAdditional(null)} onSubmitted={workflowDone} />}
      {additional === "bulk" && <BulkReversalDialog rows={rows.filter((r) => selectedIds.includes(r.id))} onClose={() => setAdditional(null)} onSubmitted={(m) => { setSelectedIds([]); workflowDone(m); }} />}
      {additional === "ledger" && <SupplyLedgerDialog clients={clients} onClose={() => setAdditional(null)} />}
      {additional === "periods" && <AccountingPeriodsDialog onClose={() => setAdditional(null)} />}
      {additional === "reminders" && <ReminderSettingsDialog clients={clients} onClose={() => setAdditional(null)} onSubmitted={workflowDone} />}

      {/* ── download confirmation ─────────────────────────────────────────── */}
      <Dialog open={downloadDialog.open} onClose={closeDownloadDialog} maxWidth="xs" fullWidth PaperProps={{ sx: paperSx }}>
        <DialogTitle sx={titleSx}>
          <DownloadOutlinedIcon aria-hidden="true" sx={{ color: a11y.link }} />
          Download file
        </DialogTitle>
        <DialogContent sx={contentSx}>
          <DialogContentText sx={{ color: colors.grey[200], fontSize: "14px" }}>
            Download <Typography component="span" fontWeight={700} color={a11y.accent} sx={{ wordBreak: "break-word" }}>{downloadDialog.file?.name}</Typography>?
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={actionsSx}>
          <Button size="small" variant="outlined" onClick={closeDownloadDialog} sx={btnNeutral(colors, ui)}>Cancel</Button>
          <Button size="small" variant="contained" color="secondary" startIcon={<DownloadOutlinedIcon />} onClick={handleDownloadConfirm} sx={btnBase}>Download</Button>
        </DialogActions>
      </Dialog>

      {/* ── delete confirmation ───────────────────────────────────────────── */}
      <Dialog open={confirmDialog.open} onClose={closeConfirmDialog} maxWidth="xs" fullWidth PaperProps={{ sx: paperSx }}>
        <DialogTitle sx={titleSx}>
          <DeleteOutlineOutlinedIcon aria-hidden="true" sx={{ color: colors.redAccent[400] }} />
          {confirmDialog.title}
        </DialogTitle>
        <DialogContent sx={contentSx}>
          <DialogContentText sx={{ color: colors.grey[200], fontSize: "14px" }}>{confirmDialog.message}</DialogContentText>
        </DialogContent>
        <DialogActions sx={actionsSx}>
          <Button size="small" variant="outlined" onClick={closeConfirmDialog} sx={btnNeutral(colors, ui)}>Cancel</Button>
          <Button size="small" variant="contained" color="error" onClick={submitConfirmDialog} sx={btnBase}>Delete</Button>
        </DialogActions>
      </Dialog>

      {/* ── access denied / error ─────────────────────────────────────────── */}
      <Dialog open={errorDialog.open} onClose={closeErrorDialog} maxWidth="xs" fullWidth PaperProps={{ sx: paperSx }}>
        <DialogTitle sx={titleSx}>
          <ErrorOutlineIcon aria-hidden="true" sx={{ color: colors.redAccent[400] }} />
          {errorDialog.title}
        </DialogTitle>
        <DialogContent sx={contentSx}>
          <DialogContentText sx={{ color: colors.grey[200], fontSize: "14px" }}>{errorDialog.message}</DialogContentText>
        </DialogContent>
        <DialogActions sx={actionsSx}>
          <Button onClick={closeErrorDialog} variant="contained" color="error" size="small" sx={btnBase}>OK</Button>
        </DialogActions>
      </Dialog>

      {/* ── toast ─────────────────────────────────────────────────────────── */}
      <Snackbar open={toast.open} autoHideDuration={3000} onClose={closeToast} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity={toast.severity} onClose={closeToast} sx={{ fontSize: "13px" }}>{toast.message}</Alert>
      </Snackbar>
    </Box>
  );
};

export default SupplyPage;
