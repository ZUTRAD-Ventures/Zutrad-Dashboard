// Pure helpers for Store item bulk import and template creation.
// Stock code identifies the catalog item; serials may be preserved on validated imports.
import { importSerialProblem, parseSerial } from "../../utils/serial";

export const MAX_IMPORT_ROWS = 500;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_EXT = [".xlsx", ".xls", ".csv"];

const HEADER_ALIASES = {
  serialNumber: ["serialnumber", "serialno", "serialnum", "serial", "sn", "slno"],
  itemType: ["itemtype", "itemcategory", "stocktype"],
  stockCode: ["stockcode", "sku", "stockid", "itemcode"],
  partNumber: ["manufacturerpartnumber", "manufacturerpartno", "partnumber", "partno", "mfgpartnumber"],
  machinePart: ["description", "machinepart", "partdescription", "partname", "item", "product", "goods"],
  machine: ["machine", "machinetype", "machinemodel"],
  quantity: ["openingquantity", "quantity", "qty", "units", "stock", "onhand", "amount"],
  classification: ["classification", "partclassification", "mainorspare"],
  client: ["client", "clientname", "company", "companyname", "customer", "owner"],
};

const REQUIRED_FIELDS = ["itemType", "stockCode", "machinePart", "machine", "quantity"];
export const FIELD_LABELS = {
  itemType: "Item Type",
  stockCode: "Stock Code",
  partNumber: "Manufacturer Part Number",
  machinePart: "Description",
  machine: "Machine Type",
  quantity: "Opening Quantity",
  classification: "Classification",
  client: "Client",
};

const norm = (s) => String(s ?? "").normalize("NFKC").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
const stockCodeKey = (s) => String(s ?? "").normalize("NFKC").trim().toUpperCase();
const text = (v) => String(v ?? "").trim();
const parseQuantity = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(/,/g, "").trim());
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
};

export const parseStoreFile = async (file, machineTypes, existing = [], opts = {}) => {
  const { defaultMachine = "", clientNames = [] } = opts;
  const ext = "." + (file.name.split(".").pop() || "").toLowerCase();
  if (!ACCEPTED_EXT.includes(ext)) throw new Error("Unsupported file type. Please upload an .xlsx, .xls or .csv file.");
  if (file.size > MAX_IMPORT_BYTES) throw new Error("File is larger than 5 MB. Split it into smaller files and import them one at a time.");

  let XLSX;
  try { XLSX = await import("xlsx"); }
  catch { throw new Error('The "xlsx" package is not installed. Run "npm install xlsx" and restart the dev server.'); }

  let grid;
  try {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    const ws = wb.Sheets[wb.SheetNames[0]];
    if (!ws) throw new Error("empty");
    grid = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "", blankrows: false });
  } catch {
    throw new Error("Could not read this file. Make sure it is a valid, non-password-protected Excel or CSV file.");
  }
  if (!grid.length) throw new Error("The file is empty.");

  const aliasToField = {};
  Object.entries(HEADER_ALIASES).forEach(([field, aliases]) => aliases.forEach((alias) => { aliasToField[alias] = field; }));
  let headerIdx = -1;
  let colIdx = {};
  for (let i = 0; i < Math.min(grid.length, 10); i++) {
    const found = {};
    grid[i].forEach((cell, column) => {
      const field = aliasToField[norm(cell)];
      if (field && found[field] === undefined) found[field] = column;
    });
    if (Object.keys(found).length >= 3 && Object.keys(found).length > Object.keys(colIdx).length) {
      headerIdx = i;
      colIdx = found;
    }
  }
  if (headerIdx === -1) throw new Error("Could not find a valid header row. Include Item Type, Stock Code, Description, Machine Type and Opening Quantity.");

  const missingColumns = REQUIRED_FIELDS
    .filter((field) => colIdx[field] === undefined)
    .filter((field) => !(field === "machine" && defaultMachine))
    .map((field) => FIELD_LABELS[field]);
  const dataRows = grid.slice(headerIdx + 1).filter((row) => row.some((cell) => text(cell) !== ""));
  if (!dataRows.length) throw new Error("No data rows found under the header.");
  if (dataRows.length > MAX_IMPORT_ROWS) throw new Error(`This file has ${dataRows.length.toLocaleString()} rows. The maximum per import is ${MAX_IMPORT_ROWS.toLocaleString()}.`);

  const machineByName = new Map(machineTypes.map((name) => [norm(name), name]));
  const clientByName = new Map(clientNames.map((name) => [norm(name), name]));
  const existingCodes = new Set(existing.map((row) => stockCodeKey(row.stockCode)).filter(Boolean));
  const seenCodes = new Set();
  const existingSerials = new Set(existing.map((row) => String(row.serialNumber || "").toUpperCase()));
  const seenSerials = new Set();
  const rows = dataRows.map((row, index) => {
    const get = (field) => colIdx[field] === undefined ? "" : row[colIdx[field]];
    const errors = [];
    const itemTypeRaw = text(get("itemType"));
    const itemType = ["PART", "CONSUMABLE"].includes(norm(itemTypeRaw))
      ? (norm(itemTypeRaw) === "PART" ? "Part" : "Consumable")
      : "";
    const stockCode = text(get("stockCode"));
    const serialRaw = text(get("serialNumber"));
    let serialNumber = "";
    const partNumber = text(get("partNumber"));
    const machinePart = text(get("machinePart"));
    const quantity = parseQuantity(get("quantity"));
    const machineRaw = colIdx.machine === undefined ? defaultMachine : text(get("machine"));
    const machine = machineByName.get(norm(machineRaw));
    const classificationRaw = text(get("classification")) || "Main";
    const classification = ["MAIN", "SPARE"].includes(norm(classificationRaw))
      ? (norm(classificationRaw) === "MAIN" ? "Main" : "Spare")
      : "";
    const clientRaw = text(get("client"));
    const client = clientRaw ? clientByName.get(norm(clientRaw)) : "";

    if (!itemType) errors.push('Item Type must be "Part" or "Consumable"');
    if (!stockCode) errors.push("Stock Code is empty");
    if (!machinePart) errors.push("Description is empty");
    if (quantity === null) errors.push("Opening Quantity must be a non-negative whole number");
    if (!machineRaw) errors.push("Machine Type is empty");
    else if (!machine) errors.push(`Machine Type "${machineRaw}" not recognised (use: ${machineTypes.join(", ")})`);
    if (!classification) errors.push('Classification must be "Main" or "Spare"');
    if (serialRaw) {
      try {
        const problem = importSerialProblem(serialRaw, machine ?? machineRaw);
        if (problem) throw new Error(problem);
        serialNumber = parseSerial(serialRaw)?.serial || "";
        if (existingSerials.has(serialNumber) || seenSerials.has(serialNumber)) errors.push(`Serial "${serialNumber}" is already in use or duplicated in this file`);
        seenSerials.add(serialNumber);
      } catch (err) { errors.push(err.message); }
    }
    if (itemType === "Consumable" && partNumber) errors.push("Consumables cannot have a manufacturer part number");
    if (clientRaw && !client) errors.push(`Client "${clientRaw}" not found`);

    let duplicate = false;
    if (!errors.length) {
      const key = stockCodeKey(stockCode);
      duplicate = existingCodes.has(key) || seenCodes.has(key);
      seenCodes.add(key);
    }
    return {
      rowNum: headerIdx + 2 + index,
      data: { ...(serialNumber ? { serialNumber } : {}), itemType, stockCode, ...(itemType === "Part" ? { partNumber } : {}), machinePart, machine: machine ?? machineRaw, quantity, classification, client: client ?? clientRaw },
      errors,
      duplicate,
    };
  });
  return { rows, missingColumns };
};

