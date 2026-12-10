import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStudentTimeline,
  clampAbsenceThreshold,
  countWorkdaysBetween,
  csvEscape,
  findStudentByScanCode,
  formatLocalDate,
  generateCSVContent,
  generateNextStudentCode,
  getAcademicSummary,
  getGroupAbsenceAlerts,
  getStudentStats,
  getYearContext,
  isAbsenceExceeded,
  isValidThreeCharCode,
  normalizeStudentCodes,
  parseLocalDate,
} from './dateAndStats';
import type { AppData } from '../types/attendance';

function makeTestAppData(): AppData {
  return {
    settings: {
      initialized: true,
      yearLabel: '2026-2027',
      collegeName: 'كلية الهندسة',
      departmentName: 'علوم الحاسوب',
      startDate: '2026-10-01', // Thursday (day 4)
      endDate: '2026-10-14',   // Wednesday (day 3)
      workDays: [0, 1, 2, 3, 4], // Sun..Thu
      calcMode: 'calendar',
    },
    doctors: [
      { id: 'doc1', name: 'د. علي حسن', subject: 'هياكل البيانات' },
      { id: 'doc2', name: 'د. سارة كريم', subject: 'قواعد البيانات' },
    ],
    activeDoctorId: 'doc1',
    groups: [{ id: 'g1', name: 'كروب A' }],
    students: [
      {
        id: 's1',
        code: 'A01',
        name: 'أحمد محمد',
        uniId: '2026001',
        groupId: 'g1',
        attendanceDates: ['2026-10-01', '2026-10-04', '2026-10-05'],
        doctorAttendance: {
          doc1: ['2026-10-01', '2026-10-04', '2026-10-05'],
          doc2: ['2026-10-01'],
        },
      },
    ],
    groupSessions: {
      g1: ['2026-10-01', '2026-10-04', '2026-10-05', '2026-10-06'],
    },
    archivedYears: [],
    offlineQueue: [],
  };
}

test('3-character student code generation, validation, and scan lookup', () => {
  assert.equal(isValidThreeCharCode('A01'), true);
  assert.equal(isValidThreeCharCode('Z99'), true);
  assert.equal(isValidThreeCharCode('AB1'), false);
  assert.equal(isValidThreeCharCode('A100'), false);

  const next = generateNextStudentCode([{ code: 'A01' }, { code: 'A02' }]);
  assert.equal(next, 'A03');

  // Rolls over from A99 to B01
  const aList = Array.from({ length: 99 }, (_, i) => ({
    code: `A${String(i + 1).padStart(2, '0')}`,
  }));
  assert.equal(generateNextStudentCode(aList), 'B01');

  const normalized = normalizeStudentCodes([
    { id: 's1', code: '', name: 'A', uniId: '', groupId: 'g1', attendanceDates: [] },
    { id: 's2', code: 'b12', name: 'B', uniId: '', groupId: 'g1', attendanceDates: [] },
  ]);
  assert.equal(normalized[0].code, 'A01');
  assert.equal(normalized[1].code, 'B12');

  const data = makeTestAppData();
  assert.equal(findStudentByScanCode(data.students, 'A01')?.id, 's1');
  assert.equal(findStudentByScanCode(data.students, 'a01')?.id, 's1');
  assert.equal(findStudentByScanCode(data.students, 'ST:A01')?.id, 's1');
  assert.equal(findStudentByScanCode(data.students, 'ST:s1')?.id, 's1');
});

test('formatLocalDate and parseLocalDate roundtrip accurately', () => {
  const d = parseLocalDate('2026-11-29');
  assert.ok(d);
  assert.equal(formatLocalDate(d), '2026-11-29');
  assert.equal(parseLocalDate('invalid'), null);
});

test('countWorkdaysBetween counts Sunday-Thursday accurately', () => {
  const count = countWorkdaysBetween('2026-10-01', '2026-10-07', [0, 1, 2, 3, 4]);
  assert.equal(count, 5);
});

