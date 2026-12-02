import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { getToken, getCurrentUser, isAdminOrSuper, isSuperAdmin } from "../../utils/auth";
import { parseScheduleFile, downloadScheduleTemplate } from "./schedule.excel";
import { localDateKey, setBusinessTimezone } from "../../utils/businessDate";

const API_BASE = process.env.REACT_APP_API_BASE || "http://localhost:5000";

/* =========================================================================
   ██████  BACKEND INTEGRATION GUIDE — SCHEDULE PAGE  ██████

   STATUS: CONNECTED TO THE BACKEND (routes/schedule.js, models/Schedule.js).
   NOTE: this guide is the ORIGINAL contract. Where it conflicts with the
   Schedule FSR (SCH-001…012), the FSR wins. Changes since: completion is now
   submit → approve (PATCH /:id/submit-completion, /approve-completion,
   /reject-completion; there is no direct /complete), staff can read their own
   tasks, and Pending tasks are corrected via /:id/corrections (needs approval
   by a different Super Admin). Limits are title 3–100, text 500.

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
export const COMPLETED_RETENTION_DAYS = 21;
const DAY_MS = 24 * 60 * 60 * 1000;

// FSR-SCH-006: stored states are Pending, Completed and Cancelled. "Overdue" is a
// filter over Pending tasks (derived from the deadline), not a state of its own.
export const STATUS_TABS = ["all", "pending", "overdue", "completed", "cancelled"];

// Rows per request when bulk-importing (backend accepts up to 200 per call).
const IMPORT_CHUNK = 200;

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
  s.completedAt ? new Date(new Date(s.completedAt).getTime() + COMPLETED_RETENTION_DAYS * DAY_MS) : null;

// Whole days left before auto-removal (min 0). null for pending items.
export const daysUntilRemoval = (s, now = new Date()) => {
  const r = removalDate(s);
  if (!r) return null;
  return Math.max(0, Math.ceil((r.getTime() - now.getTime()) / DAY_MS));
};

// Defence-in-depth only — the BACKEND must already exclude these rows.
// Pending always shown; completed shown until completedAt + 21 days.
export const isVisible = (s, now = new Date()) => {
  if (s.status === "pending") return true;
  const from = s.status === "cancelled" ? s.cancelledAt : s.completedAt;
  if (!from) return true;
  return new Date(from).getTime() + COMPLETED_RETENTION_DAYS * DAY_MS > now.getTime();
};

// Colours keyed by display state, mirroring statusStyles in reports.logic.
export const statusStyles = (state, colors) => {
  if (state === "completed") return { bg: colors.greenAccent[700], text: colors.greenAccent[300], border: colors.greenAccent[600] };
  if (state === "cancelled") return { bg: colors.grey[800], text: colors.grey[300], border: colors.grey[600] };
  if (state === "awaiting") return { bg: colors.blueAccent[700], text: colors.blueAccent[200], border: colors.blueAccent[400] };
  if (state === "overdue") return { bg: colors.redAccent[700], text: colors.redAccent[300], border: colors.redAccent[500] };
  return { bg: colors.blueAccent[700], text: colors.blueAccent[200], border: colors.blueAccent[500] };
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

// Pending first (soonest due first), then completed (most recent first).
const sortSchedules = (list) =>
  [...list].sort((a, b) => {
    if (a.status !== b.status) return a.status === "pending" ? -1 : b.status === "pending" ? 1 : a.status === "completed" ? -1 : 1;
    if (a.status === "pending") return new Date(a.dueDate) - new Date(b.dueDate);
    return new Date(b.completedAt ?? b.cancelledAt ?? 0) - new Date(a.completedAt ?? a.cancelledAt ?? 0);
  });

/* =========================================================================
   API LAYER — real calls documented in the guide above.
   ========================================================================= */

