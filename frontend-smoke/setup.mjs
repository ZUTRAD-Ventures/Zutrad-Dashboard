import { JSDOM } from "jsdom";
const dom = new JSDOM("<!doctype html><body><div id=root></div></body>", { pretendToBeVisual: true, url: "http://localhost/" });
globalThis.window = dom.window; globalThis.document = dom.window.document;
Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true });
for (const k of ["Node", "HTMLElement", "Element", "Event", "MouseEvent", "File", "FormData", "getComputedStyle", "MutationObserver", "DocumentFragment", "HTMLInputElement"]) globalThis[k] = dom.window[k];
globalThis.requestAnimationFrame = (f) => setTimeout(f, 0); globalThis.cancelAnimationFrame = clearTimeout;
globalThis.__dom = dom;
