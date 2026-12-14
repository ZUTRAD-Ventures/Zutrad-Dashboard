import { historyRows, exportRecords, toCsv, lineProblems, lineErrorMap, newLine, itemsOfType, itemLabel, lineStatusOf } from "./supply.lines";

const entry = {
  _id: "e1", status: "posted", client: { companyName: "Beta" }, attachments: [{ name: "a.pdf" }],
  replaces: { refNo: "SP-0001" },
  lines: [
    { _id: "l1", itemType: "part", partNumber: "PN-1", goodsSupplied: "Head", status: "posted" },
    { _id: "l2", itemType: "consumable", partNumber: "stray", goodsSupplied: "=Ink", status: "reversed", stockCode: "ST-0009" },
  ],
};

test("one row per line, shared attachment, no part number for consumables (FSR-SUP-035, 043)", () => {
  const rows = historyRows([entry]);
  expect(rows.map((r) => r.partNumber)).toEqual(["PN-1", ""]);
  expect(rows[0].attachments).toBe(rows[1].attachments);
  const records = exportRecords(rows, () => "SP-2");
  expect(records[1]["Part Number"]).toBe("");
  expect(records[1]["Stock Code"]).toBe("ST-0009");
  expect(records[0]["Replaces"]).toBe("SP-0001");
  expect(toCsv(records)).toContain(`"'=Ink"`);
});

test("a reversed line of a posted entry shows Reversed; other lines keep the entry's status (FSR-SUP-016)", () => {
  expect(lineStatusOf(entry, entry.lines[1])).toBe("reversed");
  expect(historyRows([entry]).map((r) => r.displayStatus)).toEqual(["Posted", "Reversed"]);
  expect(historyRows([{ ...entry, status: "withdrawn" }])[0].displayStatus).toBe("Withdrawn");
});

test("item type defaults to Parts and filters the selector (FSR-SUP-031); consumables show no part number (FSR-SUP-035)", () => {
  expect(newLine().itemType).toBe("part");
  expect(itemsOfType([{ itemType: "consumable" }, {}], "consumable")).toHaveLength(1);
  expect(itemsOfType([{ itemType: "consumable" }, {}], "part")).toHaveLength(1);
  expect(itemLabel({ itemType: "consumable", serialNumber: "C-1", goodsSupplied: "Ink", partNumber: "x", available: 3 })).toBe("C-1 · Ink · 3 available · General Stock");
  expect(itemLabel({ serialNumber: "S", goodsSupplied: "Head", partNumber: "PN", available: 3 })).toContain("PN");
});

test("lines on one item are checked together and each failing line gets its own message (FSR-SUP-039)", () => {
  const sources = [{ id: "a", available: 10, sourceKind: "general_stock" }];
  const line = (q) => newLine({ storeItemId: "a", quantity: String(q) });
  expect(Object.keys(lineProblems([line(5), line(5)], sources))).toEqual(["1"]);
  expect(Object.keys(lineProblems([line(6), line(6)], sources))).toEqual(["1"]); // the earlier line fits; the one that tips it over fails
  expect(lineProblems([newLine()], sources)).toEqual({ 0: "Select an item." });
  expect(lineProblems([line(1.5)], sources)[0]).toMatch(/whole number/);
  expect(lineErrorMap([{ line: 0, message: "a" }, { line: 1, message: "b" }])).toEqual({ 0: "a", 1: "b" });
});
