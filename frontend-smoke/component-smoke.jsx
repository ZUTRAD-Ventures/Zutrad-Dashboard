import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import StoreImportDialog from "../src/src/scenes/store/StoreImportDialog.jsx";
import StoreItemDetails from "../src/src/scenes/store/StoreItemDetails.jsx";
import StoreAdminDialog from "../src/src/scenes/store/StoreAdminDialog.jsx";
import ConsumableLines, { MAX_LINES } from "../src/src/scenes/store/ConsumableLines.jsx";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const calls = [];
const json = (b, ok = true, status = 200) => Promise.resolve({ ok, status, headers: { get: () => "" }, text: async () => JSON.stringify(b) });
const preview = { batchId: "b1", fileName: "x.csv", expiresAt: new Date().toISOString(), provisionalNote: "Serials shown for blank rows are provisional.",
  counts: { total: 2, valid: 1, invalid: 1, imported: 0, skipped: 0, failed: 1 },
  rows: [{ rowNumber: 2, status: "valid", raw: { itemType: "Part", stockCode: "S1", machine: "Macsa", classification: "Main", serial: "" }, data: { machine: "Macsa ID", serial: null }, provisionalSerial: "MC-0011", errors: [], warnings: [] },
         { rowNumber: 3, status: "invalid", raw: { itemType: "Part", stockCode: "S2", machine: "Zebra", classification: "", serial: "" }, data: null, provisionalSerial: null, errors: [{ field: "Machine Type", reason: 'Unrecognized machine "Zebra".', row: 3 }], warnings: [] }] };
globalThis.localStorage = { getItem: () => "tok" };
globalThis.fetch = async (url, opts = {}) => {
  calls.push([opts.method || "GET", String(url).replace("http://localhost:5000", ""), opts.body && typeof opts.body === "string" ? JSON.parse(opts.body) : undefined]);
  const u = String(url);
  if (u.endsWith("/store/import/preview")) return json(preview, true, 201);
  if (u.endsWith("/confirm")) return json({ batchId: "b1", status: "committed", counts: { total: 2, valid: 1, invalid: 1, imported: 1, skipped: 0, failed: 1 } });
  if (u.endsWith("/store/it1")) return json({ recordId: "it1", serialNumber: "MC-0001", itemType: "Part", stockCode: "S1", description: "Ribbon", machine: "Macsa ID", classification: "Main", classificationStatus: "confirmed",
      created: { at: new Date().toISOString(), by: "A B" }, lastUpdated: { at: new Date().toISOString(), by: "C D" }, archived: false,
      allocations: [{ allocationId: "al1", ownerType: "client", ownerId: "c1", clientName: "Acme", quantity: 3, assignedQuantity: 1 }],
      assignedMachines: [{ assignmentId: "as1", allocationId: "al1", machineId: "m1", serial: "MX-1", quantity: 1 }] });
  if (u.includes("/machine-categories")) return json([{ id: "a", name: "Macsa ID", prefix: "MC", aliases: ["Macsa"], isActive: true }]);
  if (u.endsWith("/store/settings")) return json({ partLowStockThreshold: 2, consumableLowStockThreshold: 10 });
  if (u.includes("/store/exceptions")) return json([]);
  return json({});
};
const dom = globalThis.__dom;
const root = createRoot(dom.window.document.getElementById("root"));
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });
const text = () => dom.window.document.body.textContent;
let failed = 0; const ok = (c, m) => { console.log(c ? "  ✓" : "  ✗", m); if (!c) failed++; };

