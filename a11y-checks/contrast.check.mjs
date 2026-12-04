// NFSR-SCH-010 / WCAG 1.4.3: every text colour the Schedule page uses has at least
// 4.5:1 contrast with its background, in the dark AND the light theme.
//   node a11y-checks/contrast.check.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const load = async (file) => import("data:text/javascript;base64," + Buffer.from(fs.readFileSync(path.join(root, file), "utf8")).toString("base64"));
const { textPairs, contrastRatio, AA_TEXT } = await load("src/scenes/schedule/schedule.a11y.js");

const themeSrc = fs.readFileSync(path.join(root, "src/theme.js"), "utf8");
const body = themeSrc.slice(themeSrc.indexOf("export const tokens"), themeSrc.indexOf("// mui theme settings")).replace("export const", "const");
const tokens = new Function(`${body}; return tokens;`)();

let failed = 0;
for (const mode of ["dark", "light"]) {
  for (const [name, fg, bg] of textPairs(tokens(mode))) {
    const r = contrastRatio(fg, bg);
    const ok = r >= AA_TEXT;
    if (!ok) failed++;
    console.log(`${ok ? "✓" : "✗"} ${mode.padEnd(5)} ${name.padEnd(26)} ${fg} on ${bg}  ${r.toFixed(2)}:1`);
  }
}
console.log(failed ? `\n${failed} pair(s) below 4.5:1` : "\nAll text pairs meet WCAG AA (4.5:1).");
process.exit(failed ? 1 : 0);