test('buildStudentTimeline respects activeDoctorId attendance and calculates Week 1', () => {
  const data = makeTestAppData();
  const ctxDoc1 = getYearContext(data, null, 'doc1');
  assert.ok(ctxDoc1);
  const tl1 = buildStudentTimeline(data.students[0], ctxDoc1, '2026-10-08');
  assert.equal(tl1.present, 3);
  assert.equal(tl1.absent, 3);
  assert.equal(tl1.absencePct, 50);
  assert.equal(tl1.attendancePct, 50);
  assert.equal(tl1.weeks[0].weekNum, 1);

  const ctxDoc2 = getYearContext(data, null, 'doc2');
  assert.ok(ctxDoc2);
  const tl2 = buildStudentTimeline(data.students[0], ctxDoc2, '2026-10-08');
  assert.equal(tl2.present, 1);
  assert.equal(tl2.absent, 5);
  assert.equal(tl2.attendancePct, 16.7);
});

test('attendancePct is 0% (never automatically 100%) when student has 0 attended days or unscheduled months', () => {
  const data = makeTestAppData();
  data.settings.calcMode = 'sessions';
  data.groupSessions = {};
  data.students[0].attendanceDates = [];
  data.students[0].doctorAttendance = { doc1: [] };

  const ctx = getYearContext(data, null, 'doc1');
  assert.ok(ctx);
  const tl = buildStudentTimeline(data.students[0], ctx, '2026-10-08');
  assert.equal(tl.present, 0);
  assert.equal(tl.scheduledSoFar, 0);
  assert.equal(tl.attendancePct, 0);
  assert.equal(tl.months[0].attendancePct, 0);

  const stats = getStudentStats(data.students[0], ctx, '2026-10-08');
  assert.equal(stats.attendancePct, 0);
});

test('buildStudentTimeline respects sessions calculation mode', () => {
  const data = makeTestAppData();
  data.settings.calcMode = 'sessions';
  const ctx = getYearContext(data, null);
  assert.ok(ctx);

  const tl = buildStudentTimeline(data.students[0], ctx, '2026-10-14');
  assert.equal(tl.present, 3);
  assert.equal(tl.absent, 1);
  assert.equal(tl.absentDates[0].date, '2026-10-06');
  assert.equal(tl.absencePct, 25);
  assert.equal(tl.attendancePct, 75);
});

test('archived year context clamps cutoff to archivedAt date', () => {
  const data = makeTestAppData();
  data.archivedYears.push({
    archiveId: 'arch_1',
    yearLabel: '2025-2026',
    archivedAt: '2026-10-06',
    settings: data.settings,
    groups: data.groups,
    students: data.students,
    groupSessions: data.groupSessions,
  });

  const ctx = getYearContext(data, 'arch_1');
  assert.ok(ctx);
  const tl = buildStudentTimeline(ctx.students[0], ctx, '2026-12-01');
  assert.equal(tl.present, 3);
  assert.equal(tl.absent, 1);
});

test('getAcademicSummary and CSV generation include 3-char code and BOM', () => {
  const data = makeTestAppData();
  const sum = getAcademicSummary({ settings: data.settings }, '2026-10-08');
  assert.equal(sum.totalYearDays, 10);
  assert.equal(sum.elapsedWorkdays, 6);
  assert.equal(sum.daysPerWeek, 5);

  assert.equal(csvEscape('a"b'), '"a""b"');
  const csv = generateCSVContent(data, 'g1');
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('A01'));
  assert.ok(csv.includes('أحمد محمد'));
});

