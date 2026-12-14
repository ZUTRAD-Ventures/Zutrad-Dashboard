// Serial-number rules shared by the Store, Supply and import screens.
// Mirrors Zutrad-Dashboard-Backend/config/machineTypes.js and utils/serialFormat.js.
// The SERVER is the authority: it issues every serial and re-checks every
// imported one. This copy exists only to show the right prefix, to flag a bad
// import row before upload, and to treat a typed serial as an exact search.
//
// To support another machine type, add a row here AND in the backend registry.

export const MACHINE_REGISTRY = [
  { machine: "Macsa ID", prefix: "MC" },
  { machine: "Savema", prefix: "SVM" },
  { machine: "Sojet", prefix: "SJ" },
  { machine: "BestCode", prefix: "BC" },
  { machine: "HITACHI", prefix: "HT" },
  { machine: "EIDOS", prefix: "ED" },
  { machine: "MARKEM IMARJE", prefix: "MI" },
];

export const ITEM_TYPES = [
  { value: "part", label: "Part" },
  { value: "consumable", label: "Consumable" },
];
export const itemTypeLabel = (value) => ITEM_TYPES.find((t) => t.value === value)?.label ?? "Part";

export const prefixForMachine = (machine) =>
  MACHINE_REGISTRY.find((m) => m.machine.toUpperCase() === String(machine ?? "").trim().toUpperCase())?.prefix ?? null;

// PREFIX-NNNN: four digits or more, no extra leading zeros once past 9999.
const SERIAL_RE = /^([A-Z]{2,4})-(\d{4}|[1-9]\d{4,})$/;
export const parseSerial = (value) => {
  const m = SERIAL_RE.exec(String(value ?? "").trim().toUpperCase());
  if (!m || !MACHINE_REGISTRY.some((r) => r.prefix === m[1]) || m[2].length > 15 || Number(m[2]) < 1) return null;
  return { prefix: m[1], seq: Number(m[2]), serial: `${m[1]}-${m[2]}` };
};
export const isSerial = (value) => parseSerial(value) !== null;

// Returns "" when an imported serial may be kept, otherwise the reason.
export const importSerialProblem = (value, machine) => {
  const text = String(value ?? "").trim();
  if (!text) return "";
  const expected = prefixForMachine(machine);
  const parsed = parseSerial(text);
  if (!parsed) return `Serial "${text}" must look like ${expected ?? "MC"}-0042 (prefix, dash, at least four digits)`;
  if (expected && parsed.prefix !== expected) return `Serial "${parsed.serial}" has prefix ${parsed.prefix}, but ${machine} serials start with ${expected}`;
  return "";
};

// The key used to match a Store record with owed-ledger rows. The serial, not the
// part number, identifies a record: consumables have no part number.
export const serialKey = (serial) => String(serial ?? "").trim().toUpperCase();
