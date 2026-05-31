import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import apiClient from '../lib/api-client';

interface VendorUser {
  id: string;
  email: string;
  name: string;
  vendorId: string;
  vendorName: string;
  role: string;
}

interface AuthState {
  user: VendorUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

/**
 * Build the app user from the real API. `GET /auth/me` returns the account only
 * (no vendor info), so we additionally resolve the owned vendor via `GET /vendors/me`
 * to get vendorId + vendorName (used across the app, e.g. menu catalog calls). A
 * user who owns no vendor still authenticates — vendor fields stay empty.
 */
async function resolveUser(): Promise<VendorUser> {
  const me = (await apiClient.get('/auth/me')).data.data;
  let vendorId = '';
  let vendorName = '';
  try {
    const vendor = (await apiClient.get('/vendors/me')).data.data;
    vendorId = vendor.id;
    vendorName = vendor.nameEn;
  } catch {
    // user may not own a vendor — leave vendor fields empty
  }
  return {
    id: me.id,
    email: me.email ?? '',
    name: me.fullName ?? me.email ?? '',
    role: me.role,
    vendorId,
    vendorName,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<VendorUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('vendor_access_token');
    if (token) {
      resolveUser()
        .then(setUser)
        .catch(() => {
          localStorage.removeItem('vendor_access_token');
          localStorage.removeItem('vendor_refresh_token');
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const login = async (email: string, password: string) => {
    const { data } = await apiClient.post('/auth/email/login', { email, password });
    localStorage.setItem('vendor_access_token', data.data.accessToken);
    localStorage.setItem('vendor_refresh_token', data.data.refreshToken);
    setUser(await resolveUser());
  };

  const logout = () => {
    localStorage.removeItem('vendor_access_token');
    localStorage.removeItem('vendor_refresh_token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
}
