import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { getToken, getCurrentUser, isAdminOrSuper, isSuperAdmin } from "../../utils/auth";
import { parseScheduleFile, downloadScheduleTemplate } from "./schedule.excel";
import { localDateKey, setBusinessTimezone } from "../../utils/businessDate";
import { chipPairs } from "./schedule.a11y";

const API_BASE = process.env.REACT_APP_API_BASE || "http://localhost:5000";

/* =========================================================================
   ██████  BACKEND INTEGRATION GUIDE — SCHEDULE PAGE  ██████

   STATUS: CONNECTED TO THE BACKEND (routes/schedule.js, models/Schedule.js).
   NOTE: this guide is the ORIGINAL contract. Where it conflicts with the
   Schedule FSR (SCH-001…016), the FSR wins. Changes since: completion is now
   submit → approve (PATCH /:id/submit-completion, /approve-completion,
   /reject-completion; there is no direct /complete), staff can read their own
   tasks, and Pending tasks are corrected via /:id/corrections (needs approval
   by a different Super Admin). Limits are title 3–100, text 500.
   SCH-011/013/014/015/016 added: approving needs confirmation and never the
   assignee; sending back needs a reason; timeliness comes from the accepted
   submission time (GET returns `timeliness` and `deadlineHistory`); a Super
   Admin can request cancellation (POST /:id/cancellation) that a second Super
   Admin approves; Completed/Cancelled tasks are final but can have a linked
   replacement (`replacesSchedule` on create); GET /:id/history returns every
   transition with actors, times and reasons.

   ─────────────────────────────────────────────────────────────────────────
   1. DATABASE — new collection/table: `schedules`
      (Mongo/Mongoose style, matching the existing `reports` model)

        title        String,   required, trimmed, 3–120 chars
        description  String,   optional, trimmed, max 1000 chars
        assignedTo   ObjectId → User, required (the responsible person)
        dueDate      Date,     required
        status       String,   enum ["pending","completed"], default "pending"
        createdBy    ObjectId → User, required, set FROM THE JWT, never from the body
        createdAt    Date,     auto (timestamps: true)
        updatedAt    Date,     auto
        completedAt  Date,     null until completed. Set by the SERVER (new Date()),
                               never accepted from the client.
        completedBy  ObjectId → User, null until completed. Set from the JWT.
        archivedAt   Date,     null until the cleanup job archives the record
                               (see section 4).

      Indexes: { status: 1, completedAt: 1 }, { archivedAt: 1 }, { assignedTo: 1 }

      Records are NEVER hard-deleted by this feature. There is intentionally
      no DELETE or edit endpoint: completed/archived rows are the audit trail.

   ─────────────────────────────────────────────────────────────────────────
   2. ENDPOINTS — all require a valid JWT (same auth middleware as /reports)
      and an ADMIN-ONLY role guard (role === "administrator" || "superadmin").
      Return 403 for every other role. Hiding UI is not enough — the guard
      must live in the route middleware, e.g. router.use(auth, requireAdmin).

      GET   /schedules
            Returns the ACTIVE list only:
              - every status:"pending" schedule (never auto-removed), plus
              - every status:"completed" schedule with
                    completedAt >= now - 21 days   AND   archivedAt == null
            Filter by completedAt, NOT createdAt. Populate assignedTo,
            createdBy and completedBy with { _id, firstName, surname }.
            Sort in the DB or leave to the client (the client sorts too).
            Evaluate the 21-day cutoff on every request, so a completed row
            disappears on time even if the cleanup job is late or down.

      POST  /schedules
            Body: { title, description?, assignedTo, dueDate }
            - Validate: title required/length, description length,
              assignedTo is a valid ObjectId of an EXISTING, ACTIVE user,
              dueDate is a valid ISO date and not in the past.
            - Server sets createdBy = req.user.id, status = "pending",
              completedAt = null, completedBy = null.
            - IGNORE any status/createdBy/completedAt/completedBy sent by the
              client (mass-assignment protection): whitelist the 4 fields above.
            - Respond 201 with the populated schedule document.

      PATCH /schedules/:id/complete
            No body needed.
            - Validate :id is a valid ObjectId; 404 if not found.
            - 409 if already completed (do not overwrite the original
              completedAt/completedBy — that would corrupt the audit trail).
            - Do it atomically so two admins cannot both "win":
                findOneAndUpdate(
                  { _id, status: "pending" },
                  { status: "completed", completedAt: new Date(),
                    completedBy: req.user.id },
                  { new: true })
            - Respond 200 with the populated schedule document.
            - Note: there is deliberately no "un-complete" endpoint.

      GET   /auth/users  (ALREADY EXISTS — used by All Users page)
            Used here to fill the "Assigned to" dropdown. Confirm that
            administrators (not only superadmins) are allowed to call it. If
            the endpoint is later restricted, add a lighter
            GET /schedules/assignees returning [{ _id, firstName, surname }]
            for active users only.

   ─────────────────────────────────────────────────────────────────────────
   3. SECURITY / VALIDATION CHECKLIST
      - Role guard on every /schedules route (403 otherwise) — non-admins
        must not be able to read, create, or complete schedules.
      - Take identity (createdBy / completedBy) from the verified JWT only.
      - Whitelist body fields; reject unknown fields.
      - Validate ObjectIds (avoid "Cast to ObjectId failed" 500s, as hit on
        reports) and return clean 400/404 JSON: { message: "..." }.
      - Escape/limit text lengths; the React UI escapes output, but the API
        must not trust the client.
      - Rate-limit POST/PATCH like other write routes.
      - Write an audit log entry (who/what/when) for create + complete if
        the app has an audit mechanism.

   ─────────────────────────────────────────────────────────────────────────
   4. 21-DAY AUTOMATIC REMOVAL (server-side)
      Rule: a completed schedule stays visible for 21 days after completedAt,
      then leaves the active Schedule page. Pending schedules never expire.

      Two layers (both server-side):
        a) Query filter in GET /schedules (see above). This is the source of
           truth for visibility and is exact to the second.
        b) Scheduled cleanup job (node-cron / agenda / DB scheduler), e.g.
           daily at 02:00 server time:
              Schedule.updateMany(
                { status: "completed", archivedAt: null,
                  completedAt: { $lte: new Date(Date.now() - 21*24*60*60*1000) } },
                { $set: { archivedAt: new Date() } })
           This ARCHIVES (soft-removes), it does not delete, so history
           remains for audits. Optionally expose a super-admin-only
           GET /schedules/archive for viewing history in future.
      The frontend also hides completed items older than 21 days as a
      defence-in-depth measure (see isVisible below), but it is NOT a
      substitute for the server-side logic.
   ========================================================================= */

/* =========================================================================
   CONFIG
   ========================================================================= */

// Must match the backend retention window (section 4 above).
export const COMPLETED_RETENTION_DAYS = 21; // the default
const DAY_MS = 24 * 60 * 60 * 1000;

// FSR-SCH-022: Super Admins can change the period; the server sends the current
// value with the schedule config and with every archive response.
let archiveDays = COMPLETED_RETENTION_DAYS;
export const setArchiveDays = (n) => { if (Number.isFinite(n) && n > 0) archiveDays = n; };
export const getArchiveDays = () => archiveDays;

