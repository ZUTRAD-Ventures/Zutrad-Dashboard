// ─────────────────────────────────────────────────────────────────────────────
// supply.ui.jsx: small presentational pieces for the Supply page.
//
// These follow the same look as the Reports and Schedule pages (hairline
// borders, 8px cards, a coloured left edge for status, rectangular tags, one
// button language) so the three pages feel like one product. There is no logic
// in here: no fetching, no permissions, no state beyond what a control needs.
//
// Colours still come from the shared `tokens` palette. Dividers, hover and
// raised surfaces are derived from grey[100] with alpha, so they stay correct in
// both light and dark mode without new theme tokens.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useMemo, useState } from "react";
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress,
  TextField, Typography, useTheme,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import AttachFileOutlinedIcon from "@mui/icons-material/AttachFileOutlined";
import UploadFileOutlinedIcon from "@mui/icons-material/UploadFileOutlined";
import { tokens } from "../../theme";
import { readableColors } from "../schedule/schedule.a11y";
import { createTransfer, sharedTransfer, canCancel, PHASE, formatBytes, formatDuration } from "../../utils/uploadTransfer";

// visually hidden but read by screen readers (live-region text)
export const visuallyHidden = {
  border: 0, clip: "rect(0 0 0 0)", height: "1px", margin: "-1px",
  overflow: "hidden", padding: 0, position: "absolute", whiteSpace: "nowrap", width: "1px",
};

export const NUMERIC = { fontVariantNumeric: "tabular-nums" };

/* ── Hairlines and washes ──────────────────────────────────────────────────── */
export const makeUi = (colors) => ({
  line: alpha(colors.grey[100], 0.12),
  lineStrong: alpha(colors.grey[100], 0.26),
  lineHover: alpha(colors.grey[100], 0.45),
  wash: alpha(colors.grey[100], 0.04),
  hover: alpha(colors.grey[100], 0.08),
});

// Short press and hover feedback. Switched off for people who ask for less motion.
export const calm = {
  "@media (prefers-reduced-motion: reduce)": {
    transition: "none",
    "&:active:not(:disabled)": { transform: "none" },
  },
};

/* ── Button language ───────────────────────────────────────────────────────── */
export const btnBase = {
  textTransform: "none", fontSize: "13px", fontWeight: 600, borderRadius: "6px", px: "14px",
  minHeight: { xs: 40, sm: 34 }, whiteSpace: "nowrap",
  transition: "background-color .15s ease, border-color .15s ease, color .15s ease, transform .1s ease",
  "&:active:not(:disabled)": { transform: "scale(0.98)" },
  ...calm,
};
export const btnNeutral = (colors, ui) => ({
  ...btnBase, borderColor: ui.lineStrong, color: colors.grey[200],
  "&:hover": { borderColor: ui.lineHover, backgroundColor: ui.hover },
});
export const btnGhost = (a11y, ui) => ({
  ...btnBase, color: a11y.link,
  "&:hover": { backgroundColor: ui.hover },
});
export const btnPositive = (colors) => ({
  ...btnBase, backgroundColor: colors.greenAccent[700], color: colors.greenAccent[100],
  "&:hover": { backgroundColor: colors.greenAccent[600] },
});
export const btnPositiveOutline = (colors, a11y) => ({
  ...btnBase, borderColor: colors.greenAccent[600], color: a11y.accent,
  "&:hover": { borderColor: a11y.accent, backgroundColor: colors.greenAccent[900] },
});
export const btnDangerOutline = (colors, a11y) => ({
  ...btnBase, borderColor: colors.redAccent[500], color: a11y.danger,
  "&:hover": { borderColor: colors.redAccent[400], backgroundColor: alpha(colors.redAccent[500], 0.12) },
});

