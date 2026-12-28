import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { api } from "../api";
import { ago, day, experience, MODES, place, salary, TYPES } from "../format";
import { useSession } from "../session";
import type { Job, Match } from "../types";
import { Button, button, Dialog, Empty, ErrorNote, Field, fieldErrors, Loading, MatchStrip, Page, SkillList, useToast } from "../ui";

export function SaveButton({ job, text = false }: { job: Job; text?: boolean }) {
  const { user } = useSession();
  const client = useQueryClient();
  const toast = useToast();
  const [saved, setSaved] = useState(job.saved);
  useEffect(() => setSaved(job.saved), [job.saved]);
  const save = useMutation({
    mutationFn: (next: boolean) => api<{ saved: boolean }>(`jobs/${job.id}/save`, { method: next ? "PUT" : "DELETE" }),
    onMutate: setSaved,
    onSuccess: (d) => { toast(d.saved ? "Job saved" : "Removed from saved"); for (const key of ["jobs", "job", "saved", "matches"]) client.invalidateQueries({ queryKey: [key] }); },
    onError: (e) => { setSaved(job.saved); toast(e.message); },
  });
  if (user?.role !== "candidate") return null;
  return (
    <button aria-label={text ? undefined : `${saved ? "Unsave" : "Save"} ${job.title}`} aria-pressed={saved} disabled={save.isPending} onClick={() => save.mutate(!saved)} className={text ? button("plain") : "flex size-11 items-center justify-center rounded-md hover:bg-peacock-soft"}>
      <Bookmark size={20} fill={saved ? "currentColor" : "none"} />{text && (saved ? "Saved" : "Save job")}
    </button>
  );
}

export function JobRow({ job }: { job: Job }) {
  return (
    <li className="grid gap-x-6 gap-y-3 border-b border-line py-5 sm:grid-cols-[1fr_12rem_auto] sm:items-center">
      <div>
        <h3 className="text-xl"><Link to={`/jobs/${job.id}`} className="underline-offset-4 hover:underline">{job.title}</Link></h3>
        <p className="mt-0.5"><span className="font-medium">{job.company.name}</span><span className="text-mute">, {place(job)}</span></p>
        <p className="mt-1 text-mute">{salary(job)}. {experience(job.min_experience)}. Posted {ago(job.created_at)}.</p>
      </div>
      {job.match ? <MatchStrip match={job.match} /> : <p className="text-sm text-mute">{job.skills.slice(0, 4).join(", ")}</p>}
      <div className="flex items-center justify-end gap-2">{job.application_id && <Link to={`/applications/${job.application_id}`} className="font-semibold text-peacock underline underline-offset-4">Applied</Link>}<SaveButton job={job} /></div>
    </li>
  );
}

function Checks({ title, name, options, params, set }: { title: string; name: string; options: Record<string, string>; params: URLSearchParams; set: (name: string, value: string) => void }) {
  const current = params.get(name) ?? "";
  // Held locally so a box ticks at once, before the page address catches up.
  const [text, setText] = useState(current);
  useEffect(() => setText(current), [current]);
  const chosen = text.split(",").filter(Boolean);
  const change = (values: string[]) => { setText(values.join(",")); set(name, values.join(",")); };
  return (
    <fieldset><legend className="mb-2 font-semibold">{title}</legend>
      {Object.entries(options).map(([value, label]) => (
        <label key={value} className="flex min-h-9 items-center gap-2.5"><input type="checkbox" className="size-4.5 accent-peacock" checked={chosen.includes(value)} onChange={(e) => change(e.target.checked ? [...chosen, value] : chosen.filter((c) => c !== value))} />{label}</label>
      ))}
    </fieldset>
  );
}

