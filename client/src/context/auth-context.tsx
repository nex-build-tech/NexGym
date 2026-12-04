import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";

export type UserRole = "super_admin" | "owner" | "manager" | "front_desk" | "trainer";

export interface AuthSession {
  userId: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  isSuperAdmin: boolean;
  orgId: string;
  branchId: string;
  orgName: string;
  branchName: string;
  brandColor: string;
  isDemoMode: boolean;
}

export interface Branch {
  id: string;
  org_id: string;
  name: string;
  code: string;
  city: string | null;
  receipt_prefix: string;
  is_active: number;
}

interface AuthContextValue {
  session: AuthSession | null;
  branches: Branch[];
  loading: boolean;
  refreshSession: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const data = await apiFetch<{ session: AuthSession; branches: Branch[] }>("/api/auth/me");
      setSession(data.session);
      setBranches(data.branches);
    } catch {
      setSession(null);
      setBranches([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const signOut = useCallback(async () => {
    await apiFetch("/api/auth/logout", { method: "POST" });
    setSession(null);
    setBranches([]);
  }, []);

  return (
    <AuthContext.Provider value={{ session, branches, loading, refreshSession, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
