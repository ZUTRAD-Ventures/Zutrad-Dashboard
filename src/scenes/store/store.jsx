import { useMemo, useState } from "react";
import {
  Box,
  Typography,
  useTheme,
  Button,
  TextField,
  MenuItem,
  Alert,
  Collapse,
  IconButton,
  Tabs,
  Tab,
  Chip,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TableContainer,
  CircularProgress,
  FormControlLabel,
  Checkbox,
} from "@mui/material";
import { DataGrid } from "@mui/x-data-grid";
import { tokens } from "../../theme";
import { displayId } from "../../utils/displayId";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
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

const SummaryCard = ({ icon, label, value, accent, colors, onClick, active, split }) => (
  <Box
    onClick={onClick}
    // A clickable card is a button: reachable by keyboard and announced as a toggle (WCAG 2.1.1, 4.1.2)
    {...(onClick ? { role: "button", tabIndex: 0, "aria-pressed": Boolean(active), onKeyDown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } } } : {})}
    backgroundColor={colors.primary[400]}
    borderRadius="4px"
    p="16px 20px"
    display="flex"
    alignItems="center"
    gap="14px"
    borderLeft={`4px solid ${accent}`}
    flex="1"
    minWidth="180px"
    sx={{
      cursor: onClick ? "pointer" : "default",
      outline: active ? `2px solid ${accent}` : "none",
      transition: "outline 0.15s ease",
    }}
  >
    <Box sx={{ color: accent, display: "flex", alignItems: "center", fontSize: "28px" }}>
      {icon}
    </Box>
    <Box>
      <Typography variant="h4" fontWeight="700" color={colors.grey[100]}>
        {value}
      </Typography>
      <Typography color={colors.grey[300]} fontSize="12px">
        {label}
      </Typography>
      {split && <Typography color={colors.grey[300]} fontSize="11px" data-testid="card-split">{split}</Typography>}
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
    renderCell: ({ value }) => <Chip size="small" label={value || "Part"} variant="outlined" />,
  },
  { field: "stockCode", headerName: "Stock Code", flex: 0.95, cellClassName: "name-column--cell" },
  { field: "serialNumber", headerName: "System Serial", flex: 1.0 },
  { field: "partNumber", headerName: "Manufacturer Part No.", flex: 1.0 },
  { field: "machinePart", headerName: "Description", flex: 1.4, sortable: true },
  // FSR-STO-060: consumables have no Main/Spare, so the cell shows a dash for them.
  {
    field: "classification", headerName: "Main / Spare", width: 120,
    renderCell: ({ row }) => row.itemType === "Consumable" ? <span aria-label="Not applicable">—</span>
      : row.classification ? <Chip size="small" variant="outlined" label={row.classification} />
      : <Tooltip title="Legacy part: a Super Admin must classify it"><Chip size="small" color="warning" label="Unreviewed" /></Tooltip>,
  },
  { field: "assignedMachineText", headerName: "Assigned Machine", flex: 0.9, sortable: false,
    renderCell: ({ row }) => row.assignedMachineText || <span style={{ color: colors.grey[600] }}>—</span> },
  { field: "partNumber", headerName: "Part Number", flex: 1 },
  { field: "itemType", headerName: "Type", width: 110, valueGetter: (params) => (params.row.itemType === "consumable" ? "Consumable" : "Part") },
  { field: "machinePart", headerName: "Description", flex: 1.5 },
  {
    field: "clientName",
    headerName: "Owner Allocation",
    flex: 1.1,
    renderCell: ({ value }) => value || <span style={{ color: colors.grey[500], fontStyle: "italic" }}>General Stock</span>,
  },
  ...(isAllTab ? [{ field: "machine", headerName: "Machine", flex: 0.9 }] : []),
  { field: "assignedQuantity", headerName: "Assigned", width: 90, type: "number", headerAlign: "left", align: "left", sortable: false },
  {
    field: "quantity",
    headerName: "Qty",
    width: 85,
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
      const low = row.quantity <= (row.lowStockThreshold??LOW_STOCK_THRESHOLD);
      return (
        <Box display="flex" alignItems="center" gap="6px">
          <IconButton
            size="small"
            onClick={() => adjustQuantity(row.id, -1)}
            disabled={row.quantity <= 0}
            sx={{ color: colors.redAccent[400], p: "2px" }}
          >
            <RemoveIcon fontSize="small" />
          </IconButton>
          <Typography
            color={low ? colors.redAccent[400] : colors.grey[100]}
            fontWeight={low ? "700" : "400"}
            minWidth="28px"
            textAlign="center"
          >
            {row.quantity}
            {low && " ⚠"}
          </Typography>
          <IconButton
            size="small"
            onClick={() => adjustQuantity(row.id, 1)}
            sx={{ color: colors.greenAccent[400], p: "2px" }}
          >
            <AddIcon fontSize="small" />
          </IconButton>
        </Box>
      );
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
        <Tooltip title={<Box sx={{ whiteSpace: "pre-line", fontSize: "12px" }}>{`${detail}\nOn hand ${row.quantity} − owed ${row.owedQty} = ${row.freeQty} free${canSettle ? "\nClick to record replacement" : "\n(Administrator records replacements)"}`}</Box>}>
          <Chip
            icon={<SwapHorizOutlinedIcon />}
            label={`Owed ${row.owedQty}${row.freeQty < 0 ? " · short" : ""}`}
            size="small"
            onClick={canSettle ? () => openSettle(row.serialNumber, row.machinePart, null) : undefined}
            sx={{ backgroundColor: colors.redAccent[800], color: colors.redAccent[200], fontSize: "11px", cursor: canSettle ? "pointer" : "default", "& .MuiChip-icon": { color: colors.redAccent[300], fontSize: "14px" } }}
            sx={{
              backgroundColor: colors.redAccent[800],
              color: colors.redAccent[200],
              fontSize: "11px",
              cursor: canSettle ? "pointer" : "default",
              "& .MuiChip-icon": { color: colors.redAccent[300], fontSize: "14px" },
            }}
          />
        </Tooltip>
      );
    },
  },
  { field: "updatedAtDisplay", headerName: "Last Updated", flex: 0.9 },
  {
    field: "actions", headerName: "", width: 164, sortable: false,
    renderCell: ({ row }) => (
      <Box display="flex" alignItems="center" gap="2px">
        <Tooltip title="Details, assignments and lifecycle">
          <IconButton size="small" aria-label="Open item details" onClick={() => openDetails(row.itemId)} sx={{ color: colors.grey[300] }}>
            <InfoOutlinedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        {canEditMetadata && (
          <Tooltip title="View stock history">
            <IconButton size="small" onClick={() => openHistory(row.itemId)} sx={{ color: colors.grey[300] }}>
              <HistoryOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
        {canEditMetadata && (
          <Tooltip title="Edit stock item metadata">
            <IconButton size="small" onClick={() => openMetadataEditor(row)} sx={{ color: colors.blueAccent[300] }}>
              <EditOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
        {canDelete ? (
          <Tooltip title="Delete empty stock item">
            <IconButton size="small" onClick={() => handleDelete(row.itemId)} sx={{ color: colors.redAccent[400] }}>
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
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);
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
      setHistoryDialog({ open: true, loading: false, error: "", itemId, data: body });
    } catch (error) {
      setHistoryDialog((current) => ({ ...current, loading: false, error: error.message }));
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
    settling,
    closeSettle,
    changeSettleQty,
    confirmSettle,
    handleExport,
    openImportIfAuthorised,
    confirmDialog,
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

  const columns = buildColumns({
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

  return (
    <Box m="20px">
      {/* ----------------------------------------------------------------
          HEADER + EXPORT BUTTON — always visible; gated inside handleExport
          ---------------------------------------------------------------- */}
      <Box
        display="flex"
        justifyContent="space-between"
        alignItems="flex-start"
        flexWrap="wrap"
        gap="12px"
      >
        <Header title="STORE" subtitle="Stock Items and Owner Allocations by Machine Type" />
        <Box display="flex" gap="10px" flexWrap="wrap">
          {canImport && (
          <Tooltip title={"Add many parts at once from an Excel or CSV file"}>
            <span>
              <Button
                variant="outlined"
                startIcon={<UploadFileOutlinedIcon />}
                onClick={openImportIfAuthorised}
                sx={{
                  borderColor: colors.greenAccent[600],
                  color: colors.greenAccent[400],
                  height: "40px",
                  "&:hover": {
                    borderColor: colors.greenAccent[400],
                    backgroundColor: colors.greenAccent[900],
                  },
                }}
              >
                Import CSV / Excel
              </Button>
            </span>
          </Tooltip>
          )}
          <Button variant="outlined" startIcon={<RequestQuoteOutlinedIcon />} onClick={() => setOwedOpen(true)} sx={{ height: "40px", borderColor: colors.blueAccent[400], color: colors.blueAccent[300] }}>
            Owed stock
          </Button>
          <Tooltip title="Borrow or issue stock through the shared Supply workflow">
            <Button variant="outlined" startIcon={<LocalShippingOutlinedIcon />} onClick={() => navigate("/supply")} sx={{ height: "40px", borderColor: colors.blueAccent[400], color: colors.blueAccent[300] }}>
              Supply / Borrow
            </Button>
          </Tooltip>
          {isSuper && (
            <Button variant="outlined" startIcon={<SettingsOutlinedIcon />} onClick={() => setAdminOpen(true)} sx={{ height: "40px", borderColor: colors.blueAccent[400], color: colors.blueAccent[300] }}>
              Store settings
            </Button>
          )}
          <Tooltip title={canExport ? "Export every row matching the current filters to CSV" : "Export permission required (a Super Admin can grant it)"}>
            <span>
              <Button
                variant="outlined"
                startIcon={<FileDownloadIcon />}
                onClick={handleExport}
                sx={{
                  borderColor: canExport ? colors.greenAccent[600] : colors.grey[700],
                  color: canExport ? colors.greenAccent[400] : colors.grey[600],
                  height: "40px",
                  "&:hover": {
                    borderColor: canExport ? colors.greenAccent[400] : colors.grey[600],
                    backgroundColor: canExport ? colors.greenAccent[900] : "transparent",
                  },
                }}
              >
                Export CSV ({list.total})
              </Button>
            </span>
          </Tooltip>
        </Box>
      </Box>

      {successMsg && (
        <Alert severity="success" sx={{ mb: "16px", mt: "8px" }}>
          {successMsg}
        </Alert>
      )}

      {/* ----------------------------------------------------------------
          SUMMARY CARDS
          ---------------------------------------------------------------- */}
      <Box display="flex" gap="14px" flexWrap="wrap" mb="8px" mt="16px" role="group" aria-label="Summary of all records matching the current filters">
        <SummaryCard icon={<Inventory2Icon fontSize="inherit" />} label="Distinct Items" value={summary.total?.distinctItems ?? 0} accent={colors.grey[300]} colors={colors}
          split={`Parts ${summary.Part?.distinctItems ?? 0} · Consumables ${summary.Consumable?.distinctItems ?? 0}`} />
        <SummaryCard icon={<LayersIcon fontSize="inherit" />} label="Units on Hand (available)" value={summary.total?.unitsOnHand ?? 0} accent={colors.blueAccent[400]} colors={colors}
          split={`Parts ${summary.Part?.unitsOnHand ?? 0} · Consumables ${summary.Consumable?.unitsOnHand ?? 0}`} />
        <SummaryCard icon={<WarningAmberIcon fontSize="inherit" />} label={`Low-stock allocations (parts ≤ ${settings.partLowStockThreshold}, consumables ≤ ${settings.consumableLowStockThreshold})`} value={summary.total?.lowStockAllocations ?? 0} accent="#c0392b" colors={colors} onClick={toggleLowStockOnly} active={lowStockOnly}
          split={`Parts ${summary.Part?.lowStockAllocations ?? 0} · Consumables ${summary.Consumable?.lowStockAllocations ?? 0}`} />
        <SummaryCard icon={<SwapHorizOutlinedIcon fontSize="inherit" />} label="Units Owed to Clients" value={summary.total?.owedUnits ?? totalOwed} accent={(summary.total?.owedUnits ?? totalOwed) > 0 ? "#c0392b" : colors.grey[500]} colors={colors} onClick={toggleOwedOnly} active={owedOnly}
          split={`Parts ${summary.Part?.owedUnits ?? 0} · Consumables ${summary.Consumable?.owedUnits ?? 0}`} />
      <Box display="flex" gap="14px" flexWrap="wrap" mb="20px" mt="16px">
        <SummaryCard
          icon={<Inventory2Icon fontSize="inherit" />}
          label="Total Parts"
          value={summary.totalParts}
          accent={colors.grey[300]}
          colors={colors}
        />
        <SummaryCard
          icon={<LayersIcon fontSize="inherit" />}
          label="Total Quantity on Hand"
          value={summary.totalQuantity}
          accent={colors.blueAccent[400]}
          colors={colors}
        />
        <SummaryCard
          icon={<WarningAmberIcon fontSize="inherit" />}
          label="Low Stock (item-type threshold)"
          value={summary.lowStockCount}
          accent="#c0392b"
          colors={colors}
          onClick={toggleLowStockOnly}
          active={lowStockOnly}
        />
        <SummaryCard
          icon={<SwapHorizOutlinedIcon fontSize="inherit" />}
          label="Units Owed to Clients"
          value={totalOwed}
          accent={totalOwed > 0 ? "#c0392b" : colors.grey[500]}
          colors={colors}
          onClick={toggleOwedOnly}
          active={owedOnly}
        />
      </Box>
      <Typography variant="caption" display="block" mb="16px" sx={{ color: colors.grey[400] }}>
        Cards count all {list.total.toLocaleString()} matching record{list.total === 1 ? "" : "s"}, not only the current page. Units on hand are available stock; {summary.total?.assignedUnits ?? 0} more unit(s) are assigned to machines.
      </Typography>

      {owedOnly && (
        <Chip
          label="Showing parts we owe clients — click again to clear"
          onDelete={clearOwedOnly}
          sx={{
            mb: "16px",
            backgroundColor: "#7a1f1f",
            color: "#ff8a8a",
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
            backgroundColor: "#7a1f1f",
            color: "#ff8a8a",
            fontWeight: "600",
          }}
        />
      )}

      {/* ----------------------------------------------------------------
          MACHINE TYPE TABS (+ All)
          ---------------------------------------------------------------- */}
      <Tabs
        value={activeTab}
        onChange={handleTabChange}
        sx={{
          mb: "20px",
          "& .MuiTab-root": { color: colors.grey[300], fontWeight: "600" },
          "& .Mui-selected": { color: `${colors.greenAccent[400]} !important` },
          "& .MuiTabs-indicator": { backgroundColor: colors.greenAccent[500] },
        }}
      >
        {activeCategories.map((c) => (
          <Tab key={c.id} value={c.name} label={c.name} />
        ))}
        <Tab value="all" label="All" />
      </Tabs>

      {/* ----------------------------------------------------------------
          COLLAPSIBLE "ADD PART" FORM — always visible to everyone.
          Clicking the header uses openFormIfAuthorised so non-store users
          get the access-denied dialog instead of the form opening silently.
          ---------------------------------------------------------------- */}
      <Box mb="16px" backgroundColor={colors.primary[400]} borderRadius="4px" overflow="hidden">
        <Box
          display="flex"
          justifyContent="space-between"
          alignItems="center"
          p="12px 16px"
          sx={{ cursor: "pointer" }}
          onClick={() => (formOpen ? setFormOpen(false) : openFormIfAuthorised())}
        >
          <Typography color={canAddPart ? colors.grey[100] : colors.grey[500]} fontWeight="600">
            + Register Stock Item
            {!canAddPart && (
              <Typography component="span" fontSize="11px" color={colors.grey[600]} ml="8px">
                (store access required)
              </Typography>
            )}
          </Typography>
          <IconButton size="small" sx={{ color: canAddPart ? colors.greenAccent[400] : colors.grey[600] }}>
            {formOpen ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
          </IconButton>
        </Box>
        <Collapse in={formOpen}>
          <Box
            p="16px"
            display="grid"
            gridTemplateColumns="repeat(3, 1fr)"
            gap="14px"
            borderTop={`1px solid ${colors.primary[300]}`}
          >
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
            <TextField variant="filled" label="Serial Number" name="serialNumber" value={form.serialNumber} onChange={handleFormChange} fullWidth />
            <TextField select variant="filled" label="Item type" name="itemType" value={form.itemType} onChange={handleFormChange} fullWidth>
              <MenuItem value="part">Part</MenuItem>
              <MenuItem value="consumable">Consumable</MenuItem>
            </TextField>
            {form.itemType !== "consumable" && (
              <TextField variant="filled" label="Part Number" name="partNumber" value={form.partNumber} onChange={handleFormChange} fullWidth />
            )}
            <TextField variant="filled" label="Description" name="machinePart" value={form.machinePart} onChange={handleFormChange} fullWidth />
            <TextField
              variant="filled"
              label="Quantity"
              name="quantity"
              type="number"
              inputProps={{ min: 0 }}
              value={form.quantity}
              onChange={handleFormChange}
              fullWidth
            />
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
            {/* spans all 3 columns so flex-end pins the button to the form's right edge */}
            <Box
              display="flex"
              alignItems="center"
              justifyContent="flex-end"
              sx={{ gridColumn: "1 / -1" }}
            >
              <Button variant="contained" color="secondary" onClick={handleAdd} disabled={submitting} sx={{ height: "48px", px: "24px" }}>
                {submitting ? "Registering…" : "Register Item"}
              </Button>
            </Box>
          </Box>
        </Collapse>
      </Box>

      {/* ----------------------------------------------------------------
          SEARCH
          ---------------------------------------------------------------- */}
      <TextField
        variant="filled"
        label={isAllTab ? "Search all stock items…" : `Search ${currentMachineType} stock items…`}
        helperText="Searches stock code, serial, manufacturer part number, description, client and assigned machine"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        fullWidth
        sx={{ mb: "12px" }}
      />
      <Box display="flex" gap="12px" flexWrap="wrap" alignItems="center" mb="16px">
        <TextField select size="small" label="Item type" value={itemTypeFilter} onChange={(e) => setItemTypeFilter(e.target.value)} sx={{ minWidth: 150 }}>
          <MenuItem value="">All types</MenuItem><MenuItem value="Part">Parts</MenuItem><MenuItem value="Consumable">Consumables</MenuItem>
        </TextField>
        <TextField select size="small" label="Main / Spare" value={classificationFilter} onChange={(e) => setClassificationFilter(e.target.value)} sx={{ minWidth: 150 }}
          helperText={classificationFilter ? "Consumables are excluded" : " "}>
          <MenuItem value="">Any</MenuItem><MenuItem value="Main">Main</MenuItem><MenuItem value="Spare">Spare</MenuItem>
        </TextField>
        <FormControlLabel control={<Checkbox size="small" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />} label="Show archived" />
        <Typography variant="body2" role="status" sx={{ color: colors.grey[300] }}>
          {list.total === 0 ? "No matching records" : `Showing ${list.rangeStart}–${list.rangeEnd} of ${list.total.toLocaleString()}`}
        </Typography>
      </Box>
      {loadError && <Alert severity="error" sx={{ mb: "12px" }}>{loadError}</Alert>}

      {/* ----------------------------------------------------------------
          TABLE
          ---------------------------------------------------------------- */}
      <Box
        height="55vh"
        sx={{
          "& .MuiDataGrid-root": { border: "none" },
          "& .MuiDataGrid-cell": { borderBottom: "none" },
          "& .name-column--cell": { color: colors.greenAccent[300] },
          "& .MuiDataGrid-columnHeaders": {
            backgroundColor: colors.blueAccent[700],
            borderBottom: "none",
          },
          "& .MuiDataGrid-virtualScroller": {
            backgroundColor: colors.primary[400],
          },
          "& .MuiDataGrid-footerContainer": {
            borderTop: "none",
            backgroundColor: colors.blueAccent[700],
          },
        }}
      >
        <DataGrid
          rows={rows}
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

      <StockOperationsPanel
        inventory={items}
        clients={clients}
        reloadItems={reloadItems}
        onReceiptPosted={(item, quantity) => openSettle(item?.serialNumber, item?.machinePart || item?.description, quantity)}
      />

      <Dialog open={metadataDialog.open} onClose={closeMetadataEditor} maxWidth="sm" fullWidth PaperProps={{ sx: { backgroundColor: colors.primary[400] } }}>
        <DialogTitle>Edit Stock Item Metadata</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ color: colors.grey[400], mb: 2 }}>
            Only descriptive catalog metadata can be changed here. Item type, machine type, serial number, owner allocation and quantities remain fixed (a wrong machine type is fixed with a correction request from the details screen); changes are recorded in item history.
          </DialogContentText>
          <Box display="grid" gridTemplateColumns="1fr 1fr" gap={2}>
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
        <DialogTitle>Stock Item History</DialogTitle>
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
                    <TableCell align="right">{t.quantity > 0 ? "+" : ""}{t.quantity}</TableCell>
                    <TableCell>{[t.machine && `Machine ${t.machine}${t.counterpartMachine ? ` → ${t.counterpartMachine}` : ""}`, t.reference].filter(Boolean).join(" · ") || "—"}</TableCell>
                    <TableCell>{t.actor || "System"}</TableCell>
                  </TableRow>)}</TableBody>
                </Table>
              </TableContainer>
            ) : <Typography variant="body2" color="text.secondary">No stock movements recorded.</Typography>}
            <Typography variant="subtitle1" fontWeight={700} mt={2}>Metadata Changes</Typography>
            {historyDialog.data.metadata?.length ? (
              <TableContainer sx={{ maxHeight: 240, my: 1 }}>
                <Table size="small" stickyHeader>
                  <TableHead><TableRow><TableCell>Date</TableCell><TableCell>Changed Fields</TableCell><TableCell>Before</TableCell><TableCell>After</TableCell><TableCell>Changed By</TableCell></TableRow></TableHead>
                  <TableBody>{historyDialog.data.metadata.map((entry) => <TableRow key={entry._id}>
                    <TableCell>{entry.createdAt ? new Date(entry.createdAt).toLocaleString() : "—"}</TableCell>
                    <TableCell>{(entry.changedFields || []).join(", ")}</TableCell>
                    <TableCell><pre style={{ whiteSpace: "pre-wrap", margin: 0 }}>{JSON.stringify(entry.before, null, 2)}</pre></TableCell>
                    <TableCell><pre style={{ whiteSpace: "pre-wrap", margin: 0 }}>{JSON.stringify(entry.after, null, 2)}</pre></TableCell>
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
      {/* ----------------------------------------------------------------
          REPLACE OWED STOCK DIALOG
          Opens after stock is added to a part we owe clients (or when an
          administrator clicks the Owed chip).
          ---------------------------------------------------------------- */}
      <Dialog
        open={settleDialog.open}
        onClose={closeSettle}
        maxWidth="xs"
        fullWidth
        PaperProps={{ sx: { backgroundColor: colors.primary[400] } }}
      >
        <DialogTitle sx={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "15px", fontWeight: 700 }}>
          <SwapHorizOutlinedIcon sx={{ color: colors.greenAccent[400] }} />
          Is this replacing owed stock?
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ color: colors.grey[300], fontSize: "13px", mb: "14px" }}>
            {settleDialog.restocked != null
              ? <>You added <b>{settleDialog.restocked}</b> × <b>{settleDialog.description}</b> ({settleDialog.partNumber}). </>
              : <><b>{settleDialog.description}</b> ({settleDialog.partNumber}). </>}
            We owe these clients stock for this part. Enter how many units of it
            replace what was taken, or choose “No” if it’s just general stock.
          </DialogContentText>
          <Box display="flex" flexDirection="column" gap="10px">
            {settleDialog.options.map((o) => (
              <Box key={o.clientId} display="flex" alignItems="center" gap="12px">
                <Box flex={1}>
                  <Typography fontSize="13px" color={colors.grey[100]} fontWeight={600}>{o.companyName}</Typography>
                  <Typography fontSize="11px" color={colors.grey[400]}>owed {o.owed}</Typography>
                </Box>
                <TextField
                  variant="filled" size="small" type="number" label="Replaced"
                  value={o.quantity}
                  onChange={(e) => changeSettleQty(o.clientId, e.target.value)}
                  inputProps={{ min: 0, max: o.owed }}
                  sx={{ width: 110 }}
                />
              </Box>
            ))}
            {settleDialog.error && (
              <Alert severity="error" sx={{ fontSize: "12px", py: "2px" }}>{settleDialog.error}</Alert>
            )}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: "24px", pb: "16px", gap: "8px" }}>
          <Button size="small" onClick={closeSettle} disabled={settling} sx={{ color: colors.grey[400], textTransform: "none" }}>
            No, keep as general stock
          </Button>
          <Button
            size="small" variant="contained" color="secondary"
            onClick={confirmSettle} disabled={settling}
            sx={{ textTransform: "none" }}
          >
            {settling ? "Saving…" : "Record replacement"}
          </Button>
        </DialogActions>
      </Dialog>

      <StoreOwedDialog
        open={owedOpen} onClose={() => setOwedOpen(false)} clients={clients} categories={activeCategories}
        canSettle={canSettle} canExport={canExport}
        onSettle={(serial, description) => { setOwedOpen(false); openSettle(serial, description, null); }}
      />
      <StoreImportDialog open={importOpen} onClose={closeImport} defaultMachine={currentMachineType || ""} />
      <StoreItemDetails
        itemId={detailsId} open={Boolean(detailsId)} onClose={() => setDetailsId("")}
        clients={clients} categories={categories} canAssign={canAssign} canRequest={canEditMetadata} isSuper={isSuper}
        onChanged={reloadItems}
      />
      {isSuper && <StoreAdminDialog open={adminOpen} onClose={() => setAdminOpen(false)} onChanged={() => { loadCategories(); loadSettings(); reloadItems(); }} />}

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
          <DeleteOutlineOutlinedIcon sx={{ color: colors.redAccent[400] }} />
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
          <Button onClick={submitConfirmDialog} variant="contained" color="error" size="small">
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default StorePage;