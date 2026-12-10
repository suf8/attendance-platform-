import type {
  AcademicSummary,
  AppData,
  DateEntry,
  DayStatus,
  Student,
  StudentStats,
  StudentTimeline,
  TimelineDay,
  TimelineMonth,
  TimelineWeek,
  YearContext,
} from '../types/attendance';

export const DAYS_ORDER = [
  { id: 6, name: 'السبت' },
  { id: 0, name: 'الأحد' },
  { id: 1, name: 'الاثنين' },
  { id: 2, name: 'الثلاثاء' },
  { id: 3, name: 'الأربعاء' },
  { id: 4, name: 'الخميس' },
  { id: 5, name: 'الجمعة' },
] as const;

export const DAY_NAMES_AR = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
] as const;

export const MONTHS_AR = [
  'كانون الثاني (يناير)',
  'شباط (فبراير)',
  'آذار (مارس)',
  'نيسان (أبريل)',
  'أيار (مايو)',
  'حزيران (يونيو)',
  'تموز (يوليو)',
  'آب (أغسطس)',
  'أيلول (سبتمبر)',
  'تشرين الأول (أكتوبر)',
  'تشرين الثاني (نوفمبر)',
  'كانون الأول (ديسمبر)',
] as const;

const THREE_CHAR_CODE_REGEX = /^[A-Z][0-9]{2}$/;

export function isValidThreeCharCode(code: string | undefined | null): boolean {
  return Boolean(code && THREE_CHAR_CODE_REGEX.test(code.trim().toUpperCase()));
}

export function generateNextStudentCode(existingStudents: Pick<Student, 'code'>[]): string {
  const used = new Set(
    existingStudents
      .map((s) => (s.code || '').trim().toUpperCase())
      .filter((c) => THREE_CHAR_CODE_REGEX.test(c)),
  );
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let li = 0; li < letters.length; li++) {
    const letter = letters[li];
    for (let num = 1; num <= 99; num++) {
      const candidate = `${letter}${String(num).padStart(2, '0')}`;
      if (!used.has(candidate)) return candidate;
    }
  }
  return 'Z99';
}

export function normalizeStudentCodes(students: Student[]): Student[] {
  const result: Student[] = [];
  for (const stu of students) {
    const normalized = (stu.code || '').trim().toUpperCase();
    if (THREE_CHAR_CODE_REGEX.test(normalized)) {
      result.push({ ...stu, code: normalized });
    } else {
      const nextCode = generateNextStudentCode(result);
      result.push({ ...stu, code: nextCode });
    }
  }
  return result;
}

export function findStudentByScanCode(students: Student[], rawText: string): Student | undefined {
  const trimmed = rawText.trim();
  if (!trimmed) return undefined;
  const withoutPrefix = trimmed.toUpperCase().startsWith('ST:')
    ? trimmed.slice(3).trim()
    : trimmed;
  const upper = withoutPrefix.toUpperCase();

  // First match by 3-character student code (e.g. A01)
  const byCode = students.find((s) => (s.code || '').toUpperCase() === upper);
  if (byCode) return byCode;

  // Fallback match by internal ID or uniId for legacy QR cards
  return students.find(
    (s) => s.id === withoutPrefix || (s.uniId && s.uniId.trim() === withoutPrefix),
  );
}

export function getEffectiveAttendanceDates(
  student: Student,
  doctorId?: string | null,
): string[] {
  if (doctorId && student.doctorAttendance) {
    if (Array.isArray(student.doctorAttendance[doctorId])) {
      return student.doctorAttendance[doctorId];
    }
    return [];
  }
  return student.attendanceDates || [];
}

