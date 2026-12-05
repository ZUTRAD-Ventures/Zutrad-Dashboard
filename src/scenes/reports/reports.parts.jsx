import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  Typography,
  Button,
  ButtonBase,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Skeleton,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { tokens } from "../../theme";
import DownloadOutlinedIcon from "@mui/icons-material/DownloadOutlined";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import RefreshOutlinedIcon from "@mui/icons-material/RefreshOutlined";
import { statusStyles, getStatusIcon } from "./reports.logic";

/* =========================================================================
   Presentational building blocks for the Reports page.
   Nothing in here talks to the API or knows about permissions: all behaviour
   stays in reports.logic.jsx, and reports.jsx wires the two together.
   ========================================================================= */

// Visually hidden but still read by screen readers.
export const visuallyHidden = {
  border: 0, clip: "rect(0 0 0 0)", height: "1px", margin: "-1px", overflow: "hidden",
  padding: 0, position: "absolute", whiteSpace: "nowrap", width: "1px",
};

export const useReducedMotion = () => useMediaQuery("(prefers-reduced-motion: reduce)");

/* -------------------------------------------------------------------------
   Page-level tokens. Everything derives from the app's existing `tokens()`
   palette, so light and dark mode keep working. Pairs were checked for
   WCAG 2.2 AA (text 4.5:1, UI 3:1) in both modes.
   ------------------------------------------------------------------------- */
export const useReportTokens = () => {
  const theme = useTheme();
  const mode = theme.palette.mode;
  return useMemo(() => {
    const colors = tokens(mode);
    return {
      mode,
      colors,
      surface: colors.primary[400],
      text: colors.grey[100],
      body: colors.grey[200],
      muted: colors.grey[300], // lowest grey that still passes 4.5:1 on the surface
      // Derived from the text colour, so it is light-on-dark in dark mode and
      // dark-on-light in light mode (the old primary[300] divider was near-black in light mode).
      hairline: alpha(colors.grey[100], 0.14),
      control: alpha(colors.grey[100], 0.5), // input/outline borders: >= 3:1 non-text contrast
      hover: alpha(colors.grey[100], 0.045),
      focus: colors.blueAccent[300],
      link: colors.blueAccent[300],
      warn: mode === "dark" ? "#ffa726" : "#b45309",
      warnSolid: mode === "dark" ? { bg: "#ffa726", fg: "#1a1200", hover: "#ffb74d" } : { bg: "#b45309", fg: "#ffffff", hover: "#92400e" },
    };
  }, [mode]);
};

/* -------------------------------------------------------------------------
   Button styles. One place for sizing, focus ring, press feedback and the
   44px touch target, so every action on the page behaves the same.
   ------------------------------------------------------------------------- */
const baseButton = (t) => ({
  textTransform: "none",
  fontSize: 14,
  fontWeight: 600,
  lineHeight: 1.25,
  borderRadius: "6px",
  minHeight: 36,
  px: 1.75,
  // explicit properties only: never `transition: all`
  transition: "background-color 120ms ease-out, border-color 120ms ease-out, color 120ms ease-out, transform 80ms ease-out",
  "&:active:not(.Mui-disabled)": { transform: "scale(0.98)" },
  "&.Mui-focusVisible": { outline: `2px solid ${t.focus}`, outlineOffset: 2 },
  "@media (pointer: coarse)": { minHeight: 44 },
  "@media (prefers-reduced-motion: reduce)": { transition: "none", "&:active:not(.Mui-disabled)": { transform: "none" } },
});

export const buttonSx = (t, tone = "neutral") => {
  const { colors } = t;
  const base = baseButton(t);
  switch (tone) {
    case "neutral": // secondary outlined
      return { ...base, color: t.text, borderColor: t.control, "&:hover": { borderColor: t.text, backgroundColor: t.hover } };
    case "link": // tertiary text action
      return { ...base, color: t.link, "&:hover": { backgroundColor: t.hover } };
    case "quiet": // low emphasis text action
      return { ...base, color: t.muted, "&:hover": { backgroundColor: t.hover, color: t.text } };
    case "danger": // destructive, outlined
      return {
        ...base,
        color: colors.redAccent[300],
        borderColor: alpha(colors.redAccent[400], 0.7),
        "&:hover": { borderColor: colors.redAccent[400], backgroundColor: alpha(colors.redAccent[500], 0.12) },
        "&.Mui-disabled": { color: t.muted, borderColor: t.hairline },
      };
    case "dangerSolid": // destructive, confirmed
      return {
        ...base,
        backgroundColor: colors.redAccent[700], color: colors.redAccent[100],
        "&:hover": { backgroundColor: colors.redAccent[600] },
        "&.Mui-disabled": { backgroundColor: t.hairline, color: t.muted },
      };
    case "warnSolid":
      return { ...base, backgroundColor: t.warnSolid.bg, color: t.warnSolid.fg, "&:hover": { backgroundColor: t.warnSolid.hover } };
    default:
      return base;
  }
};

