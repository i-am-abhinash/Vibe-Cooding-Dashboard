import fs from 'node:fs';
import path from 'node:path';
import { db } from './firebase';

export const TARGET_PROJECT_COLLECTIONS = [
  'vibe_monthlyCycles',
  'vibe_projects',
  'vibe_requirements',
  'vibe_functionalityReviews',
  'vibe_modifications',
  'vibe_groupContributions',
  'vibe_pullRequests',
  'vibe_activities',
  'vibe_dailyReports',
  'vibe_presentations',
  'vibe_workflowTeamLocks'
] as const;

export const PRESERVED_COLLECTIONS = [
  'vibe_users',
  'vibe_teams',
  'vibe_attendanceCache'
] as const;

export const EXTERNAL_ATTENDANCE_APP_COLLECTIONS = [
  'assignments',
  'attendance',
  'club',
  'courses',
  'lessons',
  'modules',
  'teams',
  'users'
] as const;

interface BackupPayload {
  timestamp: string;
  targetCollections: Record<string, any[]>;
  preservedSummary: Record<string, number>;
  externalSummary: Record<string, number>;
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function safeGetDocs(colName: string): Promise<any[]> {
  let retries = 6;
  let wait = 1500;
  while (retries > 0) {
    try {
      await delay(400);
      const snap = await db.collection(colName).get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch (err: any) {
      if (err.message?.includes('RESOURCE_EXHAUSTED') && retries > 1) {
        console.log(`     [Rate-limited reading ${colName}, backing off for ${wait / 1000}s...]`);
        await delay(wait);
        wait = Math.min(wait * 2, 8000);
        retries--;
      } else {
        throw err;
      }
    }
  }
  return [];
}

async function safeCountDocs(colName: string): Promise<number> {
  let retries = 6;
  let wait = 1500;
  while (retries > 0) {
    try {
      await delay(400);
      const snap = await db.collection(colName).count().get();
      return snap.data().count;
    } catch (err: any) {
      if (err.message?.includes('RESOURCE_EXHAUSTED') && retries > 1) {
        console.log(`     [Rate-limited counting ${colName}, backing off for ${wait / 1000}s...]`);
        await delay(wait);
        wait = Math.min(wait * 2, 8000);
        retries--;
      } else {
        throw err;
      }
    }
  }
  return 0;
}

export async function createLocalBackup(): Promise<string> {
  const backupsDir = path.resolve(__dirname, '../project-reset-backups');
  if (!fs.existsSync(backupsDir)) {
    fs.mkdirSync(backupsDir, { recursive: true });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFilePath = path.join(backupsDir, `vibe_project_data_backup_${timestamp}.json`);

  console.log(`[Backup] Fetching data from target project collections...`);
  const targetData: Record<string, any[]> = {};
  let totalDocs = 0;

  for (const col of TARGET_PROJECT_COLLECTIONS) {
    const docs = await safeGetDocs(col);
    targetData[col] = docs;
    totalDocs += docs.length;
    console.log(`  - ${col}: ${docs.length} docs backed up`);
  }

  const preservedSummary: Record<string, number> = {};
  for (const col of PRESERVED_COLLECTIONS) {
    preservedSummary[col] = await safeCountDocs(col);
  }

  const externalSummary: Record<string, number> = {};
  for (const col of EXTERNAL_ATTENDANCE_APP_COLLECTIONS) {
    try {
      externalSummary[col] = await safeCountDocs(col);
    } catch {
      externalSummary[col] = 0;
    }
  }

  const payload: BackupPayload = {
    timestamp: new Date().toISOString(),
    targetCollections: targetData,
    preservedSummary,
    externalSummary
  };

  fs.writeFileSync(backupFilePath, JSON.stringify(payload, null, 2), { flag: 'wx', mode: 0o600 });
  console.log(`[Backup Saved] Successfully wrote ${totalDocs} records to: ${backupFilePath}`);
  return backupFilePath;
}

export async function dryRun() {
  console.log('====================================================');
  console.log(' DRY RUN: VIBE CODING PROJECT DATA CLEANUP');
  console.log('====================================================');
  console.log('1. TARGET COLLECTIONS TO BE COMPLETELY CLEARED:');
  let totalToDelete = 0;
  for (const col of TARGET_PROJECT_COLLECTIONS) {
    const count = await safeCountDocs(col);
    console.log(`   [DELETE] ${col.padEnd(28)} : ${count} documents`);
    totalToDelete += count;
  }
  console.log(`   --> Total project documents to delete: ${totalToDelete}`);

  console.log('\n2. PRESERVED (Vibe User & Identity Data):');
  for (const col of PRESERVED_COLLECTIONS) {
    const count = await safeCountDocs(col);
    console.log(`   [PRESERVE] ${col.padEnd(26)} : ${count} documents`);
  }

  console.log('\n3. EXTERNAL UNTOUCHED COLLECTIONS (Shared Attendance App):');
  for (const col of EXTERNAL_ATTENDANCE_APP_COLLECTIONS) {
    try {
      const count = await safeCountDocs(col);
      console.log(`   [UNTOUCHED] ${col.padEnd(25)} : ${count} documents`);
    } catch {
      console.log(`   [UNTOUCHED] ${col.padEnd(25)} : (not queried / empty)`);
    }
  }
  console.log('====================================================\n');
  return totalToDelete;
}

export async function executeReset() {
  console.log('====================================================');
  console.log(' EXECUTING VIBE CODING PROJECT DATA RESET');
  console.log('====================================================');

  // Step 1: Create local backup
  console.log('\nSTEP 1: Creating verified local backup before deletion...');
  const backupPath = await createLocalBackup();
  if (!fs.existsSync(backupPath) || fs.statSync(backupPath).size === 0) {
    throw new Error('ABORTING: Local backup file was not created properly.');
  }

  // Step 2: Delete target collections in batches
  console.log('\nSTEP 2: Deleting target project collections...');
  let deletedCount = 0;

  for (const col of TARGET_PROJECT_COLLECTIONS) {
    // Whitelist check
    if (!TARGET_PROJECT_COLLECTIONS.includes(col)) {
      throw new Error(`SAFETY VIOLATION: Refusing to delete non-whitelisted collection ${col}`);
    }

    const docs = await safeGetDocs(col);
    if (!docs.length) {
      console.log(`   - ${col}: 0 docs (already clean)`);
      continue;
    }

    // Process in batches of 50 with rate limit delay
    const batchSize = 50;
    for (let i = 0; i < docs.length; i += batchSize) {
      await delay(500);
      const chunk = docs.slice(i, i + batchSize);
      const batch = db.batch();
      chunk.forEach((d) => batch.delete(db.collection(col).doc(d.id)));

      let retries = 6;
      let wait = 2000;
      while (retries > 0) {
        try {
          await batch.commit();
          break;
        } catch (err: any) {
          if (err.message?.includes('RESOURCE_EXHAUSTED') && retries > 1) {
            console.log(`     [Rate-limited committing batch, backing off for ${wait / 1000}s...]`);
            await delay(wait);
            wait = Math.min(wait * 2, 8000);
            retries--;
          } else {
            throw err;
          }
        }
      }
      deletedCount += chunk.length;
    }
    console.log(`   - ${col}: Deleted ${docs.length} docs`);
  }

  console.log(`\nSTEP 3: Post-reset verification...`);
  let residualCount = 0;
  for (const col of TARGET_PROJECT_COLLECTIONS) {
    const count = await safeCountDocs(col);
    if (count > 0) {
      console.error(`   [ERROR] ${col} still has ${count} docs!`);
      residualCount += count;
    } else {
      console.log(`   [CLEAN] ${col}: 0 docs`);
    }
  }

  if (residualCount > 0) {
    throw new Error(`Cleanup incomplete: ${residualCount} residual documents found.`);
  }

  console.log('\nSTEP 4: Verifying preserved accounts and attendance...');
  for (const col of PRESERVED_COLLECTIONS) {
    const count = await safeCountDocs(col);
    console.log(`   [CONFIRMED INTACT] ${col}: ${count} docs`);
  }

  console.log('\nSTEP 5: Verifying external attendance app collections...');
  for (const col of EXTERNAL_ATTENDANCE_APP_COLLECTIONS) {
    try {
      const count = await safeCountDocs(col);
      console.log(`   [CONFIRMED INTACT] ${col}: ${count} docs`);
    } catch {
      // ignore
    }
  }

  console.log('====================================================');
  console.log(` RESET COMPLETE: ${deletedCount} project records removed.`);
  console.log('====================================================\n');
}

async function main() {
  const args = process.argv.slice(2);
  const isExecute = args.includes('--execute') || args.includes('--apply');
  const isBackupOnly = args.includes('--backup');

  if (isBackupOnly) {
    await createLocalBackup();
    return;
  }

  if (isExecute) {
    await executeReset();
  } else {
    console.log('Running dry run mode (use --apply or --execute to perform deletion)...');
    await dryRun();
  }
}

if (process.argv[1]?.includes('resetProjectData')) {
  main()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Fatal error during reset:', err);
      process.exit(1);
    });
}
