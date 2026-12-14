import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import StorePage from "../src/src/scenes/store/store.jsx";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const dom = globalThis.__dom; const doc = dom.window.document;
const store = new Map([["token", "tok"], ["user", JSON.stringify({ _id: "u-me", role: "superadmin", permissions: [] })]]);
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
Object.defineProperty(dom.window, "localStorage", { value: globalThis.localStorage, configurable: true });
globalThis.URL.createObjectURL = () => "blob:x"; globalThis.URL.revokeObjectURL = () => {};
const calls = [];
const json = (b, ok = true, status = 200, headers = {}) => Promise.resolve({ ok, status, headers: { get: (k) => headers[k] ?? "" }, text: async () => (typeof b === "string" ? b : JSON.stringify(b)), json: async () => (typeof b === "string" ? JSON.parse(b) : b), blob: async () => new Blob([typeof b === "string" ? b : JSON.stringify(b)]) });
const cats = ["Macsa ID", "Savema", "Sojet", "BestCode", "Hitachi", "EIDOS", "Markem-Imaje"].map((name, i) => ({ id: `c${i}`, name, prefix: "P" + i, aliases: [], isActive: true }));
const mk = (i, o = {}) => ({ id: `al${i}`, allocationId: `al${i}`, itemId: `it${i}`, _id: `al${i}`, itemType: i % 2 ? "Part" : "Consumable", classification: i % 2 ? "Main" : null, classificationStatus: i % 2 ? "confirmed" : null, stockCode: `S${i}`, serialNumber: `MC-000${i}`, partNumber: "", machinePart: `Thing ${i}`, machine: "Macsa ID", machineCategory: "c0", clientName: i === 1 ? "Acme" : "", quantity: i === 1 ? 1 : 20, assignedQuantity: i === 1 ? 2 : 0, assignedMachines: [], assignedMachineText: i === 1 ? "MX-1" : "", lowStock: i === 1, lowStockLabel: i === 1 ? "Low stock" : "", lowStockThreshold: 2, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), ...o });
const rows = [mk(1), mk(2), mk(3)];
const summary = { Part: { distinctItems: 2, unitsOnHand: 22, assignedUnits: 2, lowStockAllocations: 1, owedUnits: 3 }, Consumable: { distinctItems: 1, unitsOnHand: 20, assignedUnits: 0, lowStockAllocations: 0, owedUnits: 0 }, total: { distinctItems: 3, unitsOnHand: 42, assignedUnits: 2, lowStockAllocations: 1, owedUnits: 3 } };
const requests = [
  { _id: "r1", type: "machine_correction", status: "Pending", item: { stockCode: "S1", serialNumber: "MC-0001", machine: "Macsa ID" }, correction: { targetMachine: "Savema", newStockCode: "FIX-1" }, reason: "Wrong machine", evidenceDescription: "Label photo", requestedBy: { _id: "u-other", firstName: "Eve", surname: "E" }, createdAt: new Date().toISOString() },
  { _id: "r2", type: "adjustment", status: "Pending", quantity: -1, item: { stockCode: "S2", serialNumber: "MC-0002" }, allocation: { ownerType: "general" }, reason: "Mine", requestedBy: { _id: "u-me", firstName: "Me", surname: "M" }, createdAt: new Date().toISOString() },
];
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url).replace("http://localhost:5000", ""); calls.push([opts.method || "GET", u]);
  if (u.startsWith("/store/list")) return json({ rows, total: 57, page: Number(new URLSearchParams(u.split("?")[1]).get("page") || 1), pageSize: 25, pageCount: 3, rangeStart: 1, rangeEnd: 3, summary, pageSizes: [10, 25, 50, 100] });
  if (u === "/store/machine-categories") return json(cats);
  if (u === "/store/settings") return json({ partLowStockThreshold: 2, consumableLowStockThreshold: 10 });
  if (u === "/store") return json(rows);
  if (u.startsWith("/store/requests")) return json(requests);
  if (u.startsWith("/store/owed/export")) return json("Client,Serial\nAcme,MC-0001", true, 200, { "Content-Disposition": 'attachment; filename="owed.csv"' });
  if (u.startsWith("/store/owed")) return json({ rows: [{ clientId: "c1", clientName: "Acme", serialNumber: "MC-0001", stockCode: "S1", part: "Thing 1", machine: "Macsa ID", owed: 3, status: "outstanding", lastTakenAt: new Date().toISOString() }], totalOwed: 3 });
  if (u.startsWith("/store/export")) return json("a,b", true, 200, { "Content-Disposition": 'attachment; filename="store.csv"' });
  if (u.endsWith("/history")) return json({ metadata: [], movements: [], reconciliation: [{ ok: true }], timeline: [{ id: "t1", kind: "ledger", type: "repayment", quantity: 1, scope: "obligation", actor: "Ann Admin", owner: "Acme", reference: "Returned one", at: new Date().toISOString() }, { id: "t2", kind: "movement", type: "assignment", quantity: -1, scope: "available", actor: "Sam Store", owner: "Acme", machine: "MX-1", reference: "Assigned", at: new Date().toISOString() }] });
  if (u.startsWith("/store/next-serial")) return json({ serial: "MC-0099" });
  if (u === "/supply/owed") return json([{ client: { id: "c1", companyName: "Acme" }, serialNumber: "MC-0001", goodsSupplied: "Thing 1", owed: 3 }]);
  if (u === "/clients") return json([{ _id: "c1", companyName: "Acme", isActive: true, machines: [{ _id: "m1", serialNumber: "MX-1", machine: "Macsa ID", usageStatus: "main" }] }]);
  return json({});
};
const text = () => doc.body.textContent;
const settle = async (n = 3) => { for (let i = 0; i < n; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 40)); }); };
let failed = 0; const ok = (c, m) => { console.log(c ? "  ✓" : "  ✗", m); if (!c) failed += 1; };
const Loc = () => { const l = useLocation(); return <div data-testid="loc">{l.pathname}</div>; };
const root = createRoot(doc.getElementById("root"));
await act(async () => root.render(<ThemeProvider theme={createTheme({ palette: { mode: "dark" } })}><MemoryRouter initialEntries={["/store"]}><Loc /><Routes><Route path="/store" element={<StorePage />} /><Route path="/supply" element={<div>Supply page</div>} /></Routes></MemoryRouter></ThemeProvider>));
await settle(4);
const tabs = [...doc.querySelectorAll('[role="tab"]')].map((t) => t.textContent);
ok(["Hitachi", "EIDOS", "Markem-Imaje", "All"].every((n) => tabs.includes(n)), `[FSR-STO-005][FSR-STO-028] tabs come from machine master data (${tabs.join(", ")})`);
ok(calls.some((c) => c[1].startsWith("/store/list") && /page=1/.test(c[1]) && /pageSize=25/.test(c[1])), "[FSR-STO-013] list is requested from the server with page and page size");
ok(doc.querySelectorAll('[data-testid="card-split"]').length === 4 && /Parts 2 · Consumables 1/.test(text()) && /Parts 1 · Consumables 0/.test(text()) && /Parts 3 · Consumables 0/.test(text()), "[FSR-STO-014] all four summary cards show the Part / Consumable split");
ok(/Cards count all 57 matching records/.test(text()), "[FSR-STO-014] cards say they cover all matching records, not the page");
ok(/Showing 1–3 of 57/.test(text()), "[FSR-STO-013] range and total are shown");
const bodyRows = doc.querySelectorAll('[role="row"][data-id]');
ok(bodyRows.length === 3, `grid renders exactly the server's rows (${bodyRows.length})`);
ok(/Main/.test(text()) && /Low stock/.test(text()), "[FSR-STO-058][FSR-STO-015] Main/Spare column and the low-stock text flag are shown");
ok([...doc.querySelectorAll('[role="row"][data-id]')].some((r) => /MX-1/.test(r.textContent)), "[FSR-STO-061] assigned machine is shown in the list");
// server paging
const next = doc.querySelector('button[aria-label="Go to next page"]');
await act(async () => { next?.click(); }); await settle();
ok(calls.some((c) => c[1].startsWith("/store/list") && /page=2/.test(c[1])), "[FSR-STO-013] next page requests page 2 from the server");
// page size: works with the real MUI pagination select or the stand-in
await act(async () => {
  const fake = doc.querySelector('select[aria-label="Rows per page"]');
  if (fake) { fake.value = "50"; fake.dispatchEvent(new dom.window.Event("change", { bubbles: true })); return; }
  const trigger = doc.querySelector('.MuiTablePagination-select');
  trigger.dispatchEvent(new dom.window.MouseEvent("mousedown", { bubbles: true, button: 0 }));
});
await settle();
const sizes = [...doc.querySelectorAll('li[role="option"]')].map((l)=>l.getAttribute("data-value")).join(",");
ok(sizes === "10,25,50,100", `[FSR-STO-013] page sizes offered: ${sizes}`);
await act(async () => { doc.querySelector('li[data-value="50"]')?.click(); }); await settle();
ok(calls.some((c) => c[1].startsWith("/store/list") && /pageSize=50/.test(c[1])), "[FSR-STO-013] the page-size menu offers 10/25/50/100 and a change is requested from the server");
await act(async () => { const fake = doc.querySelector('button[aria-label="Sort by stock code"]'); if (fake) fake.click(); else doc.querySelector('[role="columnheader"][data-field="stockCode"]')?.click(); }); await settle();
ok(calls.some((c) => /sort=stockCode/.test(c[1]) && /dir=asc/.test(c[1])), "[FSR-STO-013] sorting is requested from the server");
// low-stock card is a keyboard-operable toggle that filters on the server
const card = [...doc.querySelectorAll('[role="button"][aria-pressed]')].find((e) => /Low-stock/.test(e.textContent));
ok(!!card && card.tabIndex === 0, "[FSR-STO-015] low-stock card is a focusable button");
await act(async () => { card.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Enter", bubbles: true })); }); await settle();
ok(calls.some((c) => c[1].startsWith("/store/list") && /lowStock=true/.test(c[1])) && card.getAttribute("aria-pressed") === "true", "[FSR-STO-015][FSR-STO-070] Enter on the card applies the low-stock filter (server-side)");
// registration form: serial preview, mandatory item type, Part/Consumable fields (FSR-STO-029, 032, 041, 042, 043, 057, 060)
const alerts = []; globalThis.alert = (m) => alerts.push(String(m)); dom.window.alert = globalThis.alert;
const field = (label) => [...doc.querySelectorAll(".MuiFormControl-root")].find((f) => f.querySelector("label")?.textContent.startsWith(label));
const choose = async (label, option) => { await act(async () => { field(label).querySelector('[role="combobox"]').dispatchEvent(new dom.window.MouseEvent("mousedown", { bubbles: true, button: 0 })); }); await settle(2); await act(async () => { [...doc.querySelectorAll('li[role="option"]')].find((l) => l.textContent === option).click(); }); await settle(2); };
await act(async () => { [...doc.querySelectorAll("*")].find((e) => e.children.length === 0 && /Register Stock Item/.test(e.textContent)).click(); }); await settle();
const serialInput = field("Next System Serial").querySelector("input");
ok(serialInput.readOnly === true && !serialInput.disabled && serialInput.getAttribute("aria-readonly") === "true" && serialInput.value === "MC-0099", "[FSR-STO-041] the serial preview is read-only but focusable (not disabled) and shows the server's preview");
ok(/Provisional/.test(field("Next System Serial").textContent) && field("Next System Serial").querySelector('[aria-live="polite"][role="status"]') !== null, "[FSR-STO-043][FSR-STO-042] the preview is labelled provisional and announced politely when it changes");
const before = calls.filter((c) => c[1].startsWith("/store/next-serial")).length;
await choose("Machine Type", "Savema");
ok(calls.filter((c) => c[1].startsWith("/store/next-serial")).length > before && calls.some((c) => /next-serial\?machine=Savema/.test(c[1])), "[FSR-STO-042] changing the machine type refreshes the preview for that machine");
ok(field("Item Type")?.querySelector("label").textContent.includes("*") && field("Item Type").querySelector('[role="combobox"]') !== null, "[FSR-STO-029] Item Type is a mandatory drop-down");
const postsBefore = calls.filter((c) => c[0] === "POST" && c[1] === "/store").length;
await act(async () => { [...doc.querySelectorAll("button")].find((b) => b.textContent.trim() === "Register Item").click(); }); await settle(2);
ok(alerts.length === 1 && /required/i.test(alerts[0]) && calls.filter((c) => c[0] === "POST" && c[1] === "/store").length === postsBefore, "[FSR-STO-029] saving without an item type is refused before anything is sent");
await choose("Item Type", "Part");
ok(!!field("Main or Spare") && !!field("Manufacturer Part"), "[FSR-STO-057] a Part shows the required Main or Spare drop-down and the manufacturer part number");
await choose("Item Type", "Consumable");
ok(!field("Main or Spare") && !field("Manufacturer Part") && !/Consumables for this part/.test(text()), "[FSR-STO-060][FSR-STO-032] a Consumable shows neither Main or Spare nor a part number, and no consumable lines");
await act(async () => { [...doc.querySelectorAll("*")].find((e) => e.children.length === 0 && /Register Stock Item/.test(e.textContent)).click(); }); await settle(2);
// approvals panel: correction requests read correctly; your own request is not approvable by you
ok(/Correct machine type from Macsa ID to Savema with new stock code FIX-1/.test(text()) && /issues a NEW serial/.test(text()), "[FSR-STO-077] approvals panel describes a machine-type correction correctly (not as an adjustment)");
const approveButtons = [...doc.querySelectorAll("button")].filter((b) => b.textContent.trim() === "Approve");
ok(approveButtons.length === 1 && /Another administrator must review your request/.test(text()), "[FSR-STO-007][FSR-STO-008] Approve is offered only for requests made by someone else");
// history: unified timeline with repayments and the reconciliation line
await act(async () => { doc.querySelector('[data-testid="HistoryOutlinedIcon"]').closest("button").click(); }); await settle();
ok(/Repayment received/.test(text()) && /Assigned to machine/.test(text()) && /Ann Admin/.test(text()) && /MX-1/.test(text()), "[FSR-STO-027] history shows repayments and assignments with actor and machine");
ok(/add up to each current balance/.test(text()), "[FSR-STO-027] history states that movements reconcile to the balance");
await act(async () => { [...doc.querySelectorAll("button")].find((x) => x.textContent === "Close" && x.closest(".MuiDialog-root"))?.click(); }); await settle();
// owed stock
const btn = (label) => [...doc.querySelectorAll("button")].find((b) => b.textContent.trim() === label);
await act(async () => { btn("Owed stock").click(); }); await settle();
ok(calls.some((c) => c[1].startsWith("/store/owed?") && /status=outstanding/.test(c[1])) && /3 units owed/.test(text()) && /Record repayment/.test(text()) && /Export CSV/.test(text()), "[FSR-STO-024][FSR-STO-025][FSR-STO-026] owed view loads from the shared ledger, offers repayment and export");
await act(async () => { [...doc.querySelectorAll("button")].find((b) => b.textContent === "Record repayment").click(); }); await settle();
ok(/Is this replacing owed stock\?/.test(text()), "[FSR-STO-025] Record repayment opens the shared settlement dialog from the owed view");

// supply workflow link
await act(async () => { btn("Supply / Borrow").click(); }); await settle();
ok(doc.querySelector('[data-testid="loc"]').textContent === "/supply" && /Supply page/.test(text()), "[FSR-STO-023] Store links into the shared Supply workflow");
console.log(failed ? `\n${failed} FAILED` : "\nall page checks passed"); process.exit(failed ? 1 : 0);
