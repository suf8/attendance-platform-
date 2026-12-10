import React from 'react';
import { BookOpen, FolderPlus, History, Layers, UploadCloud, X } from 'lucide-react';
import type { AppData, CloudWorkspaceEntry } from '../types/attendance';
import { summarizeCloudWorkspace } from '../utils/cloudSyncPolicy';

interface PostLoginChoiceModalProps {
  open: boolean;
  userEmail: string;
  userDisplayName?: string | null;
  workspaces: CloudWorkspaceEntry[];
  hasLocalData: boolean;
  localData: AppData;
  busy?: boolean;
  allowClose?: boolean;
  onClose?: () => void;
  onRestoreWorkspace: (entry: CloudWorkspaceEntry) => void;
  onStartNewWorkspace: () => void;
  onKeepLocalAndPush?: () => void;
}

export const PostLoginChoiceModal: React.FC<PostLoginChoiceModalProps> = ({
  open,
  userEmail,
  userDisplayName,
  workspaces,
  hasLocalData,
  localData,
  busy = false,
  allowClose = false,
  onClose,
  onRestoreWorkspace,
  onStartNewWorkspace,
  onKeepLocalAndPush,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[72] flex items-center justify-center overflow-y-auto bg-slate-900/75 p-4 dark:bg-slate-950/85"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-login-choice-title"
    >
      <div className="my-auto w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <h2
              id="post-login-choice-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              مرحباً {userDisplayName || userEmail} — بياناتك السابقة المحفوظة
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              الحساب (<span className="font-code font-semibold">{userEmail}</span>) يحتوي على بيانات
              ومواد سابقة محفوظة. اختر الرجوع للبيانات القديمة أو إضافة بيانات جديدة (قسم جديد
              ومعلومات جديدة):
            </p>
          </div>
          {allowClose && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق النافذة"
              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="space-y-4">
          {/* Choice 1: Return to previous saved data */}
          <div>
            <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-blue-900 dark:text-blue-300">
              <History className="h-4 w-4" aria-hidden="true" />
              <span>الرجوع للبيانات القديمة المحفوظة في هذا الإيميل ({workspaces.length})</span>
            </div>

            <div className="max-h-[300px] space-y-2.5 overflow-y-auto pl-0.5">
              {workspaces.map((entry, idx) => {
                const summary = summarizeCloudWorkspace(entry);
                const isPrimary = idx === 0;
                return (
                  <div
                    key={entry.workspaceId}
                    className={`rounded-xl border p-4 transition-colors ${
                      isPrimary
                        ? 'border-blue-200 bg-blue-50/50 dark:border-blue-900/60 dark:bg-blue-950/25'
                        : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {summary.collegeName} — قسم {summary.departmentName}
                        </div>
                        <div className="font-mono-num text-xs text-slate-600 dark:text-slate-400">
                          {summary.yearLabel ? `العام الدراسي: ${summary.yearLabel} · ` : ''}
                          كروبات: {summary.groupsCount} · طلاب: {summary.studentsCount}
                          {summary.archivedYearsCount > 0
                            ? ` · سنوات مؤرشفة: ${summary.archivedYearsCount}`
                            : ''}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onRestoreWorkspace(entry)}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-800 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-900 disabled:opacity-60 dark:bg-blue-700 dark:hover:bg-blue-600"
                      >
                        <History className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {workspaces.length === 1 || isPrimary
                            ? 'الرجوع للبيانات القديمة'
                            : 'فتح بيانات هذا القسم'}
                        </span>
                      </button>
                    </div>

                    {summary.subjects.length > 0 && (
                      <div className="mt-2.5 rounded-lg border border-slate-200/80 bg-white/80 px-3 py-2 text-xs dark:border-slate-700/70 dark:bg-slate-900/70">
                        <div className="mb-1 flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                          <BookOpen className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                          <span>المواد والدكاترة المسجلة ({summary.subjects.length}):</span>
                        </div>
                        <ul className="space-y-0.5 text-slate-700 dark:text-slate-300">
                          {summary.subjects.map((subj, sIdx) => (
                            <li key={`${subj.name}-${subj.subject}-${sIdx}`}>
                              • <strong>{subj.name}</strong> — {subj.subject}
                              {subj.department ? ` (${subj.department})` : ''}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Choice 2: Add new data (new department & new info) */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="max-w-md space-y-1">
                <div className="flex items-center gap-1.5 text-sm font-bold text-emerald-900 dark:text-emerald-300">
                  <Layers className="h-4 w-4" aria-hidden="true" />
                  <span>إضافة بيانات جديدة (قسم جديد ومعلومات جديدة)</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  ابدأ إعداد كلية أو قسم جديد ومواد وطلاب جدد في حسابك. ستبقى بياناتك السابقة
                  محفوظة بأمان ويمكنك الرجوع إليها في أي وقت.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={onStartNewWorkspace}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
              >
                <FolderPlus className="h-4 w-4" aria-hidden="true" />
                <span>إضافة قسم ومعلومات جديدة</span>
              </button>
            </div>
          </div>

          {/* Optional Choice 3: Push unsaved local data if present on device */}
          {hasLocalData && onKeepLocalAndPush && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-700 dark:text-slate-300">
                  <strong className="block text-slate-900 dark:text-slate-100">
                    توجد بيانات محلية حالية على هذا الجهاز
                  </strong>
                  <span className="font-mono-num">
                    {localData.settings.collegeName || '—'} ({localData.settings.departmentName || '—'}) ·
                    طلاب: {localData.students.length}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onKeepLocalAndPush}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>اعتماد البيانات المحلية وحفظها</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
