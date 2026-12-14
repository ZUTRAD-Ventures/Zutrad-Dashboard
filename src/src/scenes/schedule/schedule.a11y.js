// ─────────────────────────────────────────────────────────────────────────────
// schedule.a11y.js - accessibility helpers for the Schedule page (NFSR-SCH-010,
// WCAG 2.2 level AA). Pure functions, no imports, so they can be unit-tested.
// ─────────────────────────────────────────────────────────────────────────────

const channel = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export const luminance = (hex) => {
  const h = String(hex).replace("#", "");
  const full = h.length === 3 ? h.split("").map((x) => x + x).join("") : h.slice(0, 6);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};
// WCAG 1.4.3 contrast ratio between two colours (1 to 21).
export const contrastRatio = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

export const AA_TEXT = 4.5; // normal text
export const AA_UI = 3;     // large text, icons and component boundaries

// First candidate that reads on `bg`; if none does, the one that reads best.
export const readable = (bg, candidates, min = AA_TEXT) => {
  const list = candidates.filter(Boolean);
  const ok = list.find((c) => contrastRatio(c, bg) >= min);
  if (ok) return ok;
  return [...list].sort((a, b) => contrastRatio(b, bg) - contrastRatio(a, bg))[0];
};

// Text colours that meet 4.5:1 on the page's card background in BOTH the dark and
// the light theme. The theme's raw grey[400]/grey[500] and (in light mode)
// greenAccent[400] do not, so text must use these instead of the raw tokens.
export const readableColors = (colors) => {
  const bg = colors.primary[400];
  return {
    muted: readable(bg, [colors.grey[400], colors.grey[300], colors.grey[200], colors.grey[500], colors.grey[100]]),
    accent: readable(bg, [colors.greenAccent[400], colors.greenAccent[300], colors.greenAccent[200], colors.greenAccent[500], colors.greenAccent[100]]),
    danger: readable(bg, [colors.redAccent[300], colors.redAccent[200], colors.redAccent[400], colors.redAccent[100]]),
    link: readable(bg, [colors.blueAccent[300], colors.blueAccent[200], colors.blueAccent[400], colors.blueAccent[100]]),
  };
};

// A chip's text on its own background.
export const chipText = (bg, preferred, ...others) => readable(bg, [preferred, ...others]);

// A chip's background AND text: the first background (in order of preference) that
// some text colour reads on at 4.5:1, so a chip passes in both the dark and the
// light theme without hard-coding either.
export const chipPair = (bgs, texts) => {
  for (const bg of bgs) {
    const text = readable(bg, texts);
    if (contrastRatio(text, bg) >= AA_TEXT) return { bg, text };
  }
  const bg = bgs[0];
  return { bg, text: readable(bg, texts) };
};

// Moves keyboard focus to the first field that failed validation (WCAG 3.3.1), only
// after the person pressed the submit button - never on its own.
export const firstInvalidFieldId = (errors, order, prefix) => {
  const key = order.find((k) => errors && errors[k]);
  return key ? `${prefix}${key}` : null;
};

// The four status chips, shared by the page (statusStyles) and the contrast check.
export const chipPairs = (c) => ({
  completed: chipPair([c.greenAccent[700], c.greenAccent[800], c.greenAccent[600]], [c.greenAccent[300], c.greenAccent[200], c.greenAccent[100]]),
  cancelled: chipPair([c.grey[800], c.grey[700]], [c.grey[300], c.grey[200], c.grey[100]]),
  pending: chipPair([c.blueAccent[700], c.blueAccent[800]], [c.blueAccent[200], c.blueAccent[100], c.blueAccent[300]]),
  overdue: chipPair([c.redAccent[700], c.redAccent[800]], [c.redAccent[300], c.redAccent[200], c.redAccent[100]]),
});

// Every text/background pair the Schedule page draws, so a test can check them all.
export const textPairs = (colors) => {
  const a = readableColors(colors);
  const card = colors.primary[400];
  const stat = (state) => chipPairs(colors)[state];
  return [
    ["secondary text", a.muted, card], ["task title / accent text", a.accent, card], ["overdue / error text", a.danger, card], ["link text", a.link, card],
    ["primary text", colors.grey[100], card], ["body text", colors.grey[200], card],
    ...["completed", "cancelled", "pending", "overdue"].map((s) => [`${s} chip`, stat(s).text, stat(s).bg]),
  ];
};
