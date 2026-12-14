import { useMemo, useState } from "react";
import { Box, Typography, MenuItem, Alert, IconButton, Tabs, Tab, Chip, Tooltip, DialogContentText, Table, TableHead, TableBody, TableRow, TableCell, TableContainer, CircularProgress, FormControlLabel, Checkbox } from "@mui/material";
import { Button, TextField, Dialog, DialogTitle, DialogContent, DialogActions, useStoreUi } from "./store.ui";
import { DataGrid, GridToolbarContainer, GridToolbarColumnsButton, GridToolbarDensitySelector } from "@mui/x-data-grid";
import { displayId } from "../../utils/displayId";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import AddOutlinedIcon from "@mui/icons-material/AddOutlined";
import SearchOutlinedIcon from "@mui/icons-material/SearchOutlined";
import TuneOutlinedIcon from "@mui/icons-material/TuneOutlined";
import { InputAdornment, Menu, ListItemIcon } from "@mui/material";
import { Tag } from "../supply/supply.ui";
import FileDownloadIcon from "@mui/icons-material/FileDownload";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import Inventory2Icon from "@mui/icons-material/Inventory2";
import LayersIcon from "@mui/icons-material/Layers";
import DeleteOutlineOutlinedIcon from "@mui/icons-material/DeleteOutlineOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import HistoryOutlinedIcon from "@mui/icons-material/HistoryOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import SwapHorizOutlinedIcon from "@mui/icons-material/SwapHorizOutlined";
import UploadFileOutlinedIcon from "@mui/icons-material/UploadFileOutlined";
import Header from "../../components/Header";
import StockOperationsPanel from "./StockOperationsPanel";
import { PAGE_SIZES, useStorePage } from "./store.logic";
import StoreImportDialog from "./StoreImportDialog";
import StoreItemDetails from "./StoreItemDetails";
import StoreAdminDialog from "./StoreAdminDialog";
import ConsumableLines from "./ConsumableLines";
import StoreOwedDialog from "./StoreOwedDialog";
import { RepaymentDialog } from "../supply/supply.workflow";
import { hasPermission, isAdminOrSuper } from "../../utils/auth";
import { useNavigate } from "react-router-dom";
import LocalShippingOutlinedIcon from "@mui/icons-material/LocalShippingOutlined";
import RequestQuoteOutlinedIcon from "@mui/icons-material/RequestQuoteOutlined";
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";

/* =========================================================================
   SUMMARY CARD — small presentational sub-component for the 3 stat tiles
   ========================================================================= */

// Readable names for every movement / ledger event type shown in the history (FSR-STO-027).
const TIMELINE_LABELS = {
  opening: "Opening balance", migration_opening: "Opening balance (migrated)", receipt: "Receipt", transfer_out: "Transfer out", transfer_in: "Transfer in",
  adjustment: "Adjustment", supply_issue: "Supply issued", assignment: "Assigned to machine", assignment_release: "Released from machine",
  assignment_move_out: "Moved away from machine", assignment_move_in: "Moved to machine", correction_out: "Machine-type correction (out)", correction_in: "Machine-type correction (in)",
  repayment: "Repayment received", reversal: "Supply reversed",
};


const InventoryToolbar = () => <GridToolbarContainer sx={{ p: 1, gap: 1 }}><GridToolbarColumnsButton /><GridToolbarDensitySelector /></GridToolbarContainer>;

const humanizeFieldLabel = (value = "") => String(value)
  .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
  .replace(/[_-]+/g, " ")
  .replace(/\s+/g, " ")
  .trim()
  .replace(/^./, (char) => char.toUpperCase());

const formatHistoryValue = (value) => {
  if (value === undefined || value === null || value === "") return "—";
  if (Array.isArray(value)) return value.length ? value.map((entry) => formatHistoryValue(entry)).join(", ") : "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return `${value}`;
  if (value instanceof Date) return value.toLocaleString();
  if (typeof value === "object") {
    if (typeof value.label === "string") return value.label;
    if (typeof value.name === "string") return value.name;
    if (typeof value.companyName === "string") return value.companyName;
    if (typeof value.serialNumber === "string") return value.serialNumber;
    return Object.entries(value)
      .map(([key, nested]) => `${humanizeFieldLabel(key)}: ${formatHistoryValue(nested)}`)
      .join(" · ");
  }
  return String(value);
};

const renderMetadataSnapshot = (snapshot) => {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot) || Object.keys(snapshot).length === 0) {
    return <Typography variant="body2" color="text.secondary">—</Typography>;
  }
  return (
    <Box display="grid" gap={0.75}>
      {Object.entries(snapshot).map(([key, value]) => (
        <Box key={key} sx={{ minWidth: 0 }}>
          <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 700, letterSpacing: 0.1 }}>
            {humanizeFieldLabel(key)}
          </Typography>
          <Typography variant="body2" sx={{ mt: 0.25, overflowWrap: "anywhere" }}>
            {formatHistoryValue(value)}
          </Typography>
        </Box>
      ))}
    </Box>
  );
};

