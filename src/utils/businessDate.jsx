// FSR-SCH-004: "today" for Schedule is the BUSINESS day, not the browser's local
// day. The timezone is refreshed from the server (GET /schedules/config) when
// the page loads; until then this default is used. It must match
// BUSINESS_TIMEZONE on the server.
let businessTimezone = process.env.REACT_APP_BUSINESS_TIMEZONE || "Africa/Lagos";

export const setBusinessTimezone = (tz) => { if (tz) businessTimezone = tz; };

// Business-day "YYYY-MM-DD" for a date.
export const localDateKey = (d = new Date()) => {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: businessTimezone, year: "numeric", month: "2-digit", day: "2-digit",
    }).format(d);
  } catch {
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
};