export function Jobs() {
  const { user } = useSession();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [where, setWhere] = useState(params.get("location") ?? "");
  const search = params.toString();
  useEffect(() => { setQ(params.get("q") ?? ""); setWhere(params.get("location") ?? ""); }, [search]);
  const query = useQuery({ queryKey: ["jobs", search], queryFn: () => api<{ count: number; results: Job[] }>(`jobs?${search}`), placeholderData: keepPreviousData });
  const change = (values: Record<string, string>) => {
    const next = new URLSearchParams(params);
    next.delete("page");
    for (const [name, value] of Object.entries(values)) if (value) next.set(name, value); else next.delete(name);
    setParams(next);
  };
  const set = (name: string, value: string) => change({ [name]: value });
  const page = Number(params.get("page") ?? 1);
  const pages = Math.ceil((query.data?.count ?? 0) / 12);
  const go = (n: number) => { const next = new URLSearchParams(params); next.set("page", String(n)); setParams(next); scrollTo(0, 0); };
  const filters = (
    <div className="space-y-6">
      <Checks title="Where you work" name="work_mode" options={MODES} params={params} set={set} />
      <Checks title="Type of job" name="job_type" options={TYPES} params={params} set={set} />
      <Field label="Your experience">{(p) => <select className="field" {...p} value={params.get("experience") ?? ""} onChange={(e) => set("experience", e.target.value)}><option value="">Any</option><option value="0">Just starting</option><option value="1">1 year</option><option value="2">2 years</option><option value="3">3 years</option><option value="5">5 years</option><option value="8">8 years or more</option></select>}</Field>
      <Field label="Pays at least">{(p) => <select className="field" {...p} value={params.get("salary") ?? ""} onChange={(e) => set("salary", e.target.value)}><option value="">Any</option>{[5, 10, 15, 20].map((n) => <option key={n} value={n * 100_000}>₹{n} lakh a year</option>)}</select>}</Field>
      {search && <Button look="quiet" onClick={() => setParams({})}>Clear all filters</Button>}
    </div>
  );
  return (
    <Page title="Jobs">
      <form className="mb-8 grid gap-3 sm:grid-cols-[2fr_1fr_auto]" onSubmit={(e) => { e.preventDefault(); change({ q: q.trim(), location: where.trim() }); }}>
        <input aria-label="Job title, skill or company" placeholder="Job title, skill or company" className="field" value={q} onChange={(e) => setQ(e.target.value)} />
        <input aria-label="City" placeholder="City" className="field" value={where} onChange={(e) => setWhere(e.target.value)} />
        <Button type="submit">Search jobs</Button>
      </form>
      <div className="grid gap-10 lg:grid-cols-[13rem_1fr]">
        <aside><div className="hidden lg:block">{filters}</div><details className="rounded-md border border-line px-4 lg:hidden"><summary className="py-3 font-semibold">Filters</summary><div className="pb-4">{filters}</div></details></aside>
        <section aria-label="Results" className={query.isPlaceholderData ? "opacity-60" : ""}>
          <div className="flex min-h-11 flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
            <p role="status" className="font-semibold">{query.data ? `${query.data.count} job${query.data.count === 1 ? "" : "s"}` : "Searching…"}</p>
            {user?.role === "candidate" && <label className="flex items-center gap-2">Sort by<select className="field w-auto! py-1.5!" value={params.get("sort") ?? ""} onChange={(e) => set("sort", e.target.value)}><option value="">Newest</option><option value="match">Best match</option></select></label>}
          </div>
          {query.isError && <div className="mt-5"><ErrorNote error={query.error} retry={query.refetch} /></div>}
          {query.data?.count === 0 && <div className="mt-6"><Empty title="No jobs match these filters">Try a broader search or remove a filter.</Empty></div>}
          <ul>{query.data?.results.map((job) => <JobRow key={job.id} job={job} />)}</ul>
          {pages > 1 && <nav aria-label="Pages" className="mt-6 flex items-center justify-between"><Button look="plain" disabled={page <= 1} onClick={() => go(page - 1)}>Previous</Button><span>Page {page} of {pages}</span><Button look="plain" disabled={page >= pages} onClick={() => go(page + 1)}>Next</Button></nav>}
        </section>
      </div>
    </Page>
  );
}

const PARTS: Record<string, string> = { skills: "Skills", experience: "Experience", relevance: "Wording", location: "Location" };
export function MatchReasons({ match }: { match: Match }) {
  return (
    <div>
      <MatchStrip match={match} />
      <div className="mt-5"><SkillList skills={match.skills} /></div>
      {match.nice_skills.length > 0 && <><h3 className="mt-5 mb-2 text-base">Nice to have</h3><SkillList skills={match.nice_skills} /></>}
      <details className="mt-5 border-t border-line pt-3">
        <summary className="py-1 font-semibold">How the {match.score}% adds up</summary>
        <dl className="mt-2 space-y-3">{match.parts?.map((p) => <div key={p.key}><div className="flex justify-between font-medium"><dt>{PARTS[p.key]}</dt><dd className="tabular-nums">{p.points} of {p.max}</dd></div><dd className="text-sm text-mute">{p.note}</dd></div>)}</dl>
      </details>
    </div>
  );
}

