/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { BookOpen, ArrowRightLeft } from 'lucide-react';
import type {
  AcademicSettings,
  ActiveTab,
  AppData,
  CloudWorkspaceEntry,
  DoctorSubject,
  OfflineScanRecord,
  Student,
  ThemeMode,
} from './types/attendance';
import {
  clampAbsenceThreshold,
  formatLocalDate,
  genId,
  generateCSVContent,
  generateNextStudentCode,
  getEffectiveAttendanceDates,
  getStudentStats,
  getYearContext,
} from './utils/dateAndStats';
import { generateQRDataURL } from './utils/qrHelper';
import {
  STORAGE_KEY,
  clearActiveLocalWorkspace,
  createDemoAppData,
  generateWorkspaceId,
  getDefaultAppData,
  loadAccountActiveWorkspaceId,
  loadAccountLocalData,
  loadAppData,
  loadLastCloudUid,
  loadPreferredCloudEmail,
  loadTheme,
  saveAccountActiveWorkspaceId,
  saveAccountLocalData,
  saveAppData,
  saveLastCloudUid,
  savePreferredCloudEmail,
  saveTheme,
} from './utils/storage';
import { auth } from './firebase';
import {
  DEFAULT_WORKSPACE_ID,
  checkIsAdminUser,
  checkIsEmailAuthorized,
  deleteWorkspaceFromCloud,
  ensureFreshIdToken,
  ensureUserPrivateProfile,
  formatCloudAuthError,
  listUserWorkspacesFromCloud,
  loadWorkspaceFromCloud,
  registerWithEmailPassword,
  reloadCurrentUser,
  resendVerificationEmail,
  saveWorkspaceToCloud,
  sendResetPasswordEmail,
  signInWithEmailPassword,
  signInWithGooglePopup,
  signOutCloud,
} from './utils/cloudSync';
import {
  decideCloudSyncAction,
  decidePostLoginAction,
  resolveLocalBaseForCloudUser,
} from './utils/cloudSyncPolicy';
import { Header } from './components/Header';
import { CloudSignInPanel } from './components/CloudSignInPanel';
import { AdminAccessPanel } from './components/AdminAccessPanel';
import { DoctorEntryGate } from './components/DoctorEntryGate';
import { SettingsForm } from './components/SettingsForm';
import { ScannerTab } from './components/ScannerTab';
import { GroupsTab } from './components/GroupsTab';
import { SettingsTab } from './components/SettingsTab';
import { QRModal } from './components/QRModal';
import { StudentProfileModal } from './components/StudentProfileModal';
import { PDFModal } from './components/PDFModal';
import { ArchivedYearModal } from './components/ArchivedYearModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { PostLoginChoiceModal } from './components/PostLoginChoiceModal';

interface ConfirmState {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}

