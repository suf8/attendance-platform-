import React from 'react';
import { Activity, FileText, X } from 'lucide-react';
import type { AppData } from '../types/attendance';
import { getStudentStats, getYearContext } from '../utils/dateAndStats';

interface ArchivedYearModalProps {
  archiveId: string | null;
  appData: AppData;
  onClose: () => void;
  onOpenProfile: (studentId: string, archiveId: string) => void;
  onOpenPDF: (studentId: string, archiveId: string) => void;
}

export const ArchivedYearModal: React.FC<ArchivedYearModalProps> = ({
  archiveId,
  appData,
  onClose,
  onOpenProfile,
  onOpenPDF,
}) => {
  const arch = archiveId ? getYearContext(appData, archiveId) : null;
  if (!arch || !archiveId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 dark:bg-slate-950/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="arch-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
          <h3 id="arch-modal-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
            أرشيف العام الدراسي: <span className="font-code">{arch.yearLabel}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة الأرشيف"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>إغلاق</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[660px] border-collapse text-right text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                <th className="px-3 py-2.5">#</th>
                <th className="px-3 py-2.5">الكود</th>
                <th className="px-3 py-2.5">اسم الطالب</th>
                <th className="px-3 py-2.5">الكروب</th>
                <th className="px-3 py-2.5">الحضور</th>
                <th className="px-3 py-2.5">الغياب</th>
                <th className="px-3 py-2.5">نسبة الحضور</th>
                <th className="px-3 py-2.5">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {arch.students.length > 0 ? (
                arch.students.map((stu, idx) => {
                  const grp = arch.groups.find((g) => g.id === stu.groupId);
                  const st = getStudentStats(stu, arch);
                  return (
                    <tr key={stu.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="font-mono-num px-3 py-2.5 text-slate-500 dark:text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="font-code px-3 py-2.5 font-bold text-blue-800 dark:text-blue-400">
                        {stu.code}
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-slate-100">
                        {stu.name}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400">
                        {grp ? grp.name : '—'}
                      </td>
                      <td className="font-mono-num px-3 py-2.5 font-semibold text-emerald-700 dark:text-emerald-400">
                        {st.present}
                      </td>
                      <td className="font-mono-num px-3 py-2.5 font-semibold text-red-700 dark:text-red-400">
                        {st.absent}
                      </td>
                      <td className="font-mono-num px-3 py-2.5 font-semibold text-slate-800 dark:text-slate-200">
                        {st.attendancePct}%
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenProfile(stu.id, archiveId)}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-violet-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-violet-800"
                          >
                            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>الأرشيف والتخطيط</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenPDF(stu.id, archiveId)}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-red-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-800"
                          >
                            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>ملف PDF</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={8}
                    className="py-8 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    لا يوجد طلاب في هذا الأرشيف.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
