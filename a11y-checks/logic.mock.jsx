export * from "../src/scenes/schedule/schedule.logic.jsx";
const person = (id, f) => ({ _id: id, id, firstName: f, surname: "Tester", isActive: true });
const mk = (id, title, extra = {}) => ({ id, _id: id, title, description: "Do the thing", status: "pending", assignedTo: person("e1", "Ella"), createdBy: person("a1", "Ade"),
  createdAt: "2026-11-01T10:00:00Z", dueDate: "2026-12-10T12:00:00Z", version: 1, overdue: false, awaitingApproval: false, deadlineHistory: [], ...extra });
const tasks = [mk("t1", "Inspect generator"), mk("t2", "File monthly report", { overdue: true, dueDate: "2026-11-20T12:00:00Z" }),
  mk("t3", "Order spare parts", { awaitingApproval: true, submission: { by: person("e1", "Ella"), at: "2026-12-02T09:00:00Z", note: "done" } }),
  mk("t4", "Calibrate meter", { status: "completed", completedAt: "2026-12-01T10:00:00Z", completedBy: person("sa1", "Sam") })];
export const useSchedulePage = () => ({
  visible: tasks, filtered: tasks, paged: tasks, counts: { all: 4, pending: 3, overdue: 1, completed: 1, cancelled: 0 },
  tabCounts: { all: 4, pending: 3, overdue: 1, completed: 1, cancelled: 0 }, assignees: [{ id: "e1", firstName: "Ella", surname: "Tester", role: "engineer" }, { id: "e2", firstName: "Eli", surname: "Tester", role: "engineer" }],
  loading: false, loadError: "", fetchSchedules() {}, search: "", setSearch() {}, activeTab: "all", setActiveTab() {}, clearFilters() {}, hasFilters: false,
  assigneeFilter: "", setAssigneeFilter() {}, assigneeOptions: [], dueFrom: "", setDueFrom() {}, dueTo: "", setDueTo() {}, dueRangeInvalid: false,
  page: 0, setPage() {}, pageSize: 10, setPageSize() {}, formOpen: false, setFormOpen() {}, form: { title: "", description: "", assignedTo: "", dueDate: "" }, formError: "", submitting: false,
  handleChange() {}, handleSubmit() {}, handleCancelForm() {}, importState: { open: false, error: "", fileName: "", missingColumns: [], rows: [] }, importParsing: false, importing: false, importProgress: 0, importSummary: { duplicates: 0, invalid: 0, nonWorking: 0, toImport: 0, total: 0 },
  canExport: true, exportOpen: false, exportForm: { from: "", to: "", status: "all" }, exporting: false, exportError: "", openExport() {}, closeExport() {}, handleExportChange() {}, handleExport() {},
  isSuper: true, calOpen: false, calForm: { workingDays: [1,2,3,4,5], holidays: [], timezone: "UTC", reminderLeadMinutes: 60, workdayEnd: "17:00", workdayStart: "09:00" }, calLoading: false, calSaving: false, calError: "", newHoliday: { date: "", name: "" }, setNewHoliday() {},
  openCalendar() {}, closeCalendar() {}, handleCalChange() {}, toggleCalDay() {}, addHoliday() {}, removeHoliday() {}, saveCalendar() {},
  canImport: true, openImport() {}, closeImport() {}, handleImportFile() {}, confirmImport() {}, handleDownloadTemplate() {},
  handleSubmitCompletion() {}, handleApproveCompletion() {}, handleSendBack() {}, completingId: null,
  confirmDialog: { open: false, message: "", color: "primary", confirmLabel: "OK", noteLabel: "", title: "Confirm" }, closeConfirmDialog() {}, submitConfirmDialog() {}, confirmError: "", completionNote: "", handleNoteChange() {},
  cancellations: [], pendingCancellationFor: () => null, canDecideCancellation: () => false, handleRequestCancellation() {}, handleApproveCancellation() {}, handleRejectCancellation() {},
  historyState: { open: false, loading: false, title: "", error: "", events: [], corrections: [], deadlineHistory: [] }, openHistory() {}, closeHistory() {}, replaceInfo: null, openReplacement() {}, clearReplacement() {},
  corrections: [], pendingCorrectionFor: () => null, canDecideCorrection: () => false, handleApproveCorrection() {}, handleRejectCorrection() {},
  corrTarget: globalThis.__DIALOG ? tasks[0] : null, corrForm: { title: "Inspect generator", description: "", assignedTo: "e1", dueDate: "2026-12-10", reason: "" },
  corrError: globalThis.__DIALOG ? "Fix the highlighted fields." : "", corrFieldErrors: globalThis.__DIALOG ? { reason: "A reason of 3 to 500 characters is required." } : {}, corrSubmitting: false,
  openCorrection() {}, closeCorrection() {}, handleCorrChange() {}, submitCorrection() {},
  toast: { open: false, severity: "success", message: "" }, closeToast() {}, errorDialog: { open: false, message: "" }, closeErrorDialog() {},
  canManage: true, canReview: true, canConfigure: true, archiveDays: 21, changeArchiveDays() {}, myId: "sa1", now: new Date("2026-12-04T10:00:00Z"), focusId: null,
});