export default function App() {
  const [appData, setAppData] = useState<AppData>(() => {
    const loaded = loadAppData();
    if (!loaded.settings.initialized && typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        const demo = createDemoAppData();
        saveAppData(demo);
        return demo;
      }
    }
    return loaded;
  });

  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [startStep, setStartStep] = useState<'choose' | 'setup'>('choose');
  const [enteredWorkspace, setEnteredWorkspace] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>('scanner');
  const [activeGroupId, setActiveGroupId] = useState<string | null>(
    () => appData.groups[0]?.id || null,
  );
  const [qrModalStudentId, setQrModalStudentId] = useState<string | null>(null);
  const [profileTarget, setProfileTarget] = useState<{
    studentId: string;
    archiveId: string | null;
  } | null>(null);
  const [pdfTarget, setPdfTarget] = useState<{
    studentId: string;
    archiveId: string | null;
  } | null>(null);
  const [archivedModalId, setArchivedModalId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [printHtml, setPrintHtml] = useState<string>('');
  const [confirmState, setConfirmState] = useState<ConfirmState>({
    open: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  // Firebase Cloud & Offline state
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [cloudBusy, setCloudBusy] = useState<boolean>(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [preferredEmail, setPreferredEmail] = useState<string>(() => loadPreferredCloudEmail());
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(DEFAULT_WORKSPACE_ID);
  const [cloudWorkspaces, setCloudWorkspaces] = useState<CloudWorkspaceEntry[]>([]);
  const [postLoginPrompt, setPostLoginPrompt] = useState<{
    user: User;
    workspaces: CloudWorkspaceEntry[];
    hasLocalData: boolean;
    allowClose?: boolean;
  } | null>(null);
  const [cloudConflict, setCloudConflict] = useState<{
    user: User;
    cloudData: AppData;
    workspaceId: string;
  } | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  const appDataRef = useRef(appData);
  const activeWorkspaceIdRef = useRef<string>(DEFAULT_WORKSPACE_ID);
  const cloudReadyRef = useRef(false);
  const syncedUidRef = useRef<string | null>(null);
  const syncInFlightRef = useRef<{ uid: string; promise: Promise<void> } | null>(null);

  const updateActiveWorkspaceId = useCallback((uid: string | null, wsId: string) => {
    activeWorkspaceIdRef.current = wsId;
    setActiveWorkspaceId(wsId);
    if (uid) {
      saveAccountActiveWorkspaceId(uid, wsId);
    }
  }, []);

  const upsertCloudWorkspaceEntry = useCallback((wsId: string, data: AppData) => {
    if (!data.settings.initialized) return;
    const entry: CloudWorkspaceEntry = {
      workspaceId: wsId,
      data,
      updatedAtMs: Date.now(),
    };
    setCloudWorkspaces((prev) => {
      const rest = prev.filter((w) => w.workspaceId !== wsId);
      return [entry, ...rest];
    });
  }, []);

  useEffect(() => {
    appDataRef.current = appData;
    saveAppData(appData);
    if (cloudUser && cloudUser.emailVerified && cloudReadyRef.current) {
      saveAccountLocalData(cloudUser.uid, appData);
      saveLastCloudUid(cloudUser.uid);
    }
  }, [appData, cloudUser]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark');
    }
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const showToast = useCallback((text: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ text, type });
  }, []);

  // Network status listeners
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      showToast('تمت استعادة الاتصال بالإنترنت.');
    };
    const onOffline = () => {
      setIsOnline(false);
      showToast('أنت الآن في وضع عدم الاتصال (البيانات والبلوتوث يعملان محلياً).');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [showToast]);

  const handlePreferredEmailChange = useCallback((email: string) => {
    setPreferredEmail(email);
    savePreferredCloudEmail(email);
  }, []);

  const syncUserAfterAuth = useCallback(
    async (user: User) => {
      if (syncedUidRef.current === user.uid && cloudReadyRef.current) {
        return;
      }
      if (syncInFlightRef.current?.uid === user.uid) {
        return syncInFlightRef.current.promise;
      }

      const run = async () => {
        cloudReadyRef.current = false;
        if (!user.emailVerified) {
          setIsAdmin(false);
          return;
        }

        await ensureFreshIdToken(user);

        const authorized = await checkIsEmailAuthorized(user);
        if (!authorized) {
          syncedUidRef.current = null;
          cloudReadyRef.current = false;
          setIsAdmin(false);
          setCloudConflict(null);
          setPostLoginPrompt(null);
          setCloudWorkspaces([]);
          clearActiveLocalWorkspace();
          const blank = getDefaultAppData();
          appDataRef.current = blank;
          setAppData(blank);
          setActiveGroupId(null);
          setEnteredWorkspace(false);
          setStartStep('choose');
          await signOutCloud().catch(() => {});
          const msg = formatCloudAuthError({ code: 'auth/not-authorized-by-admin' });
          setCloudNotice(null);
          setCloudError(msg);
          showToast(msg, 'err');
          return;
        }

        const adminFlag = await checkIsAdminUser(user).catch(() => false);
        setIsAdmin(adminFlag);
        await ensureUserPrivateProfile(user, adminFlag ? 'admin' : 'doctor').catch(() => {});

        if (user.email) {
          setPreferredEmail(user.email);
          savePreferredCloudEmail(user.email);
        }

        const previousCloudUid = loadLastCloudUid();
        const isFreshSignInOrSwitch = previousCloudUid !== user.uid;

        const localBase = resolveLocalBaseForCloudUser({
          userUid: user.uid,
          lastCloudUid: previousCloudUid,
          activeLocalData: appDataRef.current,
          accountLocalData: loadAccountLocalData(user.uid),
        });

        let workspaces = await listUserWorkspacesFromCloud(user.uid).catch(() => []);
        if (workspaces.length === 0) {
          const mainDoc = await loadWorkspaceFromCloud(user.uid, DEFAULT_WORKSPACE_ID).catch(
            () => null,
          );
          if (mainDoc && mainDoc.settings?.initialized) {
            workspaces = [
              { workspaceId: DEFAULT_WORKSPACE_ID, data: mainDoc, updatedAtMs: Date.now() },
            ];
          }
        }
        setCloudWorkspaces(workspaces);

        const postDecision = decidePostLoginAction({
          isFreshSignInOrSwitch,
          cloudWorkspaces: workspaces,
          localData: localBase,
          preferredWorkspaceId: loadAccountActiveWorkspaceId(user.uid),
        });

        if (postDecision.mode === 'prompt_choice') {
          appDataRef.current = localBase;
          setAppData(localBase);
          setActiveGroupId(localBase.groups[0]?.id || null);
          syncedUidRef.current = user.uid;
          setPostLoginPrompt({
            user,
            workspaces: postDecision.workspaces,
            hasLocalData: postDecision.hasLocalData,
            allowClose: false,
          });
          setCloudError(null);
          setCloudNotice(null);
          return;
        }

        if (postDecision.mode === 'push_local') {
          updateActiveWorkspaceId(user.uid, postDecision.workspaceId);
          saveLastCloudUid(user.uid);
          saveAccountLocalData(user.uid, localBase);
          await saveWorkspaceToCloud(user.uid, localBase, postDecision.workspaceId);
          upsertCloudWorkspaceEntry(postDecision.workspaceId, localBase);
          cloudReadyRef.current = true;
          syncedUidRef.current = user.uid;
          showToast('تم ربط حسابك وحفظ بياناتك في السحابة بنجاح.');
          setCloudError(null);
          setCloudNotice(null);
          return;
        }

        if (postDecision.mode === 'setup_first') {
          updateActiveWorkspaceId(user.uid, postDecision.workspaceId);
          saveLastCloudUid(user.uid);
          saveAccountLocalData(user.uid, localBase);
          appDataRef.current = localBase;
          setAppData(localBase);
          setActiveGroupId(null);
          cloudReadyRef.current = true;
          syncedUidRef.current = user.uid;
          setEnteredWorkspace(false);
          setStartStep('setup');
          showToast('تم تسجيل الدخول بنجاح. أكمل بيانات الكلية والقسم والمادة ليتم حفظها في حسابك.');
          setCloudError(null);
          setCloudNotice(null);
          return;
        }

        // continue_session (e.g., page refresh with same active cloud user)
        const targetWsId = postDecision.workspaceId;
        updateActiveWorkspaceId(user.uid, targetWsId);
        saveLastCloudUid(user.uid);
        saveAccountLocalData(user.uid, localBase);
        appDataRef.current = localBase;
        setAppData(localBase);
        setActiveGroupId(localBase.groups[0]?.id || null);

        const cloudData =
          workspaces.find((w) => w.workspaceId === targetWsId)?.data ||
          (await loadWorkspaceFromCloud(user.uid, targetWsId));
        const decision = decideCloudSyncAction(localBase, cloudData);

        if (decision === 'restore_cloud' && cloudData) {
          appDataRef.current = cloudData;
          setAppData(cloudData);
          saveAccountLocalData(user.uid, cloudData);
          setActiveGroupId(cloudData.groups[0]?.id || null);
          cloudReadyRef.current = true;
          syncedUidRef.current = user.uid;
          showToast('تم استرجاع جميع بياناتك السابقة من السحابة بنجاح.');
        } else if (decision === 'push_local') {
          await saveWorkspaceToCloud(user.uid, localBase, targetWsId);
          upsertCloudWorkspaceEntry(targetWsId, localBase);
          saveAccountLocalData(user.uid, localBase);
          cloudReadyRef.current = true;
          syncedUidRef.current = user.uid;
          showToast('تم ربط حسابك وحفظ بياناتك في السحابة بنجاح.');
        } else if (decision === 'ask_conflict' && cloudData) {
          syncedUidRef.current = user.uid;
          setCloudConflict({ user, cloudData, workspaceId: targetWsId });
        } else {
          cloudReadyRef.current = true;
          syncedUidRef.current = user.uid;
          if (!localBase.settings.initialized) {
            setEnteredWorkspace(false);
            setStartStep('setup');
            showToast('تم تسجيل الدخول بنجاح. أكمل بيانات الكلية ليتم حفظها سحابياً.');
          }
        }
        setCloudError(null);
        setCloudNotice(null);
      };

      const promise = run().finally(() => {
        if (syncInFlightRef.current?.promise === promise) {
          syncInFlightRef.current = null;
        }
      });
      syncInFlightRef.current = { uid: user.uid, promise };
      return promise;
    },
    [showToast, updateActiveWorkspaceId, upsertCloudWorkspaceEntry],
  );

  // Firebase Auth session observer
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCloudUser(user);
      if (!user) {
        setIsAdmin(false);
        setCloudConflict(null);
        cloudReadyRef.current = false;
        syncedUidRef.current = null;
        return;
      }

      if (syncedUidRef.current && syncedUidRef.current !== user.uid) {
        syncedUidRef.current = null;
        cloudReadyRef.current = false;
      }

      if (user.email) {
        setPreferredEmail(user.email);
        savePreferredCloudEmail(user.email);
      }

      if (user.emailVerified) {
        syncUserAfterAuth(user).catch((err) => {
          const msg = formatCloudAuthError(err);
          setCloudError(msg);
        });
      } else {
        setIsAdmin(false);
        cloudReadyRef.current = false;
        const lastUid = loadLastCloudUid();
        if (lastUid && lastUid !== user.uid) {
          clearActiveLocalWorkspace();
          const blank = getDefaultAppData();
          appDataRef.current = blank;
          setAppData(blank);
          setActiveGroupId(null);
          setEnteredWorkspace(false);
          setStartStep('choose');
        }
      }
    });
    return () => unsub();
  }, [syncUserAfterAuth]);

  // Auto-sync workspace to Firestore when online, signed in, and email-verified
  useEffect(() => {
    if (
      !cloudUser ||
      !cloudUser.emailVerified ||
      !isOnline ||
      !cloudReadyRef.current ||
      !appData.settings.initialized
    ) {
      return;
    }
    const targetWsId = activeWorkspaceIdRef.current || DEFAULT_WORKSPACE_ID;
    const timer = setTimeout(() => {
      const snapshot = appDataRef.current;
      saveWorkspaceToCloud(cloudUser.uid, snapshot, targetWsId)
        .then(() => {
          upsertCloudWorkspaceEntry(targetWsId, snapshot);
          if ((appDataRef.current.offlineQueue || []).length > 0) {
            setAppData((prev) => ({ ...prev, offlineQueue: [] }));
          }
        })
        .catch(() => {});
    }, 1400);
    return () => clearTimeout(timer);
  }, [appData, cloudUser, isOnline, upsertCloudWorkspaceEntry]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setCloudBusy(true);
    setCloudError(null);
    setCloudNotice(null);
    try {
      handlePreferredEmailChange(email);
      const user = await signInWithEmailPassword(email, password);
      setCloudUser(user);
      if (!user.emailVerified) {
        setCloudNotice(
          'تم الدخول ولكن بريدك غير مفعّل بعد. افتح رسالة التفعيل في بريدك ثم اضغط «تم التفعيل — متابعة الدخول».',
        );
        return;
      }
      await syncUserAfterAuth(user);
    } catch (err) {
      const msg = formatCloudAuthError(err);
      setCloudError(msg);
      showToast(msg, 'err');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleEmailRegister = async (
    email: string,
    password: string,
    displayName?: string,
  ) => {
    setCloudBusy(true);
    setCloudError(null);
    setCloudNotice(null);
    try {
      handlePreferredEmailChange(email);
      const user = await registerWithEmailPassword(email, password, displayName);
      setCloudUser(user);
      setCloudNotice(
        `تم إنشاء الحساب وإرسال رابط التفعيل إلى ${user.email}. افتح بريدك واضغط على الرابط ثم اضغط «تم التفعيل — متابعة الدخول».`,
      );
      showToast('تم إنشاء الحساب وإرسال رابط التفعيل إلى بريدك.');
    } catch (err) {
      const msg = formatCloudAuthError(err);
      setCloudError(msg);
      showToast(msg, 'err');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleSendPasswordReset = async (email: string) => {
    setCloudBusy(true);
    setCloudError(null);
    setCloudNotice(null);
    try {
      await sendResetPasswordEmail(email);
      const msg = `تم إرسال رابط إعادة تعيين كلمة المرور إلى (${email.trim()}). افحص صندوق الوارد أو الرسائل غير المرغوب فيها.`;
      setCloudNotice(msg);
      showToast('تم إرسال رابط استعادة كلمة المرور.');
    } catch (err) {
      const msg = formatCloudAuthError(err);
      setCloudError(msg);
      showToast(msg, 'err');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleResendVerification = async () => {
    setCloudBusy(true);
    setCloudError(null);
    setCloudNotice(null);
    try {
      await resendVerificationEmail(cloudUser);
      setCloudNotice('تمت إعادة إرسال رابط التفعيل إلى بريدك الإلكتروني.');
      showToast('تمت إعادة إرسال رابط التفعيل.');
    } catch (err) {
      const msg = formatCloudAuthError(err);
      setCloudError(msg);
      showToast(msg, 'err');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleCheckEmailVerified = async () => {
    setCloudBusy(true);
    setCloudError(null);
    setCloudNotice(null);
    try {
      const refreshed = await reloadCurrentUser();
      if (!refreshed) {
        setCloudError('لم يتم العثور على جلسة مستخدم نشطة.');
        return;
      }
      setCloudUser(refreshed);
      if (!refreshed.emailVerified) {
        setCloudError(
          'لم يكتمل تفعيل البريد بعد. تأكد من فتح رابط التفعيل في Gmail ثم حاول مرة أخرى.',
        );
        return;
      }
      await syncUserAfterAuth(refreshed);
    } catch (err) {
      const msg = formatCloudAuthError(err);
      setCloudError(msg);
      showToast(msg, 'err');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleGoogleSignIn = async (emailHint?: string) => {
    setCloudBusy(true);
    setCloudError(null);
    setCloudNotice(null);
    try {
      const hint = emailHint !== undefined ? emailHint : preferredEmail;
      if (hint.trim()) {
        handlePreferredEmailChange(hint);
      }
      const user = await signInWithGooglePopup(hint);
      setCloudUser(user);
      await syncUserAfterAuth(user);
    } catch (err) {
      const msg = formatCloudAuthError(err);
      setCloudError(msg);
      showToast(msg, 'err');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleCloudSignOut = async () => {
    setCloudBusy(true);
    setCloudError(null);
    setCloudNotice(null);
    try {
      if (cloudUser && cloudUser.emailVerified && cloudReadyRef.current) {
        saveAccountLocalData(cloudUser.uid, appDataRef.current);
      }
      await signOutCloud();
      syncedUidRef.current = null;
      cloudReadyRef.current = false;
      activeWorkspaceIdRef.current = DEFAULT_WORKSPACE_ID;
      setActiveWorkspaceId(DEFAULT_WORKSPACE_ID);
      setCloudWorkspaces([]);
      setPostLoginPrompt(null);
      clearActiveLocalWorkspace();
      const blank = getDefaultAppData();
      appDataRef.current = blank;
      setAppData(blank);
      setActiveGroupId(null);
      setEnteredWorkspace(false);
      setStartStep('choose');
      setIsAdmin(false);
      setCloudConflict(null);
      showToast('تم تسجيل الخروج من الحساب السحابي.');
    } catch (err) {
      const msg = formatCloudAuthError(err);
      setCloudError(msg);
      showToast('تعذر تسجيل الخروج.', 'err');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleRestoreCloudWorkspace = (entry: CloudWorkspaceEntry) => {
    const uid = cloudUser?.uid || postLoginPrompt?.user.uid || null;
    updateActiveWorkspaceId(uid, entry.workspaceId);
    appDataRef.current = entry.data;
    setAppData(entry.data);
    setActiveGroupId(entry.data.groups[0]?.id || null);
    if (uid) {
      saveAccountLocalData(uid, entry.data);
      saveLastCloudUid(uid);
      syncedUidRef.current = uid;
    }
    setPostLoginPrompt(null);
    cloudReadyRef.current = true;
    setEnteredWorkspace(true);
    setStartStep('choose');
    showToast('تم استرجاع بياناتك السابقة وموادك بنجاح.');
  };

  const handleStartNewCloudWorkspace = () => {
    const uid = cloudUser?.uid || postLoginPrompt?.user.uid || null;
    const newWsId = generateWorkspaceId();
    updateActiveWorkspaceId(uid, newWsId);
    const blank = getDefaultAppData();
    appDataRef.current = blank;
    setAppData(blank);
    setActiveGroupId(null);
    if (uid) {
      saveAccountLocalData(uid, blank);
      saveLastCloudUid(uid);
      syncedUidRef.current = uid;
    }
    setPostLoginPrompt(null);
    cloudReadyRef.current = true;
    setEnteredWorkspace(false);
    setStartStep('setup');
    showToast('تم فتح قسم جديد — أدخل بيانات القسم والمادة ليتم حفظها مع بقاء بياناتك السابقة.');
  };

  const handleOpenWorkspaceChoice = async () => {
    if (!cloudUser || !cloudUser.emailVerified) return;
    setCloudBusy(true);
    try {
      const latest = await listUserWorkspacesFromCloud(cloudUser.uid).catch(() => cloudWorkspaces);
      const list = latest.length > 0 ? latest : cloudWorkspaces;
      setCloudWorkspaces(list);
      setPostLoginPrompt({
        user: cloudUser,
        workspaces: list,
        hasLocalData: false,
        allowClose: true,
      });
    } finally {
      setCloudBusy(false);
    }
  };

  const performCloudSave = async () => {
    if (!cloudUser || !cloudUser.emailVerified) return;
    const targetWsId = activeWorkspaceIdRef.current || DEFAULT_WORKSPACE_ID;
    setCloudBusy(true);
    setCloudError(null);
    try {
      await saveWorkspaceToCloud(cloudUser.uid, appDataRef.current, targetWsId);
      upsertCloudWorkspaceEntry(targetWsId, appDataRef.current);
      if ((appDataRef.current.offlineQueue || []).length > 0) {
        setAppData((prev) => ({ ...prev, offlineQueue: [] }));
      }
      showToast('تم حفظ جميع البيانات في السحابة بنجاح.');
    } catch (err) {
      const msg = formatCloudAuthError(err);
      setCloudError(msg);
      showToast(msg, 'err');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleCloudSave = async () => {
    if (!cloudUser || !cloudUser.emailVerified) {
      showToast('يرجى تسجيل الدخول وتفعيل بريدك أولاً.', 'err');
      return;
    }
    const targetWsId = activeWorkspaceIdRef.current || DEFAULT_WORKSPACE_ID;
    try {
      const existing = await loadWorkspaceFromCloud(cloudUser.uid, targetWsId);
      if (existing) {
        setConfirmState({
          open: true,
          title: 'تحديث النسخة السحابية',
          message:
            'سيتم تحديث النسخة السحابية المحفوظة لهذا الحساب بالبيانات الحالية على هذا الجهاز. هل تريد المتابعة؟',
          confirmLabel: 'حفظ وتحديث السحابة',
          danger: false,
          onConfirm: () => {
            setConfirmState((c) => ({ ...c, open: false }));
            performCloudSave().catch(() => {});
          },
        });
        return;
      }
    } catch (err) {
      const msg = formatCloudAuthError(err);
      setCloudError(msg);
      showToast(msg, 'err');
      return;
    }
    await performCloudSave();
  };

  const handleCloudLoad = async () => {
    if (!cloudUser || !cloudUser.emailVerified) {
      showToast('يرجى تسجيل الدخول وتفعيل بريدك أولاً.', 'err');
      return;
    }
    const targetWsId = activeWorkspaceIdRef.current || DEFAULT_WORKSPACE_ID;
    setCloudBusy(true);
    setCloudError(null);
    try {
      const loaded = await loadWorkspaceFromCloud(cloudUser.uid, targetWsId);
      if (!loaded) {
        showToast('لا توجد نسخة محفوظة في السحابة لهذا القسم بعد.', 'err');
        return;
      }
      appDataRef.current = loaded;
      setAppData(loaded);
      saveAccountLocalData(cloudUser.uid, loaded);
      saveLastCloudUid(cloudUser.uid);
      upsertCloudWorkspaceEntry(targetWsId, loaded);
      setActiveGroupId(loaded.groups[0]?.id || null);
      cloudReadyRef.current = true;
      syncedUidRef.current = cloudUser.uid;
      showToast('تم استرجاع البيانات من السحابة بنجاح.');
    } catch (err) {
      const msg = formatCloudAuthError(err);
      setCloudError(msg);
      showToast(msg, 'err');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleCloudDeleteBackup = () => {
    if (!cloudUser || !cloudUser.emailVerified) return;
    const targetWsId = activeWorkspaceIdRef.current || DEFAULT_WORKSPACE_ID;
    setConfirmState({
      open: true,
      title: 'حذف النسخة السحابية',
      message:
        'تحذير: سيتم حذف بيانات هذا القسم من التخزين السحابي نهائياً (ستبقى البيانات المحلية على هذا الجهاز كما هي). هل تريد الحذف؟',
      confirmLabel: 'حذف من السحابة',
      danger: true,
      onConfirm: async () => {
        setConfirmState((c) => ({ ...c, open: false }));
        setCloudBusy(true);
        try {
          await deleteWorkspaceFromCloud(cloudUser.uid, targetWsId);
          setCloudWorkspaces((prev) => prev.filter((w) => w.workspaceId !== targetWsId));
          cloudReadyRef.current = false;
          showToast('تم حذف النسخة السحابية بنجاح.');
        } catch (err) {
          const msg = formatCloudAuthError(err);
          setCloudError(msg);
          showToast(msg, 'err');
        } finally {
          setCloudBusy(false);
        }
      },
    });
  };

  const handleSyncOfflineQueue = async () => {
    if (!cloudUser || !cloudUser.emailVerified) {
      setAppData((prev) => ({ ...prev, offlineQueue: [] }));
      showToast('تم تثبيت السجلات المحلية. سجّل الدخول بحسابك للمزامنة السحابية.');
      return;
    }
    await performCloudSave();
  };

  const handleSaveSettings = (
    newSettings: AcademicSettings,
    initialDoctor?: { name: string; subject: string },
  ) => {
    const wasInitialized = appDataRef.current.settings.initialized;
    setAppData((prev) => {
      let nextDoctors = prev.doctors || [];
      let nextActiveDoctorId = prev.activeDoctorId || null;

      if (initialDoctor && initialDoctor.name && initialDoctor.subject) {
        const docId = genId('doc');
        nextDoctors = [
          ...nextDoctors,
          {
            id: docId,
            name: initialDoctor.name,
            subject: initialDoctor.subject,
            department: newSettings.departmentName,
          },
        ];
        nextActiveDoctorId = docId;
      }

      return {
        ...prev,
        settings: {
          ...newSettings,
          absenceThreshold:
            newSettings.absenceThreshold ?? prev.settings.absenceThreshold ?? 10,
        },
        doctors: nextDoctors,
        activeDoctorId: nextActiveDoctorId,
      };
    });

    if (!wasInitialized) {
      setEnteredWorkspace(true);
    }
    showToast('تم حفظ الإعدادات بنجاح.');
  };

  const handleLoadDemo = () => {
    const demo = createDemoAppData();
    setAppData(demo);
    setActiveGroupId(demo.groups[0]?.id || null);
    setActiveTab('groups');
    setEnteredWorkspace(true);
    showToast('تم تحميل البيانات التجريبية بنجاح.');
  };

  const handleAddDoctor = (name: string, subject: string, department: string): string => {
    const id = genId('doc');
    const newDoc: DoctorSubject = {
      id,
      name: name.trim(),
      subject: subject.trim(),
      department: department.trim() || appDataRef.current.settings.departmentName,
    };
    setAppData((prev) => ({
      ...prev,
      doctors: [...(prev.doctors || []), newDoc],
      activeDoctorId: id,
    }));
    showToast(`تمت إضافة "${newDoc.name} — ${newDoc.subject}".`);
    return id;
  };

  const handleSelectDoctor = (doctorId: string | null) => {
    setAppData((prev) => ({
      ...prev,
      activeDoctorId: doctorId,
    }));
  };

  const handleDeleteDoctor = (doctorId: string) => {
    const docItem = (appDataRef.current.doctors || []).find((d) => d.id === doctorId);
    if (!docItem) return;
    setConfirmState({
      open: true,
      title: 'حذف الدكتور والمادة',
      message: `هل تريد حذف "${docItem.name} — ${docItem.subject}" من القائمة؟`,
      confirmLabel: 'حذف',
      danger: true,
      onConfirm: () => {
        setAppData((prev) => {
          const nextDoctors = (prev.doctors || []).filter((d) => d.id !== doctorId);
          const nextActive =
            prev.activeDoctorId === doctorId ? nextDoctors[0]?.id || null : prev.activeDoctorId;
          return {
            ...prev,
            doctors: nextDoctors,
            activeDoctorId: nextActive,
          };
        });
        setConfirmState((c) => ({ ...c, open: false }));
        showToast(`تم حذف "${docItem.name}".`);
      },
    });
  };

  const handleMarkAttendance = (
    studentId: string,
    date: string,
    source: OfflineScanRecord['source'],
  ): { status: 'marked' | 'already'; student: Student } => {
    const current = appDataRef.current;
    const target = current.students.find((s) => s.id === studentId);
    if (!target) {
      throw new Error('Student not found');
    }

    const activeDocId = current.activeDoctorId || null;
    const existingDates = getEffectiveAttendanceDates(target, activeDocId);
    const alreadyPresent = existingDates.includes(date);

    const curSessions = current.groupSessions[target.groupId] || [];
    const nextSessions = curSessions.includes(date) ? curSessions : [...curSessions, date];

    if (alreadyPresent) {
      if (nextSessions !== curSessions) {
        setAppData((prev) => ({
          ...prev,
          groupSessions: {
            ...prev.groupSessions,
            [target.groupId]: nextSessions,
          },
        }));
      }
      return { status: 'already', student: target };
    }

    const nextAttendanceDates = target.attendanceDates.includes(date)
      ? target.attendanceDates
      : [...target.attendanceDates, date];

    const nextDoctorAttendance = { ...(target.doctorAttendance || {}) };
    if (activeDocId) {
      const curDocDates = nextDoctorAttendance[activeDocId] || [];
      nextDoctorAttendance[activeDocId] = curDocDates.includes(date)
        ? curDocDates
        : [...curDocDates, date];
    }

    const updatedStudent: Student = {
      ...target,
      attendanceDates: nextAttendanceDates,
      doctorAttendance: nextDoctorAttendance,
    };

    const offlineRecord: OfflineScanRecord | null = !navigator.onLine
      ? {
          id: genId('off'),
          studentId: target.id,
          studentCode: target.code,
          doctorId: activeDocId,
          date,
          source,
          timestamp: new Date().toISOString(),
        }
      : null;

    setAppData((prev) => ({
      ...prev,
      groupSessions: {
        ...prev.groupSessions,
        [target.groupId]: nextSessions,
      },
      students: prev.students.map((s) => (s.id === studentId ? updatedStudent : s)),
      offlineQueue: offlineRecord
        ? [...(prev.offlineQueue || []), offlineRecord]
        : prev.offlineQueue || [],
    }));

    return { status: 'marked', student: updatedStudent };
  };

  const handleAddGroup = (name: string) => {
    const id = genId('grp');
    setAppData((prev) => ({
      ...prev,
      groups: [...prev.groups, { id, name }],
    }));
    setActiveGroupId(id);
    showToast(`تم إنشاء الكروب "${name}".`);
  };

  const handleDeleteGroup = (groupId: string) => {
    const grp = appData.groups.find((g) => g.id === groupId);
    if (!grp) return;
    setConfirmState({
      open: true,
      title: 'حذف الكروب',
      message: `هل أنت متأكد من حذف "${grp.name}" وجميع طلابه وسجلاتهم؟`,
      confirmLabel: 'حذف الكروب',
      danger: true,
      onConfirm: () => {
        setAppData((prev) => {
          const nextGroups = prev.groups.filter((g) => g.id !== groupId);
          const nextSessions = { ...prev.groupSessions };
          delete nextSessions[groupId];
          setActiveGroupId(nextGroups[0]?.id || null);
          return {
            ...prev,
            groups: nextGroups,
            students: prev.students.filter((s) => s.groupId !== groupId),
            groupSessions: nextSessions,
          };
        });
        setConfirmState((c) => ({ ...c, open: false }));
        showToast(`تم حذف "${grp.name}".`);
      },
    });
  };

  const handleAddSingleStudent = (
    name: string,
    uniId: string,
    groupId: string,
    department: string,
  ) => {
    const code = generateNextStudentCode(appDataRef.current.students);
    const activeDocId = appDataRef.current.activeDoctorId;
    const newStu: Student = {
      id: genId('stu'),
      code,
      name,
      uniId,
      groupId,
      department: department || appDataRef.current.settings.departmentName,
      attendanceDates: [],
      doctorAttendance: activeDocId ? { [activeDocId]: [] } : {},
    };
    setAppData((prev) => ({
      ...prev,
      students: [...prev.students, newStu],
    }));
    showToast(`تمت إضافة الطالب "${name}" بالكود (${code}).`);
  };

  const handleAddBatchStudents = (names: string[], groupId: string) => {
    const existing = [...appDataRef.current.students];
    const activeDocId = appDataRef.current.activeDoctorId;
    const defaultDept = appDataRef.current.settings.departmentName;
    const newStudents: Student[] = [];

    for (const name of names) {
      const code = generateNextStudentCode([...existing, ...newStudents]);
      newStudents.push({
        id: genId('stu'),
        code,
        name,
        uniId: '',
        groupId,
        department: defaultDept,
        attendanceDates: [],
        doctorAttendance: activeDocId ? { [activeDocId]: [] } : {},
      });
    }

    setAppData((prev) => ({
      ...prev,
      students: [...prev.students, ...newStudents],
    }));
    showToast(`تمت إضافة ${names.length} طالب وتوليد رموزهم الثلاثية بنجاح.`);
  };

  const handleUpdateStudentInfo = (
    studentId: string,
    updates: Partial<
      Pick<Student, 'name' | 'uniId' | 'department' | 'stage' | 'phone' | 'email' | 'notes'>
    >,
  ) => {
    setAppData((prev) => ({
      ...prev,
      students: prev.students.map((s) => (s.id === studentId ? { ...s, ...updates } : s)),
    }));
    showToast('تم حفظ بيانات الطالب وقسمه الخاص.');
  };

  const handleDeleteStudent = (studentId: string) => {
    const stu = appData.students.find((s) => s.id === studentId);
    if (!stu) return;
    setConfirmState({
      open: true,
      title: 'حذف الطالب',
      message: `هل تريد حذف الطالب "${stu.name}" [${stu.code}] نهائياً من السنة الحالية؟`,
      confirmLabel: 'حذف',
      danger: true,
      onConfirm: () => {
        setAppData((prev) => ({
          ...prev,
          students: prev.students.filter((s) => s.id !== studentId),
        }));
        setConfirmState((c) => ({ ...c, open: false }));
        showToast(`تم حذف الطالب "${stu.name}".`);
      },
    });
  };

  const handleRecordGroupSessionToday = (groupId: string) => {
    const today = formatLocalDate(new Date());
    const existing = appData.groupSessions[groupId] || [];
    if (existing.includes(today)) {
      showToast(`تاريخ (${today}) معتمد مسبقاً كجلسة محاضرة لهذا الكروب.`);
      return;
    }
    setAppData((prev) => ({
      ...prev,
      groupSessions: {
        ...prev.groupSessions,
        [groupId]: [...existing, today].sort(),
      },
    }));
    showToast(`تم اعتماد تاريخ (${today}) كجلسة محاضرة لهذا الكروب.`);
  };

  const handleExportCSV = (groupId: string | null) => {
    const list = groupId
      ? appData.students.filter((s) => s.groupId === groupId)
      : appData.students;
    if (!list.length) {
      showToast('لا توجد بيانات طلاب لتصديرها.', 'err');
      return;
    }
    const csv = generateCSVContent(appData, groupId);
    const grp = groupId ? appData.groups.find((g) => g.id === groupId) : null;
    const fname = grp
      ? `حضور_${grp.name.replace(/\s+/g, '_')}.csv`
      : `حضور_${appData.settings.departmentName.replace(/\s+/g, '_')}.csv`;

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fname;
    a.click();
    URL.revokeObjectURL(url);
    showToast('تم تصدير ملف CSV بنجاح.');
  };

  const handlePrintGroupQRs = async (groupId: string) => {
    const grp = appData.groups.find((g) => g.id === groupId);
    const students = appData.students.filter((s) => s.groupId === groupId);
    if (!grp || !students.length) {
      showToast('لا يوجد طلاب في هذا الكروب للطباعة.', 'err');
      return;
    }

    const items = await Promise.all(
      students.map(async (s) => ({
        s,
        url: await generateQRDataURL(s.code, 120),
      })),
    );

    const gridHtml = items
      .map(
        ({ s, url }) => `
        <div class="print-qr-item">
          <div style="font-weight:bold; font-size:14px;">${s.name}</div>
          <div style="font-size:12px; color:#475569; margin-bottom:4px;">${grp.name} · ${s.department || appData.settings.departmentName}</div>
          <img src="${url}" style="width:120px; height:120px;" />
          <div style="font-size:13px; font-weight:bold; color:#0f172a; margin-top:2px;">${s.code}</div>
        </div>`,
      )
      .join('');

    setPrintHtml(
      `<h2 style="text-align:center; margin-bottom:14px;">${appData.settings.collegeName} - ${appData.settings.departmentName} | ${grp.name}</h2><div class="print-qr-grid">${gridHtml}</div>`,
    );
    setTimeout(() => window.print(), 250);
  };

  const handlePrintGroupReport = (groupId: string) => {
    const grp = appData.groups.find((g) => g.id === groupId);
    const students = appData.students.filter((s) => s.groupId === groupId);
    const ctx = getYearContext(appData, null);
    if (!grp || !students.length || !ctx) {
      showToast('لا يوجد طلاب في هذا الكروب.', 'err');
      return;
    }
    const activeDoc = (appData.doctors || []).find((d) => d.id === appData.activeDoctorId);
    const rows = students
      .map((s, i) => {
        const st = getStudentStats(s, ctx);
        return `<tr><td>${i + 1}</td><td><strong>${s.code}</strong></td><td>${s.name}</td><td>${s.department || appData.settings.departmentName}</td><td>${s.uniId || '—'}</td><td>${st.present}</td><td>${st.absent}</td><td>${st.attendancePct}%</td><td>${st.pct}%</td></tr>`;
      })
      .join('');

    setPrintHtml(`
      <h2 style="text-align:center;">تقرير الحضور والغياب - ${appData.settings.collegeName} / ${appData.settings.departmentName}</h2>
      <p style="text-align:center;">العام الدراسي: ${appData.settings.yearLabel} | الكروب: <strong>${grp.name}</strong>${activeDoc ? ` | ${activeDoc.name} (${activeDoc.subject})` : ''}</p>
      <table class="print-table">
        <thead><tr><th>#</th><th>الكود</th><th>اسم الطالب</th><th>القسم</th><th>الرقم الجامعي</th><th>الحضور</th><th>الغياب</th><th>نسبة الحضور</th><th>نسبة الغياب</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    `);
    setTimeout(() => window.print(), 200);
  };

  const handleAddManualDateInProfile = (studentId: string, date: string) => {
    setAppData((prev) => {
      const stu = prev.students.find((s) => s.id === studentId);
      if (!stu) return prev;
      const docId = prev.activeDoctorId;
      const curDocDates = docId ? stu.doctorAttendance?.[docId] || [] : stu.attendanceDates;
      if (curDocDates.includes(date)) return prev;

      const curSessions = prev.groupSessions[stu.groupId] || [];
      const nextSessions = curSessions.includes(date) ? curSessions : [...curSessions, date];

      const nextDoctorAttendance = { ...(stu.doctorAttendance || {}) };
      if (docId) {
        nextDoctorAttendance[docId] = [...curDocDates, date];
      }

      return {
        ...prev,
        groupSessions: {
          ...prev.groupSessions,
          [stu.groupId]: nextSessions,
        },
        students: prev.students.map((s) =>
          s.id === studentId
            ? {
                ...s,
                attendanceDates: s.attendanceDates.includes(date)
                  ? s.attendanceDates
                  : [...s.attendanceDates, date],
                doctorAttendance: nextDoctorAttendance,
              }
            : s,
        ),
      };
    });
    showToast(`تم تسجيل حضور يوم ${date}.`);
  };

  const handleRemoveDateInProfile = (studentId: string, date: string) => {
    setAppData((prev) => ({
      ...prev,
      students: prev.students.map((s) => {
        if (s.id !== studentId) return s;
        const docId = prev.activeDoctorId;
        const nextDoctorAttendance = { ...(s.doctorAttendance || {}) };
        if (docId && Array.isArray(nextDoctorAttendance[docId])) {
          nextDoctorAttendance[docId] = nextDoctorAttendance[docId].filter((d) => d !== date);
        }
        return {
          ...s,
          attendanceDates: s.attendanceDates.filter((d) => d !== date),
          doctorAttendance: nextDoctorAttendance,
        };
      }),
    }));
    showToast(`تم حذف حضور يوم ${date}.`);
  };

  const handleArchiveAndStartNewYear = (
    newLabel: string,
    newStart: string,
    newEnd: string,
    keepStudents: boolean,
  ) => {
    setConfirmState({
      open: true,
      title: 'أرشفة العام الدراسي',
      message: `سيتم حفظ العام الدراسي الحالي (${appData.settings.yearLabel}) بكافة بياناته في الأرشيف والانتقال إلى (${newLabel}). هل تريد المتابعة؟`,
      confirmLabel: 'أرشفة والانتقال للعام الجديد',
      danger: false,
      onConfirm: () => {
        setAppData((prev) => {
          const snapshot = {
            archiveId: genId('arch'),
            yearLabel:
              prev.settings.yearLabel ||
              `${prev.settings.startDate.slice(0, 4)}-${prev.settings.endDate.slice(0, 4)}`,
            archivedAt: formatLocalDate(new Date()),
            settings: JSON.parse(JSON.stringify(prev.settings)),
            doctors: JSON.parse(JSON.stringify(prev.doctors || [])),
            groups: JSON.parse(JSON.stringify(prev.groups)),
            students: JSON.parse(JSON.stringify(prev.students)),
            groupSessions: JSON.parse(JSON.stringify(prev.groupSessions)),
          };

          const nextGroups = keepStudents ? prev.groups : [];
          const nextStudents = keepStudents
            ? prev.students.map((s) => ({
                ...s,
                attendanceDates: [],
                doctorAttendance: {},
              }))
            : [];
          if (!keepStudents) setActiveGroupId(null);

          return {
            ...prev,
            archivedYears: [snapshot, ...prev.archivedYears],
            settings: {
              ...prev.settings,
              yearLabel: newLabel,
              startDate: newStart,
              endDate: newEnd,
            },
            groups: nextGroups,
            students: nextStudents,
            groupSessions: {},
          };
        });
        setConfirmState((c) => ({ ...c, open: false }));
        showToast(`تمت أرشفة العام السابق بنجاح وبدء العام الجديد (${newLabel}).`);
      },
    });
  };

  const handleDeleteArchivedYear = (archiveId: string) => {
    setConfirmState({
      open: true,
      title: 'حذف أرشيف سنة دراسية',
      message: 'هل تريد حذف هذه السنة من الأرشيف نهائياً؟',
      confirmLabel: 'حذف',
      danger: true,
      onConfirm: () => {
        setAppData((prev) => ({
          ...prev,
          archivedYears: prev.archivedYears.filter((a) => a.archiveId !== archiveId),
        }));
        setConfirmState((c) => ({ ...c, open: false }));
        showToast('تم حذف الأرشيف.');
      },
    });
  };

  const handleExportBackupJSON = () => {
    const blob = new Blob([JSON.stringify(appData, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup_attendance_${formatLocalDate(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('تم تصدير النسخة الاحتياطية بنجاح.');
  };

  const handleImportBackupJSON = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(String(e.target?.result || ''));
        if (!parsed.settings || !Array.isArray(parsed.students)) {
          throw new Error('Invalid format');
        }
        const restored: AppData = {
          ...appData,
          ...parsed,
          doctors: Array.isArray(parsed.doctors) ? parsed.doctors : [],
          archivedYears: Array.isArray(parsed.archivedYears) ? parsed.archivedYears : [],
        };
        setAppData(restored);
        setActiveGroupId(restored.groups[0]?.id || null);
        showToast('تم استرجاع النسخة الاحتياطية بنجاح.');
      } catch {
        showToast('تعذر قراءة ملف النسخة الاحتياطية.', 'err');
      }
    };
    reader.readAsText(file);
  };

  const handleResetAllData = () => {
    setConfirmState({
      open: true,
      title: 'تصفير جميع البيانات',
      message: 'تحذير: سيتم مسح جميع الكروبات والطلاب والأرشيف وسجلات الحضور بشكل نهائي. هل أنت متأكد؟',
      confirmLabel: 'مسح الكل',
      danger: true,
      onConfirm: () => {
        localStorage.removeItem(STORAGE_KEY);
        const reset = getDefaultAppData();
        appDataRef.current = reset;
        if (cloudUser && cloudUser.emailVerified) {
          saveAccountLocalData(cloudUser.uid, reset);
        }
        setAppData(reset);
        setActiveGroupId(null);
        setEnteredWorkspace(false);
        setStartStep('choose');
        setConfirmState((c) => ({ ...c, open: false }));
        showToast('تم تصفير جميع البيانات.');
      },
    });
  };

  const handlePrintHTML = (htmlContent: string) => {
    setPrintHtml(htmlContent);
    setTimeout(() => window.print(), 200);
  };

  const activeDoctor = (appData.doctors || []).find((d) => d.id === appData.activeDoctorId) || null;
  const showEntryGate = appData.settings.initialized && !enteredWorkspace;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <Header
        settings={appData.settings}
        activeTab={activeTab}
        theme={theme}
        cloudUser={cloudUser}
        isAdmin={isAdmin}
        showNav={appData.settings.initialized && enteredWorkspace}
        onSwitchTab={(tab) => {
          setEnteredWorkspace(true);
          setActiveTab(tab);
        }}
        onToggleTheme={handleToggleTheme}
        onOpenCloudOrSettings={() => {
          if (!appData.settings.initialized) {
            setStartStep('choose');
            setTimeout(() => {
              document
                .getElementById('admin-access-panel')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 50);
          } else {
            setEnteredWorkspace(true);
            setActiveTab('settings');
          }
        }}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 left-5 z-[75] rounded-lg border px-4 py-3 text-sm font-semibold shadow-lg ${
            toast.type === 'err'
              ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
          }`}
        >
          {toast.text}
        </div>
      )}

      {!appData.settings.initialized ? (
        <main className="mx-auto max-w-3xl px-4 py-8">
          {startStep === 'choose' ? (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  مرحباً بك — اختر طريقة الدخول قبل ملء المعلومات
                </h1>
                <p className="mt-1.5 mb-5 text-sm text-slate-600 dark:text-slate-400">
                  يمكنك تسجيل الدخول بالبريد الإلكتروني (Gmail) وكلمة المرور لاسترجاع بياناتك
                  السابقة أو حفظها تلقائياً في السحابة، أو المتابعة محلياً لملء معلومات الكلية والقسم
                  لأول مرة.
                </p>

                <CloudSignInPanel
                  variant="start"
                  cloudUser={cloudUser}
                  isAdmin={isAdmin}
                  cloudBusy={cloudBusy}
                  cloudError={cloudError}
                  cloudNotice={cloudNotice}
                  preferredEmail={preferredEmail}
                  cloudWorkspaces={cloudWorkspaces}
                  activeWorkspaceId={activeWorkspaceId}
                  onOpenWorkspaceChoice={() => {
                    handleOpenWorkspaceChoice().catch(() => {});
                  }}
                  onStartNewWorkspace={handleStartNewCloudWorkspace}
                  onPreferredEmailChange={handlePreferredEmailChange}
                  onEmailSignIn={handleEmailSignIn}
                  onEmailRegister={handleEmailRegister}
                  onSendPasswordReset={handleSendPasswordReset}
                  onResendVerification={handleResendVerification}
                  onCheckEmailVerified={handleCheckEmailVerified}
                  onGoogleSignIn={handleGoogleSignIn}
                  onCloudSignOut={handleCloudSignOut}
                  onCloudLoad={handleCloudLoad}
                  onCloudDeleteBackup={handleCloudDeleteBackup}
                />

                {cloudUser && cloudUser.emailVerified && (
                  <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50/50 p-5 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      إعداد القسم والكروبات والطلاب
                    </h2>
                    <p className="mt-1 mb-4 text-sm text-slate-600 dark:text-slate-400">
                      انتقل لإدخال بيانات الكلية والقسم والمادة الدراسية لفتح قسم الكروبات والطلاب
                      وحفظها مباشرةً في حسابك السحابي.
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setStartStep('setup')}
                        className="whitespace-nowrap rounded-lg bg-blue-800 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-900 dark:bg-blue-700 dark:hover:bg-blue-600"
                      >
                        إعداد القسم والبدء بالكروبات والطلاب
                      </button>
                      <button
                        type="button"
                        onClick={handleLoadDemo}
                        className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        تحميل بيانات تجريبية جاهزة
                      </button>
                    </div>
                  </div>
                )}

                {cloudUser && cloudUser.emailVerified && isAdmin && (
                  <div
                    id="admin-access-panel"
                    className="mt-6 border-t border-slate-200 pt-6 dark:border-slate-800"
                  >
                    <AdminAccessPanel cloudUser={cloudUser} isAdmin={isAdmin} />
                  </div>
                )}

                {!cloudUser && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-800/40">
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      المتابعة بدون تسجيل دخول (إعداد محلي لأول مرة)
                    </h2>
                    <p className="mt-1 mb-4 text-sm text-slate-600 dark:text-slate-400">
                      إذا لم ترغب بإنشاء حساب الآن، يمكنك الانتقال مباشرةً لملء بيانات الكلية
                      والقسم والعام الدراسي وحفظها على هذا الجهاز (ويمكنك ربط حسابك لاحقاً من
                      الإعدادات).
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setStartStep('setup')}
                        className="whitespace-nowrap rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
                      >
                        ملء المعلومات والبدء محلياً
                      </button>
                      <button
                        type="button"
                        onClick={handleLoadDemo}
                        className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        تحميل بيانات تجريبية جاهزة
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <CloudSignInPanel
                variant="start"
                cloudUser={cloudUser}
                isAdmin={isAdmin}
                cloudBusy={cloudBusy}
                cloudError={cloudError}
                cloudNotice={cloudNotice}
                preferredEmail={preferredEmail}
                cloudWorkspaces={cloudWorkspaces}
                activeWorkspaceId={activeWorkspaceId}
                onOpenWorkspaceChoice={() => {
                  handleOpenWorkspaceChoice().catch(() => {});
                }}
                onStartNewWorkspace={handleStartNewCloudWorkspace}
                onPreferredEmailChange={handlePreferredEmailChange}
                onEmailSignIn={handleEmailSignIn}
                onEmailRegister={handleEmailRegister}
                onSendPasswordReset={handleSendPasswordReset}
                onResendVerification={handleResendVerification}
                onCheckEmailVerified={handleCheckEmailVerified}
                onGoogleSignIn={handleGoogleSignIn}
                onCloudSignOut={handleCloudSignOut}
                onCloudLoad={handleCloudLoad}
                onCloudDeleteBackup={handleCloudDeleteBackup}
              />

              <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                  <div>
                    <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                      {cloudUser && cloudUser.emailVerified && cloudWorkspaces.length > 0
                        ? 'إضافة قسم جديد ومعلومات جديدة'
                        : 'إعداد التطبيق لأول مرة'}
                    </h1>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                      {cloudUser && cloudUser.emailVerified && cloudWorkspaces.length > 0
                        ? 'أدخل بيانات القسم الجديد والمادة الدراسية وسيُحفظ في حسابك بشكل منفصل عن بياناتك السابقة.'
                        : 'أدخل بيانات الكلية والقسم وحدد العام الدراسي وأيام الدوام الأسبوعية.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {cloudUser && cloudUser.emailVerified && cloudWorkspaces.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          handleOpenWorkspaceChoice().catch(() => {});
                        }}
                        className="whitespace-nowrap rounded-lg bg-blue-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-900 dark:bg-blue-700"
                      >
                        الرجوع للبيانات القديمة
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setStartStep('choose')}
                      className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      العودة لشاشة الدخول
                    </button>
                  </div>
                </div>
                <SettingsForm
                  initialSettings={appData.settings}
                  isSetup={true}
                  onSave={handleSaveSettings}
                  onLoadDemo={handleLoadDemo}
                />
              </div>
            </div>
          )}
        </main>
      ) : showEntryGate ? (
        <DoctorEntryGate
          settings={appData.settings}
          doctors={appData.doctors || []}
          activeDoctorId={appData.activeDoctorId}
          cloudUser={cloudUser}
          isAdmin={isAdmin}
          cloudBusy={cloudBusy}
          cloudError={cloudError}
          preferredEmail={preferredEmail}
          onPreferredEmailChange={handlePreferredEmailChange}
          onSelectDoctorAndEnter={(docId) => {
            handleSelectDoctor(docId);
            setEnteredWorkspace(true);
          }}
          onAddDoctor={handleAddDoctor}
          onEmailSignIn={handleEmailSignIn}
          onEmailRegister={handleEmailRegister}
          onCheckEmailVerified={handleCheckEmailVerified}
          onGoogleSignIn={handleGoogleSignIn}
        />
      ) : (
        <main className="mx-auto max-w-6xl px-4 py-6 pb-16">
          {/* Academic Context & Active Doctor/Subject Bar */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
            <div className="font-mono-num">
              العام الدراسي:{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {appData.settings.yearLabel}
              </strong>{' '}
              · {appData.settings.startDate} إلى {appData.settings.endDate} · الدوام:{' '}
              {appData.settings.workDays.length} أيام/أسبوع
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {appData.doctors.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <BookOpen
                    className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400"
                    aria-hidden="true"
                  />
                  <label htmlFor="active-doctor-select" className="sr-only">
                    الدكتور والمادة النشطة
                  </label>
                  <select
                    id="active-doctor-select"
                    value={appData.activeDoctorId || ''}
                    onChange={(e) => handleSelectDoctor(e.target.value || null)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="">السجل العام (بدون تحديد مادة)</option>
                    {appData.doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} — {d.subject}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="button"
                onClick={() => setEnteredWorkspace(false)}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <ArrowRightLeft className="h-3 w-3" aria-hidden="true" />
                <span>{activeDoctor ? 'تبديل الدكتور / المادة' : 'اختيار الدكتور والمادة'}</span>
              </button>
            </div>
          </div>

          {activeTab === 'scanner' && (
            <ScannerTab
              appData={appData}
              isOnline={isOnline}
              onMarkAttendance={handleMarkAttendance}
              onSyncOfflineQueue={handleSyncOfflineQueue}
            />
          )}

          {activeTab === 'groups' && (
            <GroupsTab
              appData={appData}
              activeGroupId={activeGroupId}
              onSelectGroup={setActiveGroupId}
              onAddGroup={handleAddGroup}
              onDeleteGroup={handleDeleteGroup}
              onAddSingleStudent={handleAddSingleStudent}
              onAddBatchStudents={handleAddBatchStudents}
              onDeleteStudent={handleDeleteStudent}
              onRecordGroupSessionToday={handleRecordGroupSessionToday}
              onExportCSV={handleExportCSV}
              onPrintGroupQRs={handlePrintGroupQRs}
              onPrintGroupReport={handlePrintGroupReport}
              onOpenQRModal={(sid) => setQrModalStudentId(sid)}
              onOpenProfileModal={(sid, aid) => setProfileTarget({ studentId: sid, archiveId: aid })}
              onOpenPDFModal={(sid, aid) => setPdfTarget({ studentId: sid, archiveId: aid })}
              onUpdateAbsenceThreshold={(threshold) =>
                setAppData((prev) => ({
                  ...prev,
                  settings: {
                    ...prev.settings,
                    absenceThreshold: clampAbsenceThreshold(threshold),
                  },
                }))
              }
            />
          )}

          {activeTab === 'settings' && (
            <SettingsTab
              appData={appData}
              cloudUser={cloudUser}
              isAdmin={isAdmin}
              cloudBusy={cloudBusy}
              cloudError={cloudError}
              cloudNotice={cloudNotice}
              preferredEmail={preferredEmail}
              cloudWorkspaces={cloudWorkspaces}
              activeWorkspaceId={activeWorkspaceId}
              onOpenWorkspaceChoice={() => {
                handleOpenWorkspaceChoice().catch(() => {});
              }}
              onStartNewWorkspace={handleStartNewCloudWorkspace}
              onPreferredEmailChange={handlePreferredEmailChange}
              onEmailSignIn={handleEmailSignIn}
              onEmailRegister={handleEmailRegister}
              onSendPasswordReset={handleSendPasswordReset}
              onResendVerification={handleResendVerification}
              onCheckEmailVerified={handleCheckEmailVerified}
              onGoogleSignIn={handleGoogleSignIn}
              onCloudSignOut={handleCloudSignOut}
              onCloudSave={handleCloudSave}
              onCloudLoad={handleCloudLoad}
              onCloudDeleteBackup={handleCloudDeleteBackup}
              onSaveSettings={handleSaveSettings}
              onAddDoctor={handleAddDoctor}
              onDeleteDoctor={handleDeleteDoctor}
              onSelectDoctor={handleSelectDoctor}
              onArchiveAndStartNewYear={handleArchiveAndStartNewYear}
              onOpenArchivedYearModal={(aid) => setArchivedModalId(aid)}
              onDeleteArchivedYear={handleDeleteArchivedYear}
              onExportAllCSV={() => handleExportCSV(null)}
              onExportBackupJSON={handleExportBackupJSON}
              onImportBackupJSON={handleImportBackupJSON}
              onResetAllData={handleResetAllData}
            />
          )}
        </main>
      )}

      {/* Modals */}
      <QRModal
        studentId={qrModalStudentId}
        appData={appData}
        onClose={() => setQrModalStudentId(null)}
        onOpenPDF={(sid) => setPdfTarget({ studentId: sid, archiveId: null })}
      />

      <StudentProfileModal
        studentId={profileTarget?.studentId || null}
        archiveId={profileTarget?.archiveId || null}
        appData={appData}
        onClose={() => setProfileTarget(null)}
        onSwitchTarget={(sid, aid) => setProfileTarget({ studentId: sid, archiveId: aid })}
        onOpenPDF={(sid, aid) => setPdfTarget({ studentId: sid, archiveId: aid })}
        onAddManualDate={handleAddManualDateInProfile}
        onRemoveDate={handleRemoveDateInProfile}
        onUpdateStudentInfo={handleUpdateStudentInfo}
      />

      <PDFModal
        studentId={pdfTarget?.studentId || null}
        archiveId={pdfTarget?.archiveId || null}
        appData={appData}
        onClose={() => setPdfTarget(null)}
        onPrintHTML={handlePrintHTML}
      />

      <ArchivedYearModal
        archiveId={archivedModalId}
        appData={appData}
        onClose={() => setArchivedModalId(null)}
        onOpenProfile={(sid, aid) => {
          setArchivedModalId(null);
          setProfileTarget({ studentId: sid, archiveId: aid });
        }}
        onOpenPDF={(sid, aid) => {
          setArchivedModalId(null);
          setPdfTarget({ studentId: sid, archiveId: aid });
        }}
      />

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        danger={confirmState.danger}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((c) => ({ ...c, open: false }))}
      />

      {postLoginPrompt && (
        <PostLoginChoiceModal
          open={true}
          userEmail={postLoginPrompt.user.email || ''}
          userDisplayName={postLoginPrompt.user.displayName}
          workspaces={postLoginPrompt.workspaces}
          hasLocalData={postLoginPrompt.hasLocalData}
          localData={appData}
          busy={cloudBusy}
          allowClose={Boolean(postLoginPrompt.allowClose)}
          onClose={() => setPostLoginPrompt(null)}
          onRestoreWorkspace={handleRestoreCloudWorkspace}
          onStartNewWorkspace={handleStartNewCloudWorkspace}
          onKeepLocalAndPush={
            postLoginPrompt.hasLocalData
              ? async () => {
                  const uid = postLoginPrompt.user.uid;
                  const newWsId = generateWorkspaceId();
                  updateActiveWorkspaceId(uid, newWsId);
                  setCloudBusy(true);
                  try {
                    await saveWorkspaceToCloud(uid, appDataRef.current, newWsId);
                    upsertCloudWorkspaceEntry(newWsId, appDataRef.current);
                    saveAccountLocalData(uid, appDataRef.current);
                    saveLastCloudUid(uid);
                    syncedUidRef.current = uid;
                    cloudReadyRef.current = true;
                    setPostLoginPrompt(null);
                    setEnteredWorkspace(true);
                    showToast('تم حفظ البيانات المحلية الحالية في حسابك السحابي بنجاح.');
                  } catch (err) {
                    const msg = formatCloudAuthError(err);
                    setCloudError(msg);
                    showToast(msg, 'err');
                  } finally {
                    setCloudBusy(false);
                  }
                }
              : undefined
          }
        />
      )}

      {cloudConflict && (
        <div
          className="fixed inset-0 z-[72] flex items-center justify-center bg-slate-900/70 p-4 dark:bg-slate-950/85"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cloud-conflict-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <h3
              id="cloud-conflict-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              تم العثور على بيانات سحابية سابقة لهذا الحساب
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              الحساب (<span className="font-code">{cloudConflict.user.email}</span>) يحتوي على بيانات
              محفوظة مسبقاً في السحابة. اختر ما تريد تطبيقه الآن:
            </p>
            <div className="font-mono-num mt-3 grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-800/50">
              <div>
                <div className="font-bold text-blue-800 dark:text-blue-400">البيانات السحابية السابقة</div>
                <div className="mt-1 text-slate-700 dark:text-slate-300">
                  {cloudConflict.cloudData.settings.collegeName || '—'} · طلاب:{' '}
                  {cloudConflict.cloudData.students.length} · سنوات مؤرشفة:{' '}
                  {cloudConflict.cloudData.archivedYears.length}
                </div>
              </div>
              <div>
                <div className="font-bold text-slate-800 dark:text-slate-200">البيانات المحلية الحالية</div>
                <div className="mt-1 text-slate-700 dark:text-slate-300">
                  {appData.settings.collegeName || '—'} · طلاب: {appData.students.length} · سنوات
                  مؤرشفة: {appData.archivedYears.length}
                </div>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const restored = cloudConflict.cloudData;
                  const uid = cloudConflict.user.uid;
                  const wsId = cloudConflict.workspaceId;
                  updateActiveWorkspaceId(uid, wsId);
                  appDataRef.current = restored;
                  setAppData(restored);
                  saveAccountLocalData(uid, restored);
                  saveLastCloudUid(uid);
                  setActiveGroupId(restored.groups[0]?.id || null);
                  setCloudConflict(null);
                  cloudReadyRef.current = true;
                  syncedUidRef.current = uid;
                  showToast('تم استرجاع جميع بياناتك السابقة من السحابة.');
                }}
                className="whitespace-nowrap rounded-lg bg-blue-800 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900 dark:bg-blue-700"
              >
                استرجاع البيانات السحابية السابقة
              </button>
              <button
                type="button"
                onClick={async () => {
                  const uid = cloudConflict.user.uid;
                  const wsId = cloudConflict.workspaceId;
                  updateActiveWorkspaceId(uid, wsId);
                  setCloudConflict(null);
                  cloudReadyRef.current = true;
                  syncedUidRef.current = uid;
                  await saveWorkspaceToCloud(uid, appDataRef.current, wsId);
                  upsertCloudWorkspaceEntry(wsId, appDataRef.current);
                  saveAccountLocalData(uid, appDataRef.current);
                  saveLastCloudUid(uid);
                  showToast('تم اعتماد البيانات المحلية وتحديث السحابة.');
                }}
                className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                إبقاء البيانات المحلية ورفعها
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print Container */}
      <div id="print-area" dangerouslySetInnerHTML={{ __html: printHtml }} />
    </div>
  );
}
