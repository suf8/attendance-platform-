export type CalcMode = 'calendar' | 'sessions';
export type ThemeMode = 'light' | 'dark';
export type UserRole = 'user' | 'doctor' | 'admin';

export interface AcademicSettings {
  initialized: boolean;
  yearLabel: string;
  collegeName: string;
  departmentName: string;
  startDate: string;
  endDate: string;
  workDays: number[];
  calcMode: CalcMode;
  absenceThreshold?: number;
}

export interface DoctorSubject {
  id: string;
  name: string;
  subject: string;
  department?: string;
}

export interface Group {
  id: string;
  name: string;
}

export interface Student {
  id: string;
  code: string; // 3-char code: 1 uppercase English letter + 2 digits, e.g. A01
  name: string;
  uniId: string;
  groupId: string;
  department?: string;
  stage?: string;
  phone?: string;
  email?: string;
  notes?: string;
  attendanceDates: string[];
  doctorAttendance?: Record<string, string[]>;
}

export interface ArchivedYear {
  archiveId: string;
  yearLabel: string;
  archivedAt: string;
  settings: AcademicSettings;
  doctors?: DoctorSubject[];
  groups: Group[];
  students: Student[];
  groupSessions: Record<string, string[]>;
}

export interface OfflineScanRecord {
  id: string;
  studentId: string;
  studentCode: string;
  doctorId: string | null;
  date: string;
  source: 'bluetooth-hid' | 'bluetooth-ble' | 'camera' | 'manual';
  timestamp: string;
}

export interface AppData {
  settings: AcademicSettings;
  doctors: DoctorSubject[];
  activeDoctorId: string | null;
  groups: Group[];
  students: Student[];
  groupSessions: Record<string, string[]>;
  archivedYears: ArchivedYear[];
  offlineQueue?: OfflineScanRecord[];
}

export interface YearContext {
  archiveId: string | null;
  isArchived: boolean;
  yearLabel: string;
  archivedAt?: string;
  settings: AcademicSettings;
  doctors: DoctorSubject[];
  activeDoctorId?: string | null;
  groups: Group[];
  students: Student[];
  groupSessions: Record<string, string[]>;
}

export type DayStatus = 'present' | 'absent' | 'holiday' | 'future' | 'out';

export interface TimelineDay {
  date: string;
  dayName: string;
  dayNum: number;
  monthKey: string;
  isScheduled: boolean;
  status: DayStatus;
}

export interface TimelineWeek {
  weekNum: number;
  label: string;
  days: TimelineDay[];
  present: number;
  absent: number;
}

export interface TimelineMonth {
  monthKey: string;
  monthLabel: string;
  days: Array<{
    date: string;
    dayNum: number;
    status: DayStatus;
    isScheduled: boolean;
  }>;
  present: number;
  absent: number;
  scheduled: number;
  attendancePct: number;
}

export interface DateEntry {
  date: string;
  dayName: string;
}

export interface StudentTimeline {
  student: Student;
  yearCtx: YearContext;
  present: number;
  absent: number;
  scheduledSoFar: number;
  totalYearDays: number;
  absencePct: number;
  attendancePct: number;
  presentDates: DateEntry[];
  absentDates: DateEntry[];
  weeks: TimelineWeek[];
  months: TimelineMonth[];
}

export interface StudentStats {
  present: number;
  absent: number;
  scheduledSoFar: number;
  totalYearDays: number;
  pct: number;
  attendancePct: number;
}

export interface AcademicSummary {
  totalYearDays: number;
  elapsedWorkdays: number;
  daysPerWeek: number;
}

export type ActiveTab = 'scanner' | 'groups' | 'settings';

export interface AdminUserRecord {
  uid: string;
  email: string;
  displayName?: string;
  createdAt?: unknown;
}

export interface AllowedDoctorRecord {
  emailHash: string;
  email: string;
  doctorName?: string;
  addedByUid: string;
  createdAt?: unknown;
}

export interface CloudWorkspaceEntry {
  workspaceId: string;
  data: AppData;
  updatedAtMs: number;
}

