import React, { useMemo, useState, useEffect } from 'react';
import { FileText, X, Plus, Trash2, Edit3, Save } from 'lucide-react';
import type { AppData, Student } from '../types/attendance';
import {
  DAY_NAMES_AR,
  buildStudentTimeline,
  formatLocalDate,
  getYearContext,
} from '../utils/dateAndStats';
import { createECGImageDataUrl } from '../utils/ecgRenderer';

type ProfileSubTab = 'overview' | 'ecg' | 'dates' | 'years';

interface StudentProfileModalProps {
  studentId: string | null;
  archiveId: string | null;
  appData: AppData;
  onClose: () => void;
  onSwitchTarget: (studentId: string, archiveId: string | null) => void;
  onOpenPDF: (studentId: string, archiveId: string | null) => void;
  onAddManualDate: (studentId: string, date: string) => void;
  onRemoveDate: (studentId: string, date: string) => void;
  onUpdateStudentInfo: (
    studentId: string,
    updates: Partial<
      Pick<Student, 'name' | 'uniId' | 'department' | 'stage' | 'phone' | 'email' | 'notes'>
    >,
  ) => void;
}

export const StudentProfileModal: React.FC<StudentProfileModalProps> = ({
  studentId,
  archiveId,
  appData,
  onClose,
  onSwitchTarget,
  onOpenPDF,
  onAddManualDate,
  onRemoveDate,
  onUpdateStudentInfo,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<ProfileSubTab>('overview');
  const [selectedWeekNum, setSelectedWeekNum] = useState<number>(1);
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>('ALL');
  const [manualDate, setManualDate] = useState<string>(() => formatLocalDate(new Date()));
  const [editingInfo, setEditingInfo] = useState(false);

  const yearCtx = useMemo(() => getYearContext(appData, archiveId), [appData, archiveId]);
  const student = useMemo(
    () => (studentId && yearCtx ? yearCtx.students.find((s) => s.id === studentId) || null : null),
    [studentId, yearCtx],
  );

  const [formName, setFormName] = useState('');
  const [formUniId, setFormUniId] = useState('');
  const [formDept, setFormDept] = useState('');
  const [formStage, setFormStage] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formNotes, setFormNotes] = useState('');

  const timeline = useMemo(
    () => (student && yearCtx ? buildStudentTimeline(student, yearCtx) : null),
    [student, yearCtx],
  );

  useEffect(() => {
    setActiveSubTab('overview');
    setSelectedWeekNum(1);
    setSelectedMonthKey('ALL');
    setManualDate(formatLocalDate(new Date()));
    setEditingInfo(false);
  }, [studentId, archiveId]);

  useEffect(() => {
    if (student && yearCtx) {
      setFormName(student.name || '');
      setFormUniId(student.uniId || '');
      setFormDept(student.department || yearCtx.settings.departmentName || '');
      setFormStage(student.stage || '');
      setFormPhone(student.phone || '');
      setFormEmail(student.email || '');
      setFormNotes(student.notes || '');
    }
  }, [student, yearCtx]);

  const ecgUrls = useMemo(() => {
    if (!timeline) return new Map<string, string>();
    const map = new Map<string, string>();
    timeline.months.forEach((m) => {
      map.set(m.monthKey, createECGImageDataUrl(m));
    });
    return map;
  }, [timeline]);

  if (!student || !yearCtx || !timeline) return null;

  const grp = yearCtx.groups.find((g) => g.id === student.groupId);
  const activeDoctor = yearCtx.doctors.find((d) => d.id === yearCtx.activeDoctorId);
  const dayNamesStr = yearCtx.settings.workDays.map((d) => DAY_NAMES_AR[d]).join('، ');
  const activeWeek =
    timeline.weeks.find((w) => w.weekNum === selectedWeekNum) || timeline.weeks[0] || null;
  const visibleMonths =
    selectedMonthKey === 'ALL'
      ? timeline.months
      : timeline.months.filter((m) => m.monthKey === selectedMonthKey);

  const handleSaveStudentInfo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || archiveId) return;
    onUpdateStudentInfo(student.id, {
      name: formName.trim(),
      uniId: formUniId.trim(),
      department: formDept.trim(),
      stage: formStage.trim(),
      phone: formPhone.trim(),
      email: formEmail.trim(),
      notes: formNotes.trim(),
    });
    setEditingInfo(false);
  };

  // Multi-year matches
  const yearRecords: Array<{ ctx: NonNullable<ReturnType<typeof getYearContext>>; stu: typeof student }> =
    [];
  const curCtx = getYearContext(appData, null);
  if (curCtx) {
    const curMatch = curCtx.students.find(
      (s) =>
        s.id === student.id ||
        s.code === student.code ||
        (student.uniId && s.uniId === student.uniId) ||
        s.name === student.name,
    );
    if (curMatch) yearRecords.push({ ctx: curCtx, stu: curMatch });
  }
  appData.archivedYears.forEach((arch) => {
    const aCtx = getYearContext(appData, arch.archiveId);
    if (!aCtx) return;
    const match = aCtx.students.find(
      (s) =>
        s.id === student.id ||
        s.code === student.code ||
        (student.uniId && s.uniId === student.uniId) ||
        s.name === student.name,
    );
    if (match) yearRecords.push({ ctx: aCtx, stu: match });
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 dark:bg-slate-950/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="prof-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h3 id="prof-modal-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
              ملف الطالب الخاص: {student.name}{' '}
              <span className="font-code text-sm font-bold text-blue-800 dark:text-blue-400">
                [{student.code}]
              </span>
            </h3>
            <p className="font-mono-num mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {yearCtx.settings.collegeName} - {student.department || yearCtx.settings.departmentName}{' '}
              · {grp ? grp.name : '—'} · العام: {yearCtx.yearLabel}
              {activeDoctor ? ` · ${activeDoctor.name} (${activeDoctor.subject})` : ''}
              {yearCtx.isArchived ? ' (أرشيف)' : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onOpenPDF(student.id, archiveId)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-red-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-800"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>تنزيل ملف PDF (شهري / سنوي)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق ملف الطالب"
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>إغلاق</span>
            </button>
          </div>
        </div>

        {/* Sub-tabs */}
        <div
          className="mb-5 flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800"
          role="tablist"
          aria-label="أقسام ملف الطالب"
        >
          {(
            [
              { id: 'overview', label: 'قسم بيانات الطالب والأسبوع الأول' },
              { id: 'ecg', label: 'تخطيط القلب الشهري والأشهر' },
              { id: 'dates', label: 'تفاصيل الحضور والغياب' },
              { id: 'years', label: 'أرشيف السنوات' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeSubTab === tab.id}
              onClick={() => setActiveSubTab(tab.id)}
              className={`whitespace-nowrap rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                activeSubTab === tab.id
                  ? 'border-blue-800 bg-blue-800 text-white dark:border-blue-600 dark:bg-blue-700'
                  : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Dedicated Student Info & Department Section + Week 1 */}
        {activeSubTab === 'overview' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 divide-x divide-x-reverse divide-slate-200 rounded-xl border border-slate-200 bg-slate-50 sm:grid-cols-4 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="p-3.5 text-center">
                <div className="font-mono-num text-xl font-bold text-emerald-700 dark:text-emerald-400">
                  {timeline.present}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">أيام الحضور</div>
              </div>
              <div className="p-3.5 text-center">
                <div
                  className={`font-mono-num text-xl font-bold ${
                    timeline.absent > 0
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {timeline.absent}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">أيام الغياب</div>
              </div>
              <div className="p-3.5 text-center">
                <div className="font-mono-num text-xl font-bold text-slate-900 dark:text-slate-100">
                  {timeline.attendancePct}%
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">نسبة الحضور</div>
              </div>
              <div className="p-3.5 text-center">
                <div
                  className={`font-mono-num text-xl font-bold ${
                    timeline.absencePct > (appData.settings.absenceThreshold ?? 10)
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-blue-800 dark:text-blue-400'
                  }`}
                >
                  {timeline.absencePct}%
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">نسبة الغياب</div>
              </div>
            </div>

            {/* Dedicated Student Info & Department Section */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-800">
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  معلومات الطالب وقسمه الخاص
                </h4>
                {!archiveId && !editingInfo && (
                  <button
                    type="button"
                    onClick={() => setEditingInfo(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>تعديل بيانات الطالب</span>
                  </button>
                )}
              </div>

              {!editingInfo ? (
                <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">الكود الثلاثي:</span>
                    <div className="font-code font-bold text-blue-800 dark:text-blue-400">
                      {student.code}
                    </div>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">الاسم الكامل:</span>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {student.name}
                    </div>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">الرقم الجامعي:</span>
                    <div className="font-code text-slate-800 dark:text-slate-200">
                      {student.uniId || '—'}
                    </div>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">القسم الخاص بالطالب:</span>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {student.department || yearCtx.settings.departmentName}
                    </div>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">المرحلة / الكروب:</span>
                    <div className="text-slate-800 dark:text-slate-200">
                      {student.stage ? `${student.stage} · ` : ''}
                      {grp ? grp.name : '—'}
                    </div>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">رقم الهاتف:</span>
                    <div className="font-code text-slate-800 dark:text-slate-200">
                      {student.phone || '—'}
                    </div>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 dark:text-slate-400">البريد الإلكتروني:</span>
                    <div className="font-code text-slate-800 dark:text-slate-200">
                      {student.email || '—'}
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-xs text-slate-500 dark:text-slate-400">ملاحظات خاصة:</span>
                    <div className="text-slate-800 dark:text-slate-200">
                      {student.notes || 'لا توجد ملاحظات مسجلة.'}
                    </div>
                  </div>
                  <div className="sm:col-span-3 border-t border-slate-100 pt-2 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    أيام الدوام ({yearCtx.settings.workDays.length}/أسبوع): {dayNamesStr} · العام
                    الدراسي: {yearCtx.yearLabel} ({yearCtx.settings.startDate} إلى{' '}
                    {yearCtx.settings.endDate})
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSaveStudentInfo} className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        الاسم الكامل *
                      </label>
                      <input
                        type="text"
                        required
                        value={formName}
                        onChange={(e) => setFormName(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        الرقم الجامعي
                      </label>
                      <input
                        type="text"
                        value={formUniId}
                        onChange={(e) => setFormUniId(e.target.value)}
                        className="font-code w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        القسم الخاص بالطالب
                      </label>
                      <input
                        type="text"
                        value={formDept}
                        onChange={(e) => setFormDept(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        المرحلة الدراسية
                      </label>
                      <input
                        type="text"
                        value={formStage}
                        onChange={(e) => setFormStage(e.target.value)}
                        placeholder="مثال: المرحلة الثانية"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        رقم الهاتف
                      </label>
                      <input
                        type="text"
                        value={formPhone}
                        onChange={(e) => setFormPhone(e.target.value)}
                        className="font-code w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        البريد الإلكتروني
                      </label>
                      <input
                        type="email"
                        value={formEmail}
                        onChange={(e) => setFormEmail(e.target.value)}
                        className="font-code w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      ملاحظات خاصة بالطالب
                    </label>
                    <input
                      type="text"
                      value={formNotes}
                      onChange={(e) => setFormNotes(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-800 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-900"
                    >
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>حفظ البيانات</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingInfo(false)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                    >
                      إلغاء
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Weekly Archive */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  أرشيف الحضور الأسبوعي
                </h4>
                <select
                  aria-label="اختيار الأسبوع"
                  value={activeWeek?.weekNum || ''}
                  onChange={(e) => setSelectedWeekNum(Number(e.target.value))}
                  className="font-mono-num rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {timeline.weeks.length > 0 ? (
                    timeline.weeks.map((w) => (
                      <option key={w.weekNum} value={w.weekNum}>
                        {w.label}
                      </option>
                    ))
                  ) : (
                    <option value="">لا توجد أسابيع</option>
                  )}
                </select>
              </div>

              {activeWeek ? (
                <>
                  <div className="font-mono-num mb-3 text-xs text-slate-600 dark:text-slate-400">
                    <strong className="text-slate-900 dark:text-slate-200">
                      ملخص{' '}
                      {activeWeek.weekNum === 1
                        ? 'الأسبوع الأول'
                        : `الأسبوع ${activeWeek.weekNum}`}
                      :
                    </strong>{' '}
                    حضور:{' '}
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      {activeWeek.present}
                    </span>{' '}
                    · غياب:{' '}
                    <span className="font-bold text-red-700 dark:text-red-400">
                      {activeWeek.absent}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[460px] border-collapse text-right text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 font-bold text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                          <th className="px-3 py-2">التاريخ</th>
                          <th className="px-3 py-2">اليوم</th>
                          <th className="px-3 py-2">نوع اليوم</th>
                          <th className="px-3 py-2">الحالة</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {activeWeek.days.map((d) => (
                          <tr key={d.date}>
                            <td className="font-code px-3 py-2 text-slate-800 dark:text-slate-200">
                              {d.date}
                            </td>
                            <td className="px-3 py-2 text-slate-800 dark:text-slate-200">
                              {d.dayName}
                            </td>
                            <td className="px-3 py-2 text-slate-600 dark:text-slate-400">
                              {d.isScheduled ? 'يوم دوام' : 'عطلة'}
                            </td>
                            <td className="px-3 py-2 font-semibold">
                              {d.status === 'present' ? (
                                <span className="text-emerald-700 dark:text-emerald-400">حاضر</span>
                              ) : d.status === 'absent' ? (
                                <span className="text-red-700 dark:text-red-400">غياب</span>
                              ) : d.status === 'future' ? (
                                <span className="text-slate-400">يوم قادم</span>
                              ) : (
                                <span className="text-slate-500 dark:text-slate-400">
                                  عطلة / غير مجدول
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">لا توجد بيانات أسبوعية.</p>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Monthly ECG */}
        {activeSubTab === 'ecg' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/60">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                <strong className="text-slate-900 dark:text-slate-100">دليل تخطيط القلب (ECG):</strong>{' '}
                <span className="font-bold text-emerald-700 dark:text-emerald-400">
                  نبضة خضراء صاعدة = حضور
                </span>{' '}
                ·{' '}
                <span className="font-bold text-red-700 dark:text-red-400">هبوط أحمر = غياب</span>{' '}
                · <span className="text-slate-500 dark:text-slate-400">خط مستوي = عطلة/خارج الدوام</span>
              </div>
              <select
                aria-label="تصفية الشهر"
                value={selectedMonthKey}
                onChange={(e) => setSelectedMonthKey(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="ALL">
                  عرض جميع أشهر العام الدراسي ({timeline.months.length} شهر)
                </option>
                {timeline.months.map((m) => (
                  <option key={m.monthKey} value={m.monthKey}>
                    {m.monthLabel}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-4">
              {visibleMonths.map((m) => {
                const imgUrl = ecgUrls.get(m.monthKey) || '';
                return (
                  <div
                    key={m.monthKey}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {m.monthLabel}
                      </strong>
                      <div className="font-mono-num flex flex-wrap items-center gap-3 text-xs">
                        <span className="text-slate-600 dark:text-slate-400">
                          دوام: {m.scheduled}
                        </span>
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          حضور: {m.present}
                        </span>
                        <span className="font-semibold text-red-700 dark:text-red-400">
                          غياب: {m.absent}
                        </span>
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          التزام: {m.attendancePct}%
                        </span>
                      </div>
                    </div>
                    {imgUrl && (
                      <img
                        src={imgUrl}
                        alt={`تخطيط القلب الشهري لحضور الطالب في ${m.monthLabel}`}
                        className="block h-auto w-full rounded-md border border-slate-200 dark:border-slate-700"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab 3: Detailed Present & Absent Dates */}
        {activeSubTab === 'dates' && (
          <div className="space-y-4">
            {!archiveId && (
              <div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                <div className="min-w-[200px] flex-1">
                  <label
                    htmlFor="prof-manual-date"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    إضافة يوم حضور يدوياً للطالب
                  </label>
                  <input
                    id="prof-manual-date"
                    type="date"
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className="font-code w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => manualDate && onAddManualDate(student.id, manualDate)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-800 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>إضافة حضور</span>
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <h4 className="mb-3 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                  تواريخ الحضور ({timeline.presentDates.length})
                </h4>
                <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto text-sm dark:divide-slate-800">
                  {timeline.presentDates.length > 0 ? (
                    timeline.presentDates.map((d) => (
                      <div key={d.date} className="flex items-center justify-between gap-2 py-2">
                        <span className="font-mono-num text-slate-800 dark:text-slate-200">
                          {d.date} ({d.dayName})
                        </span>
                        {!archiveId && (
                          <button
                            type="button"
                            onClick={() => onRemoveDate(student.id, d.date)}
                            aria-label={`حذف حضور يوم ${d.date}`}
                            className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            <span>حذف</span>
                          </button>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      لا توجد أيام حضور مسجلة.
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <h4 className="mb-3 text-sm font-bold text-red-700 dark:text-red-400">
                  تواريخ الغياب ({timeline.absentDates.length})
                </h4>
                <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto text-sm dark:divide-slate-800">
                  {timeline.absentDates.length > 0 ? (
                    timeline.absentDates.map((d) => (
                      <div key={d.date} className="font-mono-num py-2 text-red-700 dark:text-red-400">
                        {d.date} ({d.dayName})
                      </div>
                    ))
                  ) : (
                    <p className="py-6 text-center text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      لا توجد أيام غياب مسجلة حتى الآن.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Multi-Year Archive */}
        {activeSubTab === 'years' && (
          <div className="space-y-3">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              هنا تظهر كافة السنوات الدراسية المسجلة لهذا الطالب (الحالية والمؤرشفة) مع إمكانية تنزيل
              ملف PDF مستقل وكامل لكل سنة.
            </p>
            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {yearRecords.map(({ ctx, stu }) => {
                const tl = buildStudentTimeline(stu, ctx);
                const rGrp = ctx.groups.find((g) => g.id === stu.groupId);
                return (
                  <div
                    key={`${ctx.archiveId || 'current'}-${stu.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 p-4"
                  >
                    <div>
                      <div className="font-bold text-slate-900 dark:text-slate-100">
                        العام الدراسي: <span className="font-code">{ctx.yearLabel}</span>{' '}
                        <span
                          className={`text-xs font-semibold ${
                            ctx.isArchived
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          ({ctx.isArchived ? 'مؤرشف' : 'الحالي'})
                        </span>
                      </div>
                      <div className="font-mono-num mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {ctx.settings.collegeName} - {stu.department || ctx.settings.departmentName} ·{' '}
                        {rGrp ? rGrp.name : '—'} · حضور: {tl.present} · غياب: {tl.absent} (
                        {tl.absencePct}%)
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onSwitchTarget(stu.id, ctx.archiveId)}
                        className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        فتح الأرشيف
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenPDF(stu.id, ctx.archiveId)}
                        className="whitespace-nowrap rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800"
                      >
                        ملف السنة الكامل PDF
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
