import { Router } from 'express';
import { db } from '../firebase';
import { monthlyProgress } from '../services/monthlyProgress';
import { authenticate, requireRole, type AuthRequest } from '../auth';

export const progressReportsRouter=Router();
const collection=(name:string)=>db.collection('vibe_'+name);
const rows=(snap:any):any[]=>snap.docs.map((d:any)=>({...d.data(),id:d.id}));
const number=(v:any)=>Math.max(0,Math.min(100,Number.isFinite(Number(v))?Math.round(Number(v)):0));
const fmt=(v:any)=>typeof v==='string'&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'}):'';
const date=(v:any)=>typeof v==='string'&&Number.isFinite(Date.parse(v))?new Date(new Date(v).getTime()+330*60000).toISOString().slice(0,10):'';
const state=(v:any)=>String(v||'').replaceAll('_',' ');
const isDone=(f:any)=>['IMPLEMENTED','VERIFIED','SUBMITTED'].includes(f.status);
const isVerified=(f:any)=>f.status==='VERIFIED';
const pending=(m:any)=>['OPEN','IN_PROGRESS','SUBMITTED'].includes(String(m.status).toUpperCase());
const average=(items:any[])=>items.length?Math.round(items.reduce((s,p)=>s+number(p.progressPercentage),0)/items.length):0;
const label=(p:any)=>p.name||p.title||p.assignmentName||p.groupName||'Awaiting idea';
const slot=(p:any)=>p.type==='group'?'Group':p.assignmentName||(p.slot?'Project '+String(p.slot).padStart(2,'0'):'Individual');
async function linked(name:string,field:string,ids:string[]){
 const unique=[...new Set(ids.filter(Boolean))];const out:any[]=[];
 for(let i=0;i<unique.length;i+=30)out.push(...rows(await collection(name).where(field,'in',unique.slice(i,i+30)).get()));
 return out;
}
type Cell=string|number;
type Section={title:string;headers:string[];rows:Cell[][]};
function section(title:string,headers:string[],data:Cell[][]):Section{return {title,headers,rows:data};}

