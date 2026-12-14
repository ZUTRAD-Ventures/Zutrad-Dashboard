// Focused, dependency-free app logic tests using TypeScript to transpile source modules.
// React hooks and unrelated imports are stubbed; these are NOT browser or API tests.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname,'../src');
function load(rel, stubs={}) {
  const source=fs.readFileSync(path.join(root,rel),'utf8');
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React}}).outputText;
  const module={exports:{}};
  new Function('require','module','exports',code)(name=>{if(Object.hasOwn(stubs,name))return stubs[name];throw new Error(`Unstubbed import ${name}`)},module,module.exports);
  return module.exports;
}
const {matchingRepaymentObligations: select}=load('scenes/supply/repaymentSelection.js');
const obligations=[
  {id:'a',serialNumber:'MC-0001',sourceClient:{id:'c1'},outstanding:3},
  {id:'b',serialNumber:'MC-0001',sourceClient:{_id:'c1'},machineAssignment:'m1',outstanding:2},
  {id:'c',serialNumber:'MC-0001',sourceClient:{id:'c2'},outstanding:1},
  {id:'d',serialNumber:'MC-0002',sourceClient:{id:'c1'},outstanding:9},
  {id:'e',serialNumber:'MC-0001',sourceClient:{id:'c1'},outstanding:0},
];
const ids = rows=>rows.map(o=>o.id);
test('Store serial selection includes open client and machine obligations only',()=>assert.deepEqual(ids(select(obligations,{serialNumber:' mc-0001 '})),['a','b','c']));
test('Store client aggregate selects all of its machines but not another client',()=>assert.deepEqual(ids(select(obligations,{serialNumber:'MC-0001',client:{id:'c1'},allowAnyMachine:true})),['a','b']));
test('Supply client selection retains client-only scope',()=>assert.deepEqual(ids(select(obligations,{serialNumber:'MC-0001',client:{id:'c1'}})),['a']));
test('machine selection preserves assignment identity and exact obligation ID',()=>{
 assert.deepEqual(ids(select(obligations,{serialNumber:'MC-0001',client:{id:'c1'},machineAssignment:'m1'})),['b']);
 assert.deepEqual(ids(select(obligations,{id:'a',serialNumber:'MC-0001',client:{id:'c1'}})),['a']);
 assert.deepEqual(ids(select(obligations,{id:'b',serialNumber:'MC-0001',client:{id:'c1'},machineAssignment:null,allowAnyMachine:true})),[]);
});
test('missing serial, closed obligation, and unrelated ID never match',()=>{
 assert.deepEqual(select(obligations,{}),[]);
 assert.deepEqual(select(obligations,{serialNumber:'MC-0001',id:'e'}),[]);
 assert.deepEqual(select(obligations,{serialNumber:'MC-0001',id:'d'}),[]);
});
test('permission picker retains Schedule, Report, Store and Supply special grants for Super Admin only',()=>{
 const {AVAILABLE_PAGES,AVAILABLE_PAGES_SUPER,pageLabel}=load('scenes/global/management.logic.jsx',{'react':{},'./management.excel':{}});
 for(const [key,label] of Object.entries({'store:import':'Store import','store:export':'Store export','supply:import':'Supply import','supply:export':'Supply export','schedule:import':'Schedule import','schedule:export':'Schedule export',reportExport:'Report export'})){
   assert.equal(AVAILABLE_PAGES.includes(key),false);assert.equal(AVAILABLE_PAGES_SUPER.filter(p=>p===key).length,1);assert.equal(pageLabel(key),label);
 }
});
test('server low-stock events retain alert type and no synthetic daily duplicate',()=>{
 const {generateNotifications}=load('scenes/notifications/notifications.logic.jsx',{'react':{},'../../utils/settings':{},'../../utils/dateFormat':{formatDate:()=>''}});
 const createdAt=new Date().toISOString();
 const rows=generateNotifications({storeItems:[{quantity:0}],scheduleNotifs:[{_id:'one',type:'store',event:'store_low_stock',createdAt,read:true},{_id:'two',type:'supply',event:'machine_part_borrowed',createdAt},{_id:'three',type:'supply',event:'store_low_stock',createdAt},{_id:'four',type:'schedule',createdAt}]});
 assert.deepEqual(rows.map(r=>r.type),['alert','supply','alert','schedule']);assert.equal(rows[0].read,true);
 assert.equal(generateNotifications({storeItems:[{quantity:0}]}).length,0);
});
test('Store opens shared approval dialog and has no direct repayment call',()=>{
 const source=fs.readFileSync(path.join(root,'scenes/store/store.logic.jsx'),'utf8');
 const ui=fs.readFileSync(path.join(root,'scenes/store/store.jsx'),'utf8');
 assert.match(ui,/<RepaymentDialog open=\{settleDialog\.open\}/);assert.doesNotMatch(source,/\brepayOwed\b|\/supply\/owed\/repay/);assert.doesNotMatch(ui,/onReceiptPosted=/);
});
