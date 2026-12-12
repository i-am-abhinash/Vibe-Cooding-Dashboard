// Five equal monthly phases: four individual slots and one group phase.
const clamp=(v:unknown)=>{const n=Number(v);return Number.isFinite(n)?Math.max(0,Math.min(100,n)):0;};
const average=(values:number[])=>values.length?values.reduce((sum,n)=>sum+n,0)/values.length:0;
export function monthlyProgress(memberIds:string[],individual:any[],groups:any[],deadlines:any[]=[]){
 const ids=[...new Set(memberIds)];
 const phases=[1,2,3,4].map(slot=>{
  const assignments=individual.filter(p=>Number(p.slot)===slot&&ids.includes(p.memberId));
  const values=ids.map(id=>{const matches=assignments.filter(p=>p.memberId===id);return matches.length===1?clamp(matches[0].progressPercentage):0;});
  const exact=average(values);
  return {key:'project-'+slot,label:'Project '+String(slot).padStart(2,'0'),published:!!deadlines[slot-1]||assignments.length>0,expected:ids.length,assigned:new Set(assignments.map(p=>p.memberId)).size,submitted:values.filter(v=>v===100).length,progress:Math.floor(exact),exact};
 });
 const groupValues=groups.map(p=>clamp(p.progressPercentage));
 const groupExact=average(groupValues);
 const all=[...phases,{key:'group',label:'Group projects',published:groups.length>0,expected:groups.length,assigned:groups.length,submitted:groupValues.filter(v=>v===100).length,progress:Math.floor(groupExact),exact:groupExact}];
 // Floor avoids displaying 100% when any phase is incomplete.
 return {monthlyTeamProgress:Math.floor(average(all.map(p=>p.exact))),assignedWorkProgress:Math.floor(average([...individual.filter(p=>ids.includes(p.memberId)),...groups].map(p=>clamp(p.progressPercentage)))),monthlyIndividualProgress:Math.floor(average(phases.map(p=>p.exact))),groupPhaseProgress:Math.floor(groupExact),phaseProgress:all.map(({exact,...p})=>p),monthlyExpectedAssignments:ids.length*4};
}