// FSR-SCH-006: stored states are Pending, Completed and Cancelled. "Overdue" is a
// filter over Pending tasks (derived from the deadline), not a state of its own.
export const STATUS_TABS = ["all", "pending", "overdue", "completed", "cancelled"];

// FSR-SCH-005 / 031: when the server answers "needsConfirmation", the same
// request is sent again with these flags once the person says yes.
const flagsFor = (warnings = []) => ({
  ...(warnings.some((w) => w.type === "duplicate") ? { confirmDuplicate: true } : {}),
  ...(warnings.some((w) => w.type === "nonWorkingDay") ? { confirmNonWorkingDay: true } : {}),
});
const warningText = (warnings = []) => warnings.map((w) => w.message).join("\n\n");
const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export { DAY_LABELS };

// FSR-SCH-021: rows-per-page choices for the task list.
export const PAGE_SIZES = [10, 25, 50, 100];
export const DEFAULT_PAGE_SIZE = 10;


// FSR-SCH-002: title 3–100 characters after trimming; description and the
// completion note are limited to 500. The server enforces the same limits.
const TITLE_MIN = 3;
const REASON_MIN = 3;
const TITLE_MAX = 100;
const DESCRIPTION_MAX = 500;
const NOTE_MAX = 500;
export { TITLE_MIN, TITLE_MAX, DESCRIPTION_MAX, NOTE_MAX, REASON_MIN };

