import { useState } from "react";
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
  LinearProgress,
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
import DownloadOutlinedIcon from "@mui/icons-material/DownloadOutlined";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import Header from "../../components/Header";
import StockOperationsPanel from "./StockOperationsPanel";
import {
  MACHINE_TYPES,
  LOW_STOCK_THRESHOLD,
  useStorePage,
} from "./store.logic";

/* =========================================================================
   SUMMARY CARD — small presentational sub-component for the 3 stat tiles
   ========================================================================= */

const SummaryCard = ({ icon, label, value, accent, colors, onClick, active }) => (
  <Box
    onClick={onClick}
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
      <Typography color={colors.grey[400]} fontSize="12px">
        {label}
      </Typography>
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
  { field: "machinePart", headerName: "Description", flex: 1.4 },
  {
    field: "clientName",
    headerName: "Owner Allocation",
    flex: 1.1,
    renderCell: ({ value }) => value || <span style={{ color: colors.grey[500], fontStyle: "italic" }}>General Stock</span>,
  },
  ...(isAllTab ? [{ field: "machine", headerName: "Machine", flex: 0.9 }] : []),
  {
    field: "quantity",
    headerName: "Qty",
    width: 85,
    type: "number",
    headerAlign: "left",
    align: "left",
    sortComparator: (a, b) => a - b,
    renderCell: ({ row }) => {
      const low = row.quantity <= LOW_STOCK_THRESHOLD;
      return <Typography color={low ? colors.redAccent[400] : colors.grey[100]} fontWeight={low ? "700" : "400"}>
        {row.quantity}{low ? " ⚠" : ""}
      </Typography>;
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
          />
        </Tooltip>
      );
    },
  },
  { field: "updatedAtDisplay", headerName: "Last Updated", flex: 0.9 },
  {
    field: "actions", headerName: "", width: 132, sortable: false,
    renderCell: ({ row }) => (
      <Box display="flex" alignItems="center" gap="2px">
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
  const [historyDialog, setHistoryDialog] = useState({ open: false, loading: false, error: "", itemId: "", data: { metadata: [], movements: [] } });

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
    filtered,
    summary,
    isAllTab,
    currentMachineType,
    activeTab,
    handleTabChange,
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
    importState,
    importParsing,
    importing,
    importProgress,
    importSummary,
    skipDuplicates,
    setSkipDuplicates,
    openImportIfAuthorised,
    closeImport,
    handleImportFile,
    confirmImport,
    handleDownloadTemplate,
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
                Import Excel
              </Button>
            </span>
          </Tooltip>
          )}
          <Tooltip title={canExport ? "Export to CSV" : "Admin access required to export"}>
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
                Export CSV ({filtered.length})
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
      <Box display="flex" gap="14px" flexWrap="wrap" mb="20px" mt="16px">
        <SummaryCard
          icon={<Inventory2Icon fontSize="inherit" />}
          label="Unique Stock Items"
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
          label={`Low Stock (≤ ${LOW_STOCK_THRESHOLD})`}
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
        {MACHINE_TYPES.map((t) => (
          <Tab key={t} label={t} />
        ))}
        <Tab label="All" />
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
            <TextField select variant="filled" label="Item Type *" name="itemType" value={form.itemType} onChange={handleFormChange} fullWidth>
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
              label="Machine Type"
              name="machine"
              value={form.machine}
              onChange={handleFormChange}
              fullWidth
            >
              {MACHINE_TYPES.map((t) => (
                <MenuItem key={t} value={t}>{t}</MenuItem>
              ))}
            </TextField>
            <TextField
              variant="filled"
              label="Next System Serial (preview)"
              value={serialPreview.loading ? "Loading…" : serialPreview.value || (serialPreview.error ? "Unavailable" : "")}
              InputProps={{ readOnly: true }}
              inputProps={{ "aria-readonly": true }}
              helperText={serialPreview.error || "Assigned by the server when saved; another user may receive the preview first."}
              fullWidth
            />
            {form.itemType === "Part" && (
              <TextField select variant="filled" label="Classification" name="classification" value={form.classification} onChange={handleFormChange} fullWidth>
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
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        fullWidth
        sx={{ mb: "20px" }}
      />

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
          initialState={{
            pagination: { paginationModel: { pageSize: 10 } },
          }}
          pageSizeOptions={[10, 25, 50]}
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
            Only descriptive catalog metadata can be changed here. Item type, machine type, serial number, owner allocation and quantities remain fixed; changes are recorded in item history.
          </DialogContentText>
          <Box display="grid" gridTemplateColumns="1fr 1fr" gap={2}>
            <TextField variant="filled" label="Stock Code" value={metadataDialog.stockCode} onChange={(e) => changeMetadata("stockCode", e.target.value)} fullWidth />
            <TextField variant="filled" label="Description" value={metadataDialog.description} onChange={(e) => changeMetadata("description", e.target.value)} fullWidth />
            {metadataDialog.itemType === "Part" && <>
              <TextField variant="filled" label="Manufacturer Part Number" value={metadataDialog.partNumber} onChange={(e) => changeMetadata("partNumber", e.target.value)} fullWidth />
              <TextField select variant="filled" label="Classification" value={metadataDialog.classification} onChange={(e) => changeMetadata("classification", e.target.value)} fullWidth>
                <MenuItem value="Main">Main</MenuItem><MenuItem value="Spare">Spare</MenuItem>
              </TextField>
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
            <Typography variant="subtitle1" fontWeight={700} mt={1}>Quantity Movements</Typography>
            {historyDialog.data.movements?.length ? (
              <TableContainer sx={{ maxHeight: 280, my: 1 }}>
                <Table size="small" stickyHeader>
                  <TableHead><TableRow><TableCell>Date</TableCell><TableCell>Movement</TableCell><TableCell>Owner</TableCell><TableCell align="right">Change</TableCell><TableCell align="right">Balance</TableCell><TableCell>Reason / Evidence / Reference</TableCell><TableCell>Recorded By</TableCell></TableRow></TableHead>
                  <TableBody>{historyDialog.data.movements.map((movement) => <TableRow key={movement._id}>
                    <TableCell>{movement.effectiveAt || movement.createdAt ? new Date(movement.effectiveAt || movement.createdAt).toLocaleString() : "—"}</TableCell>
                    <TableCell>{movement.movementType}</TableCell>
                    <TableCell>{movement.ownerType === "general" ? "General Stock" : movement.ownerId?.companyName || "Client allocation"}</TableCell>
                    <TableCell align="right">{movement.quantityChange > 0 ? "+" : ""}{movement.quantityChange}</TableCell>
                    <TableCell align="right">{movement.balanceAfter}</TableCell>
                    <TableCell>{[movement.reason, movement.sourceReference, movement.receiptReference, movement.evidenceDescription].filter(Boolean).join(" · ") || "—"}</TableCell>
                    <TableCell>{movement.createdBy ? `${movement.createdBy.firstName || ""} ${movement.createdBy.surname || ""}`.trim() : "System"}</TableCell>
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

      {/* ----------------------------------------------------------------
          EXCEL IMPORT DIALOG — bulk upload of parts (POST /store/bulk)
          ---------------------------------------------------------------- */}
      <Dialog
        open={importState.open}
        onClose={closeImport}
        maxWidth="md"
        fullWidth
        PaperProps={{ sx: { backgroundColor: colors.primary[400] } }}
      >
        <DialogTitle sx={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "15px", fontWeight: 700 }}>
          <UploadFileOutlinedIcon sx={{ color: colors.greenAccent[400] }} />
          Import Stock Items from Excel
        </DialogTitle>

        <DialogContent>
          {/* step 1 — choose file */}
          {importState.rows.length === 0 && !importParsing && (
            <Box display="flex" flexDirection="column" gap="14px" py="4px">
              <Typography color={colors.grey[300]} fontSize="13px">
                Upload an <b>.xlsx</b>, <b>.xls</b> or <b>.csv</b> file. The first row must be a header with these
                columns (any order): <b>Item Type, Stock Code, Description, Machine Type, Opening Quantity</b>.
                Item Type must be Part or Consumable. Machine Type must be one of: {MACHINE_TYPES.join(", ")}.
                Serial numbers are generated by the system. Manufacturer Part Number is only valid for Parts.
                An optional <b>Client</b> column assigns the opening balance to an active client; blank means General Stock.
                {!isAllTab && ` If the file has no Machine Type column, every row is added to ${currentMachineType}.`}
              </Typography>

              <Box
                component="label"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); handleImportFile(e.dataTransfer.files?.[0]); }}
                sx={{
                  display: "flex", flexDirection: "column", alignItems: "center", gap: "8px",
                  p: "28px", cursor: "pointer", borderRadius: "6px",
                  border: `2px dashed ${colors.grey[600]}`,
                  "&:hover": { borderColor: colors.greenAccent[400] },
                }}
              >
                <UploadFileOutlinedIcon sx={{ fontSize: 36, color: colors.greenAccent[400] }} />
                <Typography color={colors.grey[200]} fontSize="13px">
                  Click to choose a file, or drag it here
                </Typography>
                <input
                  type="file" hidden
                  accept=".xlsx,.xls,.csv"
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
                  size="small" startIcon={<DownloadOutlinedIcon />}
                  onClick={handleDownloadTemplate}
                  sx={{ color: colors.blueAccent[300], textTransform: "none", fontSize: "12px" }}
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
                    icon={<WarningAmberIcon />}
                    label={`${importSummary.duplicates} possible duplicate${importSummary.duplicates !== 1 ? "s" : ""}`}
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
                <FormControlLabel
                  control={
                    <Checkbox
                      size="small" checked={skipDuplicates}
                      onChange={(e) => setSkipDuplicates(e.target.checked)}
                      sx={{ color: `${colors.greenAccent[300]} !important` }}
                    />
                  }
                  label={<Typography fontSize="12px" color={colors.grey[300]}>Skip rows that already exist (same serial number, part number and machine)</Typography>}
                />
              )}

              <TableContainer sx={{ maxHeight: 340, border: `1px solid ${colors.primary[300]}`, borderRadius: "4px" }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      {["Row", "Type", "Stock Code", "Mfr Part No.", "Description", "Machine", "Classification", "Client", "Qty", "Status"].map((h) => (
                        <TableCell key={h} sx={{ backgroundColor: colors.blueAccent[700], color: colors.grey[100], fontSize: "11px", fontWeight: 700 }}>
                          {h}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {importState.rows.slice(0, 200).map((r) => {
                      const bad = r.errors.length > 0;
                      const cell = { fontSize: "12px", color: bad ? colors.grey[500] : colors.grey[100], borderBottom: `1px solid ${colors.primary[300]}` };
                      return (
                        <TableRow key={r.rowNum} sx={bad ? { backgroundColor: `${colors.redAccent[900]}66` } : undefined}>
                          <TableCell sx={cell}>{r.rowNum}</TableCell>
                          <TableCell sx={cell}>{r.data.itemType || "—"}</TableCell>
                          <TableCell sx={cell}>{r.data.stockCode || "—"}</TableCell>
                          <TableCell sx={cell}>{r.data.partNumber || "—"}</TableCell>
                          <TableCell sx={cell}>{r.data.machinePart || "—"}</TableCell>
                          <TableCell sx={cell}>{r.data.machine || "—"}</TableCell>
                          <TableCell sx={cell}>{r.data.classification || "—"}</TableCell>
                          <TableCell sx={cell}>{r.data.client || "—"}</TableCell>
                          <TableCell sx={cell}>{r.data.quantity ?? "—"}</TableCell>
                          <TableCell sx={{ ...cell, color: bad ? colors.redAccent[300] : r.duplicate ? colors.grey[300] : colors.greenAccent[300] }}>
                            {bad ? r.errors.join("; ") : r.duplicate ? "Possible duplicate" : "OK"}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
              {importState.rows.length > 200 && (
                <Typography color={colors.grey[500]} fontSize="11px">
                  Showing the first 200 of {importState.rows.length.toLocaleString()} rows. All valid rows will be imported.
                </Typography>
              )}

              {importing && (
                <Box>
                  <LinearProgress variant="determinate" value={importProgress} color="secondary" />
                  <Typography color={colors.grey[400]} fontSize="11px" mt="4px">Importing… {importProgress}%</Typography>
                </Box>
              )}
            </Box>
          )}
        </DialogContent>

        <DialogActions sx={{ px: "24px", pb: "16px", gap: "8px" }}>
          <Button size="small" onClick={closeImport} disabled={importing} sx={{ color: colors.grey[400], textTransform: "none" }}>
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
                  type="file" hidden accept=".xlsx,.xls,.csv"
                  onChange={(e) => { handleImportFile(e.target.files?.[0]); e.target.value = ""; }}
                />
              </Button>
              <Button
                size="small" variant="contained" color="secondary"
                disabled={importing || importSummary.toImport === 0}
                onClick={confirmImport}
                sx={{ textTransform: "none" }}
              >
                Import {importSummary.toImport.toLocaleString()} part{importSummary.toImport === 1 ? "" : "s"}
              </Button>
            </>
          )}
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