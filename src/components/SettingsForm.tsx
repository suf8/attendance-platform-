import React, { useState, useEffect } from 'react';
import type { AcademicSettings, CalcMode } from '../types/attendance';
import { DAYS_ORDER, countWorkdaysBetween } from '../utils/dateAndStats';

interface SettingsFormProps {
  initialSettings: AcademicSettings;
  isSetup: boolean;
  onSave: (
    settings: AcademicSettings,
    initialDoctor?: { name: string; subject: string },
  ) => void;
  onLoadDemo?: () => void;
}

export const SettingsForm: React.FC<SettingsFormProps> = ({
  initialSettings,
  isSetup,
  onSave,
  onLoadDemo,
}) => {
  const [collegeName, setCollegeName] = useState(initialSettings.collegeName);
  const [departmentName, setDepartmentName] = useState(initialSettings.departmentName);
  const [yearLabel, setYearLabel] = useState(initialSettings.yearLabel || '2026-2027');
  const [startDate, setStartDate] = useState(initialSettings.startDate);
  const [endDate, setEndDate] = useState(initialSettings.endDate);
  const [workDays, setWorkDays] = useState<number[]>(initialSettings.workDays);
  const [calcMode, setCalcMode] = useState<CalcMode>(initialSettings.calcMode);
  const [doctorName, setDoctorName] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setCollegeName(initialSettings.collegeName);
    setDepartmentName(initialSettings.departmentName);
    setYearLabel(initialSettings.yearLabel || '2026-2027');
    setStartDate(initialSettings.startDate);
    setEndDate(initialSettings.endDate);
    setWorkDays(initialSettings.workDays);
    setCalcMode(initialSettings.calcMode);
  }, [initialSettings]);

  const toggleDay = (dayId: number) => {
    setWorkDays((prev) =>
      prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId],
    );
  };

  const totalYearDays = countWorkdaysBetween(startDate, endDate, workDays);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const col = collegeName.trim();
    const dept = departmentName.trim();
    const yLbl = yearLabel.trim() || '2026-2027';

    if (!col || !dept) {
      setErrorMsg('يرجى كتابة اسم الكلية واسم القسم.');
      return;
    }
    if (!startDate || !endDate || startDate > endDate) {
      setErrorMsg('يرجى التأكد من صحة تاريخ بداية ونهاية العام الدراسي.');
      return;
    }
    if (workDays.length === 0) {
      setErrorMsg('يرجى اختيار يوم دوام واحد على الأقل في الأسبوع.');
      return;
    }

    setErrorMsg('');
    const initDoc =
      isSetup && doctorName.trim() && subjectName.trim()
        ? { name: doctorName.trim(), subject: subjectName.trim() }
        : undefined;

    onSave(
      {
        initialized: true,
        yearLabel: yLbl,
        collegeName: col,
        departmentName: dept,
        startDate,
        endDate,
        workDays,
        calcMode,
      },
      initDoc,
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
        >
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <label
            htmlFor="cfg-college"
            className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300"
          >
            اسم الكلية *
          </label>
          <input
            id="cfg-college"
            type="text"
            value={collegeName}
            onChange={(e) => setCollegeName(e.target.value)}
            placeholder="مثال: كلية الهندسة"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <div>
          <label
            htmlFor="cfg-dept"
            className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300"
          >
            اسم القسم *
          </label>
          <input
            id="cfg-dept"
            type="text"
            value={departmentName}
            onChange={(e) => setDepartmentName(e.target.value)}
            placeholder="مثال: قسم علوم الحاسوب"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <div>
          <label
            htmlFor="cfg-year"
            className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300"
          >
            تسمية العام الدراسي *
          </label>
          <input
            id="cfg-year"
            type="text"
            value={yearLabel}
            onChange={(e) => setYearLabel(e.target.value)}
            placeholder="مثال: 2026-2027"
            className="font-mono-num w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>
      </div>

      {isSetup && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label
              htmlFor="cfg-doc-name"
              className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300"
            >
              اسم الدكتور (اختياري)
            </label>
            <input
              id="cfg-doc-name"
              type="text"
              value={doctorName}
              onChange={(e) => setDoctorName(e.target.value)}
              placeholder="مثال: د. علي حسن"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div>
            <label
              htmlFor="cfg-subject-name"
              className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300"
            >
              المادة الدراسية (اختياري)
            </label>
            <input
              id="cfg-subject-name"
              type="text"
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              placeholder="مثال: هياكل البيانات"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label
            htmlFor="cfg-start"
            className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300"
          >
            تاريخ بداية العام الدراسي *
          </label>
          <input
            id="cfg-start"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="font-mono-num w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <div>
          <label
            htmlFor="cfg-end"
            className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300"
          >
            تاريخ نهاية العام الدراسي *
          </label>
          <input
            id="cfg-end"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="font-mono-num w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>
      </div>

      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            تحديد أيام الدوام خلال الأسبوع
          </span>
          <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
            {workDays.length} أيام بالأسبوع · إجمالي أيام العام: {totalYearDays} يوم
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {DAYS_ORDER.map((day) => {
            const checked = workDays.includes(day.id);
            return (
              <label
                key={day.id}
                className={`inline-flex cursor-pointer select-none items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
                  checked
                    ? 'border-blue-700 bg-blue-50 font-semibold text-blue-900 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                    : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleDay(day.id)}
                  className="h-4 w-4 accent-blue-800"
                />
                <span>{day.name}</span>
              </label>
            );
          })}
        </div>
      </div>

      <div>
        <label
          htmlFor="cfg-mode"
          className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-300"
        >
          طريقة احتساب الغياب
        </label>
        <select
          id="cfg-mode"
          value={calcMode}
          onChange={(e) => setCalcMode(e.target.value as CalcMode)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        >
          <option value="calendar">
            تلقائي حسب أيام الدوام المحددة بالتقويم (من بداية العام حتى اليوم)
          </option>
          <option value="sessions">
            حسب جلسات المحاضرات الفعلية (الأيام التي يتم فيها مسح QR للكروب)
          </option>
        </select>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <button
          type="submit"
          className="whitespace-nowrap rounded-lg bg-blue-800 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-900 focus-visible:outline-2 focus-visible:outline-blue-800 dark:bg-blue-700 dark:hover:bg-blue-600"
        >
          {isSetup ? 'حفظ وبدء استخدام التطبيق' : 'حفظ التعديلات'}
        </button>

        {isSetup && onLoadDemo && (
          <button
            type="button"
            onClick={onLoadDemo}
            className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            تحميل بيانات تجريبية جاهزة
          </button>
        )}
      </div>
    </form>
  );
};
