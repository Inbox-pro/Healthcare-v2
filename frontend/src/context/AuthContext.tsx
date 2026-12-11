import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { User, UserRole, AuthUser, PermissionString } from '../types/hms';
import { setStoredAuthToken, getStoredAuthToken, tryRefreshToken } from '../services/apiClient';
import {
  FINAL_HMS_ROLES,
  ROLE_CONFIGS,
  hasPermission as checkPermission,
  canAccessModule as checkModuleAccess,
  canAccessPatientRecord,
  canEditPatientRecord,
  canDeletePatientRecord,
  canManageDoctorAvailability,
  canManageUsers,
  canManageRolesAndPermissions,
  canCreatePatientRecord,
  canPerform,
} from '../utils/rbac';

export const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes inactivity lock

export interface RolePermission {
  canViewDashboard: boolean;
  allowedModules: string[];
  canManageUsers: boolean;
  canEditClinicalNotes: boolean;
  canPrescribeMeds: boolean;
  canDispensePharmacy: boolean;
  canVerifyLab: boolean;
  canManageBilling: boolean;
  canManageBeds: boolean;
  canEditSettings: boolean;
}

export const ROLE_PERMISSIONS: Record<UserRole, RolePermission> = {
  super_admin: {
    canViewDashboard: true,
    allowedModules: ROLE_CONFIGS.super_admin.allowedModules,
    canManageUsers: true,
    canEditClinicalNotes: true,
    canPrescribeMeds: true,
    canDispensePharmacy: true,
    canVerifyLab: true,
    canManageBilling: true,
    canManageBeds: true,
    canEditSettings: true,
  },
  hospital_admin: {
    canViewDashboard: true,
    allowedModules: ROLE_CONFIGS.hospital_admin.allowedModules,
    canManageUsers: true,
    canEditClinicalNotes: true,
    canPrescribeMeds: true,
    canDispensePharmacy: true,
    canVerifyLab: true,
    canManageBilling: true,
    canManageBeds: true,
    canEditSettings: true,
  },
  doctor: {
    canViewDashboard: true,
    allowedModules: ROLE_CONFIGS.doctor.allowedModules,
    canManageUsers: false,
    canEditClinicalNotes: true,
    canPrescribeMeds: true,
    canDispensePharmacy: false,
    canVerifyLab: false,
    canManageBilling: false,
    canManageBeds: false,
    canEditSettings: false,
  },
  nurse: {
    canViewDashboard: true,
    allowedModules: ROLE_CONFIGS.nurse.allowedModules,
    canManageUsers: false,
    canEditClinicalNotes: false,
    canPrescribeMeds: false,
    canDispensePharmacy: false,
    canVerifyLab: false,
    canManageBilling: false,
    canManageBeds: true,
    canEditSettings: false,
  },
  receptionist: {
    canViewDashboard: true,
    allowedModules: ROLE_CONFIGS.receptionist.allowedModules,
    canManageUsers: false,
    canEditClinicalNotes: false,
    canPrescribeMeds: false,
    canDispensePharmacy: false,
    canVerifyLab: false,
    canManageBilling: true,
    canManageBeds: false,
    canEditSettings: false,
  },
  pharmacist: {
    canViewDashboard: true,
    allowedModules: ROLE_CONFIGS.pharmacist.allowedModules,
    canManageUsers: false,
    canEditClinicalNotes: false,
    canPrescribeMeds: false,
    canDispensePharmacy: true,
    canVerifyLab: false,
    canManageBilling: false,
    canManageBeds: false,
    canEditSettings: false,
  },
  accountant: {
    canViewDashboard: true,
    allowedModules: ROLE_CONFIGS.accountant.allowedModules,
    canManageUsers: false,
    canEditClinicalNotes: false,
    canPrescribeMeds: false,
    canDispensePharmacy: false,
    canVerifyLab: false,
    canManageBilling: true,
    canManageBeds: false,
    canEditSettings: false,
  },
  insurance_staff: {
    canViewDashboard: true,
    allowedModules: ROLE_CONFIGS.insurance_staff.allowedModules,
    canManageUsers: false,
    canEditClinicalNotes: false,
    canPrescribeMeds: false,
    canDispensePharmacy: false,
    canVerifyLab: false,
    canManageBilling: false,
    canManageBeds: false,
    canEditSettings: false,
  },
  patient: {
    canViewDashboard: false,
    allowedModules: ROLE_CONFIGS.patient.allowedModules,
    canManageUsers: false,
    canEditClinicalNotes: false,
    canPrescribeMeds: false,
    canDispensePharmacy: false,
    canVerifyLab: false,
    canManageBilling: false,
    canManageBeds: false,
    canEditSettings: false,
  },
};