export function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseLocalDate(str: string): Date | null {
  if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function genId(prefix: string): string {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export function getYearContext(
  appData: AppData,
  archiveId: string | null = null,
  doctorIdOverride?: string | null,
): YearContext | null {
  if (!archiveId) {
    const fallbackLabel =
      appData.settings.startDate && appData.settings.endDate
        ? `${appData.settings.startDate.slice(0, 4)}-${appData.settings.endDate.slice(0, 4)}`
        : '2026-2027';
    return {
      archiveId: null,
      isArchived: false,
      yearLabel: appData.settings.yearLabel || fallbackLabel,
      settings: appData.settings,
      doctors: appData.doctors || [],
      activeDoctorId:
        doctorIdOverride !== undefined ? doctorIdOverride : appData.activeDoctorId || null,
      groups: appData.groups,
      students: appData.students,
      groupSessions: appData.groupSessions,
    };
  }
  const arch = appData.archivedYears.find((a) => a.archiveId === archiveId);
  if (!arch) return null;
  return {
    archiveId: arch.archiveId,
    isArchived: true,
    yearLabel: arch.yearLabel,
    archivedAt: arch.archivedAt,
    settings: arch.settings,
    doctors: arch.doctors || [],
    activeDoctorId: doctorIdOverride !== undefined ? doctorIdOverride : null,
    groups: arch.groups,
    students: arch.students,
    groupSessions: arch.groupSessions,
  };
}

export function countWorkdaysBetween(
  startStr: string,
  endStr: string,
  workDays: number[],
): number {
  const s = parseLocalDate(startStr);
  const e = parseLocalDate(endStr);
  if (!s || !e || s > e || !workDays.length) return 0;
  const set = new Set(workDays);
  let count = 0;
  const cur = new Date(s.getTime());
  let guard = 0;
  while (cur <= e && guard < 1500) {
    if (set.has(cur.getDay())) count++;
    cur.setDate(cur.getDate() + 1);
    guard++;
  }
  return count;
}

export function getAcademicSummary(
  yearCtx: Pick<YearContext, 'settings'>,
  todayOverride?: string,
): AcademicSummary {
  const st = yearCtx.settings;
  const todayStr = todayOverride ?? formatLocalDate(new Date());
  const totalYearDays = countWorkdaysBetween(st.startDate, st.endDate, st.workDays);
  const cutoff = todayStr > st.endDate ? st.endDate : todayStr;
  const elapsedWorkdays =
    todayStr < st.startDate ? 0 : countWorkdaysBetween(st.startDate, cutoff, st.workDays);
  return { totalYearDays, elapsedWorkdays, daysPerWeek: st.workDays.length };
}

export function getGroupRecordingStartDate(
  groupId: string,
  yearCtx: YearContext,
  extraDates: string[] = [],
): string | null {
  const sessionDates = (yearCtx.groupSessions || {})[groupId] || [];
  const studentDates: string[] = [];
  for (const stu of yearCtx.students || []) {
    if (stu.groupId === groupId) {
      studentDates.push(...getEffectiveAttendanceDates(stu, yearCtx.activeDoctorId));
    }
  }
  const allDates = [...sessionDates, ...studentDates, ...extraDates].filter((d) =>
    /^\d{4}-\d{2}-\d{2}$/.test(d),
  );
  if (allDates.length === 0) return null;
  let earliest = allDates[0];
  for (let i = 1; i < allDates.length; i++) {
    if (allDates[i] < earliest) earliest = allDates[i];
  }
  return earliest;
}

export function buildStudentTimeline(
  student: Student,
  yearCtx: YearContext,
  todayOverride?: string,
): StudentTimeline {
  const st = yearCtx.settings;
  const sessionsSet = new Set((yearCtx.groupSessions || {})[student.groupId] || []);
  const effectiveDates = getEffectiveAttendanceDates(student, yearCtx.activeDoctorId);
  const presentSet = new Set(effectiveDates);
  const workDaySet = new Set(st.workDays || []);
  const recordingStartDate = getGroupRecordingStartDate(student.groupId, yearCtx, effectiveDates);

  const todayStr = todayOverride ?? formatLocalDate(new Date());
  let cutoffStr = todayStr < st.endDate ? todayStr : st.endDate;
  if (yearCtx.isArchived && yearCtx.archivedAt && yearCtx.archivedAt < cutoffStr) {
    cutoffStr = yearCtx.archivedAt;
  }

  const startD = parseLocalDate(st.startDate);
  const endD = parseLocalDate(st.endDate);
  const days: TimelineDay[] = [];
  const presentDates: DateEntry[] = [];
  const absentDates: DateEntry[] = [];

  if (startD && endD && startD <= endD) {
    const cur = new Date(startD.getTime());
    let guard = 0;
    while (cur <= endD && guard < 1500) {
      const dStr = formatLocalDate(cur);
      const dow = cur.getDay();
      const isFuture = dStr > cutoffStr;
      const isBeforeRecording = !recordingStartDate || dStr < recordingStartDate;
      const isPresent = presentSet.has(dStr);
      const isScheduled = st.calcMode === 'sessions' ? sessionsSet.has(dStr) : workDaySet.has(dow);

      let status: DayStatus = 'holiday';
      if (isPresent) {
        status = 'present';
        presentDates.push({ date: dStr, dayName: DAY_NAMES_AR[dow] });
      } else if (!isFuture && !isBeforeRecording && isScheduled) {
        status = 'absent';
        absentDates.push({ date: dStr, dayName: DAY_NAMES_AR[dow] });
      } else if (isFuture) {
        status = 'future';
      }

      days.push({
        date: dStr,
        dayName: DAY_NAMES_AR[dow],
        dayNum: cur.getDate(),
        monthKey: dStr.slice(0, 7),
        isScheduled,
        status,
      });
      cur.setDate(cur.getDate() + 1);
      guard++;
    }
  }

  // Include extra manual dates outside term bounds
  const insideSet = new Set(days.map((d) => d.date));
  effectiveDates.forEach((dStr) => {
    if (!insideSet.has(dStr)) {
      const dObj = parseLocalDate(dStr);
      presentDates.push({ date: dStr, dayName: dObj ? DAY_NAMES_AR[dObj.getDay()] : '' });
    }
  });
  presentDates.sort((a, b) => a.date.localeCompare(b.date));

  const weeks: TimelineWeek[] = [];
  for (let i = 0; i < days.length; i += 7) {
    const chunk = days.slice(i, i + 7);
    const wNum = Math.floor(i / 7) + 1;
    const wPres = chunk.filter((d) => d.status === 'present').length;
    const wAbs = chunk.filter((d) => d.status === 'absent').length;
    weeks.push({
      weekNum: wNum,
      label:
        wNum === 1
          ? `الأسبوع الأول (${chunk[0].date} إلى ${chunk[chunk.length - 1].date})`
          : `الأسبوع ${wNum} (${chunk[0].date} إلى ${chunk[chunk.length - 1].date})`,
      days: chunk,
      present: wPres,
      absent: wAbs,
    });
  }

  const months: TimelineMonth[] = [];
  if (startD && endD && startD <= endD) {
    const dayMap = new Map(days.map((d) => [d.date, d]));
    const curM = new Date(startD.getFullYear(), startD.getMonth(), 1);
    const endM = new Date(endD.getFullYear(), endD.getMonth(), 1);
    let mGuard = 0;
    while (curM <= endM && mGuard < 36) {
      const y = curM.getFullYear();
      const m = curM.getMonth();
      const mKey = `${y}-${String(m + 1).padStart(2, '0')}`;
      const daysInM = new Date(y, m + 1, 0).getDate();
      const mDays: TimelineMonth['days'] = [];
      let mPres = 0;
      let mAbs = 0;

      for (let dd = 1; dd <= daysInM; dd++) {
        const dStr = `${mKey}-${String(dd).padStart(2, '0')}`;
        const rec = dayMap.get(dStr);
        if (rec) {
          mDays.push({
            date: rec.date,
            dayNum: rec.dayNum,
            status: rec.status,
            isScheduled: rec.isScheduled,
          });
          if (rec.status === 'present') mPres++;
          else if (rec.status === 'absent') mAbs++;
        } else {
          mDays.push({ date: dStr, dayNum: dd, status: 'out', isScheduled: false });
        }
      }
      const mScheduled = mPres + mAbs;
      const mPct =
        mScheduled > 0 && mPres > 0 ? Number(((mPres / mScheduled) * 100).toFixed(1)) : 0;
      months.push({
        monthKey: mKey,
        monthLabel: `${MONTHS_AR[m]} ${y}`,
        days: mDays,
        present: mPres,
        absent: mAbs,
        scheduled: mScheduled,
        attendancePct: mPct,
      });
      curM.setMonth(curM.getMonth() + 1);
      mGuard++;
    }
  }

  const present = presentDates.length;
  const absent = absentDates.length;
  const denom = present + absent;
  const absencePct = denom > 0 ? Number(((absent / denom) * 100).toFixed(1)) : 0;
  const attendancePct = denom > 0 && present > 0 ? Number(((present / denom) * 100).toFixed(1)) : 0;
  const summary = getAcademicSummary(yearCtx, todayOverride);

  return {
    student,
    yearCtx,
    present,
    absent,
    scheduledSoFar: denom,
    totalYearDays: summary.totalYearDays,
    absencePct,
    attendancePct,
    presentDates,
    absentDates,
    weeks,
    months,
  };
}

export const DEFAULT_ABSENCE_ALERT_THRESHOLD = 10;

export function clampAbsenceThreshold(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_ABSENCE_ALERT_THRESHOLD;
  return Math.min(100, Math.max(1, Math.round(value)));
}

export function isAbsenceExceeded(absencePct: number, threshold: number): boolean {
  const limit = clampAbsenceThreshold(threshold);
  return absencePct > limit;
}

export interface StudentAbsenceAlert {
  student: Student;
  stats: StudentStats;
}

export function getGroupAbsenceAlerts(
  students: Student[],
  yearCtx: YearContext,
  threshold: number,
  todayOverride?: string,
): StudentAbsenceAlert[] {
  const limit = clampAbsenceThreshold(threshold);
  return students
    .map((student) => ({
      student,
      stats: getStudentStats(student, yearCtx, todayOverride),
    }))
    .filter((item) => item.stats.pct > limit)
    .sort((a, b) => b.stats.pct - a.stats.pct);
}

export function getStudentStats(
  student: Student,
  yearCtx: YearContext,
  todayOverride?: string,
): StudentStats {
  const tl = buildStudentTimeline(student, yearCtx, todayOverride);
  return {
    present: tl.present,
    absent: tl.absent,
    scheduledSoFar: tl.scheduledSoFar,
    totalYearDays: tl.totalYearDays,
    pct: tl.absencePct,
    attendancePct: tl.attendancePct,
  };
}

export function csvEscape(val: string | number | undefined | null): string {
  return `"${String(val ?? '').replace(/"/g, '""')}"`;
}

export function generateCSVContent(appData: AppData, groupId: string | null): string {
  const ctx = getYearContext(appData, null);
  if (!ctx) return '';
  const list = groupId ? appData.students.filter((s) => s.groupId === groupId) : appData.students;
  const headers = [
    'الكود',
    'الكلية',
    'القسم',
    'العام الدراسي',
    'الكروب',
    'اسم الطالب',
    'الرقم الجامعي',
    'أيام الدوام المحتسبة',
    'أيام الحضور',
    'أيام الغياب',
    'نسبة الحضور %',
    'نسبة الغياب %',
    'تواريخ الحضور',
  ];
  const lines = [headers.map(csvEscape).join(',')];
  list.forEach((s) => {
    const grp = appData.groups.find((g) => g.id === s.groupId);
    const st = getStudentStats(s, ctx);
    const dates = getEffectiveAttendanceDates(s, ctx.activeDoctorId);
    lines.push(
      [
        s.code,
        appData.settings.collegeName,
        s.department || appData.settings.departmentName,
        appData.settings.yearLabel,
        grp ? grp.name : '',
        s.name,
        s.uniId || '',
        st.scheduledSoFar,
        st.present,
        st.absent,
        `${st.attendancePct}%`,
        `${st.pct}%`,
        dates.join(' | '),
      ]
        .map(csvEscape)
        .join(','),
    );
  });
  return '\uFEFF' + lines.join('\n');
}