test('absence alert threshold and getGroupAbsenceAlerts identify and sort exceeded students', () => {
  assert.equal(clampAbsenceThreshold(Number.NaN), 10);
  assert.equal(clampAbsenceThreshold(0), 1);
  assert.equal(clampAbsenceThreshold(120), 100);
  assert.equal(clampAbsenceThreshold(15.4), 15);

  assert.equal(isAbsenceExceeded(10, 10), false);
  assert.equal(isAbsenceExceeded(10.1, 10), true);

  const data = makeTestAppData();
  data.students.push({
    id: 's2',
    code: 'A02',
    name: 'زهراء كريم',
    uniId: '2026002',
    groupId: 'g1',
    attendanceDates: ['2026-10-01'],
    doctorAttendance: { doc1: ['2026-10-01'] }, // 1/6 present => 83.3% absent
  });

  const ctx = getYearContext(data, null, 'doc1');
  assert.ok(ctx);

  // s1 has 50% absence, s2 has 83.3% absence
  const alerts10 = getGroupAbsenceAlerts(data.students, ctx, 10, '2026-10-08');
  assert.equal(alerts10.length, 2);
  assert.equal(alerts10[0].student.id, 's2');
  assert.equal(alerts10[1].student.id, 's1');

  const alerts60 = getGroupAbsenceAlerts(data.students, ctx, 60, '2026-10-08');
  assert.equal(alerts60.length, 1);
  assert.equal(alerts60[0].student.id, 's2');

  const alerts90 = getGroupAbsenceAlerts(data.students, ctx, 90, '2026-10-08');
  assert.equal(alerts90.length, 0);
});

test('newly added students before recording starts stay normal (0% absence, no alerts) even in calendar mode', () => {
  const data = makeTestAppData();
  data.settings.calcMode = 'calendar';
  data.groupSessions = {};
  data.students = [
    {
      id: 'new1',
      code: 'A01',
      name: 'طالب جديد 1',
      uniId: '',
      groupId: 'g1',
      attendanceDates: [],
      doctorAttendance: { doc1: [] },
    },
    {
      id: 'new2',
      code: 'A02',
      name: 'طالب جديد 2',
      uniId: '',
      groupId: 'g1',
      attendanceDates: [],
      doctorAttendance: { doc1: [] },
    },
  ];

  const ctx = getYearContext(data, null, 'doc1');
  assert.ok(ctx);

  const st1 = getStudentStats(data.students[0], ctx, '2026-10-14');
  assert.equal(st1.present, 0);
  assert.equal(st1.absent, 0);
  assert.equal(st1.scheduledSoFar, 0);
  assert.equal(st1.pct, 0);
  assert.equal(getGroupAbsenceAlerts(data.students, ctx, 10, '2026-10-14').length, 0);
});

test('absences count strictly from group recording start date and trigger >10% alerts only after recording starts', () => {
  const data = makeTestAppData();
  data.settings.calcMode = 'calendar';
  // Term started 2026-10-01, but doctor started recording on 2026-10-12 (Mon..Wed = 3 workdays by 2026-10-14)
  data.groupSessions = { g1: ['2026-10-12'] };
  data.students = [
    {
      id: 's_ok',
      code: 'A01',
      name: 'طالب ملتزم',
      uniId: '',
      groupId: 'g1',
      attendanceDates: ['2026-10-12', '2026-10-13', '2026-10-14'],
      doctorAttendance: { doc1: ['2026-10-12', '2026-10-13', '2026-10-14'] },
    },
    {
      id: 's_late',
      code: 'A02',
      name: 'طالب غائب',
      uniId: '',
      groupId: 'g1',
      attendanceDates: ['2026-10-12', '2026-10-13'], // missed 1 of 3 days since recording started => 33.3% > 10%
      doctorAttendance: { doc1: ['2026-10-12', '2026-10-13'] },
    },
  ];

  const ctx = getYearContext(data, null, 'doc1');
  assert.ok(ctx);

  const stOk = getStudentStats(data.students[0], ctx, '2026-10-14');
  assert.equal(stOk.present, 3);
  assert.equal(stOk.absent, 0);
  assert.equal(stOk.pct, 0);

  const stLate = getStudentStats(data.students[1], ctx, '2026-10-14');
  assert.equal(stLate.present, 2);
  assert.equal(stLate.absent, 1);
  assert.equal(stLate.pct, 33.3);

  const alerts = getGroupAbsenceAlerts(data.students, ctx, 10, '2026-10-14');
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].student.id, 's_late');
});

