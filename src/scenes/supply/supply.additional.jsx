// Additional supply workflows, deliberately isolated from the original forms.
// Same requests, rules and button behaviour as before. Only the layout and look changed,
// to share the dialog kit in supply.ui.jsx with the new-supply form and the approvals list.
import { useEffect, useState, useRef } from 'react';
import { Box, Checkbox, FormControlLabel, MenuItem, Typography } from '@mui/material';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import RemoveCircleOutlineOutlinedIcon from '@mui/icons-material/RemoveCircleOutlineOutlined';
import UndoOutlinedIcon from '@mui/icons-material/UndoOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import AddOutlinedIcon from '@mui/icons-material/AddOutlined';
import { API_BASE } from './supply.owed';
import { api } from './supply.workflow';
import { getCurrentUser } from '../../utils/auth';
import {
  useKit, DialogFrame, Field, Notice, SectionHeading, Block, FileDrop, CancelButton, PrimaryButton,
  SecondaryButton, LinkButton, Tag, statusLook, NUMERIC,
} from './supply.ui';
import {sendRequest,sharedTransfer} from '../../utils/uploadTransfer';

const token=()=>({Authorization:`Bearer ${localStorage.getItem('token')}`});
export async function supplyCall(path,method='GET',body){
  const res=await sendRequest(`${API_BASE}${path}`,{method,headers:body instanceof FormData||body===undefined?token():{...token(),'Content-Type':'application/json'},body:body===undefined||body instanceof FormData?body:JSON.stringify(body),transfer:sharedTransfer}); // NFSR-SUP-006: progress + cancel when files are sent
  const data=await res.json();if(!res.ok)throw new Error(data.message??'Request failed.');return data;
}
const fd=(fields,files)=>{const d=new FormData();Object.entries(fields).forEach(([k,v])=>d.append(k,typeof v==='string'?v:JSON.stringify(v)));files.forEach(f=>d.append('files',f));return d;};
const key=()=>window.crypto?.randomUUID?.()??`${Date.now()}-${Math.random().toString(36).slice(2)}`;

// Value-based field: onChange receives the new value, not the event.
const Fv=({value,onChange,...props})=><Field value={value??''} onChange={e=>onChange(e.target.value)} {...props}/>;
// Two-column row that stacks on a phone.
const Row=({children,cols=2})=><Box sx={{display:'grid',gap:'14px',gridTemplateColumns:{xs:'1fr',sm:`repeat(${cols}, minmax(0, 1fr))`}}}>{children}</Box>;
const Evidence=({files,setFiles,required})=><FileDrop files={files} setFiles={setFiles} label="Attach supporting evidence" required={required} accept="" hint="Click to choose files, or drag them here"/>;
const Confirm=({checked,onChange,label})=>{const {ui,a11y}=useKit();return <Box sx={{border:`1px solid ${checked?a11y.link:ui.line}`,borderRadius:'8px',px:'12px',py:'2px'}}><FormControlLabel sx={{m:0}} control={<Checkbox size="small" checked={checked} onChange={e=>onChange(e.target.checked)}/>} label={label}/></Box>;};
const Note=({children})=>{const {a11y}=useKit();return <Typography fontSize="12.5px" color={a11y.muted} lineHeight={1.55}>{children}</Typography>;};
// A bordered list of text rows, for results and reports.
const RowList=({children})=>{const {ui}=useKit();return <Box sx={{border:`1px solid ${ui.line}`,borderRadius:'8px',overflow:'hidden','& > *:not(:first-of-type)':{borderTop:`1px solid ${ui.line}`}}}>{children}</Box>;};
const ListRow=({children,sub})=>{const {colors,a11y}=useKit();return <Box sx={{px:'14px',py:'10px',...NUMERIC}}><Typography fontSize="13px" color={colors.grey[100]} sx={{wordBreak:'break-word'}}>{children}</Typography>{sub&&<Typography fontSize="12px" color={a11y.muted} mt="2px" sx={{wordBreak:'break-word'}}>{sub}</Typography>}</Box>;};

