import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export interface User {
  id: string;
  email: string;
  name: string;
}

export interface AdminInfo {
  login: string;
  email: string;
}

interface Context {
  user: User | null;
  admin: AdminInfo | null;
  ready: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<Context | null>(null);

export async function post<T = { ok?: boolean; needsVerify?: boolean; verified?: boolean }>(
  path: string,
  body: Record<string, unknown>,
): Promise<{ status: number; data: T & { error?: string } }> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  return { status: response.status, data };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [admin, setAdmin] = useState<AdminInfo | null>(null);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/auth/me', { credentials: 'same-origin' });
      const body = (await response.json()) as { user: User | null; admin: AdminInfo | null };
      setUser(body.user || null);
      setAdmin(body.admin || null);
    } catch {
      setUser(null);
      setAdmin(null);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const signOut = useCallback(async () => {
    await post('/api/auth/logout', {});
    setUser(null);
    setAdmin(null);
  }, []);

  const value = useMemo(
    () => ({ user, admin, ready, refresh, signOut }),
    [user, admin, ready, refresh, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Context {
  const context = useContext(AuthContext);
  if (!context) throw new Error('missing provider');
  return context;
}
