// Short, readable label for a record.
// New records carry a `refNo` (e.g. "RPT-000123") assigned by the backend.
// Older records that haven't been backfilled yet fall back to the last 6
// characters of the Mongo id, so nothing ever shows the full 24-character string.
export const displayId = (record) => {
  if (!record) return "";
  if (record.refNo) return record.refNo;
  const raw = String(record._id ?? record.id ?? "");
  return raw ? raw.slice(-6).toUpperCase() : "";
};
