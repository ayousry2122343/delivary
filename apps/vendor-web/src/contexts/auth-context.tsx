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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<VendorUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('vendor_access_token');
    if (token) {
      apiClient
        .get('/auth/me')
        .then((res) => setUser(res.data.data))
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
    const { data } = await apiClient.post('/auth/login', { email, password });
    localStorage.setItem('vendor_access_token', data.data.accessToken);
    localStorage.setItem('vendor_refresh_token', data.data.refreshToken);
    const me = await apiClient.get('/auth/me');
    setUser(me.data.data);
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
