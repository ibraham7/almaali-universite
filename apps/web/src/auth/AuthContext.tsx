import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';


import { loginRequest } from '../api/auth';
import { applyLanguage } from '../i18n';

import type {
  AuthUser,
  LoginRequest,
  SessionResponse,
} from '../types/auth';

// نتيجة خطوة كلمة السر: جلسة جاهزة، أو خطوة ثانية (رمز / إعداد المصادقة الثنائية).
export type LoginOutcome =
  | { kind: 'session'; user: AuthUser }
  | { kind: 'mfa'; token: string }
  | { kind: 'setup'; token: string };

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  login: (credentials: LoginRequest) => Promise<LoginOutcome>;
  startSession: (response: SessionResponse) => AuthUser;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(
  undefined,
);

function readStoredUser(): AuthUser | null {
  const storedUser = localStorage.getItem('auth_user');
  const token = localStorage.getItem('access_token');

  if (!storedUser || !token) {
    localStorage.removeItem('auth_user');
    localStorage.removeItem('access_token');

    return null;
  }

  try {
    return JSON.parse(storedUser) as AuthUser;
  } catch {
    localStorage.removeItem('auth_user');
    localStorage.removeItem('access_token');

    return null;
  }
}

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [user, setUser] = useState<AuthUser | null>(
    readStoredUser,
  );

  const startSession = (response: SessionResponse): AuthUser => {
    localStorage.setItem('access_token', response.access_token);
    localStorage.setItem('auth_user', JSON.stringify(response.user));
    setUser(response.user);
    // حساب لغته غير لغة هذا المتصفح: نعيد التحميل بلغته بعد أن تنتقل صفحة الدخول إلى وجهتها.
    setTimeout(() => applyLanguage(response.user.language), 0);
    return response.user;
  };

  const login = async (
    credentials: LoginRequest,
  ): Promise<LoginOutcome> => {
    const response = await loginRequest(credentials);

    if ('mfa_required' in response) return { kind: 'mfa', token: response.mfa_token };
    if ('mfa_setup_required' in response) return { kind: 'setup', token: response.mfa_token };
    return { kind: 'session', user: startSession(response) };
  };

  const logout = () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('auth_user');

    setUser(null);
  };

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      login,
      startSession,
      logout,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      'useAuth must be used inside AuthProvider',
    );
  }

  return context;
}