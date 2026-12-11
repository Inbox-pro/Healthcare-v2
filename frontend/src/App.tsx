import React, { useState, useEffect, Suspense } from 'react';
import { HMSProvider } from './context/HMSContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { Sidebar } from './components/layout/Sidebar';
import { Topbar } from './components/layout/Topbar';
import { ToastContainer } from './components/common/ToastContainer';
import type { DocumentType } from './components/common/PrintModal';
import { LoginPage } from './components/auth/LoginPage';
import { SessionLockModal } from './components/auth/SessionLockModal';
import { AccessDenied } from './components/common/AccessDenied';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ModuleLoadingFallback } from './components/common/ModuleLoadingFallback';
import { lazyWithRetry } from './utils/lazyWithRetry';

// Rarely opened dialogs: fetched the first time they open, not with every page load.
const GlobalSearchModal = lazyWithRetry(() =>
  import('./components/common/GlobalSearchModal').then((m) => ({ default: m.GlobalSearchModal })),
);
const RoleSwitcherModal = lazyWithRetry(() =>
  import('./components/layout/RoleSwitcherModal').then((m) => ({ default: m.RoleSwitcherModal })),
);
const PrintModal = lazyWithRetry(() =>
  import('./components/common/PrintModal').then((m) => ({ default: m.PrintModal })),
);
import { canCreatePatientRecord } from './utils/rbac';
import { useTranslation } from 'react-i18next';

