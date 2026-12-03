import { JSDOM } from "jsdom";
import fs from "node:fs";
import assert from "node:assert/strict";

const bundle = fs.readFileSync("bundle.js", "utf8");
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const uid = (c) => c.repeat(24);
const ME = { _id: uid("a"), firstName: "Sue", surname: "Super", role: "superadmin" };
const USERS = [
  { ...ME, email: "sue@t.io", permissions: [], isActive: true, scheduleScope: [] },
  { _id: uid("b"), firstName: "Eve", surname: "Engineer", email: "eve@t.io", role: "engineer", permissions: ["schedule:import"], isActive: true, scheduleScope: [] },
  { _id: uid("c"), firstName: "Rob", surname: "Recep", email: "rob@t.io", role: "receptionist", permissions: [], isActive: true, scheduleScope: [] },
];
const person = (u) => ({ _id: u._id, firstName: u.firstName, surname: u.surname, isActive: u.isActive });
const TASKS = [
  { _id: uid("1"), title: "Calibrate pump", description: "", status: "pending", assignedTo: person(USERS[1]), createdBy: person(USERS[0]), dueDate: day(3) + "T12:00:00.000Z", deadlineAt: new Date(Date.now() + 3 * 86400000).toISOString(), version: 1, deadlineHistory: [{ dueDate: day(3) + "T12:00:00.000Z", deadlineAt: new Date().toISOString(), effectiveFrom: new Date().toISOString() }], createdAt: new Date().toISOString() },
  { _id: uid("2"), title: "Old finished job", description: "", status: "completed", completedAt: new Date().toISOString(), completedBy: person(USERS[0]), assignedTo: person(USERS[2]), createdBy: person(USERS[0]), dueDate: day(-2) + "T12:00:00.000Z", deadlineAt: new Date().toISOString(), version: 2, createdAt: new Date().toISOString() },
];
const calls = [];
const respond = (status, body) => ({ ok: status < 400, status, headers: { get: () => "application/json" }, json: async () => body, text: async () => JSON.stringify(body) });
const mockFetch = async (url, opts = {}) => {
  const path = String(url).replace("http://api.test", ""); const method = opts.method || "GET";
  calls.push({ method, path, body: opts.body ? JSON.parse(opts.body) : null });
  if (path === "/schedules/config") return respond(200, { timezone: "Africa/Lagos", today: day(0), titleMin: 3, titleMax: 100, textMax: 500, reasonMin: 3, role: "superadmin", canReview: true, canImport: true, canExport: true, canRequestCancellation: true, archiveAfterDays: 21, canConfigure: true, calendar: { timezone: "Africa/Lagos", workingDays: [1, 2, 3, 4, 5], workdayStart: "09:00", workdayEnd: "17:00", reminderLeadMinutes: 30, holidays: [] } });
  if (path === "/schedules") return respond(200, TASKS);
  if (path === "/schedules/assignees") return respond(200, USERS);
  if (path.startsWith("/schedules/corrections")) return respond(200, []);
  if (path.startsWith("/schedules/cancellations")) return respond(200, []);
  if (path.startsWith("/schedules/notifications")) return respond(200, { items: [], unreadCount: 0 });
  if (path.endsWith("/history")) return respond(200, {
    schedule: { _id: uid("1"), title: "Calibrate pump", status: "pending" }, deadlineHistory: TASKS[0].deadlineHistory, timeliness: null,
    events: [{ type: "created", at: new Date().toISOString(), actor: { name: "Sue Super" }, details: { assignee: { name: "Eve Engineer" }, dueDate: day(3) } }],
    corrections: [{ _id: "h1", kinds: ["reassign"], at: new Date().toISOString(), actedBy: { name: "Adm T" }, approvedBy: { name: "Sue Super" }, reason: "Eve takes over", changes: [{ field: "assignedTo", fromLabel: "Rob Recep", toLabel: "Eve Engineer" }] }],
  });
  if (path === "/auth/users") return respond(200, USERS);
  if (path === "/auth/pending") return respond(200, []);
  if (/^\/auth\/users\/.+\/active$/.test(path)) { const id = path.split("/")[3]; const u = USERS.find((x) => x._id === id); u.isActive = JSON.parse(opts.body).isActive; return respond(200, { user: { ...u }, pendingTasks: 2 }); }
  if (/^\/schedules\/access\/.+/.test(path)) return respond(200, { scope: JSON.parse(opts.body).scope });
  return respond(404, { message: "unmocked " + path });
};

const boot = async (which) => {
  const dom = new JSDOM(`<!doctype html><div id="root"></div>`, { url: "http://localhost/", runScripts: "outside-only", pretendToBeVisual: true });
  const w = dom.window;
  w.localStorage.setItem("token", "t"); w.localStorage.setItem("user", JSON.stringify(ME));
  w.fetch = mockFetch; w.matchMedia = w.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  w.scrollTo = () => {}; w.IS_REACT_ACT_ENVIRONMENT = true;
  const errors = []; w.console.error = (...a) => errors.push(a.join(" ").slice(0, 300));
  w.MessageChannel = MessageChannel; w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
  w.process = { env: { REACT_APP_API_BASE: "http://api.test" } };
  w.eval(bundle);
  await w.__mount(which);
  const settle = async () => { for (let i = 0; i < 6; i++) await w.__act(async () => { await new Promise((r) => setTimeout(r, 60)); }); };
  const click = async (el) => { await w.__act(async () => { el.dispatchEvent(new w.MouseEvent("click", { bubbles: true })); }); await settle(); };
  const text = () => w.document.body.textContent;
  const btn = (label) => [...w.document.querySelectorAll("button")].find((b) => b.textContent.trim() === label);
  return { w, errors, settle, click, text, btn };
};

