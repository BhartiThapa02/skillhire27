import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { api } from "./api";
import type { Role, User } from "./types";
import { ErrorNote, Loading } from "./ui";

type Session = { user: User | null; csrf: string };
export const home = (user: User) => (user.role === "employer" ? "/employer" : "/matches");

export function useSession() {
  const query = useQuery({ queryKey: ["session"], queryFn: () => api<Session>("auth/session"), staleTime: Infinity });
  return { user: query.data?.user ?? null, loading: query.isPending, error: query.error, retry: query.refetch };
}

/** Sign-in, sign-up, demo and sign-out all replace the session and clear the last person's data. */
export function useAuth() {
  const client = useQueryClient();
  const navigate = useNavigate();
  return async (path: "login" | "register" | "demo" | "logout", body: unknown = {}, next?: string) => {
    const session = await api<Session>(`auth/${path}`, { method: "POST", body });
    client.removeQueries({ predicate: (q) => q.queryKey[0] !== "session" });
    navigate(next ?? (session.user ? home(session.user) : "/"));
    client.setQueryData(["session"], session);
  };
}

export function Private({ role, children }: { role?: Role; children: ReactNode }) {
  const { user, loading, error, retry } = useSession();
  const location = useLocation();
  if (loading) return <Loading />;
  if (error) return <div className="mx-auto max-w-5xl p-6"><ErrorNote error={error} retry={retry} /></div>;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  if (role && user.role !== role) return <Navigate to={home(user)} replace />;
  return children;
}