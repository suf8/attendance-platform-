import type { AppData, CloudWorkspaceEntry } from '../types/attendance';
import { getDefaultAppData } from './storage';

export type CloudSyncDecision = 'none' | 'push_local' | 'restore_cloud' | 'ask_conflict';

export type PostLoginAction =
  | {
      mode: 'prompt_choice';
      workspaces: CloudWorkspaceEntry[];
      hasLocalData: boolean;
    }
  | {
      mode: 'continue_session';
      workspaceId: string;
    }
  | {
      mode: 'push_local';
      workspaceId: string;
    }
  | {
      mode: 'setup_first';
      workspaceId: string;
    };

export interface WorkspaceSummary {
  workspaceId: string;
  collegeName: string;
  departmentName: string;
  yearLabel: string;
  subjects: Array<{ name: string; subject: string; department?: string }>;
  groupsCount: number;
  studentsCount: number;
  archivedYearsCount: number;
}

export function hasSubstantialLocalData(data: AppData): boolean {
  if (!data.settings.initialized) return false;
  return (
    data.students.length > 0 ||
    data.groups.length > 0 ||
    data.archivedYears.length > 0 ||
    (data.doctors || []).length > 0
  );
}

export function resolveLocalBaseForCloudUser(params: {
  userUid: string;
  lastCloudUid: string | null;
  activeLocalData: AppData;
  accountLocalData: AppData | null;
}): AppData {
  const { userUid, lastCloudUid, activeLocalData, accountLocalData } = params;
  if (lastCloudUid === userUid) {
    return activeLocalData;
  }
  if (lastCloudUid !== null && lastCloudUid !== userUid) {
    return accountLocalData || getDefaultAppData();
  }
  return accountLocalData || activeLocalData;
}

export function decideCloudSyncAction(
  localData: AppData,
  cloudData: AppData | null,
): CloudSyncDecision {
  const cloudInitialized = Boolean(cloudData && cloudData.settings?.initialized);
  const localHasData = hasSubstantialLocalData(localData);

  if (!cloudInitialized) {
    return localData.settings.initialized ? 'push_local' : 'none';
  }

  if (!localData.settings.initialized || !localHasData) {
    return 'restore_cloud';
  }

  return 'ask_conflict';
}

export function decidePostLoginAction(params: {
  isFreshSignInOrSwitch: boolean;
  cloudWorkspaces: CloudWorkspaceEntry[];
  localData: AppData;
  preferredWorkspaceId?: string | null;
}): PostLoginAction {
  const { isFreshSignInOrSwitch, cloudWorkspaces, localData, preferredWorkspaceId } = params;
  const fallbackWsId = preferredWorkspaceId || cloudWorkspaces[0]?.workspaceId || 'main';

  if (isFreshSignInOrSwitch) {
    if (cloudWorkspaces.length > 0) {
      return {
        mode: 'prompt_choice',
        workspaces: cloudWorkspaces,
        hasLocalData: hasSubstantialLocalData(localData),
      };
    }
    if (localData.settings.initialized) {
      return { mode: 'push_local', workspaceId: fallbackWsId };
    }
    return { mode: 'setup_first', workspaceId: fallbackWsId };
  }

  return {
    mode: 'continue_session',
    workspaceId: fallbackWsId,
  };
}

export function summarizeCloudWorkspace(entry: CloudWorkspaceEntry): WorkspaceSummary {
  const { workspaceId, data } = entry;
  return {
    workspaceId,
    collegeName: data.settings.collegeName || 'كلية غير مسماة',
    departmentName: data.settings.departmentName || 'قسم غير مسمى',
    yearLabel: data.settings.yearLabel || '',
    subjects: (data.doctors || []).map((d) => ({
      name: d.name,
      subject: d.subject,
      department: d.department,
    })),
    groupsCount: data.groups.length,
    studentsCount: data.students.length,
    archivedYearsCount: data.archivedYears.length,
  };
}