progressReportsRouter.get('/progress',authenticate,requireRole(['team_lead','co_lead','member']),async(req:AuthRequest,res)=>{
 try{
  const u=req.user;const leadership=u.role==='team_lead'||u.role==='co_lead';
  if(typeof u.teamId!=='string'||!u.teamId)return res.status(403).json({error:'No team assigned'});
  const allCycles=rows(await collection('monthlyCycles').where('teamId','==',u.teamId).get());
  const active=allCycles.filter(c=>c.status==='active');
  if(active.length>1)return res.status(409).json({error:'Multiple active cycles found; resolve before exporting'});
  const requested=typeof req.query.cycleId==='string'?req.query.cycleId:'';
  const cycle=requested?allCycles.find(c=>c.id===requested):active[0];
  if(requested&&(!cycle||!leadership&&cycle.status!=='active'))return res.status(404).json({error:'Cycle not available'});
  const members=rows(await collection('users').where('teamId','==',u.teamId).where('role','==','member').get());
  const visible=members.filter(m=>leadership||m.id===u.id);
  const memberIds=new Set(visible.map(m=>m.id));
  const memberName=(id:string)=>members.find(m=>m.id===id)?.name||'Unassigned';
  const allProjects=cycle?rows(await collection('projects').where('cycleId','==',cycle.id).get()).filter(p=>!p.teamId||p.teamId===u.teamId):[];
  const individual=allProjects.filter(p=>p.type==='individual'&&memberIds.has(p.memberId));
  const allGroups=allProjects.filter(p=>p.type==='group');
  const groupIds=allGroups.map(g=>g.id);
  const groupContrib=(await linked('groupContributions','projectId',groupIds)).filter(c=>!c.teamId||c.teamId===u.teamId);
  const groups=allGroups.filter(g=>leadership||g.memberIds?.includes(u.id)||groupContrib.some(c=>c.projectId===g.id&&c.memberId===u.id));
  const projects=[...individual,...groups];
  const projectIds=projects.map(p=>p.id);
  const allowedGroupIds=new Set(groups.map(g=>g.id));
  const [legacyRequirements,legacyTests,modifications,attendance,activities]=await Promise.all([
   linked('requirements','groupProjectId',groups.map(g=>g.id)),
   linked('functionalityReviews','groupProjectId',groups.map(g=>g.id)),
   linked('modifications','projectId',projectIds),
   linked('attendanceCache','memberId',Array.from(memberIds)),
   cycle?linked('activities','projectId',projectIds):Promise.resolve([])
  ]);
  const contrib=groupContrib.filter(c=>allowedGroupIds.has(c.projectId)&&memberIds.has(c.memberId));
  const prs=await linked('pullRequests','contributionId',contrib.map(c=>c.id));
  const teamScoped=(r:any)=>!r.teamId||r.teamId===u.teamId;
  const mods=modifications.filter(m=>teamScoped(m)&&(leadership||m.assignedTo===u.id||individual.some(p=>p.id===m.projectId)));
  const month=cycle?String(cycle.year)+'-'+String(cycle.month).padStart(2,'0'):'';
  const cycleAttendance=attendance.filter(a=>teamScoped(a)&&(!month||date(a.date||a.timestamp).startsWith(month+'-')));
  const allFeatures=(p:any)=>p.managedWorkflow?(Array.isArray(p.features)?p.features:[]):p.type==='group'?legacyRequirements.filter(r=>teamScoped(r)&&r.groupProjectId===p.id).map(r=>({title:r.title,description:r.description,status:r.status,reviewNote:r.reviewerComment,assignee:r.assignedTo,reviewedAt:r.verifiedAt})):Array.isArray(p.features)?p.features:[];
  const features=(p:any)=>allFeatures(p).filter((f:any)=>leadership||p.type==='individual'||f.assignee===u.id);
  const assignee=(p:any,f:any)=>p.type==='individual'?p.memberId:f.assignee;
  const now=Date.now();
  const overdue=(p:any)=>!!p.deadline&&Number.isFinite(Date.parse(p.deadline))&&Date.parse(p.deadline)<now&&number(p.progressPercentage)<100;
  const timing=(p:any)=>p.submissionTiming?state(p.submissionTiming):overdue(p)?'Overdue':p.deadline?'Deadline assigned':'No deadline';
  const completed=(p:any)=>p.managedWorkflow?p.progressPercentage===100:p.currentStatus==='COMPLETED';
  const verified=(p:any)=>p.managedWorkflow?p.verificationStatus==='VERIFIED':p.currentStatus==='COMPLETED';
  const sections:Section[]=[];
  sections.push(section('Member progress',['Member','Email','Account status','Assigned projects','Average individual progress (%)','Submitted projects','Verified projects','Individual features implemented','Individual features total','Group tasks implemented','Group tasks total','Attendance (%)','Attendance records','Overdue individual projects','Open modifications / reopened features'],visible.sort((a,b)=>String(a.name).localeCompare(String(b.name))).map(m=>{
   const own=individual.filter(p=>p.memberId===m.id);const fs=own.flatMap(allFeatures);const groupTasks=groups.flatMap(p=>allFeatures(p).filter((f:any)=>f.assignee===m.id));const att=cycleAttendance.filter(a=>a.memberId===m.id);const reopen=fs.filter(f=>f.status==='REOPENED').length+groupTasks.filter(f=>f.status==='REOPENED').length;
   return [m.name||'Member',m.email||'',m.active===false||m.status==='inactive'?'Inactive':'Active',own.length,average(own),own.filter(completed).length,own.filter(verified).length,fs.filter(isDone).length,fs.length,groupTasks.filter(isDone).length,groupTasks.length,att.length?Math.round(100*att.filter(a=>a.status==='present').length/att.length):'No records',att.length,own.filter(overdue).length,mods.filter(x=>x.assignedTo===m.id&&pending(x)).length+reopen];
  })));
  sections.push(section('Individual projects',['Member','Slot','Project name','Domain','Idea / description','Deadline (IST)','Progress (%)','Implemented features','Total features','Workflow status','Idea approval','Idea review feedback','Verification','Submission timing','GitHub repository URL','Submitted (IST)','Last update (IST)'],individual.sort((a,b)=>memberName(a.memberId).localeCompare(memberName(b.memberId))||(a.slot||0)-(b.slot||0)).map(p=>[memberName(p.memberId),slot(p),label(p),p.domain||'',p.description||p.expectedOutcome||'',fmt(p.deadline),number(p.progressPercentage),allFeatures(p).filter(isDone).length,allFeatures(p).length,state(p.currentStatus||p.status),state(p.ideaApprovalStatus||(p.managedWorkflow&&p.featuresLocked?'PREVIOUSLY_FINALIZED':'')),p.ideaReviewNote||'',state(p.verificationStatus|| (verified(p)?'VERIFIED':'')),timing(p),String(p.githubUrl||'').trim()||'Not submitted',fmt(p.submittedAt||p.submissionDate),fmt(p.updatedAt)])));
  sections.push(section('Group projects',['Group','Project name','Description','Members','Deadline (IST)','Overall progress (%)','Implemented features','Total features','Verified features','Verification','GitHub repository URL','Submission timing'],groups.map(p=>[p.groupName||'Group',label(p),p.description||'',(Array.isArray(p.memberIds)?p.memberIds:[...new Set(groupContrib.filter(c=>c.projectId===p.id).map(c=>c.memberId))]).map(memberName).join(', '),fmt(p.deadline),number(p.progressPercentage),allFeatures(p).filter(isDone).length,allFeatures(p).length,allFeatures(p).filter(isVerified).length,state(p.verificationStatus||p.currentPhase),String(p.githubUrl||'').trim()||'Not submitted',timing(p)])));
  sections.push(section('Feature implementation',['Project type','Slot / group','Project name','Assigned member','Feature','Description','Implementation status','Review note','Updated (IST)','Reviewed (IST)'],projects.flatMap(p=>features(p).map((f:any)=>[p.type, p.groupName||slot(p),label(p),memberName(assignee(p,f)),f.title||f.name||'',f.description||'',state(f.status),f.reviewNote||'',fmt(f.updatedAt),fmt(f.reviewedAt)]))));
  sections.push(section('Group contributions and pull requests',['Member','Group project','Task','Status','Repository / PR','Branch'],contrib.flatMap(c=>{const links=prs.filter(p=>teamScoped(p)&&p.contributionId===c.id);return (links.length?links:[null]).map(p=>[memberName(c.memberId),label(groups.find(g=>g.id===c.projectId)||{}),c.task||c.title||'',state(c.status),p?.prUrl||c.githubUrl||'',c.branch||'']);})));
  sections.push(section('Modification requests',['Member','Project','Issue','Severity','Status','Requested (IST)'],mods.map(m=>[memberName(m.assignedTo),label(projects.find(p=>p.id===m.projectId)||{}),m.issue||'',state(m.severity),state(m.status),fmt(m.requestedAt||m.createdAt)])));
  if(leadership)sections.push(section('Functionality reviews (legacy)',['Project','Feature','Result','Notes'],legacyTests.filter(teamScoped).map(t=>[label(groups.find(g=>g.id===t.groupProjectId)||{}),t.feature||'',state(t.status),t.notes||''])));
  sections.push(section('Recent project activity (latest 100)',['Member','Project','Action','Date (IST)','Note'],activities.filter(a=>teamScoped(a)&&(leadership||a.memberId===u.id||a.actorId===u.id)).sort((a,b)=>String(b.timestamp||b.createdAt).localeCompare(String(a.timestamp||a.createdAt))).slice(0,100).map(a=>[memberName(a.memberId),label(projects.find(p=>p.id===a.projectId)||{}),state(a.type||a.message),fmt(a.timestamp||a.createdAt),a.metadata?.note||''])));
  // Keep source-code links together so leadership can open repositories without
  // searching the wide individual/group project tables.
  const repositoryStatus=(p:any)=>!String(p.githubUrl||'').trim()?'Not submitted':p.managedWorkflow&&p.submissionValid!==true?'Previous submission — resubmission required':verified(p)?'Verified': 'Submitted — not verified';
  sections.unshift(section('GitHub repository links',['Member / group','Slot','Project name','GitHub repository URL','Repository status','Submitted (IST)','Progress (%)'],[
   ...individual.map(p=>[memberName(p.memberId),slot(p),label(p),String(p.githubUrl||'').trim()||'Not submitted',repositoryStatus(p),fmt(p.submittedAt||p.submissionDate),number(p.progressPercentage)]),
   ...groups.map(p=>[p.groupName||'Group','Group',label(p),String(p.githubUrl||'').trim()||'Not submitted',repositoryStatus(p),fmt(p.submittedAt||p.submissionDate),number(p.progressPercentage)])
  ]));
  const groupProgress=average(groups),individualProgress=average(individual);
  const monthly=leadership&&cycle?.managedWorkflow?monthlyProgress(cycle.status==='active'?visible.filter(m=>m.active!==false&&m.status!=='inactive').map(m=>m.id):[...new Set(individual.map(p=>p.memberId))],individual.filter(p=>p.managedWorkflow),groups.filter(p=>p.managedWorkflow),cycle.deadlines):null;
  if(monthly)sections.unshift(section('Monthly progress breakdown',['Phase','Published','Expected assignments','Assigned','Submitted','Progress (%)','Monthly weight (%)'],monthly.phaseProgress.map(p=>[p.label,p.published?'Yes':'No',p.expected,p.assigned,p.submitted,p.progress,20])));
  res.set('Cache-Control','no-store').json({title:leadership?'Team Development Progress Report':'My Development Progress Report',generatedAt:fmt(new Date().toISOString()),cycle:month||'No active cycle',cycleStatus:cycle?.status||'inactive',scope:leadership?'Team members':'Personal assignments and own group tasks',summary:[...(monthly?[['Monthly team progress (%)',monthly.monthlyTeamProgress],['Assigned work progress (%)',monthly.assignedWorkProgress]]:[]),['Members',visible.length],['Individual assignments',individual.length],['Submitted individual projects',individual.filter(completed).length],['Verified individual projects',individual.filter(verified).length],['Average individual progress (%)',individualProgress],['Group projects',groups.length],['Average group progress (%)',groupProgress],['Overdue projects',projects.filter(overdue).length]],sections,notes:[...(monthly?['Monthly progress gives each of four individual slots and the group phase 20% weight. Active cycles use the active roster; archived cycles use the recorded individual assignment roster. Unpublished phases count as zero.']:[]),'Progress reflects stored project implementation values. Submission and verification are separate.','Attendance is filtered to the selected cycle month (all available records when no cycle exists).','Group project totals describe the whole group; personal feature rows are limited to assigned tasks.','Repository links are the URLs stored with project submissions. Not submitted means no URL is recorded. Reopened projects can retain a previous repository link and require resubmission. Links do not prove that a repository is accessible or functional.','Blank fields mean no recorded value. Legacy projects may not have feature-level implementation records.']});
 }catch(e){console.error('Progress report generation failed',e);res.status(500).json({error:'Unable to generate progress report'});}
});
