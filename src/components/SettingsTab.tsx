import React, { useState, useEffect } from 'react';
import {
  Archive,
  Download,
  Upload,
  Trash2,
  Users,
  BookOpen,
  Plus,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AcademicSettings,
  AppData,
  CloudWorkspaceEntry,
} from '../types/attendance';
import { formatLocalDate, parseLocalDate } from '../utils/dateAndStats';
import { SettingsForm } from './SettingsForm';
import { CloudSignInPanel } from './CloudSignInPanel';
import { AdminAccessPanel } from './AdminAccessPanel';

interface SettingsTabProps {
  appData: AppData;
  cloudUser: User | null;
  isAdmin: boolean;
  cloudBusy: boolean;
  cloudError: string | null;
  cloudNotice: string | null;
  preferredEmail: string;
  cloudWorkspaces: CloudWorkspaceEntry[];
  activeWorkspaceId: string;
  onOpenWorkspaceChoice: () => void;
  onStartNewWorkspace: () => void;
  onPreferredEmailChange: (email: string) => void;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailRegister: (email: string, password: string, displayName?: string) => Promise<void>;
  onSendPasswordReset: (email: string) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onCheckEmailVerified: () => Promise<void>;
  onGoogleSignIn: (emailHint?: string) => Promise<void>;
  onCloudSignOut: () => Promise<void>;
  onCloudSave: () => Promise<void>;
  onCloudLoad: () => Promise<void>;
  onCloudDeleteBackup: () => void;
  onSaveSettings: (settings: AcademicSettings) => void;
  onAddDoctor: (name: string, subject: string, department: string) => void;
  onDeleteDoctor: (doctorId: string) => void;
  onSelectDoctor: (doctorId: string | null) => void;
  onArchiveAndStartNewYear: (
    newLabel: string,
    newStart: string,
    newEnd: string,
    keepStudents: boolean,
  ) => void;
  onOpenArchivedYearModal: (archiveId: string) => void;
  onDeleteArchivedYear: (archiveId: string) => void;
  onExportAllCSV: () => void;
  onExportBackupJSON: () => void;
  onImportBackupJSON: (file: File) => void;
  onResetAllData: () => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  appData,
  cloudUser,
  isAdmin,
  cloudBusy,
  cloudError,
  cloudNotice,
  preferredEmail,
  cloudWorkspaces,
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
  onSaveSettings,
  onAddDoctor,
  onDeleteDoctor,
  onSelectDoctor,
  onArchiveAndStartNewYear,
  onOpenArchivedYearModal,
  onDeleteArchivedYear,
  onExportAllCSV,
  onExportBackupJSON,
  onImportBackupJSON,
  onResetAllData,
}) => {
  const [newYearLabel, setNewYearLabel] = useState('');
  const [newYearStart, setNewYearStart] = useState('');
  const [newYearEnd, setNewYearEnd] = useState('');
  const [keepStudents, setKeepStudents] = useState(true);
  const [archiveError, setArchiveError] = useState('');

  // Doctor & Subject add state
  const [docName, setDocName] = useState('');
  const [docSubject, setDocSubject] = useState('');
  const [docDept, setDocDept] = useState(appData.settings.departmentName);

  useEffect(() => {
    const s = parseLocalDate(appData.settings.startDate);
    const e = parseLocalDate(appData.settings.endDate);
    if (s && e) {
      s.setFullYear(s.getFullYear() + 1);
      e.setFullYear(e.getFullYear() + 1);
      setNewYearStart(formatLocalDate(s));
      setNewYearEnd(formatLocalDate(e));
      setNewYearLabel(`${s.getFullYear()}-${e.getFullYear()}`);
    }
  }, [appData.settings.startDate, appData.settings.endDate]);

  const handleArchiveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const lbl = newYearLabel.trim();
    if (!lbl || !newYearStart || !newYearEnd || newYearStart > newYearEnd) {
      setArchiveError('يرجى إدخال تسمية وتواريخ صحيحة للعام الدراسي الجديد.');
      return;
    }
    setArchiveError('');
    onArchiveAndStartNewYear(lbl, newYearStart, newYearEnd, keepStudents);
  };

  const handleAddDoctorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!docName.trim() || !docSubject.trim()) return;
    onAddDoctor(docName.trim(), docSubject.trim(), docDept.trim() || appData.settings.departmentName);
    setDocName('');
    setDocSubject('');
  };

  return (
    <div className="space-y-6">
      {/* Cloud Account & Email/Password Sync */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <CloudSignInPanel
          variant="settings"
          cloudUser={cloudUser}
          isAdmin={isAdmin}
          cloudBusy={cloudBusy}
          cloudError={cloudError}
          cloudNotice={cloudNotice}
          preferredEmail={preferredEmail}
          cloudWorkspaces={cloudWorkspaces}
          activeWorkspaceId={activeWorkspaceId}
          onOpenWorkspaceChoice={onOpenWorkspaceChoice}
          onStartNewWorkspace={onStartNewWorkspace}
          onPreferredEmailChange={onPreferredEmailChange}
          onEmailSignIn={onEmailSignIn}
          onEmailRegister={onEmailRegister}
          onSendPasswordReset={onSendPasswordReset}
          onResendVerification={onResendVerification}
          onCheckEmailVerified={onCheckEmailVerified}
          onGoogleSignIn={onGoogleSignIn}
          onCloudSignOut={onCloudSignOut}
          onCloudSave={onCloudSave}
          onCloudLoad={onCloudLoad}
          onCloudDeleteBackup={onCloudDeleteBackup}
        />

        {cloudUser && cloudUser.emailVerified && isAdmin && (
          <div className="mt-5">
            <AdminAccessPanel cloudUser={cloudUser} isAdmin={isAdmin} />
          </div>
        )}
      </section>

      {/* Doctors & Subjects Management */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            إدارة الدكاترة والمواد الدراسية
          </h2>
        </div>

        <form onSubmit={handleAddDoctorSubmit} className="mb-4 flex flex-wrap gap-2">
          <input
            type="text"
            value={docName}
            onChange={(e) => setDocName(e.target.value)}
            placeholder="اسم الدكتور (مثال: د. علي حسن)"
            className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <input
            type="text"
            value={docSubject}
            onChange={(e) => setDocSubject(e.target.value)}
            placeholder="المادة الدراسية (مثال: هياكل البيانات)"
            className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <input
            type="text"
            value={docDept}
            onChange={(e) => setDocDept(e.target.value)}
            placeholder="القسم"
            className="min-w-[140px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900 dark:bg-blue-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>إضافة</span>
          </button>
        </form>

        {appData.doctors.length > 0 ? (
          <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {appData.doctors.map((doc) => {
              const isActive = appData.activeDoctorId === doc.id;
              return (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
                >
                  <div>
                    <strong className="text-slate-900 dark:text-slate-100">{doc.name}</strong> ·{' '}
                    <span className="font-semibold text-blue-800 dark:text-blue-400">
                      {doc.subject}
                    </span>{' '}
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      ({doc.department || appData.settings.departmentName})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectDoctor(doc.id)}
                      className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                        isActive
                          ? 'bg-emerald-700 text-white'
                          : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {isActive ? 'نشط حالياً' : 'تفعيل'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteDoctor(doc.id)}
                      aria-label={`حذف ${doc.name}`}
                      className="rounded-lg border border-slate-300 px-2 py-1 text-xs text-red-700 hover:bg-red-50 dark:border-slate-700 dark:text-red-400"
                    >
                      حذف
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            لم يتم تسجيل دكاترة أو مواد دراسية بعد.
          </p>
        )}
      </section>

      {/* Academic Settings */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-4 text-base font-bold text-slate-900 dark:text-slate-100">
          تعديل بيانات الكلية والقسم والعام الدراسي الحالي
        </h2>
        <SettingsForm
          initialSettings={appData.settings}
          isSetup={false}
          onSave={onSaveSettings}
        />
      </section>

      {/* Yearly Archive */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-1 text-base font-bold text-slate-900 dark:text-slate-100">
          أرشيف السنوات الدراسية (حفظ السنة وبدء سنة جديدة)
        </h2>
        <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">
          عند انتهاء العام الدراسي، يمكنك حفظ كافة سجلات الحضور والغياب في الأرشيف السنوي والانتقال
          لعام دراسي جديد مع الاحتفاظ بملف كامل لكل طالب عن كل سنة.
        </p>

        <form
          onSubmit={handleArchiveSubmit}
          className="mb-6 space-y-4 border-b border-slate-200 pb-6 dark:border-slate-800"
        >
          {archiveError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
            >
              {archiveError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label
                htmlFor="new-year-label"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                تسمية العام الجديد
              </label>
              <input
                id="new-year-label"
                type="text"
                value={newYearLabel}
                onChange={(e) => setNewYearLabel(e.target.value)}
                placeholder="مثال: 2027-2028"
                className="font-mono-num w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label
                htmlFor="new-year-start"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                بداية العام الجديد
              </label>
              <input
                id="new-year-start"
                type="date"
                value={newYearStart}
                onChange={(e) => setNewYearStart(e.target.value)}
                className="font-code w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label
                htmlFor="new-year-end"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                نهاية العام الجديد
              </label>
              <input
                id="new-year-end"
                type="date"
                value={newYearEnd}
                onChange={(e) => setNewYearEnd(e.target.value)}
                className="font-code w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={keepStudents}
              onChange={(e) => setKeepStudents(e.target.checked)}
              className="h-4 w-4 accent-violet-700"
            />
            <span>
              الاحتفاظ بأسماء الكروبات والطلاب ورموزهم الثلاثية (A01...) في العام الجديد (مع تصفير
              حضور السنة الجديدة)
            </span>
          </label>

          <button
            type="submit"
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-violet-800"
          >
            <Archive className="h-4 w-4" aria-hidden="true" />
            <span>حفظ السنة الحالية في الأرشيف وبدء السنة الجديدة</span>
          </button>
        </form>

        <div>
          <h3 className="mb-3 text-sm font-bold text-slate-800 dark:text-slate-200">
            السنوات الدراسية المؤرشفة سابقاً
          </h3>
          {appData.archivedYears.length > 0 ? (
            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {appData.archivedYears.map((arch) => (
                <div
                  key={arch.archiveId}
                  className="flex flex-wrap items-center justify-between gap-3 p-3.5"
                >
                  <div>
                    <div className="font-bold text-slate-900 dark:text-slate-100">
                      السنة الدراسية: <span className="font-code">{arch.yearLabel}</span>
                    </div>
                    <div className="font-mono-num mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {arch.settings.collegeName} - {arch.settings.departmentName} · طلاب:{' '}
                      {arch.students.length} · أُرشف بتاريخ: {arch.archivedAt}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenArchivedYearModal(arch.archiveId)}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-900 dark:bg-blue-700"
                    >
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>عرض الطلاب وملفات PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteArchivedYear(arch.archiveId)}
                      aria-label={`حذف أرشيف سنة ${arch.yearLabel}`}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>حذف</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">لا توجد سنوات مؤرشفة بعد.</p>
          )}
        </div>
      </section>

      {/* Export & Backup */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 text-base font-bold text-slate-900 dark:text-slate-100">
          التصدير الشامل والنسخ الاحتياطي
        </h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onExportAllCSV}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>تصدير جميع طلاب القسم (Excel/CSV)</span>
          </button>
          <button
            type="button"
            onClick={onExportBackupJSON}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900 dark:bg-blue-700"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>تصدير نسخة احتياطية كاملة (JSON)</span>
          </button>
          <label className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>استرجاع نسخة احتياطية (JSON)</span>
            <input
              type="file"
              accept=".json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportBackupJSON(file);
                e.target.value = '';
              }}
              className="sr-only"
            />
          </label>
          <button
            type="button"
            onClick={onResetAllData}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>تصفير جميع البيانات</span>
          </button>
        </div>
      </section>
    </div>
  );
};
