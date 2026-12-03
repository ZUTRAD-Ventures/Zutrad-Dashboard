import {
  Box,
  Typography,
  useTheme,
  Button,
  Snackbar,
  Alert,
  Stack,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  MenuItem,
  TextField,
  Autocomplete,
} from "@mui/material";
import { tokens } from "../../theme";
import Header from "../../components/Header";
import { Link } from "react-router-dom";
import BusinessOutlinedIcon from "@mui/icons-material/BusinessOutlined";
import AdminPanelSettingsOutlinedIcon from "@mui/icons-material/AdminPanelSettingsOutlined";
import UploadFileOutlinedIcon from "@mui/icons-material/UploadFileOutlined";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import SupportAgentOutlinedIcon from "@mui/icons-material/SupportAgentOutlined";
import EngineeringOutlinedIcon from "@mui/icons-material/EngineeringOutlined";
import GroupOutlinedIcon from "@mui/icons-material/GroupOutlined";
import HowToRegOutlinedIcon from "@mui/icons-material/HowToRegOutlined";
import BlockOutlinedIcon from "@mui/icons-material/BlockOutlined";
import AccessTimeOutlinedIcon from "@mui/icons-material/AccessTimeOutlined";
import InboxOutlinedIcon from "@mui/icons-material/InboxOutlined";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import KeyboardDoubleArrowUpOutlinedIcon from "@mui/icons-material/KeyboardDoubleArrowUpOutlined";
import KeyboardDoubleArrowDownOutlinedIcon from "@mui/icons-material/KeyboardDoubleArrowDownOutlined";
import VerifiedUserOutlinedIcon from "@mui/icons-material/VerifiedUserOutlined";
import { useSuperAdminPage, pageLabel } from "../global/management.logic";
import ClientImportDialog from "../global/clientImportDialog";
import { useDateFormat } from "../settings/dateFormat.logic";
import { getCurrentUser } from "../../utils/auth";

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
      <Typography fontSize="20px" fontWeight="700" color={colors.grey[100]} lineHeight={1}>{value}</Typography>
      <Typography fontSize="11px" color={colors.grey[400]} mt="2px">{label}</Typography>
    </Box>
  </Box>
);

/* =========================================================================
   SECTION WRAPPER + TITLE — shared layout for each page section
   ========================================================================= */

const SectionBox = ({ children, colors, accentColor }) => (
  <Box
    backgroundColor={colors.primary[400]}
    borderRadius="6px"
    p="20px 24px"
    mb="20px"
    borderLeft={`4px solid ${accentColor}`}
  >
    {children}
  </Box>
);

const SectionTitle = ({ title, subtitle, linkTo, linkLabel, colors, action }) => (
  <Box display="flex" justifyContent="space-between" alignItems="flex-start" mb="16px">
    <Box>
      <Typography color={colors.grey[100]} fontWeight="700" fontSize="15px">{title}</Typography>
      {subtitle && <Typography color={colors.grey[400]} fontSize="12px" mt="2px">{subtitle}</Typography>}
    </Box>
    <Box display="flex" alignItems="center" gap="12px">
      {action}
      {linkTo && (
        <Typography component={Link} to={linkTo} color={colors.greenAccent[400]} fontSize="13px"
          sx={{ textDecoration: "none", "&:hover": { textDecoration: "underline" } }}>
          {linkLabel} →
        </Typography>
      )}
    </Box>
  </Box>
);

/* =========================================================================
   CONFIRM DIALOG — used for admin role promote/demote (deliberately
   heavier-weight than a plain window.confirm, given the stakes)
   ========================================================================= */