/* ── StatCard: same shape as Reports and Schedule, with an optional hint line ─ */
export const StatCard = ({ icon, label, value, hint, accent, colors, ui, muted }) => (
  <Box
    display="flex" alignItems="center" gap="14px" px="16px" py="12px"
    backgroundColor={colors.primary[400]}
    sx={{ borderRadius: "8px", border: `1px solid ${ui.line}`, borderLeft: `3px solid ${accent}`, minWidth: 0 }}
  >
    <Box color={accent} display="flex" aria-hidden="true">{icon}</Box>
    <Box minWidth={0}>
      <Typography fontSize="22px" fontWeight="700" color={colors.grey[100]} lineHeight={1.1} sx={NUMERIC}>
        {value}
      </Typography>
      <Typography fontSize="12px" color={muted} mt="2px">{label}</Typography>
      {hint && (
        <Typography fontSize="11.5px" color={muted} mt="1px" sx={NUMERIC}>{hint}</Typography>
      )}
    </Box>
  </Box>
);

/* ── Small labelled value used in card detail grids ───────────────────────── */
export const Meta = ({ label, children, colors, muted, wide }) => (
  <Box minWidth={0} sx={wide ? { gridColumn: "1 / -1" } : undefined}>
    <Typography component="dt" fontSize="12px" fontWeight={500} color={muted} sx={{ m: 0 }}>
      {label}
    </Typography>
    <Typography
      component="dd" fontSize="13px" color={colors.grey[100]} fontWeight={500}
      sx={{ m: 0, mt: "2px", wordBreak: "break-word", ...NUMERIC }}
    >
      {children}
    </Typography>
  </Box>
);

/* ── Small status tag (rectangular, not a pill, so it reads as a label) ───── */
export const Tag = ({ icon, label, bg, color, border }) => (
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

/* ── Panel for items that need attention ───────────────────────────────────── */
export const Panel = ({ accent, title, colors, ui, children, action }) => (
  <Box
    mb="16px" backgroundColor={colors.primary[400]}
    sx={{ borderRadius: "8px", border: `1px solid ${ui.line}`, borderLeft: `4px solid ${accent}`, p: "14px 20px" }}
  >
    <Box display="flex" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap="10px 16px">
      <Box minWidth={0}>
        <Typography component="h2" color={colors.grey[100]} fontWeight="700" fontSize="14px">
          {title}
        </Typography>
        {children}
      </Box>
      {action}
    </Box>
  </Box>
);

/* ── Status of a supply line or entry: colours that read in both themes ───── */
// Mirrors the pairs used by the Schedule page's status chips.
export const statusLook = (status, colors, a11y) => {
  switch (status) {
    case "posted":
      return { bg: colors.greenAccent[800], text: colors.greenAccent[200], edge: colors.greenAccent[500] };
    case "pending_approval":
      return { bg: colors.blueAccent[800], text: colors.blueAccent[100], edge: colors.blueAccent[400] };
    case "reversed":
      return { bg: colors.redAccent[800], text: colors.redAccent[200], edge: colors.redAccent[400] };
    case "rejected":
      return { bg: colors.redAccent[800], text: colors.redAccent[200], edge: colors.redAccent[500] };
    case "withdrawn":
    default:
      return { bg: colors.grey[800], text: colors.grey[200], edge: a11y.muted };
  }
};


/* ─────────────────────────────────────────────────────────────────────────────
   Dialog kit
   One look for every Supply dialog (new supply, approvals, repayment, reversal and
   all the Manage screens), copied from the Schedule and Reports dialogs: a hairline
   header and footer, soft filled fields with one focus ring, roomy dropdown rows,
   cards with a coloured edge and the same button language.
   ───────────────────────────────────────────────────────────────────────────── */
const buildKit = (colors, a11y, ui) => {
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
    "& .MuiCheckbox-root, & .MuiRadio-root, & .MuiSwitch-root": { color: a11y.muted },
    "& .MuiFormControlLabel-label": { fontSize: "13.5px", color: colors.grey[100] },
  };
  const menuPaper = {
    mt: "6px", backgroundColor: colors.primary[400], backgroundImage: "none", borderRadius: "10px",
    border: `1px solid ${ui.lineStrong}`, boxShadow: `0 12px 32px ${alpha("#000", 0.35)}`, maxHeight: 320,
    "& .MuiList-root": { p: "6px" },
    "& .MuiMenuItem-root": {
      borderRadius: "6px", minHeight: 40, px: "12px", py: "8px", fontSize: "14px", color: colors.grey[100],
      whiteSpace: "normal", wordBreak: "break-word",
      transition: "background-color .12s ease", ...calm,
      "&:hover, &.Mui-focusVisible": { backgroundColor: ui.hover },
      "&.Mui-selected": { backgroundColor: alpha(colors.blueAccent[500], 0.22), fontWeight: 600 },
      "&.Mui-selected:hover": { backgroundColor: alpha(colors.blueAccent[500], 0.32) },
    },
  };
  return {
    colors, a11y, ui, fieldStyles,
    selectProps: { MenuProps: { PaperProps: { sx: menuPaper } } },
    paperSx: {
      backgroundColor: colors.primary[400], backgroundImage: "none", borderRadius: "10px",
      border: `1px solid ${ui.line}`, m: { xs: "12px", sm: "32px" }, ...fieldStyles,
      "& :focus-visible": { outline: `3px solid ${a11y.link}`, outlineOffset: "2px" },
    },
    titleSx: { display: "flex", alignItems: "center", gap: "10px", fontSize: "16px", fontWeight: 700, px: "24px", py: "16px", borderBottom: `1px solid ${ui.line}` },
    contentSx: { pt: "20px !important" },
    actionsSx: { px: "24px", py: "14px", gap: "8px", borderTop: `1px solid ${ui.line}` },
    cancelSx: { ...btnBase, color: colors.grey[200], "&:hover": { backgroundColor: ui.hover } },
  };
};