/* -------------------------------------------------------------------------
   StatusBadge — icon + word + colour, so status never relies on colour alone.
   Colours come from the existing statusStyles() helper (already AA-checked).
   ------------------------------------------------------------------------- */
export const StatusBadge = ({ status, iconMap, t, children, tone }) => {
  const ss = statusStyles(tone ?? status, t.colors);
  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex", alignItems: "center", gap: "6px", alignSelf: "flex-start",
        px: "8px", py: "3px", borderRadius: "4px",
        backgroundColor: ss.bg, color: ss.text,
        fontSize: 13, fontWeight: 600, lineHeight: 1.3, textTransform: "capitalize", whiteSpace: "nowrap",
        "& svg": { fontSize: 15 },
      }}
    >
      {iconMap ? getStatusIcon(status, iconMap) : null}
      {children ?? status}
    </Box>
  );
};

/* -------------------------------------------------------------------------
   FileChip — shows the real file name (the old icon-only buttons hid it in a
   hover tooltip, which touch and keyboard users never saw).
   ------------------------------------------------------------------------- */
export const FileChip = ({ file, Icon, canDownload, onDownload, t }) => {
  const sx = {
    display: "inline-flex", alignItems: "center", gap: "8px", maxWidth: "100%",
    minHeight: 34, px: "10px", borderRadius: "6px",
    border: `1px solid ${t.hairline}`, color: t.text, fontSize: 14, textAlign: "left",
    "@media (pointer: coarse)": { minHeight: 44 },
  };
  const label = (
    <>
      <Icon sx={{ fontSize: 18, color: canDownload ? t.link : t.muted, flexShrink: 0 }} aria-hidden="true" />
      <Box component="span" sx={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{file.name}</Box>
    </>
  );
  if (!canDownload) {
    return (
      <Box component="span" sx={{ ...sx, color: t.muted }} title={`${file.name} (you cannot download this file)`}>
        {label}
        <Box component="span" sx={visuallyHidden}> (download not permitted)</Box>
      </Box>
    );
  }
  return (
    <ButtonBase
      onClick={onDownload}
      aria-label={`Download ${file.name}`}
      title={`Download ${file.name}`}
      sx={{
        ...sx,
        transition: "background-color 120ms ease-out, border-color 120ms ease-out",
        "&:hover": { backgroundColor: t.hover, borderColor: t.control },
        "&.Mui-focusVisible": { outline: `2px solid ${t.focus}`, outlineOffset: 2 },
        "@media (prefers-reduced-motion: reduce)": { transition: "none" },
      }}
    >
      {label}
      <DownloadOutlinedIcon sx={{ fontSize: 16, color: t.muted, flexShrink: 0 }} aria-hidden="true" />
    </ButtonBase>
  );
};

/* -------------------------------------------------------------------------
   ClampedText — long reports no longer push every other report off screen.
   Shows 3 lines, and a Show more / Show less control only when needed.
   ------------------------------------------------------------------------- */
export const ClampedText = ({ id, text, t, lines = 3 }) => {
  const ref = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof ResizeObserver === "undefined") return undefined;

    let frameId = null;
    const measure = () => {
      if (frameId !== null) window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(() => {
        frameId = null;
        if (!expanded) {
          const nextOverflowing = el.scrollHeight > el.clientHeight + 1;
          setOverflowing((current) => (
            current === nextOverflowing ? current : nextOverflowing
          ));
        }
      });
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (frameId !== null) window.cancelAnimationFrame(frameId);
    };
  }, [text, expanded]);

  return (
    <Box>
      <Typography
        id={id}
        ref={ref}
        sx={{
          fontSize: 15, lineHeight: 1.6, color: t.body, maxWidth: "72ch",
          whiteSpace: "pre-line", overflowWrap: "anywhere",
          ...(expanded ? {} : { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: lines, overflow: "hidden" }),
        }}
      >
        {text}
      </Typography>
      {(overflowing || expanded) && (
        <Button
          size="small" aria-expanded={expanded} aria-controls={id}
          onClick={() => setExpanded((v) => !v)}
          sx={{ ...buttonSx(t, "link"), minHeight: 32, px: 0.5, ml: -0.5, mt: 0.5 }}
        >
          {expanded ? "Show less" : "Show more"}
        </Button>
      )}
    </Box>
  );
};

/* -------------------------------------------------------------------------
   ReportDialog — one shell for every dialog on the page, so titles, sizing,
   surfaces and focus behaviour are identical. MUI's Dialog traps focus,
   closes on Escape and returns focus to the trigger.
   ------------------------------------------------------------------------- */
