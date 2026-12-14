import { JSDOM } from "jsdom";
const dom = new JSDOM("<!doctype html><body><div id=root></div></body>", { pretendToBeVisual: true, url: "http://localhost/store" });
const w = dom.window;
globalThis.window = w; globalThis.document = w.document;
Object.defineProperty(globalThis, "navigator", { value: w.navigator, configurable: true });
for (const k of ["Node", "HTMLElement", "Element", "Event", "KeyboardEvent", "MouseEvent", "File", "FormData", "getComputedStyle", "MutationObserver", "DocumentFragment", "HTMLInputElement", "SVGElement", "DOMRect"]) globalThis[k] = w[k];
globalThis.requestAnimationFrame = (f) => setTimeout(f, 0); globalThis.cancelAnimationFrame = clearTimeout;
// DataGrid measures its container: give every element a real-looking size
const rect = { x: 0, y: 0, top: 0, left: 0, right: 1400, bottom: 700, width: 1400, height: 700, toJSON() {} };
w.HTMLElement.prototype.getBoundingClientRect = () => rect;
for (const [k, v] of [["offsetWidth", 1400], ["offsetHeight", 700], ["clientWidth", 1400], ["clientHeight", 700]]) Object.defineProperty(w.HTMLElement.prototype, k, { configurable: true, get: () => v });
class RO { constructor(cb) { this.cb = cb; } observe(el) { this.cb([{ target: el, contentRect: rect, borderBoxSize: [{ inlineSize: 1400, blockSize: 700 }] }]); } unobserve() {} disconnect() {} }
w.ResizeObserver = RO; globalThis.ResizeObserver = RO;
w.matchMedia = w.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
globalThis.matchMedia = w.matchMedia;
globalThis.__dom = dom;
