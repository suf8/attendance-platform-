import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import type {
  AdminUserRecord,
  AllowedDoctorRecord,
  AppData,
  CloudWorkspaceEntry,
  UserRole,
} from '../types/attendance';
import { migrateAppData } from './storage';

export const BOOTSTRAP_ADMIN_EMAIL = '3klawy12@gmail.com';
export const DEFAULT_WORKSPACE_ID = 'main';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function emailToHash(email: string): Promise<string> {
  const clean = email.trim().toLowerCase();
  const data = new TextEncoder().encode(clean);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function checkIsEmailAuthorized(
  user: Pick<User, 'uid' | 'email' | 'emailVerified'> | null,
): Promise<boolean> {
  if (!user || !user.email) return false;
  if (user.email.trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL && user.emailVerified) {
    return true;
  }
  if (user.emailVerified) {
    const isAdmin = await checkIsAdminUser(user).catch(() => false);
    if (isAdmin) return true;
  }
  const hash = await emailToHash(user.email);
  const path = `allowed_doctors/${hash}`;
  try {
    const snap = await getDoc(doc(db, 'allowed_doctors', hash));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function signInWithEmailPassword(email: string, password: string): Promise<User> {
  const cleanEmail = email.trim();
  const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
  return cred.user;
}

export async function registerWithEmailPassword(
  email: string,
  password: string,
  displayName?: string,
): Promise<User> {
  const cleanEmail = email.trim();
  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  const isBootstrap = cleanEmail.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
  const authorized = isBootstrap || (await checkIsEmailAuthorized(cred.user).catch(() => false));
  if (!authorized) {
    await cred.user.delete().catch(() => {});
    await signOut(auth).catch(() => {});
    throw {
      code: 'auth/not-authorized-by-admin',
      message: 'Email is not authorized by admin.',
    };
  }
  const cleanName = (displayName || '').trim();
  if (cleanName) {
    await updateProfile(cred.user, { displayName: cleanName.slice(0, 120) }).catch(() => {});
  }
  await sendEmailVerification(cred.user);
  return cred.user;
}

export async function resendVerificationEmail(user?: User | null): Promise<void> {
  const target = user || auth.currentUser;
  if (!target) {
    throw { code: 'auth/no-current-user', message: 'No signed-in user' };
  }
  await sendEmailVerification(target);
}

export async function ensureFreshIdToken(user?: User | null): Promise<void> {
  const target = user || auth.currentUser;
  if (!target || !target.emailVerified) return;
  await target.getIdToken(true).catch(() => '');
}

export async function reloadCurrentUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  if (auth.currentUser.emailVerified) {
    await auth.currentUser.getIdToken(true).catch(() => '');
  }
  return auth.currentUser;
}

export async function sendResetPasswordEmail(email: string): Promise<void> {
  const cleanEmail = email.trim();
  await sendPasswordResetEmail(auth, cleanEmail);
}

export async function signInWithGooglePopup(loginHintEmail?: string): Promise<User> {
  const provider = new GoogleAuthProvider();
  const customParams: Record<string, string> = { prompt: 'select_account' };
  const cleanHint = (loginHintEmail || '').trim();
  if (cleanHint) {
    customParams.login_hint = cleanHint;
  }
  provider.setCustomParameters(customParams);
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutCloud(): Promise<void> {
  await signOut(auth);
}

export function formatCloudAuthError(error: unknown): string {
  const errObj = error as { code?: string; message?: string } | null;
  const code = errObj?.code || '';
  let msg = errObj?.message || '';

  if (msg.startsWith('{')) {
    try {
      const parsed = JSON.parse(msg) as { error?: string };
      if (parsed?.error) {
        msg = parsed.error;
      }
    } catch {
      // ignore non-JSON message
    }
  }

  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  if (code === 'auth/not-authorized-by-admin') {
    return 'عذراً، هذا البريد الإلكتروني غير مصرّح له بالدخول حالياً. لا يمكنك تسجيل الدخول أو إنشاء حساب إلا بعد إعطاء الصلاحية لبريدك الإلكتروني من قِبل الأدمن.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'البريد الإلكتروني أو كلمة المرور غير صحيحة. تأكد منهما، أو اختر «إنشاء حساب جديد» إذا كانت هذه المرة الأولى لبريدك المصرّح به.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'هذا البريد الإلكتروني مسجّل مسبقاً في النظام. اختر «تسجيل الدخول» وأدخل كلمة المرور (أو استخدم استعادة كلمة المرور).';
  }
  if (code === 'auth/weak-password') {
    return 'كلمة المرور ضعيفة: يجب أن تتكون من 6 أحرف أو أرقام على الأقل.';
  }
  if (code === 'auth/invalid-email' || code === 'auth/missing-email') {
    return 'يرجى إدخال بريد إلكتروني صحيح (مثال: professor@gmail.com).';
  }
  if (code === 'auth/missing-password') {
    return 'يرجى إدخال كلمة المرور.';
  }
  if (code === 'auth/too-many-requests') {
    return 'تم إرسال محاولات كثيرة مؤقتاً. انتظر قليلاً ثم أعد المحاولة.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'ميزة الدخول بالبريد وكلمة المرور غير مفعّلة بعد في Firebase Console (Authentication -> Sign-in method -> Email/Password). يمكنك تفعيلها أو الدخول السريع بحساب Google أدناه.';
  }
  if (code === 'auth/popup-blocked') {
    return 'تم حظر النافذة المنبثقة. اسمح بالنوافذ المنبثقة أو استخدم الدخول بالبريد الإلكتروني وكلمة المرور.';
  }
  if (code === 'auth/unauthorized-domain' || msg.includes('authorized domain')) {
    return `النطاق الحالي (${host}) غير مضاف في النطاقات المصرح بها في إعدادات المصادقة.`;
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'تم إغلاق نافذة Google قبل إتمام الدخول. يمكنك استخدام الدخول بالبريد الإلكتروني وكلمة المرور مباشرةً بدون نوافذ منبثقة.';
  }
  if (code === 'auth/network-request-failed') {
    return 'تعذر الاتصال بالخادم السحابي. تأكد من توفر الإنترنت.';
  }
  if (
    code === 'permission-denied' ||
    msg.includes('Missing or insufficient permissions') ||
    msg.includes('permission-denied')
  ) {
    return 'لا تملك صلاحية الوصول السحابي: تأكد من تفعيل بريدك الإلكتروني ومنح الصلاحية لبريدك من قِبل الأدمن.';
  }
  return code
    ? `تعذر إتمام العملية (${code}). تأكد من البيانات واتصال الإنترنت.`
    : 'تعذر الاتصال بالحساب السحابي. تأكد من البريد الإلكتروني وكلمة المرور واتصال الإنترنت.';
}

export async function checkIsAdminUser(
  user: Pick<User, 'uid' | 'email' | 'emailVerified'> | null,
): Promise<boolean> {
  if (!user || !user.emailVerified || !user.email) return false;
  if (user.email.trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) return true;
  const adminPath = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, adminPath);
  }
}

export async function ensureUserPrivateProfile(user: User, role?: UserRole): Promise<void> {
  if (!user.email || !user.emailVerified) return;
  const profilePath = `users/${user.uid}/private/profile`;
  const isBootstrap = user.email.trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
  const adminStatus = isBootstrap || (await checkIsAdminUser(user).catch(() => false));
  const resolvedRole: UserRole = adminStatus ? 'admin' : role || 'doctor';

  const payload: {
    uid: string;
    email: string;
    role: UserRole;
    updatedAt: ReturnType<typeof serverTimestamp>;
    displayName?: string;
  } = {
    uid: user.uid.slice(0, 128),
    email: user.email.slice(0, 200),
    role: resolvedRole,
    updatedAt: serverTimestamp(),
  };
  const cleanName = (user.displayName || '').trim().slice(0, 120);
  if (cleanName) {
    payload.displayName = cleanName;
  }

  try {
    await setDoc(doc(db, 'users', user.uid, 'private', 'profile'), payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }
}

export function buildFirestoreWorkspacePayload(userId: string, appData: AppData) {
  const cleanClone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
  return {
    ownerId: userId.slice(0, 128),
    settings: cleanClone(appData.settings),
    doctors: cleanClone((appData.doctors || []).slice(0, 100)),
    activeDoctorId: (appData.activeDoctorId || '').slice(0, 128),
    groups: cleanClone((appData.groups || []).slice(0, 200)),
    students: cleanClone((appData.students || []).slice(0, 1000)),
    groupSessions: cleanClone(appData.groupSessions || {}),
    archivedYears: cleanClone((appData.archivedYears || []).slice(0, 50)),
  };
}

export async function loadWorkspaceFromCloud(
  userId: string,
  workspaceId: string = DEFAULT_WORKSPACE_ID,
): Promise<AppData | null> {
  const cleanWsId = (workspaceId || DEFAULT_WORKSPACE_ID).trim().slice(0, 128);
  const workspacePath = `users/${userId}/workspaces/${cleanWsId}`;
  try {
    const snap = await getDoc(doc(db, 'users', userId, 'workspaces', cleanWsId));
    if (!snap.exists()) return null;
    const raw = snap.data() as Partial<AppData>;
    return migrateAppData(raw);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, workspacePath);
  }
}

export async function listUserWorkspacesFromCloud(
  userId: string,
): Promise<CloudWorkspaceEntry[]> {
  const path = `users/${userId}/workspaces`;
  try {
    const q = query(
      collection(db, 'users', userId, 'workspaces'),
      where('ownerId', '==', userId),
    );
    const snap = await getDocs(q);
    const entries: CloudWorkspaceEntry[] = snap.docs
      .map((docSnap) => {
        const raw = docSnap.data() as Partial<AppData> & {
          updatedAt?: { toMillis?: () => number };
        };
        const updatedAtMs =
          raw.updatedAt && typeof raw.updatedAt.toMillis === 'function'
            ? raw.updatedAt.toMillis()
            : 0;
        return {
          workspaceId: docSnap.id,
          data: migrateAppData(raw),
          updatedAtMs,
        };
      })
      .filter((entry) => Boolean(entry.data.settings?.initialized));
    entries.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    return entries;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveWorkspaceToCloud(
  userId: string,
  appData: AppData,
  workspaceId: string = DEFAULT_WORKSPACE_ID,
): Promise<void> {
  const cleanWsId = (workspaceId || DEFAULT_WORKSPACE_ID).trim().slice(0, 128);
  const workspacePath = `users/${userId}/workspaces/${cleanWsId}`;
  const payload = buildFirestoreWorkspacePayload(userId, appData);

  try {
    await setDoc(doc(db, 'users', userId, 'workspaces', cleanWsId), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, workspacePath);
  }
}

export async function deleteWorkspaceFromCloud(
  userId: string,
  workspaceId: string = DEFAULT_WORKSPACE_ID,
): Promise<void> {
  const cleanWsId = (workspaceId || DEFAULT_WORKSPACE_ID).trim().slice(0, 128);
  const workspacePath = `users/${userId}/workspaces/${cleanWsId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'workspaces', cleanWsId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, workspacePath);
  }
}

export async function listAllowedDoctors(): Promise<AllowedDoctorRecord[]> {
  const path = 'allowed_doctors';
  try {
    const snap = await getDocs(collection(db, 'allowed_doctors'));
    return snap.docs.map((d) => d.data() as AllowedDoctorRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addAllowedDoctorEmail(
  email: string,
  doctorName?: string,
): Promise<AllowedDoctorRecord> {
  const adminUser = auth.currentUser;
  if (!adminUser) {
    throw { code: 'auth/no-current-user', message: 'Admin user not signed in' };
  }
  const cleanEmail = email.trim().toLowerCase().slice(0, 200);
  const emailHash = await emailToHash(cleanEmail);
  const path = `allowed_doctors/${emailHash}`;

  const payload: {
    emailHash: string;
    email: string;
    addedByUid: string;
    createdAt: ReturnType<typeof serverTimestamp>;
    doctorName?: string;
  } = {
    emailHash,
    email: cleanEmail,
    addedByUid: adminUser.uid.slice(0, 128),
    createdAt: serverTimestamp(),
  };

  const cleanName = (doctorName || '').trim().slice(0, 120);
  if (cleanName) {
    payload.doctorName = cleanName;
  }

  try {
    await setDoc(doc(db, 'allowed_doctors', emailHash), payload);
    return {
      emailHash,
      email: cleanEmail,
      doctorName: cleanName || undefined,
      addedByUid: adminUser.uid.slice(0, 128),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeAllowedDoctorEmail(emailHash: string): Promise<void> {
  const cleanHash = emailHash.trim().slice(0, 128);
  if (!cleanHash) return;
  const path = `allowed_doctors/${cleanHash}`;
  try {
    await deleteDoc(doc(db, 'allowed_doctors', cleanHash));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listAdmins(): Promise<AdminUserRecord[]> {
  const path = 'admins';
  try {
    const snap = await getDocs(collection(db, 'admins'));
    return snap.docs.map((d) => d.data() as AdminUserRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function registerAdminUser(
  uid: string,
  email: string,
  displayName?: string,
): Promise<void> {
  const cleanUid = uid.trim().slice(0, 128);
  const cleanEmail = email.trim().slice(0, 200);
  if (!cleanUid || !cleanEmail) return;
  const path = `admins/${cleanUid}`;
  const payload: {
    uid: string;
    email: string;
    createdAt: ReturnType<typeof serverTimestamp>;
    displayName?: string;
  } = {
    uid: cleanUid,
    email: cleanEmail,
    createdAt: serverTimestamp(),
  };
  const cleanName = (displayName || '').trim().slice(0, 120);
  if (cleanName) {
    payload.displayName = cleanName;
  }
  try {
    await setDoc(doc(db, 'admins', cleanUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeAdminUser(uid: string): Promise<void> {
  const cleanUid = uid.trim().slice(0, 128);
  if (!cleanUid) return;
  const path = `admins/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'admins', cleanUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeAllowedDoctors(
  onData: (items: AllowedDoctorRecord[]) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  const path = 'allowed_doctors';
  return onSnapshot(
    collection(db, 'allowed_doctors'),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as AllowedDoctorRecord));
    },
    (error) => {
      const errInfo = buildFirestoreErrorInfo(error, OperationType.LIST, path);
      console.error('Firestore Error: ', JSON.stringify(errInfo));
      onError(error);
    },
  );
}

export function subscribeAdmins(
  onData: (items: AdminUserRecord[]) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  const path = 'admins';
  return onSnapshot(
    collection(db, 'admins'),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as AdminUserRecord));
    },
    (error) => {
      const errInfo = buildFirestoreErrorInfo(error, OperationType.LIST, path);
      console.error('Firestore Error: ', JSON.stringify(errInfo));
      onError(error);
    },
  );
}
