import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { authApi, errorMessage } from "../services/api";
import type { User } from "../types";
import axios from "axios";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  loadError: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, fullName: string, password: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem("chatqa_token");
    if (!token) {
      setUser(null);
      setLoadError(null);
      setLoading(false);
      return;
    }
    try {
      setUser(await authApi.me());
      setLoadError(null);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        localStorage.removeItem("chatqa_token");
        setUser(null);
        setLoadError(null);
      } else {
        setLoadError(errorMessage(error));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    const result = await authApi.login({ email, password });
    localStorage.setItem("chatqa_token", result.access_token);
    setUser(result.user);
    setLoadError(null);
  };

  const register = async (email: string, fullName: string, password: string) => {
    await authApi.register({ email, full_name: fullName, password });
    await login(email, password);
  };

  const logout = () => {
    localStorage.removeItem("chatqa_token");
    setUser(null);
    setLoadError(null);
  };

  const value = useMemo(
    () => ({ user, loading, loadError, login, register, logout, refreshUser }),
    [user, loading, loadError, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