const apiFetch = async (path, options = {}) => {
  const res = await fetch(`${API_BASE}${path}`, { headers: authHeaders(), ...options });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `Request failed (HTTP ${res.status}).`);
    err.status = res.status;
    err.errors = data.errors || null; // field-level messages, when the server sends them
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
  bulkCreate(items) {
    // POST /schedules/bulk { items: [{ title, description, assignedTo, dueDate }] }
    return apiFetch("/schedules/bulk", { method: "POST", body: JSON.stringify({ items }) });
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
    return apiFetch(`/schedules/${id}/approve-completion`, { method: "PATCH", body: JSON.stringify({}) });
  },
  rejectCompletion(id, reason) {
    return apiFetch(`/schedules/${id}/reject-completion`, { method: "PATCH", body: JSON.stringify({ reason: reason || "" }) });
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
  const canImport = isSuperAdmin(); // Excel import: superadmin only
  const isSuper = isSuperAdmin();
  const me = getCurrentUser();
  const myId = String(me?.id ?? me?._id ?? "");
  const [canReview, setCanReview] = useState(false); // Super Admins only (from the server)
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
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const [toast, setToast] = useState({ open: false, message: "", severity: "success" });

  const [errorDialog, setErrorDialog] = useState({ open: false, title: "", message: "" });
  const closeErrorDialog = () => setErrorDialog({ open: false, title: "", message: "" });
  const showErrorDialog = (title, message) => setErrorDialog({ open: true, title, message });

  // noteLabel: when set, the dialog shows a text box (the completion note, or a reason).
  const EMPTY_CONFIRM = { open: false, title: "", message: "", noteLabel: "", confirmLabel: "Confirm", color: "success" };
  const [confirmDialog, setConfirmDialog] = useState(EMPTY_CONFIRM);
  const confirmDialogAction = useRef(null);
  const [completingId, setCompletingId] = useState(null);
  const [completionNote, setCompletionNote] = useState("");
  const completionNoteRef = useRef("");
  const handleNoteChange = (e) => {
    const v = e.target.value.slice(0, NOTE_MAX);
    completionNoteRef.current = v;
    setCompletionNote(v);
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
      const [list, users, cfg, proposed] = await Promise.all([
        api.list(),
        // Assignee list failing must not block viewing schedules. Admins only.
        canManage ? api.assignees().catch(() => []) : Promise.resolve([]),
        api.config().catch(() => null),
        canManage ? api.corrections().catch(() => []) : Promise.resolve([]),
      ]);
      if (cfg?.timezone) setBusinessTimezone(cfg.timezone);
      setCanReview(!!cfg?.canReview);
      setSchedules(list.map(normalizeSchedule));
      setAssignees(users.map(normalizeUser));
      setCorrections(proposed);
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
    const reveal = () => {
      setFocusId(taskParam);
      setTimeout(() => document.getElementById(`task-${taskParam}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
    };
    if (known) { reveal(); return; }
    api.get(taskParam)
      .then((t) => { setSchedules((prev) => [normalizeSchedule(t), ...prev.filter((s) => s.id !== taskParam)]); reveal(); })
      .catch((err) => showErrorDialog(err.status === 403 ? "Access Denied" : "Task unavailable", err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, taskParam]);

  // ── derived data ───────────────────────────────────────────────────────────
  const visible = useMemo(() => sortSchedules(schedules.filter((s) => isVisible(s, now))), [schedules, now]);

  const counts = useMemo(() => ({
    all: visible.length,
    pending: visible.filter((s) => s.status === "pending").length, // includes overdue (a subset of pending)
    overdue: visible.filter((s) => isOverdue(s, now)).length,
    completed: visible.filter((s) => s.status === "completed").length,
    cancelled: visible.filter((s) => s.status === "cancelled").length,
  }), [visible, now]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visible.filter((s) => {
      const matchSearch =
        !q ||
        s.title?.toLowerCase().includes(q) ||
        s.description?.toLowerCase().includes(q) ||
        fullName(s.assignedTo).toLowerCase().includes(q) ||
        fullName(s.createdBy).toLowerCase().includes(q);
      const matchTab =
        activeTab === "all" ||
        (activeTab === "overdue" ? isOverdue(s, now) : s.status === activeTab);
      return matchSearch && matchTab;
    });
  }, [visible, search, activeTab, now]);

  const clearFilters = () => { setSearch(""); setActiveTab("all"); };

  // ── create form ────────────────────────────────────────────────────────────
  const handleChange = (e) => {
    setFormError("");
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const resetForm = () => { setForm(EMPTY_FORM); setFormError(""); };
  const handleCancelForm = () => { setFormOpen(false); resetForm(); };

  const handleSubmit = async () => {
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
      });
      setSchedules((prev) => [normalizeSchedule(created), ...prev]);
      resetForm();
      setFormOpen(false);
      showToast("Schedule created.");
    } catch (err) {
      if (err.status === 403) showErrorDialog("Access Denied", err.message);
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

  const handleImportFile = async (file) => {
    if (!file) return;
    setImportParsing(true);
    setImportState({ ...EMPTY_IMPORT, open: true, fileName: file.name });
    try {
      const { rows, missingColumns } = await parseScheduleFile(file, assignees, schedules);
      setImportState({ open: true, fileName: file.name, rows, missingColumns, error: "" });
    } catch (err) {
      setImportState({ ...EMPTY_IMPORT, open: true, fileName: file.name, error: err.message });
    } finally {
      setImportParsing(false);
    }
  };

  const importSummary = useMemo(() => {
    const total = importState.rows.length;
    const invalid = importState.rows.filter((r) => r.errors.length).length;
    const duplicates = importState.rows.filter((r) => !r.errors.length && r.duplicate).length;
    const toImport = importState.rows.filter(
      (r) => !r.errors.length && !(skipDuplicates && r.duplicate)
    ).length;
    return { total, invalid, duplicates, toImport };
  }, [importState.rows, skipDuplicates]);

  const confirmImport = async () => {
    if (!canManage) { denyAccess("import schedules"); return; }
    const entries = importState.rows
      .filter((r) => !r.errors.length && !(skipDuplicates && r.duplicate))
      .map(({ data }) => ({
        title: data.title,
        description: data.description,
        assignedTo: data.assignedTo,
        dueDate: data.dueDate, // plain calendar day (YYYY-MM-DD)
      }));
    if (entries.length === 0) return;

    setImporting(true);
    setImportProgress(0);
    const created = [];
    try {
      for (let i = 0; i < entries.length; i += IMPORT_CHUNK) {
        const chunk = entries.slice(i, i + IMPORT_CHUNK);
        const data = await api.bulkCreate(chunk);
        created.push(...(data.created || []).map(normalizeSchedule));
        setImportProgress(Math.round(((i + chunk.length) / entries.length) * 100));
      }
      setSchedules((prev) => [...created, ...prev]);
      setImportState(EMPTY_IMPORT);
      showToast(`${created.length} task${created.length === 1 ? "" : "s"} imported.`);
    } catch (err) {
      // Earlier chunks may already be saved — show them and say so.
      if (created.length) setSchedules((prev) => [...created, ...prev]);
      setImportState(EMPTY_IMPORT);
      showErrorDialog(
        err.status === 403 ? "Access Denied" : "Import stopped",
        `${err.message}${created.length ? ` ${created.length} of ${entries.length} tasks were saved before the error. Re-importing the same file will skip those (duplicates are detected).` : " Nothing was saved."}`
      );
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

  // ── completion: submit → approve / send back ──────────────────────────────
  // FSR-SCH-010: the assignee SUBMITS completion (optional note). The task stays
  // Pending, shows "Awaiting approval", and a reviewer decides. Nothing here marks
  // a task Completed except the reviewer's approval (FSR-SCH-012: first one wins).
  const openConfirm = (cfg, action) => {
    completionNoteRef.current = "";
    setCompletionNote("");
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
        message: `Mark "${target?.title ?? "this task"}" as Completed? Your name and the time will be recorded, and it cannot be undone. It will stay visible for ${COMPLETED_RETENTION_DAYS} days.`,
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
        title: "Send back?",
        message: `Return "${target?.title ?? "this task"}" to the assignee? It goes back to plain Pending.`,
        noteLabel: "Reason (optional)", confirmLabel: "Send back", color: "warning",
      },
      async () => {
        setCompletingId(id);
        try {
          applyUpdated(await api.rejectCompletion(id, completionNoteRef.current.trim()));
          showToast("Sent back to the assignee.");
        } catch (err) { handleActionError(err, "Failed to send back."); }
        finally { setCompletingId(null); }
      }
    );
  };

  const closeConfirmDialog = () => {
    setConfirmDialog(EMPTY_CONFIRM);
    confirmDialogAction.current = null;
  };

  const submitConfirmDialog = async () => {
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

  const submitCorrection = async () => {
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

    // Send only what actually changed.
    const payload = { reason };
    if (title !== corrTarget.title) payload.title = title;
    if (description !== (corrTarget.description ?? "")) payload.description = description;
    if (corrForm.dueDate !== currentDue) payload.dueDate = corrForm.dueDate;
    if (corrForm.assignedTo !== currentAssignee) payload.assignedTo = corrForm.assignedTo; // a reassignment
    if (Object.keys(payload).length === 1) { setCorrFieldErrors({}); setCorrError("Change at least one field or pick a different person."); return; }

    setCorrSubmitting(true);
    try {
      const created = await api.proposeCorrection(corrTarget.id, payload);
      setCorrections((prev) => [created, ...prev]);
      setCorrTarget(null);
      setCorrFieldErrors({});
      showToast("Correction sent for approval. The task is unchanged until it is approved.");
    } catch (err) {
      if (err.status === 403) showErrorDialog("Access Denied", err.message);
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

  return {
    // data
    visible, filtered, counts, assignees, loading, loadError, fetchSchedules,
    // filters
    search, setSearch, activeTab, setActiveTab, clearFilters,
    // form
    formOpen, setFormOpen, form, formError, submitting,
    handleChange, handleSubmit, handleCancelForm,
    // excel import
    importState, importParsing, importing, importProgress, importSummary,
    skipDuplicates, setSkipDuplicates,
    canImport, openImport, closeImport, handleImportFile, confirmImport, handleDownloadTemplate,
    // completion (submit → approve / send back)
    handleSubmitCompletion, handleApproveCompletion, handleSendBack, completingId,
    completionNote, handleNoteChange,
    confirmDialog, closeConfirmDialog, submitConfirmDialog,
    // corrections (edit / reassign a Pending task)
    corrections, pendingCorrectionFor, canDecideCorrection,
    handleApproveCorrection, handleRejectCorrection,
    corrTarget, corrForm, corrError, corrFieldErrors, corrSubmitting,
    openCorrection, closeCorrection, handleCorrChange, submitCorrection,
    // feedback
    toast, closeToast, errorDialog, closeErrorDialog,
    // permissions + meta
    canManage, isSuper, canReview, myId, now, focusId,
  };
};