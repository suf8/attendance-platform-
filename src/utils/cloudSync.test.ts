import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  buildFirestoreWorkspacePayload,
  checkIsAdminUser,
  emailToHash,
  formatCloudAuthError,
} from './cloudSync';
import { createDemoAppData } from './storage';

test('BOOTSTRAP_ADMIN_EMAIL and checkIsAdminUser reject null or unverified accounts', async () => {
  assert.equal(BOOTSTRAP_ADMIN_EMAIL, '3klawy12@gmail.com');
  assert.equal(await checkIsAdminUser(null), false);
  assert.equal(
    await checkIsAdminUser({
      uid: 'u1',
      email: BOOTSTRAP_ADMIN_EMAIL,
      emailVerified: false,
    }),
    false,
  );
  assert.equal(
    await checkIsAdminUser({
      uid: 'u1',
      email: BOOTSTRAP_ADMIN_EMAIL.toUpperCase(),
      emailVerified: true,
    }),
    true,
  );
});

test('emailToHash normalizes case/whitespace and outputs 64-char hex Firestore ID', async () => {
  const h1 = await emailToHash('  Dr.Sara@Gmail.com ');
  const h2 = await emailToHash('dr.sara@gmail.com');
  assert.equal(h1, h2);
  assert.match(h1, /^[a-f0-9]{64}$/);
});

test('buildFirestoreWorkspacePayload aligns with firestore.rules keys and guarantees string activeDoctorId', () => {
  const appData = createDemoAppData();
  appData.activeDoctorId = null;

  const payload = buildFirestoreWorkspacePayload('user_123', appData);
  const keys = Object.keys(payload).sort();

  assert.deepEqual(keys, [
    'activeDoctorId',
    'archivedYears',
    'doctors',
    'groupSessions',
    'groups',
    'ownerId',
    'settings',
    'students',
  ]);
  assert.equal(payload.ownerId, 'user_123');
  assert.equal(typeof payload.activeDoctorId, 'string');
  assert.equal(payload.activeDoctorId, '');
  assert.equal(payload.students.length, appData.students.length);
});

test('formatCloudAuthError returns actionable Arabic messages for admin allowlist, Email/Password, and Firestore errors', () => {
  assert.match(
    formatCloudAuthError({ code: 'auth/not-authorized-by-admin' }),
    /صلاحية لبريدك الإلكتروني من قِبل الأدمن/,
  );
  assert.match(formatCloudAuthError({ code: 'auth/invalid-credential' }), /غير صحيحة/);
  assert.match(formatCloudAuthError({ code: 'auth/email-already-in-use' }), /مسجّل مسبقاً/);
  assert.match(formatCloudAuthError({ code: 'auth/weak-password' }), /6 أحرف/);
  assert.match(formatCloudAuthError({ code: 'auth/operation-not-allowed' }), /Email\/Password/);
  assert.match(
    formatCloudAuthError(
      new Error(JSON.stringify({ error: 'Missing or insufficient permissions.' })),
    ),
    /الأدمن/,
  );
});
