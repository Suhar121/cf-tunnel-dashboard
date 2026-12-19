"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { AuthStatus, UNAUTHORIZED_EVENT, fetchAuthStatus, login, logout, signup } from "@/lib/api";
import { BrandMark } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface AuthContextValue {
  username: string | null;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({ username: null, signOut: async () => {} });
export const useAuth = () => useContext(AuthContext);

/**
 * Shows sign-up (first visit, no account yet), login, or the app.
 * Any 401 from the API brings the login page back.
 */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [unreachable, setUnreachable] = useState(false);

  const refresh = useCallback(() => {
    fetchAuthStatus()
      .then((s) => {
        setStatus(s);
        setUnreachable(false);
      })
      .catch(() => setUnreachable(true));
  }, []);

  useEffect(() => {
    refresh();
    const onUnauthorized = () => setStatus((s) => (s ? { ...s, authenticated: false, username: null } : s));
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [refresh]);

  const signOut = async () => {
    await logout().catch(() => {});
    refresh();
  };

  if (unreachable) {
    return (
      <Centered>
        <p className="text-sm text-fg-2">Can&rsquo;t reach the panel.</p>
        <Button size="sm" variant="secondary" className="mt-4" onClick={refresh}>
          Try again
        </Button>
      </Centered>
    );
  }

  if (!status) {
    return (
      <Centered>
        <RefreshCw className="size-5 animate-spin text-fg-3" />
      </Centered>
    );
  }

  if (!status.authenticated) {
    return <AuthForm mode={status.has_users ? "login" : "signup"} onDone={refresh} />;
  }

  return <AuthContext.Provider value={{ username: status.username, signOut }}>{children}</AuthContext.Provider>;
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-fg">{children}</div>;
}

function AuthForm({ mode, onDone }: { mode: "login" | "signup"; onDone: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isSignup = mode === "signup";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSignup && password !== confirm) {
      setError("The passwords don't match");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await (isSignup ? signup : login)(username.trim(), password);
      onDone();
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Centered>
      <div className="rise w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2.5">
          <BrandMark />
          <span className="text-[15px] font-semibold">Tunnels</span>
        </div>
        <h1 className="text-xl font-medium">{isSignup ? "Create the panel account" : "Log in"}</h1>
        <p className="mt-1 text-[13px] text-fg-2">
          {isSignup
            ? "No account exists yet. The account you create now is the only one; sign-up closes after this."
            : "Log in to manage this server."}
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          {error && <div className="rounded-lg border border-err/25 bg-err/5 px-3 py-2.5 text-[13px] text-err">{error}</div>}
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium">Username</span>
            <Input
              autoFocus
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              minLength={3}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 flex items-baseline justify-between">
              <span className="text-[13px] font-medium">Password</span>
              {isSignup && <span className="text-xs text-fg-3">At least 8 characters</span>}
            </span>
            <Input
              type="password"
              autoComplete={isSignup ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={isSignup ? 8 : undefined}
            />
          </label>
          {isSignup && (
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium">Confirm password</span>
              <Input
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
              />
            </label>
          )}
          <Button type="submit" className="w-full" isLoading={busy} disabled={busy}>
            {isSignup ? "Create account" : "Log in"}
          </Button>
        </form>
      </div>
    </Centered>
  );
}
