// FSR-STO-025 / SUP-011. Store may start from a serial; Supply starts from a specific obligation or lender.
const idOf = (value) => String(value?.id ?? value?._id ?? value ?? "");
const serialKey = (value) => String(value ?? "").trim().toUpperCase();
export const matchingRepaymentObligations = (obligations, item) => {
  if (!serialKey(item?.serialNumber)) return [];
  const lender = idOf(item.client);
  // Existing Supply rows specify a lender; an absent machine on those rows means client stock.
  // Store's serial-only entry point intentionally allows both client and machine obligations.
  const restrictMachine = item.machineAssignment !== undefined || (lender && !item.allowAnyMachine);
  return (obligations ?? []).filter((o) =>
    Number(o.outstanding) > 0 &&
    (!item.id || idOf(o.id) === idOf(item.id)) &&
    serialKey(o.serialNumber) === serialKey(item.serialNumber) &&
    (!lender || idOf(o.sourceClient) === lender) &&
    (!restrictMachine || idOf(o.machineAssignment) === idOf(item.machineAssignment))
  );
};