const SummaryCard = ({ icon, label, value, accent, colors, onClick, active, split, ui, a11y }) => (
  <Box
    onClick={onClick}
    // A clickable card is a button: reachable by keyboard and announced as a toggle (WCAG 2.1.1, 4.1.2)
    {...(onClick ? { role: "button", tabIndex: 0, "aria-pressed": Boolean(active), onKeyDown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } } } : {})}
    backgroundColor={colors.primary[400]}
    borderRadius="8px"
    p="16px"
    display="flex"
    alignItems="center"
    gap="14px"
    border={`1px solid ${ui.line}`}
    borderLeft={`3px solid ${accent}`}
    flex="1"
    minWidth={0}
    sx={{
      cursor: onClick ? "pointer" : "default",
      outline: active ? `2px solid ${accent}` : "none",
      "&:hover": onClick ? { backgroundColor: ui.hover } : {},
      "&:focus-visible": { outline: `3px solid ${a11y.link}`, outlineOffset: 2 },
      transition: "outline 0.15s ease",
    }}
  >
    <Box sx={{ color: accent, display: "flex", alignItems: "center", fontSize: "24px", p: 1, borderRadius: "8px", backgroundColor: ui.wash }}>
      {icon}
    </Box>
    <Box>
      <Typography fontSize="24px" lineHeight={1.15} fontWeight="700" color={colors.grey[100]} sx={{ fontVariantNumeric: "tabular-nums" }}> 
        {value}
      </Typography>
      <Typography color={a11y.muted} fontSize="12.5px">
        {label}
      </Typography>
      {onClick && <Typography color={a11y.link} fontSize="11.5px" fontWeight={600}>{active ? "Filter applied" : "Filter inventory"}</Typography>}
      {split && <Typography color={a11y.muted} fontSize="11.5px" data-testid="card-split">{split}</Typography>}
    </Box>
  </Box>
);

/* =========================================================================
   DATAGRID COLUMNS — metadata edits are separate from quantity operations.
   Quantity can only change through the stock operation workflows below.
   ========================================================================= */

