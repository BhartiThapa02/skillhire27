import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import {
  createContext, useCallback, useContext, useEffect, useId, useRef, useState,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode,
} from "react";
import { api, ApiError } from "./api";
import { STATUS } from "./format";
import type { Match, SkillMatch, Status } from "./types";

const looks = {
  primary: "bg-peacock text-white hover:bg-peacock-dark",
  accent: "bg-marigold text-ink hover:bg-[#ffc44d]",
  plain: "border border-[#8ba3a3] bg-white text-ink hover:bg-paper",
  danger: "border border-coral bg-white text-coral hover:bg-coral-soft",
  quiet: "text-peacock underline-offset-4 hover:underline",
};
export const button = (look: keyof typeof looks = "primary") =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-md font-semibold disabled:cursor-not-allowed disabled:opacity-55 ${look === "quiet" ? "" : "px-4 py-2"} ${looks[look]}`;

export function Button({ look, busy, className = "", children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof looks; busy?: boolean }) {
  return <button type="button" {...rest} disabled={rest.disabled || busy} className={`${button(look)} ${className}`}>{busy ? "One moment…" : children}</button>;
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode }) {
  const id = useId();
  const note = error || hint;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-semibold">{label}</label>
      {children({ id, "aria-describedby": note ? `${id}-note` : undefined, "aria-invalid": error ? true : undefined })}
      {note && <p id={`${id}-note`} className={`mt-1.5 text-sm ${error ? "font-medium text-coral" : "text-mute"}`}>{note}</p>}
    </div>
  );
}

export function TextField({ label, hint, error, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }) {
  return <Field label={label} hint={hint} error={error}>{(props) => <input className="field" {...rest} {...props} />}</Field>;
}

export function ErrorNote({ error, retry }: { error: unknown; retry?: () => void }) {
  if (!error) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-4 rounded-md bg-coral-soft px-4 py-3 text-coral">
      <span className="font-medium">{error instanceof ApiError ? error.message : "Something went wrong. Try again."}</span>
      {retry && <button onClick={() => retry()} className="font-semibold underline underline-offset-4">Try again</button>}
    </div>
  );
}

export const Loading = () => <p role="status" className="mx-auto max-w-6xl px-5 py-16 text-mute">Loading…</p>;

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="rounded-lg border border-dashed border-[#8ba3a3] px-6 py-10"><h3 className="text-xl">{title}</h3><div className="mt-2 max-w-prose text-mute">{children}</div></div>;
}

export function Page({ title, intro, actions, children }: { title: string; intro?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  useEffect(() => { document.title = `${title} | SkillHire27`; }, [title]);
  return (
    <main id="main" className="mx-auto max-w-6xl px-5 py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-4xl">{title}</h1>{intro && <div className="mt-2 max-w-prose text-lg text-mute">{intro}</div>}</div>
        {actions}
      </div>
      {children}
    </main>
  );
}

const statusLook: Record<Status, string> = {
  applied: "bg-paper text-ink border-line", shortlisted: "bg-marigold-soft text-ink border-marigold",
  interview: "bg-marigold text-ink border-marigold", hired: "bg-peacock text-white border-peacock",
  rejected: "bg-coral-soft text-coral border-coral-soft", withdrawn: "bg-white text-mute border-line",
};
export const StatusTag = ({ status }: { status: Status }) => (
  <span className={`inline-block rounded border px-2 py-0.5 text-sm font-semibold whitespace-nowrap ${statusLook[status]}`}>{STATUS[status]}</span>
);

const words = { have: "has it", related: "close skill", missing: "gap" };
/** The bar used everywhere a match appears: one segment for each required skill. */
export function MatchStrip({ match, className = "" }: { match: Pick<Match, "score" | "skills">; className?: string }) {
  const have = match.skills.filter((s) => s.state === "have").length;
  return (
    <div className={className} role="img" aria-label={`${match.score}% match. ${match.skills.map((s) => `${s.name}: ${words[s.state]}`).join(", ")}`}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <span className="font-display text-xl leading-none font-bold tabular-nums">{match.score}%</span>
        <span className="text-sm text-mute">{have} of {match.skills.length} skills</span>
      </div>
      <div className="flex gap-0.5">{match.skills.map((s) => <span key={s.name} title={`${s.name}: ${words[s.state]}`} className={`seg seg-${s.state}`} />)}</div>
    </div>
  );
}

export function SkillList({ skills }: { skills: SkillMatch[] }) {
  return (
    <ul className="space-y-1.5">
      {skills.map((s) => (
        <li key={s.name} className="flex items-center gap-2.5">
          <span aria-hidden className={`seg seg-${s.state} size-3.5! min-w-0! flex-none! rounded-[3px]!`} />
          <span className="font-medium">{s.name}</span>
          <span className="text-sm text-mute">{s.state === "related" ? `close to ${s.via}` : s.state === "missing" ? "not on profile" : ""}</span>
        </li>
      ))}
    </ul>
  );
}

export function SkillPicker({ label, hint, error, value, onChange }: { label: string; hint?: string; error?: string; value: string[]; onChange: (skills: string[]) => void }) {
  const [text, setText] = useState("");
  const { data: known = [] } = useQuery({ queryKey: ["skills"], queryFn: () => api<string[]>("skills"), staleTime: Infinity });
  const list = useId();
  const add = (raw: string) => {
    const fresh = raw.split(",").map((s) => s.trim()).filter(Boolean).map((s) => known.find((k) => k.toLowerCase() === s.toLowerCase()) ?? s)
      .filter((s) => !value.some((v) => v.toLowerCase() === s.toLowerCase()));
    if (fresh.length) onChange([...value, ...new Set(fresh)]);
    setText("");
  };
  return (
    <Field label={label} hint={hint ?? "Type a skill and press Enter."} error={error}>
      {(props) => (
        <div>
          {value.length > 0 && (
            <ul className="mb-2 flex flex-wrap gap-2">
              {value.map((s) => (
                <li key={s} className="flex items-center rounded bg-peacock-soft pl-2.5 font-medium">
                  {s}<button type="button" aria-label={`Remove ${s}`} className="p-2 hover:text-coral" onClick={() => onChange(value.filter((v) => v !== s))}><X size={15} /></button>
                </li>
              ))}
            </ul>
          )}
          <input
            className="field" list={list} value={text} maxLength={80} {...props} onBlur={() => add(text)}
            onChange={(e) => (e.target.value.endsWith(",") ? add(e.target.value) : setText(e.target.value))}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(text); } }}
          />
          <datalist id={list}>{known.filter((k) => !value.includes(k)).map((k) => <option key={k} value={k} />)}</datalist>
        </div>
      )}
    </Field>
  );
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const el = ref.current; el?.showModal(); return () => el?.close(); }, []);
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onClose(); }} aria-label={title} className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-lg p-6 text-ink backdrop:bg-ink/60">
      <div className="mb-5 flex items-start justify-between gap-4"><h2 className="text-2xl">{title}</h2><button aria-label="Close" className="-m-2 p-2" onClick={onClose}><X /></button></div>
      {children}
    </dialog>
  );
}

const ToastContext = createContext<(text: string) => void>(() => {});
export const useToast = () => useContext(ToastContext);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [text, setText] = useState("");
  const timer = useRef(0);
  const show = useCallback((message: string) => { setText(message); clearTimeout(timer.current); timer.current = window.setTimeout(() => setText(""), 4500); }, []);
  return (
    <ToastContext value={show}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-5 z-50 flex justify-center">{text && <p className="rounded-md bg-ink px-5 py-3 font-medium text-white">{text}</p>}</div>
    </ToastContext>
  );
}

/** Failed saves show the problem next to the right field, and anything else at the top. */
export const fieldErrors = (error: unknown) => (error instanceof ApiError ? error.fields : {});