const authHeaders = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${getToken()}`,
});

/* =========================================================================
   PURE HELPERS
   ========================================================================= */

// Mongo gives `_id`; the UI uses `id` (same normalisation as reports).
const normalizeSchedule = (s) => ({ ...s, id: s._id ?? s.id });
const normalizeUser = (u) => ({ ...u, id: u._id ?? u.id });

export const fullName = (u) => (u ? `${u.firstName ?? ""} ${u.surname ?? ""}`.trim() || "—" : "—");

// Due dates are stored as noon-UTC of the chosen calendar day, so the day reads
// the same everywhere. We read the due date's day in UTC and compare it with
// today's BUSINESS day. The deadline is the end of that due day.
const dueKey = (dueDate) => {
  const d = new Date(dueDate);
  return isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
};

// FSR-SCH-006: Overdue = Pending AND past the deadline (end of the due day in
// the business timezone). Never stored; recomputed from the clock every time.
export const isOverdue = (s, now = new Date()) => {
  if (s.status !== "pending") return false;
  if (s.deadlineAt) return now.getTime() > new Date(s.deadlineAt).getTime();
  return !!dueKey(s.dueDate) && dueKey(s.dueDate) < localDateKey(now);
};

// FSR-SCH-010: the assignee submitted completion; still Pending until approved.
export const isAwaitingApproval = (s) => s.status === "pending" && !!s.awaitingApproval;

export const isDueToday = (s, now = new Date()) =>
  s.status === "pending" && dueKey(s.dueDate) === localDateKey(now);

// When a completed schedule will leave the active page.
export const removalDate = (s) =>
  (s.completedAt ?? s.cancelledAt) ? new Date(new Date(s.completedAt ?? s.cancelledAt).getTime() + archiveDays * DAY_MS) : null;

// Whole days left before auto-removal (min 0). null for pending items.
export const daysUntilRemoval = (s, now = new Date()) => {
  const r = removalDate(s);
  if (!r) return null;
  return Math.max(0, Math.ceil((r.getTime() - now.getTime()) / DAY_MS));
};

// Defence-in-depth only — the BACKEND must already exclude these rows.
// Pending always shown; completed shown until completedAt + 21 days.
export const isVisible = (s, now = new Date()) => {
  if (s.archivedAt) return false; // FSR-SCH-018: archived tasks never appear in the list or counts
  if (s.status === "pending") return true;
  const from = s.status === "cancelled" ? s.cancelledAt : s.completedAt;
  if (!from) return true;
  return new Date(from).getTime() + archiveDays * DAY_MS > now.getTime();
};

// Colours keyed by display state, mirroring statusStyles in reports.logic.
export const statusStyles = (state, colors) => {
  // NFSR-SCH-010: every chip's text meets WCAG AA contrast (4.5:1) in both themes.
  const pairs = chipPairs(colors);
  if (state === "completed") return { ...pairs.completed, border: colors.greenAccent[600] };
  if (state === "cancelled") return { ...pairs.cancelled, border: colors.grey[600] };
  if (state === "awaiting") return { ...pairs.pending, border: colors.blueAccent[400] };
  if (state === "overdue") return { ...pairs.overdue, border: colors.redAccent[500] };
  return { ...pairs.pending, border: colors.blueAccent[500] };
};

export const getDisplayState = (s, now = new Date()) =>
  s.status === "completed" ? "completed"
  : s.status === "cancelled" ? "cancelled"
  : isOverdue(s, now) ? "overdue"
  : "pending";

export const getTabColor = (tab, colors) => {
  if (tab === "pending") return colors.blueAccent[400];
  if (tab === "overdue") return colors.redAccent[400];
  if (tab === "completed") return colors.greenAccent[400];
  if (tab === "cancelled") return colors.grey[400];
  return colors.grey[300];
};

// FSR-SCH-017: deterministic ordering.
//   Pending (Overdue included): earliest due date, then creation time, then ID.
//   Completed / Cancelled:      latest transition first (ID breaks exact ties).
// Pending tasks come before finished ones. The order never depends on the
// clock, so pages stay stable while the data is unchanged (FSR-SCH-021).
const idOf = (s) => String(s.id ?? s._id ?? "");
const timeOf = (v) => {
  const t = v ? new Date(v).getTime() : NaN;
  return Number.isNaN(t) ? 0 : t;
};
const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const transitionAt = (s) => timeOf(s.status === "cancelled" ? s.cancelledAt : s.completedAt);

export const compareSchedules = (a, b) => {
  const aPending = a.status === "pending";
  const bPending = b.status === "pending";
  if (aPending !== bPending) return aPending ? -1 : 1;
  if (aPending) {
    return (
      cmpStr(dueKey(a.dueDate), dueKey(b.dueDate)) ||
      timeOf(a.createdAt) - timeOf(b.createdAt) ||
      cmpStr(idOf(a), idOf(b))
    );
  }
  return transitionAt(b) - transitionAt(a) || cmpStr(idOf(a), idOf(b));
};

const sortSchedules = (list) => [...list].sort(compareSchedules);

// The assignee's id whether the API sent a populated user or a bare id.
export const assigneeIdOf = (s) => String(s.assignedTo?._id ?? s.assignedTo?.id ?? s.assignedTo ?? "");

/* =========================================================================
   API LAYER — real calls documented in the guide above.
   ========================================================================= */

// NFSR-SCH-004: a change is reported as saved or failed. The server answers a
// transition within about two seconds (it rolls back and says so if it cannot). If
// NO answer arrives at all, the outcome is honestly "unknown": we say so and tell the
// person to check, instead of claiming either result.
const WRITE_TIMEOUT_MS = 12000;
const UNKNOWN_OUTCOME = "No answer came back from the server, so we can't tell whether this was saved. Reload the page to check before trying again.";

const apiFetch = async (path, options = {}) => {
  const isWrite = options.method && options.method !== "GET";
  const controller = isWrite ? new AbortController() : null;
  const timer = isWrite ? setTimeout(() => controller.abort(), WRITE_TIMEOUT_MS) : null;
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, { headers: authHeaders(), ...(controller ? { signal: controller.signal } : {}), ...options });
  } catch (cause) {
    const err = new Error(isWrite ? UNKNOWN_OUTCOME : "Couldn't reach the server. Check your connection and try again.");
    err.status = 0; err.unknownOutcome = !!isWrite; err.cause = cause;
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `Request failed (HTTP ${res.status}).`);
    err.timedOut = !!data.timedOut; // the server gave up in time and saved nothing
    err.status = res.status;
    err.errors = data.errors || null; // field-level messages, when the server sends them
    err.conflict = !!data.conflict; // the task changed after it was opened
    err.needsConfirmation = !!data.needsConfirmation; // duplicate / non-working-day warning
    err.warnings = data.warnings || [];
    err.rows = data.rows || null; // per-row results of an import
    throw err;
  }
  return data;
};

const api = {
  list() {
    return apiFetch("/schedules"); // GET /schedules — see guide §2
  },
  assignees() {
    return apiFetch("/schedules/assignees"); // approved + active people only (FSR-SCH-003)
  },
  config() {
    return apiFetch("/schedules/config"); // business timezone + today (FSR-SCH-004)
  },
  create(payload) {
    // POST /schedules { title, description, assignedTo, dueDate } — guide §2
    return apiFetch("/schedules", { method: "POST", body: JSON.stringify(payload) });
  },
  bulkCreate(items, flags = {}) {
    // POST /schedules/bulk { items: [...] }: all rows saved together or none (FSR-SCH-025)
    return apiFetch("/schedules/bulk", { method: "POST", body: JSON.stringify({ items, ...flags }) });
  },
  bulkDryRun(items) {
    // checks every row on the server (people, scope, duplicates, holidays) and saves nothing
    return apiFetch("/schedules/bulk", { method: "POST", body: JSON.stringify({ items, dryRun: true }) });
  },
  calendar() {
    return apiFetch("/schedules/calendar");
  },
  saveCalendar(body) {
    return apiFetch("/schedules/calendar", { method: "PUT", body: JSON.stringify(body) });
  },
  get(id) {
    return apiFetch(`/schedules/${id}`); // 403 if it is someone else's task (FSR-SCH-008)
  },
  submitCompletion(id, note) {
    // The assignee submits; the task stays Pending until a reviewer approves (FSR-SCH-010).
    return apiFetch(`/schedules/${id}/submit-completion`, { method: "PATCH", body: JSON.stringify({ note: note || "" }) });
  },
  approveCompletion(id) {
    // Reviewer approves; only the first approval succeeds, later ones get 409 (FSR-SCH-012).
    // `confirmed` is sent only after the person pressed Approve in the dialog (FSR-SCH-011).
    return apiFetch(`/schedules/${id}/approve-completion`, { method: "PATCH", body: JSON.stringify({ confirmed: true }) });
  },
  rejectCompletion(id, reason) {
    // Return for correction; the server requires a 3–500 character reason (FSR-SCH-011).
    return apiFetch(`/schedules/${id}/reject-completion`, { method: "PATCH", body: JSON.stringify({ reason: reason || "" }) });
  },
  cancellations() {
    return apiFetch("/schedules/cancellations?status=proposed");
  },
  requestCancellation(id, reason) {
    return apiFetch(`/schedules/${id}/cancellation`, { method: "POST", body: JSON.stringify({ reason, confirmed: true }) });
  },
  approveCancellation(id, cid) {
    return apiFetch(`/schedules/${id}/cancellation/${cid}/approve`, { method: "PATCH", body: JSON.stringify({ confirmed: true }) });
  },
  rejectCancellation(id, cid, note) {
    return apiFetch(`/schedules/${id}/cancellation/${cid}/reject`, { method: "PATCH", body: JSON.stringify({ note: note || "" }) });
  },
  history(id) {
    return apiFetch(`/schedules/${id}/history`); // FSR-SCH-016
  },
  corrections() {
    return apiFetch("/schedules/corrections?status=proposed");
  },
  proposeCorrection(id, payload) {
    return apiFetch(`/schedules/${id}/corrections`, { method: "POST", body: JSON.stringify(payload) });
  },
  approveCorrection(id, cid) {
    return apiFetch(`/schedules/${id}/corrections/${cid}/approve`, { method: "PATCH", body: JSON.stringify({}) });
  },
  rejectCorrection(id, cid, note) {
    return apiFetch(`/schedules/${id}/corrections/${cid}/reject`, { method: "PATCH", body: JSON.stringify({ note: note || "" }) });
  },
};

/* =========================================================================
   MAIN HOOK
   ========================================================================= */

const EMPTY_FORM = { title: "", description: "", assignedTo: "", dueDate: "" };

export const useSchedulePage = () => {
  // ── permission flags ───────────────────────────────────────────────────────
  // UI only. The backend enforces all of this: admins see every task, everyone
  // else only their own (FSR-SCH-008); only admins create/correct tasks.
  const canManage = isAdminOrSuper();
  // Import / export are separate grants checked by the server (FSR-SCH-024/025);
  // these only decide whether the buttons show.
  const [serverCan, setServerCan] = useState({ import: false, export: false });
  const canImport = serverCan.import;
  const canExport = serverCan.export;
  const isSuper = isSuperAdmin();
  const me = getCurrentUser();
  const myId = String(me?.id ?? me?._id ?? "");
  const [canReview, setCanReview] = useState(false); // Super Admins only (from the server)
  const [canConfigure, setCanConfigure] = useState(false); // Super Admins: archive period
  const [archiveDaysState, setArchiveDaysState] = useState(COMPLETED_RETENTION_DAYS);
  const changeArchiveDays = (n) => { setArchiveDays(n); setArchiveDaysState(n); };
  const [searchParams] = useSearchParams();
  const taskParam = searchParams.get("task"); // link from a notification
  const [focusId, setFocusId] = useState(null);

  // FSR-SCH-007: re-check the clock every 30s so "Due today" and "Overdue"
  // update by themselves, including at midnight in the business timezone.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  const [schedules, setSchedules] = useState([]);
  const [assignees, setAssignees] = useState([]);
  const [corrections, setCorrections] = useState([]); // proposed, not yet decided (admins)
  const [cancellations, setCancellations] = useState([]); // cancellation requests not yet decided (admins)
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // FSR-SCH-020 / 021: filters and paging. Changing any filter returns to page 1.
  const [search, setSearchRaw] = useState("");
  const [activeTab, setActiveTabRaw] = useState("all");
  const [assigneeFilter, setAssigneeFilterRaw] = useState("");
  const [dueFrom, setDueFromRaw] = useState(""); // YYYY-MM-DD, inclusive
  const [dueTo, setDueToRaw] = useState("");     // YYYY-MM-DD, inclusive
  const [page, setPage] = useState(0);
  const [pageSize, setPageSizeRaw] = useState(DEFAULT_PAGE_SIZE);
  const withPageReset = (setter) => (v) => { setter(v); setPage(0); };
  const setSearch = withPageReset(setSearchRaw);
  const setActiveTab = withPageReset(setActiveTabRaw);
  const setAssigneeFilter = withPageReset(setAssigneeFilterRaw);
  const setDueFrom = withPageReset(setDueFromRaw);
  const setDueTo = withPageReset(setDueToRaw);
  const setPageSize = (n) => {
    const v = Number(n);
    setPageSizeRaw(PAGE_SIZES.includes(v) ? v : DEFAULT_PAGE_SIZE);
    setPage(0);
  };
  const [toast, setToast] = useState({ open: false, message: "", severity: "success" });

  const [errorDialog, setErrorDialog] = useState({ open: false, title: "", message: "" });
  const closeErrorDialog = () => setErrorDialog({ open: false, title: "", message: "" });
  const showErrorDialog = (title, message) => setErrorDialog({ open: true, title, message });

  // noteLabel: when set, the dialog shows a text box (the completion note, or a reason).
  // noteRequired: the note/reason must be REASON_MIN–NOTE_MAX characters before the dialog will confirm.
  const EMPTY_CONFIRM = { open: false, title: "", message: "", noteLabel: "", noteRequired: false, confirmLabel: "Confirm", color: "success" };
  const [confirmDialog, setConfirmDialog] = useState(EMPTY_CONFIRM);
  const [confirmError, setConfirmError] = useState("");
  const confirmDialogAction = useRef(null);
  const [completingId, setCompletingId] = useState(null);
  const [completionNote, setCompletionNote] = useState("");
  const completionNoteRef = useRef("");
  const handleNoteChange = (e) => {
    const v = e.target.value.slice(0, NOTE_MAX);
    completionNoteRef.current = v;
    setCompletionNote(v);
    setConfirmError("");
  };

  const showToast = (message, severity = "success") => setToast({ open: true, message, severity });
  const closeToast = () => setToast((t) => ({ ...t, open: false }));

  const denyAccess = (action) =>
    showErrorDialog("Access Denied", `Only administrators and superadmins can ${action}.`);

  // ── load ───────────────────────────────────────────────────────────────────
  const fetchSchedules = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      // NFSR-SCH-003: every request starts at once (the first page used to wait for
      // the settings request before asking for the tasks).
      const cfgRequest = api.config().catch(() => null);
      const [cfg, list, users, proposed, cancelReqs] = await Promise.all([
        cfgRequest,
        api.list(),
        // Assignee list failing must not block viewing schedules. Admins and importers.
        canManage ? api.assignees().catch(() => []) : cfgRequest.then((c) => (c?.canImport ? api.assignees().catch(() => []) : [])),
        canManage ? api.corrections().catch(() => []) : Promise.resolve([]),
        canManage ? api.cancellations().catch(() => []) : Promise.resolve([]),
      ]);
      if (cfg?.timezone) setBusinessTimezone(cfg.timezone);
      setCanReview(!!cfg?.canReview);
      setServerCan({ import: !!cfg?.canImport, export: !!cfg?.canExport });
      setCanConfigure(!!cfg?.canConfigure);
      if (cfg?.archiveAfterDays) changeArchiveDays(cfg.archiveAfterDays);
      setSchedules(list.map(normalizeSchedule));
      setAssignees(users.map(normalizeUser));
      setCorrections(proposed);
      setCancellations(cancelReqs);
    } catch (err) {
      setLoadError(err.message || "Failed to load schedules.");
    } finally {
      setLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    fetchSchedules();
  }, [fetchSchedules]);

  // Open the task a notification linked to. The server decides if the person may
  // see it: someone else's task comes back 403 and nothing is shown.
  useEffect(() => {
    if (loading || !taskParam) return;
    const known = schedules.find((s) => s.id === taskParam);
    // Clear every filter so the linked task is not hidden; the effect below
    // then moves to the page that holds it and scrolls to it.
    const reveal = () => {
      setSearchRaw(""); setActiveTabRaw("all"); setAssigneeFilterRaw(""); setDueFromRaw(""); setDueToRaw("");
      setFocusId(taskParam);
    };
    if (known) { reveal(); return; }
    api.get(taskParam)
      .then((t) => { setSchedules((prev) => [normalizeSchedule(t), ...prev.filter((s) => s.id !== taskParam)]); reveal(); })
      .catch((err) => showErrorDialog(err.status === 403 ? "Access Denied" : "Task unavailable", err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, taskParam]);

  // ── derived data ───────────────────────────────────────────────────────────
  const visible = useMemo(() => sortSchedules(schedules.filter((s) => isVisible(s, now))), [schedules, now]);

  // FSR-SCH-019: summary cards. Always the viewer's whole scope (the server
  // already limits non-admins to their own tasks); search and filters don't
  // change them. Total = Pending + Completed + Cancelled; Overdue is a subset
  // of Pending, so it is never added on top.
  const counts = useMemo(() => {
    const pending = visible.filter((s) => s.status === "pending").length;
    const completed = visible.filter((s) => s.status === "completed").length;
    const cancelled = visible.filter((s) => s.status === "cancelled").length;
    return {
      all: pending + completed + cancelled,
      pending,
      overdue: visible.filter((s) => isOverdue(s, now)).length,
      completed,
      cancelled,
    };
  }, [visible, now]);

  // FSR-SCH-020: search (title, description, person) + assignee + due-date
  // range. Runs only over `visible`, so it can never reveal a task the viewer
  // may not see.
  const dueRangeInvalid = !!dueFrom && !!dueTo && dueFrom > dueTo;
  const scoped = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visible.filter((s) => {
      if (q) {
        const hit =
          s.title?.toLowerCase().includes(q) ||
          s.description?.toLowerCase().includes(q) ||
          fullName(s.assignedTo).toLowerCase().includes(q) ||
          fullName(s.createdBy).toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (assigneeFilter && assigneeIdOf(s) !== assigneeFilter) return false;
      const key = dueKey(s.dueDate);
      if (dueFrom && key < dueFrom) return false;
      if (dueTo && key > dueTo) return false;
      return true;
    });
  }, [visible, search, assigneeFilter, dueFrom, dueTo]);

  // FSR-SCH-018: tab counts follow the other filters, so a tab's number always
  // matches the rows it shows. Overdue overlaps Pending.
  const tabCounts = useMemo(() => ({
    all: scoped.length,
    pending: scoped.filter((s) => s.status === "pending").length,
    overdue: scoped.filter((s) => isOverdue(s, now)).length,
    completed: scoped.filter((s) => s.status === "completed").length,
    cancelled: scoped.filter((s) => s.status === "cancelled").length,
  }), [scoped, now]);

  const filtered = useMemo(
    () => scoped.filter((s) => activeTab === "all" || (activeTab === "overdue" ? isOverdue(s, now) : s.status === activeTab)),
    [scoped, activeTab, now]
  );

  // People for the assignee filter: everyone who has a task in the viewer's scope.
  const assigneeOptions = useMemo(() => {
    const seen = new Map();
    visible.forEach((s) => {
      const id = assigneeIdOf(s);
      if (id && !seen.has(id)) seen.set(id, fullName(s.assignedTo));
    });
    return [...seen.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [visible]);

  // FSR-SCH-021: paging. A page past the end (after a filter or a data change)
  // falls back to the last page.
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const paged = useMemo(() => filtered.slice(safePage * pageSize, (safePage + 1) * pageSize), [filtered, safePage, pageSize]);
  const rangeStart = filtered.length ? safePage * pageSize + 1 : 0;
  const rangeEnd = Math.min(filtered.length, (safePage + 1) * pageSize);

  const hasFilters = !!(search.trim() || assigneeFilter || dueFrom || dueTo || activeTab !== "all");

  // Opening a notification link: jump to the page that holds the task, once.
  const focusPagedRef = useRef(null);
  useEffect(() => {
    if (!focusId || focusPagedRef.current === focusId) return;
    const idx = filtered.findIndex((s) => s.id === focusId);
    if (idx < 0) return;
    focusPagedRef.current = focusId;
    setPage(Math.floor(idx / pageSize));
    setTimeout(() => document.getElementById(`task-${focusId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId, filtered]);

  const clearFilters = () => {
    setSearchRaw(""); setActiveTabRaw("all"); setAssigneeFilterRaw(""); setDueFromRaw(""); setDueToRaw(""); setPage(0);
  };

  // ── create form ────────────────────────────────────────────────────────────
  const handleChange = (e) => {
    setFormError("");
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  // FSR-SCH-015: a replacement is a NEW task linked to a Completed/Cancelled one.
  const [replaceInfo, setReplaceInfo] = useState(null); // { id, title }
  const resetForm = () => { setForm(EMPTY_FORM); setFormError(""); setReplaceInfo(null); };
  const openReplacement = (s) => {
    if (!canManage) { denyAccess("create replacement tasks"); return; }
    setReplaceInfo({ id: s.id, title: s.title });
    setForm({
      title: s.title ?? "",
      description: s.description ?? "",
      assignedTo: String(s.assignedTo?._id ?? s.assignedTo?.id ?? s.assignedTo ?? ""),
      dueDate: "",
    });
    setFormError("");
    setFormOpen(true);
    setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 50);
  };
  const clearReplacement = () => setReplaceInfo(null);
  const handleCancelForm = () => { setFormOpen(false); resetForm(); };

  const handleSubmit = () => doCreate({});

  const doCreate = async (flags) => {
    if (!canManage) { denyAccess("create schedules"); return; }

    const title = form.title.trim();
    const description = form.description.trim();
    if (title.length < TITLE_MIN || title.length > TITLE_MAX) {
      setFormError(`Title must be ${TITLE_MIN} to ${TITLE_MAX} characters.`);
      return;
    }
    if (description.length > DESCRIPTION_MAX) { setFormError(`Description must be ${DESCRIPTION_MAX} characters or fewer.`); return; }
    if (!form.assignedTo) { setFormError("Please choose who this task is assigned to."); return; }
    if (!form.dueDate) { setFormError("Due date is required."); return; }
    if (form.dueDate < localDateKey(new Date())) { setFormError("Due date cannot be in the past."); return; }

    setSubmitting(true);
    try {
      const created = await api.create({
        title,
        description,
        assignedTo: form.assignedTo,
        // Plain calendar day; the server judges it in the business timezone.
        dueDate: form.dueDate,
        ...flags,
        ...(replaceInfo ? { replacesSchedule: replaceInfo.id } : {}),
      });
      setSchedules((prev) => [normalizeSchedule(created), ...prev]);
      resetForm();
      setFormOpen(false);
      showToast(replaceInfo ? "Replacement task created and linked to the original." : "Schedule created.");
    } catch (err) {
      if (err.status === 403) showErrorDialog("Access Denied", err.message);
      else if (err.needsConfirmation) {
        // possible duplicate and/or a deadline on a holiday or weekend: nothing was created yet
        openConfirm(
          { title: "Please confirm", message: warningText(err.warnings), confirmLabel: "Yes, create it", color: "warning" },
          () => doCreate({ ...flags, ...flagsFor(err.warnings) })
        );
      }
      else setFormError(err.message || "Failed to create schedule.");
    } finally {
      setSubmitting(false);
    }
  };

  // ── excel import ───────────────────────────────────────────────────────────
  // Flow: pick file → parse + validate in the browser → preview dialog →
  // confirm → POST valid rows to /schedules/bulk in chunks.
  const EMPTY_IMPORT = { open: false, fileName: "", rows: [], missingColumns: [], error: "" };
  const [importState, setImportState] = useState(EMPTY_IMPORT);
  const [importParsing, setImportParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [skipDuplicates, setSkipDuplicates] = useState(true);

  const openImport = () => {
    if (!canImport) { denyAccess("import schedules"); return; }
    setImportState({ ...EMPTY_IMPORT, open: true });
  };

  const closeImport = () => {
    if (importing) return; // don't close mid-upload
    setImportState(EMPTY_IMPORT);
    setImportProgress(0);
  };

  const toEntry = ({ data }) => ({
    title: data.title,
    description: data.description,
    assignedTo: data.assignedTo,
    dueDate: data.dueDate, // plain calendar day (YYYY-MM-DD)
  });

  const handleImportFile = async (file) => {
    if (!file) return;
    setImportParsing(true);
    setImportState({ ...EMPTY_IMPORT, open: true, fileName: file.name });
    try {
      const { rows, missingColumns } = await parseScheduleFile(file, assignees, schedules);
      // The server has the final say on every row: people, import scope,
      // duplicates and holidays. Nothing is saved by this check.
      const candidates = rows.filter((r) => !r.errors.length);
      if (candidates.length) {
        const check = await api.bulkDryRun(candidates.map(toEntry));
        (check.rows || []).forEach((sr, i) => {
          const r = candidates[i];
          if (!r) return;
          r.errors.push(...sr.errors);
          r.duplicate = r.duplicate || sr.duplicate;
          r.nonWorking = sr.nonWorking || null;
        });
      }
      setImportState({ open: true, fileName: file.name, rows, missingColumns, error: "" });
    } catch (err) {
      setImportState({ ...EMPTY_IMPORT, open: true, fileName: file.name, error: err.message });
    } finally {
      setImportParsing(false);
    }
  };

  // Rows with errors and duplicates are never imported (FSR-SCH-025).
  const importSummary = useMemo(() => {
    const total = importState.rows.length;
    const invalid = importState.rows.filter((r) => r.errors.length).length;
    const duplicates = importState.rows.filter((r) => !r.errors.length && r.duplicate).length;
    const toImport = importState.rows.filter((r) => !r.errors.length && !r.duplicate).length;
    const nonWorking = importState.rows.filter((r) => !r.errors.length && !r.duplicate && r.nonWorking).length;
    return { total, invalid, duplicates, toImport, nonWorking };
  }, [importState.rows]);

  const confirmImport = () => runImport({});

  // One request, one atomic batch: every valid row is saved together or none is.
  const runImport = async (flags) => {
    if (!canImport) { denyAccess("import schedules"); return; }
    const entries = importState.rows.filter((r) => !r.errors.length && !r.duplicate).map(toEntry);
    if (entries.length === 0) return;

    setImporting(true);
    try {
      const data = await api.bulkCreate(entries, flags);
      // Someone who may import but not manage only sees tasks assigned to them.
      const made = (data.created || []).map(normalizeSchedule).filter(
        (t) => canManage || String(t.assignedTo?._id ?? t.assignedTo?.id ?? t.assignedTo) === myId
      );
      setSchedules((prev) => [...made, ...prev]);
      setImportState(EMPTY_IMPORT);
      showToast(`${data.count ?? entries.length} task${(data.count ?? entries.length) === 1 ? "" : "s"} imported.`);
    } catch (err) {
      if (err.needsConfirmation) {
        openConfirm(
          { title: "Please confirm", message: warningText(err.warnings), confirmLabel: "Yes, import", color: "warning" },
          () => runImport({ ...flags, ...flagsFor(err.warnings) })
        );
      } else {
        // Rejected or failed: nothing at all was saved.
        showErrorDialog(err.status === 403 ? "Access Denied" : "Import not saved", `${err.message}${err.status === 403 ? "" : " Nothing was saved."}`);
      }
    } finally {
      setImporting(false);
      setImportProgress(0);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      await downloadScheduleTemplate(assignees);
    } catch (err) {
      showToast(err.message || "Could not create the template.", "error");
    }
  };

  // ── export (FSR-SCH-024) ───────────────────────────────────────────────────
  const [exportOpen, setExportOpen] = useState(false);
  const [exportForm, setExportForm] = useState({ from: "", to: "", status: "all" });
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  const openExport = () => {
    if (!canExport) { denyAccess("export tasks"); return; }
    setExportError("");
    setExportOpen(true);
  };
  const closeExport = () => { if (!exporting) setExportOpen(false); };
  const handleExportChange = (e) => { setExportError(""); setExportForm((p) => ({ ...p, [e.target.name]: e.target.value })); };

  const handleExport = async () => {
    if (exportForm.from && exportForm.to && exportForm.from > exportForm.to) { setExportError("From date cannot be after the To date."); return; }
    setExporting(true);
    try {
      const qs = new URLSearchParams();
      if (exportForm.from) qs.set("from", exportForm.from);
      if (exportForm.to) qs.set("to", exportForm.to);
      qs.set("status", exportForm.status);
      const res = await fetch(`${API_BASE}/schedules/export?${qs}`, { headers: authHeaders() });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || `Export failed (HTTP ${res.status}).`);
      }
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `schedules_${exportForm.status}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      setExportOpen(false);
      showToast("Export downloaded.");
    } catch (err) {
      setExportError(err.message || "Export failed.");
    } finally {
      setExporting(false);
    }
  };

  // ── business calendar settings (FSR-SCH-031) — Super Admins only ───────────
  const EMPTY_CAL = { timezone: "Africa/Lagos", workingDays: [1, 2, 3, 4, 5], workdayStart: "09:00", workdayEnd: "17:00", reminderLeadMinutes: 30, holidays: [] };
  const [calOpen, setCalOpen] = useState(false);
  const [calForm, setCalForm] = useState(EMPTY_CAL);
  const [calLoading, setCalLoading] = useState(false);
  const [calSaving, setCalSaving] = useState(false);
  const [calError, setCalError] = useState("");
  const [newHoliday, setNewHoliday] = useState({ date: "", name: "" });

  const openCalendar = async () => {
    if (!isSuper) { denyAccess("change the business calendar"); return; }
    setCalError(""); setNewHoliday({ date: "", name: "" }); setCalOpen(true); setCalLoading(true);
    try {
      const c = await api.calendar();
      setCalForm({ ...EMPTY_CAL, ...c });
    } catch (err) {
      setCalError(err.message || "Could not load the calendar.");
    } finally {
      setCalLoading(false);
    }
  };
  const closeCalendar = () => { if (!calSaving) setCalOpen(false); };
  const handleCalChange = (e) => { setCalError(""); setCalForm((p) => ({ ...p, [e.target.name]: e.target.value })); };
  const toggleCalDay = (d) => {
    setCalError("");
    setCalForm((p) => ({ ...p, workingDays: p.workingDays.includes(d) ? p.workingDays.filter((x) => x !== d) : [...p.workingDays, d].sort() }));
  };
  const addHoliday = () => {
    const name = newHoliday.name.trim();
    if (!newHoliday.date || !name) { setCalError("Enter a date and a name for the holiday."); return; }
    if (calForm.holidays.some((h) => h.date === newHoliday.date)) { setCalError("That date is already in the list."); return; }
    setCalError("");
    setCalForm((p) => ({ ...p, holidays: [...p.holidays, { date: newHoliday.date, name }].sort((a, b) => a.date.localeCompare(b.date)) }));
    setNewHoliday({ date: "", name: "" });
  };
  const removeHoliday = (date) => setCalForm((p) => ({ ...p, holidays: p.holidays.filter((h) => h.date !== date) }));
  const saveCalendar = async () => {
    setCalSaving(true);
    try {
      const saved = await api.saveCalendar({ ...calForm, reminderLeadMinutes: Number(calForm.reminderLeadMinutes) });
      if (saved.timezone) setBusinessTimezone(saved.timezone);
      setCalOpen(false);
      showToast("Business calendar saved.");
    } catch (err) {
      setCalError(err.message || "Could not save the calendar.");
    } finally {
      setCalSaving(false);
    }
  };

  // ── completion: submit → approve / send back ──────────────────────────────
  // FSR-SCH-010: the assignee SUBMITS completion (optional note). The task stays
  // Pending, shows "Awaiting approval", and a reviewer decides. Nothing here marks
  // a task Completed except the reviewer's approval (FSR-SCH-012: first one wins).
  const openConfirm = (cfg, action) => {
    completionNoteRef.current = "";
    setCompletionNote("");
    setConfirmError("");
    setConfirmDialog({ ...EMPTY_CONFIRM, open: true, ...cfg });
    confirmDialogAction.current = action;
  };

  const applyUpdated = (updated) =>
    setSchedules((prev) => prev.map((s) => (s.id === updated._id || s.id === updated.id ? normalizeSchedule(updated) : s)));

  const handleActionError = (err, fallback) => {
    if (err.status === 403) showErrorDialog("Access Denied", err.message);
    else if (err.status === 409) {
      // Someone else got there first; their result stands. Reload to show it.
      showToast(err.message || "This task was already updated.", "warning");
      fetchSchedules();
    } else showToast(err.message || fallback, "error");
  };

  const handleSubmitCompletion = (id) => {
    const target = schedules.find((s) => s.id === id);
    openConfirm(
      {
        title: "Submit as completed?",
        message: `Submit "${target?.title ?? "this task"}" for approval? It stays Pending until a Super Admin approves it.`,
        noteLabel: "Completion note (optional)", confirmLabel: "Submit for approval",
      },
      async () => {
        setCompletingId(id);
        try {
          applyUpdated(await api.submitCompletion(id, completionNoteRef.current.trim()));
          showToast("Submitted. Waiting for approval.");
        } catch (err) { handleActionError(err, "Failed to submit completion."); }
        finally { setCompletingId(null); }
      }
    );
  };

  const handleApproveCompletion = (id) => {
    const target = schedules.find((s) => s.id === id);
    openConfirm(
      {
        title: "Approve completion?",
        message: `Mark "${target?.title ?? "this task"}" as Completed? Your name and the time will be recorded, and it cannot be undone. It will stay visible for ${archiveDays} days.`,
        confirmLabel: "Approve",
      },
      async () => {
        setCompletingId(id);
        try {
          applyUpdated(await api.approveCompletion(id));
          showToast("Completion approved.");
        } catch (err) { handleActionError(err, "Failed to approve completion."); }
        finally { setCompletingId(null); }
      }
    );
  };

  const handleSendBack = (id) => {
    const target = schedules.find((s) => s.id === id);
    openConfirm(
      {
        title: "Return for correction?",
        message: `Return "${target?.title ?? "this task"}" to the assignee for correction? It stays Pending and the assignee is notified with your reason.`,
        noteLabel: `Reason (required, ${REASON_MIN}–${NOTE_MAX} characters)`, noteRequired: true, confirmLabel: "Return for correction", color: "warning",
      },
      async () => {
        setCompletingId(id);
        try {
          applyUpdated(await api.rejectCompletion(id, completionNoteRef.current.trim()));
          showToast("Returned to the assignee for correction.");
        } catch (err) { handleActionError(err, "Failed to send back."); }
        finally { setCompletingId(null); }
      }
    );
  };

  const closeConfirmDialog = () => {
    setConfirmDialog(EMPTY_CONFIRM);
    setConfirmError("");
    confirmDialogAction.current = null;
  };

  const submitConfirmDialog = async () => {
    if (confirmDialog.noteRequired) {
      const n = completionNoteRef.current.trim().length;
      if (n < REASON_MIN || n > NOTE_MAX) {
        setConfirmError(`Enter a reason of ${REASON_MIN} to ${NOTE_MAX} characters.`);
        return; // keep the dialog open
      }
    }
    const action = confirmDialogAction.current;
    closeConfirmDialog();
    if (action) await action();
  };

  // ── corrections: edit / reassign a Pending task (FSR-SCH-009) ─────────────
  // An admin proposes the change with a 3–500 character reason. It only takes
  // effect when a DIFFERENT Super Admin approves it.
  const EMPTY_CORR = { title: "", description: "", dueDate: "", assignedTo: "", reason: "" };
  const [corrTarget, setCorrTarget] = useState(null);
  const [corrForm, setCorrForm] = useState(EMPTY_CORR);
  const [corrError, setCorrError] = useState("");
  const [corrFieldErrors, setCorrFieldErrors] = useState({}); // field name -> message (FSR-SCH-032)
  const [corrSubmitting, setCorrSubmitting] = useState(false);

  const openCorrection = (s) => {
    if (!canManage) { denyAccess("correct tasks"); return; }
    setCorrError("");
    setCorrFieldErrors({});
    setCorrTarget(s);
    setCorrForm({
      title: s.title ?? "",
      description: s.description ?? "",
      dueDate: dueKey(s.dueDate),
      assignedTo: String(s.assignedTo?._id ?? s.assignedTo?.id ?? s.assignedTo ?? ""),
      reason: "",
    });
  };
  const closeCorrection = () => { if (!corrSubmitting) { setCorrTarget(null); setCorrError(""); setCorrFieldErrors({}); } };
  const handleCorrChange = (e) => {
    const { name, value } = e.target;
    setCorrError("");
    setCorrFieldErrors((p) => ({ ...p, [name]: undefined }));
    setCorrForm((p) => ({ ...p, [name]: value }));
  };

  const submitCorrection = () => runCorrection({});

  const runCorrection = async (flags) => {
    if (!corrTarget) return;
    const currentAssignee = String(corrTarget.assignedTo?._id ?? corrTarget.assignedTo?.id ?? corrTarget.assignedTo ?? "");
    const currentDue = dueKey(corrTarget.dueDate);

    // Check every field and report each problem next to its field. Nothing is
    // sent while any field is invalid.
    const errors = {};
    const reason = corrForm.reason.trim();
    if (reason.length < REASON_MIN || reason.length > NOTE_MAX) errors.reason = `Give a reason of ${REASON_MIN} to ${NOTE_MAX} characters.`;
    const title = corrForm.title.trim();
    if (title.length < TITLE_MIN || title.length > TITLE_MAX) errors.title = `Title must be ${TITLE_MIN} to ${TITLE_MAX} characters.`;
    const description = corrForm.description.trim();
    if (description.length > DESCRIPTION_MAX) errors.description = `Description must be ${DESCRIPTION_MAX} characters or fewer.`;
    if (!corrForm.dueDate) errors.dueDate = "Due date is required.";
    // A due date that was not changed is not re-checked, so a task that is
    // already past due can still have its other fields edited.
    else if (corrForm.dueDate !== currentDue && corrForm.dueDate < localDateKey(new Date())) errors.dueDate = "Due date cannot be in the past.";
    if (!corrForm.assignedTo) errors.assignedTo = "Choose who this task is assigned to.";

    if (Object.keys(errors).length) { setCorrFieldErrors(errors); setCorrError(""); return; }

    // Send only what actually changed. baseVersion is the task version this
    // dialog was opened on, so the server can refuse the change if someone
    // else saved the task in the meantime (FSR-SCH-035).
    const payload = { reason, baseVersion: corrTarget.version };
    if (title !== corrTarget.title) payload.title = title;
    if (description !== (corrTarget.description ?? "")) payload.description = description;
    if (corrForm.dueDate !== currentDue) payload.dueDate = corrForm.dueDate;
    if (corrForm.assignedTo !== currentAssignee) payload.assignedTo = corrForm.assignedTo; // a reassignment
    if (Object.keys(payload).length === 1) { setCorrFieldErrors({}); setCorrError("Change at least one field or pick a different person."); return; }

    setCorrSubmitting(true);
    try {
      const created = await api.proposeCorrection(corrTarget.id, { ...payload, ...flags });
      setCorrections((prev) => [created, ...prev]);
      setCorrTarget(null);
      setCorrFieldErrors({});
      showToast("Correction sent for approval. The task is unchanged until it is approved.");
    } catch (err) {
      if (err.status === 403) showErrorDialog("Access Denied", err.message);
      else if (err.status === 409 && err.conflict) {
        // the task changed after it was opened: nothing was saved, reload the latest values
        setCorrTarget(null);
        setCorrFieldErrors({});
        showErrorDialog("Task was changed", err.message);
        fetchSchedules();
      }
      else if (err.needsConfirmation) {
        openConfirm(
          { title: "Please confirm", message: warningText(err.warnings), confirmLabel: "Yes, send it", color: "warning" },
          () => runCorrection({ ...flags, ...flagsFor(err.warnings) })
        );
      }
      else if (err.errors) { setCorrFieldErrors(err.errors); setCorrError(""); } // server-side field messages
      else setCorrError(err.message || "Failed to send the correction.");
    } finally {
      setCorrSubmitting(false);
    }
  };


  const pendingCorrectionFor = (scheduleId) =>
    corrections.find((c) => String(c.schedule?._id ?? c.schedule) === String(scheduleId)) ?? null;

  // Super Admins only, and never your own proposal (the server enforces both).
  const canDecideCorrection = (c) => isSuper && String(c.proposedBy?._id ?? c.proposedBy) !== myId;

  const handleApproveCorrection = (c) => {
    const sid = String(c.schedule?._id ?? c.schedule);
    openConfirm(
      {
        title: "Approve this correction?",
        message: `Apply the proposed change to "${c.schedule?.title ?? "this task"}"? The assignee(s) will be notified. It is checked again against the task as it is now.`,
        confirmLabel: "Approve change",
      },
      async () => {
        try {
          const { schedule } = await api.approveCorrection(sid, c._id);
          applyUpdated(schedule);
          setCorrections((prev) => prev.filter((x) => x._id !== c._id));
          showToast("Correction approved and applied.");
        } catch (err) {
          if (err.status === 409) {
            // stale or already decided: the task was left unchanged
            setCorrections((prev) => prev.filter((x) => x._id !== c._id));
            showErrorDialog("Not applied", err.message);
            fetchSchedules();
          } else handleActionError(err, "Failed to approve the correction.");
        }
      }
    );
  };

  const handleRejectCorrection = (c) => {
    const sid = String(c.schedule?._id ?? c.schedule);
    openConfirm(
      {
        title: "Reject this correction?",
        message: `The task "${c.schedule?.title ?? ""}" stays exactly as it is.`,
        noteLabel: "Note (optional)", confirmLabel: "Reject", color: "error",
      },
      async () => {
        try {
          await api.rejectCorrection(sid, c._id, completionNoteRef.current.trim());
          setCorrections((prev) => prev.filter((x) => x._id !== c._id));
          showToast("Correction rejected. The task is unchanged.");
        } catch (err) { handleActionError(err, "Failed to reject the correction."); }
      }
    );
  };

  // ── cancellation (FSR-SCH-014) ────────────────────────────────────────────
  // A Super Admin asks, with a 3–500 character reason and a confirmation. Nothing
  // changes until a DIFFERENT Super Admin approves; the task stays Pending.
  const pendingCancellationFor = (scheduleId) =>
    cancellations.find((c) => String(c.schedule?._id ?? c.schedule) === String(scheduleId)) ?? null;
  const canDecideCancellation = (c) => isSuper && String(c.requestedBy?._id ?? c.requestedBy) !== myId;

  const handleRequestCancellation = (id) => {
    if (!isSuper) { showErrorDialog("Access Denied", "Only a Super Admin can request a cancellation."); return; }
    const target = schedules.find((s) => s.id === id);
    openConfirm(
      {
        title: "Request cancellation?",
        message: `Ask to cancel "${target?.title ?? "this task"}"? The task stays Pending until a different Super Admin approves. Any submission already made is kept, and the assigned person is told once it is cancelled.`,
        noteLabel: `Reason (required, ${REASON_MIN}–${NOTE_MAX} characters)`, noteRequired: true, confirmLabel: "Request cancellation", color: "error",
      },
      async () => {
        try {
          const created = await api.requestCancellation(id, completionNoteRef.current.trim());
          setCancellations((prev) => [{ ...created, schedule: { _id: id, title: target?.title }, requestedBy: { _id: myId, firstName: me?.firstName, surname: me?.surname } }, ...prev]);
          showToast("Cancellation requested. The task stays Pending until another Super Admin approves.");
        } catch (err) {
          if (err.status === 409) { showErrorDialog("Not requested", err.message); fetchSchedules(); }
          else handleActionError(err, "Failed to request the cancellation.");
        }
      }
    );
  };

  const handleApproveCancellation = (c) => {
    const sid = String(c.schedule?._id ?? c.schedule);
    openConfirm(
      {
        title: "Approve cancellation?",
        message: `Cancel "${c.schedule?.title ?? "this task"}"? This is final: a Cancelled task cannot be reopened. Any submission is kept, and the assigned person is notified.`,
        confirmLabel: "Cancel the task", color: "error",
      },
      async () => {
        try {
          const { schedule } = await api.approveCancellation(sid, c._id);
          applyUpdated(schedule);
          setCancellations((prev) => prev.filter((x) => x._id !== c._id));
          showToast("Task cancelled.");
        } catch (err) {
          if (err.status === 409) {
            setCancellations((prev) => prev.filter((x) => x._id !== c._id));
            showErrorDialog("Not cancelled", err.message);
            fetchSchedules();
          } else handleActionError(err, "Failed to approve the cancellation.");
        }
      }
    );
  };

  const handleRejectCancellation = (c) => {
    const sid = String(c.schedule?._id ?? c.schedule);
    openConfirm(
      {
        title: "Reject cancellation request?",
        message: `The task "${c.schedule?.title ?? ""}" stays Pending, exactly as it is.`,
        noteLabel: "Note (optional)", confirmLabel: "Reject", color: "error",
      },
      async () => {
        try {
          await api.rejectCancellation(sid, c._id, completionNoteRef.current.trim());
          setCancellations((prev) => prev.filter((x) => x._id !== c._id));
          showToast("Cancellation request rejected. The task is unchanged.");
        } catch (err) { handleActionError(err, "Failed to reject the cancellation request."); }
      }
    );
  };

  // ── task history (FSR-SCH-016) ────────────────────────────────────────────
  const EMPTY_HISTORY = { open: false, loading: false, error: "", title: "", events: [], deadlineHistory: [], corrections: [] };
  const [historyState, setHistoryState] = useState(EMPTY_HISTORY);
  const openHistory = async (s) => {
    setHistoryState({ ...EMPTY_HISTORY, open: true, loading: true, title: s.title });
    try {
      const data = await api.history(s.id);
      setHistoryState({ ...EMPTY_HISTORY, open: true, title: s.title, events: data.events ?? [], deadlineHistory: data.deadlineHistory ?? [], corrections: data.corrections ?? [] });
    } catch (err) {
      setHistoryState({ ...EMPTY_HISTORY, open: true, title: s.title, error: err.message || "Could not load the history." });
    }
  };
  const closeHistory = () => setHistoryState(EMPTY_HISTORY);

  return {
    // data
    visible, filtered, paged, counts, tabCounts, assignees, loading, loadError, fetchSchedules,
    // filters
    search, setSearch, activeTab, setActiveTab, clearFilters, hasFilters,
    assigneeFilter, setAssigneeFilter, assigneeOptions, dueFrom, setDueFrom, dueTo, setDueTo, dueRangeInvalid,
    // paging
    page: safePage, setPage, pageSize, setPageSize, pageCount, rangeStart, rangeEnd,
    // form
    formOpen, setFormOpen, form, formError, submitting,
    handleChange, handleSubmit, handleCancelForm,
    // excel import
    importState, importParsing, importing, importProgress, importSummary,
    skipDuplicates, setSkipDuplicates,
    canImport, openImport, closeImport, handleImportFile, confirmImport, handleDownloadTemplate,
    // export
    canExport, exportOpen, exportForm, exporting, exportError, openExport, closeExport, handleExportChange, handleExport,
    // business calendar (Super Admin)
    isSuper, calOpen, calForm, calLoading, calSaving, calError, newHoliday, setNewHoliday,
    openCalendar, closeCalendar, handleCalChange, toggleCalDay, addHoliday, removeHoliday, saveCalendar,
    // completion (submit → approve / send back)
    handleSubmitCompletion, handleApproveCompletion, handleSendBack, completingId,
    completionNote, handleNoteChange,
    confirmDialog, closeConfirmDialog, submitConfirmDialog, confirmError,
    // cancellation (request → second Super Admin approves)
    cancellations, pendingCancellationFor, canDecideCancellation,
    handleRequestCancellation, handleApproveCancellation, handleRejectCancellation,
    // task history + replacements of Completed/Cancelled tasks
    historyState, openHistory, closeHistory,
    replaceInfo, openReplacement, clearReplacement,
    // corrections (edit / reassign a Pending task)
    corrections, pendingCorrectionFor, canDecideCorrection,
    handleApproveCorrection, handleRejectCorrection,
    corrTarget, corrForm, corrError, corrFieldErrors, corrSubmitting,
    openCorrection, closeCorrection, handleCorrChange, submitCorrection,
    // feedback
    toast, closeToast, errorDialog, closeErrorDialog,
    // permissions + meta
    canManage, canReview, canConfigure, archiveDays: archiveDaysState, changeArchiveDays, myId, now, focusId,
  };
};