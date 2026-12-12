import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { FolderKanban, GitPullRequest, Send, ArrowRight, Users, Activity, CheckCircle2, Target, Box } from 'lucide-react';
import api from '../api';
import AppShell from '../components/layout/AppShell';
import { GlassCard, PageHeader, Badge } from '../components/ui/Core';

export default function MemberDashboard(){
 const navigate=useNavigate();
 const [data,setData]=useState<any>(null);
 const [group,setGroup]=useState<any>(null);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState('');
 const version=useRef(0),saving=useRef(false),refreshing=useRef(false);
 const [refreshError,setRefreshError]=useState('');
 const load=async()=>{const request=++version.current;try{const [d,g]=await Promise.allSettled([api.get('/my-dashboard'),api.get('/group')]);if(request!==version.current)return;if(d.status==='rejected')throw d.reason;setData(d.value.data);if(g.status==='fulfilled')setGroup(g.value.data);setRefreshError(g.status==='rejected'?'Group data refresh delayed.':'');}catch(e:any){if(request===version.current)setRefreshError(e.response?.data?.error||'Unable to refresh your workspace.');}};
 useEffect(()=>{let alive=true;const refresh=async()=>{if(!alive||saving.current||refreshing.current||document.visibilityState!=='visible')return;refreshing.current=true;try{await load();}finally{refreshing.current=false;}};void refresh();const timer=window.setInterval(refresh,30000);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);return()=>{alive=false;version.current++;refreshing.current=false;window.clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};},[]);
 const action=async(id:string,endpoint:string,payload:any)=>{if(saving.current)return;saving.current=true;version.current++;setBusy(id);setError('');try{await api.post(endpoint,payload);await load();}catch(e:any){setError(e.response?.data?.error||'Unable to save your changes.');}finally{saving.current=false;setBusy('');}};
 const handleIdea=(e:FormEvent<HTMLFormElement>,id:string)=>{e.preventDefault();const f=new FormData(e.currentTarget);void action(id,'/projects/'+id+'/idea',{name:f.get('name'),domain:f.get('domain'),description:f.get('description'),expectedOutcome:f.get('description')});};
 const handleSubmit=(e:FormEvent<HTMLFormElement>,id:string)=>{e.preventDefault();const f=new FormData(e.currentTarget);void action(id,'/projects/'+id+'/submit',{githubUrl:f.get('githubUrl'),reportUrl:f.get('reportUrl')||''});};
 const handleContribution=(e:FormEvent<HTMLFormElement>,id:string)=>{e.preventDefault();const f=new FormData(e.currentTarget);void action(id,'/group/contributions/'+id+'/submit',{githubUrl:f.get('githubUrl'),branch:f.get('branch')});};
 if(!data)return <AppShell><div className="vibe-state glass-panel" role="status">{error||refreshError||'Loading your workspace…'}{(error||refreshError)&&<button onClick={()=>void load()}>Retry</button>}</div></AppShell>;
 const d=data.dashboard||{},growth=d.growth||{},profile=d.profile||{};
 const projects:any[]=[...(d.projects||[])].sort((a,b)=>(a.slot||0)-(b.slot||0));
 const managed=!!data.cycle?.managedWorkflow;
 const contributions:any[]=group?.contributions||[];
 const input='w-full px-3 py-3 rounded-xl border border-white/15 text-sm bg-black/20';
 const submit='vibe-action';
 const metrics=[{Icon:Target,label:'Project progress',value:(growth.individualProjectProgress||0)+'%'},{Icon:CheckCircle2,label:'Projects completed',value:(growth.individualProjectsCompleted||0)+' / 4'},{Icon:Activity,label:'Attendance',value:(d.attendance?.percentage||0)+'%'},{Icon:Users,label:'Group contributions',value:growth.groupContribution||0}];
 return <AppShell cycle={data.cycle}>
  <PageHeader title="Member Workspace" subtitle="Your monthly development cycle, contributions and progress"/>
  <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-7">{metrics.map(({Icon,label,value})=><GlassCard key={label} className="!p-4"><div className="flex items-center gap-3"><span className="vibe-float-icon"><Icon size={22}/></span><div><div className="text-2xl font-bold text-white">{value}</div><p className="text-xs text-cinematic-muted">{label}</p></div></div></GlassCard>)}</div>
  {(error||refreshError)&&<div role="alert" className="glass-panel-danger p-4 rounded-xl mb-4 text-cinematic-danger">{error||refreshError}</div>}
  <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
   <section className="xl:col-span-8 min-w-0">
    <div className="flex items-center justify-between mb-4"><h2 className="text-xl font-semibold">Project Continuum</h2><button className="vibe-panel-link" onClick={()=>navigate('/member/projects')}>All projects <ArrowRight size={15}/></button></div>
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">{Array.from({length:Math.max(4,projects.length)},(_,i)=>{const p=managed?projects.find(p=>Number(p.slot)===i+1):projects[i];const state=String(p?.currentStatus||p?.status||'').toUpperCase();const pct=Math.max(0,Math.min(100,Number(p?.managedWorkflow?p.progressPercentage:(p?.evaluation?.percentage??p?.progressPercentage??0))));return <GlassCard key={p?.id||i} className="gap-4"><div className="flex items-center justify-between gap-2"><span className="vibe-float-icon"><FolderKanban size={22}/></span><Badge variant={state==='COMPLETED'?'success':state==='MODIFICATION_REQUESTED'?'warning':'info'}>{p?(p.ideaApprovalStatus==='PENDING'?'AWAITING IDEA APPROVAL':p.ideaApprovalStatus==='CHANGES_REQUESTED'?'IDEA CHANGES REQUESTED':p.ideaApprovalStatus==='REJECTED'?'IDEA REJECTED':state.replaceAll('_',' ')):'UNASSIGNED'}</Badge></div><div><h3 className="text-lg font-semibold text-white">{p?.name||p?.title||p?.assignmentName||'Project '+(i+1)}</h3><p className="text-sm text-cinematic-muted mt-1">{p?.domain||'Individual project slot'}</p></div>
    {p?<><div><div className="flex justify-between text-xs text-cinematic-muted mb-2"><span>Completion</span><span>{pct}%</span></div><div className="vibe-progress"><span style={{width:pct+'%'}}/></div></div><p className="text-sm text-cinematic-text-2">{p.expectedOutcome||p.description||'No project description yet.'}</p>
    {!p.managedWorkflow&&state==='IDEA'&&<form className="space-y-3" onSubmit={e=>handleIdea(e,p.id)}><input name="name" aria-label="Project name" defaultValue={p.name||''} placeholder="Project name" className={input} required/><input name="domain" aria-label="Project domain" defaultValue={p.domain||''} placeholder="Domain / technology" className={input} required/><textarea name="description" aria-label="Expected outcome" defaultValue={p.description||p.expectedOutcome||''} placeholder="Expected outcome" className={input} required/><button className={submit} disabled={busy===p.id}><Send size={15}/> Submit idea</button></form>}
    {!p.managedWorkflow&&['DEVELOPMENT','DOCUMENTATION','MODIFICATION_REQUESTED','IN_PROGRESS'].includes(state)&&<form className="space-y-3" onSubmit={e=>handleSubmit(e,p.id)}><input name="githubUrl" type="url" aria-label="GitHub repository" placeholder="GitHub repository URL" className={input} defaultValue={p.githubUrl||''} required/><input name="reportUrl" type="url" aria-label="Report URL" placeholder="Report URL (optional)" className={input}/><button className={submit} disabled={busy===p.id}><Send size={15}/> Submit project</button></form>}
    {p.managedWorkflow&&<><p className="text-xs text-cinematic-muted">Deadline: {new Date(p.deadline).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})} · {(p.features||[]).filter((f:any)=>['IMPLEMENTED','VERIFIED'].includes(f.status)).length}/{(p.features||[]).length} features</p><button className="vibe-action self-start" onClick={()=>navigate('/member/projects')}>Manage project features <ArrowRight size={15}/></button></>}{p.githubUrl&&<a className="vibe-panel-link mt-auto" href={p.githubUrl} target="_blank" rel="noreferrer"><GitPullRequest size={15}/> View repository <ArrowRight size={13}/></a>}</>:<p className="text-sm text-cinematic-muted">No project record has been allocated to this slot. Contact your team lead.</p>}
    </GlassCard>;})}</div>
   </section>
   <aside className="xl:col-span-4 space-y-5 min-w-0">
     <GlassCard className="gap-4"><div className="flex items-center gap-3"><span className="vibe-float-icon purple"><Box size={23}/></span><div><h2 className="text-lg font-semibold">Group Mission</h2><p className="text-xs text-cinematic-muted">{group?.project?.name||'Current group project'}</p></div></div>
       {managed?<p className="text-sm text-cinematic-muted">View all assigned groups and update your assigned features in the group workspace.</p>:contributions.length?contributions.map(c=><div className="vibe-task-card" key={c.id}><Badge variant="info">{String(c.status||'assigned').replaceAll('_',' ')}</Badge><h3 className="font-semibold mt-2 mb-2">{c.task||c.title||'Contribution'}</h3>{c.description&&<p className="text-xs text-cinematic-muted mb-3">{c.description}</p>}{c.githubUrl?<a className="vibe-panel-link" href={c.githubUrl} target="_blank" rel="noreferrer">View submitted contribution <ArrowRight size={14}/></a>:<form className="space-y-3" onSubmit={e=>handleContribution(e,c.id)}><input name="githubUrl" type="url" aria-label="Pull request URL" className={input} placeholder="Pull request URL" required/><input name="branch" aria-label="Branch" className={input} placeholder="Branch name" required/><button className={submit} disabled={busy===c.id}><GitPullRequest size={15}/> Submit contribution</button></form>}</div>):<p className="text-sm text-cinematic-muted">No group contributions assigned yet.</p>}
       <button className="vibe-panel-link" onClick={()=>navigate('/member/group')}>Open group workspace <ArrowRight size={15}/></button>
     </GlassCard>
     <GlassCard className="gap-3"><h2 className="text-lg font-semibold">Growth indicators</h2><p className="text-sm text-cinematic-muted">{profile.name||'Member'} · {growth.status||'In progress'}</p>{(growth.growthIndicators||[]).map((s:string,i:number)=><p className="text-sm text-cinematic-success" key={i}>✓ {s}</p>)}{(growth.blockers||[]).map((s:string,i:number)=><p className="text-sm text-cinematic-warning" key={i}>• {s}</p>)}<button className="vibe-panel-link" onClick={()=>navigate('/member/growth')}>View growth <ArrowRight size={15}/></button></GlassCard>
   </aside>
  </div>
 </AppShell>;
}
