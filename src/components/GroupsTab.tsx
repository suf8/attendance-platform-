import React, { useState } from 'react';
import {
  Plus,
  Download,
  Printer,
  FileText,
  Trash2,
  QrCode,
  Activity,
  CalendarCheck,
  Search,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import type { AppData } from '../types/attendance';
import {
  DEFAULT_ABSENCE_ALERT_THRESHOLD,
  clampAbsenceThreshold,
  getAcademicSummary,
  getGroupAbsenceAlerts,
  getStudentStats,
  getYearContext,
  isAbsenceExceeded,
} from '../utils/dateAndStats';

interface GroupsTabProps {
  appData: AppData;
  activeGroupId: string | null;
  onSelectGroup: (groupId: string) => void;
  onAddGroup: (name: string) => void;
  onDeleteGroup: (groupId: string) => void;
  onAddSingleStudent: (
    name: string,
    uniId: string,
    groupId: string,
    department: string,
  ) => void;
  onAddBatchStudents: (names: string[], groupId: string) => void;
  onDeleteStudent: (studentId: string) => void;
  onRecordGroupSessionToday: (groupId: string) => void;
  onExportCSV: (groupId: string | null) => void;
  onPrintGroupQRs: (groupId: string) => void;
  onPrintGroupReport: (groupId: string) => void;
  onOpenQRModal: (studentId: string) => void;
  onOpenProfileModal: (studentId: string, archiveId: string | null) => void;
  onOpenPDFModal: (studentId: string, archiveId: string | null) => void;
  onUpdateAbsenceThreshold: (threshold: number) => void;
}

export const GroupsTab: React.FC<GroupsTabProps> = ({
  appData,
  activeGroupId,
  onSelectGroup,
  onAddGroup,
  onDeleteGroup,
  onAddSingleStudent,
  onAddBatchStudents,
  onDeleteStudent,
  onRecordGroupSessionToday,
  onExportCSV,
  onPrintGroupQRs,
  onPrintGroupReport,
  onOpenQRModal,
  onOpenProfileModal,
  onOpenPDFModal,
  onUpdateAbsenceThreshold,
}) => {
  const [newGroupName, setNewGroupName] = useState('');
  const [stuName, setStuName] = useState('');
  const [stuUniId, setStuUniId] = useState('');
  const [stuDept, setStuDept] = useState(appData.settings.departmentName);
  const [showBatch, setShowBatch] = useState(false);
  const [batchText, setBatchText] = useState('');
  const [studentFilter, setStudentFilter] = useState('');
  const [onlyAlerted, setOnlyAlerted] = useState(false);
  const [formError, setFormError] = useState('');

  const yearCtx = getYearContext(appData, null)!;
  const summary = getAcademicSummary(yearCtx);
  const alertThreshold = clampAbsenceThreshold(
    appData.settings.absenceThreshold ?? DEFAULT_ABSENCE_ALERT_THRESHOLD,
  );

  const resolvedGroupId =
    activeGroupId && appData.groups.some((g) => g.id === activeGroupId)
      ? activeGroupId
      : appData.groups[0]?.id || null;

  const activeGroup = appData.groups.find((g) => g.id === resolvedGroupId) || null;

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newGroupName.trim();
    if (!trimmed) {
      setFormError('يرجى كتابة اسم الكروب أولاً.');
      return;
    }
    setFormError('');
    onAddGroup(trimmed);
    setNewGroupName('');
  };

  const handleSingleStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedGroupId) return;
    const trimmed = stuName.trim();
    if (!trimmed) {
      setFormError('يرجى إدخال اسم الطالب.');
      return;
    }
    setFormError('');
    onAddSingleStudent(
      trimmed,
      stuUniId.trim(),
      resolvedGroupId,
      stuDept.trim() || appData.settings.departmentName,
    );
    setStuName('');
    setStuUniId('');
  };

  const handleBatchSubmit = () => {
    if (!resolvedGroupId) return;
    const lines = batchText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) {
      setFormError('أدخل اسماً واحداً على الأقل في القائمة.');
      return;
    }
    setFormError('');
    onAddBatchStudents(lines, resolvedGroupId);
    setBatchText('');
    setShowBatch(false);
  };

  const q = studentFilter.trim().toLowerCase();
  const allGroupStudents = resolvedGroupId
    ? appData.students.filter((s) => s.groupId === resolvedGroupId)
    : [];
  const alertedStudents = getGroupAbsenceAlerts(allGroupStudents, yearCtx, alertThreshold);
  const alertedIdSet = new Set(alertedStudents.map((a) => a.student.id));
  const recordingHasStarted = allGroupStudents.some(
    (s) => getStudentStats(s, yearCtx).scheduledSoFar > 0,
  );

  const groupStudents = allGroupStudents
    .filter((s) => (!onlyAlerted ? true : alertedIdSet.has(s.id)))
    .filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.code || '').toLowerCase().includes(q) ||
        (s.uniId || '').toLowerCase().includes(q),
    );

  return (
    <div className="space-y-6">
      {/* Year Summary Strip */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:divide-x-reverse dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        <div className="px-5 py-4 text-center">
          <div className="font-mono-num text-2xl font-bold text-blue-800 dark:text-blue-400">
            {appData.students.length}
          </div>
          <div className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            إجمالي طلاب القسم ({yearCtx.yearLabel})
          </div>
        </div>
        <div className="px-5 py-4 text-center">
          <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-slate-100">
            {summary.elapsedWorkdays} / {summary.totalYearDays}
          </div>
          <div className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            أيام الدوام المنقضية / الكلية
          </div>
        </div>
        <div className="px-5 py-4 text-center">
          <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-slate-100">
            {appData.groups.length}
          </div>
          <div className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            الكروبات ({summary.daysPerWeek} أيام/أسبوع)
          </div>
        </div>
      </div>

      {formError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
        >
          {formError}
        </div>
      )}

      {/* Groups Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 text-base font-bold text-slate-900 dark:text-slate-100">
          كروبات القسم
        </h2>

        <form onSubmit={handleCreateGroup} className="mb-4 flex flex-wrap gap-2">
          <label htmlFor="new-group-input" className="sr-only">
            اسم الكروب الجديد
          </label>
          <input
            id="new-group-input"
            type="text"
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
            placeholder="اسم الكروب الجديد (مثال: كروب A، مرحلة أولى - صباحي)"
            className="min-w-[240px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 sm:max-w-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-800 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-900 dark:bg-blue-700 dark:hover:bg-blue-600"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>إنشاء كروب</span>
          </button>
        </form>

        {appData.groups.length > 0 ? (
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="اختيار الكروب">
            {appData.groups.map((grp) => {
              const count = appData.students.filter((s) => s.groupId === grp.id).length;
              const isSelected = grp.id === resolvedGroupId;
              return (
                <button
                  key={grp.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => onSelectGroup(grp.id)}
                  className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors ${
                    isSelected
                      ? 'border-blue-800 bg-blue-800 text-white dark:border-blue-600 dark:bg-blue-700'
                      : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <span>{grp.name}</span>
                  <span
                    className={`font-mono-num text-xs ${
                      isSelected ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            لا توجد كروبات بعد. أضف أول كروب من الحقل أعلاه للبدء بإضافة الطلاب.
          </p>
        )}
      </section>

      {/* Active Group Panel */}
      {activeGroup && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              طلاب: {activeGroup.name}
            </h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onExportCSV(activeGroup.id)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>تصدير CSV</span>
              </button>
              <button
                type="button"
                onClick={() => onPrintGroupQRs(activeGroup.id)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-800 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-900 dark:bg-blue-700 dark:hover:bg-blue-600"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>طباعة QR للكروب</span>
              </button>
              <button
                type="button"
                onClick={() => onPrintGroupReport(activeGroup.id)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>طباعة تقرير الغياب</span>
              </button>
              <button
                type="button"
                onClick={() => onRecordGroupSessionToday(activeGroup.id)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-amber-700"
              >
                <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>اعتماد محاضرة اليوم</span>
              </button>
              <button
                type="button"
                onClick={() => onDeleteGroup(activeGroup.id)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-800"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>حذف الكروب</span>
              </button>
            </div>
          </div>

          {/* Add Student Form */}
          <div className="mb-5 border-b border-slate-200 pb-5 dark:border-slate-800">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                إضافة طالب إلى هذا الكروب (يتم توليد كود من 3 رموز تلقائياً)
              </span>
              <button
                type="button"
                onClick={() => setShowBatch((v) => !v)}
                className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {showBatch ? 'العودة للإضافة الفردية' : 'إضافة أسماء دفعة واحدة'}
              </button>
            </div>

            {!showBatch ? (
              <form onSubmit={handleSingleStudentSubmit} className="flex flex-wrap gap-2">
                <label htmlFor="stu-name-input" className="sr-only">
                  اسم الطالب الثلاثي
                </label>
                <input
                  id="stu-name-input"
                  type="text"
                  value={stuName}
                  onChange={(e) => setStuName(e.target.value)}
                  placeholder="اسم الطالب الثلاثي"
                  className="min-w-[180px] flex-[2] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <label htmlFor="stu-uni-input" className="sr-only">
                  الرقم الجامعي
                </label>
                <input
                  id="stu-uni-input"
                  type="text"
                  value={stuUniId}
                  onChange={(e) => setStuUniId(e.target.value)}
                  placeholder="الرقم الجامعي (اختياري)"
                  className="font-mono-num min-w-[130px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <label htmlFor="stu-dept-input" className="sr-only">
                  القسم الخاص بالطالب
                </label>
                <input
                  id="stu-dept-input"
                  type="text"
                  value={stuDept}
                  onChange={(e) => setStuDept(e.target.value)}
                  placeholder="قسم الطالب"
                  className="min-w-[130px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="whitespace-nowrap rounded-lg bg-blue-800 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-900 dark:bg-blue-700 dark:hover:bg-blue-600"
                >
                  إضافة وتوليد QR
                </button>
              </form>
            ) : (
              <div className="space-y-2">
                <label
                  htmlFor="batch-names-input"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  الصق قائمة أسماء الطلاب (كل اسم في سطر مستقل):
                </label>
                <textarea
                  id="batch-names-input"
                  rows={4}
                  value={batchText}
                  onChange={(e) => setBatchText(e.target.value)}
                  placeholder={'أحمد محمد علي\nزهراء حسن كريم\nمصطفى علاء جاسم'}
                  className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleBatchSubmit}
                    className="whitespace-nowrap rounded-lg bg-blue-800 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900 dark:bg-blue-700"
                  >
                    حفظ القائمة وتوليد QR للجميع
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBatch(false)}
                    className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Doctor Absence Alerts Panel */}
          <div
            role="region"
            aria-label="نظام تنبيهات الغياب للدكتور"
            className={`mb-4 rounded-xl border p-4 ${
              alertedStudents.length > 0
                ? 'border-red-200 bg-red-50/70 dark:border-red-900/70 dark:bg-red-950/30'
                : 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/60 dark:bg-emerald-950/20'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                {alertedStudents.length > 0 ? (
                  <AlertTriangle
                    className="mt-0.5 h-5 w-5 shrink-0 text-red-700 dark:text-red-400"
                    aria-hidden="true"
                  />
                ) : (
                  <CheckCircle2
                    className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                )}
                <div>
                  <div
                    className={`text-sm font-bold ${
                      alertedStudents.length > 0
                        ? 'text-red-900 dark:text-red-200'
                        : 'text-emerald-900 dark:text-emerald-200'
                    }`}
                  >
                    {alertedStudents.length > 0
                      ? `تنبيه للدكتور: ${alertedStudents.length} ${
                          alertedStudents.length === 1 ? 'طالب تجاوزت' : 'طلاب تجاوزت'
                        } نسبة غيابهم ${alertThreshold}%`
                      : allGroupStudents.length > 0 && !recordingHasStarted
                        ? 'الوضع طبيعي — لم يبدأ تسجيل الحضور لهذا الكروب بعد'
                        : `لا يوجد طلاب تجاوزت نسبة غيابهم ${alertThreshold}% في هذا الكروب`}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    {allGroupStudents.length > 0 && !recordingHasStarted
                      ? `يبقى الطلاب بالحالة الطبيعية عند إضافتهم، ويبدأ احتساب الغياب والتنبيه باللون الأحمر تلقائياً لمن يتجاوز غيابه ${alertThreshold}% من بداية تسجيل الحضور.`
                      : 'يتم تمييز أسماء الطلاب المتجاوزين للحد باللون الأحمر في الجدول أدناه.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor="absence-alert-threshold"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  حد التنبيه (%):
                </label>
                <input
                  id="absence-alert-threshold"
                  type="number"
                  min={1}
                  max={100}
                  value={alertThreshold}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    if (e.target.value !== '') {
                      onUpdateAbsenceThreshold(clampAbsenceThreshold(num));
                    }
                  }}
                  className="font-mono-num w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-center text-xs font-bold text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />

                {alertedStudents.length > 0 && (
                  <button
                    type="button"
                    aria-pressed={onlyAlerted}
                    onClick={() => setOnlyAlerted((v) => !v)}
                    className={`whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      onlyAlerted
                        ? 'border-red-700 bg-red-700 text-white hover:bg-red-800'
                        : 'border-red-300 bg-white text-red-800 hover:bg-red-50 dark:border-red-800 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/60'
                    }`}
                  >
                    {onlyAlerted
                      ? 'عرض جميع الطلاب'
                      : `عرض المتجاوزين فقط (${alertedStudents.length})`}
                  </button>
                )}
              </div>
            </div>

            {alertedStudents.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-red-200/80 pt-3 dark:border-red-900/60">
                {alertedStudents.map(({ student, stats }) => (
                  <button
                    key={student.id}
                    type="button"
                    onClick={() => onOpenProfileModal(student.id, null)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-2.5 py-1 text-xs font-semibold text-red-800 transition-colors hover:bg-red-100 dark:border-red-800 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/70"
                  >
                    <span className="font-code text-[11px] font-bold">[{student.code}]</span>
                    <span>{student.name}</span>
                    <span className="font-mono-num text-red-700 dark:text-red-400">
                      ({stats.pct}%)
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Search & Table */}
          <div className="mb-3">
            <div className="relative max-w-xs">
              <Search
                className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <label htmlFor="student-filter-input" className="sr-only">
                البحث عن طالب داخل الكروب
              </label>
              <input
                id="student-filter-input"
                type="text"
                value={studentFilter}
                onChange={(e) => setStudentFilter(e.target.value)}
                placeholder="ابحث بالاسم أو الكود (A01)..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-9 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] border-collapse text-right text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300">
                  <th className="px-3 py-3">#</th>
                  <th className="px-3 py-3">الكود</th>
                  <th className="px-3 py-3">اسم الطالب</th>
                  <th className="px-3 py-3">القسم / الرقم الجامعي</th>
                  <th className="px-3 py-3">الحضور</th>
                  <th className="px-3 py-3">الغياب</th>
                  <th className="px-3 py-3">نسبة الحضور</th>
                  <th className="px-3 py-3">نسبة الغياب</th>
                  <th className="px-3 py-3">إجراءات (QR / ملف الطالب / PDF)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {groupStudents.length > 0 ? (
                  groupStudents.map((stu, idx) => {
                    const st = getStudentStats(stu, yearCtx);
                    const notStarted = st.scheduledSoFar === 0;
                    const isAlerted = !notStarted && isAbsenceExceeded(st.pct, alertThreshold);
                    const attColor =
                      notStarted || st.present === 0
                        ? 'text-slate-500 dark:text-slate-400'
                        : st.attendancePct >= 85
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : st.attendancePct >= 65
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-red-700 dark:text-red-400';
                    const pctColor = notStarted
                      ? 'text-slate-500 dark:text-slate-400'
                      : isAlerted
                        ? 'text-red-700 dark:text-red-400'
                        : st.pct >= alertThreshold * 0.5
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400';
                    const pctLabel = notStarted
                      ? 'لم يبدأ التسجيل'
                      : isAlerted
                        ? 'متجاوز للحد'
                        : st.pct >= alertThreshold * 0.5
                          ? 'متوسط'
                          : 'منتظم';
                    return (
                      <tr
                        key={stu.id}
                        data-absence-alert={isAlerted ? 'exceeded' : 'normal'}
                        className={
                          isAlerted
                            ? 'border-r-4 border-r-red-600 bg-red-50/75 hover:bg-red-100/70 dark:border-r-red-500 dark:bg-red-950/30 dark:hover:bg-red-950/45'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }
                      >
                        <td className="font-mono-num px-3 py-2.5 text-slate-500 dark:text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="font-code px-3 py-2.5 font-bold text-blue-800 dark:text-blue-400">
                          {stu.code}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={
                                isAlerted
                                  ? 'font-bold text-red-700 dark:text-red-400'
                                  : 'font-semibold text-slate-900 dark:text-slate-100'
                              }
                            >
                              {stu.name}
                            </span>
                            {isAlerted && (
                              <span className="inline-flex items-center gap-1 rounded border border-red-300 bg-red-100 px-1.5 py-0.5 text-[11px] font-bold text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                <span>تنبيه غياب</span>
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-600 dark:text-slate-400">
                          <div>{stu.department || appData.settings.departmentName}</div>
                          <div className="font-code text-slate-500">{stu.uniId || '—'}</div>
                        </td>
                        <td className="font-mono-num px-3 py-2.5 font-semibold text-emerald-700 dark:text-emerald-400">
                          {st.present} يوم
                        </td>
                        <td
                          className={`font-mono-num px-3 py-2.5 font-semibold ${
                            st.absent > 0
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {st.absent} يوم
                        </td>
                        <td className={`font-mono-num px-3 py-2.5 font-bold ${attColor}`}>
                          {st.attendancePct}%
                        </td>
                        <td className={`font-mono-num px-3 py-2.5 font-semibold ${pctColor}`}>
                          {st.pct}% · {pctLabel}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenQRModal(stu.id)}
                              aria-label={`عرض رمز QR للطالب ${stu.name}`}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-blue-800 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-900 dark:bg-blue-700"
                            >
                              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>QR</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenProfileModal(stu.id, null)}
                              aria-label={`فتح ملف وبيانات الطالب ${stu.name}`}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-violet-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-violet-800"
                            >
                              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>ملف الطالب والأرشيف</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenPDFModal(stu.id, null)}
                              aria-label={`تصدير ملف PDF للطالب ${stu.name}`}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-red-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-800"
                            >
                              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteStudent(stu.id)}
                              aria-label={`حذف الطالب ${stu.name}`}
                              className="inline-flex items-center rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-600 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-red-950/60 dark:hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td
                      colSpan={9}
                      className="py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                    >
                      لا يوجد طلاب مطابقون في هذا الكروب بعد.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