// Lazy-loaded auth modules
const FirstTimeSetupPage = lazyWithRetry(() =>
  import('./components/auth/FirstTimeSetupPage').then((m) => ({ default: m.FirstTimeSetupPage }))
);
const ResetPasswordPage = lazyWithRetry(() =>
  import('./components/auth/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage }))
);

// Lazy-loaded clinical and administrative modules
const DashboardModule = lazyWithRetry(() =>
  import('./components/modules/DashboardModule').then((m) => ({ default: m.DashboardModule }))
);
const PatientsModule = lazyWithRetry(() =>
  import('./components/modules/PatientsModule').then((m) => ({ default: m.PatientsModule }))
);
const DoctorsModule = lazyWithRetry(() =>
  import('./components/modules/DoctorsModule').then((m) => ({ default: m.DoctorsModule }))
);
const AppointmentsModule = lazyWithRetry(() =>
  import('./components/modules/AppointmentsModule').then((m) => ({ default: m.AppointmentsModule }))
);
const OPDModule = lazyWithRetry(() =>
  import('./components/modules/OPDModule').then((m) => ({ default: m.OPDModule }))
);
const ConsultationModule = lazyWithRetry(() =>
  import('./components/modules/ConsultationModule').then((m) => ({ default: m.ConsultationModule }))
);
const EmergencyModule = lazyWithRetry(() =>
  import('./components/modules/EmergencyModule').then((m) => ({ default: m.EmergencyModule }))
);
const IPDModule = lazyWithRetry(() =>
  import('./components/modules/IPDModule').then((m) => ({ default: m.IPDModule }))
);
const BedsModule = lazyWithRetry(() =>
  import('./components/modules/BedsModule').then((m) => ({ default: m.BedsModule }))
);
const NursingModule = lazyWithRetry(() =>
  import('./components/modules/NursingModule').then((m) => ({ default: m.NursingModule }))
);
const PharmacyModule = lazyWithRetry(() =>
  import('./components/modules/PharmacyModule').then((m) => ({ default: m.PharmacyModule }))
);
const PrescriptionsModule = lazyWithRetry(() =>
  import('./components/modules/PrescriptionsModule').then((m) => ({ default: m.PrescriptionsModule }))
);
const LabModule = lazyWithRetry(() =>
  import('./components/modules/LabModule').then((m) => ({ default: m.LabModule }))
);
const RadiologyModule = lazyWithRetry(() =>
  import('./components/modules/RadiologyModule').then((m) => ({ default: m.RadiologyModule }))
);
const OTModule = lazyWithRetry(() =>
  import('./components/modules/OTModule').then((m) => ({ default: m.OTModule }))
);
const BillingModule = lazyWithRetry(() =>
  import('./components/modules/BillingModule').then((m) => ({ default: m.BillingModule }))
);
const ReportsModule = lazyWithRetry(() =>
  import('./components/modules/ReportsModule').then((m) => ({ default: m.ReportsModule }))
);
const SettingsModule = lazyWithRetry(() =>
  import('./components/modules/SettingsModule').then((m) => ({ default: m.SettingsModule }))
);
const PatientPortalModule = lazyWithRetry(() =>
  import('./components/modules/PatientPortalModule').then((m) => ({ default: m.PatientPortalModule }))
);
const BloodBankModule = lazyWithRetry(() =>
  import('./components/modules/BloodBankModule').then((m) => ({ default: m.BloodBankModule }))
);
const AmbulanceModule = lazyWithRetry(() =>
  import('./components/modules/AmbulanceModule').then((m) => ({ default: m.AmbulanceModule }))
);
const StaffHRModule = lazyWithRetry(() =>
  import('./components/modules/StaffHRModule').then((m) => ({ default: m.StaffHRModule }))
);
const InsuranceClaimsModule = lazyWithRetry(() =>
  import('./components/modules/InsuranceClaimsModule').then((m) => ({ default: m.InsuranceClaimsModule }))
);
const AuditLogModule = lazyWithRetry(() =>
  import('./components/modules/AuditLogModule').then((m) => ({ default: m.AuditLogModule }))
);
const EditDoctorPage = lazyWithRetry(() =>
  import('./components/modules/EditDoctorPage').then((m) => ({ default: m.EditDoctorPage }))
);
const DepartmentsModule = lazyWithRetry(() =>
  import('./components/modules/DepartmentsModule').then((m) => ({ default: m.DepartmentsModule }))
);

import { normalizeModule } from './utils/routeUtils';
export { normalizeModule };

function MainLayout() {
  const { t } = useTranslation();
  const { currentUser, role, isRoleAllowed } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  const resolveCurrentModule = (): string | null => {
    if (typeof window === 'undefined') return null;
    const hash = window.location.hash;
    const directHash = normalizeModule(hash, role);
    let hashQueryModule: string | null = null;
    if (hash && hash.includes('?')) {
      const qIndex = hash.indexOf('?');
      const hashParams = new URLSearchParams(hash.substring(qIndex));
      hashQueryModule = normalizeModule(hashParams.get('module') || hashParams.get('redirect'), role);
    }
    const searchParams = new URLSearchParams(window.location.search);
    const searchModule = normalizeModule(searchParams.get('module') || searchParams.get('redirect'), role);
    const pathModule = normalizeModule(window.location.pathname.replace(/^\//, '').split('/')[0], role);
    return directHash || hashQueryModule || searchModule || pathModule;
  };

  const getInitialModule = (): string => {
    const candidate = resolveCurrentModule();
    if (candidate) return candidate;
    return role === 'patient' ? 'patients' : 'dashboard';
  };

  const [activeModule, setActiveModule] = useState(getInitialModule);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  // Sync with URL hash / popstate for direct module access
  useEffect(() => {
    const handleUrlChange = () => {
      const candidate = resolveCurrentModule();
      if (candidate && candidate !== activeModule) {
        setActiveModule(candidate);
      }
    };
    window.addEventListener('hashchange', handleUrlChange);
    window.addEventListener('popstate', handleUrlChange);
    return () => {
      window.removeEventListener('hashchange', handleUrlChange);
      window.removeEventListener('popstate', handleUrlChange);
    };
  }, [activeModule, role]);

  // Selected patient for EMR deep linking
  const [selectedPatientId, setSelectedPatientId] = useState<string | undefined>(undefined);
  // Selected appointment for Consultation deep linking
  const [selectedConsultationAppt, setSelectedConsultationAppt] = useState<any | null>(null);
  // Selected ER case for IPD admission transfer
  const [selectedErCaseForIPD, setSelectedErCaseForIPD] = useState<any | null>(null);
  // Trigger quick modal actions when switching modules from dashboard/header
  const [pendingQuickAction, setPendingQuickAction] = useState<string | null>(null);

  // Print Modal State
  const [printState, setPrintState] = useState<{
    isOpen: boolean;
    type: DocumentType;
    data: any;
    title: string;
  }>({
    isOpen: false,
    type: 'invoice',
    data: null,
    title: 'Hospital Clinical Document',
  });

  // Global Ctrl+K keyboard shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Set default initial module appropriately when switching roles (e.g. patient starts on 'patients')
  useEffect(() => {
    if (role === 'patient' && activeModule === 'dashboard') {
      setActiveModule('patients');
    }
  }, [role]);

  const navigateToModule = (
    moduleKey: string,
    options?: {
      keepQuickAction?: boolean;
      keepPatientId?: boolean;
      keepConsultationAppt?: boolean;
      keepErCase?: boolean;
    }
  ) => {
    if (!options?.keepQuickAction) setPendingQuickAction(null);
    if (!options?.keepPatientId) setSelectedPatientId(undefined);
    if (!options?.keepConsultationAppt) setSelectedConsultationAppt(null);
    if (!options?.keepErCase) setSelectedErCaseForIPD(null);

    const target = (moduleKey === 'hospital' || moduleKey === 'documents')
      ? (role === 'patient' ? 'patients' : 'dashboard')
      : moduleKey;
    setActiveModule(target);
    if (typeof window !== 'undefined') {
      window.location.hash = target;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigate = (moduleKey: string) => {
    navigateToModule(moduleKey);
  };

  const handleQuickAction = (actionKey: string) => {
    if (actionKey === 'register_patient' || actionKey === 'register-patient') {
      if (!canCreatePatientRecord(currentUser)) {
        return;
      }
      setPendingQuickAction('register_patient');
      navigateToModule('patients', { keepQuickAction: true });
    } else if (actionKey === 'book_appointment' || actionKey === 'book-appointment') {
      setPendingQuickAction('book_appointment');
      navigateToModule('appointments', { keepQuickAction: true });
    } else if (actionKey === 'create_invoice' || actionKey === 'new-bill') {
      setPendingQuickAction('create_invoice');
      navigateToModule('billing', { keepQuickAction: true });
    } else if (actionKey === 'new_prescription' || actionKey === 'new-prescription') {
      navigateToModule('consultation');
    } else if (actionKey === 'order_lab' || actionKey === 'order-lab') {
      navigateToModule('lab');
    } else if (actionKey === 'order_radiology' || actionKey === 'order-radiology') {
      navigateToModule('radiology');
    } else if (actionKey === 'admit_patient' || actionKey === 'admit-patient') {
      navigateToModule('ipd');
    } else if (actionKey === 'emergency_intake' || actionKey === 'emergency-intake') {
      navigateToModule('emergency');
    }
  };

  const handleGlobalSearchResultSelect = (result: any) => {
    const mod = result.moduleId || result.type;
    if (mod === 'patients' || mod === 'patient') {
      setSelectedPatientId(result.id);
      navigateToModule('patients', { keepPatientId: true });
    } else if (mod === 'doctors' || mod === 'doctor') {
      navigateToModule('doctors');
    } else if (mod === 'appointments' || mod === 'appointment') {
      navigateToModule('appointments');
    } else if (mod === 'emergency') {
      navigateToModule('emergency');
    } else if (mod === 'pharmacy' || mod === 'medicine') {
      navigateToModule('pharmacy');
    } else if (mod === 'billing' || mod === 'bill' || mod === 'invoice') {
      navigateToModule('billing');
    } else if (mod === 'lab' || mod === 'laboratory') {
      navigateToModule('lab');
    } else if (mod === 'radiology') {
      navigateToModule('radiology');
    }
  };

  const handleStartConsultation = (appointment: any) => {
    setSelectedConsultationAppt(appointment);
    navigateToModule('consultation', { keepConsultationAppt: true });
  };

  const handleAdmitToIPDFromER = (erCase: any) => {
    setSelectedErCaseForIPD(erCase);
    navigateToModule('ipd', { keepErCase: true });
  };

  const handleInitiateDischarge = (admission: any) => {
    // Open billing with admission data or print discharge summary
    setPrintState({
      isOpen: true,
      type: 'discharge',
      data: admission,
      title: `Discharge Summary - ${admission.patientName}`,
    });
  };

  const handlePrintDocument = (type: DocumentType, data: any, title: string) => {
    setPrintState({
      isOpen: true,
      type,
      data,
      title,
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200">
      <div className="flex flex-1 relative overflow-x-clip">
        {/* Navigation Sidebar */}
        <Sidebar
          activeModule={activeModule}
          onNavigate={handleNavigate}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
          isMobileOpen={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
        />

        {/* Main Content Area */}
        <div
          id="main-content-wrapper"
          className={`flex-1 flex flex-col min-w-0 transition-[margin] duration-300 ease-in-out ${
            isSidebarCollapsed ? '' : 'lg:ml-64'
          }`}
        >
          {/* Header Topbar */}
          <Topbar
            activeModule={activeModule}
            onToggleMobileSidebar={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
            onToggleDesktopSidebar={() => setIsSidebarCollapsed((prev) => !prev)}
            isSidebarCollapsed={isSidebarCollapsed}
            isMobileSidebarOpen={isMobileSidebarOpen}
            onOpenRoleSwitcher={() => setIsRoleModalOpen(true)}
            onOpenSearch={() => setIsSearchOpen(true)}
            onQuickAction={handleQuickAction}
            isDark={isDark}
            onToggleTheme={toggleTheme}
          />

          {/* Module Content Container */}
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
            <ErrorBoundary isInline fallbackTitle={t('common.moduleError', 'Module Loading Error')}>
              <Suspense fallback={<ModuleLoadingFallback moduleName={activeModule} />}>
                {!isRoleAllowed(activeModule) ? (
                  <AccessDenied
                    requestedModule={activeModule}
                    onNavigateHome={() => navigateToModule(role === 'patient' ? 'patients' : 'dashboard')}
                    onOpenRoleSwitcher={() => setIsRoleModalOpen(true)}
                  />
                ) : (
                  <>
                    {activeModule === 'dashboard' && (
                      <DashboardModule
                        onNavigate={handleNavigate}
                        onQuickAction={handleQuickAction}
                        onStartConsultation={handleStartConsultation}
                      />
                    )}

                    {activeModule === 'patient-portal' && (
                      <PatientPortalModule onPrintDocument={handlePrintDocument} />
                    )}

                    {activeModule === 'patients' && (
                      <PatientsModule
                        initialPatientId={selectedPatientId}
                        initialOpenRegister={pendingQuickAction === 'register_patient'}
                        onPrintDocument={handlePrintDocument}
                        onQuickAction={(action) => handleNavigate(action)}
                      />
                    )}

                    {activeModule === 'doctors' && (
                      <DoctorsModule onNavigateToAppointments={() => navigateToModule('appointments')} />
                    )}

                    {activeModule === 'appointments' && (
                      <AppointmentsModule
                        onStartConsultation={handleStartConsultation}
                        initialOpenBook={pendingQuickAction === 'book_appointment'}
                      />
                    )}

                    {activeModule === 'opd' && (
                      <OPDModule onStartConsultation={handleStartConsultation} />
                    )}

                    {activeModule === 'consultation' && (
                      <ConsultationModule
                        initialAppointment={selectedConsultationAppt}
                        onPrintDocument={handlePrintDocument}
                        onNavigateToAppointments={() => navigateToModule('appointments')}
                      />
                    )}

                    {activeModule === 'emergency' && (
                      <EmergencyModule onAdmitToIPD={handleAdmitToIPDFromER} />
                    )}

                    {activeModule === 'ipd' && (
                      <IPDModule
                        onInitiateDischarge={handleInitiateDischarge}
                        onPrintDocument={handlePrintDocument}
                        initialAdmissionData={selectedErCaseForIPD}
                      />
                    )}

                    {activeModule === 'beds' && <BedsModule />}

                    {activeModule === 'nursing' && <NursingModule />}

                    {activeModule === 'pharmacy' && <PharmacyModule />}

                    {activeModule === 'prescriptions' && (
                      <PrescriptionsModule onPrintDocument={handlePrintDocument} />
                    )}

                    {activeModule === 'lab' && (
                      <LabModule onPrintDocument={handlePrintDocument} />
                    )}

                    {activeModule === 'radiology' && (
                      <RadiologyModule onPrintDocument={handlePrintDocument} />
                    )}

                    {activeModule === 'ot' && <OTModule />}

                    {activeModule === 'billing' && (
                      <BillingModule
                        onPrintDocument={handlePrintDocument}
                        initialOpenGenerate={pendingQuickAction === 'create_invoice'}
                      />
                    )}

                    {activeModule === 'bloodbank' && <BloodBankModule />}

                    {activeModule === 'ambulance' && <AmbulanceModule />}

                    {(activeModule === 'staff' || activeModule === 'edit-user') && <StaffHRModule />}

                    {activeModule === 'insurance' && <InsuranceClaimsModule />}

                    {activeModule === 'audit' && <AuditLogModule />}

                    {activeModule === 'reports' && <ReportsModule />}

                    {activeModule === 'settings' && <SettingsModule onNavigate={handleNavigate} />}
                    {activeModule === 'departments' && <DepartmentsModule />}
                    {(activeModule === 'edit-doctor' || activeModule === 'edit-role' || activeModule === 'roles' || activeModule === 'permissions') && (
                      <EditDoctorPage onBack={() => navigateToModule('settings')} />
                    )}
                  </>
                )}
              </Suspense>
            </ErrorBoundary>
          </main>
        </div>
      </div>

      {/* Dialogs are mounted only while open, so their code loads on first use. */}
      <Suspense fallback={null}>
        {/* Global Search Modal (Ctrl+K) */}
        {isSearchOpen && (
          <GlobalSearchModal
            isOpen={isSearchOpen}
            onClose={() => setIsSearchOpen(false)}
            onSelectResult={handleGlobalSearchResultSelect}
          />
        )}

        {/* Role Switcher RBAC Modal */}
        {isRoleModalOpen && (
          <RoleSwitcherModal
            isOpen={isRoleModalOpen}
            onClose={() => setIsRoleModalOpen(false)}
          />
        )}

        {/* Clinical & Financial Document Print Modal */}
        {printState.isOpen && (
          <PrintModal
            isOpen={printState.isOpen}
            onClose={() => setPrintState({ ...printState, isOpen: false })}
            type={printState.type}
            data={printState.data}
            title={printState.title}
          />
        )}
      </Suspense>
    </div>
  );
}

function AppContent() {
  const { t } = useTranslation();
  const {
    isAuthenticated,
    isLocked,
    isLoadingAuth,
    hasSuperAdmin,
    checkBootstrapStatus,
  } = useAuth();

  // Preload DashboardModule in parallel with auth bootstrap when a session token exists
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const token = localStorage.getItem('inbox_hms_access_token');
    const hash = window.location.hash;
    if (token && (!hash || hash === '#' || hash === '#dashboard')) {
      void import('./components/modules/DashboardModule');
    }
  }, []);

  const [resetToken, setResetToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const urlParams = new URLSearchParams(window.location.search);
    const queryToken = urlParams.get('resetToken') || urlParams.get('token');
    if (queryToken) return queryToken;

    if (window.location.hash.includes('token=')) {
      const qIndex = window.location.hash.indexOf('?');
      if (qIndex !== -1) {
        const hashParams = new URLSearchParams(window.location.hash.substring(qIndex));
        return hashParams.get('resetToken') || hashParams.get('token');
      }
    }
    return null;
  });

  const handleClearResetToken = () => {
    setResetToken(null);
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  };

  if (isLoadingAuth || hasSuperAdmin === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-sky-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs text-slate-500 font-medium tracking-wide">
            {t('common.initializing', 'Initializing Clinical Workstation Session...')}
          </p>
        </div>
      </div>
    );
  }

  // If a reset token is present in the URL, prioritize password reset workflow
  if (resetToken) {
    return (
      <Suspense fallback={<ModuleLoadingFallback />}>
        <ResetPasswordPage
          token={resetToken}
          onSuccess={handleClearResetToken}
          onRequestNewLink={handleClearResetToken}
        />
      </Suspense>
    );
  }

  if (!isAuthenticated) {
    if (hasSuperAdmin === false) {
      return (
        <Suspense fallback={<ModuleLoadingFallback />}>
          <FirstTimeSetupPage onComplete={() => checkBootstrapStatus()} />
        </Suspense>
      );
    }
    return <LoginPage />;
  }

  return (
    <>
      <MainLayout />
      {isLocked && <SessionLockModal />}
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <HMSProvider>
          <ToastProvider>
            <AppContent />
            {/* Toast stack for every screen (login, setup, password reset and the workstation),
                so a toast also survives a switch between them, e.g. on logout. */}
            <ToastContainer />
          </ToastProvider>
        </HMSProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