export const NO_PERMISSIONS: RolePermission = {
  canViewDashboard: false,
  allowedModules: [],
  canManageUsers: false,
  canEditClinicalNotes: false,
  canPrescribeMeds: false,
  canDispensePharmacy: false,
  canVerifyLab: false,
  canManageBilling: false,
  canManageBeds: false,
  canEditSettings: false,
};

export function getRolePermissions(role: UserRole | string | undefined | null): RolePermission {
  if (role && Object.prototype.hasOwnProperty.call(ROLE_PERMISSIONS, role)) {
    return ROLE_PERMISSIONS[role as UserRole];
  }
  return NO_PERMISSIONS;
}

export const ALLOWED_DEMO_ROLES: UserRole[] = FINAL_HMS_ROLES;

export interface AuthContextType {
  currentUser: AuthUser;
  user: AuthUser;
  role: UserRole;
  isAuthenticated: boolean;
  isLoadingAuth: boolean;
  hasSuperAdmin: boolean | null;
  checkBootstrapStatus: () => Promise<boolean>;
  isLocked: boolean;
  lastActivity: number;
  currentPatientId: string | null;
  isPatient: boolean;
  lockSession: () => void;
  unlockSession: (credential: string) => Promise<boolean>;
  ROLE_PERMISSIONS: typeof ROLE_PERMISSIONS;
  ALLOWED_DEMO_ROLES: typeof ALLOWED_DEMO_ROLES;
  switchRole: (role: UserRole) => void;
  switchUser: (userId: string) => void;
  login: (email: string, password?: string, role?: UserRole) => Promise<{ success: boolean; error?: string }>;
  loginAs: (email: string) => boolean;
  logout: () => void;
  setAuthenticated: (val: boolean) => void;
  permissions: RolePermission;
  demoUsers: User[];
  isRoleAllowed: (moduleId: string) => boolean;
  hasPermission: (permission: PermissionString) => boolean;
  canAccessPatient: (patientId: string, assignedDoctorId?: string) => boolean;
  canCreatePatient: () => boolean;
  canEditPatient: (patientId: string) => boolean;
  canDeletePatient: () => boolean;
  canPerform: (action: string, moduleId?: string) => boolean;
  canManageDoctorSchedule: (targetDoctorId?: string, action?: 'view' | 'create' | 'edit' | 'delete' | 'block' | 'unblock') => boolean;
  canManageStaff: () => boolean;
  canManageRBAC: () => boolean;
  doctorModuleOverride?: string[] | null;
  updateDoctorPermissions: (modules: string[]) => void;
}

