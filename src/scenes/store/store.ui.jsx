// Store presentation only. Reuse the existing Supply / Schedule / Report visual language.
import { createContext, useContext } from "react";
import { Box, Button as MuiButton, Dialog as MuiDialog, DialogTitle as MuiTitle,
  DialogContent as MuiContent, DialogActions as MuiActions, IconButton,
  TextField as MuiField, Typography, useMediaQuery, useTheme } from "@mui/material";
import CloseOutlinedIcon from "@mui/icons-material/CloseOutlined";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import { useKit, btnBase, btnNeutral } from "../supply/supply.ui";

const CloseContext = createContext(null);
export const useStoreUi = () => {
  const kit = useKit();
  const { colors, ui, a11y } = kit;
  return { ...kit,
    panelSx: { borderRadius: "8px", border: `1px solid ${ui.line}`, backgroundColor: colors.primary[400], backgroundImage: "none", minWidth: 0 },
    tableSx: {
      "& .MuiTableContainer-root": { border: `1px solid ${ui.line}`, borderRadius: "8px" },
      "& .MuiTableCell-root": { borderColor: ui.line, fontSize: "13px", overflowWrap: "anywhere" },
      "& .MuiTableCell-head": { backgroundColor: colors.primary[400], color: a11y.muted, fontWeight: 700, fontSize: "12px" },
      "& .MuiTableRow-hover:hover": { backgroundColor: ui.hover },
    },
  };
};

export const Dialog = ({ children, onClose, PaperProps, ...props }) => {
  const { paperSx, tableSx } = useStoreUi();
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down("sm"));
  const small = mobile && props.maxWidth !== "xs";
  return <CloseContext.Provider value={onClose}>
    <MuiDialog onClose={onClose} fullScreen={small} scroll="paper" {...props}
      PaperProps={{ ...PaperProps, sx: [paperSx, tableSx, PaperProps?.sx || {}, { ...(small ? { m: 0, borderRadius: 0 } : {}), overflow: "hidden" }] }}>
      {children}
    </MuiDialog>
  </CloseContext.Provider>;
};
export const DialogTitle = ({ children, subtitle, icon, sx, ...props }) => {
  const { titleSx, colors, a11y } = useKit();
  const close = useContext(CloseContext);
  return <MuiTitle component="div" {...props} sx={[titleSx, { flexShrink: 0, px: { xs: 2, sm: 3 } }, sx || {}]}>
    <Box display="flex" alignItems="center" color={a11y.accent} aria-hidden="true">{icon || <Inventory2OutlinedIcon />}</Box>
    <Box flex={1} minWidth={0}>
      <Typography component="h2" fontSize="17px" fontWeight={700} color={colors.grey[100]} sx={{ overflowWrap: "anywhere" }}>{children}</Typography>
      {subtitle && <Typography fontSize="13px" fontWeight={400} color={a11y.muted} mt="3px">{subtitle}</Typography>}
    </Box>
    {close && <IconButton aria-label="Close dialog" onClick={e => close(e, "closeButton")} size="small" sx={{ color: a11y.muted }}><CloseOutlinedIcon /></IconButton>}
  </MuiTitle>;
};
export const DialogContent = ({ sx, ...props }) => {
  const { contentSx } = useKit();
  return <MuiContent {...props} sx={[contentSx, { px: { xs: 2, sm: 3 }, pb: 3, minWidth: 0, overflowX: "auto" }, sx || {}]} />;
};
export const DialogActions = ({ sx, ...props }) => {
  const { actionsSx } = useKit();
  return <MuiActions {...props} sx={[actionsSx, { px: { xs: 2, sm: 3 }, flexWrap: "wrap", flexShrink: 0, "& > :not(style) ~ :not(style)": { ml: 0 } }, sx || {}]} />;
};
export const TextField = ({ SelectProps, variant = "filled", ...props }) => {
  const { selectProps } = useKit();
  return <MuiField variant={variant} {...props} SelectProps={props.select ? { ...selectProps, ...SelectProps } : SelectProps} />;
};
export const Button = ({ sx, variant = "text", color, ...props }) => {
  const { colors, ui } = useKit();
  return <MuiButton variant={variant} color={color || (variant === "contained" ? "secondary" : "inherit")} {...props}
    sx={[btnBase, variant === "outlined" && !color ? btnNeutral(colors, ui) : {}, sx || {}]} />;
};
export const Section = ({ title, hint, action, children, sx }) => {
  const { panelSx, a11y } = useStoreUi();
  return <Box sx={[panelSx, { p: { xs: 1.5, sm: 2 }, mb: 2 }, sx || {}]}>
    <Box display="flex" alignItems="flex-start" justifyContent="space-between" gap={1} flexWrap="wrap" mb={children ? 1.5 : 0}>
      <Box minWidth={0}><Typography component="h3" fontWeight={700} fontSize="15px">{title}</Typography>
      {hint && <Typography fontSize="12.5px" color={a11y.muted}>{hint}</Typography>}</Box>{action}
    </Box>{children}
  </Box>;
};
