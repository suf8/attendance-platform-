import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Download,
  Eye,
  EyeOff,
  FolderPlus,
  History,
  KeyRound,
  LogOut,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { CloudWorkspaceEntry } from '../types/attendance';
import { GoogleSignInButton } from './GoogleSignInButton';

interface CloudSignInPanelProps {
  variant: 'start' | 'settings';
  cloudUser: User | null;
  isAdmin: boolean;
  cloudBusy: boolean;
  cloudError: string | null;
  cloudNotice: string | null;
  preferredEmail: string;
  cloudWorkspaces?: CloudWorkspaceEntry[];
  activeWorkspaceId?: string;
  onOpenWorkspaceChoice?: () => void;
  onStartNewWorkspace?: () => void;
  onPreferredEmailChange: (email: string) => void;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailRegister: (email: string, password: string, displayName?: string) => Promise<void>;
  onSendPasswordReset: (email: string) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onCheckEmailVerified: () => Promise<void>;
  onGoogleSignIn: (emailHint?: string) => Promise<void>;
  onCloudSignOut: () => Promise<void>;
  onCloudSave?: () => Promise<void>;
  onCloudLoad?: () => Promise<void>;
  onCloudDeleteBackup?: () => void;
}

export const CloudSignInPanel: React.FC<CloudSignInPanelProps> = ({
  variant,
  cloudUser,
  isAdmin,
  cloudBusy,
  cloudError,
  cloudNotice,
  preferredEmail,
  cloudWorkspaces = [],
  activeWorkspaceId,
  onOpenWorkspaceChoice,
  onStartNewWorkspace,
  onPreferredEmailChange,
  onEmailSignIn,
  onEmailRegister,
  onSendPasswordReset,
  onResendVerification,
  onCheckEmailVerified,
  onGoogleSignIn,
  onCloudSignOut,
  onCloudSave,
  onCloudLoad,
  onCloudDeleteBackup,
}) => {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [emailInput, setEmailInput] = useState(preferredEmail);
  const [passwordInput, setPasswordInput] = useState('');
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localValidationError, setLocalValidationError] = useState('');
  const [showSwitchBox, setShowSwitchBox] = useState(false);

  const lastAutoCheckRef = useRef<number>(0);

  useEffect(() => {
    if (!cloudUser || cloudUser.emailVerified || cloudBusy) return;
    const triggerCheck = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastAutoCheckRef.current < 4000) return;
      lastAutoCheckRef.current = now;
      onCheckEmailVerified().catch(() => {});
    };
    window.addEventListener('focus', triggerCheck);
    document.addEventListener('visibilitychange', triggerCheck);
    return () => {
      window.removeEventListener('focus', triggerCheck);
      document.removeEventListener('visibilitychange', triggerCheck);
    };
  }, [cloudUser, cloudBusy, onCheckEmailVerified]);

  const isStart = variant === 'start';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = emailInput.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setLocalValidationError('يرجى إدخال بريد إلكتروني صحيح (مثال: professor@gmail.com).');
      return;
    }
    if (passwordInput.length < 6) {
      setLocalValidationError('كلمة المرور يجب أن تتكون من 6 أحرف أو أرقام على الأقل.');
      return;
    }
    setLocalValidationError('');
    onPreferredEmailChange(cleanEmail);
    if (authMode === 'login') {
      onEmailSignIn(cleanEmail, passwordInput).catch(() => {});
    } else {
      onEmailRegister(cleanEmail, passwordInput, displayNameInput).catch(() => {});
    }
  };

  const handleSwitchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = emailInput.trim();
    if (!cleanEmail || !cleanEmail.includes('@') || passwordInput.length < 6) {
      setLocalValidationError('أدخل بريداً صحيحاً وكلمة مرور (6 أحرف على الأقل) لتبديل الحساب.');
      return;
    }
    setLocalValidationError('');
    onPreferredEmailChange(cleanEmail);
    await onEmailSignIn(cleanEmail, passwordInput).catch(() => {});
    setShowSwitchBox(false);
    setPasswordInput('');
  };

  const displayedError = localValidationError || cloudError;

  return (
    <section
      aria-label="تسجيل الدخول بالبريد الإلكتروني وكلمة المرور"
      className={
        isStart
          ? 'mb-6 rounded-xl border border-blue-200 bg-blue-50/60 p-5 dark:border-blue-900/60 dark:bg-blue-950/30'
          : 'space-y-4'
      }
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cloud className="h-5 w-5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {isStart
              ? 'تسجيل الدخول بالبريد الإلكتروني (Gmail) وكلمة المرور'
              : 'الحساب السحابي والمزامنة التلقائية (بيانات مستقلة لكل حساب)'}
          </h2>
        </div>
        {isAdmin && (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-violet-700 dark:text-violet-400">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>مدير النظام (Admin)</span>
          </span>
        )}
      </div>

      {!cloudUser && (
        <div
          role="note"
          className="mb-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs font-semibold text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
          <span>
            ملاحظة: لا يمكنك تسجيل الدخول إلى النظام إلا بعد إعطاء الصلاحية لبريدك الإلكتروني من قِبل
            الأدمن.
          </span>
        </div>
      )}

      {displayedError && (
        <div
          role="alert"
          className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200"
        >
          {displayedError}
        </div>
      )}

      {cloudNotice && (
        <div
          role="status"
          className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200"
        >
          {cloudNotice}
        </div>
      )}

      {!cloudUser ? (
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            {isStart
              ? 'سجّل الدخول ببريدك الإلكتروني (مثل Gmail) وكلمة مرور حسابك في هذا النظام لاسترجاع بياناتك السابقة وحفظ جميع الكروبات والطلاب تلقائياً في السحابة.'
              : 'سجّل الدخول بحسابك (البريد الإلكتروني وكلمة المرور) لحفظ بياناتك سحابياً بشكل تلقائي. عند حذف التطبيق وإعادة تنزيله لاحقاً، أدخل نفس البريد وكلمة المرور لاسترجاع كل بياناتك فوراً.'}
          </p>

          <div
            className="inline-flex rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900"
            role="tablist"
            aria-label="نوع العملية"
          >
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'login'}
              onClick={() => {
                setAuthMode('login');
                setLocalValidationError('');
              }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                authMode === 'login'
                  ? 'bg-blue-800 text-white dark:bg-blue-700'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              تسجيل الدخول
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'register'}
              onClick={() => {
                setAuthMode('register');
                setLocalValidationError('');
              }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                authMode === 'register'
                  ? 'bg-blue-800 text-white dark:bg-blue-700'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              إنشاء حساب جديد
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {authMode === 'register' && (
              <div>
                <label
                  htmlFor={`cloud-name-${variant}`}
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  اسم الأستاذ (اختياري)
                </label>
                <input
                  id={`cloud-name-${variant}`}
                  type="text"
                  value={displayNameInput}
                  onChange={(e) => setDisplayNameInput(e.target.value)}
                  placeholder="مثال: د. علي حسن"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor={`cloud-email-${variant}`}
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  البريد الإلكتروني (Gmail) *
                </label>
                <div className="relative">
                  <input
                    id={`cloud-email-${variant}`}
                    type="email"
                    dir="ltr"
                    required
                    value={emailInput}
                    onChange={(e) => {
                      setEmailInput(e.target.value);
                      onPreferredEmailChange(e.target.value);
                    }}
                    placeholder="professor@gmail.com"
                    className="font-mono-num w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor={`cloud-password-${variant}`}
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  كلمة مرور الحساب *
                </label>
                <div className="relative">
                  <input
                    id={`cloud-password-${variant}`}
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    required
                    minLength={6}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="••••••••"
                    className="font-mono-num w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    className="absolute top-1/2 left-2.5 -translate-y-1/2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            {authMode === 'register' && (
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                ملاحظة: يجب أن يكون بريدك الإلكتروني قد مُنح صلاحية الدخول من قِبل الأدمن أولاً،
                وبعد الإنشاء سيصلك رابط تفعيل إلى بريدك Gmail لتأكيد ملكيتك للحساب.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={cloudBusy}
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-800 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-900 disabled:opacity-60 dark:bg-blue-700 dark:hover:bg-blue-600"
                >
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {cloudBusy
                      ? 'جاري التنفيذ...'
                      : authMode === 'login'
                        ? 'دخول بالبريد وكلمة المرور'
                        : 'إنشاء حساب جديد'}
                  </span>
                </button>

                {authMode === 'login' && (
                  <button
                    type="button"
                    disabled={cloudBusy}
                    onClick={() => {
                      const clean = emailInput.trim();
                      if (!clean || !clean.includes('@')) {
                        setLocalValidationError('أدخل بريدك الإلكتروني أولاً لاستعادة كلمة المرور.');
                        return;
                      }
                      setLocalValidationError('');
                      onSendPasswordReset(clean).catch(() => {});
                    }}
                    className="whitespace-nowrap px-2 py-1.5 text-xs font-semibold text-blue-800 underline hover:text-blue-900 dark:text-blue-400"
                  >
                    نسيت كلمة المرور؟
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">أو</span>
                <GoogleSignInButton
                  size="sm"
                  disabled={cloudBusy}
                  label="دخول سريع بحساب Google"
                  onClick={() => {
                    onGoogleSignIn(emailInput).catch(() => {});
                  }}
                />
              </div>
            </div>
          </form>
        </div>
      ) : !cloudUser.emailVerified ? (
        <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/80 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
          <div className="flex items-start gap-2.5">
            <Mail className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                يرجى تفعيل بريدك الإلكتروني ({cloudUser.email})
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                أرسلنا رابط تفعيل إلى بريدك الإلكتروني. افتح الرسالة في Gmail واضغط على رابط التفعيل،
                ثم اضغط على زر «تم التفعيل — متابعة الدخول» ليتم فتح المزامنة السحابية.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={cloudBusy}
              onClick={() => {
                onCheckEmailVerified().catch(() => {});
              }}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{cloudBusy ? 'جاري التحقق...' : 'تم التفعيل — متابعة الدخول'}</span>
            </button>
            <button
              type="button"
              disabled={cloudBusy}
              onClick={() => {
                onResendVerification().catch(() => {});
              }}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              <span>إعادة إرسال رابط التفعيل</span>
            </button>
            <button
              type="button"
              disabled={cloudBusy}
              onClick={() => {
                onCloudSignOut().catch(() => {});
              }}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-red-700 px-3 py-2 text-xs font-semibold text-white hover:bg-red-800"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
            <div className="flex items-start gap-2.5">
              <UserCheck
                className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400"
                aria-hidden="true"
              />
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {cloudUser.displayName || 'أستاذ مسجّل'} — متصل ومفعّل
                </div>
                <div className="font-code text-xs text-slate-600 dark:text-slate-300">
                  {cloudUser.email} · المزامنة السحابية التلقائية فعّالة
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {onCloudSave && (
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={() => {
                    onCloudSave().catch(() => {});
                  }}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>حفظ سحابي الآن</span>
                </button>
              )}
              {onCloudLoad && (
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={() => {
                    onCloudLoad().catch(() => {});
                  }}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>استرجاع من السحابة</span>
                </button>
              )}
              {onCloudDeleteBackup && (
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={onCloudDeleteBackup}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60 dark:border-red-900 dark:bg-slate-900 dark:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>حذف النسخة السحابية</span>
                </button>
              )}
              <button
                type="button"
                disabled={cloudBusy}
                onClick={() => setShowSwitchBox((v) => !v)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-60 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-300"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                <span>تبديل الحساب</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCloudSignOut().catch(() => {});
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>تسجيل الخروج</span>
              </button>
            </div>
          </div>

          {(onOpenWorkspaceChoice || onStartNewWorkspace) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
              <div className="text-slate-700 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  الأقسام والبيانات المحفوظة في هذا الإيميل:
                </span>{' '}
                <span className="font-mono-num">
                  {cloudWorkspaces.length} قسم محفوظ
                  {activeWorkspaceId ? ` (النشط: ${activeWorkspaceId === 'main' ? 'الأساسي' : 'قسم إضافي'})` : ''}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {onOpenWorkspaceChoice && cloudWorkspaces.length > 0 && (
                  <button
                    type="button"
                    disabled={cloudBusy}
                    onClick={onOpenWorkspaceChoice}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-300"
                  >
                    <History className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>الرجوع لبيانات قديمة</span>
                  </button>
                )}
                {onStartNewWorkspace && (
                  <button
                    type="button"
                    disabled={cloudBusy}
                    onClick={onStartNewWorkspace}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>إضافة قسم ومعلومات جديدة</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {showSwitchBox && (
            <form
              onSubmit={handleSwitchSubmit}
              className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/40"
            >
              <div className="min-w-[200px] flex-1">
                <label
                  htmlFor={`switch-email-${variant}`}
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  البريد الإلكتروني للحساب الآخر
                </label>
                <input
                  id={`switch-email-${variant}`}
                  type="email"
                  dir="ltr"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="other-professor@gmail.com"
                  className="font-mono-num w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="min-w-[160px] flex-1">
                <label
                  htmlFor={`switch-pass-${variant}`}
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  كلمة المرور
                </label>
                <input
                  id={`switch-pass-${variant}`}
                  type="password"
                  dir="ltr"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="font-mono-num w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <button
                type="submit"
                disabled={cloudBusy}
                className="whitespace-nowrap rounded-lg bg-blue-800 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-900 dark:bg-blue-700"
              >
                دخول بالحساب
              </button>
            </form>
          )}
        </div>
      )}
    </section>
  );
};
