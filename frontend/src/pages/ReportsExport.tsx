import { useEffect, useState } from 'react';
import { csvCell, downloadReport, type ProgressReport } from '../utils/progressReport';
import AppShell from '../components/layout/AppShell';
import { GlassCard, PageHeader } from '../components/ui/Core';
import api from '../api';
import { Download, FileSpreadsheet, Users, FolderKanban, FileText } from 'lucide-react';

export default function ReportsExport(){
 const member=JSON.parse(localStorage.getItem('user')||'null')?.role==='member';
 const [busy,setBusy]=useState('');
 const [message,setMessage]=useState('');
 const [failed,setFailed]=useState(false);
 const role=JSON.parse(localStorage.getItem('user')||'null')?.role;
 const canReport=['team_lead','co_lead','member'].includes(role);
 const [cycles,setCycles]=useState<any[]>([]);
 const [cycleId,setCycleId]=useState('');
 useEffect(()=>{if(role==='team_lead'||role==='co_lead')api.get('/workflow').then(r=>setCycles(Array.isArray(r.data.cycles)?r.data.cycles:[])).catch(()=>{});},[role]);
 const detailed=async(format:'html'|'csv')=>{
  setBusy('detailed-'+format);setFailed(false);setMessage('');
  try{const r=await api.get<ProgressReport>('/reports/progress',{params:cycleId?{cycleId}:{}});downloadReport(r.data,format);setMessage('Detailed progress report downloaded.');}
  catch(e:any){setFailed(true);setMessage(e.response?.data?.error||'Unable to generate detailed progress report.');}finally{setBusy('');}
 };
 const downloadCSV=async(type:string)=>{
  setBusy(type);setFailed(false);setMessage('');
  try{
   const r=await api.get(type==='members'?'/members':'/projects');
   const data=Array.isArray(r.data)?r.data:[];
   const rows=data.map(x=>type==='members'?{Name:x.name,Attendance:x.growth?.attendance,Progress:x.growth?.individualProjectProgress,Completed:x.growth?.individualProjectsCompleted,Participation:x.participation?.participationPercentage,OpenModifications:x.openModifications,Status:x.growth?.status}:{Name:x.name||x.title,Domain:x.domain,Member:x.memberName,Status:x.currentStatus||x.status,Progress:x.progressPercentage,Deadline:x.deadline,'GitHub repository URL':x.githubUrl||'Not submitted'});
   if(!rows.length){setMessage('No records available to export.');return;}
   const headers=Object.keys(rows[0]);
   const csv=[headers.map(csvCell).join(','),...rows.map(row=>headers.map(h=>csvCell((row as any)[h])).join(','))].join('\r\n');
   const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
   const a=document.createElement('a');a.href=url;a.download=type+'_export_'+new Date().toISOString().slice(0,10)+'.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
   setMessage('CSV report prepared.');
  }catch(e:any){setFailed(true);setMessage(e.response?.data?.error||'Unable to generate report.');}finally{setBusy('');}
 };
 const options=[...(!member?[{id:'members',Icon:Users,title:'Member Progress Report',desc:'Export attendance, project progress, participation, status and open modifications.'}]:[]),{id:'projects',Icon:FolderKanban,title:'Projects Pipeline Report',desc:'Export project names, domains, current status, deadlines and GitHub repository links.'}];
 return <AppShell><PageHeader title="Reports & Data Export" subtitle="Download operational reports for the current development cycle"/>
 {message&&<div role="status" className={(failed?'glass-panel-danger':'glass-panel')+' p-4 rounded-xl mb-5'}>{message}</div>}
 <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">{canReport&&<GlassCard className="!p-7 gap-5 lg:col-span-2"><div className="flex items-center justify-between gap-3"><span className="vibe-float-icon purple"><FileText size={27}/></span><span className="vibe-live">Detailed report</span></div><div><h2 className="text-xl font-bold mb-2">{member?'My Development Progress Report':'Complete Team Progress Report'}</h2><p className="text-sm text-cinematic-muted leading-relaxed">Download one report containing {member?'your':'all team members’'} progress, project ideas, feature implementation, deadlines, clickable GitHub repository links, group contributions, verification, attendance and modifications.</p></div><div className="vibe-task-card flex flex-col gap-2"><strong className="text-sm">Report period</strong>{!member?<select aria-label="Report cycle" className="w-full max-w-sm bg-cinematic-surface-2/50 border border-white/15 rounded-xl p-2 text-sm" value={cycleId} onChange={e=>setCycleId(e.target.value)} disabled={!!busy}><option value="">Current cycle</option>{cycles.filter(c=>c.status!=='active').sort((a,b)=>b.year-a.year||b.month-a.month).map(c=><option key={c.id} value={c.id}>{String(c.month).padStart(2,'0')}/{c.year} · {c.status}</option>)}</select>:<p className="text-sm text-cinematic-muted">Current cycle · personal records only</p>}<p className="text-xs text-cinematic-muted">HTML includes clickable GitHub links and can be opened offline or printed to PDF. CSV includes full repository URLs for Excel and other spreadsheet apps.</p></div><div className="flex flex-wrap gap-3"><button className="vibe-action" disabled={!!busy} onClick={()=>void detailed('html')}><Download size={17}/>{busy==='detailed-html'?'Preparing…':'Download full report'}</button><button className="vibe-action" disabled={!!busy} onClick={()=>void detailed('csv')}><FileSpreadsheet size={17}/>{busy==='detailed-csv'?'Preparing…':'Download detailed CSV'}</button></div></GlassCard>}{options.map(({id,Icon,title,desc})=><GlassCard key={id} className="!p-7 gap-5"><div className="flex justify-between items-center"><span className={'vibe-float-icon '+(id==='projects'?'purple':'')}><Icon size={26}/></span><span className="vibe-live">CSV format</span></div><div><h2 className="text-xl font-bold mb-2">{title}</h2><p className="text-sm text-cinematic-muted leading-relaxed">{desc}</p></div><div className="vibe-task-card flex items-center gap-3"><FileSpreadsheet size={24} className="text-cinematic-success"/><div className="text-sm"><strong>Spreadsheet-compatible</strong><p className="text-xs text-cinematic-muted">Current records · comma-separated values</p></div></div><button className="vibe-action self-start" disabled={!!busy} onClick={()=>void downloadCSV(id)}><Download size={17}/>{busy===id?'Preparing…':'Download CSV'}</button></GlassCard>)}</div>
 </AppShell>;
}
