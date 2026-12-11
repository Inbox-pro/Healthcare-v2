import React, { useState, useEffect, useRef, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useHMS } from '../../context/HMSContext';
import { useClickOutside } from '../../hooks/useClickOutside';
import { LanguageSelector } from '../common/LanguageSelector';
import { tRole, tModule } from '../../i18n';
import {
  Menu,
  Search,
  Plus,
  Bell,
  Sun,
  Moon,
  Shield,
  ChevronDown,
  CheckCircle2,
  Calendar,
  UserPlus,
  FileText,
  Pill,
  FlaskConical,
  BedSingle,
  AlertTriangle,
  Info,
  LogOut,
  Lock,
  KeyRound,
} from 'lucide-react';
import { lazyWithRetry } from '../../utils/lazyWithRetry';

// Fetched the first time the dialog opens, not with every page load.
const ChangePasswordModal = lazyWithRetry(() =>
  import('../auth/ChangePasswordModal').then((m) => ({ default: m.ChangePasswordModal })),
);

interface TopbarProps {
  onToggleMobileSidebar: () => void;
  onToggleDesktopSidebar: () => void;
  isSidebarCollapsed?: boolean;
  isMobileSidebarOpen?: boolean;
  onOpenSearch: () => void;
  onOpenRoleSwitcher: () => void;
  onQuickAction: (action: string) => void;
  isDark?: boolean;
  onToggleTheme?: () => void;
  activeModuleName?: string;
  activeModule?: string;
}

