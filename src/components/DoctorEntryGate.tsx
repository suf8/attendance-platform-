import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  KeyRound,
  Plus,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AcademicSettings, DoctorSubject } from '../types/attendance';
import { GoogleSignInButton } from './GoogleSignInButton';

interface DoctorEntryGateProps {
  settings: AcademicSettings;
  doctors: DoctorSubject[];
  activeDoctorId: string | null;
  cloudUser: User | null;
  isAdmin: boolean;
  cloudBusy: boolean;
  cloudError: string | null;
  preferredEmail: string;
  onPreferredEmailChange: (email: string) => void;
  onSelectDoctorAndEnter: (doctorId: string | null) => void;
  onAddDoctor: (name: string, subject: string, department: string) => string;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailRegister: (email: string, password: string, displayName?: string) => Promise<void>;
  onCheckEmailVerified: () => Promise<void>;
  onGoogleSignIn: (emailHint?: string) => Promise<void>;
}

export const DoctorEntryGate: React.FC<DoctorEntryGateProps> = ({
  settings,
  doctors,
  activeDoctorId,
  cloudUser,
  isAdmin,
  cloudBusy,
  cloudError,
  preferredEmail,
  onPreferredEmailChange,
  onSelectDoctorAndEnter,
  onAddDoctor,
  onEmailSignIn,
  onEmailRegister,
  onCheckEmailVerified,
  onGoogleSignIn,
}) => {
  const [selectedId, setSelectedId] = useState<string>(
    activeDoctorId || doctors[0]?.id || '',
  );
  const [showAddForm, setShowAddForm] = useState(doctors.length === 0);
  const [docName, setDocName] = useState('');
  const [docSubject, setDocSubject] = useState('');
  const [docDept, setDocDept] = useState(settings.departmentName);
  const [errorMsg, setErrorMsg] = useState('');

  // Compact Email/Password login box in Gate
  const [showAuthBox, setShowAuthBox] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [emailInput, setEmailInput] = useState(preferredEmail);
  const [passwordInput, setPasswordInput] = useState('');
  const [authValidationError, setAuthValidationError] = useState('');

  const handleAddAndEnter = (e: React.FormEvent) => {
    e.preventDefault();
    const n = docName.trim();
    const s = docSubject.trim();
    if (!n || !s) {
      setErrorMsg('يرجى إدخال اسم الدكتور واسم المادة الدراسية.');
      return;
    }
    setErrorMsg('');
    const newId = onAddDoctor(n, s, docDept.trim() || settings.departmentName);
    onSelectDoctorAndEnter(newId);
  };

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = emailInput.trim();
    if (!clean || !clean.includes('@')) {
      setAuthValidationError('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }
    if (passwordInput.length < 6) {
      setAuthValidationError('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
      return;
    }
    setAuthValidationError('');
    onPreferredEmailChange(clean);
    if (authMode === 'login') {
      onEmailSignIn(clean, passwordInput).catch(() => {});
    } else {
      onEmailRegister(clean, passwordInput).catch(() => {});
    }
  };

  const combinedCloudError = authValidationError || cloudError;

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <div className="rounded-xl border border-slate-200 bg-white p-6 md:p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              بوابة الدخول — اختيار الدكتور والمادة الدراسية
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {settings.collegeName} · قسم {settings.departmentName} · العام الدراسي{' '}
              <span className="font-mono-num">{settings.yearLabel}</span>
            </p>
          </div>

          {!cloudUser ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAuthBox((v) => !v)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-800 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-900 dark:bg-blue-700 dark:hover:bg-blue-600"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                <span>تسجيل الدخول بالبريد وكلمة المرور</span>
              </button>
              <GoogleSignInButton
                size="sm"
                disabled={cloudBusy}
                label="Google"
                onClick={() => {
                  onGoogleSignIn(emailInput || preferredEmail).catch(() => {});
                }}
              />
            </div>
          ) : !cloudUser.emailVerified ? (
            <button
              type="button"
              disabled={cloudBusy}
              onClick={() => {
                onCheckEmailVerified().catch(() => {});
              }}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>تأكيد تفعيل البريد ({cloudUser.email})</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              {isAdmin ? (
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              ) : (
                <UserCheck className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {cloudUser.displayName || cloudUser.email}
                {isAdmin ? ' · مدير النظام (Admin)' : ' · متزامن سحابياً'}
              </span>
            </div>
          )}
        </div>

        {showAuthBox && !cloudUser && (
          <form
            onSubmit={handleAuthSubmit}
            className="mb-6 space-y-3 rounded-xl border border-blue-200 bg-blue-50/50 p-4 dark:border-blue-900/60 dark:bg-blue-950/25"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                {authMode === 'login'
                  ? 'الدخول بالبريد الإلكتروني وكلمة المرور'
                  : 'إنشاء حساب سحابي جديد'}
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className={`rounded px-2.5 py-1 text-xs font-semibold ${
                    authMode === 'login'
                      ? 'bg-blue-800 text-white'
                      : 'bg-white text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  تسجيل الدخول
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('register')}
                  className={`rounded px-2.5 py-1 text-xs font-semibold ${
                    authMode === 'register'
                      ? 'bg-blue-800 text-white'
                      : 'bg-white text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  إنشاء حساب جديد
                </button>
              </div>
            </div>
            <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
              ملاحظة: لا يمكنك تسجيل الدخول إلا بعد إعطاء الصلاحية لبريدك الإلكتروني من قِبل الأدمن.
            </p>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="email"
                dir="ltr"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="professor@gmail.com"
                aria-label="البريد الإلكتروني"
                className="font-mono-num rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <input
                type="password"
                dir="ltr"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="كلمة المرور (6+ أحرف)"
                aria-label="كلمة المرور"
                className="font-mono-num rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={cloudBusy}
                className="whitespace-nowrap rounded-lg bg-blue-800 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900 disabled:opacity-60"
              >
                {cloudBusy ? 'جاري التنفيذ...' : authMode === 'login' ? 'دخول' : 'إنشاء الحساب'}
              </button>
            </div>
          </form>
        )}

        {combinedCloudError && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200"
          >
            {combinedCloudError}
          </div>
        )}

        {doctors.length > 0 && (
          <div className="mb-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                اختر الدكتور والمادة للمتابعة:
              </h2>
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showAddForm ? 'إخفاء الإضافة' : 'إضافة دكتور ومادة جديدة'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {doctors.map((doc) => {
                const isSelected = selectedId === doc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setSelectedId(doc.id)}
                    className={`flex flex-col items-start rounded-xl border p-4 text-right transition-colors ${
                      isSelected
                        ? 'border-blue-700 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/50'
                        : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {doc.name}
                      </span>
                      <BookOpen
                        className={`h-4 w-4 shrink-0 ${
                          isSelected
                            ? 'text-blue-700 dark:text-blue-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                        aria-hidden="true"
                      />
                    </div>
                    <div className="mt-1 text-sm font-semibold text-blue-800 dark:text-blue-400">
                      المادة: {doc.subject}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      القسم: {doc.department || settings.departmentName}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onSelectDoctorAndEnter(selectedId || doctors[0].id)}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-800 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-900 dark:bg-blue-700 dark:hover:bg-blue-600"
              >
                <span>الدخول إلى النظام</span>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {showAddForm && (
          <form
            onSubmit={handleAddAndEnter}
            className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              تسجيل دكتور ومادة دراسية جديدة
            </h3>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
              >
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <label
                  htmlFor="entry-doc-name"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  اسم الدكتور *
                </label>
                <input
                  id="entry-doc-name"
                  type="text"
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  placeholder="مثال: د. علي حسن"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="entry-doc-subject"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  اسم المادة *
                </label>
                <input
                  id="entry-doc-subject"
                  type="text"
                  value={docSubject}
                  onChange={(e) => setDocSubject(e.target.value)}
                  placeholder="مثال: هياكل البيانات"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="entry-doc-dept"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  القسم
                </label>
                <input
                  id="entry-doc-dept"
                  type="text"
                  value={docDept}
                  onChange={(e) => setDocDept(e.target.value)}
                  placeholder={settings.departmentName}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="whitespace-nowrap rounded-lg bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900 dark:bg-blue-700 dark:hover:bg-blue-600"
              >
                حفظ والدخول بالمادة
              </button>
              {doctors.length === 0 && (
                <button
                  type="button"
                  onClick={() => onSelectDoctorAndEnter(null)}
                  className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  المتابعة بدون تحديد مادة
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </main>
  );
};
