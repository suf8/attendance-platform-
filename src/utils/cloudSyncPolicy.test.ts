import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decideCloudSyncAction,
  decidePostLoginAction,
  resolveLocalBaseForCloudUser,
  summarizeCloudWorkspace,
} from './cloudSyncPolicy';
import { createDemoAppData, getDefaultAppData } from './storage';

test('fresh install without local or cloud data returns none', () => {
  const local = getDefaultAppData();
  assert.equal(decideCloudSyncAction(local, null), 'none');
});

test('fresh install (e.g. after deleting app) with existing cloud data automatically restores cloud', () => {
  const local = getDefaultAppData();
  const cloud = createDemoAppData();
  assert.equal(decideCloudSyncAction(local, cloud), 'restore_cloud');
});

test('initialized empty workspace with existing cloud data automatically restores cloud', () => {
  const local = getDefaultAppData();
  local.settings.initialized = true;
  local.settings.collegeName = 'كلية الهندسة';
  local.settings.departmentName = 'الحاسوب';
  const cloud = createDemoAppData();
  assert.equal(decideCloudSyncAction(local, cloud), 'restore_cloud');
});

test('initialized workspace with data and no cloud backup pushes local to cloud', () => {
  const local = createDemoAppData();
  assert.equal(decideCloudSyncAction(local, null), 'push_local');
});

test('both local and cloud having students/groups prompts conflict resolution instead of overwriting', () => {
  const local = createDemoAppData();
  const cloud = createDemoAppData();
  assert.equal(decideCloudSyncAction(local, cloud), 'ask_conflict');
});

test('switching to another account never leaks previous account local data into new account', () => {
  const accountAData = createDemoAppData();
  const isolatedForB = resolveLocalBaseForCloudUser({
    userUid: 'uid_doctor_b',
    lastCloudUid: 'uid_doctor_a',
    activeLocalData: accountAData,
    accountLocalData: null,
  });

  assert.equal(isolatedForB.settings.initialized, false);
  assert.equal(isolatedForB.students.length, 0);
  assert.equal(isolatedForB.groups.length, 0);
  assert.equal(decideCloudSyncAction(isolatedForB, null), 'none');
});

test('fresh sign-in with saved cloud workspaces immediately prompts doctor to choose old data vs new department', () => {
  const demo = createDemoAppData();
  const decision = decidePostLoginAction({
    isFreshSignInOrSwitch: true,
    cloudWorkspaces: [
      { workspaceId: 'main', data: demo, updatedAtMs: 2000 },
      { workspaceId: 'ws_dept_2', data: demo, updatedAtMs: 1000 },
    ],
    localData: getDefaultAppData(),
  });

  assert.equal(decision.mode, 'prompt_choice');
  if (decision.mode === 'prompt_choice') {
    assert.equal(decision.workspaces.length, 2);
    assert.equal(decision.hasLocalData, false);
  }
});

test('fresh sign-in with no saved cloud workspaces goes to setup_first when local is empty or push_local when local has data', () => {
  const setupDecision = decidePostLoginAction({
    isFreshSignInOrSwitch: true,
    cloudWorkspaces: [],
    localData: getDefaultAppData(),
  });
  assert.deepEqual(setupDecision, { mode: 'setup_first', workspaceId: 'main' });

  const pushDecision = decidePostLoginAction({
    isFreshSignInOrSwitch: true,
    cloudWorkspaces: [],
    localData: createDemoAppData(),
  });
  assert.deepEqual(pushDecision, { mode: 'push_local', workspaceId: 'main' });
});

test('active session refresh (not fresh sign-in) continues current workspace without interrupting prompt', () => {
  const demo = createDemoAppData();
  const decision = decidePostLoginAction({
    isFreshSignInOrSwitch: false,
    cloudWorkspaces: [{ workspaceId: 'ws_2', data: demo, updatedAtMs: 5000 }],
    localData: demo,
    preferredWorkspaceId: 'ws_2',
  });
  assert.deepEqual(decision, { mode: 'continue_session', workspaceId: 'ws_2' });
});

test('summarizeCloudWorkspace extracts college, department, subjects, and counts', () => {
  const demo = createDemoAppData();
  const summary = summarizeCloudWorkspace({
    workspaceId: 'main',
    data: demo,
    updatedAtMs: 1234,
  });

  assert.equal(summary.workspaceId, 'main');
  assert.equal(summary.collegeName, 'كلية الهندسة');
  assert.equal(summary.departmentName, 'علوم الحاسوب');
  assert.equal(summary.subjects.length, 2);
  assert.equal(summary.subjects[0].subject, 'هياكل البيانات');
  assert.equal(summary.groupsCount, 2);
  assert.equal(summary.studentsCount, 4);
});

