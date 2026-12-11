import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useHMS } from '../../context/HMSContext';
import { MedicalLogo } from '../common/MedicalLogo';
import { tModule, tRole } from '../../i18n';
import {
  LayoutDashboard,
  Users,
  User,
  Stethoscope,
  Calendar,
  Clock,
  BedSingle,
  Siren,
  Hotel,
  HeartPulse,
  ClipboardEdit,
  Pill,
  ShoppingBag,
  FlaskConical,
  ScanLine,
  CreditCard,
  Scissors,
  LogOut,
  BarChart3,
  Settings,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  Droplet,
  Truck,
  ShieldCheck,
  Building,
} from 'lucide-react';

interface SidebarProps {
  activeModule: string;
  onSelectModule?: (moduleId: string) => void;
  onNavigate?: (moduleId: string) => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeModule,
  onSelectModule,
  onNavigate,
  isCollapsed = false,
  onToggleCollapse = () => {},
  isMobileOpen,
  onCloseMobile,
}) => {
  const { t } = useTranslation();
  const { currentUser, isRoleAllowed, logout } = useAuth();
  const isPatient = currentUser?.role === 'patient';
  const { emergencyCases, appointments, medicines, labOrders } = useHMS();
  const navigate = onNavigate || onSelectModule || (() => {});

  // Close mobile sidebar on Escape key
  useEffect(() => {
    if (!isMobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileOpen, onCloseMobile]);

  const translateGroup = (group: string): string => {
    switch (group) {
      case 'Doctor Workstation':
        return t('nav.doctorWorkstation', 'Doctor Workstation');
      case 'Personal Health Portal':
        return t('nav.personalHealthPortal', 'Personal Health Portal');
      case 'Overview & Front Desk':
        return t('nav.mainNavigation', 'Overview & Front Desk');
      case 'Clinical & Inpatient':
        return t('nav.clinicalWorkstation', 'Clinical & Inpatient');
      case 'Diagnostics & Pharmacy':
        return t('nav.diagnosticsPharmacy', 'Diagnostics & Pharmacy');
      case 'Finance & Insurance':
        return t('nav.administrationFinance', 'Finance & Insurance');
      case 'Services & Operations':
        return t('nav.facilityOperations', 'Services & Operations');
      default:
        return group;
    }
  };

  // Badges
  const criticalERCount = emergencyCases.filter((c) => c.triagePriority === 'Critical' || c.triagePriority === 'High').length;
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayApptsCount = appointments.filter(
    (a) => a.date === todayStr || a.status === 'Checked-in' || a.status === 'In Consultation'
  ).length;
  const lowStockCount = medicines.filter((m) => m.stockQuantity <= m.minStockLevel).length;
  const pendingLabCount = labOrders.filter((l) => l.status === 'Ordered' || l.status === 'Sample Collected').length;

  const isDoctor = currentUser?.role === 'doctor';

  const navSections = isDoctor
    ? [
        {
          group: 'Doctor Workstation',
          items: [
            { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
            { id: 'consultation', label: 'Consultation', icon: ClipboardEdit },
            { id: 'emergency', label: 'Emergency / Trauma', icon: Siren, badge: criticalERCount > 0 ? criticalERCount : undefined, badgeColor: 'bg-red-500 animate-pulse' },
            { id: 'ipd', label: 'IPD', icon: BedSingle },
            { id: 'pharmacy', label: 'Pharmacy', icon: ShoppingBag, badge: lowStockCount > 0 ? lowStockCount : undefined, badgeColor: 'bg-orange-500' },
            { id: 'prescriptions', label: 'Prescriptions', icon: Pill },
            { id: 'lab', label: 'Laboratory', icon: FlaskConical, badge: pendingLabCount > 0 ? pendingLabCount : undefined, badgeColor: 'bg-amber-500' },
            { id: 'radiology', label: 'Radiology', icon: ScanLine },
            { id: 'bloodbank', label: 'Blood Bank', icon: Droplet },
            { id: 'ot', label: 'OT', icon: Scissors },
            { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
          ],
        },
      ]
    : isPatient
    ? [
        {
          group: 'Personal Health Portal',
          items: [
            { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
            { id: 'patients', label: 'My Profile', icon: User },
            { id: 'appointments', label: 'My Appointments', icon: Calendar, badge: todayApptsCount > 0 ? todayApptsCount : undefined, badgeColor: 'bg-sky-500' },
            { id: 'consultation', label: 'My Consultations', icon: ClipboardEdit },
            { id: 'prescriptions', label: 'My Prescriptions', icon: Pill },
            { id: 'lab', label: 'My Laboratory', icon: FlaskConical, badge: pendingLabCount > 0 ? pendingLabCount : undefined, badgeColor: 'bg-amber-500' },
            { id: 'radiology', label: 'My Radiology', icon: ScanLine },
            { id: 'ipd', label: 'My IPD', icon: BedSingle },
            { id: 'emergency', label: 'My Emergency', icon: Siren },
            { id: 'beds', label: 'My Bed Information', icon: Hotel },
            { id: 'billing', label: 'My Billing', icon: CreditCard },
            { id: 'insurance', label: 'My Insurance', icon: ShieldCheck },
            { id: 'reports', label: 'My Reports', icon: BarChart3 },
          ],
        },
      ]
    : [
        {
          group: 'Overview & Front Desk',
          items: [
            { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
            { id: 'patients', label: 'Patients Directory', icon: Users },
            { id: 'appointments', label: 'Appointments', icon: Calendar, badge: todayApptsCount > 0 ? todayApptsCount : undefined, badgeColor: 'bg-sky-500' },
            { id: 'opd', label: 'OPD Queue / Tokens', icon: Clock },
          ],
        },
        {
          group: 'Clinical & Inpatient',
          items: [
            { id: 'doctors', label: 'Doctors & Faculty', icon: Stethoscope },
            { id: 'departments', label: 'Departments', icon: Building },
            { id: 'consultation', label: 'Doctor Consultation', icon: ClipboardEdit },
            { id: 'prescriptions', label: 'Prescriptions (Rx)', icon: Pill },
            { id: 'nursing', label: 'Nursing & Vitals', icon: HeartPulse },
            { id: 'emergency', label: 'Emergency / Trauma', icon: Siren, badge: criticalERCount > 0 ? criticalERCount : undefined, badgeColor: 'bg-red-500 animate-pulse' },
            { id: 'ipd', label: 'Inpatient (IPD)', icon: BedSingle },
            { id: 'beds', label: 'Beds & Rooms', icon: Hotel },
            { id: 'ot', label: 'Operation Theatre', icon: Scissors },
          ],
        },
        {
          group: 'Diagnostics & Pharmacy',
          items: [
            { id: 'lab', label: 'Laboratory (LIS)', icon: FlaskConical, badge: pendingLabCount > 0 ? pendingLabCount : undefined, badgeColor: 'bg-amber-500' },
            { id: 'radiology', label: 'Radiology (RIS)', icon: ScanLine },
            { id: 'pharmacy', label: 'Pharmacy Dispensary', icon: ShoppingBag, badge: lowStockCount > 0 ? lowStockCount : undefined, badgeColor: 'bg-orange-500' },
          ],
        },
        {
          group: 'Finance & Insurance',
          items: [
            { id: 'billing', label: 'Billing & Invoices', icon: CreditCard },
            { id: 'insurance', label: 'Insurance Claims', icon: ShieldCheck },
          ],
        },
        {
          group: 'Services & Operations',
          items: [
            { id: 'bloodbank', label: 'Blood Bank', icon: Droplet },
            { id: 'ambulance', label: 'Ambulance Dispatch', icon: Truck },
            { id: 'staff', label: 'Staff & HR Directory', icon: Users },
            { id: 'patient-portal', label: 'Patient Portal', icon: HeartPulse },
            { id: 'audit', label: 'Security & Audit Logs', icon: ShieldAlert },
            { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
            { id: 'settings', label: 'Hospital Settings', icon: Settings },
          ],
        },
      ];

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-slate-900/60 lg:hidden backdrop-blur-xs"
          onClick={onCloseMobile}
        />
      )}

      <aside
        id="app-sidebar"
        aria-label={t('nav.mainNavigation', 'Clinical Navigation')}
        className={`fixed top-0 bottom-0 left-0 z-40 flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-all duration-300 ease-in-out w-64 ${
          isMobileOpen
            ? 'translate-x-0'
            : isCollapsed
              ? '-translate-x-full'
              : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
          <div
            onClick={() => navigate('dashboard')}
            className="cursor-pointer overflow-hidden flex items-center"
          >
            <MedicalLogo size="sm" variant="full" subtitle="Healthcare System" />
          </div>

          <button
            onClick={() => onToggleCollapse && onToggleCollapse()}
            className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus:ring-2 focus:ring-sky-500"
            title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            aria-label={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            aria-expanded={!isCollapsed}
          >
            <ChevronLeft className={`w-4 h-4 transition-transform duration-200 ${isCollapsed ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {/* Navigation List */}
        <nav
          role="navigation"
          aria-label={t('nav.primarySections', 'Navigation Sections')}
          className="flex-1 overflow-y-auto px-3 py-3 space-y-5 select-none custom-scrollbar"
        >
          {navSections.map((sec, secIdx) => {
            // Filter items user role is allowed to view
            const visibleItems = sec.items.filter((item) => isRoleAllowed(item.id));
            if (visibleItems.length === 0) return null;

            return (
              <div key={secIdx}>
                {!isCollapsed && (
                  <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">
                    {translateGroup(sec.group)}
                  </div>
                )}

                <div className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeModule === item.id;
                    const displayLabel = tModule(item.id) || item.label;

                    return (
                      <button
                        key={item.id}
                        id={`nav-item-${item.id}`}
                        onClick={() => {
                          navigate(item.id);
                          onCloseMobile();
                        }}
                        title={isCollapsed ? displayLabel : undefined}
                        aria-label={displayLabel}
                        aria-current={isActive ? 'page' : undefined}
                        className={`relative w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-all focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                          isActive
                            ? 'bg-sky-600 text-white shadow-xs font-semibold'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                        } ${isCollapsed ? 'justify-center px-0' : ''}`}
                      >
                        <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-white' : 'text-slate-500'}`} />

                        {!isCollapsed && (
                          <span className="truncate flex-1 text-left">{displayLabel}</span>
                        )}

                        {!isCollapsed && item.badge !== undefined && (
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full text-white ${
                              item.badgeColor || 'bg-slate-500'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}

                        {isCollapsed && item.badge !== undefined && (
                          <span className="absolute top-1 right-2 w-2 h-2 rounded-full bg-red-500" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Current User Role Footer */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center text-white font-bold text-xs flex-shrink-0 shadow-xs">
              {currentUser.name.slice(0, 2).toUpperCase()}
            </div>

            {!isCollapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {currentUser.name}
                </p>
                <p className="text-[10px] text-sky-600 dark:text-sky-400 font-medium capitalize truncate">
                  {tRole(currentUser.role)}
                </p>
              </div>
            )}

            <button
              onClick={() => logout()}
              id="sidebar-logout-btn"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors focus:outline-none focus:ring-2 focus:ring-rose-500"
              title={t('nav.signOut', 'Sign Out')}
              aria-label={t('nav.signOut', 'Sign Out')}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