export const useKit = () => {
  const theme = useTheme();
  return useMemo(() => {
    const colors = tokens(theme.palette.mode);
    return buildKit(colors, readableColors(colors), makeUi(colors));
  }, [theme.palette.mode]);
};

/* Dialog frame: icon and title on a hairline header, scrolling body, hairline footer. */
export const DialogFrame = ({ open = true, onClose, busy, title, subtitle, icon, maxWidth = "md", children, actions }) => {
  const { paperSx, titleSx, contentSx, actionsSx, a11y, colors } = useKit();
  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth={maxWidth} fullWidth PaperProps={{ sx: paperSx }}>
      <DialogTitle component="div" sx={titleSx}>
        {icon && <Box display="flex" sx={{ color: a11y.accent }} aria-hidden="true">{icon}</Box>}
        <Box minWidth={0}>
          <Typography component="h2" fontSize="16px" fontWeight={700} color={colors.grey[100]} lineHeight={1.3} sx={{ wordBreak: "break-word" }}>
            {title}
          </Typography>
          {subtitle && <Typography fontSize="12.5px" fontWeight={400} color={a11y.muted} mt="2px">{subtitle}</Typography>}
        </Box>
      </DialogTitle>
      <DialogContent sx={contentSx}>
        <Box display="flex" flexDirection="column" gap="16px">{children}<SharedUploadStatus clearOnMount /></Box>
      </DialogContent>
      {actions && <DialogActions sx={actionsSx}>{actions}</DialogActions>}
    </Dialog>
  );
};

/* Filled field with the shared dropdown look. Pass `select` for a dropdown. */
export const Field = ({ children, InputLabelProps, ...props }) => {
  const { selectProps } = useKit();
  return (
    <TextField
      variant="filled" fullWidth
      SelectProps={props.select ? selectProps : undefined}
      InputLabelProps={props.type === "date" ? { shrink: true, ...InputLabelProps } : InputLabelProps}
      {...props}
    >
      {children}
    </TextField>
  );
};

/* Notices: quiet outlined boxes in the severity colour. */
export const Notice = ({ severity = "info", children, ...rest }) => (
  <Alert
    severity={severity} variant="outlined"
    sx={{ fontSize: "13px", borderRadius: "8px", alignItems: "center", py: "4px", lineHeight: 1.55 }}
    {...rest}
  >
    {children}
  </Alert>
);

/* Small heading above a group of fields. */
export const SectionHeading = ({ children, right }) => {
  const { a11y } = useKit();
  return (
    <Box display="flex" alignItems="center" justifyContent="space-between" gap="12px" flexWrap="wrap">
      <Typography component="h3" fontSize="12px" fontWeight={700} color={a11y.muted} sx={{ textTransform: "uppercase", letterSpacing: "0.06em" }}>
        {children}
      </Typography>
      {right}
    </Box>
  );
};