export const downloadStoreTemplate = async (machineTypes) => {
  const XLSX = await import("xlsx");
  const ws = XLSX.utils.aoa_to_sheet([
    ["Serial Number (optional)", "Item Type", "Stock Code", "Manufacturer Part Number", "Description", "Machine Type", "Classification", "Opening Quantity", "Client"],
    ["", "Part", "STK-1001", "MFG-1001", "Printer ribbon", machineTypes[0] ?? "Macsa ID", "Main", 12, ""],
    ["", "Consumable", "STK-1002", "", "Cleaning solvent", machineTypes[0] ?? "Macsa ID", "Main", 5, ""],
  ]);
  ws["!cols"] = [{ wch: 16 }, { wch: 18 }, { wch: 25 }, { wch: 32 }, { wch: 18 }, { wch: 16 }, { wch: 18 }, { wch: 30 }];
  const help = XLSX.utils.aoa_to_sheet([
    ["How to fill in the Store sheet"],
    ["Required: Item Type (Part or Consumable), Stock Code, Description, Machine Type and Opening Quantity."],
    ["Stock Code is normalized without regard to surrounding spaces or letter case and identifies one item across all owners."],
    ["Serial Number is optional on import. A supplied serial must be canonical and match the machine prefix; blank serials are generated by the system."],
    ["Manufacturer Part Number is only for Parts. Leave it blank for Consumables; the API rejects it for Consumables."],
    ["Classification must be Main or Spare. Client is optional; blank means General Stock."],
    ["Opening Quantity must be a non-negative whole number. Each import row creates a new item and initial owner allocation."],
    ["To add an additional owner allocation to an existing item, use the Store allocation workflow instead of importing a duplicate stock code."],
    ["Only the first sheet is imported. Maximum 500 rows per file; the import is submitted as one atomic request."],
  ]);
  help["!cols"] = [{ wch: 120 }];
  const ref = XLSX.utils.aoa_to_sheet([["Valid Machine Types (copy exactly)"], ...machineTypes.map((name) => [name])]);
  ref["!cols"] = [{ wch: 36 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Store");
  XLSX.utils.book_append_sheet(wb, ref, "Machines");
  XLSX.utils.book_append_sheet(wb, help, "Help");
  XLSX.writeFile(wb, "zutrad_store_template.xlsx");
};
