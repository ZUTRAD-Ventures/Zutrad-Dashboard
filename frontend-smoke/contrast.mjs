// WCAG 1.4.3 check for the read-only serial field (FSR-STO-041: 4.5:1).
// Colours are MUI v5 defaults (the theme does not override input colours) over the
// page background from src/theme.js. Run: node contrast.mjs
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const over = (fg, a, bg) => fg.map((c, i) => Math.round(c * a + bg[i] * (1 - a)));
const lum = (rgb) => { const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const modes = {
  dark:  { page: hex("#141b2d"), white: [255, 255, 255], black: [0, 0, 0], fieldBg: (p) => over([255, 255, 255], 0.09, p), text: [[255, 255, 255], 1], helper: [[255, 255, 255], 0.7], label: [[255, 255, 255], 0.7] },
  light: { page: hex("#fcfcfc"), black: [0, 0, 0], fieldBg: (p) => over([0, 0, 0], 0.06, p), text: [[0, 0, 0], 0.87], helper: [[0, 0, 0], 0.6], label: [[0, 0, 0], 0.6] },
};
let bad = 0;
for (const [mode, m] of Object.entries(modes)) {
  const field = m.fieldBg(m.page);
  const rows = [["value text on field", over(m.text[0], m.text[1], field), field], ["label on field", over(m.label[0], m.label[1], field), field], ["helper text on page", over(m.helper[0], m.helper[1], m.page), m.page]];
  for (const [name, fg, bg] of rows) { const r = ratio(fg, bg); const ok = r >= 4.5; if (!ok) bad += 1; console.log(`${ok ? "✓" : "✗"} [FSR-STO-041] ${mode.padEnd(5)} ${name.padEnd(22)} ${r.toFixed(2)}:1`); }
}
process.exit(bad ? 1 : 0);