/* Card for one repeated item (a supply line, a period, an approval). */
export const Block = ({ title, right, accent, children, ...rest }) => {
  const { colors, ui } = useKit();
  return (
    <Box
      role="group"
      sx={{ borderRadius: "8px", border: `1px solid ${ui.line}`, borderLeft: `3px solid ${accent ?? ui.lineStrong}`, backgroundColor: ui.wash, p: { xs: "14px", sm: "16px 18px" }, minWidth: 0 }}
      {...rest}
    >
      {(title || right) && (
        <Box display="flex" alignItems="center" justifyContent="space-between" gap="12px" mb="14px" flexWrap="wrap">
          <Typography component="h3" fontSize="14px" fontWeight={700} color={colors.grey[100]}>{title}</Typography>
          {right}
        </Box>
      )}
      <Box display="flex" flexDirection="column" gap="14px">{children}</Box>
    </Box>
  );
};

/* Evidence picker: the same dashed drop target the Schedule import uses. */
export const FileDrop = ({ files, setFiles, label, required, hint, accept = ".pdf,.png,.jpg,.jpeg,.docx,.xlsx", multiple = true, disabled }) => {
  const { colors, a11y, ui } = useKit();
  return (
    <Box>
      <Box
        component="label"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); if (!disabled) setFiles(Array.from(e.dataTransfer.files || []).slice(0, multiple ? undefined : 1)); }}
        sx={{
          display: "flex", alignItems: "center", gap: "14px", p: "14px 16px", cursor: disabled ? "default" : "pointer", borderRadius: "8px",
          border: `2px dashed ${ui.lineStrong}`, backgroundColor: ui.wash, opacity: disabled ? 0.6 : 1,
          transition: "border-color .15s ease, background-color .15s ease",
          "&:hover": disabled ? undefined : { borderColor: a11y.accent, backgroundColor: ui.hover },
          "&:focus-within": { borderColor: a11y.accent },
          ...calm,
        }}
      >
        <UploadFileOutlinedIcon sx={{ fontSize: 28, color: a11y.accent }} />
        <Box minWidth={0}>
          <Typography color={colors.grey[100]} fontSize="14px" fontWeight={600}>
            {label}{required ? " *" : ""}
          </Typography>
          <Typography color={a11y.muted} fontSize="12px" mt="2px">
            {hint ?? "Click to choose files, or drag them here"}
          </Typography>
        </Box>
        <input hidden multiple={multiple} type="file" accept={accept || undefined} disabled={disabled} onChange={(e) => setFiles(Array.from(e.target.files || []))} />
      </Box>
      {files.length > 0 && (
        <Box display="flex" flexWrap="wrap" gap="6px" mt="10px" role="status">
          {files.map((f) => (
            <Tag key={`${f.name}-${f.size}`} icon={<AttachFileOutlinedIcon sx={{ fontSize: 14 }} />} label={f.name} color={colors.grey[200]} border={ui.lineStrong} />
          ))}
        </Box>
      )}
    </Box>
  );
};

/* Footer buttons. */
export const CancelButton = ({ children = "Cancel", sx, ...props }) => {
  const { cancelSx } = useKit();
  return <Button size="small" sx={{ ...cancelSx, ...sx }} {...props}>{children}</Button>;
};
export const PrimaryButton = ({ children, busy, danger, sx, ...props }) => (
  <Button
    size="small" variant="contained" color={danger ? "error" : "secondary"}
    aria-busy={busy || undefined} sx={{ ...btnBase, px: "20px", ...sx }}
    startIcon={busy ? <CircularProgress size={14} color="inherit" /> : null}
    {...props}
  >
    {children}
  </Button>
);
export const SecondaryButton = ({ children, sx, ...props }) => {
  const { colors, ui } = useKit();
  return <Button size="small" variant="outlined" sx={{ ...btnNeutral(colors, ui), ...sx }} {...props}>{children}</Button>;
};
export const LinkButton = ({ children, sx, ...props }) => {
  const { a11y, ui } = useKit();
  return <Button size="small" sx={{ ...btnGhost(a11y, ui), ...sx }} {...props}>{children}</Button>;
};

