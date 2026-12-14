// Source-level UI regression checks. These do not mount React or call APIs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '../src/scenes/store', name), 'utf8');
const page = read('store.jsx');
const ops = read('StockOperationsPanel.jsx');
test('Store registration dialog retains original fields, handlers and authorization entry point', () => {
  assert.match(page, /<Dialog open=\{formOpen\}/);
  for (const name of ['itemType','stockCode','partNumber','machinePart','quantity','machine','classification','clientId','assignMachineId','assignQuantity']) assert.ok(page.includes(`name="${name}"`), name);
  assert.match(page, /onClick=\{openFormIfAuthorised\}/);
  assert.match(page, /onClick=\{handleAdd\}/);
  assert.match(page, /<ConsumableLines/);
});
test('Inventory retains server-side paging, sorting and all machine categories', () => {
  for (const token of ['paginationMode="server"','sortingMode="server"','rowCount={list.total}','onSortModelChange','onPaginationModelChange','activeCategories.map','GridToolbarColumnsButton','GridToolbarDensitySelector']) assert.ok(page.includes(token), token);
});
test('Stock operations expose all original requests and mutations with role guards', () => {
  for (const tab of ['requests','receipt','transfer','adjustment','allocation']) assert.ok(ops.includes(`value="${tab}"`), tab);
  for (const handler of ['submitTransfer','submitAdjustment','submitReceipt','submitAllocation']) assert.ok(ops.includes(`onClick={${handler}}`), handler);
  assert.match(ops, /canReview && !isOwn && request.status === "Pending"/);
  assert.match(ops, /<Dialog open=\{rejecting.open\}/);
});
test('Every Store-owned dialog uses the shared visual kit; repayment stays in Supply', () => {
  for (const file of ['store.jsx','StockOperationsPanel.jsx','StoreAdminDialog.jsx','StoreImportDialog.jsx','StoreItemDetails.jsx','StoreOwedDialog.jsx']) assert.match(read(file), /import \{[^}]*Dialog[^}]*\} from "\.\/store\.ui"/);
  assert.match(read('store.ui.jsx'), /useKit, btnBase, btnNeutral.*supply\.ui/);
  assert.match(page, /<RepaymentDialog open=\{settleDialog.open\}/);
});
test('Import retains preview, row selection, explicit acknowledgement and cancellation', () => {
  const src = read('StoreImportDialog.jsx');
  for (const marker of ['<Stepper','/store/import/preview','acknowledgeRegistrationOnly: ack','rowNumbers: [...selected]','/cancel','/confirm','Download errors']) assert.ok(src.includes(marker), marker);
});
test('Destructive confirmation and validation use app dialogs, not native browser alerts', () => {
  assert.doesNotMatch(read('store.logic.jsx'), /\balert\(/);
  assert.doesNotMatch(read('StoreAdminDialog.jsx'), /window\.confirm/);
  assert.match(read('StoreAdminDialog.jsx'), /<Dialog open=\{confirmMigration\}/);
  assert.match(page, /disabled=\{confirmBusy\} onClick=\{submitConfirmDialog\}/);
});
