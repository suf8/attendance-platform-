import type { AppData, ThemeMode } from '../types/attendance';
import { formatLocalDate, normalizeStudentCodes } from './dateAndStats';

export const STORAGE_KEY = 'univ_qr_attendance_v1';
export const LAST_CLOUD_UID_KEY = 'univ_qr_last_cloud_uid_v1';
export const THEME_STORAGE_KEY = 'univ_qr_theme_v1';
export const PREFERRED_CLOUD_EMAIL_KEY = 'univ_qr_preferred_cloud_email_v1';

export function getAccountStorageKey(uid: string): string {
  return `${STORAGE_KEY}_uid_${uid}`;
}

export function getAccountWorkspaceIdKey(uid: string): string {
  return `${STORAGE_KEY}_wsid_${uid}`;
}

export function loadAccountActiveWorkspaceId(uid: string): string | null {
  try {
    return localStorage.getItem(getAccountWorkspaceIdKey(uid)) || null;
  } catch {
    return null;
  }
}

export function saveAccountActiveWorkspaceId(uid: string, workspaceId: string | null): void {
  try {
    if (workspaceId) {
      localStorage.setItem(getAccountWorkspaceIdKey(uid), workspaceId);
    } else {
      localStorage.removeItem(getAccountWorkspaceIdKey(uid));
    }
  } catch {
    // ignore
  }
}

export function generateWorkspaceId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `ws_${Date.now()}_${rand}`;
}

export function loadLastCloudUid(): string | null {
  try {
    return localStorage.getItem(LAST_CLOUD_UID_KEY) || null;
  } catch {
    return null;
  }
}

export function saveLastCloudUid(uid: string | null): void {
  try {
    if (uid) {
      localStorage.setItem(LAST_CLOUD_UID_KEY, uid);
    } else {
      localStorage.removeItem(LAST_CLOUD_UID_KEY);
    }
  } catch {
    // ignore
  }
}

export function loadAccountLocalData(uid: string): AppData | null {
  try {
    const raw = localStorage.getItem(getAccountStorageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppData>;
    return migrateAppData(parsed);
  } catch {
    return null;
  }
}

export function saveAccountLocalData(uid: string, data: AppData): void {
  try {
    localStorage.setItem(getAccountStorageKey(uid), JSON.stringify(data));
  } catch {
    // ignore
  }
}

export function clearActiveLocalWorkspace(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LAST_CLOUD_UID_KEY);
  } catch {
    // ignore
  }
}

export function loadPreferredCloudEmail(): string {
  try {
    return localStorage.getItem(PREFERRED_CLOUD_EMAIL_KEY) || '';
  } catch {
    return '';
  }
}

export function savePreferredCloudEmail(email: string): void {
  try {
    const clean = email.trim();
    if (clean) {
      localStorage.setItem(PREFERRED_CLOUD_EMAIL_KEY, clean);
    } else {
      localStorage.removeItem(PREFERRED_CLOUD_EMAIL_KEY);
    }
  } catch {
    // ignore
  }
}

export function loadTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore
  }
}

export function getDefaultAppData(): AppData {
  const now = new Date();
  const end = new Date(now.getTime());
  end.setMonth(end.getMonth() + 8);
  return {
    settings: {
      initialized: false,
      yearLabel: '2026-2027',
      collegeName: '',
      departmentName: '',
      startDate: formatLocalDate(now),
      endDate: formatLocalDate(end),
      workDays: [0, 1, 2, 3, 4],
      calcMode: 'calendar',
      absenceThreshold: 10,
    },
    doctors: [],
    activeDoctorId: null,
    groups: [],
    students: [],
    groupSessions: {},
    archivedYears: [],
    offlineQueue: [],
  };
}

export function migrateAppData(rawParsed: Partial<AppData>): AppData {
  const defaults = getDefaultAppData();
  const doctors = Array.isArray(rawParsed.doctors) ? rawParsed.doctors : [];
  let activeDoctorId = rawParsed.activeDoctorId ?? null;
  if (!activeDoctorId && doctors.length > 0) {
    activeDoctorId = doctors[0].id;
  }

  const rawStudents = Array.isArray(rawParsed.students) ? rawParsed.students : [];
  const students = normalizeStudentCodes(rawStudents).map((stu) => {
    if (activeDoctorId && !stu.doctorAttendance && stu.attendanceDates?.length) {
      return {
        ...stu,
        doctorAttendance: { [activeDoctorId]: [...stu.attendanceDates] },
      };
    }
    return stu;
  });

  const merged: AppData = {
    ...defaults,
    ...rawParsed,
    settings: {
      ...defaults.settings,
      ...(rawParsed.settings || {}),
    },
    doctors,
    activeDoctorId,
    groups: Array.isArray(rawParsed.groups) ? rawParsed.groups : [],
    students,
    groupSessions: rawParsed.groupSessions || {},
    archivedYears: Array.isArray(rawParsed.archivedYears)
      ? rawParsed.archivedYears.map((arch) => ({
          ...arch,
          students: normalizeStudentCodes(arch.students || []),
        }))
      : [],
    offlineQueue: Array.isArray(rawParsed.offlineQueue) ? rawParsed.offlineQueue : [],
  };

  if (!merged.settings.yearLabel && merged.settings.startDate && merged.settings.endDate) {
    merged.settings.yearLabel = `${merged.settings.startDate.slice(0, 4)}-${merged.settings.endDate.slice(0, 4)}`;
  }

  return merged;
}