/* NFSR-SUP-006: one transfer holder per dialog. Pass `transfer` to the api call; render <UploadStatus {...} />. */
export const useTransfer = (shared = sharedTransfer) => {
  const transfer = useMemo(() => shared ?? createTransfer(), [shared]);
  const [state, setState] = useState(transfer.getState());
  useEffect(() => transfer.subscribe(setState), [transfer]);
  return { transfer, state };
};

/* Progress, speed, time left and Cancel while files are being sent; a separate "security scan" step afterwards. */
export const UploadStatus = ({ transfer, state }) => {
  const { colors, a11y, ui } = useKit();
  const { phase } = state;
  if (phase === PHASE.IDLE || phase === PHASE.DONE) return null;
  const sending = phase === PHASE.UPLOADING;
  const scanning = phase === PHASE.SCANNING;
  const noun = state.fileCount === 1 ? "1 file" : `${state.fileCount} files`;
  const speed = state.bytesPerSec > 0 ? ` · ${formatBytes(state.bytesPerSec)}/s` : "";
  const left = sending && state.etaSec != null ? ` · about ${formatDuration(state.etaSec)} left` : "";
  const step = (label, status, color) => (
    <Typography fontSize="12px" fontWeight={600} color={color} sx={{ display: "flex", gap: "6px", alignItems: "center" }}>{label}: <span style={{ fontWeight: 400 }}>{status}</span></Typography>
  );
  return (
    <Box data-testid="upload-status" sx={{ border: `1px solid ${ui.lineStrong}`, borderRadius: "8px", p: "12px 14px", backgroundColor: ui.wash }}>
      <Box role="status" aria-live="polite" sx={visuallyHidden}>
        {sending ? `Uploading ${noun}, ${state.percent} percent.` : scanning ? "Upload complete. Scanning files." : phase === PHASE.CANCELLED ? "Upload cancelled." : "Upload failed."}
      </Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" gap="12px" flexWrap="wrap">
        <Box display="flex" gap="22px" flexWrap="wrap">
          {step("1. Upload", sending ? `${state.percent}%` : scanning ? "complete" : phase === PHASE.CANCELLED ? "cancelled" : "failed", colors.grey[100])}
          {step("2. Security scan", scanning ? "checking file types and scanning for malware…" : sending ? "starts when the upload finishes" : "not started", a11y.muted)}
        </Box>
        {sending && canCancel(state) && (
          <Button size="small" variant="outlined" onClick={() => transfer.cancel()} sx={{ textTransform: "none", color: colors.grey[100], borderColor: ui.lineStrong, "&:hover": { borderColor: colors.grey[100] } }}>Cancel upload</Button>
        )}
      </Box>
      {(sending || scanning) && (
        <>
          <LinearProgress
            variant={scanning ? "indeterminate" : "determinate"} value={state.percent}
            aria-label={scanning ? "Security scan in progress" : "Upload progress"}
            sx={{ mt: "10px", height: 6, borderRadius: 3, backgroundColor: alpha(colors.greenAccent[500], 0.25), "& .MuiLinearProgress-bar": { backgroundColor: colors.greenAccent[500] } }}
          />
          <Typography fontSize="12px" color={a11y.muted} mt="6px" sx={NUMERIC}>
            {sending ? `${noun} · ${formatBytes(state.loaded)} of ${formatBytes(state.total)}${speed}${left}` : "This step is separate from the upload and may take a little longer for large files. It cannot be cancelled once the upload has finished."}
          </Typography>
        </>
      )}
    </Box>
  );
};

/* Status for the page-wide shared transfer. Any dialog that sends files shows it; stale results are cleared when a dialog opens. */
export const SharedUploadStatus = ({ clearOnMount = false }) => {
  const { transfer, state } = useTransfer();
  useEffect(() => {
    if (!clearOnMount) return undefined;
    transfer.reset();
    return () => transfer.reset();
  }, [transfer, clearOnMount]);
  return <UploadStatus transfer={transfer} state={state} />;
};
