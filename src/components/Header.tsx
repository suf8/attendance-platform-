import React from 'react';
import { QrCode, Users, Settings, Sun, Moon, Cloud, ShieldCheck } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AcademicSettings, ActiveTab, ThemeMode } from '../types/attendance';

interface HeaderProps {
  settings: AcademicSettings;
  activeTab: ActiveTab;
  theme: ThemeMode;
  cloudUser: User | null;
  isAdmin: boolean;
  showNav: boolean;
  onSwitchTab: (tab: ActiveTab) => void;
  onToggleTheme: () => void;
  onOpenCloudOrSettings: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  settings,
  activeTab,
  theme,
  cloudUser,
  isAdmin,
  showNav,
  onSwitchTab,
  onToggleTheme,
  onOpenCloudOrSettings,
}) => {
  const brandTitle = settings.initialized
    ? `${settings.collegeName} — ${settings.departmentName}`
    : 'نظام حضور وغياب طلاب الجامعة';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3 md:flex-nowrap md:gap-6">
        <div className="min-w-0 flex-1 md:flex-initial">
          <span className="block truncate text-base font-bold text-slate-900 md:text-lg dark:text-slate-100">
            {brandTitle}
          </span>
        </div>

        {settings.initialized && (
          <nav
            className="order-last flex w-full flex-wrap items-center justify-center gap-1.5 border-t border-slate-100 pt-2.5 md:order-none md:w-auto md:flex-nowrap md:gap-3 md:border-t-0 md:pt-0 dark:border-slate-800"
            aria-label="التنقل الرئيسي"
          >
            <button
              type="button"
              onClick={() => onSwitchTab('scanner')}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors md:text-sm ${
                showNav && activeTab === 'scanner'
                  ? 'bg-blue-800 text-white dark:bg-blue-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              <span>مسح QR</span>
            </button>
            <button
              type="button"
              onClick={() => onSwitchTab('groups')}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors md:text-sm ${
                showNav && activeTab === 'groups'
                  ? 'bg-blue-800 text-white dark:bg-blue-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              <span>الكروبات والطلاب</span>
            </button>
            <button
              type="button"
              onClick={() => onSwitchTab('settings')}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors md:text-sm ${
                showNav && activeTab === 'settings'
                  ? 'bg-blue-800 text-white dark:bg-blue-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
              <span>الأرشيف والحساب</span>
            </button>
          </nav>
        )}

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:px-3 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
                <span className="hidden sm:inline">نهاري</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4 text-slate-700" aria-hidden="true" />
                <span className="hidden sm:inline">ليلي</span>
              </>
            )}
          </button>

          {(settings.initialized || isAdmin) && (
            <button
              type="button"
              onClick={onOpenCloudOrSettings}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 sm:px-3 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              {isAdmin ? (
                <ShieldCheck className="h-4 w-4 text-violet-700 dark:text-violet-400" aria-hidden="true" />
              ) : (
                <Cloud className="h-4 w-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />
              )}
              <span>
                {cloudUser
                  ? !cloudUser.emailVerified
                    ? 'تفعيل البريد'
                    : isAdmin
                      ? 'Admin · متزامن'
                      : 'متزامن سحابياً'
                  : 'دخول بالحساب'}
              </span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