export function loadAppData(): AppData {
  const defaults = getDefaultAppData();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AppData>;
    return migrateAppData(parsed);
  } catch {
    return defaults;
  }
}

export function saveAppData(data: AppData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export function createDemoAppData(): AppData {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const end = new Date(today.getFullYear(), today.getMonth() + 6, 28);
  const startStr = formatLocalDate(start);
  const endStr = formatLocalDate(end);

  const workDays = [0, 1, 2, 3, 4];
  const pastWorkdays: string[] = [];
  const cur = new Date(start.getTime());
  while (cur <= today) {
    if (workDays.includes(cur.getDay())) {
      pastWorkdays.push(formatLocalDate(cur));
    }
    cur.setDate(cur.getDate() + 1);
  }

  const doc1 = 'doc_demo_1';
  const doc2 = 'doc_demo_2';
  const grpA = 'grp_demo_a';
  const grpB = 'grp_demo_b';

  const presentMost = pastWorkdays.filter((_, idx) => idx % 7 !== 3);
  const presentSome = pastWorkdays.filter((_, idx) => idx % 3 !== 1);
  const presentPerfect = [...pastWorkdays];
  const presentAlt = pastWorkdays.filter((_, idx) => idx % 2 === 0);

  return {
    settings: {
      initialized: true,
      yearLabel: `${start.getFullYear()}-${end.getFullYear()}`,
      collegeName: 'كلية الهندسة',
      departmentName: 'علوم الحاسوب',
      startDate: startStr,
      endDate: endStr,
      workDays,
      calcMode: 'calendar',
      absenceThreshold: 10,
    },
    doctors: [
      {
        id: doc1,
        name: 'د. علي حسن الموسوي',
        subject: 'هياكل البيانات',
        department: 'علوم الحاسوب',
      },
      {
        id: doc2,
        name: 'د. سارة كريم جاسم',
        subject: 'قواعد البيانات',
        department: 'علوم الحاسوب',
      },
    ],
    activeDoctorId: doc1,
    groups: [
      { id: grpA, name: 'كروب A - صباحي' },
      { id: grpB, name: 'كروب B - مسائي' },
    ],
    students: [
      {
        id: 'demo_stu_1',
        code: 'A01',
        name: 'أحمد محمد علي',
        uniId: '2026101',
        groupId: grpA,
        department: 'علوم الحاسوب',
        stage: 'المرحلة الثانية',
        phone: '07701234567',
        email: 'ahmed.m@univ.edu.iq',
        notes: 'طالب منتظم في المختبرات',
        attendanceDates: presentMost,
        doctorAttendance: {
          [doc1]: presentMost,
          [doc2]: presentAlt,
        },
      },
      {
        id: 'demo_stu_2',
        code: 'A02',
        name: 'زهراء حسن كريم',
        uniId: '2026102',
        groupId: grpA,
        department: 'علوم الحاسوب',
        stage: 'المرحلة الثانية',
        phone: '07801112233',
        email: 'zahraa.h@univ.edu.iq',
        notes: '',
        attendanceDates: presentPerfect,
        doctorAttendance: {
          [doc1]: presentPerfect,
          [doc2]: presentMost,
        },
      },
      {
        id: 'demo_stu_3',
        code: 'A03',
        name: 'مصطفى علاء جاسم',
        uniId: '2026103',
        groupId: grpA,
        department: 'علوم الحاسوب',
        stage: 'المرحلة الثانية',
        phone: '',
        email: '',
        notes: '',
        attendanceDates: presentSome,
        doctorAttendance: {
          [doc1]: presentSome,
          [doc2]: presentSome,
        },
      },
      {
        id: 'demo_stu_4',
        code: 'A04',
        name: 'مريم صالح مهدي',
        uniId: '2026201',
        groupId: grpB,
        department: 'هندسة البرمجيات',
        stage: 'المرحلة الثانية',
        phone: '',
        email: '',
        notes: '',
        attendanceDates: presentMost,
        doctorAttendance: {
          [doc1]: presentMost,
          [doc2]: presentPerfect,
        },
      },
    ],
    groupSessions: {
      [grpA]: pastWorkdays,
      [grpB]: pastWorkdays,
    },
    archivedYears: [],
    offlineQueue: [],
  };
}