const ConfirmDialog = ({ open, onClose, onConfirm, title, message, confirmLabel, colors, tone }) => {
  const toneColor = tone === "danger" ? colors.redAccent : colors.blueAccent;
  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth
      PaperProps={{ sx: { backgroundColor: colors.primary[400], borderRadius: "8px", border: `1.5px solid ${toneColor[600]}` } }}>
      <DialogTitle sx={{ display: "flex", alignItems: "center", gap: "10px" }}>
        <ShieldOutlinedIcon sx={{ color: toneColor[400] }} />
        <Typography fontWeight={700} color={colors.grey[100]} fontSize="15px">{title}</Typography>
      </DialogTitle>
      <DialogContent>
        <Typography color={colors.grey[300]} fontSize="13px">{message}</Typography>
      </DialogContent>
      <DialogActions sx={{ px: "20px", py: "14px", gap: "8px" }}>
        <Button onClick={onClose} size="small" sx={{ color: colors.grey[400], textTransform: "none" }}>Cancel</Button>
        <Button
          variant="contained"
          size="small"
          onClick={onConfirm}
          sx={{
            textTransform: "none",
            backgroundColor: toneColor[600],
            "&:hover": { backgroundColor: toneColor[500] },
          }}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

/* =========================================================================
   MAIN COMPONENT
   ========================================================================= */

const SuperAdminPage = () => {
  const theme = useTheme();
  const colors = tokens(theme.palette.mode);

  const {
    toast,
    closeToast,
    users,
    adminCount,
    engineerCount,
    otherCount,
    adminSignupRequests,
    standardSignupRequests,
    handleApproveSignup,
    handleRejectSignup,
    promotableUsers,
    demotableUsers,
    promoteUserId,
    setPromoteUserId,
    promoteRole,
    setPromoteRole,
    demoteUserId,
    setDemoteUserId,
    demoteRole,
    setDemoteRole,
    selectedPromoteUser,
    selectedDemoteUser,
    requestPromote,
    requestDemote,
    confirmAction,
    closeConfirm,
    handleConfirmedAction,
    permissionTargetUsers,
    assignUserId,
    handleAssignUserChange,
    assignPage,
    setAssignPage,
    assignablePages,
    handleAssignRole,
    removeUserId,
    handleRemoveUserChange,
    removePage,
    setRemovePage,
    removablePages,
    handleRemoveRole,
    clientForm,
    clientError,
    handleClientFormChange,
    handleAddClient,
    clientImportOpen,
    openClientImport,
    closeClientImport,
    handleClientImport,
    statusTarget, statusBusy, requestStatusChange, closeStatusConfirm, confirmStatusChange,
    importers, scopeChoices, scopeUserId, setScopeUserId, scopeDraft, setScopeDraft, scopeDirty, scopeSaving, saveScope,
  } = useSuperAdminPage();
  const me = getCurrentUser();
  const myId = String(me?._id ?? me?.id ?? "");

  const { formatDate } = useDateFormat();

  return (
    <Box m="20px">
      <Header title="SUPER ADMIN PANEL" subtitle="Full Access · User, Client, Permission & Admin Role Management" />

      {/* ----------------------------------------------------------------
          BADGE ROW
          ---------------------------------------------------------------- */}
      <Box display="flex" alignItems="center" gap="8px" mt="6px" mb="18px">
        <VerifiedUserOutlinedIcon sx={{ fontSize: 16, color: colors.blueAccent[400] }} />
        <Typography fontSize="12px" color={colors.blueAccent[300]} fontWeight={600}>
          You have super administrator clearance - includes all admin abilities plus admin role control
        </Typography>
      </Box>

      {/* ----------------------------------------------------------------
          STATS
          ---------------------------------------------------------------- */}
      <Stack direction="row" spacing={2} mb="28px" flexWrap="wrap" gap="12px">
        <StatCard icon={<GroupOutlinedIcon />} label="Total Users" value={users.length} accent={colors.grey[400]} colors={colors} />
        <StatCard icon={<AdminPanelSettingsOutlinedIcon />} label="Administrators" value={adminCount} accent={colors.greenAccent[500]} colors={colors} />
        <StatCard icon={<EngineeringOutlinedIcon />} label="Engineers" value={engineerCount} accent={colors.blueAccent[400]} colors={colors} />
        <StatCard icon={<SupportAgentOutlinedIcon />} label="Receptionists" value={otherCount} accent={colors.greenAccent[400]} colors={colors} />
      </Stack>

      {/* ----------------------------------------------------------------
          ADMIN ROLE REQUESTS (super admin exclusive)
          ---------------------------------------------------------------- */}
      <SectionBox colors={colors} accentColor={colors.blueAccent[500]}>
        <SectionTitle
          title="Administrator Role Requests"
          subtitle="Only super administrators can approve or reject requests for the administrator role"
          colors={colors}
          action={
            adminSignupRequests.length > 0 ? (
              <Box
                px="10px" py="3px" borderRadius="20px"
                backgroundColor={`${colors.blueAccent[800]}`}
                border={`1px solid ${colors.blueAccent[600]}`}
              >
                <Typography fontSize="11px" fontWeight={700} color={colors.blueAccent[200]}>
                  {adminSignupRequests.length} pending
                </Typography>
              </Box>
            ) : null
          }
        />

        {adminSignupRequests.length === 0 ? (
          <Box
            display="flex" flexDirection="column" alignItems="center" justifyContent="center"
            py="36px" gap="10px"
            border={`1px dashed ${colors.grey[700]}`}
            borderRadius="6px"
          >
            <InboxOutlinedIcon sx={{ fontSize: 36, color: colors.grey[600] }} />
            <Typography color={colors.grey[500]} fontSize="13px">No pending administrator requests</Typography>
          </Box>
        ) : (
          <Stack spacing="10px">
            {adminSignupRequests.map((req) => (
              <Box
                key={req.id}
                display="flex" alignItems="center" gap="14px"
                px="16px" py="12px"
                backgroundColor={`${colors.blueAccent[900]}33`}
                borderRadius="6px"
                border={`2px solid ${colors.blueAccent[600]}`}
                transition="all 0.2s ease"
                sx={{ "&:hover": { backgroundColor: `${colors.blueAccent[900]}55`, borderColor: colors.blueAccent[500] } }}
              >
                <Box
                  width="38px" height="38px" borderRadius="50%" flexShrink={0}
                  display="flex" alignItems="center" justifyContent="center"
                  backgroundColor={colors.blueAccent[800]}
                >
                  <Typography fontSize="13px" fontWeight={700} color={colors.blueAccent[200]}>
                    {req.firstName[0]}{req.surname[0]}
                  </Typography>
                </Box>

                <Box flex={1} minWidth={0}>
                  <Box display="flex" alignItems="center" gap="8px" flexWrap="wrap">
                    <Typography fontSize="14px" fontWeight={600} color={colors.grey[100]}>
                      {req.firstName} {req.surname}
                    </Typography>
                    <Chip
                      icon={<AdminPanelSettingsOutlinedIcon sx={{ fontSize: "13px !important", color: `${colors.blueAccent[200]} !important` }} />}
                      label="administrator"
                      size="small"
                      sx={{
                        fontSize: "10px", height: "18px", textTransform: "capitalize",
                        backgroundColor: colors.blueAccent[800],
                        color: colors.blueAccent[200],
                        fontWeight: 600,
                      }}
                    />
                  </Box>
                  <Typography fontSize="12px" color={colors.grey[500]} noWrap>
                    {req.email}
                  </Typography>
                </Box>

                <Box display="flex" alignItems="center" gap="4px" flexShrink={0}>
                  <AccessTimeOutlinedIcon sx={{ fontSize: 13, color: colors.grey[500] }} />
                  <Typography fontSize="11px" color={colors.grey[500]}>
                    {formatDate(req.requestedAt)}
                  </Typography>
                </Box>

                <Box display="flex" gap="8px" flexShrink={0}>
                  <Button
                    size="small"
                    variant="contained"
                    startIcon={<HowToRegOutlinedIcon />}
                    onClick={() => handleApproveSignup(req)}
                    sx={{
                      textTransform: "none", fontSize: "12px", py: "5px",
                      backgroundColor: colors.blueAccent[600],
                      "&:hover": { backgroundColor: colors.blueAccent[500] },
                    }}
                  >
                    Approve
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<BlockOutlinedIcon />}
                    onClick={() => handleRejectSignup(req)}
                    sx={{
                      textTransform: "none", fontSize: "12px", py: "5px",
                      borderColor: colors.redAccent[500],
                      color: colors.redAccent[400],
                      "&:hover": { backgroundColor: `${colors.redAccent[900]}55`, borderColor: colors.redAccent[400] },
                    }}
                  >
                    Reject
                  </Button>
                </Box>
              </Box>
            ))}
          </Stack>
        )}
      </SectionBox>

      {/* ----------------------------------------------------------------
          STANDARD SIGNUP REQUESTS
          ---------------------------------------------------------------- */}
      <SectionBox colors={colors} accentColor={colors.greenAccent[600]}>
        <SectionTitle
          title="Signup Requests"
          subtitle="Review and approve or reject new account requests"
          linkTo="/users"
          linkLabel="View all users"
          colors={colors}
          action={
            standardSignupRequests.length > 0 ? (
              <Box
                px="10px" py="3px" borderRadius="20px"
                backgroundColor={`${colors.blueAccent[800]}`}
                border={`1px solid ${colors.blueAccent[600]}`}
              >
                <Typography fontSize="11px" fontWeight={700} color={colors.blueAccent[200]}>
                  {standardSignupRequests.length} pending
                </Typography>
              </Box>
            ) : null
          }
        />

        {standardSignupRequests.length === 0 ? (
          <Box
            display="flex" flexDirection="column" alignItems="center" justifyContent="center"
            py="36px" gap="10px"
            border={`1px dashed ${colors.grey[700]}`}
            borderRadius="6px"
          >
            <InboxOutlinedIcon sx={{ fontSize: 36, color: colors.grey[600] }} />
            <Typography color={colors.grey[500]} fontSize="13px">No pending requests</Typography>
          </Box>
        ) : (
          <Stack spacing="10px">
            {standardSignupRequests.map((req) => (
              <Box
                key={req.id}
                display="flex" alignItems="center" gap="14px"
                px="16px" py="12px"
                backgroundColor={`${colors.greenAccent[900]}33`}
                borderRadius="6px"
                border={`2px solid ${colors.greenAccent[600]}`}
                transition="all 0.2s ease"
                sx={{ "&:hover": { backgroundColor: `${colors.greenAccent[900]}55`, borderColor: colors.greenAccent[500] } }}
              >
                {/* Avatar */}
                <Box
                  width="38px" height="38px" borderRadius="50%" flexShrink={0}
                  display="flex" alignItems="center" justifyContent="center"
                  backgroundColor={colors.greenAccent[800]}
                >
                  <Typography fontSize="13px" fontWeight={700} color={colors.greenAccent[200]}>
                    {req.firstName[0]}{req.surname[0]}
                  </Typography>
                </Box>

                {/* Info */}
                <Box flex={1} minWidth={0}>
                  <Box display="flex" alignItems="center" gap="8px" flexWrap="wrap">
                    <Typography fontSize="14px" fontWeight={600} color={colors.grey[100]}>
                      {req.firstName} {req.surname}
                    </Typography>
                    <Chip
                      label={req.requestedRole}
                      size="small"
                      sx={{
                        fontSize: "10px", height: "18px", textTransform: "capitalize",
                        backgroundColor: colors.greenAccent[800],
                        color: colors.greenAccent[200],
                        fontWeight: 600,
                      }}
                    />
                  </Box>
                  <Typography fontSize="12px" color={colors.grey[500]} noWrap>
                    {req.email}
                  </Typography>
                </Box>

                {/* Date */}
                <Box display="flex" alignItems="center" gap="4px" flexShrink={0}>
                  <AccessTimeOutlinedIcon sx={{ fontSize: 13, color: colors.grey[500] }} />
                  <Typography fontSize="11px" color={colors.grey[500]}>
                    {formatDate(req.requestedAt)}
                  </Typography>
                </Box>

                {/* Actions */}
                <Box display="flex" gap="8px" flexShrink={0}>
                  <Button
                    size="small"
                    variant="contained"
                    color="secondary"
                    startIcon={<HowToRegOutlinedIcon />}
                    onClick={() => handleApproveSignup(req)}
                    sx={{ textTransform: "none", fontSize: "12px", py: "5px" }}
                  >
                    Approve
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<BlockOutlinedIcon />}
                    onClick={() => handleRejectSignup(req)}
                    sx={{
                      textTransform: "none", fontSize: "12px", py: "5px",
                      borderColor: colors.redAccent[500],
                      color: colors.redAccent[400],
                      "&:hover": { backgroundColor: `${colors.redAccent[900]}55`, borderColor: colors.redAccent[400] },
                    }}
                  >
                    Reject
                  </Button>
                </Box>
              </Box>
            ))}
          </Stack>
        )}
      </SectionBox>

      {/* ----------------------------------------------------------------
          ADMINISTRATOR ROLE CONTROL (super admin exclusive)
          ---------------------------------------------------------------- */}
      <SectionBox colors={colors} accentColor={colors.blueAccent[500]}>
        <SectionTitle
          title="Administrator Role Control"
          subtitle="Promote a user to administrator or super administrator, or revoke an existing administrator's role"
          colors={colors}
        />

        <Box display="grid" gridTemplateColumns="1fr 1fr" gap="24px">
          {/* promote */}
          <Box
            p="18px" borderRadius="8px"
            backgroundColor={`${colors.blueAccent[900]}22`}
            border={`1.5px solid ${colors.blueAccent[700]}`}
          >
            <Box display="flex" alignItems="center" gap="8px" mb="14px">
              <KeyboardDoubleArrowUpOutlinedIcon sx={{ fontSize: 18, color: colors.blueAccent[300] }} />
              <Typography color={colors.blueAccent[200]} fontWeight="700" fontSize="13px">
                Promote User
              </Typography>
            </Box>
            <Stack spacing={1.5}>
              <TextField select variant="outlined" label="Promote to" value={promoteRole}
                onChange={(e) => { setPromoteRole(e.target.value); setPromoteUserId(""); }} fullWidth size="small"
                sx={{
                  "& .MuiOutlinedInput-root": {
                    backgroundColor: colors.blueAccent[900],
                    color: colors.blueAccent[100],
                    borderColor: colors.blueAccent[600],
                    "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: colors.blueAccent[500] },
                    "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: colors.blueAccent[400] },
                  },
                  "& .MuiInputLabel-root": { color: colors.blueAccent[300] },
                  "& .MuiInputBase-input": { color: colors.grey[100] },
                }}>
                <MenuItem value="administrator">Administrator</MenuItem>
                <MenuItem value="superadmin">Super Administrator</MenuItem>
              </TextField>
              <TextField select variant="outlined" label="User" value={promoteUserId}
                onChange={(e) => setPromoteUserId(e.target.value)} fullWidth size="small"
                sx={{
                  "& .MuiOutlinedInput-root": {
                    backgroundColor: colors.blueAccent[900],
                    color: colors.blueAccent[100],
                    borderColor: colors.blueAccent[600],
                    "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: colors.blueAccent[500] },
                    "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: colors.blueAccent[400] },
                  },
                  "& .MuiInputLabel-root": { color: colors.blueAccent[300] },
                  "& .MuiInputBase-input": { color: colors.grey[100] },
                }}>
                {promotableUsers.map((u) => (
                  <MenuItem key={u.id} value={u.id}>
                    {u.firstName} {u.surname}
                    <Chip label={u.role} size="small" sx={{ ml: 1, fontSize: "10px", height: "18px", textTransform: "capitalize", backgroundColor: colors.blueAccent[900], color: colors.blueAccent[300] }} />
                  </MenuItem>
                ))}
              </TextField>
              {selectedPromoteUser && (
                <Alert severity={promoteRole === "superadmin" ? "warning" : "info"} sx={{ fontSize: "11px", py: "4px" }}>
                  {promoteRole === "superadmin"
                    ? "This grants unrestricted access, including the ability to manage other administrators. This action cannot currently be undone from this panel."
                    : "Existing page permissions will be cleared, administrators have full access by default."}
                </Alert>
              )}
              <Button variant="contained" onClick={requestPromote}
                disabled={!promoteUserId}
                startIcon={<AdminPanelSettingsOutlinedIcon />}
                sx={{
                  textTransform: "none", fontSize: "13px", fontWeight: 600, py: "8px",
                  backgroundColor: colors.blueAccent[600],
                  "&:hover": { backgroundColor: colors.blueAccent[500] },
                }}>
                {promoteRole === "superadmin" ? "Promote to Super Administrator" : "Promote to Administrator"}
              </Button>
            </Stack>
          </Box>

          {/* demote */}
          <Box
            p="18px" borderRadius="8px"
            backgroundColor={`${colors.redAccent[900]}22`}
            border={`1.5px solid ${colors.redAccent[700]}`}
          >
            <Box display="flex" alignItems="center" gap="8px" mb="14px">
              <KeyboardDoubleArrowDownOutlinedIcon sx={{ fontSize: 18, color: colors.redAccent[400] }} />
              <Typography color={colors.redAccent[300]} fontWeight="700" fontSize="13px">
                Revoke Administrator Role
              </Typography>
            </Box>
            <Stack spacing={1.5}>
              <TextField select variant="outlined" label="Administrator" value={demoteUserId}
                onChange={(e) => setDemoteUserId(e.target.value)} fullWidth size="small"
                sx={{
                  "& .MuiOutlinedInput-root": {
                    backgroundColor: colors.redAccent[900],
                    color: colors.redAccent[100],
                    borderColor: colors.redAccent[600],
                    "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: colors.redAccent[500] },
                    "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: colors.redAccent[400] },
                  },
                  "& .MuiInputLabel-root": { color: colors.redAccent[300] },
                  "& .MuiInputBase-input": { color: colors.grey[100] },
                }}>
                {demotableUsers.map((u) => (
                  <MenuItem key={u.id} value={u.id}>
                    {u.firstName} {u.surname}
                  </MenuItem>
                ))}
              </TextField>
              <TextField select variant="outlined" label="Demote to" value={demoteRole}
                onChange={(e) => setDemoteRole(e.target.value)} fullWidth size="small"
                disabled={!demoteUserId}
                sx={{
                  "& .MuiOutlinedInput-root": {
                    backgroundColor: colors.redAccent[900],
                    color: colors.redAccent[100],
                    borderColor: colors.redAccent[600],
                    "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: colors.redAccent[500] },
                    "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: colors.redAccent[400] },
                  },
                  "& .MuiInputLabel-root": { color: colors.redAccent[300] },
                  "& .MuiInputBase-input": { color: colors.grey[100] },
                }}>
                <MenuItem value="engineer">Engineer</MenuItem>
                <MenuItem value="receptionist">Receptionist</MenuItem>
              </TextField>
              {selectedDemoteUser && (
                <Alert severity="warning" sx={{ fontSize: "11px", py: "4px" }}>
                  This removes administrator access immediately. {demoteRole
                    ? `Their role will be set to ${demoteRole} with no page permissions.`
                    : "Choose a role above to demote them into."}
                </Alert>
              )}
              <Button variant="outlined" onClick={requestDemote}
                disabled={!demoteUserId || !demoteRole}
                startIcon={<CancelOutlinedIcon />}
                sx={{
                  borderColor: colors.redAccent[500], color: colors.redAccent[300],
                  textTransform: "none", fontSize: "13px", fontWeight: 600,
                  "&:hover": { backgroundColor: `${colors.redAccent[900]}55`, borderColor: colors.redAccent[400] },
                }}>
                Revoke Administrator Role
              </Button>
            </Stack>
          </Box>
        </Box>
      </SectionBox>

      {/* ----------------------------------------------------------------
          SPECIAL PAGE ACCESS (engineers/receptionists)
          ---------------------------------------------------------------- */}
      <SectionBox colors={colors} accentColor={colors.blueAccent[500]}>
        <SectionTitle
          title="Special Page Access"
          subtitle="Grant or revoke page permissions for Admins, Staff, Engineers & Receptionists"
          colors={colors}
        />

        <Box display="grid" gridTemplateColumns="1fr 1fr" gap="24px">
          {/* assign */}
          <Box
            p="18px" borderRadius="8px"
            backgroundColor={`${colors.greenAccent[900]}22`}
            border={`1.5px solid ${colors.greenAccent[700]}`}
          >
            <Box display="flex" alignItems="center" gap="8px" mb="14px">
              <CheckCircleOutlineIcon sx={{ fontSize: 18, color: colors.greenAccent[400] }} />
              <Typography color={colors.greenAccent[300]} fontWeight="700" fontSize="13px">
                Grant Permission
              </Typography>
            </Box>
            <Stack spacing={1.5}>
              <TextField select variant="outlined" label="User" value={assignUserId}
                onChange={(e) => handleAssignUserChange(e.target.value)} fullWidth size="small"
                sx={{
                  "& .MuiOutlinedInput-root": {
                    backgroundColor: colors.greenAccent[900],
                    color: colors.greenAccent[100],
                    borderColor: colors.greenAccent[600],
                    "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: colors.greenAccent[500] },
                    "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: colors.greenAccent[400] },
                  },
                  "& .MuiInputLabel-root": { color: colors.greenAccent[300] },
                  "& .MuiInputBase-input": { color: colors.grey[100] },
                }}>
                {permissionTargetUsers.map((u) => (
                  <MenuItem key={u.id} value={u.id}>
                    {u.firstName} {u.surname}
                    <Chip label={u.role} size="small" sx={{ ml: 1, fontSize: "10px", height: "18px", textTransform: "capitalize", backgroundColor: colors.greenAccent[900], color: colors.greenAccent[300] }} />
                  </MenuItem>
                ))}
              </TextField>
              <TextField select variant="outlined" label="Page" value={assignPage}
                onChange={(e) => setAssignPage(e.target.value)} fullWidth size="small"
                disabled={!assignUserId}
                sx={{
                  "& .MuiOutlinedInput-root": {
                    backgroundColor: colors.greenAccent[900],
                    color: colors.greenAccent[100],
                    borderColor: colors.greenAccent[600],
                    "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: colors.greenAccent[500] },
                    "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: colors.greenAccent[400] },
                  },
                  "& .MuiInputLabel-root": { color: colors.greenAccent[300] },
                  "& .MuiInputBase-input": { color: colors.grey[100] },
                }}>
                {assignablePages.map((p) => (
                  <MenuItem key={p} value={p} sx={{ textTransform: "capitalize" }}>{pageLabel(p)}</MenuItem>
                ))}
              </TextField>
              <Button variant="contained" color="secondary" onClick={handleAssignRole}
                disabled={!assignUserId || !assignPage}
                startIcon={<CheckCircleOutlineIcon />}
                sx={{ textTransform: "none", fontSize: "13px", fontWeight: 600, py: "8px" }}>
                Grant Access
              </Button>
            </Stack>
          </Box>

          {/* revoke */}
          <Box
            p="18px" borderRadius="8px"
            backgroundColor={`${colors.redAccent[900]}22`}
            border={`1.5px solid ${colors.redAccent[700]}`}
          >
            <Box display="flex" alignItems="center" gap="8px" mb="14px">
              <BlockOutlinedIcon sx={{ fontSize: 18, color: colors.redAccent[400] }} />
              <Typography color={colors.redAccent[300]} fontWeight="700" fontSize="13px">
                Revoke Permission
              </Typography>
            </Box>
            <Stack spacing={1.5}>
              <TextField select variant="outlined" label="User" value={removeUserId}
                onChange={(e) => handleRemoveUserChange(e.target.value)} fullWidth size="small"
                sx={{
                  "& .MuiOutlinedInput-root": {
                    backgroundColor: colors.redAccent[900],
                    color: colors.redAccent[100],
                    borderColor: colors.redAccent[600],
                    "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: colors.redAccent[500] },
                    "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: colors.redAccent[400] },
                  },
                  "& .MuiInputLabel-root": { color: colors.redAccent[300] },
                  "& .MuiInputBase-input": { color: colors.grey[100] },
                }}>
                {/* includes admins even though their permissions array is empty */}
                {permissionTargetUsers
                  .filter((u) => u.permissions?.length > 0 || u.role === "administrator")
                  .map((u) => (
                    <MenuItem key={u.id} value={u.id}>
                      {u.firstName} {u.surname}
                      <Chip label={u.role} size="small" sx={{ ml: 1, fontSize: "10px", height: "18px", textTransform: "capitalize", backgroundColor: colors.redAccent[900], color: colors.redAccent[300] }} />
                    </MenuItem>
                  ))}
              </TextField>
              <TextField select variant="outlined" label="Page to Revoke" value={removePage}
                onChange={(e) => setRemovePage(e.target.value)} fullWidth size="small"
                disabled={!removeUserId}
                sx={{
                  "& .MuiOutlinedInput-root": {
                    backgroundColor: colors.redAccent[900],
                    color: colors.redAccent[100],
                    borderColor: colors.redAccent[600],
                    "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: colors.redAccent[500] },
                    "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: colors.redAccent[400] },
                  },
                  "& .MuiInputLabel-root": { color: colors.redAccent[300] },
                  "& .MuiInputBase-input": { color: colors.grey[100] },
                }}>
                {removablePages.map((p) => (
                  <MenuItem key={p} value={p} sx={{ textTransform: "capitalize" }}>{pageLabel(p)}</MenuItem>
                ))}
              </TextField>
              <Button variant="outlined" onClick={handleRemoveRole}
                disabled={!removeUserId || !removePage}
                startIcon={<CancelOutlinedIcon />}
                sx={{
                  borderColor: colors.redAccent[500], color: colors.redAccent[300],
                  textTransform: "none", fontSize: "13px", fontWeight: 600,
                  "&:hover": { backgroundColor: `${colors.redAccent[900]}55`, borderColor: colors.redAccent[400] },
                }}>
                Revoke Access
              </Button>
            </Stack>
          </Box>
        </Box>
      </SectionBox>

      {/* ----------------------------------------------------------------
          ACCOUNT STATUS (FSR-SCH-028) — deactivate / reactivate
          ---------------------------------------------------------------- */}
      <SectionBox colors={colors} accentColor={colors.redAccent[500]}>
        <SectionTitle
          title="Account Status"
          subtitle="Deactivated people keep their records but cannot be given new tasks. Admins are told about their Pending tasks so they can reassign or cancel them."
          colors={colors}
        />
        {users.length === 0 ? (
          <Typography fontSize="13px" color={colors.grey[400]}>No users yet.</Typography>
        ) : (
          <Stack spacing="8px">
            {users.map((u) => {
              const active = u.isActive !== false;
              const isMe = String(u.id) === myId;
              return (
                <Box key={u.id} display="flex" alignItems="center" gap="12px" p="10px 14px" borderRadius="6px" backgroundColor={colors.primary[500]}>
                  <Box flex={1} minWidth={0}>
                    <Typography fontSize="13px" fontWeight={600} color={active ? colors.grey[100] : colors.grey[500]} sx={{ wordBreak: "break-word" }}>
                      {u.firstName} {u.surname}{isMe ? " (you)" : ""}
                    </Typography>
                    <Typography fontSize="11.5px" color={colors.grey[500]} sx={{ wordBreak: "break-all" }}>{u.email} · {u.role}</Typography>
                  </Box>
                  <Chip size="small" label={active ? "Active" : "Deactivated"}
                    sx={{ fontSize: "11px", fontWeight: 600, backgroundColor: active ? colors.greenAccent[800] : colors.redAccent[800], color: active ? colors.greenAccent[200] : colors.redAccent[200] }} />
                  <Button size="small" variant="outlined" disabled={isMe && active}
                    color={active ? "error" : "success"}
                    onClick={() => requestStatusChange(u, !active)}
                    sx={{ textTransform: "none", fontSize: "12px", minWidth: "96px" }}>
                    {active ? "Deactivate" : "Reactivate"}
                  </Button>
                </Box>
              );
            })}
          </Stack>
        )}
      </SectionBox>

      {/* ----------------------------------------------------------------
          SCHEDULE IMPORT SCOPE (FSR-SCH-025)
          ---------------------------------------------------------------- */}
      <SectionBox colors={colors} accentColor={colors.greenAccent[600]}>
        <SectionTitle
          title="Schedule Import Scope"
          subtitle="Choose who an employee with the Schedule import permission may assign imported tasks to. They can always assign to themselves. Admins and Super Admins are not limited."
          colors={colors}
        />
        {importers.length === 0 ? (
          <Typography fontSize="13px" color={colors.grey[400]}>
            Nobody has the Schedule import permission yet. Grant "schedule:import" in Permission Management first.
          </Typography>
        ) : (
          <Box display="flex" flexDirection="column" gap="14px">
            <TextField select label="Employee with import permission" value={scopeUserId}
              onChange={(e) => setScopeUserId(e.target.value)} fullWidth size="small">
              {importers.map((u) => (
                <MenuItem key={u.id} value={u.id}>{u.firstName} {u.surname} ({u.role})</MenuItem>
              ))}
            </TextField>
            {scopeUserId && (
              <>
                <Autocomplete
                  multiple size="small" disableCloseOnSelect
                  options={scopeChoices.filter((u) => u.id !== scopeUserId)}
                  value={scopeChoices.filter((u) => scopeDraft.includes(u.id))}
                  getOptionLabel={(u) => `${u.firstName} ${u.surname}`}
                  isOptionEqualToValue={(a, b) => a.id === b.id}
                  onChange={(_, v) => setScopeDraft(v.map((u) => u.id))}
                  renderInput={(params) => <TextField {...params} label="May assign imported tasks to" placeholder="Search people" />}
                />
                <Typography fontSize="11.5px" color={colors.grey[500]}>
                  Only approved, active people can be added. Someone who is deactivated later is refused at import time.
                </Typography>
                <Box display="flex" justifyContent="flex-end">
                  <Button variant="contained" color="secondary" disabled={!scopeDirty || scopeSaving} onClick={saveScope}
                    sx={{ textTransform: "none", fontWeight: 600, px: "24px" }}>
                    {scopeSaving ? "Saving…" : "Save scope"}
                  </Button>
                </Box>
              </>
            )}
          </Box>
        )}
      </SectionBox>

      {/* ----------------------------------------------------------------
          ADD CLIENT
          ---------------------------------------------------------------- */}
      <SectionBox colors={colors} accentColor={colors.grey[500]}>
        <SectionTitle
          title="Add Client"
          subtitle="Register a new client company manually or import from a file"
          linkTo="/clients-list"
          linkLabel="View all clients"
          colors={colors}
          action={
            <Button
              size="small" variant="outlined"
              startIcon={<UploadFileOutlinedIcon />}
              onClick={openClientImport}
              sx={{
                borderColor: colors.blueAccent[500], color: colors.blueAccent[300],
                fontSize: "12px", textTransform: "none",
                "&:hover": { borderColor: colors.blueAccent[300], backgroundColor: colors.blueAccent[900] },
              }}
            >
              Import Excel / CSV
            </Button>
          }
        />

        <Box
          p="18px" borderRadius="8px"
          backgroundColor={`${colors.blueAccent[900]}22`}
          border={`1.5px solid ${colors.blueAccent[700]}`}
        >
          <Box display="grid" gridTemplateColumns="repeat(2, 1fr)" gap="14px" mb="14px">
            <TextField variant="outlined" label="Company Name" value={clientForm.companyName}
              onChange={(e) => handleClientFormChange("companyName", e.target.value)}
              fullWidth error={!!clientError && !clientForm.companyName}
              sx={{
                "& .MuiOutlinedInput-root": {
                  backgroundColor: colors.blueAccent[900],
                  color: colors.blueAccent[100],
                  borderColor: colors.blueAccent[600],
                  "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: colors.blueAccent[500] },
                  "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: colors.blueAccent[400] },
                },
                "& .MuiInputLabel-root": { color: colors.blueAccent[300] },
                "& .MuiInputBase-input": { color: colors.grey[100] },
              }} />
            <TextField variant="outlined" label="Address" value={clientForm.address}
              onChange={(e) => handleClientFormChange("address", e.target.value)}
              fullWidth error={!!clientError && !clientForm.address}
              sx={{
                "& .MuiOutlinedInput-root": {
                  backgroundColor: colors.blueAccent[900],
                  color: colors.blueAccent[100],
                  borderColor: colors.blueAccent[600],
                  "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: colors.blueAccent[500] },
                  "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: colors.blueAccent[400] },
                },
                "& .MuiInputLabel-root": { color: colors.blueAccent[300] },
                "& .MuiInputBase-input": { color: colors.grey[100] },
              }} />
          </Box>

          {clientError && (
            <Alert severity="error" sx={{ mb: "14px", fontSize: "12px", py: "6px" }}>{clientError}</Alert>
          )}

          <Box display="flex" justifyContent="flex-end">
            <Button variant="contained" color="secondary" onClick={handleAddClient}
              startIcon={<BusinessOutlinedIcon />} sx={{ px: "24px", textTransform: "none", fontWeight: 600, py: "8px" }}>
              Add Client
            </Button>
          </Box>
        </Box>
      </SectionBox>

      {/* import dialog — clients only */}
      <ClientImportDialog
        open={clientImportOpen}
        onClose={closeClientImport}
        onImported={handleClientImport}
        colors={colors}
      />

      {/* confirm dialog — admin role changes */}
      <ConfirmDialog
        open={!!confirmAction}
        onClose={closeConfirm}
        onConfirm={handleConfirmedAction}
        colors={colors}
        tone={confirmAction?.type === "demote" ? "danger" : "info"}
        title={
          confirmAction?.type === "promote"
            ? `Promote to ${confirmAction?.targetRole === "superadmin" ? "Super Administrator" : "Administrator"}`
            : "Revoke Administrator Role"
        }
        confirmLabel={confirmAction?.type === "promote" ? "Promote" : "Revoke"}
        message={
          confirmAction?.type === "promote"
            ? confirmAction?.targetRole === "superadmin"
              ? `${confirmAction?.user?.firstName} ${confirmAction?.user?.surname} will gain unrestricted super administrator access, including the ability to manage other administrators. This cannot currently be undone from this panel. Continue?`
              : `${confirmAction?.user?.firstName} ${confirmAction?.user?.surname} will gain full administrator access, with every page granted by default. Continue?`
            : `${confirmAction?.user?.firstName} ${confirmAction?.user?.surname} will lose administrator access immediately and be set to ${confirmAction?.targetRole || "the selected role"}, with no page permissions. Continue?`
        }
      />

      {/* confirm dialog — deactivate / reactivate */}
      <ConfirmDialog
        open={!!statusTarget}
        onClose={closeStatusConfirm}
        onConfirm={confirmStatusChange}
        colors={colors}
        tone={statusTarget?.isActive ? "info" : "danger"}
        title={statusTarget?.isActive ? "Reactivate account" : "Deactivate account"}
        confirmLabel={statusBusy ? "Working…" : statusTarget?.isActive ? "Reactivate" : "Deactivate"}
        message={
          statusTarget?.isActive
            ? `${statusTarget?.user?.firstName} ${statusTarget?.user?.surname} can be given new tasks again.`
            : `${statusTarget?.user?.firstName} ${statusTarget?.user?.surname} will no longer be assignable. Their records are kept, and Admins will be told about any Pending tasks so they can be reassigned or cancelled. Continue?`
        }
      />

      {/* toast */}
      <Snackbar
        open={toast.open} autoHideDuration={3500}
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

export default SuperAdminPage;