let failed = 0; const t = async (name, fn) => { try { await fn(); console.log("  ✓", name); } catch (e) { failed++; console.log("  ✗", name, "\n    ", e.message); } };

console.log("Schedule page (merged)");
{
  const p = await boot("schedule"); await p.settle();
  await t("renders tasks, counters and the archive/active switch", () => { assert.match(p.text(), /Calibrate pump/); assert.match(p.text(), /Total Tasks/); assert.match(p.text(), /Archive/i); });
  await t("shows the two-Super-Admin 'Request cancellation' and no single-admin 'Cancel task'", () => { assert.ok(p.btn("Request cancellation")); assert.ok(!p.btn("Cancel task")); });
  await t("shows Edit / Reassign, History, and Export / Import controls", () => { assert.ok(p.btn("Edit / Reassign")); assert.ok(p.btn("History")); assert.match(p.text(), /Export/); assert.match(p.text(), /Import/); });
  await t("History opens ONE dialog with the timeline and the applied corrections", async () => {
    await p.click(p.btn("History"));
    assert.ok(calls.some((c) => c.path === `/schedules/${uid("1")}/history`));
    assert.match(p.text(), /Applied corrections/); assert.match(p.text(), /Rob Recep → Eve Engineer/); assert.match(p.text(), /Eve takes over/);
    assert.equal([...p.w.document.querySelectorAll('[role="dialog"]')].length, 1);
  });
  await t("no React errors while rendering", () => assert.deepEqual(p.errors.filter((e) => !/act\(|not wrapped in act|validateDOMNesting|ReactDOMTestUtils/.test(e)), []));
}

console.log("Super Admin panel (new controls)");
{
  const p = await boot("super"); await p.settle();
  await t("Account Status lists everyone; you cannot deactivate yourself", () => {
    assert.match(p.text(), /Account Status/); assert.match(p.text(), /Eve Engineer/);
    const mine = [...p.w.document.querySelectorAll("button")].filter((b) => b.textContent.trim() === "Deactivate");
    assert.equal(mine.length, 3); assert.equal(mine.filter((b) => b.disabled).length, 1, "only your own button is disabled");
  });
  await t("Deactivate asks for confirmation, calls PATCH /auth/users/:id/active, and updates the status", async () => {
    const eveRow = [...p.w.document.querySelectorAll("button")].filter((b) => b.textContent.trim() === "Deactivate" && !b.disabled)[0];
    await p.click(eveRow);
    assert.match(p.text(), /will no longer be assignable/);
    assert.ok(!calls.some((c) => /\/active$/.test(c.path)), "nothing sent before confirming");
    const confirm = [...p.w.document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent.trim() === "Deactivate");
    await p.click(confirm);
    const sent = calls.find((c) => /\/active$/.test(c.path)); assert.deepEqual(sent.body, { isActive: false }); assert.equal(sent.method, "PATCH");
    assert.match(p.text(), /Deactivated/); assert.match(p.text(), /Admins were told about 2 Pending tasks/); assert.ok(p.btn("Reactivate"));
  });
  await t("Import Scope lists employees holding schedule:import, and saving calls PUT /schedules/access/:id", async () => {
    assert.match(p.text(), /Schedule Import Scope/);
    const combo = [...p.w.document.querySelectorAll('[role="combobox"], [role="button"][aria-haspopup="listbox"]')].find((el) => /import permission/i.test(el.closest(".MuiFormControl-root")?.textContent || ""));
    assert.ok(combo, "employee picker present");
    await p.w.__act(async () => { combo.dispatchEvent(new p.w.MouseEvent("mousedown", { bubbles: true })); }); await p.settle();
    const opt = [...p.w.document.querySelectorAll('[role="option"]')].find((o) => /Eve Engineer/.test(o.textContent)); assert.ok(opt, "only the importer is offered");
    assert.ok(![...p.w.document.querySelectorAll('[role="option"]')].some((o) => /Rob Recep/.test(o.textContent)));
    await p.click(opt);
    const input = p.w.document.querySelector('input[placeholder="Search people"]'); assert.ok(input, "scope picker appears");
    await p.w.__act(async () => { input.dispatchEvent(new p.w.MouseEvent("mousedown", { bubbles: true })); input.focus(); }); await p.settle();
    const rob = [...p.w.document.querySelectorAll('[role="option"]')].find((o) => /Rob Recep/.test(o.textContent)); assert.ok(rob, "Rob can be added");
    await p.click(rob);
    await p.click(p.btn("Save scope"));
    const put = calls.find((c) => c.method === "PUT" && c.path === `/schedules/access/${uid("b")}`);
    assert.ok(put); assert.deepEqual(put.body, { scope: [uid("c")] });
  });
}
console.log(failed ? `\n${failed} FAILED` : "\nall smoke checks passed"); process.exit(failed ? 1 : 0);
