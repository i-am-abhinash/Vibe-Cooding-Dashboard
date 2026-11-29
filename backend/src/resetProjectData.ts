import { db } from './firebase';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const args=process.argv.slice(2);
const value=(key:string)=>{const i=args.indexOf(key);return i>=0?args[i+1]:undefined;};
const apply=args.includes('--apply');
const allCycles=args.includes('--all-cycles');
const clearAttendance=args.includes('--clear-attendance');
const col=(name:string)=>db.collection('vibe_'+name);
const iso=()=>new Date().toISOString();
async function main(){
 const teams=await col('teams').get();
 let teamId=value('--team-id');
 const email=value('--lead-email');
 if(email){
  if(teamId)throw Error('Choose either --team-id or --lead-email.');
  const matching=await col('users').where('email','==',email).get();
  const leads=matching.docs.filter(d=>d.data().role==='team_lead');
  if(leads.length!==1)throw Error('Lead email must match exactly one team lead.');
  teamId=leads[0].data().teamId;
 }
 if(!teamId&&teams.size===1)teamId=teams.docs[0].id;
 if(!teamId){
  console.log('Specify --team-id with one of these teams:');
  for(const d of teams.docs)console.log(d.id+'  '+(d.data().name||'Unnamed team'));
  throw Error('No single team selected; no changes made.');
 }
 const team=teams.docs.find(d=>d.id===teamId);
 if(!team)throw Error('Team not found. No changes made.');
 const users=await col('users').where('teamId','==',teamId).get();
 const memberIds=new Set(users.docs.map(d=>d.id));
 const activeMembers=users.docs.filter(d=>d.data().role==='member'&&d.data().active!==false&&d.data().status!=='inactive');
 const cycles=await col('monthlyCycles').where('teamId','==',teamId).get();
 const activeCycles=cycles.docs.filter(d=>d.data().status==='active');
 if(activeCycles.length>1)throw Error('Multiple active cycles found. Resolve them before resetting.');
 const selected=allCycles?cycles.docs:activeCycles;
 const cycleIds=new Set(selected.map(d=>d.id));
 if(!selected.length)throw Error('No selected cycles. Use --all-cycles to include archived cycles.');
 const projects=await col('projects').get();
 const targets=projects.docs.filter(d=>{const p=d.data();return (!p.teamId||p.teamId===teamId)&&cycleIds.has(p.cycleId);});
 const projectIds=new Set(targets.map(d=>d.id));
 const operations=new Map<string,any>();
 const erase=(d:any)=>operations.set(d.ref.path,{ref:d.ref,previous:d.data(),exists:true,updateTime:d.updateTime,kind:'delete'});
 const replace=(ref:any,prior:any,next:any)=>operations.set(ref.path,{ref,previous:prior?.data()||null,exists:!!prior,updateTime:prior?.updateTime,kind:'set',next});
 const belongs=(data:any,linked:Set<string>)=>{
  if(data.teamId&&data.teamId!==teamId)return false;
  if(data.cycleId&&!cycleIds.has(data.cycleId))return false;
  const ids=[data.projectId,data.groupProjectId].filter(Boolean);
  if(ids.length&&ids.some(id=>!projectIds.has(id)&&!cycleIds.has(id)))return false;
  if(ids.some(id=>projectIds.has(id)||cycleIds.has(id))||cycleIds.has(data.cycleId))return true;
  if(data.contributionId)return linked.has(data.contributionId);
  // Unlinked legacy member records cannot be assigned to an active cycle safely.
  return allCycles&&(data.teamId===teamId||memberIds.has(data.memberId)||memberIds.has(data.assignedTo));
 };
 for(const d of targets)erase(d);
 const contributions=await col('groupContributions').get();
 const linked=new Set<string>();
 for(const d of contributions.docs)if(belongs(d.data(),linked)){linked.add(d.id);erase(d);}
 for(const name of ['pullRequests','requirements','functionalityReviews','modifications','activities','dailyReports','presentations']){
  const snap=await col(name).get();
  for(const d of snap.docs)if(belongs(d.data(),linked))erase(d);
 }
 if(clearAttendance){
  const snap=await col('attendanceCache').get();
  for(const d of snap.docs){const a=d.data();if((!a.teamId||a.teamId===teamId)&&memberIds.has(a.memberId))erase(d);}
 }
 // Retain managed cycle configuration and recreate empty individual assignments.
 const active=activeCycles[0];
 if(active?.data().managedWorkflow&&cycleIds.has(active.id)){
  const c=active.data();
  if(!Array.isArray(c.deadlines)||c.deadlines.length!==4||c.deadlines.some((d:any)=>typeof d!=='string'||!Number.isFinite(Date.parse(d))))throw Error('Managed cycle has invalid deadlines; no changes made.');
  for(const m of activeMembers)for(let i=0;i<4;i++){
   const id=active.id+'_'+m.id+'_'+(i+1),ref=col('projects').doc(id);
   const prior=projects.docs.find(d=>d.id===id);
   if(prior&&!projectIds.has(id))throw Error('Assignment ID conflict; no changes made.');
   const p=prior?.data();
   const permissions=p?.permissions||c.slotPermissions?.[String(i+1)]||c.permissions||{editIdea:true,addFeatures:true,editFeatures:true,deleteFeatures:false};
   replace(ref,prior,{teamId,cycleId:active.id,type:'individual',managedWorkflow:true,slot:i+1,assignmentName:'Project '+String(i+1).padStart(2,'0'),memberId:m.id,memberName:m.data().name||'Member',name:'',domain:'',description:'',features:[],featuresLocked:false,permissions,deadline:p?.deadline||c.deadlines[i],originalDeadline:p?.originalDeadline||c.deadlines[i],currentStatus:'IDEA',progressPercentage:0,verificationStatus:'DRAFT',submissionValid:false,createdAt:iso()});
  }
 }
 const rows=[...operations.values()];
 const summary:Record<string,{deleted:number;reset:number}>={};
 for(const op of rows){const name=op.ref.parent.id;const counts=summary[name]||(summary[name]={deleted:0,reset:0});if(op.kind==='delete')counts.deleted++;else counts.reset++;}
 console.log('Team:',team.data().name||teamId,'('+teamId+')');
 console.log('Scope:',allCycles?'All team cycles':'Active cycle only');
 console.log('Member and leader accounts preserved:',users.size);
 console.log('Attendance cache:',clearAttendance?'Clear team member cache':'Preserved');
 console.table(summary);
 if(!apply){console.log('DRY RUN: no database changes made. Stop the backend and repeat with --apply to execute.');return;}
 if(!rows.length){console.log('Nothing to reset.');return;}
 // Save original project-related documents locally before any writes; no account data.
 const folder=path.resolve('project-reset-backups');
 mkdirSync(folder,{recursive:true});
 const backup=path.join(folder,'reset-'+iso().replace(/[:.]/g,'-')+'.json');
 writeFileSync(backup,JSON.stringify({teamId,allCycles,clearAttendance,createdAt:iso(),documents:rows.map(op=>({path:op.ref.path,exists:op.exists,data:op.previous,operation:op.kind}))},null,2),{flag:'wx',mode:0o600});
 console.log('Backup created:',backup);
 // The backend must be stopped while this operation runs. Each batch is atomic; backup permits manual recovery if a later batch fails.
 let committed=0;
 for(let offset=0;offset<rows.length;offset+=400){
  const chunk=rows.slice(offset,offset+400);
  await db.runTransaction(async tx=>{
   const current=await tx.getAll(...chunk.map(op=>op.ref));
   for(let i=0;i<chunk.length;i++){
    const op=chunk[i],snap=current[i];
    if(snap.exists!==op.exists||op.exists&&!snap.updateTime?.isEqual(op.updateTime))throw Error('Data changed since reset preview: '+op.ref.path+'. Stop the backend and inspect the backup before retrying.');
   }
   for(const op of chunk){if(op.kind==='delete')tx.delete(op.ref);else tx.set(op.ref,op.next);}
  });committed+=chunk.length;
  console.log('Applied',committed,'of',rows.length,'operations.');
 }
 console.log('Project reset complete. Accounts, roles, cycle settings and unrelated collections were not modified.');
 if(active&&!active.data().managedWorkflow)console.log('Legacy cycle now has no projects. Use Settings > Manage monthly cycle to publish clean assignments.');
}
main().catch(e=>{console.error('Reset failed:',e.message);process.exitCode=1;}).finally(()=>db.terminate());
