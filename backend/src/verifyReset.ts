import { db } from './firebase';

const BASE_URL = 'http://localhost:3001/api';

async function request(endpoint: string, options: any = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`[${res.status}] ${endpoint}: ${JSON.stringify(data)}`);
  }
  return data;
}

async function verify() {
  console.log('--- 1. Testing Team Lead Login ---');
  const leadAuth = await request('/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'lead@demo.com', password: 'password' })
  });
  console.log('✓ Team Lead logged in:', leadAuth.user.name, leadAuth.user.role);
  const leadHeaders = { Authorization: `Bearer ${leadAuth.token}` };

  console.log('\n--- 2. Verifying Team Dashboard (Clean State) ---');
  const teamDash = await request('/team-dashboard', { headers: leadHeaders });
  console.log('  cycle:', teamDash.cycle);
  console.log('  teamMemberCount:', teamDash.dashboard.teamMemberCount);
  console.log('  individualProjectsCompleted:', teamDash.dashboard.individualProjectsCompleted);
  console.log('  individualProjectCompletionRate:', teamDash.dashboard.individualProjectCompletionRate);
  console.log('  groupProjectProgress:', teamDash.dashboard.groupProjectProgress);
  console.log('  groupProjectCount:', teamDash.dashboard.groupProjectCount);
  console.log('  openModificationCount:', teamDash.dashboard.openModificationCount);
  console.log('  attentionItems count:', teamDash.dashboard.attentionItems.length);
  console.log('  recentActivity count:', teamDash.dashboard.recentActivity.length);
  console.log('  teamAttendance:', teamDash.dashboard.teamAttendance + '%');

  if (teamDash.dashboard.individualProjectsCompleted !== 0) throw new Error('individualProjectsCompleted is not 0');
  if (teamDash.dashboard.individualProjectCompletionRate !== 0) throw new Error('individualProjectCompletionRate is not 0');
  if (teamDash.dashboard.groupProjectProgress !== 0) throw new Error('groupProjectProgress is not 0');
  if (teamDash.dashboard.openModificationCount !== 0) throw new Error('openModificationCount is not 0');
  if (teamDash.dashboard.attentionItems.length !== 0) throw new Error('attentionItems is not empty');
  if (teamDash.dashboard.recentActivity.length !== 0) throw new Error('recentActivity is not empty');
  if (teamDash.dashboard.teamAttendance <= 0) throw new Error('teamAttendance was lost');
  console.log('✓ Team Dashboard clean state verified!');

  console.log('\n--- 3. Verifying Members List ---');
  const members = await request('/members', { headers: leadHeaders });
  console.log(`  Fetched ${members.length} members`);
  if (members.length !== 19) throw new Error(`Expected 19 members, got ${members.length}`);
  const sample = members[0];
  console.log(`  Sample member: ${sample.name} (${sample.email})`);
  console.log(`  Completed: ${sample.growth.individualProjectsCompleted}, Progress: ${sample.growth.individualProjectProgress}%, Attendance: ${sample.growth.attendance}%`);
  if (sample.growth.individualProjectsCompleted !== 0) throw new Error('Member completed count not 0');
  if (sample.growth.individualProjectProgress !== 0) throw new Error('Member progress not 0%');
  if (sample.growth.attendance <= 0) throw new Error('Member attendance was lost');
  console.log('✓ Members list verified!');

  console.log('\n--- 4. Verifying Projects, Group, Reviews Endpoints ---');
  const projects = await request('/projects', { headers: leadHeaders });
  console.log(`  /projects: ${projects.length} projects`);
  if (projects.length !== 0) throw new Error('Projects not empty');

  const group = await request('/group', { headers: leadHeaders });
  console.log(`  /group:`, group);
  if (group !== null) throw new Error('Group is not null');

  const reviews = await request('/reviews', { headers: leadHeaders });
  console.log(`  /reviews ideas: ${reviews.pendingIdeas.length}, verifications: ${reviews.pendingVerifications.length}, mods: ${reviews.pendingModifications.length}`);
  if (reviews.pendingIdeas.length !== 0 || reviews.pendingVerifications.length !== 0) throw new Error('Reviews not empty');
  console.log('✓ Secondary endpoints verified clean!');

  console.log('\n--- 5. Testing Member Workspace ---');
  const memAuth = await request('/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'member1@demo.com', password: 'password' })
  });
  console.log('✓ Member 1 logged in:', memAuth.user.name);
  const memHeaders = { Authorization: `Bearer ${memAuth.token}` };

  const memDash = await request('/my-dashboard', { headers: memHeaders });
  console.log('  Member cycle:', memDash.cycle);
  console.log('  Member progress:', memDash.dashboard.growth.individualProjectProgress + '%');
  console.log('  Member completed:', memDash.dashboard.growth.individualProjectsCompleted);
  console.log('  Member attendance:', memDash.dashboard.attendance.percentage + '%');
  if (memDash.dashboard.growth.individualProjectProgress !== 0) throw new Error('Member project progress not 0%');
  if (memDash.dashboard.growth.individualProjectsCompleted !== 0) throw new Error('Member completed not 0');
  console.log('✓ Member workspace clean state verified!');

  console.log('\n--- 6. Testing Monthly Development Cycle Creation & Workflow ---');
  const newCycle = await request('/workflow/cycles', {
    method: 'POST',
    headers: leadHeaders,
    body: JSON.stringify({
      month: '2026-12',
      deadlines: ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'],
      permissions: { editIdea: true, addFeatures: true, editFeatures: true, deleteFeatures: false }
    })
  });
  console.log('✓ Created cycle 2026-12:', newCycle.id, 'with', newCycle.assignments, 'assignments');
  if (newCycle.assignments !== 76) throw new Error(`Expected 76 assignments (19*4), got ${newCycle.assignments}`);

  // Test Member Workflow
  const memWorkflow = await request('/workflow', { headers: memHeaders });
  console.log('  Member projects in cycle:', memWorkflow.projects.length);
  if (memWorkflow.projects.length !== 4) throw new Error(`Expected 4 projects for member, got ${memWorkflow.projects.length}`);

  const p1 = memWorkflow.projects[0];
  console.log(`  Declaring idea and features for Slot 1 (${p1.id})...`);
  await request(`/workflow/projects/${p1.id}/action`, {
    method: 'POST',
    headers: memHeaders,
    body: JSON.stringify({
      action: 'declare',
      name: 'Portfolio Engine',
      domain: 'Full Stack',
      description: 'Personal portfolio platform',
      features: [
        { title: 'Responsive Hero', description: 'Hero section with lunar theme' },
        { title: 'Project Grid', description: 'Interactive project gallery' }
      ],
      finalize: true
    })
  });
  console.log('✓ Declared and finalized features');

  // Mark feature implemented
  const updatedP1Workflow = await request('/workflow', { headers: memHeaders });
  const updatedP1 = updatedP1Workflow.projects.find((p: any) => p.id === p1.id);
  const feat1 = updatedP1.features[0];
  const feat2 = updatedP1.features[1];

  await request(`/workflow/projects/${p1.id}/action`, {
    method: 'POST',
    headers: memHeaders,
    body: JSON.stringify({
      action: 'feature_status',
      featureId: feat1.id,
      status: 'IMPLEMENTED'
    })
  });
  await request(`/workflow/projects/${p1.id}/action`, {
    method: 'POST',
    headers: memHeaders,
    body: JSON.stringify({
      action: 'feature_status',
      featureId: feat2.id,
      status: 'IMPLEMENTED'
    })
  });

  const allImplemented = (await request('/workflow', { headers: memHeaders })).projects.find((p: any) => p.id === p1.id);
  console.log('  Progress after all features implemented (no repo):', allImplemented.progressPercentage + '%');
  if (allImplemented.progressPercentage !== 99) throw new Error(`Expected 99%, got ${allImplemented.progressPercentage}%`);
  console.log('✓ Verified: 99% progress rule satisfied!');

  // Submit GitHub repo
  await request(`/workflow/projects/${p1.id}/action`, {
    method: 'POST',
    headers: memHeaders,
    body: JSON.stringify({
      action: 'submit',
      githubUrl: 'https://github.com/demo/portfolio-engine'
    })
  });

  const submitted = (await request('/workflow', { headers: memHeaders })).projects.find((p: any) => p.id === p1.id);
  console.log('  Progress after GitHub submission:', submitted.progressPercentage + '%');
  if (submitted.progressPercentage !== 100) throw new Error(`Expected 100%, got ${submitted.progressPercentage}%`);
  console.log('✓ Verified: 100% progress rule after repo submission satisfied!');

  // Lead verification
  await request(`/workflow/projects/${p1.id}/action`, {
    method: 'POST',
    headers: leadHeaders,
    body: JSON.stringify({
      action: 'verify'
    })
  });
  const verified = (await request('/workflow', { headers: memHeaders })).projects.find((p: any) => p.id === p1.id);
  console.log('  Status after Lead verification:', verified.currentStatus);
  if (verified.currentStatus !== 'COMPLETED') throw new Error(`Expected COMPLETED, got ${verified.currentStatus}`);
  console.log('✓ Verified: COMPLETED state machine rule satisfied!');

  console.log('\n--- 7. Cleaning up test cycle to return to clean state ---');
  const { executeReset } = await import('./resetProjectData');
  await executeReset();
  console.log('✓ Test cycle cleaned up. Database is now in clean initial state!');
}

verify()
  .then(() => {
    console.log('\n=============================================');
    console.log(' ALL VERIFICATION CHECKS PASSED SUCCESSFULLY!');
    console.log('=============================================');
    process.exit(0);
  })
  .catch((err) => {
    console.error('\nVerification failed:', err);
    process.exit(1);
  });