export const Topbar: React.FC<TopbarProps> = ({
  onToggleMobileSidebar,
  onToggleDesktopSidebar,
  isSidebarCollapsed = false,
  isMobileSidebarOpen = false,
  onOpenSearch,
  onOpenRoleSwitcher,
  onQuickAction,
  isDark = false,
  onToggleTheme = () => {},
  activeModuleName,
  activeModule,
}) => {
  const { t } = useTranslation();
  const rawModuleName = activeModuleName || activeModule || 'Dashboard';
  const currentModuleName = tModule(rawModuleName);
  const { currentUser, logout, lockSession, canCreatePatient, isRoleAllowed } = useAuth();
  const { notifications, markNotificationsAsRead } = useHMS();
  const isPatient = currentUser?.role === 'patient';
  const hasAnyQuickAction =
    (canCreatePatient() && isRoleAllowed('patients')) ||
    isRoleAllowed('appointments') ||
    isRoleAllowed('billing') ||
    isRoleAllowed('consultation') ||
    isRoleAllowed('lab') ||
    isRoleAllowed('ipd');

  const [showQuickActions, setShowQuickActions] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);

  // Smooth scroll elevation state
  const [isScrolled, setIsScrolled] = useState(false);
  const isScrolledRef = useRef(false);

  const quickActionBtnRef = useRef<HTMLButtonElement>(null);
  const notificationsBtnRef = useRef<HTMLButtonElement>(null);
  const userMenuBtnRef = useRef<HTMLButtonElement>(null);

  const quickActionsPanelRef = useClickOutside({
    enabled: showQuickActions,
    onClose: () => setShowQuickActions(false),
    triggerRef: quickActionBtnRef,
    closeOnEscape: true,
  });

  const notificationsPanelRef = useClickOutside({
    enabled: showNotifications,
    onClose: () => setShowNotifications(false),
    triggerRef: notificationsBtnRef,
    closeOnEscape: true,
  });

  const userMenuPanelRef = useClickOutside({
    enabled: showUserMenu,
    onClose: () => setShowUserMenu(false),
    triggerRef: userMenuBtnRef,
    closeOnEscape: true,
  });

  // Passive, throttled scroll listener for visual elevation & compacting
  useEffect(() => {
    let ticking = false;

    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const currentScrollY =
            window.scrollY ||
            document.documentElement.scrollTop ||
            document.body.scrollTop ||
            0;

          const wasScrolled = isScrolledRef.current;
          // 20px threshold to activate, 10px hysteresis to return to resting state
          const shouldBeScrolled = wasScrolled
            ? currentScrollY > 10
            : currentScrollY > 20;

          if (wasScrolled !== shouldBeScrolled) {
            isScrolledRef.current = shouldBeScrolled;
            setIsScrolled(shouldBeScrolled);
          }
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll(); // Initial check

    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <header
      id="app-topbar"
      className={`sticky top-0 z-30 w-full flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 transition-[height,background-color,border-color,box-shadow,backdrop-filter] duration-200 ease-in-out motion-reduce:transition-none ${
        isScrolled
          ? 'h-14 bg-white/90 dark:bg-slate-900/90 backdrop-blur-lg border-b border-slate-200/80 dark:border-slate-700/80 shadow-md shadow-slate-900/5 dark:shadow-slate-950/40'
          : 'h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 shadow-none'
      }`}
    >
      {/* Left: Sidebar Toggle Controls & Page Title */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {/* Desktop Sidebar Toggle (Visible when desktop sidebar is collapsed) */}
        {isSidebarCollapsed && (
          <button
            onClick={onToggleDesktopSidebar}
            id="topbar-desktop-sidebar-toggle"
            className="hidden lg:flex p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Expand Sidebar"
            aria-label="Expand Sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        {/* Mobile Sidebar Hamburger Toggle */}
        <button
          onClick={onToggleMobileSidebar}
          id="topbar-mobile-sidebar-toggle"
          aria-expanded={isMobileSidebarOpen}
          aria-controls="app-sidebar"
          className="flex lg:hidden p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus:ring-2 focus:ring-sky-500"
          title="Toggle Navigation Menu"
          aria-label="Toggle Navigation Menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Page / Module Title Breadcrumb */}
        <div className="min-w-0 flex flex-col justify-center">
          <span className="hidden sm:inline-block text-[11px] text-slate-400 font-medium leading-none mb-0.5">
            Inbox Health HMS &bull;
          </span>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-tight truncate">
            {currentModuleName}
          </h2>
        </div>
      </div>

      {/* Center: Global Search Bar Trigger (Tablet & Desktop) */}
      <div className="flex-1 max-w-md hidden md:block mx-2">
        <button
          id="topbar-search-trigger"
          onClick={onOpenSearch}
          aria-label={t('common.searchPlaceholder', 'Search patients, doctors, records...')}
          className="w-full flex items-center justify-between px-3.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 border border-slate-200 dark:border-slate-700/60 text-xs transition-colors focus:outline-none focus:ring-2 focus:ring-sky-500"
        >
          <div className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <span>{t('common.searchPlaceholder', 'Search patients, doctors, records...')}</span>
          </div>
          <kbd className="font-mono text-[10px] bg-white dark:bg-slate-700 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-600 text-slate-500 dark:text-slate-300">
            Ctrl + K
          </kbd>
        </button>
      </div>

      {/* Right: Quick Action, Alerts, Language, Theme, & User Persona */}
      <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
        {/* Mobile Search Trigger Icon */}
        <button
          onClick={onOpenSearch}
          id="topbar-mobile-search-btn"
          className="md:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus:ring-2 focus:ring-sky-500"
          title={t('common.search', 'Search')}
          aria-label={t('common.search', 'Search')}
        >
          <Search className="w-4 h-4" />
        </button>

        {/* Quick Action "+ New" Button */}
        {!isPatient ? (
          hasAnyQuickAction ? (
          <div className="relative">
            <button
              ref={quickActionBtnRef}
              id="topbar-quick-action-btn"
              onClick={() => setShowQuickActions(!showQuickActions)}
              aria-haspopup="true"
              aria-expanded={showQuickActions}
              aria-label={t('topbar.quickAction', 'Quick Action')}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-medium text-xs shadow-xs transition-colors focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('topbar.quickAction', 'Quick Action')}</span>
              <ChevronDown className="w-3 h-3 opacity-80" />
            </button>

            {showQuickActions && (
              <div
                ref={quickActionsPanelRef}
                className="absolute right-0 mt-2 w-56 bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-slate-200 dark:border-slate-700 py-1.5 z-50 animate-in fade-in slide-in-from-top-1 text-slate-700 dark:text-slate-200"
              >
                <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  {t('topbar.createHospitalRecord', 'Create Hospital Record')}
                </div>
                {canCreatePatient() && isRoleAllowed('patients') && (
                  <button
                    onClick={() => {
                      onQuickAction('register_patient');
                      setShowQuickActions(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-700"
                  >
                    <UserPlus className="w-4 h-4 text-sky-600" />
                    <span>{t('topbar.registerPatient', 'Register New Patient')}</span>
                  </button>
                )}
                {isRoleAllowed('appointments') && (
                  <button
                    onClick={() => {
                      onQuickAction('book_appointment');
                      setShowQuickActions(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-700"
                  >
                    <Calendar className="w-4 h-4 text-emerald-600" />
                    <span>{t('topbar.bookAppointment', 'Book Appointment')}</span>
                  </button>
                )}
                {isRoleAllowed('billing') && (
                  <button
                    onClick={() => {
                      onQuickAction('create_invoice');
                      setShowQuickActions(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-700"
                  >
                    <FileText className="w-4 h-4 text-indigo-600" />
                    <span>{t('topbar.createInvoice', 'Create Billing Invoice')}</span>
                  </button>
                )}
                {isRoleAllowed('consultation') && (
                  <button
                    onClick={() => {
                      onQuickAction('new_prescription');
                      setShowQuickActions(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-700"
                  >
                    <Pill className="w-4 h-4 text-rose-600" />
                    <span>{t('topbar.newPrescription', 'Issue Prescription (Rx)')}</span>
                  </button>
                )}
                {isRoleAllowed('lab') && (
                  <button
                    onClick={() => {
                      onQuickAction('order_lab');
                      setShowQuickActions(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-700"
                  >
                    <FlaskConical className="w-4 h-4 text-amber-600" />
                    <span>{t('topbar.orderLab', 'Order Laboratory Test')}</span>
                  </button>
                )}
                {isRoleAllowed('ipd') && (
                  <button
                    onClick={() => {
                      onQuickAction('admit_patient');
                      setShowQuickActions(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-700"
                  >
                    <BedSingle className="w-4 h-4 text-purple-600" />
                    <span>{t('topbar.admitPatient', 'Admit Inpatient (IPD)')}</span>
                  </button>
                )}
              </div>
            )}
          </div>
          ) : null
        ) : (
          <button
            id="topbar-patient-book-btn"
            onClick={() => onQuickAction('book_appointment')}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs shadow-xs transition-colors"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('topbar.bookAppointment', 'Book Appointment')}</span>
          </button>
        )}

        {/* Notifications Bell */}
        <div className="relative">
          <button
            ref={notificationsBtnRef}
            id="topbar-notifications-btn"
            onClick={() => setShowNotifications(!showNotifications)}
            aria-haspopup="true"
            aria-expanded={showNotifications}
            className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus:ring-2 focus:ring-sky-500"
            title={t('topbar.notifications', 'Notifications')}
            aria-label={t('topbar.notifications', 'Notifications')}
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900" />
            )}
          </button>

          {showNotifications && (
            <div
              ref={notificationsPanelRef}
              role="region"
              aria-label={t('topbar.clinicalAlerts', 'Clinical & System Alerts')}
              className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-slate-200 dark:border-slate-700 py-2 z-50 animate-in fade-in slide-in-from-top-1"
            >
              <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-700/60 flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {t('topbar.clinicalAlerts', 'Clinical & System Alerts')}
                  </h4>
                  <p className="text-[10px] text-slate-400">
                    {unreadCount} {t('topbar.unreadNotifications', 'unread notifications')}
                  </p>
                </div>
                {unreadCount > 0 && (
                  <button
                    onClick={markNotificationsAsRead}
                    className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline font-medium focus:outline-none focus:ring-1 focus:ring-sky-500"
                  >
                    {t('topbar.markAllRead', 'Mark all read')}
                  </button>
                )}
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700/40">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-3 text-xs hover:bg-slate-50 dark:hover:bg-slate-700/40 transition-colors ${
                      !n.read ? 'bg-sky-50/40 dark:bg-sky-950/20' : ''
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {n.type === 'emergency' && (
                        <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                      )}
                      {n.type === 'warning' && (
                        <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                      )}
                      {n.type === 'success' && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                      )}
                      {n.type === 'info' && (
                        <Info className="w-4 h-4 text-sky-500 flex-shrink-0 mt-0.5" />
                      )}
                      <div className="flex-1">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 leading-snug">
                          {n.title}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {n.message}
                        </p>
                        <span className="text-[10px] text-slate-400 mt-1 inline-block">
                          {n.timestamp}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Global Language Selector (🇬🇧 ENG / 🇩🇪 GER / 🇳🇱 DUT) */}
        <LanguageSelector variant="topbar" />

        {/* Theme Toggle Button */}
        <button
          id="topbar-theme-toggle"
          onClick={onToggleTheme}
          className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus:ring-2 focus:ring-sky-500"
          title={isDark ? t('common.lightTheme', 'Switch to Light Mode') : t('common.darkTheme', 'Switch to Dark Mode')}
          aria-label={isDark ? t('common.lightTheme', 'Switch to Light Mode') : t('common.darkTheme', 'Switch to Dark Mode')}
        >
          {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
        </button>

        {/* User Persona & Role Switcher */}
        <div className="relative ml-1">
          <button
            ref={userMenuBtnRef}
            id="topbar-user-menu-btn"
            onClick={() => setShowUserMenu(!showUserMenu)}
            aria-haspopup="true"
            aria-expanded={showUserMenu}
            className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus:ring-2 focus:ring-sky-500"
            aria-label="User Account Menu"
          >
            <div className="w-7 h-7 rounded-full bg-slate-900 dark:bg-sky-600 text-white flex items-center justify-center font-bold text-xs">
              {currentUser.name.slice(0, 1)}
            </div>
            <div className="hidden xl:block text-left leading-none">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate max-w-[120px]">
                {currentUser.name.split(' ')[0]}
              </p>
              <p className="text-[10px] text-sky-600 dark:text-sky-400 capitalize">
                {tRole(currentUser.role)}
              </p>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {showUserMenu && (
            <div
              ref={userMenuPanelRef}
              className="absolute right-0 mt-2 w-60 bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-slate-200 dark:border-slate-700 py-2 z-50 animate-in fade-in slide-in-from-top-1 text-slate-700 dark:text-slate-200"
            >
              <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-700/60">
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                  {currentUser.name}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{currentUser.email}</p>
                <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 capitalize">
                  {tRole(currentUser.role)}
                </span>
              </div>

              <div className="p-1.5">
                <button
                  onClick={() => {
                    setShowUserMenu(false);
                    setShowChangePassword(true);
                  }}
                  id="topbar-change-password-btn"
                  className="w-full text-left px-3 py-1.5 text-xs rounded-lg hover:bg-sky-50 dark:hover:bg-sky-950/40 flex items-center gap-2 text-sky-700 dark:text-sky-400 font-medium transition-colors"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{t('auth.changePassword', 'Change Password')}</span>
                </button>

                <button
                  onClick={() => {
                    setShowUserMenu(false);
                    onOpenRoleSwitcher();
                  }}
                  id="topbar-role-switcher-btn"
                  className="w-full text-left px-3 py-1.5 text-xs rounded-lg hover:bg-sky-50 dark:hover:bg-sky-950/40 flex items-center gap-2 text-sky-700 dark:text-sky-400 font-medium transition-colors"
                >
                  <Shield className="w-4 h-4" />
                  <span>{t('nav.switchRole', 'Switch Persona / Role')}</span>
                </button>

                <button
                  onClick={() => {
                    setShowUserMenu(false);
                    lockSession();
                  }}
                  id="topbar-lock-btn"
                  className="w-full text-left px-3 py-1.5 text-xs rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/40 flex items-center gap-2 text-amber-700 dark:text-amber-400 font-medium transition-colors"
                >
                  <Lock className="w-4 h-4" />
                  <span>{t('nav.lockSession', 'Lock Session')}</span>
                </button>

                <button
                  onClick={() => {
                    setShowUserMenu(false);
                    logout();
                  }}
                  id="topbar-signout-btn"
                  className="w-full text-left px-3 py-1.5 text-xs rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2 text-rose-600 dark:text-rose-400 font-medium transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{t('nav.signOut', 'Sign Out')}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Change Password Modal */}
      {showChangePassword && (
        <Suspense fallback={null}>
          <ChangePasswordModal
            isOpen={showChangePassword}
            onClose={() => setShowChangePassword(false)}
          />
        </Suspense>
      )}
    </header>
  );
};