await act(async () => root.render(<StoreImportDialog open onClose={() => {}} defaultMachine="Savema" />)); await flush();
ok(/Download CSV template/.test(text()) && /Download XLSX template/.test(text()), "[FSR-STO-018] import: templates offered");
ok(/up to 5 MB and 500 rows/.test(text()), "[FSR-STO-018] import: limits stated");
const input = dom.window.document.querySelector('input[type=file]');
const file = new dom.window.File(["Item Type\nPart"], "x.csv", { type: "text/csv" });
Object.defineProperty(input, "files", { value: [file] });
await act(async () => { input.dispatchEvent(new dom.window.Event("change", { bubbles: true })); }); await flush();
ok(calls.some((c) => c[1] === "/store/import/preview" && c[0] === "POST"), "[FSR-STO-019] import: file posted to the server preview (not parsed in the browser)");
ok(/MC-0011 \(provisional\)/.test(text()), "[FSR-STO-053] import: provisional serial labelled as provisional");
ok(/Unrecognized machine "Zebra"/.test(text()) && /1 valid/.test(text()) && /1 with errors/.test(text()), "[FSR-STO-019] import: row error reason and counts shown");
const importBtn = () => [...dom.window.document.querySelectorAll("button")].find((b) => /^Import 1 row/.test(b.textContent));
ok(importBtn()?.disabled === true, "[FSR-STO-020] import: confirm disabled until the registration-only acknowledgement is ticked");
const ack = [...dom.window.document.querySelectorAll('input[type=checkbox]')].find((c) => !c.getAttribute("aria-label"));
await act(async () => { ack.click(); }); await flush();
ok(importBtn()?.disabled === false, "[FSR-STO-020] import: confirm enabled after acknowledgement");
await act(async () => { importBtn().click(); }); await flush();
const conf = calls.find((c) => c[1] === "/store/import/b1/confirm");
ok(conf && conf[2].acknowledgeRegistrationOnly === true && JSON.stringify(conf[2].rowNumbers) === "[2]", "[FSR-STO-020] import: confirm sends only the selected valid row numbers + acknowledgement");
ok(/Imported 1/.test(text()) && /Failed 1/.test(text()) && /Total 2/.test(text()), "[FSR-STO-022] import: report shows reconciling counts");

await act(async () => root.render(<StoreItemDetails itemId="it1" open onClose={() => {}} clients={[{ id: "c1", companyName: "Acme", machines: [{ _id: "m1", serialNumber: "MX-1", machine: "Macsa ID", usageStatus: "main" }, { _id: "m2", serialNumber: "MX-2", machine: "Macsa ID", usageStatus: "main" }, { _id: "m3", serialNumber: "SV-1", machine: "Savema", usageStatus: "main" }] }]} categories={[]} canAssign canRequest isSuper />)); await flush(); await flush();
ok(/it1/.test(text()) && /Copy record ID/.test(dom.window.document.body.innerHTML), "[FSR-STO-011] details: full record id with a copy control");
ok(/Created.*by A B/.test(text()) && /Last updated.*by C D/.test(text()), "[FSR-STO-011] details: creation and last-update actor + time");
ok(/MX-1/.test(text()) && /Release/.test(text()) && /Move/.test(text()), "[FSR-STO-062][FSR-STO-068][FSR-STO-069] details: assigned machine with release/move");
ok(/Archive/.test(text()), "[FSR-STO-010] details: Super Admin archive action");

await act(async () => root.render(<StoreAdminDialog open onClose={() => {}} onChanged={() => {}} />)); await flush(); await flush();
ok(/Parts: low-stock threshold/i.test(dom.window.document.body.innerHTML) || /low-stock threshold/i.test(text()), "[FSR-STO-015][FSR-STO-073] admin: separate thresholds shown");

let lines = []; const holder = { set: (l) => { lines = l; } };
await act(async () => root.render(<ConsumableLines lines={Array.from({ length: MAX_LINES }, () => ({ stockCode: "", description: "", quantity: "" }))} onChange={holder.set} machineLabel="Macsa ID" />));
const add = [...dom.window.document.querySelectorAll("button")].find((b) => /Add consumable line/.test(b.textContent));
ok(add?.disabled === true && /25\/25/.test(text()), "[FSR-STO-035] consumable lines: add is disabled at 25");
console.log(failed ? `\n${failed} FAILED` : "\nall smoke checks passed"); process.exit(failed ? 1 : 0);
