import { useState, type ReactNode } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { home, useAuth, useSession } from "../session";
import type { Role } from "../types";
import { Button, ErrorNote, fieldErrors, Page, TextField } from "../ui";
import { DemoButtons } from "./landing";

/** Only follow links inside this site after signing in. */
const safeNext = (value: string | null) => (value && /^\/(?![/\\])/.test(value) ? value : undefined);

function Shell({ title, children }: { title: string; children: ReactNode }) {
  const { user } = useSession();
  const [params] = useSearchParams();
  if (user) return <Navigate to={safeNext(params.get("next")) ?? home(user)} replace />;
  return (
    <Page title={title}>
      <div className="grid gap-14 lg:grid-cols-[24rem_1fr]">{children}
        <div className="h-fit rounded-lg bg-paper p-7"><h2 className="text-2xl">Just looking around?</h2><p className="mt-2 mb-5 max-w-prose text-mute">Open a private demo with sample data. It takes one click and needs no email.</p><DemoButtons /></div>
      </div>
    </Page>
  );
}

function useForm(path: "login" | "register") {
  const auth = useAuth();
  const [params] = useSearchParams();
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const submit = (body: unknown) => { setBusy(true); setError(null); auth(path, body, safeNext(params.get("next"))).catch((e) => { setError(e); setBusy(false); }); };
  return { submit, error, busy, fields: fieldErrors(error) };
}

export function Login() {
  const { submit, error, busy } = useForm("login");
  const [params] = useSearchParams();
  return (
    <Shell title="Log in">
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); submit(Object.fromEntries(new FormData(e.currentTarget))); }}>
        <ErrorNote error={error} />
        <TextField label="Email" name="email" type="email" autoComplete="email" required />
        <TextField label="Password" name="password" type="password" autoComplete="current-password" required />
        <Button type="submit" busy={busy} className="w-full">Log in</Button>
        <p>New here? <Link className="font-semibold text-peacock underline" to={`/register?${params}`}>Create an account</Link></p>
      </form>
    </Shell>
  );
}

export function Register() {
  const { submit, error, busy, fields } = useForm("register");
  const [params] = useSearchParams();
  const [picked, setRole] = useState<Role | null>(null);
  const role: Role = picked ?? (params.get("role") === "employer" ? "employer" : "candidate");
  return (
    <Shell title="Create your account">
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); submit({ ...Object.fromEntries(new FormData(e.currentTarget)), role }); }}>
        <ErrorNote error={error} />
        <fieldset><legend className="mb-1.5 font-semibold">I'm here to</legend>
          <div className="grid grid-cols-2 gap-2">{([["candidate", "Find a job"], ["employer", "Hire people"]] as const).map(([value, text]) => (
            <label key={value} className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-md border px-3 font-medium has-focus-visible:outline-3 has-focus-visible:outline-marigold ${role === value ? "border-peacock bg-peacock-soft" : "border-[#8ba3a3]"}`}><input type="radio" name="role" className="accent-peacock" checked={role === value} onChange={() => setRole(value)} />{text}</label>
          ))}</div>
        </fieldset>
        <TextField label="Full name" name="name" autoComplete="name" maxLength={120} required error={fields.name} />
        <TextField label="Email" name="email" type="email" autoComplete="email" required error={fields.email} />
        <TextField label="Password" name="password" type="password" autoComplete="new-password" minLength={8} required hint="At least 8 characters. Avoid common passwords." error={fields.password} />
        <Button type="submit" busy={busy} className="w-full">Create account</Button>
        <p>Already have one? <Link className="font-semibold text-peacock underline" to={`/login?${params}`}>Log in</Link></p>
      </form>
    </Shell>
  );
}