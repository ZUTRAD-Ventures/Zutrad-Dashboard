// NFSR-SCH-010: renders the real Schedule page (data mocked) in a headless DOM, in
// the dark and light theme, with and without the Edit / Reassign dialog open, and
// runs the axe-core WCAG 2.0/2.1/2.2 A + AA rules. Colour contrast is checked by
// contrast.check.mjs (a headless DOM has no layout, so axe cannot measure it).
//
//   npm i -D jsdom axe-core esbuild      (once; React, MUI and react-router are already deps)
//   node a11y-checks/axe.check.mjs
import esbuild from "esbuild";
import { JSDOM } from "jsdom";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const SRC = path.join(root, "src");
const req = createRequire(path.join(root, "package.json"));
const out = path.join(here, ".build.mjs");

await esbuild.build({
  entryPoints: [path.join(here, "entry.jsx")], bundle: true, platform: "node", format: "esm", outfile: out, logLevel: "error",
  jsx: "automatic", loader: { ".js": "jsx" }, nodePaths: [path.join(root, "node_modules")],
  banner: { js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);" },
  plugins: [{ name: "alias", setup(b) {
    const map = {
      "../../components/Header": path.join(here, "stubs/Header.jsx"), "../settings/dateFormat.logic": path.join(here, "stubs/dateFormat.logic.js"),
      "../../utils/auth": path.join(here, "stubs/auth.js"), "../../utils/businessDate": path.join(here, "stubs/businessDate.js"),
      "./schedule.excel": path.join(here, "stubs/excel.js"), "../../theme": path.join(SRC, "theme.js"),
    };
    b.onResolve({ filter: /.*/ }, (a) => {
      if (a.importer.includes(`${path.sep}stubs${path.sep}`) || a.importer.endsWith("logic.mock.jsx")) return;
      if (map[a.path]) return { path: map[a.path] };
      if (a.path === "./schedule.logic" && a.importer.endsWith("schedule.jsx")) return { path: path.join(here, "logic.mock.jsx") };
    });
  } }],
});

const axeSrc = fs.readFileSync(req.resolve("axe-core/axe.min.js"), "utf8");
const dom = new JSDOM("<!doctype html><html lang='en'><head><title>Schedule</title></head><body><div id='root'></div></body></html>", { pretendToBeVisual: true, runScripts: "outside-only" });
for (const k of ["window", "document", "navigator", "HTMLElement", "Node", "Element", "MutationObserver", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "SVGElement", "Event", "KeyboardEvent", "MouseEvent", "HTMLInputElement", "DocumentFragment", "CSSStyleSheet"]) {
  try { Object.defineProperty(globalThis, k, { value: dom.window[k], configurable: true, writable: true }); } catch { /* not all exist */ }
}
globalThis.IS_REACT_ACT_ENVIRONMENT = false;
dom.window.matchMedia = dom.window.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
dom.window.eval(axeSrc);

let failed = 0;
for (const dialog of [false, true]) for (const mode of ["dark", "light"]) {
  globalThis.__DIALOG = dialog;
  const { mount } = await import(pathToFileURL(out).href + "?" + Math.random());
  const host = dom.window.document.getElementById("root"); host.innerHTML = "";
  const rootNode = mount(mode, host);
  await new Promise((r) => setTimeout(r, 400));
  const res = await dom.window.axe.run(dom.window.document, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] },
    rules: { "color-contrast": { enabled: false }, region: { enabled: false } },
  });
  const label = `${mode}${dialog ? " + Edit/Reassign dialog" : ""}`;
  console.log(`${res.violations.length ? "✗" : "✓"} ${label}: ${res.violations.length} violations, ${res.passes.length} rules passed`);
  for (const v of res.violations) { failed++; console.log(`   - ${v.id} (${v.impact}) x${v.nodes.length}: ${v.help}\n     ${v.nodes[0].html.slice(0, 160)}`); }
  if (dialog) {
    const d = dom.window.document;
    const need = [["a dialog is open", !!d.querySelector('[role="dialog"]')], ["reason is required", d.getElementById("corr-reason")?.getAttribute("aria-required") === "true" || d.getElementById("corr-reason")?.required],
      ["the error summary is an alert", d.getElementById("corr-error")?.getAttribute("role") === "alert"], ["status filters expose pressed state", d.querySelectorAll("[aria-pressed]").length >= 5],
      ["search has an accessible name", !!d.querySelector('input[aria-label^="Search tasks"]')]];
    for (const [name, ok] of need) { console.log(`   ${ok ? "✓" : "✗"} ${name}`); if (!ok) failed++; }
  }
  rootNode.unmount();
}
fs.rmSync(out, { force: true });
process.exit(failed ? 1 : 0);