const defaultUnauthenticatedUser: AuthUser = {
  id: '',
  name: 'Institutional Staff',
  email: '',
  role: 'doctor',
  department: 'General Staff',
  isLocked: false,
  lastActivity: Date.now(),
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<AuthUser>(() => {
    const saved = localStorage.getItem('inbox_hms_auth_user');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.email && parsed.role) {
          return {
            ...parsed,
            isLocked: false,
            lastActivity: Date.now(),
          };
        }
      } catch (e) {
        console.error('Failed to parse cached auth user:', e);
      }
    }
    return defaultUnauthenticatedUser;
  });

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    const token = getStoredAuthToken();
    const savedAuth = localStorage.getItem('inbox_hms_auth');
    return Boolean(token && savedAuth === 'true');
  });

  const [isLoadingAuth, setIsLoadingAuth] = useState<boolean>(true);
  const [hasSuperAdmin, setHasSuperAdmin] = useState<boolean | null>(null);

  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [lastActivity, setLastActivity] = useState<number>(Date.now());
  const lastActivityRef = useRef<number>(Date.now());

  const checkBootstrapStatus = async (): Promise<boolean> => {
    try {
      const res = await fetch('/api/auth/bootstrap/status');
      if (res.ok) {
        const body = await res.json();
        const exists = Boolean(body?.data?.hasSuperAdmin);
        setHasSuperAdmin(exists);
        return exists;
      }
    } catch (err) {
      console.warn('[AuthContext] Failed to check bootstrap status:', err);
    }
    // Fallback safely to true
    setHasSuperAdmin(true);
    return true;
  };

  // Bootstrap real auth status with backend on application startup
  useEffect(() => {
    let isMounted = true;

    const bootstrapAuth = async () => {
      // First, verify whether a Super Admin has been established in the database
      await checkBootstrapStatus();

      const token = getStoredAuthToken();
      if (!token) {
        if (isMounted) {
          setIsAuthenticated(false);
          setIsLoadingAuth(false);
        }
        return;
      }

      try {
        let activeToken = token;
        let res = await fetch('/api/auth/me', {
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${activeToken}`,
          },
        });

        // If access token expired, attempt session refresh before logging out
        if (res.status === 401) {
          const newToken = await tryRefreshToken();
          if (newToken) {
            activeToken = newToken;
            res = await fetch('/api/auth/me', {
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${activeToken}`,
              },
            });
          }
        }

        if (res.ok) {
          const body = await res.json();
          if (body?.data?.user && isMounted) {
            const u = body.data.user;
            const liveUser: AuthUser = {
              id: u.id || u.customId,
              name: u.name,
              email: u.email,
              role: u.role,
              hospitalId: u.hospitalId,
              doctorId: u.doctorId,
              patientId: u.patientCode || u.patientId,
              doctorCode: u.doctorCode,
              department: u.department || 'Hospital Administration',
              phone: u.phone,
              avatar: u.avatar,
              isLocked: false,
              lastActivity: Date.now(),
            };
            setCurrentUser(liveUser);
            setIsAuthenticated(true);
            localStorage.setItem('inbox_hms_auth', 'true');
            localStorage.setItem('inbox_hms_auth_user', JSON.stringify(liveUser));
          } else if (isMounted) {
            logout();
          }
        } else if (isMounted) {
          // Token and refresh both failed
          logout();
        }
      } catch (err) {
        console.warn('[AuthContext] Verification error:', err);
        if (isMounted) {
          logout();
        }
      } finally {
        if (isMounted) {
          setIsLoadingAuth(false);
        }
      }
    };

    bootstrapAuth();

    return () => {
      isMounted = false;
    };
  }, []);

  // Inactivity interval check
  useEffect(() => {
    if (!isAuthenticated || isLocked) return;

    const interval = setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      if (elapsed >= INACTIVITY_TIMEOUT_MS) {
        setIsLocked(true);
        setCurrentUser((prev) => ({ ...prev, isLocked: true }));
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [isAuthenticated, isLocked]);

  // Window user activity listeners
  useEffect(() => {
    if (!isAuthenticated || isLocked) return;

    const events = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    const onUserActivity = () => {
      const now = Date.now();
      if (now - lastActivityRef.current > 5000) {
        lastActivityRef.current = now;
        setLastActivity(now);
      }
    };

    events.forEach((evt) => window.addEventListener(evt, onUserActivity, { passive: true }));
    return () => {
      events.forEach((evt) => window.removeEventListener(evt, onUserActivity));
    };
  }, [isAuthenticated, isLocked]);

  // Sync session state to storage
  useEffect(() => {
    if (isAuthenticated && currentUser.email) {
      const userToSave: AuthUser = {
        ...currentUser,
        isLocked,
        lastActivity,
      };
      localStorage.setItem('inbox_hms_auth_user', JSON.stringify(userToSave));
    }
  }, [currentUser, isLocked, lastActivity, isAuthenticated]);

  useEffect(() => {
    localStorage.setItem('inbox_hms_auth', String(isAuthenticated));
  }, [isAuthenticated]);

  const lockSession = () => {
    setIsLocked(true);
    setCurrentUser((prev) => ({ ...prev, isLocked: true }));
  };

  const unlockSession = async (credential: string): Promise<boolean> => {
    const cred = credential ? credential.trim() : '';
    if (!cred || !currentUser?.email) {
      return false;
    }

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: currentUser.email,
          password: cred,
        }),
      });

      const body = await response.json();
      if (response.ok && body.success) {
        if (body.data?.accessToken) {
          setStoredAuthToken(body.data.accessToken);
        }
        // The refresh token is set by the backend as an HttpOnly cookie; never persist it in JS storage.
        const now = Date.now();
        setIsLocked(false);
        lastActivityRef.current = now;
        setLastActivity(now);
        setCurrentUser((prev) => ({ ...prev, isLocked: false, lastActivity: now }));
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const switchRole = (_newRole: UserRole) => {
    console.warn('[Security] Persona switching is disabled in production mode. Please log in with the desired account credentials.');
  };

  const switchUser = (_userId: string) => {
    console.warn('[Security] Persona switching is disabled in production mode. Please log in with the desired account credentials.');
  };

  const loginAs = (_email: string) => {
    console.warn('[Security] Quick access switching is disabled in production mode.');
    return false;
  };

  const login = async (
    email: string,
    password?: string,
    _role?: UserRole
  ): Promise<{ success: boolean; error?: string }> => {
    const trimmedEmail = email ? email.trim() : '';
    const trimmedPassword = password ? password.trim() : '';

    if (!trimmedEmail) {
      return { success: false, error: 'Please enter your institutional email address.' };
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      return { success: false, error: 'Please enter a valid email address.' };
    }

    if (!trimmedPassword) {
      return { success: false, error: 'Please enter your account password.' };
    }

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          password: trimmedPassword,
        }),
      });

      const body = await response.json();

      if (!response.ok || !body.success) {
        const errorMsg =
          body?.message || body?.error || 'Authentication failed. Please verify your email and password.';
        return {
          success: false,
          error: Array.isArray(errorMsg) ? errorMsg.join(', ') : String(errorMsg),
        };
      }

      const { user: backendUser, accessToken } = body.data;

      // Store the access token only. The refresh token is set by the backend as an
      // HttpOnly cookie and is never persisted in JS-readable storage.
      setStoredAuthToken(accessToken);

      const now = Date.now();
      const authUser: AuthUser = {
        id: backendUser.id || backendUser.customId,
        name: backendUser.name,
        email: backendUser.email,
        role: backendUser.role,
        hospitalId: backendUser.hospitalId,
        doctorId: backendUser.doctorId,
        patientId: backendUser.patientCode || backendUser.patientId,
        doctorCode: backendUser.doctorCode,
        department: backendUser.department || 'Hospital Administration',
        phone: backendUser.phone,
        avatar: backendUser.avatar,
        status: backendUser.status || 'Active',
        isLocked: false,
        lastActivity: now,
      };

      setDoctorModuleOverride(null);
      setCurrentUser(authUser);
      setIsAuthenticated(true);
      setIsLocked(false);
      lastActivityRef.current = now;
      setLastActivity(now);

      localStorage.setItem('inbox_hms_auth', 'true');
      localStorage.setItem('inbox_hms_auth_user', JSON.stringify(authUser));

      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Network error: Unable to reach the authentication service.',
      };
    }
  };

  const logout = () => {
    // The HttpOnly refresh cookie identifies the session; the backend revokes it and clears the cookie.
    fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({}),
    }).catch(() => {});

    setStoredAuthToken(null);
    localStorage.removeItem('inbox_hms_refresh_token');
    localStorage.removeItem('inbox_hms_auth_user');
    localStorage.removeItem('inbox_hms_user');
    localStorage.setItem('inbox_hms_auth', 'false');

    setDoctorModuleOverride(null);
    setIsAuthenticated(false);
    setIsLocked(false);
    setCurrentUser(defaultUnauthenticatedUser);
  };

  const setAuthenticated = (val: boolean) => {
    setIsAuthenticated(val);
  };

  const [doctorModuleOverride, setDoctorModuleOverride] = useState<string[] | null>(null);

  const basePermissions = getRolePermissions(currentUser.role);
  const permissions: RolePermission =
    currentUser.role === 'doctor' && doctorModuleOverride !== null
      ? { ...basePermissions, allowedModules: doctorModuleOverride }
      : basePermissions;

  const isRoleAllowed = (moduleId: string): boolean => {
    if (!isAuthenticated) return false;
    if (moduleId === 'hospital' || moduleId === 'documents') return false;
    if (currentUser.role === 'doctor' && doctorModuleOverride !== null) {
      const normalized = moduleId === 'lab' ? 'laboratory' : moduleId === 'laboratory' ? 'lab' : moduleId;
      return doctorModuleOverride.includes(moduleId) || doctorModuleOverride.includes(normalized);
    }
    return checkModuleAccess(currentUser, moduleId);
  };

  const hasPerm = (permission: PermissionString): boolean => {
    if (!isAuthenticated) return false;
    return checkPermission(currentUser, permission);
  };

  const isPatient = currentUser.role === 'patient';
  const currentPatientId = isPatient ? (currentUser.patientId || currentUser.patientCode || null) : null;

  const handleUpdateDoctorPermissions = (modules: string[]) => {
    setDoctorModuleOverride([...modules]);
  };

  const effectiveRolePermissions =
    doctorModuleOverride !== null
      ? {
          ...ROLE_PERMISSIONS,
          doctor: {
            ...ROLE_PERMISSIONS.doctor,
            allowedModules: doctorModuleOverride,
          },
        }
      : ROLE_PERMISSIONS;

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        user: currentUser,
        role: currentUser.role,
        isAuthenticated,
        isLoadingAuth,
        hasSuperAdmin,
        checkBootstrapStatus,
        isLocked,
        lastActivity,
        currentPatientId,
        isPatient,
        lockSession,
        unlockSession,
        ROLE_PERMISSIONS: effectiveRolePermissions,
        ALLOWED_DEMO_ROLES,
        switchRole,
        switchUser,
        login,
        loginAs,
        logout,
        setAuthenticated,
        permissions,
        demoUsers: [],
        isRoleAllowed,
        hasPermission: hasPerm,
        canAccessPatient: (patientId: string, assignedDoctorId?: string) =>
          canAccessPatientRecord(currentUser, patientId, assignedDoctorId),
        canCreatePatient: () => canCreatePatientRecord(currentUser),
        canEditPatient: (patientId: string) => canEditPatientRecord(currentUser, patientId),
        canDeletePatient: () => canDeletePatientRecord(currentUser),
        canPerform: (action: string, moduleId?: string) => canPerform(currentUser, action, moduleId),
        canManageDoctorSchedule: (targetDoctorId?: string, action?: any) =>
          canManageDoctorAvailability(currentUser, targetDoctorId, action),
        canManageStaff: () => canManageUsers(currentUser),
        canManageRBAC: () => canManageRolesAndPermissions(currentUser),
        doctorModuleOverride,
        updateDoctorPermissions: handleUpdateDoctorPermissions,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
