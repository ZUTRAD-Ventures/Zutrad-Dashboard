// LOCAL TESTING ONLY: does nothing unless REACT_APP_REPORTS_MOCK=true in dev.
// Kept as the FIRST import so the fake session exists before anything reads it.
import "./reports.preview";
import { useState, useEffect, useRef } from "react";
import { getCurrentUser, getToken, hasPermission, isAdminOrSuper, isSuperAdmin } from "../../utils/auth";
import { notifyReportsChanged } from "../../utils/eventbus";

const API_BASE = process.env.REACT_APP_API_BASE || "http://localhost:5000";

const authHeaders = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${getToken()}`,
});

// Auth header WITHOUT Content-Type — used for FormData (file upload) requests.
// WHY: when the body is a FormData, the browser must generate the
// "multipart/form-data; boundary=..." header itself. If we set Content-Type
// manually the boundary is lost and the server (multer) rejects the request.
const authBearer = () => ({
  Authorization: `Bearer ${getToken()}`,
});

// Safely parse a fetch Response as JSON.
// WHY: if the server crashes or a proxy returns an HTML error page, calling
// res.json() throws "unexpected character at line 1" and hides the real error.
// This returns {} instead, so callers can always read `data.message` safely.
const safeJson = async (res) => {
  try {
    return await res.json();
  } catch {
    return {};
  }
};

// Client-side upload limits (FSR-REP-003). These give instant feedback before
// the upload; the SERVER enforces the same limits and also verifies file
// content and scans for malware.
export const MAX_FILES = 10;
export const MAX_FILE_SIZE_MB = 100;
export const MAX_TOTAL_SIZE_MB = 250;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
const MAX_TOTAL_SIZE_BYTES = MAX_TOTAL_SIZE_MB * 1024 * 1024;
export const ALLOWED_EXTENSIONS = [".pdf", ".png", ".jpg", ".jpeg", ".docx", ".xlsx"];
export const ALLOWED_FORMATS_TEXT = "PDF, PNG, JPEG, DOCX or XLSX";
export const REF_MAX_LENGTH = 100;

/* =========================================================================
   CONFIG
   ========================================================================= */

export const formatFileSize = (bytes = 0) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

// Real logged-in user/role, read from localStorage (set by useLogin.js on
// successful login).
export const CURRENT_USER = getCurrentUser();
export const CURRENT_ROLE = CURRENT_USER?.role ?? null;

// "archived" is a read-only view; archived reports are never part of the other
// tabs or their totals (FSR-REP-007).
export const STATUS_TABS = ["all", "pending", "approved", "rejected", "withdrawn", "archived"];
export const REASON_MAX_LENGTH = 1000;
const EMPTY_SUMMARY = { all: 0, pending: 0, approved: 0, rejected: 0, withdrawn: 0, archived: 0 };

// Optional reference numbers on the form, in display order.
export const REF_FIELDS = [
  { name: "lineNumber", label: "Line Number" },
  { name: "invoiceNumber", label: "Invoice Number" },
  { name: "poNumber", label: "PO Number" },
  { name: "waybillNumber", label: "Waybill Number" },
];

const EMPTY_FORM = { reportDetails: "", clientId: "", lineNumber: "", invoiceNumber: "", poNumber: "", waybillNumber: "" };

const currentUserId = () => {
  const u = getCurrentUser();
  return u?._id ?? u?.id ?? null;
};

/* =========================================================================
   STATUS STYLING HELPERS — colors/icons keyed by report status.
   ========================================================================= */

// Reports per request; must not exceed the server's MAX_PAGE_SIZE (200).
const PAGE_SIZE = 50;

// Chip text colours were chosen so text on its chip background is at least 4.5:1
// (WCAG 2.2 AA); the status is also always spelled out in words, never colour alone.
export const statusStyles = (status, colors) => {
  if (status === "approved") return { bg: colors.greenAccent[800], text: colors.greenAccent[200], border: colors.greenAccent[600] };
  if (status === "rejected") return { bg: colors.redAccent[700], text: colors.redAccent[200], border: colors.redAccent[500] };
  if (status === "withdrawn") return { bg: colors.grey[700], text: colors.grey[200], border: colors.grey[500] };
  if (status === "archived") return { bg: colors.grey[800], text: colors.grey[300], border: colors.grey[600] };
  return { bg: colors.blueAccent[700], text: colors.blueAccent[200], border: colors.blueAccent[500] };
};

export const getStatusIcon = (status, iconMap) => {
  if (status === "approved") return iconMap.approved;
  if (status === "rejected") return iconMap.rejected;
  if (status === "withdrawn") return iconMap.withdrawn ?? iconMap.rejected;
  return iconMap.pending;
};

export const getTabColor = (tab, colors) => {
  if (tab === "pending") return colors.blueAccent[400];
  if (tab === "approved") return colors.greenAccent[400];
  if (tab === "rejected") return colors.redAccent[400];
  if (tab === "withdrawn") return colors.grey[300];
  if (tab === "archived") return colors.grey[500];
  return colors.grey[300];
};

/* =========================================================================
   NORMALIZATION — Mongo gives us `_id`; the UI (and CSV export) expect
   `id`. Without this, every report.id reference in ReportsPage.jsx
   (card key, delete/approve/reject handlers) is undefined.
   ========================================================================= */

const normalizeReport = (r) => ({ ...r, id: r._id ?? r.id });

// Same normalization for clients, so the create-report form's clientId
// dropdown submits a real Mongo _id instead of an array index — sending
// a numeric index caused "Cast to ObjectId failed" errors on the backend
// (see resolveClientReference in reports.js), since mock data used
// small numeric ids (1, 2, 3…) that don't correspond to real documents.
const normalizeClient = (c) => ({ ...c, id: c._id ?? c.id });

/* =========================================================================
   MAIN HOOK
   ========================================================================= */

export const useReportsPage = () => {
  // ── permission flags ───────────────────────────────────────────────────────
  // canViewReports: explicit "reports" page permission (FSR-REP-001)
  // canCreateReport: explicit "reportSubmit" permission (FSR-REP-002)
  // canApproveRole / canModerate: Super Admin only (approve and reject)
  // canExport: administrator or superadmin, or staff a Super Admin granted "reportExport" (FSR-REP-011)
  // canDelete: superadmin only (archive and the two-person deletion)
  // canDownload: anyone who can open the Report module (FSR-REP-009); the
  //   server still limits it to reports in the caller's own scope.
  // The server re-checks all of these; they only decide what the UI offers.
  const canViewReports = hasPermission("reports");
  const canCreateReport = hasPermission("reports") || hasPermission("reportSubmit");
  const canApproveRole = isSuperAdmin();
  const canModerate = isSuperAdmin();
  const canExport = isAdminOrSuper() || hasPermission("reportExport");
  const canDelete = isSuperAdmin();
  const canDownload = canViewReports;

  // ---- raw state ----------------------------------------------------------
  const [reports, setReports] = useState([]);
  const [clients, setClients] = useState([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  // The list is loaded one page at a time (NFSR-REP-005).
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const [toast, setToast] = useState({ open: false, message: "", severity: "success" });

  // ── error / access-denied dialog ──────────────────────────────────────────
  // Same pattern as Client Machines: controls stay visible to everyone,
  // opening/submitting when unauthorized pops this dialog.
  const [errorDialog, setErrorDialog] = useState({ open: false, title: "", message: "" });
  const closeErrorDialog = () => setErrorDialog({ open: false, title: "", message: "" });
  const showErrorDialog = (title, message) => setErrorDialog({ open: true, title, message });

  const openFormIfAuthorised = () => {
    if (!canCreateReport) {
      showErrorDialog(
        "Access Denied",
        "You don't have permission to submit reports. Ask an administrator to grant you report submission access."
      );
      return;
    }
    setFormOpen(true);
    loadClients(); // refresh so the Client dropdown is never stale or empty
  };

  // rejection dialog
  const [rejectDialog, setRejectDialog] = useState({ open: false, reportId: null, version: null, reason: "", error: "" });
  const [confirmDialog, setConfirmDialog] = useState({ open: false, title: "", message: "" });
  const confirmDialogAction = useRef(null);

  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Real File objects chosen via <input type="file">.
  // We store the File objects themselves (not just names) because FormData
  // needs them at submit time to send the actual bytes to the server.
  const [attachments, setAttachments] = useState([]);

  // ---- download confirmation dialog ----------------------------------------
  // `file` is one entry from report.attachments: { name, storedName }
  const [downloadDialog, setDownloadDialog] = useState({ open: false, file: null, reportId: null });
  const closeDownloadDialog = () => setDownloadDialog({ open: false, file: null, reportId: null });

  // ---- toast helpers -------------------------------------------------------
  const showToast = (message, severity = "success") =>
    setToast({ open: true, message, severity });

  const closeToast = () => setToast((t) => ({ ...t, open: false }));

  // Loads the client list for the Client dropdowns. Kept separate from
  // fetchReports so a /clients failure is surfaced instead of silently
  // leaving the dropdown empty, and so it can be retried when the form opens.
  const [clientsError, setClientsError] = useState("");
  const loadClients = async () => {
    try {
      const res = await fetch(`${API_BASE}/clients`, { headers: authHeaders() });
      if (!res.ok) {
        const body = await safeJson(res);
        throw new Error(
          body.message ||
            (res.status === 403
              ? "You don't have permission to view the client list."
              : `Failed to load clients (HTTP ${res.status}).`)
        );
      }
      const data = await res.json();
      setClients(data.map(normalizeClient));
      setClientsError("");
    } catch (err) {
      setClientsError(err.message);
      showToast(err.message, "error");
    }
  };

  // ---- fetch ------------------------------------------------------------------
  // The server filters by status and search text inside the caller's own record
  // scope, and returns the matching totals, so nothing out of scope reaches the
  // browser. `latest` drops answers that arrive after a newer request.
  const latest = useRef(0);
  const fetchReports = async ({ first = false } = {}) => {
    const ticket = ++latest.current;
    if (first) setLoading(true);
    setLoadError("");
    try {
      const params = new URLSearchParams();
      if (activeTab !== "all") params.set("status", activeTab);
      if (search.trim()) params.set("q", search.trim());
      params.set("page", "1");
      params.set("limit", String(PAGE_SIZE));
      const summaryParams = new URLSearchParams();
      if (search.trim()) summaryParams.set("q", search.trim());
      const [reportsRes, summaryRes] = await Promise.all([
        fetch(`${API_BASE}/reports?${params}`, { headers: authHeaders() }),
        fetch(`${API_BASE}/reports/summary?${summaryParams}`, { headers: authHeaders() }),
      ]);
      if (first) loadClients(); // independent of the reports request; reports its own errors
      if (ticket !== latest.current) return;

      if (reportsRes.status === 403) throw new Error("You do not have access to the Report module.");
      if (!reportsRes.ok) throw new Error((await safeJson(reportsRes)).message || "Failed to load reports.");
      const firstPage = await reportsRes.json();
      setReports(firstPage.map(normalizeReport));
      setPage(1);
      // A full page means there may be more; an exactly-full last page just
      // shows a button that loads nothing and disappears.
      setHasMore(firstPage.length === PAGE_SIZE);
      setSummary(summaryRes.ok ? await summaryRes.json() : EMPTY_SUMMARY);

    } catch (err) {
      if (ticket !== latest.current) return;
      setLoadError(err.message);
      showToast(err.message, "error");
    } finally {
      if (ticket === latest.current) setLoading(false);
    }
  };

  // Appends the next page of the same search and filter.
  const loadMore = async () => {
    if (loadingMore || !hasMore) return;
    const ticket = latest.current; // a newer search or filter change makes this answer stale
    setLoadingMore(true);
    try {
      const params = new URLSearchParams();
      if (activeTab !== "all") params.set("status", activeTab);
      if (search.trim()) params.set("q", search.trim());
      params.set("page", String(page + 1));
      params.set("limit", String(PAGE_SIZE));
      const res = await fetch(`${API_BASE}/reports?${params}`, { headers: authHeaders() });
      if (ticket !== latest.current) return;
      if (!res.ok) throw new Error((await safeJson(res)).message || "Failed to load more reports.");
      const next = (await res.json()).map(normalizeReport);
      // de-duplicate by id in case a report moved between pages while the list was open
      setReports((prev) => [...prev, ...next.filter((n) => !prev.some((p) => p.id === n.id))]);
      setPage(page + 1);
      setHasMore(next.length === PAGE_SIZE);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setLoadingMore(false);
    }
  };

  // First load immediately; later changes to the tab or search text reload (search is debounced).
  const firstLoad = useRef(true);
  useEffect(() => {
    const first = firstLoad.current;
    firstLoad.current = false;
    const timer = setTimeout(() => fetchReports({ first }), first ? 0 : 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, search]);

  // Totals for the tabs and stat tiles: scoped by the server, archived excluded
  // from every total except "archived".
  const counts = summary;
  // The list already is the filtered result set.
  const filtered = reports;

  const clearFilters = () => {
    setSearch("");
    setActiveTab("all");
  };

  // ---- create-report form handlers -----------------------------------------
  const handleChange = (e) => {
    setFormError("");
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  // Runs when the user picks files in the native file dialog.
  const handleFileChange = (e) => {
    setFormError("");

    // e.target.files is a FileList (array-like, not a real array),
    // so Array.from converts it for .filter/.map/spread.
    const picked = Array.from(e.target.files || []);

    // IMPORTANT: clear the input's value so picking the SAME file again
    // (e.g. after removing it with the chip's X) still fires onChange.
    // Browsers ignore a selection identical to the previous one otherwise.
    e.target.value = "";

    // Reject disallowed formats and oversized files up front, with a clear message
    const badType = picked.find((f) => !ALLOWED_EXTENSIONS.includes(`.${f.name.split(".").pop().toLowerCase()}`));
    if (badType) {
      setFormError(`"${badType.name}" is not allowed. Allowed formats: ${ALLOWED_FORMATS_TEXT}.`);
      return;
    }
    const tooBig = picked.find((f) => f.size > MAX_FILE_SIZE_BYTES);
    if (tooBig) {
      setFormError(`"${tooBig.name}" is larger than ${MAX_FILE_SIZE_MB} MB.`);
      return;
    }

    // Append to the existing selection (instead of replacing it) so the
    // user can add files in several rounds, then enforce count and total size.
    const combined = [...attachments, ...picked];
    if (combined.length > MAX_FILES) {
      setFormError(`You can attach at most ${MAX_FILES} files.`);
      return;
    }
    if (combined.reduce((sum, f) => sum + f.size, 0) > MAX_TOTAL_SIZE_BYTES) {
      setFormError(`Attachments can total at most ${MAX_TOTAL_SIZE_MB} MB.`);
      return;
    }
    setAttachments(combined);
  };

  // Removes a single file from the selection (used by the chip's delete "X")
  const removeAttachment = (index) =>
    setAttachments((prev) => prev.filter((_, i) => i !== index));

  const resetForm = () => {
    setForm(EMPTY_FORM);
    // Clear files too, otherwise they'd leak into the next report
    setAttachments([]);
    setFormError("");
  };

  const handleCancelForm = () => {
    setFormOpen(false);
    resetForm();
  };

  // FSR-REP-013: a repeated Invoice / PO / Waybill number for the same client is
  // warned about, never blocked. Confirming repeats the request with the flag.
  const [duplicateDialog, setDuplicateDialog] = useState({ open: false, message: "" });
  const duplicateRetry = useRef(null);
  const askAboutDuplicates = (message, retry) => {
    duplicateRetry.current = retry;
    setDuplicateDialog({ open: true, message });
  };
  const closeDuplicateDialog = () => {
    duplicateRetry.current = null;
    setDuplicateDialog({ open: false, message: "" });
  };
  const confirmDuplicateDialog = async () => {
    const retry = duplicateRetry.current;
    closeDuplicateDialog();
    if (retry) await retry();
  };

  const handleSubmit = () => submitReport(false);

  const submitReport = async (confirmDuplicates) => {
    if (!canCreateReport) {
      showErrorDialog(
        "Access Denied",
        "You don't have permission to submit reports. Ask an administrator to grant you report submission access."
      );
      return;
    }

    const { reportDetails, clientId } = form;
    if (!reportDetails.trim()) { setFormError("Report details are required."); return; }
    if (!clientId) { setFormError("Please select a client."); return; }
    // Line / Invoice / PO / Waybill are optional; only the length is checked.
    const tooLong = REF_FIELDS.find(({ name }) => form[name].trim().length > REF_MAX_LENGTH);
    if (tooLong) { setFormError(`${tooLong.label} must be ${REF_MAX_LENGTH} characters or fewer.`); return; }

    setSubmitting(true);
    try {
      // Switched from JSON to multipart/form-data so files can be uploaded.
      const fd = new FormData();
      fd.append("reportDetails", reportDetails);
      fd.append("clientId", clientId);
      REF_FIELDS.forEach(({ name }) => fd.append(name, form[name].trim()));
      if (confirmDuplicates) fd.append("confirmDuplicates", "true");

      // Append every file under the SAME key "files". This key must match
      // the backend: multer's upload.array("files").
      attachments.forEach((file) => fd.append("files", file));

      const res = await fetch(`${API_BASE}/reports`, {
        method: "POST",
        // authBearer (NOT authHeaders): no Content-Type, so the browser can
        // add the multipart boundary itself.
        headers: authBearer(),
        body: fd,
      });
      // safeJson: don't crash on non-JSON error pages (e.g. 502, missing multer)
      const data = await safeJson(res);
      if (res.status === 409 && data.code === "DUPLICATE_REFERENCE") {
        askAboutDuplicates(data.message, () => submitReport(true));
        return;
      }
      if (!res.ok) throw new Error(data.message || "Failed to submit report.");

      resetForm();
      setFormOpen(false);
      showToast("Report submitted successfully.");
      // A new report starts "pending": reload the list and totals and tell the sidebar badge.
      await afterChange(null);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // ---- status action handlers ----------------------------------------------
  // ── per-report rules (the server enforces the same) ────────────────────────
  const isOwnReport = (report) => String(report?.user?._id ?? report?.user ?? "") === String(currentUserId() ?? "");
  // Approval: Super Admin, not the submitter, Pending only.
  const canApprove = (report) => canApproveRole && !isOwnReport(report) && report.status === "pending";
  // Reject: Super Admin, not the submitter, Pending only.
  const canReject = (report) => canModerate && !isOwnReport(report) && report.status === "pending" && !report.archived;
  const canWithdraw = (report) => isOwnReport(report) && report.status === "pending" && !report.archived;
  // FSR-REP-012: the submitter corrects a Pending report, or resubmits a Rejected one as a new linked report.
  const canEdit = (report) => canCreateReport && isOwnReport(report) && report.status === "pending" && !report.archived;
  const canResubmit = (report) => canCreateReport && isOwnReport(report) && report.status === "rejected";

  // After any change the lists and totals are reloaded from the server, so a
  // report that moved to another status (or to the archive) leaves this view.
  const afterChange = async (updated) => {
    if (updated) setReports((prev) => prev.map((r) => (r.id === (updated._id ?? updated.id) ? normalizeReport(updated) : r)));
    notifyReportsChanged();
    await fetchReports();
  };
  const replaceReport = afterChange;

  // Approval needs an explicit confirmation (FSR-REP-005). The version the
  // reviewer saw is sent too, so approving a report that was corrected in the
  // meantime is refused instead of approving text nobody reviewed.
  const handleApprove = (report) => {
    if (!canApproveRole) {
      showErrorDialog("Access Denied", "Only a Super Admin can approve reports.");
      return;
    }
    if (isOwnReport(report)) {
      showErrorDialog("Access Denied", "You cannot approve a report you submitted.");
      return;
    }
    setConfirmDialog({
      open: true,
      title: "Approve report?",
      message: "Approve this report? Approval is final and cannot be changed afterwards.",
      confirmLabel: "Approve",
      confirmColor: "success",
    });
    confirmDialogAction.current = async () => {
      try {
        const res = await fetch(`${API_BASE}/reports/${report.id}/approve`, {
          method: "PATCH",
          headers: authHeaders(),
          body: JSON.stringify({ confirmed: true, version: report.version }),
        });
        const data = await safeJson(res);
        if (!res.ok) throw new Error(data.message || "Failed to approve report.");
        replaceReport(data);
        showToast("Report approved.");
      } catch (err) {
        showToast(err.message, "error");
      }
    };
  };

  const handleWithdraw = (report) => {
    setConfirmDialog({
      open: true,
      title: "Withdraw report?",
      message: "Withdraw this report? It will no longer be reviewed and cannot be edited afterwards.",
      confirmLabel: "Withdraw",
      confirmColor: "warning",
    });
    confirmDialogAction.current = async () => {
      try {
        const res = await fetch(`${API_BASE}/reports/${report.id}/withdraw`, {
          method: "PATCH",
          headers: authHeaders(),
        });
        const data = await safeJson(res);
        if (!res.ok) throw new Error(data.message || "Failed to withdraw report.");
        replaceReport(data);
        showToast("Report withdrawn.", "warning");
      } catch (err) {
        showToast(err.message, "error");
      }
    };
  };

  const openRejectDialog = (report) => {
    if (!canModerate) {
      showErrorDialog("Access Denied", "Only a Super Admin can reject reports.");
      return;
    }
    if (isOwnReport(report)) {
      showErrorDialog("Access Denied", "You cannot reject a report you submitted.");
      return;
    }
    setRejectDialog({ open: true, reportId: report.id, version: report.version, reason: "", error: "" });
  };

  const closeRejectDialog = () =>
    setRejectDialog({ open: false, reportId: null, reason: "", error: "" });

  const setRejectReason = (reason) =>
    setRejectDialog((d) => ({ ...d, reason, error: "" }));

  // FSR-REP-006: the reason is mandatory.
  const handleReject = async () => {
    if (!canModerate) {
      showErrorDialog("Access Denied", "Only a Super Admin can reject reports.");
      closeRejectDialog();
      return;
    }
    const reason = rejectDialog.reason.trim();
    if (!reason) {
      setRejectDialog((d) => ({ ...d, error: "A rejection reason is required." }));
      return;
    }
    if (reason.length > REASON_MAX_LENGTH) {
      setRejectDialog((d) => ({ ...d, error: `The reason must be ${REASON_MAX_LENGTH} characters or fewer.` }));
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/reports/${rejectDialog.reportId}/reject`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify({ reason, version: rejectDialog.version }),
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.message || "Failed to reject report.");
      closeRejectDialog();
      await afterChange(data);
      showToast("Report rejected. The submitter has been notified.", "warning");
    } catch (err) {
      closeRejectDialog();
      showToast(err.message, "error");
    }
  };

  // ── archive and exceptional deletion (FSR-REP-010) ─────────────────────────
  // Normal use archives; it never deletes. Terminal reports also archive on their
  // own after 90 days. Permanent deletion needs a reason, a retention period that
  // has passed, no legal hold, and a SECOND Super Admin to approve.
  const adminCall = async (path, { method = "POST", body, success }) => {
    try {
      const res = await fetch(`${API_BASE}/reports/${path}`, {
        method,
        headers: authHeaders(),
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.message || "The action failed.");
      await afterChange(data._id ? data : null);
      if (data.partial) {
        // The record is gone but some stored files could not be removed. Say so in a
        // dialog the user must read, not a toast that looks like plain success (NFSR-REP-004).
        const names = Array.isArray(data.filesNotRemoved) ? ` Files to clean up manually: ${data.filesNotRemoved.join(", ")}.` : "";
        showErrorDialog("Deleted, but some files remain", `${data.message}${names}`);
      } else {
        showToast(success);
      }
    } catch (err) {
      showErrorDialog("Action not allowed", err.message);
    }
  };

  const denyUnlessSuper = (what) => {
    if (canDelete) return false;
    showErrorDialog("Access Denied", `Only a Super Admin can ${what}.`);
    return true;
  };

  const canArchive = (report) => canDelete && !report.archived && report.status !== "pending";
  const isDeletionRequester = (report) => String(report?.deletion?.requestedBy ?? "") === String(currentUserId() ?? "");

  const handleArchive = (report) => {
    if (denyUnlessSuper("archive reports")) return;
    setConfirmDialog({
      open: true,
      title: "Archive report?",
      message: "Archive this report? It stays available, read-only, to the people who can see it. Files are kept.",
      confirmLabel: "Archive",
      confirmColor: "primary",
    });
    confirmDialogAction.current = () => adminCall(`${report.id}/archive`, { method: "PATCH", success: "Report archived." });
  };

  const handleApproveDeletion = (report) => {
    if (denyUnlessSuper("approve a deletion")) return;
    if (isDeletionRequester(report)) {
      showErrorDialog("Access Denied", "A different Super Admin must approve this deletion.");
      return;
    }
    setConfirmDialog({
      open: true,
      title: "Permanently delete report?",
      message: "This permanently deletes the report and all its files. The audit history is kept. This cannot be undone.",
      confirmLabel: "Delete permanently",
      confirmColor: "error",
    });
    confirmDialogAction.current = () => adminCall(`${report.id}/deletion-approve`, { success: "Report permanently deleted." });
  };

  const handleCancelDeletion = (report) => {
    if (denyUnlessSuper("cancel a deletion request")) return;
    adminCall(`${report.id}/deletion-cancel`, { success: "Deletion request cancelled." });
  };

  const handleReleaseHold = (report) => {
    if (denyUnlessSuper("change a legal hold")) return;
    adminCall(`${report.id}/legal-hold`, { method: "PATCH", body: { active: false }, success: "Legal hold released." });
  };

  // One reason dialog serves both "request deletion" and "place legal hold".
  const [reasonDialog, setReasonDialog] = useState({ open: false, kind: "", reportId: null, reason: "", error: "" });
  const openReasonDialog = (kind, report) => {
    if (denyUnlessSuper(kind === "hold" ? "place a legal hold" : "request a deletion")) return;
    setReasonDialog({ open: true, kind, reportId: report.id, reason: "", error: "" });
  };
  const closeReasonDialog = () => setReasonDialog({ open: false, kind: "", reportId: null, reason: "", error: "" });
  const setReasonText = (reason) => setReasonDialog((d) => ({ ...d, reason, error: "" }));
  const submitReasonDialog = async () => {
    const reason = reasonDialog.reason.trim();
    if (!reason) { setReasonDialog((d) => ({ ...d, error: "A reason is required." })); return; }
    if (reason.length > REASON_MAX_LENGTH) { setReasonDialog((d) => ({ ...d, error: `The reason must be ${REASON_MAX_LENGTH} characters or fewer.` })); return; }
    const { kind, reportId } = reasonDialog;
    closeReasonDialog();
    if (kind === "hold") {
      await adminCall(`${reportId}/legal-hold`, { method: "PATCH", body: { active: true, reason }, success: "Legal hold placed." });
    } else {
      await adminCall(`${reportId}/deletion-request`, { body: { reason }, success: "Deletion requested. A second Super Admin must approve it." });
    }
  };

  // ── correct a Pending report / resubmit a Rejected one (FSR-REP-012) ─────────
  const emptyRevision = { open: false, mode: "", report: null, form: EMPTY_FORM, error: "", saving: false };
  const [revisionDialog, setRevisionDialog] = useState(emptyRevision);
  const openRevisionDialog = (mode, report) => {
    setRevisionDialog({
      open: true, mode, report, error: "", saving: false,
      form: {
        reportDetails: report.reportDetails ?? "",
        clientId: report.client?._id ?? report.client?.id ?? "",
        lineNumber: report.lineNumber ?? "", invoiceNumber: report.invoiceNumber ?? "",
        poNumber: report.poNumber ?? "", waybillNumber: report.waybillNumber ?? "",
      },
    });
  };
  const closeRevisionDialog = () => setRevisionDialog(emptyRevision);
  const setRevisionField = (name, value) =>
    setRevisionDialog((d) => ({ ...d, error: "", form: { ...d.form, [name]: value } }));

  const submitRevision = async (confirmDuplicates = false) => {
    const { mode, report, form: f } = revisionDialog;
    if (!f.reportDetails.trim()) { setRevisionDialog((d) => ({ ...d, error: "Report details are required." })); return; }
    if (!f.clientId) { setRevisionDialog((d) => ({ ...d, error: "Please select a client." })); return; }
    const tooLong = REF_FIELDS.find(({ name }) => f[name].trim().length > REF_MAX_LENGTH);
    if (tooLong) { setRevisionDialog((d) => ({ ...d, error: `${tooLong.label} must be ${REF_MAX_LENGTH} characters or fewer.` })); return; }

    setRevisionDialog((d) => ({ ...d, saving: true }));
    try {
      const res = await fetch(
        mode === "edit" ? `${API_BASE}/reports/${report.id}` : `${API_BASE}/reports/${report.id}/resubmit`,
        {
          method: mode === "edit" ? "PATCH" : "POST",
          headers: authHeaders(),
          body: JSON.stringify({ ...f, ...(confirmDuplicates ? { confirmDuplicates: true } : {}) }),
        }
      );
      const data = await safeJson(res);
      if (res.status === 409 && data.code === "DUPLICATE_REFERENCE") {
        setRevisionDialog((d) => ({ ...d, saving: false }));
        askAboutDuplicates(data.message, () => submitRevision(true));
        return;
      }
      if (!res.ok) throw new Error(data.message || "The change could not be saved.");
      closeRevisionDialog();
      showToast(mode === "edit" ? "Report corrected. Earlier values are kept in its history." : "Report resubmitted for review.");
      await afterChange(mode === "edit" ? data : null);
    } catch (err) {
      setRevisionDialog((d) => ({ ...d, saving: false, error: err.message }));
    }
  };

  // ── report details (FSR-REP-009) ───────────────────────────────────────────
  const [detailsDialog, setDetailsDialog] = useState({ open: false, loading: false, report: null, error: "" });
  const closeDetails = () => setDetailsDialog({ open: false, loading: false, report: null, error: "" });
  const openDetails = async (reportOrId) => {
    const id = typeof reportOrId === "string" ? reportOrId : reportOrId.id;
    setDetailsDialog({ open: true, loading: true, report: null, error: "" });
    try {
      const res = await fetch(`${API_BASE}/reports/${encodeURIComponent(id)}`, { headers: authHeaders() });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.message || "Could not open the report.");
      setDetailsDialog({ open: true, loading: false, report: normalizeReport(data), error: "" });
    } catch (err) {
      setDetailsDialog({ open: true, loading: false, report: null, error: err.message });
    }
  };

  // A notification link (/reports?report=<id>) opens that report. The server
  // still decides whether this person may see it.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("report");
    if (id && canViewReports) openDetails(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const closeConfirmDialog = () => {
    setConfirmDialog({ open: false, title: "", message: "" });
    confirmDialogAction.current = null;
  };

  const submitConfirmDialog = async () => {
    if (confirmDialogAction.current) {
      await confirmDialogAction.current();
    }
    closeConfirmDialog();
  };

  // ---- attachment download handlers -----------------------------------------

  // Step 1: user clicks a file icon -> check permission, then ask to confirm.
  const handleFileClick = (file, reportId) => {
    if (!canDownload) {
      showErrorDialog(
        "Access Denied",
        "Only administrators and superadmins can download attachments."
      );
      return;
    }
    setDownloadDialog({ open: true, file, reportId });
  };

  // Step 2: user confirms -> fetch the file as a blob and trigger a download.
  const handleDownloadConfirm = async () => {
    // `name` is the original filename (what the user sees);
    // `storedName` is the unique name on the server's disk (used in the URL).
    const { name, storedName } = downloadDialog.file ?? {};
    const { reportId } = downloadDialog;
    closeDownloadDialog();

    if (!storedName || !reportId) {
      showErrorDialog("File Not Available", "This attachment has no stored file to download.");
      return;
    }

    try {
      const res = await fetch(
        `${API_BASE}/reports/${encodeURIComponent(reportId)}/files/${encodeURIComponent(storedName)}`,
        { headers: authBearer() } // the file route is auth-protected
      );

      if (!res.ok) {
        // Errors from our API are JSON, so parse them safely for a message
        const body = await safeJson(res);
        throw new Error(body.message || `Download failed (${res.status}).`);
      }

      // On success the response is the raw file bytes, NOT JSON
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);   // temporary in-memory URL
      const a = document.createElement("a");
      a.href = url;
      a.download = name ?? storedName;         // filename the user will see
      document.body.appendChild(a);
      a.click();                               // starts the browser download
      document.body.removeChild(a);
      URL.revokeObjectURL(url);                // free the memory
    } catch (err) {
      showErrorDialog("Download Failed", err.message);
    }
  };

  // ---- CSV export (FSR-REP-011) ---------------------------------------------
  // The server builds the file from the SAME status and search filters as the
  // list, inside the caller's own record scope, and logs the export.
  const handleExport = async () => {
    if (!canExport) {
      showErrorDialog("Access Denied", "You do not have permission to export reports. A Super Admin can grant it.");
      return;
    }
    try {
      const params = new URLSearchParams();
      if (activeTab !== "all") params.set("status", activeTab);
      if (search.trim()) params.set("q", search.trim());
      const res = await fetch(`${API_BASE}/reports/export?${params}`, { headers: authBearer() });
      if (!res.ok) throw new Error((await safeJson(res)).message || `Export failed (${res.status}).`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `zutrad_reports_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      showErrorDialog("Export Failed", err.message);
    }
  };

  // ---- public API returned to the UI component -----------------------------
  return {
    // data
    reports,
    filtered,
    counts,
    clients,
    clientsError,
    loading,
    loadError,
    hasMore,
    loadingMore,
    loadMore,

    // search/tab filter state
    search,
    setSearch,
    activeTab,
    setActiveTab,
    clearFilters,

    // create-report form
    formOpen,
    setFormOpen,
    openFormIfAuthorised,
    form,
    formError,
    submitting,
    handleChange,
    handleSubmit,
    handleCancelForm,

    // attachments (upload)
    attachments,
    handleFileChange,
    removeAttachment,
    setAttachments,

    // attachments (download)
    handleFileClick,
    downloadDialog,
    closeDownloadDialog,
    handleDownloadConfirm,

    // status actions
    handleApprove,
    handleWithdraw,
    canApprove,
    canReject,
    canWithdraw,
    canEdit,
    canResubmit,
    revisionDialog,
    openRevisionDialog,
    closeRevisionDialog,
    setRevisionField,
    submitRevision,
    duplicateDialog,
    closeDuplicateDialog,
    confirmDuplicateDialog,
    canArchive,
    handleArchive,
    handleApproveDeletion,
    handleCancelDeletion,
    handleReleaseHold,
    isDeletionRequester,
    reasonDialog,
    openReasonDialog,
    closeReasonDialog,
    setReasonText,
    submitReasonDialog,

    // report details
    detailsDialog,
    openDetails,
    closeDetails,

    // confirm dialog
    confirmDialog,
    closeConfirmDialog,
    submitConfirmDialog,

    // reject dialog
    rejectDialog,
    openRejectDialog,
    closeRejectDialog,
    setRejectReason,
    handleReject,

    // export
    handleExport,

    // toast
    toast,
    closeToast,

    // error / access-denied dialog
    errorDialog,
    closeErrorDialog,

    // permissions
    canViewReports,
    canCreateReport,
    canModerate,
    canExport,
    canDelete,
    canDownload,
  };
}