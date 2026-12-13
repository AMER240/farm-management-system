"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, setAccessToken, setUnauthorizedHandler } from "@/lib/api/client";
import type { LoginRequest, LoginResponse, User } from "@/types/users";

interface SessionState {
  user: User | null;
  /** True after the server rejected a running session, until the next login. */
  isExpired: boolean;
}

interface Session extends SessionState {
  login: (credentials: LoginRequest) => Promise<User>;
  logout: () => void;
  /** Reloads the signed-in user, e.g. after they edited their own account. */
  refreshUser: () => Promise<void>;
}

const SIGNED_OUT: SessionState = { user: null, isExpired: false };
const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const context = useContext(SessionContext);
  if (!context) throw new Error("useSession must be used inside <SessionProvider>");
  return context;
}

/** Returns the active session when inside <SessionProvider>, or null otherwise. */
export function useOptionalSession(): Session | null {
  return useContext(SessionContext);
}

/** The signed-in user. Only for components inside the protected layout. */
export function useCurrentUser(): User {
  const { user } = useSession();
  if (!user) throw new Error("useCurrentUser needs a signed-in user");
  return user;
}

/** Keeps the session in memory. A page reload signs the user out, which issue #11 accepts. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>(SIGNED_OUT);

  useEffect(
    () =>
      setUnauthorizedHandler(() => {
        setAccessToken(null);
        setState({ user: null, isExpired: true });
      }),
    [],
  );

  const login = useCallback(async (credentials: LoginRequest) => {
    const { accessToken, user } = await api.post<LoginResponse>("/auth/login", credentials);
    setAccessToken(accessToken);
    setState({ user, isExpired: false });
    return user;
  }, []);

  const logout = useCallback(() => {
    setAccessToken(null);
    setState(SIGNED_OUT);
  }, []);

  const refreshUser = useCallback(async () => {
    const user = await api.get<User>("/auth/me");
    // Ignore the answer if the user signed out or changed in the meantime.
    setState((current) => (current.user?.id === user.id ? { ...current, user } : current));
  }, []);

  const session = useMemo(
    () => ({ ...state, login, logout, refreshUser }),
    [state, login, logout, refreshUser],
  );
  return <SessionContext value={session}>{children}</SessionContext>;
}