function useAction(){const [busy,setBusy]=useState(false),[error,setError]=useState('');return {busy,error,run:async fn=>{setBusy(true);setError('');try{await fn();}catch(e){setError(e.message);}finally{setBusy(false);}}};}
const Shell=({title,subtitle,icon,onClose,action,children,busy,error})=>(
  <DialogFrame open onClose={onClose} busy={busy} title={title} subtitle={subtitle} icon={icon}
    actions={<><CancelButton disabled={busy} onClick={onClose}>Close</CancelButton>{action}</>}>
    {children}
    {error&&<Notice severity="error" role="alert">{error}</Notice>}
  </DialogFrame>
);

export function WriteOffDialog({onClose,onSubmitted}){
  const a=useAction(),[obs,setObs]=useState([]),[files,setFiles]=useState([]),[confirmed,setConfirmed]=useState(false);
  const [fields,setFields]=useState({obligationId:'',quantity:'',reason:'',authorityType:'',authorityReference:'',recoveryEvidence:'',financialReferenceApplicable:'',financialReference:''});const idem=useRef(key());
  useEffect(()=>{a.run(async()=>setObs(await api.obligations()));},[]); // eslint-disable-line react-hooks/exhaustive-deps
  const set=(k,v)=>setFields(f=>({...f,[k]:v}));
  return <Shell title="Request an obligation write-off" subtitle="Sent for approval" icon={<RemoveCircleOutlineOutlinedIcon/>} onClose={onClose} {...a}
    action={<PrimaryButton busy={a.busy} disabled={a.busy||!confirmed||!files.length} onClick={()=>a.run(async()=>{const r=await supplyCall('/supply/owed/write-off','POST',fd({...fields,stockTreatment:'debt_only',idempotencyKey:idem.current},files));onSubmitted(r.message);onClose();})}>Send for approval</PrimaryButton>}>
    <Notice severity="warning">This reduces debt only. It does not receive or restore any physical stock. A different Super Admin must approve.</Notice>
    <SectionHeading>Obligation</SectionHeading>
    <Fv select label="Outstanding obligation" value={fields.obligationId} onChange={v=>set('obligationId',v)}>{obs.map(o=><MenuItem key={o.id} value={o.id}>{o.refNo} · {o.sourceClient?.companyName} {o.sourceMachineSerial} · {o.goodsSupplied} · {o.outstanding} owed</MenuItem>)}</Fv>
    <Row><Fv label="Quantity to write off" type="number" value={fields.quantity} onChange={v=>set('quantity',v)} inputProps={{min:1,step:1}}/>
      <Fv select label="Financial reference applicable?" value={fields.financialReferenceApplicable} onChange={v=>set('financialReferenceApplicable',v)}><MenuItem value="true">Yes</MenuItem><MenuItem value="false">No</MenuItem></Fv></Row>
    <Fv label="Reason" multiline minRows={2} value={fields.reason} onChange={v=>set('reason',v)}/>
    <SectionHeading>Authority</SectionHeading>
    <Row><Fv select label="Authority type" value={fields.authorityType} onChange={v=>set('authorityType',v)}><MenuItem value="lender_consent">Lender consent</MenuItem><MenuItem value="contractual_legal_authority">Contractual or legal authority</MenuItem></Fv>
      <Fv label="Authority document reference" value={fields.authorityReference} onChange={v=>set('authorityReference',v)}/></Row>
    <Fv label="Evidence of unsuccessful recovery (reference and details)" multiline minRows={2} value={fields.recoveryEvidence} onChange={v=>set('recoveryEvidence',v)}/>
    <Fv label="Financial reference (where applicable)" value={fields.financialReference} onChange={v=>set('financialReference',v)}/>
    <Evidence files={files} setFiles={setFiles} required/>
    <Confirm checked={confirmed} onChange={setConfirmed} label="I confirm the stock treatment is debt-only."/>
  </Shell>;
}
export function BulkReversalDialog({rows,onClose,onSubmitted}){
  const a=useAction(),[mode,setMode]=useState('lines'),[reasonType,setReasonType]=useState('returned_goods'),[reason,setReason]=useState(''),[restore,setRestore]=useState(''),[files,setFiles]=useState([]),[preview,setPreview]=useState(null),[confirmed,setConfirmed]=useState(false);const idem=useRef(key());
  const items=mode==='lines'?rows.map(r=>({supplyId:r.entryId,lineId:r.id})): [...new Set(rows.map(r=>r.entryId))].map(supplyId=>({supplyId}));
  const fields={items,reasonType,reason,restoreStock:restore==='yes'};
  const reset=fn=>v=>{fn(v);setPreview(null);setConfirmed(false);};
  return <Shell title="Bulk reversal request" subtitle="Sent for approval" icon={<UndoOutlinedIcon/>} onClose={onClose} {...a} action={<>
    <SecondaryButton disabled={a.busy||!restore||!items.length||items.length>100} onClick={()=>a.run(async()=>{setConfirmed(false);setPreview((await supplyCall('/supply/bulk-reversals/preview','POST',fields)).items);})}>Preview eligibility</SecondaryButton>
    <PrimaryButton danger busy={a.busy} disabled={a.busy||!confirmed||!files.length||!preview?.some(i=>i.eligible)||reason.trim().length<3} onClick={()=>a.run(async()=>{const r=await supplyCall('/supply/bulk-reversals','POST',fd({...fields,confirmed:true,idempotencyKey:idem.current},files));onSubmitted(r.message);onClose();})}>Send batch for approval</PrimaryButton></>}>
    <Notice severity="info">{items.length} selected {mode}. Maximum 100. Each item is rechecked and processed independently after a second Super Admin approves.</Notice>
    <Row><Fv select label="Reverse" value={mode} onChange={reset(setMode)}><MenuItem value="lines">Selected lines only</MenuItem><MenuItem value="entries">Entire selected entries (all still-posted lines)</MenuItem></Fv>
      <Fv select label="Reason type" value={reasonType} onChange={reset(setReasonType)}><MenuItem value="returned_goods">Returned goods</MenuItem><MenuItem value="erroneous_posting">Erroneous posting</MenuItem></Fv></Row>
    <Fv label="Reason" multiline minRows={2} value={reason} onChange={reset(setReason)}/>
    <Fv select label="Restore stock?" value={restore} onChange={reset(setRestore)}><MenuItem value="yes">Yes</MenuItem><MenuItem value="no">No (not permitted for machine parts)</MenuItem></Fv>
    <Evidence files={files} setFiles={setFiles}/>
    {preview&&<><SectionHeading>Eligibility preview</SectionHeading>
      <Box display="flex" flexDirection="column" gap="8px">{preview.map((p,i)=><Notice key={i} severity={p.eligible?'success':'warning'}>{rows.find(r=>String(r.entryId)===p.supplyId)?.refNo??p.supplyId}{p.lineId?` / ${p.lineId}`:''}: {p.eligible?`Eligible (${p.lineIds.length} lines)`:p.message}</Notice>)}</Box>
      <Confirm checked={confirmed} onChange={setConfirmed} label="I confirm the preview and the selected stock treatment."/></>}
  </Shell>;
}
const IMPORT_HEADERS=['Entry Key','Recipient','Supply Date','Item Type','Serial or Stock Code','Quantity','Taken From','Source','Justification','Attachment File Names','Impact Assessment','Backdate Reason'];
const saveText=(text,name,type='text/csv')=>{const u=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
export function SupplyImportDialog({onClose,onSubmitted}){
  const {colors,ui,a11y}=useKit();
  const a=useAction(),[sheet,setSheet]=useState(null),[files,setFiles]=useState([]),[preview,setPreview]=useState(null),[report,setReport]=useState(null),[ack,setAck]=useState(false),[batchId,setBatchId]=useState(()=>key());
  const reset=()=>{setPreview(null);setReport(null);setAck(false);};
  const payload=()=>{const d=new FormData();d.append('sheet',sheet);files.forEach(f=>d.append('attachments',f));d.append('batchId',batchId);d.append('acknowledged',String(ack));if(preview?.previewToken)d.append('previewToken',preview.previewToken);return d;};
  const runPreview=()=>a.run(async()=>{setPreview(await supplyCall('/supply/import/preview','POST',payload()));setAck(false);});
  const confirm=()=>a.run(async()=>{setReport(await supplyCall('/supply/import/confirm','POST',payload()));onSubmitted('Import entries submitted for independent approval.');});
  const refresh=()=>a.run(async()=>setReport(await supplyCall('/supply/import/'+encodeURIComponent(batchId))));
  const cancel=()=>a.run(async()=>{if(!window.confirm('Cancel all still-pending entries? Posted entries will remain.'))return;setReport(await supplyCall('/supply/import/'+encodeURIComponent(batchId)+'/cancel','POST',{}));onSubmitted('Pending import entries cancelled.');});
  const template=()=>a.run(async()=>{const XLSX=await import('xlsx'),wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([IMPORT_HEADERS]),'Supply');XLSX.writeFile(wb,'supply_import.xlsx');});
  const errors=report?.errors??preview?.errors??[];
  const close=()=>{if(!report&&(sheet||files.length)&&!window.confirm('Discard selected import files and preview?'))return;onClose();};
  const KEYS=['Posted','Awaiting approval','Rejected','Skipped','Failed','Cancelled','Expired','Unprocessed'];
  return <Shell title="Grouped supply import" subtitle="Bulk upload of supply entries" icon={<UploadFileOutlinedIcon/>} onClose={close} {...a}
    action={!report&&<PrimaryButton busy={a.busy} disabled={a.busy||!preview||!preview.entries.some(e=>!e.errors.length)||preview.fileErrors?.length>0||(preview.entries.some(e=>e.warning)&&!ack)} onClick={confirm}>Confirm valid entries</PrimaryButton>}>
    <Notice severity="info">CSV or XLSX, 500 rows and 5 MB maximum. Rows with the same Entry Key form one entry. Use ISO dates, source values general_stock, own_allocation, other_client or machine; use the machine assignment ID in Taken From for machine stock. Separate attachment names with semicolons. Confirmation never posts stock.</Notice>
    <Box display="flex" gap="8px" flexWrap="wrap">
      <LinkButton startIcon={<DownloadOutlinedIcon/>} onClick={template}>XLSX template</LinkButton>
      <LinkButton startIcon={<DownloadOutlinedIcon/>} onClick={()=>saveText(IMPORT_HEADERS.join(',')+'\n','supply-import.csv')}>CSV template</LinkButton>
    </Box>
    {!report&&<>
      <SectionHeading>Files</SectionHeading>
      <Fv label="Batch ID (keep for recovery)" value={batchId} onChange={v=>{setBatchId(v);reset();}}/>
      <Box display="flex" gap="8px"><SecondaryButton disabled={a.busy} onClick={refresh}>Find existing batch</SecondaryButton><SecondaryButton disabled={a.busy} onClick={()=>{setBatchId(key());reset();}}>New batch ID</SecondaryButton></Box>
      <FileDrop files={sheet?[sheet]:[]} setFiles={fs=>{setSheet(fs[0]??null);reset();}} multiple={false} accept=".csv,.xlsx" disabled={a.busy} label="Choose spreadsheet" hint="CSV or XLSX. Click to choose, or drag it here"/>
      <FileDrop files={files} setFiles={fs=>{setFiles(fs);reset();}} accept=".pdf,.png,.jpg,.jpeg,.docx,.xlsx,.zip" disabled={a.busy} label="Choose attachments or one ZIP" hint="Optional. Click to choose files, or drag them here"/>
      <Box><SecondaryButton startIcon={<SearchOutlinedIcon/>} disabled={a.busy||!sheet} onClick={runPreview}>Validate preview</SecondaryButton></Box>
    </>}
    {preview&&!report&&<><SectionHeading>Preview</SectionHeading>
      <Box role="status"><RowList>{preview.entries.map(e=>{const bad=e.errors.length>0;const look=statusLook(bad?'rejected':'posted',colors,a11y);return <ListRow key={e.key} sub={`Rows ${e.rows.join(', ')} · ${e.attachments.join(', ')||'No attachments'}`}>
        <Box component="span" display="inline-flex" alignItems="center" gap="8px" flexWrap="wrap"><b>{e.key}</b><Tag label={bad?'Invalid':'Valid'} bg={look.bg} color={look.text}/>{e.warning&&<Tag label="Possible duplicate" color={a11y.danger} border={colors.redAccent[500]}/>}</Box></ListRow>;})}</RowList></Box>
      {preview.entries.some(e=>e.warning)&&<Confirm checked={ack} onChange={setAck} label="I acknowledge possible duplicate entries"/>}</>}
    {report&&<><SectionHeading right={<Typography fontSize="12px" color={a11y.muted} sx={NUMERIC}>Batch ID: {batchId}</Typography>}>Import report · {report.status}</SectionHeading>
      <Box role="status" sx={{display:'grid',gap:'10px',gridTemplateColumns:{xs:'repeat(2, minmax(0, 1fr))',sm:'repeat(3, minmax(0, 1fr))'}}}>{KEYS.map(k=><Box key={k} sx={{border:`1px solid ${ui.line}`,borderRadius:'8px',px:'14px',py:'10px',backgroundColor:ui.wash}}><Typography fontSize="12px" color={a11y.muted}>{k}</Typography><Typography fontSize="14px" fontWeight={700} color={colors.grey[100]} sx={NUMERIC}>{report.counts[k]?.entries??0} entries / {report.counts[k]?.lines??0} lines</Typography></Box>)}</Box>
      <RowList>{report.entries.map(e=><ListRow key={e.key}>{e.key} · {e.status} · ID {e.entryId??'-'} · attachments {e.attachments} {e.reason??''}</ListRow>)}</RowList>
      <Box display="flex" gap="8px" flexWrap="wrap"><SecondaryButton onClick={refresh}>Refresh report</SecondaryButton>{report.status==="interrupted"&&<SecondaryButton onClick={()=>{setReport(null);setPreview(null);setAck(false);}}>Resume with same files</SecondaryButton>}<SecondaryButton onClick={cancel} sx={{color:a11y.danger,borderColor:colors.redAccent[500]}}>Cancel unposted entries</SecondaryButton></Box></>}
    {!!errors.length&&<Block role="alert" title="Validation errors" accent={colors.redAccent[400]} right={<LinkButton startIcon={<DownloadOutlinedIcon/>} onClick={()=>saveText(['Entry,Row,Field,Reason',...errors.map(e=>[e.entry,e.row,e.field,e.reason].map(v=>'"'+String(v??'').replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"').join(','))].join('\n'),'import-errors.csv')}>Download errors</LinkButton>}>
      <Box display="flex" flexDirection="column" gap="6px">{errors.map((e,i)=><Note key={i}>{e.entry||'File'} · row {e.row??'-'} · {e.field}: {e.reason}</Note>)}</Box></Block>}
  </Shell>;
}
export function SupplyLedgerDialog({onClose,clients}){
  const {colors,ui,a11y}=useKit();
  const a=useAction(),[query,setQuery]=useState({type:'all',client:'',machine:'',part:'',from:'',to:''}),[data,setData]=useState(null),[page,setPage]=useState(1),[statusRows,setStatusRows]=useState(null);
  const set=(k,v)=>setQuery(q=>({...q,[k]:v}));const load=(p=1)=>a.run(async()=>{const params=new URLSearchParams({...Object.fromEntries(Object.entries(query).filter(([,v])=>v)),page:p});setData(await supplyCall(`/supply/ledger?${params}`));setPage(p);});
  useEffect(()=>{load();},[]); // eslint-disable-line react-hooks/exhaustive-deps
  const person=u=>u?.firstName?`${u.firstName} ${u.surname??''}`:'Unknown / legacy';
  return <Shell title="Supply obligation ledger" subtitle="Borrowing, repayments, reversals and write-offs" icon={<ReceiptLongOutlinedIcon/>} onClose={onClose} {...a}>
    <SectionHeading>Filters</SectionHeading>
    <Row><Fv select label="Lending client" value={query.client} onChange={v=>set('client',v)}><MenuItem value="">All authorized clients</MenuItem>{clients.map(c=><MenuItem key={c.id??c._id} value={c.id??c._id}>{c.companyName}</MenuItem>)}</Fv>
      <Fv select label="Event type" value={query.type} onChange={v=>set('type',v)}>{['all','borrowed_out','settled','reversed','settlement_reversed','write_off','approval'].map(t=><MenuItem key={t} value={t}>{({settled:'Physical repayment',write_off:'Debt write-off',all:'All events',approval:'Approval events'})[t]??t}</MenuItem>)}</Fv></Row>
    <Row><Fv label="Machine serial" value={query.machine} onChange={v=>set('machine',v)}/><Fv label="Part / serial / stock code" value={query.part} onChange={v=>set('part',v)}/></Row>
    <Row cols={3}><Fv type="date" label="From" value={query.from} onChange={v=>set('from',v)}/><Fv type="date" label="To" value={query.to} onChange={v=>set('to',v)}/>
      <Box display="flex" alignItems="center" gap="8px" flexWrap="wrap"><PrimaryButton busy={a.busy} onClick={()=>load()} disabled={a.busy}>Filter</PrimaryButton>
        <SecondaryButton disabled={a.busy} onClick={()=>a.run(async()=>setStatusRows(await supplyCall("/supply/obligations?status=all")))}>All obligation statuses</SecondaryButton></Box></Row>
    {statusRows&&<Box sx={{maxHeight:240,overflow:'auto'}}><RowList>{statusRows.map(o=><ListRow key={o.id}>{o.refNo} · {o.sourceClient?.companyName} {o.sourceMachineSerial} · {o.stockCode||o.serialNumber} · {o.settlementStatus} · {o.outstanding}/{o.quantity}</ListRow>)}</RowList></Box>}
    {data&&<><SectionHeading>Debt movements</SectionHeading>
      {!data.movements.length&&<Note>No debt movements match these filters.</Note>}
      <Box display="flex" flexDirection="column" gap="10px">{data.movements.map(r=><Block key={r._id} accent={r.type==='write_off'?colors.redAccent[400]:a11y.link}>
        <Typography fontSize="13.5px" fontWeight={600} color={colors.grey[100]} sx={{wordBreak:'break-word'}}>{r.type==='write_off'?'Write-off (no physical receipt)':r.type} · {r.qtyChange} · {r.client?.companyName} {r.sourceMachineSerial} · {r.serialNumber} · {r.goodsSupplied}</Typography>
        <Note>{new Date(r.createdAt).toLocaleString()} · {person(r.createdBy)} · {r.note||'No note'} · obligation {r.obligation?._id??'legacy'} · approval {r.approval?.refNo??'legacy'} · supply {r.relatedSupply??'-'} · line {r.relatedLine??'-'} · source {r.sourceKind||'original allocation'}</Note>
        {r.writeOff&&<Note>{r.writeOff.authorityType} · {r.writeOff.authorityReference} · {r.writeOff.recoveryEvidence} · financial reference {r.writeOff.financialReference||'not provided'}</Note>}</Block>)}</Box>
      <SectionHeading>Approval history</SectionHeading>
      {!data.approvals.length&&<Note>No approval events match these filters.</Note>}
      <Box display="flex" flexDirection="column" gap="10px">{data.approvals.map(r=><Block key={r._id}>
        <Typography fontSize="13.5px" fontWeight={600} color={colors.grey[100]}>{r.action} · {person(r.actor)} · {new Date(r.createdAt).toLocaleString()}</Typography>
        <Note>Approval {r.details?.approval} · {r.details?.reason||r.details?.note||''}</Note>
        {r.details?.ledgerSources?.map((s,i)=><Note key={i}>{s.stockCode} {s.serialNumber} {s.sourceMachineSerial} {s.goodsSupplied} · client {s.client} · supply {s.supply}</Note>)}</Block>)}</Box>
      <Box display="flex" alignItems="center" justifyContent="space-between" pt="12px" sx={{borderTop:`1px solid ${ui.line}`}}>
        <SecondaryButton disabled={page<=1||a.busy} onClick={()=>load(page-1)}>Previous</SecondaryButton>
        <Typography fontSize="13px" color={a11y.muted} sx={NUMERIC}>Page {page}</Typography>
        <SecondaryButton disabled={!data.hasMore||a.busy} onClick={()=>load(page+1)}>Next</SecondaryButton></Box></>}
  </Shell>;
}
export function ReminderSettingsDialog({onClose,clients,onSubmitted}){
  const a=useAction(),[users,setUsers]=useState([]),[fields,setFields]=useState({overdueDays:14,intervalDays:7,designatedSuperAdmin:'',borrowerContacts:[]});
  const set=(k,v)=>setFields(f=>({...f,[k]:v}));
  useEffect(()=>{a.run(async()=>{const [cfg,u]=await Promise.all([supplyCall('/supply/reminder-settings'),supplyCall('/auth/users')]);setFields({...cfg,designatedSuperAdmin:cfg.designatedSuperAdmin??''});setUsers(Array.isArray(u)?u.filter(x=>x.isApproved!==false&&x.isActive!==false):[]);});},[]); // eslint-disable-line react-hooks/exhaustive-deps
  const userLabel=u=>`${u.firstName} ${u.surname} (${u.email})`;
  const contact=(client,user)=>setFields(f=>({...f,borrowerContacts:[...f.borrowerContacts.filter(c=>String(c.client)!==String(client)),...(user?[{client,user}]:[])]}));
  return <Shell title="Aged obligation reminders" subtitle="When and to whom overdue obligations are flagged" icon={<NotificationsActiveOutlinedIcon/>} onClose={onClose} {...a}
    action={<PrimaryButton busy={a.busy} disabled={a.busy} onClick={()=>a.run(async()=>{await supplyCall('/supply/reminder-settings','PUT',{...fields,overdueDays:Number(fields.overdueDays),intervalDays:Number(fields.intervalDays)});onSubmitted('Reminder settings saved and audited.');onClose();})}>Save settings</PrimaryButton>}>
    <Notice severity="info">Reminders go to Admins and Super Admins. At day 30, only the designated Super Admin and the explicitly authorized borrower contact receive escalation. Confirm each client mapping before saving.</Notice>
    <SectionHeading>Timing</SectionHeading>
    <Row><Fv type="number" label="Overdue threshold (calendar days)" value={fields.overdueDays} onChange={v=>set('overdueDays',v)}/><Fv type="number" label="Repeat interval (calendar days)" value={fields.intervalDays} onChange={v=>set('intervalDays',v)}/></Row>
    <SectionHeading>Escalation</SectionHeading>
    <Fv select label="Designated Super Admin" value={fields.designatedSuperAdmin} onChange={v=>set('designatedSuperAdmin',v)}><MenuItem value="">Not configured</MenuItem>{users.filter(u=>u.role==='superadmin').map(u=><MenuItem key={u.id??u._id} value={u.id??u._id}>{userLabel(u)}</MenuItem>)}</Fv>
    <SectionHeading>Authorized borrower contacts</SectionHeading>
    <Box display="flex" flexDirection="column" gap="14px">{clients.map(c=>{const id=c.id??c._id;return <Fv key={id} select label={c.companyName} value={fields.borrowerContacts.find(x=>String(x.client)===String(id))?.user??''} onChange={v=>contact(id,v)}><MenuItem value="">Not configured</MenuItem>{users.map(u=><MenuItem key={u.id??u._id} value={u.id??u._id}>{userLabel(u)}</MenuItem>)}</Fv>;})}</Box>
  </Shell>;
}

// Accounting periods (FSR-SUP-003): Super Admin creates, closes, locks; reopening needs a reason and a DIFFERENT Super Admin.
const STATUS_LABEL={open:'Open',closed:'Closed',locked:'Locked (permanent)'};
const PERIOD_LOOK={open:'posted',closed:'pending_approval',locked:'withdrawn'};
export function AccountingPeriodsDialog({onClose}){
  const {colors,a11y}=useKit();
  const a=useAction(),[data,setData]=useState({today:'',periods:[]}),[range,setRange]=useState({startKey:'',endKey:''}),[reason,setReason]=useState({}),[notice,setNotice]=useState('');
  const me=String(getCurrentUser()?._id??getCurrentUser()?.id??'');
  const load=()=>a.run(async()=>setData(await supplyCall('/supply/periods')));
  useEffect(()=>{load();},[]); // eslint-disable-line react-hooks/exhaustive-deps
  const act=(path,method,body,after)=>a.run(async()=>{const r=await supplyCall(path,method,body);if(after)setNotice(after(r));setData(await supplyCall('/supply/periods'));});
  return <Shell title="Accounting periods" subtitle="Open, close and lock posting periods" icon={<EventAvailableOutlinedIcon/>} onClose={onClose} {...a}>
    <Notice severity="info">Nothing can be posted into a closed period. Requests still waiting for approval stay pending and post into the next open period when approved. Reopening needs a written reason and approval by a different Super Admin. Locking is permanent.</Notice>
    {notice&&<Notice severity="success" role="status" onClose={()=>setNotice('')}>{notice}</Notice>}
    <SectionHeading>New period</SectionHeading>
    <Row cols={3}>
      <Fv type="date" label="Start (inclusive)" value={range.startKey} onChange={v=>setRange(r=>({...r,startKey:v}))}/>
      <Fv type="date" label="End (inclusive)" value={range.endKey} onChange={v=>setRange(r=>({...r,endKey:v}))}/>
      <Box display="flex" alignItems="center"><PrimaryButton startIcon={<AddOutlinedIcon/>} busy={a.busy} disabled={a.busy||!range.startKey||!range.endKey} onClick={()=>act('/supply/periods','POST',range,()=>{setRange({startKey:'',endKey:''});return 'Period created (open).';})}>Create period</PrimaryButton></Box>
    </Row>
    <SectionHeading>Periods</SectionHeading>
    {!data.periods.length&&<Note>No periods yet. Create one (for example a calendar month), then close it when finance has finished with it.</Note>}
    {data.periods.map(p=>{const req=p.reopenRequest,mine=req&&String(req.requestedBy)===me;const look=statusLook(PERIOD_LOOK[p.status]??'withdrawn',colors,a11y);return <Block key={p._id} accent={look.edge}
      title={`${p.startKey} to ${p.endKey}`} right={<Tag label={STATUS_LABEL[p.status]??p.status} bg={look.bg} color={look.text}/>}>
      {p.closedAt&&<Note>Closed {new Date(p.closedAt).toLocaleString()}</Note>}
      <Box display="flex" gap="8px" flexWrap="wrap" alignItems="flex-start">
        {p.status==='open'&&<SecondaryButton disabled={a.busy} onClick={()=>{if(window.confirm(`Close ${p.startKey} to ${p.endKey}? Nothing can be posted into it until it is reopened.`))act(`/supply/periods/${p._id}/close`,'POST',{},r=>`Period closed. ${r.pendingRequests} request(s) are still pending and will post into the next open period.`);}}>Close period</SecondaryButton>}
        {p.status==='closed'&&!req&&<Box width="100%" display="flex" gap="8px" flexWrap="wrap" alignItems="center"><Box flex="1 1 280px"><Fv label="Reason to reopen (10-500 characters)" value={reason[p._id]??''} onChange={v=>setReason(x=>({...x,[p._id]:v}))}/></Box>
          <SecondaryButton disabled={a.busy||(reason[p._id]??'').trim().length<10} onClick={()=>act(`/supply/periods/${p._id}/reopen-request`,'POST',{reason:reason[p._id]},()=>'Reopen requested. A different Super Admin must approve it.')}>Request reopen</SecondaryButton>
          <SecondaryButton disabled={a.busy} sx={{color:a11y.danger,borderColor:colors.redAccent[500]}} onClick={()=>{if(window.confirm('Lock this period permanently? A locked period can never be reopened.'))act(`/supply/periods/${p._id}/lock`,'POST',{},()=>'Period locked.');}}>Lock permanently</SecondaryButton></Box>}
        {p.status==='closed'&&req&&<Box width="100%"><Note>Reopen requested{mine?' by you':''}: {req.reason}</Note>
          <Box display="flex" gap="8px" flexWrap="wrap" mt="10px">
            <PrimaryButton disabled={a.busy||mine} onClick={()=>act(`/supply/periods/${p._id}/reopen-approve`,'POST',{},()=>'Period reopened.')}>{mine?'Waiting for a different Super Admin':'Approve reopen'}</PrimaryButton>
            <SecondaryButton disabled={a.busy} onClick={()=>act(`/supply/periods/${p._id}/reopen-reject`,'POST',{},()=>mine?'Reopen request withdrawn.':'Reopen request rejected.')}>{mine?'Withdraw request':'Reject'}</SecondaryButton></Box></Box>}
      </Box></Block>;})}
  </Shell>;
}