function ApplyDialog({ job, onClose }: { job: Job; onClose: () => void }) {
  const [letter, setLetter] = useState("");
  const [source, setSource] = useState("");
  const client = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const draft = useMutation({ mutationFn: () => api<{ text: string; source: string }>(`jobs/${job.id}/cover-letter`, { method: "POST" }), onSuccess: (d) => { setLetter(d.text); setSource(d.source); } });
  const send = useMutation({
    mutationFn: () => api<{ id: number }>(`jobs/${job.id}/apply`, { method: "POST", body: { cover_letter: letter } }),
    onSuccess: (d) => { client.invalidateQueries(); toast("Application sent"); navigate(`/applications/${d.id}`); },
  });
  return (
    <Dialog title={`Apply to ${job.company.name}`} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
        <p className="text-mute">They'll see your profile, resume and match for {job.title}.</p>
        <Field label="Cover letter (optional)" error={fieldErrors(send.error).cover_letter} hint={source === "gemini" ? "Drafted by AI from your profile. Check it before you send." : source ? "Drafted from your profile. Add something personal before you send." : undefined}>
          {(p) => <textarea className="field" rows={10} maxLength={4000} {...p} value={letter} onChange={(e) => setLetter(e.target.value)} />}
        </Field>
        <ErrorNote error={send.error ?? draft.error} />
        <div className="flex flex-wrap justify-between gap-3"><Button look="plain" busy={draft.isPending} onClick={() => (!letter || confirm("Replace what you've written?")) && draft.mutate()}><Sparkles size={18} />Draft it for me</Button><Button type="submit" busy={send.isPending}>Send application</Button></div>
      </form>
    </Dialog>
  );
}

export function JobPage() {
  const { id } = useParams();
  const { user } = useSession();
  const [applying, setApplying] = useState(false);
  const { data: job, error, isPending, refetch } = useQuery({ queryKey: ["job", id, user?.id], queryFn: () => api<Job>(`jobs/${id}`), staleTime: 60_000 });
  if (isPending) return <Loading />;
  if (error) return <Page title="Job not available"><ErrorNote error={error} retry={refetch} /><Link className={`${button("quiet")} mt-4`} to="/jobs">Browse other jobs</Link></Page>;
  const facts = [["Pay", salary(job)], ["Experience", experience(job.min_experience)], ["Place", place(job)], ["Type", TYPES[job.job_type]], ...(job.deadline ? [["Apply by", day(job.deadline)]] : [])];
  const apply = job.application_id ? <Link className={button()} to={`/applications/${job.application_id}`}>View your application</Link>
    : !job.accepts_applications ? <p className="font-semibold">This job is closed.</p>
    : !user ? <Link className={button()} to={`/login?next=/jobs/${job.id}`}>Log in to apply</Link>
    : user.role === "candidate" ? (job.match ? <Button onClick={() => setApplying(true)}>Apply for this job</Button> : <Link className={button()} to="/profile">Add your skills to apply</Link>) : null;
  return (
    <Page title={job.title} intro={<>{job.company.name}{job.company.is_sample && " (sample listing)"}, posted {ago(job.created_at)}</>} actions={<div className="flex flex-wrap gap-3">{apply}<SaveButton job={job} text /></div>}>
      <dl className="mb-10 flex flex-wrap gap-x-10 gap-y-4 border-y border-line py-5">{facts.map(([k, v]) => <div key={k}><dt className="text-mute">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
      <div className="grid gap-12 lg:grid-cols-[1fr_21rem]">
        <div>
          <div className="max-w-prose text-lg leading-relaxed whitespace-pre-line">{job.description}</div>
          {job.company.about && <section className="mt-10 max-w-prose border-t border-line pt-6"><h2 className="text-2xl">About {job.company.name}</h2><p className="mt-2 text-lg text-mute">{job.company.about}</p>{job.company.website && <a className="mt-3 inline-block font-semibold text-peacock underline" href={job.company.website} target="_blank" rel="noopener noreferrer nofollow">Company website</a>}</section>}
        </div>
        <aside className="h-fit rounded-lg border border-line p-6 lg:sticky lg:top-24">
          <h2 className="mb-4 text-xl">{job.match ? "Why you match" : "Skills they need"}</h2>
          {job.match ? <MatchReasons match={job.match} /> : <><ul className="space-y-1.5 font-medium">{job.skills.map((s) => <li key={s}>{s}</li>)}</ul>{job.nice_skills.length > 0 && <p className="mt-4 text-mute">Nice to have: {job.nice_skills.join(", ")}</p>}{!user && <p className="mt-4 border-t border-line pt-4 text-mute">Log in to see how you match.</p>}</>}
        </aside>
      </div>
      {applying && <ApplyDialog job={job} onClose={() => setApplying(false)} />}
    </Page>
  );
}