export const ReportDialog = ({ open, onClose, labelId, title, icon, children, actions, maxWidth = "xs", fullScreenOnMobile = false }) => {
  const t = useReportTokens();
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const isXs = useMediaQuery(theme.breakpoints.down("sm"));
  const fullScreen = fullScreenOnMobile && isXs;
  return (
    <Dialog
      open={open} onClose={onClose} maxWidth={maxWidth} fullWidth fullScreen={fullScreen}
      aria-labelledby={labelId}
      transitionDuration={reduceMotion ? 0 : undefined}
      PaperProps={{
        sx: {
          backgroundImage: "none", backgroundColor: t.surface,
          border: fullScreen ? 0 : `1px solid ${t.hairline}`,
          borderRadius: fullScreen ? 0 : "8px",
          m: { xs: 2, sm: 4 },
        },
      }}
    >
      <DialogTitle
        id={labelId} component="h2"
        sx={{ display: "flex", alignItems: "center", gap: "10px", fontSize: 18, fontWeight: 700, lineHeight: 1.3, color: t.text, pt: 2.5, pb: 1.5 }}
      >
        {icon}
        {title}
      </DialogTitle>
      <DialogContent sx={{ color: t.body, fontSize: 15 }}>{children}</DialogContent>
      {actions && <DialogActions sx={{ px: 3, pb: 2.5, pt: 1.5, gap: 1, flexWrap: "wrap" }}>{actions}</DialogActions>}
    </Dialog>
  );
};

/* -------------------------------------------------------------------------
   Empty / error / loading states
   ------------------------------------------------------------------------- */
export const StatePanel = ({ icon, title, children, action, t, role }) => (
  <Box
    role={role}
    sx={{
      display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center",
      py: { xs: 6, sm: 8 }, px: 3, gap: 1,
      border: `1px solid ${t.hairline}`, borderRadius: "8px", backgroundColor: t.surface,
    }}
  >
    <Box sx={{ color: t.muted, display: "flex", "& svg": { fontSize: 36 } }} aria-hidden="true">{icon}</Box>
    <Typography component="h2" sx={{ fontSize: 18, fontWeight: 700, color: t.text, mt: 0.5 }}>{title}</Typography>
    {children && <Typography sx={{ fontSize: 15, color: t.muted, maxWidth: "46ch", overflowWrap: "anywhere" }}>{children}</Typography>}
    {action && <Box sx={{ mt: 1.5 }}>{action}</Box>}
  </Box>
);

export const LoadErrorPanel = ({ message, onRetry, t }) => (
  <StatePanel
    t={t} role="alert" icon={<ErrorOutlineIcon />}
    title="Couldn’t load reports"
    action={onRetry ? (
      <Button variant="outlined" startIcon={<RefreshOutlinedIcon />} onClick={onRetry} sx={buttonSx(t, "neutral")}>Try again</Button>
    ) : null}
  >
    {message || "Something went wrong while loading the list."}
  </StatePanel>
);

// Mirrors the real row layout, so nothing jumps when the data arrives.
export const ListSkeleton = ({ t, rows = 4 }) => {
  const reduceMotion = useReducedMotion();
  const anim = reduceMotion ? false : "pulse";
  return (
    <Box aria-hidden="true" sx={{ border: `1px solid ${t.hairline}`, borderRadius: "8px", backgroundColor: t.surface, overflow: "hidden" }}>
      {Array.from({ length: rows }).map((_, i) => (
        <Box
          key={i}
          sx={{
            display: "grid", gridTemplateColumns: { xs: "1fr", md: "176px minmax(0,1fr)" }, columnGap: 3, rowGap: 1.5,
            p: { xs: 2, sm: 2.5 }, borderTop: i ? `1px solid ${t.hairline}` : 0,
          }}
        >
          <Box sx={{ display: "flex", flexDirection: { xs: "row", md: "column" }, gap: 1 }}>
            <Skeleton animation={anim} variant="rounded" width={86} height={24} />
            <Skeleton animation={anim} variant="text" width={96} />
          </Box>
          <Box>
            <Skeleton animation={anim} variant="text" width="38%" height={26} />
            <Skeleton animation={anim} variant="text" width="22%" />
            <Skeleton animation={anim} variant="text" width="92%" sx={{ mt: 1 }} />
            <Skeleton animation={anim} variant="text" width="76%" />
          </Box>
        </Box>
      ))}
    </Box>
  );
};

// Mongo ObjectIds are 24 hex characters: show the tail, keep the full id in a title and the details dialog.
export const shortId = (id) => {
  const s = String(id ?? "");
  return /^[a-f0-9]{24}$/i.test(s) ? `…${s.slice(-8)}` : s;
};