const buildColumns = ({
  isAllTab,
  colors,
  canDelete,
  handleDelete,
  canSettle,
  openSettle,
  canEditMetadata,
  openMetadataEditor,
  openHistory,
  openDetails,
}) => [
  { field: "refNo", headerName: "ID", width: 90, renderCell: ({ row }) => displayId(row) },
  {
    field: "itemType",
    headerName: "Item Type",
    width: 125,
    renderCell: ({ value }) => <Tag label={value || "Part"} color={colors.grey[100]} bg={colors.blueAccent[900]} border={colors.blueAccent[700]} />,
  },
  { field: "stockCode", headerName: "Stock Code", flex: 0.95, minWidth: 135, cellClassName: "name-column--cell" },
  { field: "serialNumber", headerName: "System Serial", flex: 1.0, minWidth: 135 },
  { field: "partNumber", headerName: "Manufacturer Part No.", flex: 1.0, minWidth: 135 },
  { field: "machinePart", headerName: "Description", flex: 1.4, minWidth: 220, sortable: true },
  // FSR-STO-060: consumables have no Main/Spare, so the cell shows a dash for them.
  {
    field: "classification", headerName: "Main / Spare", width: 120,
    renderCell: ({ row }) => row.itemType === "Consumable" ? <span aria-label="Not applicable">—</span>
      : row.classification ? <Tag label={row.classification} color={colors.grey[100]} border={colors.grey[700]} />
      : <Tooltip title="Legacy part: a Super Admin must classify it"><Chip size="small" color="warning" label="Unreviewed" /></Tooltip>,
  },
  { field: "assignedMachineText", headerName: "Assigned Machine", flex: 0.9, minWidth: 135, sortable: false,
    renderCell: ({ row }) => row.assignedMachineText || <span style={{ color: colors.grey[600] }}>—</span> },
  {
    field: "clientName",
    headerName: "Owner Allocation",
    flex: 1.1, minWidth: 135,
    renderCell: ({ value }) => value || <span style={{ color: colors.grey[500], fontStyle: "italic" }}>General Stock</span>,
  },
  ...(isAllTab ? [{ field: "machine", headerName: "Machine", flex: 0.9, minWidth: 135 }] : []),
  { field: "assignedQuantity", headerName: "Assigned", width: 90, type: "number", headerAlign: "left", align: "left", sortable: false },
  {
    field: "quantity",
    headerName: "Available",
    width: 132,
    type: "number",
    headerAlign: "left",
    align: "left",
    sortComparator: (a, b) => a - b,
    // FSR-STO-015: the flag is an icon AND text, never colour alone.
    renderCell: ({ row }) => {
      const low = row.lowStock;
      return <Box display="flex" alignItems="center" gap="4px" title={low ? `${row.lowStockLabel} (threshold ${row.lowStockThreshold})` : undefined}>
        <Typography color={low ? colors.redAccent[400] : colors.grey[100]} fontWeight={low ? "700" : "400"}>{row.quantity}</Typography>
        {low && <><WarningAmberIcon fontSize="inherit" sx={{ color: colors.redAccent[400] }} aria-hidden /><Typography fontSize="11px" color={colors.redAccent[400]}>{row.lowStockLabel}</Typography></>}
      </Box>;
    },
  },
  {
    field: "owedQty",
    headerName: "Owed to Clients",
    width: 170,
    type: "number",
    headerAlign: "left",
    align: "left",
    renderCell: ({ row }) => {
      if (!row.owedQty) return <Typography color={colors.grey[600]} fontSize="12px">—</Typography>;
      const detail = row.owedEntries.map((e) => `${e.companyName}: ${e.owed}`).join("\n");
      return (
        <Tooltip title={<Box sx={{ whiteSpace: "pre-line", fontSize: "12px" }}>{`${detail}\nAvailable stock ${row.quantity}; outstanding debt ${row.owedQty} (separate balance)${canSettle ? "\nClick to request repayment" : "\n(Administrator requests repayments)"}`}</Box>}>
          <Chip
            icon={<SwapHorizOutlinedIcon />}
            label={`Owed ${row.owedQty}`}
            size="small"
            onClick={row.catalogSearch ? () => openDetails(row.itemId) : canSettle ? () => openSettle(row.serialNumber, row.machinePart, row.ownerId) : undefined}
            sx={{ backgroundColor: colors.redAccent[800], color: colors.redAccent[200], fontSize: "11px", cursor: canSettle ? "pointer" : "default", "& .MuiChip-icon": { color: colors.redAccent[300], fontSize: "14px" } }}
          />
        </Tooltip>
      );
    },
  },
  { field: "updatedAtDisplay", headerName: "Last Updated", flex: 0.9, minWidth: 135 },
  {
    field: "actions", headerName: "Actions", width: 148, sortable: false, filterable: false, disableColumnMenu: true, hideable: false,
    renderCell: ({ row }) => (
      <Box display="flex" alignItems="center" gap="2px">
        <Tooltip title="Details, assignments and lifecycle">
          <IconButton size="small" aria-label="Open item details" onClick={() => openDetails(row.itemId)} sx={{ color: colors.grey[300] }}>
            <InfoOutlinedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        {canEditMetadata && (
          <Tooltip title="View stock history">
            <IconButton size="small" aria-label="View stock history" onClick={() => openHistory(row.itemId)} sx={{ color: colors.grey[300] }}>
              <HistoryOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
        {canEditMetadata && (
          <Tooltip title="Edit stock item metadata">
            <IconButton size="small" aria-label="Edit stock item metadata" onClick={() => openMetadataEditor(row)} sx={{ color: colors.blueAccent[300] }}>
              <EditOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
        {canDelete ? (
          <Tooltip title="Delete empty stock item">
            <IconButton size="small" aria-label="Delete empty stock item" onClick={() => handleDelete(row.itemId)} sx={{ color: colors.redAccent[400] }}>
              <DeleteOutlineOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        ) : <Tooltip title="Superadmin access required to delete"><span><IconButton size="small" disabled sx={{ color: colors.grey[700] }}><LockOutlinedIcon fontSize="small" /></IconButton></span></Tooltip>}
      </Box>
    ),
  },
];

/* =========================================================================
   MAIN COMPONENT
   ========================================================================= */

const StorePage = () => {
  const { colors, ui, a11y, fieldStyles, panelSx } = useStoreUi();
  const [manageAnchor, setManageAnchor] = useState(null);
  const [operationsOpen, setOperationsOpen] = useState(false);
  const [pendingOperations, setPendingOperations] = useState(0);
  const [historyDialog, setHistoryDialog] = useState({ open: false, loading: false, error: "", itemId: "", data: { metadata: [], movements: [], timeline: [], reconciliation: [] } });
  const [owedOpen, setOwedOpen] = useState(false);
  const navigate = useNavigate();

  const openHistory = async (itemId) => {
    setHistoryDialog({ open: true, loading: true, error: "", itemId, data: { metadata: [], movements: [] } });
    try {
      const response = await fetch(`${process.env.REACT_APP_API_BASE || "http://localhost:5000"}/store/${itemId}/history`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message || "Unable to load stock history.");
      setHistoryDialog(current => current.itemId === itemId ? { ...current, loading: false, error: "", data: body } : current);
    } catch (error) {
      setHistoryDialog(current => current.itemId === itemId ? { ...current, loading: false, error: error.message } : current);
    }
  };

  const {
    rows,
    items,
    reloadItems,
    list,
    summary,
    isAllTab,
    currentMachineType,
    activeTab,
    handleTabChange,
    activeCategories,
    categories,
    loadCategories,
    loadSettings,
    settings,
    paging,
    setPaging,
    sort,
    setSort,
    loading,
    loadError,
    itemTypeFilter,
    setItemTypeFilter,
    classificationFilter,
    setClassificationFilter,
    showArchived,
    setShowArchived,
    consumableLines,
    setConsumableLines,
    assignableMachines,
    serialPreview,
    importOpen,
    closeImport,
    adminOpen,
    setAdminOpen,
    detailsId,
    setDetailsId,
    canAssign,
    isSuper,
    formOpen,
    setFormOpen,
    openFormIfAuthorised,
    form,
    handleFormChange,
    handleAdd,
    submitting,
    handleDelete,
    openMetadataEditor,
    metadataDialog,
    changeMetadata,
    closeMetadataEditor,
    saveMetadata,
    savingMetadata,
    search,
    setSearch,
    lowStockOnly,
    toggleLowStockOnly,
    clearLowStockOnly,
    owedOnly,
    toggleOwedOnly,
    clearOwedOnly,
    totalOwed,
    canSettle,
    openSettle,
    settleDialog,
    closeSettle,
    onRepaymentSubmitted,
    handleExport,
    openImportIfAuthorised,
    confirmDialog,
    confirmBusy,
    closeConfirmDialog,
    submitConfirmDialog,
    successMsg,
    errorDialog,
    closeErrorDialog,
    canAddPart,
    canImport,
    canEditMetadata,
    canDelete,
    canExport,
    clients,
  } = useStorePage();

  // The grid compares these by identity: they must be stable between renders, otherwise a
  // controlled sort/page model re-triggers itself in an endless render loop.
  const gridSort = useMemo(() => [{ field: sort.field, sort: sort.dir }], [sort.field, sort.dir]);
  const gridPagination = useMemo(() => ({ page: paging.page - 1, pageSize: paging.pageSize }), [paging.page, paging.pageSize]);

  const fullColumns = buildColumns({
    isAllTab,
    colors,
    canDelete,
    handleDelete,
    canSettle,
    openSettle,
    canEditMetadata,
    openMetadataEditor,
    openHistory,
    openDetails: setDetailsId,
  });
  // Keep row actions visible near the identity columns, even on narrow screens.
  const columns = [fullColumns[0], fullColumns[fullColumns.length - 1], ...fullColumns.slice(1, -1)];

  return (
    <Box component="section" aria-label="Store" sx={{ m: { xs: 1.5, md: "20px" }, minWidth: 0, ...fieldStyles, "& :focus-visible": { outline: `3px solid ${a11y.link}`, outlineOffset: 2 } }}>
      <Header title="STORE" subtitle="Inventory, owner allocations and stock movements" />
      {successMsg && (
        <Alert severity="success" sx={{ mb: "16px", mt: "8px" }}>
          {successMsg}
        </Alert>
      )}

      {/* ----------------------------------------------------------------
          SUMMARY CARDS
          ---------------------------------------------------------------- */}
      <Box display="grid" gridTemplateColumns={{ xs: "1fr", sm: "repeat(2,minmax(0,1fr))", lg: "repeat(4,minmax(0,1fr))" }} gap="10px" mb="8px" mt="24px" role="group" aria-label="Summary of all records matching the current filters">
        <SummaryCard icon={<Inventory2Icon fontSize="inherit" />} label="Distinct Items" value={summary.total?.distinctItems ?? 0} accent={colors.grey[300]} colors={colors} ui={ui} a11y={a11y}
          split={`Parts ${summary.Part?.distinctItems ?? 0} · Consumables ${summary.Consumable?.distinctItems ?? 0}`} />
        <SummaryCard icon={<LayersIcon fontSize="inherit" />} label="Units on Hand (available)" value={summary.total?.unitsOnHand ?? 0} accent={colors.blueAccent[400]} colors={colors} ui={ui} a11y={a11y}
          split={`Parts ${summary.Part?.unitsOnHand ?? 0} · Consumables ${summary.Consumable?.unitsOnHand ?? 0}`} />
        <SummaryCard icon={<WarningAmberIcon fontSize="inherit" />} label={`Low-stock allocations (parts ≤ ${settings.partLowStockThreshold}, consumables ≤ ${settings.consumableLowStockThreshold})`} value={summary.total?.lowStockAllocations ?? 0} accent={a11y.danger} colors={colors} onClick={toggleLowStockOnly} active={lowStockOnly} ui={ui} a11y={a11y}
          split={`Parts ${summary.Part?.lowStockAllocations ?? 0} · Consumables ${summary.Consumable?.lowStockAllocations ?? 0}`} />
        <SummaryCard icon={<SwapHorizOutlinedIcon fontSize="inherit" />} label="Units Owed to Clients" value={summary.total?.owedUnits ?? totalOwed} accent={(summary.total?.owedUnits ?? totalOwed) > 0 ? a11y.danger : a11y.muted} colors={colors} onClick={toggleOwedOnly} active={owedOnly} ui={ui} a11y={a11y}
          split={`Parts ${summary.Part?.owedUnits ?? 0} · Consumables ${summary.Consumable?.owedUnits ?? 0}`} />
      </Box>
      <Typography variant="caption" display="block" mb="16px" sx={{ color: a11y.muted }}>
        Cards count all {list.total.toLocaleString()} matching record{list.total === 1 ? "" : "s"}, not only the current page. Units on hand are available stock; {summary.total?.assignedUnits ?? 0} more unit(s) are assigned to machines.
      </Typography>

      <Box display="flex" gap={1.25} flexWrap="wrap" alignItems="center" mb={2}>
        <Button variant="contained" color="secondary" startIcon={<AddOutlinedIcon />} onClick={openFormIfAuthorised} sx={{ minHeight: 40 }}>Register Stock Item</Button>
        {(hasPermission("store") || isAdminOrSuper()) && <Button variant="outlined" startIcon={<SwapHorizOutlinedIcon />} onClick={() => setOperationsOpen(true)} sx={{ minHeight: 40 }}>Stock Operations{pendingOperations > 0 && <Chip size="small" label={`${pendingOperations} pending`} sx={{ ml: 1 }} />}</Button>}
        <Button variant="outlined" startIcon={<RequestQuoteOutlinedIcon />} onClick={() => setOwedOpen(true)} sx={{ minHeight: 40 }}>Owed stock</Button>
        <Button variant="outlined" startIcon={<LocalShippingOutlinedIcon />} onClick={() => navigate("/supply")} sx={{ minHeight: 40 }}>Supply / Borrow</Button>
        <Button variant="outlined" startIcon={<TuneOutlinedIcon />} endIcon={<KeyboardArrowDownIcon />} onClick={e => setManageAnchor(e.currentTarget)} aria-haspopup="menu" aria-expanded={Boolean(manageAnchor)} aria-controls={manageAnchor ? "store-manage-menu" : undefined} sx={{ minHeight: 40 }}>Manage</Button>
        <Menu id="store-manage-menu" anchorEl={manageAnchor} open={Boolean(manageAnchor)} onClose={() => setManageAnchor(null)} PaperProps={{ sx: { minWidth: 220, borderRadius: 2, backgroundColor: colors.primary[400], border: `1px solid ${ui.lineStrong}` } }}>
          {canImport && <MenuItem onClick={() => { setManageAnchor(null); openImportIfAuthorised(); }}><ListItemIcon><UploadFileOutlinedIcon fontSize="small" /></ListItemIcon>Import CSV / Excel</MenuItem>}
          <MenuItem onClick={() => { setManageAnchor(null); handleExport(); }}><ListItemIcon><FileDownloadIcon fontSize="small" /></ListItemIcon>Export CSV ({list.total}){!canExport && " · Restricted"}</MenuItem>
          {isSuper && <MenuItem onClick={() => { setManageAnchor(null); setAdminOpen(true); }}><ListItemIcon><SettingsOutlinedIcon fontSize="small" /></ListItemIcon>Store settings</MenuItem>}
        </Menu>
        {!canAddPart && <Typography fontSize="12px" color={a11y.muted}>Store access required to register stock.</Typography>}
      </Box>
      <Box display="flex" gap={1} alignItems="flex-start" sx={{ ...panelSx, p: 1.5, mb: 2, backgroundColor: ui.wash }}>
        <InfoOutlinedIcon fontSize="small" sx={{ color: a11y.link }} />
        <Typography fontSize="13px" color={colors.grey[200]}>Available stock, assigned stock and outstanding debt are separate balances. Transfers and adjustments use the approval workflow.</Typography>
      </Box>
      {owedOnly && (
        <Chip
          label="Showing parts we owe clients — click again to clear"
          onDelete={clearOwedOnly}
          sx={{
            mb: "16px",
            backgroundColor: colors.redAccent[900],
            color: a11y.danger,
            fontWeight: "600",
          }}
        />
      )}

      {lowStockOnly && (
        <Chip
          label="Showing low-stock items only — click again to clear"
          onDelete={clearLowStockOnly}
          sx={{
            mb: "16px",
            backgroundColor: colors.redAccent[900],
            color: a11y.danger,
            fontWeight: "600",
          }}
        />
      )}

      {/* ----------------------------------------------------------------
          MACHINE TYPE TABS (+ All)
          ---------------------------------------------------------------- */}
      <Box sx={{ ...panelSx, overflow: "hidden" }}>
      <Box px={{ xs: 1.5, sm: 2 }} pt={2}>
        <Typography component="h2" fontSize="16px" fontWeight={700}>Inventory register</Typography>
        <Typography color={a11y.muted} fontSize="12.5px">Browse machine categories and filter the matching stock allocations.</Typography>
      </Box>
      <Tabs
        variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile aria-label="Machine categories"
        value={activeTab}
        onChange={handleTabChange}
        sx={{
          px: 1, borderBottom: `1px solid ${ui.line}`,
          "& .MuiTab-root": { color: a11y.muted, fontWeight: 600, textTransform: "none", minHeight: 44 },
          "& .Mui-selected": { color: `${colors.greenAccent[400]} !important` },
          "& .MuiTabs-indicator": { backgroundColor: colors.greenAccent[500] },
        }}
      >
        <Tab value="all" label="All" />
        {activeCategories.map((c) => (
          <Tab key={c.id} value={c.name} label={c.name} />
        ))}
      </Tabs>

      {/* ----------------------------------------------------------------
          SEARCH
          ---------------------------------------------------------------- */}
      <Box p={{ xs: 1.5, sm: 2 }}>
      <TextField
        variant="filled"
        InputProps={{ startAdornment: <InputAdornment position="start"><SearchOutlinedIcon fontSize="small" /></InputAdornment> }}
        label={isAllTab ? "Search all stock items…" : `Search ${currentMachineType} stock items…`}
        helperText="Searches stock code, serial, manufacturer part number, description, client and assigned machine"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        fullWidth
        sx={{ mb: "12px" }}
      />
      <Box display="flex" gap="12px" flexWrap="wrap" alignItems="flex-start" mt={1}>
        <TextField
          select
          size="small"
          label="Item type"
          value={itemTypeFilter}
          onChange={(e) => setItemTypeFilter(e.target.value)}
          helperText=" "
          FormHelperTextProps={{ sx: { minHeight: 18, mt: 0.5 } }}
          sx={{ minWidth: 170, "& .MuiInputBase-root": { minHeight: 40 } }}
        >
          <MenuItem value="">All types</MenuItem><MenuItem value="Part">Parts</MenuItem><MenuItem value="Consumable">Consumables</MenuItem>
        </TextField>
        <TextField
          select
          size="small"
          label="Main / Spare"
          value={classificationFilter}
          onChange={(e) => setClassificationFilter(e.target.value)}
          helperText=" "
          FormHelperTextProps={{ sx: { minHeight: 18, mt: 0.5 } }}
          sx={{ minWidth: 170, "& .MuiInputBase-root": { minHeight: 40 } }}
        >
          <MenuItem value="">Any</MenuItem><MenuItem value="Main">Main</MenuItem><MenuItem value="Spare">Spare</MenuItem>
        </TextField>
        <FormControlLabel sx={{ mt: 0.25 }} control={<Checkbox size="small" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />} label="Show archived" />
        <Button sx={{ mt: 0.25, minHeight: 40 }} onClick={() => { setSearch(""); setItemTypeFilter(""); setClassificationFilter(""); setShowArchived(false); clearLowStockOnly(); clearOwedOnly(); }}>Reset filters</Button>
        <Box flexGrow={1} />
        <Typography variant="body2" role="status" sx={{ color: a11y.muted, alignSelf: "center", mt: { xs: 0, md: 0.5 } }}>
          {list.total === 0 ? "No matching records" : `Showing ${list.rangeStart}–${list.rangeEnd} of ${list.total.toLocaleString()}`}
        </Typography>
      </Box>
      <Typography variant="caption" sx={{ display: "block", mt: -0.75, color: a11y.muted }}>
        {classificationFilter ? "Main / Spare filtering applies only to parts; consumables are excluded automatically." : "Use Main / Spare to narrow parts only. Consumables remain unaffected until that filter is selected."}
      </Typography>
      {loadError && <Alert severity="error" sx={{ mt: 1 }} action={<Button onClick={reloadItems}>Retry</Button>}>{loadError}</Alert>}
      </Box>

      {/* ----------------------------------------------------------------
          TABLE
          ---------------------------------------------------------------- */}
      <Box height="58vh" minHeight={360} sx={{
        borderTop: `1px solid ${ui.line}`,
        "& .MuiDataGrid-root": { border: "none", borderRadius: 0 },
        "& .MuiDataGrid-cell": { borderBottom: `1px solid ${ui.line}`, display: "flex", alignItems: "center" },
        "& .name-column--cell": { color: a11y.accent, fontWeight: 600 },
        "& .MuiDataGrid-columnHeaders": { backgroundColor: ui.wash, color: a11y.muted, fontSize: "12px", borderBottom: `1px solid ${ui.lineStrong}` },
        "& .MuiDataGrid-columnHeaderTitle": { fontWeight: 700 },
        "& .MuiDataGrid-iconSeparator": { color: ui.line },
        "& .MuiDataGrid-row:hover": { backgroundColor: ui.hover },
        "& .MuiDataGrid-cell:focus-within, & .MuiDataGrid-columnHeader:focus-within": { outline: `2px solid ${a11y.link}`, outlineOffset: -2 },
        "& .MuiDataGrid-footerContainer": { borderTop: `1px solid ${ui.line}`, color: a11y.muted },
        "& .MuiDataGrid-toolbarContainer .MuiButton-root": { textTransform: "none", fontWeight: 600, color: a11y.link },
        "& .MuiDataGrid-overlay": { backgroundColor: colors.primary[400] },
      }}>
        <DataGrid
          rows={rows}
          slots={{ toolbar: InventoryToolbar }}
          rowHeight={54}
          columnHeaderHeight={48}
          localeText={{ noRowsLabel: "No inventory records match your filters" }}
          columns={columns}
          loading={loading}
          paginationMode="server"
          sortingMode="server"
          rowCount={list.total}
          paginationModel={gridPagination}
          onPaginationModelChange={(m) => { if (m.page + 1 !== paging.page || m.pageSize !== paging.pageSize) setPaging({ page: m.page + 1, pageSize: m.pageSize }); }}
          pageSizeOptions={PAGE_SIZES}
          sortModel={gridSort}
          onSortModelChange={(m) => {
            const next = m[0] ? { field: m[0].field, dir: m[0].sort } : { field: "createdAt", dir: "desc" };
            if (next.field !== sort.field || next.dir !== sort.dir) setSort(next); // ignore unchanged models, or the grid and this state call each other forever
          }}
          disableRowSelectionOnClick
        />
      </Box>

      </Box>

      <Dialog open={formOpen} onClose={() => { if (!submitting) setFormOpen(false); }} maxWidth="md" fullWidth aria-labelledby="register-stock-title">
        <DialogTitle id="register-stock-title" icon={<AddOutlinedIcon />} subtitle="Register a catalog item and its opening owner balance.">Register Stock Item</DialogTitle>
        <DialogContent>
          <Alert severity="info" variant="outlined" sx={{ mb: 2 }}>Use Stock Operations to change quantities of existing items. The final serial is issued by the server.</Alert>
          <Typography component="h3" fontWeight={700} fontSize="14px" mb={1.5}>Item identity and opening balance</Typography>
          <Box display="grid" gridTemplateColumns={{ xs: "minmax(0,1fr)", sm: "repeat(2,minmax(0,1fr))" }} gap={2}>
            <TextField select required variant="filled" label="Item Type *" name="itemType" value={form.itemType} onChange={handleFormChange} fullWidth>
              <MenuItem value="Part">Part</MenuItem>
              <MenuItem value="Consumable">Consumable</MenuItem>
            </TextField>
            <TextField variant="filled" label="Stock Code *" name="stockCode" value={form.stockCode} onChange={handleFormChange} fullWidth />
            {form.itemType === "Part" && (
              <TextField variant="filled" label="Manufacturer Part Number" name="partNumber" value={form.partNumber} onChange={handleFormChange} fullWidth />
            )}
            <TextField variant="filled" label="Description *" name="machinePart" value={form.machinePart} onChange={handleFormChange} fullWidth />
            <TextField variant="filled" label="Opening Quantity *" name="quantity" type="number" inputProps={{ min: 0, step: 1 }} value={form.quantity} onChange={handleFormChange} fullWidth />
            <TextField
              select
              variant="filled"
              label="Machine Type *"
              name="machine"
              value={form.machine}
              onChange={handleFormChange}
              fullWidth
            >
              {activeCategories.map((c) => (
                <MenuItem key={c.id} value={c.name}>{c.name}</MenuItem>
              ))}
            </TextField>
            <TextField
              variant="filled"
              label="Next System Serial (preview)"
              value={serialPreview.loading ? "Loading…" : serialPreview.value || (serialPreview.error ? "Unavailable" : "")}
              InputProps={{ readOnly: true }}
              inputProps={{ "aria-readonly": true }}
              helperText={serialPreview.error || "Provisional: the server issues the final serial when you save, and another user may receive this one first."}
              // The preview changes when the machine type changes: announce it politely (WCAG 4.1.3)
              FormHelperTextProps={{ role: "status", "aria-live": "polite" }}
              fullWidth
            />
            {form.itemType === "Part" && (
              <TextField select required variant="filled" label="Main or Spare *" name="classification" value={form.classification} onChange={handleFormChange} fullWidth
                helperText={form.classification ? " " : "Required for parts"}>
                <MenuItem value="Main">Main</MenuItem>
                <MenuItem value="Spare">Spare</MenuItem>
              </TextField>
            )}
            <TextField
              select
              variant="filled"
              label="Owner Allocation"
              name="clientId"
              value={form.clientId}
              onChange={handleFormChange}
              fullWidth
            >
              <MenuItem value="">— General stock (no client) —</MenuItem>
              {clients.map((c) => (
                <MenuItem key={c.id} value={c.id}>{c.companyName}</MenuItem>
              ))}
            </TextField>
            {form.itemType === "Part" && form.clientId && (
              <>
                <TextField select variant="filled" label="Assign to machine (optional)" name="assignMachineId" value={form.assignMachineId} onChange={handleFormChange} fullWidth
                  helperText={assignableMachines.length ? "Active machines of this type owned by the client" : "This client has no active machine of this type"}>
                  <MenuItem value="">— Not assigned —</MenuItem>
                  {assignableMachines.map((m) => <MenuItem key={m._id} value={m._id}>{m.serialNumber}</MenuItem>)}
                </TextField>
                {form.assignMachineId && <TextField variant="filled" type="number" label="Quantity to assign" name="assignQuantity" value={form.assignQuantity} onChange={handleFormChange} inputProps={{ min: 1, step: 1 }} fullWidth />}
              </>
            )}
            {form.itemType === "Part" && (
              <ConsumableLines lines={consumableLines} onChange={setConsumableLines} machineLabel={form.machine} />
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button disabled={submitting} onClick={() => setFormOpen(false)}>Cancel</Button>
          <Button variant="contained" color="secondary" onClick={handleAdd} disabled={submitting}>{submitting ? "Registering…" : "Register Item"}</Button>
        </DialogActions>
      </Dialog>

      <StockOperationsPanel
        open={operationsOpen} onClose={() => setOperationsOpen(false)} onPendingCount={setPendingOperations}
        inventory={items}
        clients={clients}
        reloadItems={reloadItems}
      />

      <Dialog open={metadataDialog.open} onClose={savingMetadata ? undefined : closeMetadataEditor} maxWidth="sm" fullWidth aria-labelledby="store-metadata-title">
        <DialogTitle id="store-metadata-title" icon={<EditOutlinedIcon />} subtitle="Update descriptive information without changing balances.">Edit Stock Item Metadata</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ color: a11y.muted, mb: 2 }}>
            Only descriptive catalog metadata can be changed here. Item type, machine type, serial number, owner allocation and quantities remain fixed (a wrong machine type is fixed with a correction request from the details screen); changes are recorded in item history.
          </DialogContentText>
          <Box display="grid" gridTemplateColumns={{ xs: "1fr", sm: "1fr 1fr" }} gap={2}>
            <TextField variant="filled" label="Stock Code" value={metadataDialog.stockCode} onChange={(e) => changeMetadata("stockCode", e.target.value)} fullWidth />
            <TextField variant="filled" label="Description" value={metadataDialog.description} onChange={(e) => changeMetadata("description", e.target.value)} fullWidth />
            {metadataDialog.itemType === "Part" && <>
              <TextField variant="filled" label="Manufacturer Part Number" value={metadataDialog.partNumber} onChange={(e) => changeMetadata("partNumber", e.target.value)} fullWidth />
              {metadataDialog.pendingReview
                ? <Alert severity="warning">Main/Spare is awaiting Super Admin review (Store settings → Legacy data review).</Alert>
                : <TextField select variant="filled" label="Main or Spare" value={metadataDialog.classification} onChange={(e) => changeMetadata("classification", e.target.value)} fullWidth>
                    <MenuItem value="Main">Main</MenuItem><MenuItem value="Spare">Spare</MenuItem>
                  </TextField>}
            </>}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeMetadataEditor} disabled={savingMetadata}>Cancel</Button>
          <Button variant="contained" onClick={saveMetadata} disabled={savingMetadata}>{savingMetadata ? "Saving…" : "Save Changes"}</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={historyDialog.open} onClose={() => setHistoryDialog((v) => ({ ...v, open: false }))} maxWidth="lg" fullWidth>
        <DialogTitle icon={<HistoryOutlinedIcon />} subtitle="Stock movements, reconciliation and catalog changes.">Stock Item History</DialogTitle>
        <DialogContent>
          {historyDialog.loading && <Box py={3}><CircularProgress size={24} /></Box>}
          {historyDialog.error && <Alert severity="error" sx={{ my: 1 }}>{historyDialog.error}</Alert>}
          {!historyDialog.loading && !historyDialog.error && <>
            <Typography variant="subtitle1" fontWeight={700} mt={1}>Stock history</Typography>
            {historyDialog.data.reconciliation?.length > 0 && (
              <Alert severity={historyDialog.data.reconciliation.every((r) => r.ok) ? "success" : "error"} sx={{ my: 1 }} role="status">
                {historyDialog.data.reconciliation.every((r) => r.ok)
                  ? "The available-stock movements add up to each current balance."
                  : "A balance does not match its movements. Please report this to an administrator."}
              </Alert>
            )}
            {historyDialog.data.timeline?.length ? (
              <TableContainer sx={{ maxHeight: 320, my: 1 }}>
                <Table size="small" stickyHeader aria-label="Stock history">
                  <TableHead><TableRow><TableCell>Date</TableCell><TableCell>Event</TableCell><TableCell>Owner</TableCell><TableCell align="right">Quantity</TableCell><TableCell>Reference</TableCell><TableCell>By</TableCell></TableRow></TableHead>
                  <TableBody>{historyDialog.data.timeline.map((t) => <TableRow key={`${t.kind}-${t.id}`}>
                    <TableCell>{t.at ? new Date(t.at).toLocaleString() : "—"}</TableCell>
                    <TableCell>{TIMELINE_LABELS[t.type] ?? t.type}{t.scope === "assigned" ? " (machine balance)" : ""}</TableCell>
                    <TableCell>{t.owner || "—"}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700, color: t.quantity < 0 ? a11y.danger : t.quantity > 0 ? a11y.accent : a11y.muted, fontVariantNumeric: "tabular-nums" }}>{t.quantity > 0 ? "+" : ""}{t.quantity}</TableCell>
                    <TableCell>{[t.machine && `Machine ${t.machine}${t.counterpartMachine ? ` → ${t.counterpartMachine}` : ""}`, t.reference].filter(Boolean).join(" · ") || "—"}</TableCell>
                    <TableCell>{t.actor || "System"}</TableCell>
                  </TableRow>)}</TableBody>
                </Table>
              </TableContainer>
            ) : <Typography variant="body2" color="text.secondary">No stock movements recorded.</Typography>}
            <Typography variant="subtitle1" fontWeight={700} mt={2}>Metadata Changes</Typography>
            {historyDialog.data.metadata?.length ? (
              <TableContainer sx={{ maxHeight: 280, my: 1 }}>
                <Table size="small" stickyHeader sx={{ tableLayout: "fixed", "& .MuiTableCell-root": { verticalAlign: "top", py: 1.25 } }}>
                  <TableHead><TableRow><TableCell sx={{ width: "18%" }}>Date</TableCell><TableCell sx={{ width: "16%" }}>Changed Fields</TableCell><TableCell sx={{ width: "23%" }}>Before</TableCell><TableCell sx={{ width: "23%" }}>After</TableCell><TableCell sx={{ width: "20%" }}>Changed By</TableCell></TableRow></TableHead>
                  <TableBody>{historyDialog.data.metadata.map((entry) => <TableRow key={entry._id}>
                    <TableCell>{entry.createdAt ? new Date(entry.createdAt).toLocaleString() : "—"}</TableCell>
                    <TableCell sx={{ overflowWrap: "anywhere" }}>{(entry.changedFields || []).length ? (entry.changedFields || []).map(humanizeFieldLabel).join(", ") : "—"}</TableCell>
                    <TableCell>{renderMetadataSnapshot(entry.before)}</TableCell>
                    <TableCell>{renderMetadataSnapshot(entry.after)}</TableCell>
                    <TableCell>{entry.changedBy ? `${entry.changedBy.firstName || ""} ${entry.changedBy.surname || ""}`.trim() : "—"}</TableCell>
                  </TableRow>)}</TableBody>
                </Table>
              </TableContainer>
            ) : <Typography variant="body2" color="text.secondary">No metadata changes recorded.</Typography>}
          </>}
        </DialogContent>
        <DialogActions><Button onClick={() => setHistoryDialog((v) => ({ ...v, open: false }))}>Close</Button></DialogActions>
      </Dialog>

      {/* ----------------------------------------------------------------
          ACCESS DENIED / ERROR DIALOG
          ---------------------------------------------------------------- */}
      {/* Shared Supply repayment request: never posts stock directly. */}
      <RepaymentDialog open={settleDialog.open} item={settleDialog.item}
        onClose={closeSettle} onSubmitted={onRepaymentSubmitted} />

      <StoreOwedDialog
        open={owedOpen} onClose={() => setOwedOpen(false)} clients={clients} categories={activeCategories}
        canSettle={canSettle} canExport={canSettle}
        onSettle={(serial, description, clientId, machineAssignment) => { setOwedOpen(false); openSettle(serial, description, clientId, machineAssignment); }}
      />
      <StoreImportDialog open={importOpen} onClose={closeImport} defaultMachine={currentMachineType || ""} />
      <StoreItemDetails
        itemId={detailsId} open={Boolean(detailsId)} onClose={() => setDetailsId("")}
        clients={clients} categories={categories} canAssign={canAssign} canRequest={canEditMetadata} isSuper={isSuper}
        onChanged={reloadItems}
      />
      {isSuper && <StoreAdminDialog open={adminOpen} onClose={() => setAdminOpen(false)} onChanged={() => { loadCategories(); loadSettings(); reloadItems(); }} />}

      <Dialog open={errorDialog.open} onClose={closeErrorDialog} maxWidth="xs" fullWidth>
        <DialogTitle icon={<ErrorOutlineIcon sx={{ color: a11y.danger }} />}>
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

      <Dialog open={confirmDialog.open} onClose={confirmBusy ? undefined : closeConfirmDialog} maxWidth="xs" fullWidth>
        <DialogTitle icon={<DeleteOutlineOutlinedIcon sx={{ color: a11y.danger }} />}>
          {confirmDialog.title}
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ color: colors.grey[300] }}>
            {confirmDialog.message}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button disabled={confirmBusy} onClick={closeConfirmDialog} size="small">
            Cancel
          </Button>
          <Button disabled={confirmBusy} onClick={submitConfirmDialog} variant="contained" color="error" size="small">
            {confirmBusy ? "Deleting…" : "Delete"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default StorePage;