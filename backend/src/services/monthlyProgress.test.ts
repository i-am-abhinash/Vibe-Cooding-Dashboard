import test from 'node:test';
import assert from 'node:assert/strict';
import { monthlyProgress } from './monthlyProgress';
import { ideaApproved, progress } from './workflowProgress';

const p=(slot:number,memberId:string,progressPercentage:number)=>({slot,memberId,progressPercentage});
test('unpublished phases count as zero, assigned work may be complete',()=>{
 const m=monthlyProgress(['a','b'],[p(1,'a',100),p(1,'b',100)],[]);
 assert.equal(m.monthlyTeamProgress,20);assert.equal(m.assignedWorkProgress,100);
});
test('each slot contributes 20 percent and absent active members count zero',()=>{
 const m=monthlyProgress(['a','b'],[p(1,'a',100)],[]);
 assert.equal(m.monthlyTeamProgress,10);assert.equal(m.phaseProgress[0].progress,50);
});
test('multiple groups share a single phase',()=>{
 const m=monthlyProgress(['a'],[p(1,'a',100),p(2,'a',100),p(3,'a',100),p(4,'a',100)],[{progressPercentage:100},{progressPercentage:50}]);
 assert.equal(m.monthlyTeamProgress,95);assert.equal(m.groupPhaseProgress,75);
});
test('all five phases must be completed to reach 100',()=>{
 const projects=[1,2,3,4].map(n=>p(n,'a',100));
 assert.equal(monthlyProgress(['a'],projects,[{progressPercentage:99}]).monthlyTeamProgress,99);
 assert.equal(monthlyProgress(['a'],projects,[{progressPercentage:100}]).monthlyTeamProgress,100);
});
test('pending or rejected ideas are not approved, old finalized projects retain access',()=>{
 assert.equal(ideaApproved({type:'individual',featuresLocked:true,ideaApprovalStatus:'PENDING'}),false);
 assert.equal(ideaApproved({type:'individual',featuresLocked:false,ideaApprovalStatus:'REJECTED'}),false);
 assert.equal(ideaApproved({type:'individual',featuresLocked:true}),true);
 assert.equal(ideaApproved({type:'group'}),true);
 assert.equal(ideaApproved({type:'individual',ideaApprovalStatus:'APPROVED'}),true);
});
test('pending approval remains planning and cannot reach 100',()=>{
 const result=progress({type:'individual',featuresLocked:true,ideaApprovalStatus:'PENDING',features:[{status:'IMPLEMENTED'}],githubUrl:'https://github.com/a/b',submissionValid:true});
 assert.equal(result.currentStatus,'PLANNING');assert.equal(result.progressPercentage,99);
});
