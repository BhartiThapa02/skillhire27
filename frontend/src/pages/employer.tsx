import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { api } from "../api";
import { ago, day, dayTime, MODES, STATUS, TYPES } from "../format";
import type { Application, Company, Dashboard, Job, Status } from "../types";
import { Button, button, Dialog, Empty, ErrorNote, Field, fieldErrors, Loading, Page, SkillPicker, TextField, useToast } from "../ui";
import { InterviewDialog } from "./application";

const useCompany = () => useQuery({ queryKey: ["company"], queryFn: () => api<Company | null>("employer/company") });
const useJobs = () => useQuery({ queryKey: ["employer-jobs"], queryFn: () => api<Job[]>("employer/jobs") });
const NewJob = () => <Link to="/employer/jobs/new" className={button()}>Post a job</Link>;
const NeedCompany = () => <Empty title="Start with your company details">Candidates see these next to your jobs.<br /><Link to="/employer/company" className={`${button()} mt-5`}>Add company</Link></Empty>;

function PublicNote({ company }: { company: Company }) {
  if (company.is_verified) return null;
  return <p className="mb-8 rounded-md bg-paper px-4 py-3">{company.is_sample ? "Jobs in this demo stay private to you, so the public list isn't affected." : "Your company is waiting to be checked. You can post jobs now, and candidates will see them once it's verified."}</p>;
}

function DayChart({ data }: { data: Dashboard["per_day"] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <figure>
      <figcaption className="mb-4 font-display text-xl font-semibold">Applications in the last 14 days</figcaption>
      <div className="flex h-36 items-end gap-1.5 border-b border-[#8ba3a3]" role="img" aria-label={data.filter((d) => d.count).map((d) => `${day(d.day)}: ${d.count}`).join(", ") || "None"}>
        {data.map((d) => <div key={d.day} title={`${day(d.day)}: ${d.count}`} className="flex h-full flex-1 flex-col justify-end text-center">{d.count > 0 && <><span className="text-sm font-semibold">{d.count}</span><span className="rounded-t-xs bg-peacock" style={{ height: `${(d.count / max) * 80}%` }} /></>}</div>)}
      </div>
      <div className="mt-1.5 flex justify-between text-sm text-mute"><span>{day(data[0].day)}</span><span>Today</span></div>
    </figure>
  );
}

export function EmployerHome() {
  const company = useCompany();
  const { data, error, isPending, refetch } = useQuery({ queryKey: ["dashboard"], queryFn: () => api<Dashboard>("employer/dashboard") });
  if (isPending || company.isPending) return <Loading />;
  if (error || company.error) return <Page title="Overview"><ErrorNote error={error ?? company.error} retry={() => { refetch(); company.refetch(); }} /></Page>;
  if (!company.data) return <Page title="Welcome"><NeedCompany /></Page>;
  const total = data.funnel[0].count;
  return (
    <Page title={company.data.name} actions={<NewJob />} intro={data.waiting ? <><strong className="text-ink">{data.waiting} {data.waiting === 1 ? "person is" : "people are"} waiting</strong> for a first reply.{data.reply_days !== null && ` You usually reply in ${data.reply_days} days.`}</> : "Nobody is waiting for a reply."}>
      <PublicNote company={company.data} />
      <div className="grid gap-12 lg:grid-cols-2">
        <section><h2 className="mb-4 text-xl">How far applicants get</h2>
          <ul className="space-y-3">{data.funnel.map((f) => <li key={f.stage} className="grid grid-cols-[6.5rem_1fr_2rem] items-center gap-3"><span className="font-medium">{STATUS[f.stage]}</span><span className="h-7 rounded bg-paper"><span className="block h-full rounded bg-peacock" style={{ width: `${total ? (f.count / total) * 100 : 0}%` }} /></span><span className="text-right font-display text-lg font-bold tabular-nums">{f.count}</span></li>)}</ul>
        </section>
        <DayChart data={data.per_day} />
        <section><h2 className="mb-2 text-xl">Next interviews</h2>{data.interviews.length ? <ul>{data.interviews.map((i) => <li key={i.id}><Link to={`/applications/${i.id}`} className="flex flex-wrap justify-between gap-x-4 border-b border-line py-3 hover:bg-paper"><span><strong>{i.name}</strong><span className="block text-mute">{i.job}</span></span><span className="sm:text-right">{dayTime(i.at)}<span className="block text-mute">{i.place}</span></span></Link></li>)}</ul> : <p className="text-mute">None booked.</p>}</section>
        <section><h2 className="mb-2 text-xl">Your jobs</h2>
          {data.jobs.length ? <table className="w-full text-left"><thead className="text-mute"><tr><th className="py-2 font-medium">Job</th><th className="text-right font-medium">Views</th><th className="text-right font-medium">Applied</th><th className="text-right font-medium">Avg. match</th></tr></thead><tbody>{data.jobs.map((j) => <tr key={j.id} className="border-t border-line tabular-nums"><th className="py-3 pr-2 font-semibold"><Link to={`/employer/jobs/${j.id}`} className="underline-offset-4 hover:underline">{j.title}</Link></th><td className="text-right">{j.views}</td><td className="text-right">{j.applicants}</td><td className="text-right">{j.average === null ? "None yet" : `${j.average}%`}</td></tr>)}</tbody></table> : <p className="text-mute">Post a job to start hearing from people.</p>}
        </section>
      </div>
    </Page>
  );
}

export function EmployerJobs() {
  const company = useCompany();
  const { data, error, isPending, refetch } = useJobs();
  const [removing, setRemoving] = useState<Job | null>(null);
  const client = useQueryClient();
  const toast = useToast();
  const refresh = () => { for (const key of ["employer-jobs", "dashboard", "jobs", "job"]) client.invalidateQueries({ queryKey: [key] }); };
  const toggle = useMutation({ mutationFn: (j: Job) => api<Job>(`employer/jobs/${j.id}`, { method: "PATCH", body: { is_open: !j.is_open } }), onSuccess: (j) => { refresh(); toast(j.is_open ? "Job reopened" : "Job closed"); }, onError: (e) => toast(e.message) });
  const remove = useMutation({ mutationFn: (j: Job) => api(`employer/jobs/${j.id}`, { method: "DELETE" }), onSuccess: () => { refresh(); setRemoving(null); toast("Job deleted"); } });
  if (isPending || company.isPending) return <Loading />;
  if (company.data === null) return <Page title="Jobs and applicants"><NeedCompany /></Page>;
  return (
    <Page title="Jobs and applicants" actions={<NewJob />}>
      <ErrorNote error={error} retry={refetch} />
      {data?.length === 0 && <Empty title="No jobs yet">Post your first job. A draft description takes a few seconds.</Empty>}
      <ul className="border-t border-line">{data?.map((j) => (
        <li key={j.id} className="grid items-center gap-x-6 gap-y-3 border-b border-line py-5 md:grid-cols-[1fr_auto]">
          <div><h2 className="text-xl"><Link to={`/employer/jobs/${j.id}`} className="underline-offset-4 hover:underline">{j.title}</Link></h2><p className="mt-1 text-mute">{j.is_open ? (j.accepts_applications ? "Open" : "Deadline passed") : "Closed"}, posted {ago(j.created_at)}. {j.applicants} applicant{j.applicants === 1 ? "" : "s"}{j.new_applicants ? <strong className="text-ink">, {j.new_applicants} new</strong> : ""}.</p></div>
          <div className="flex flex-wrap items-center gap-x-5"><Link className={button("plain")} to={`/employer/jobs/${j.id}`}>View applicants</Link><Link className={button("quiet")} to={`/employer/jobs/${j.id}/edit`}>Edit</Link><Button look="quiet" disabled={toggle.isPending} onClick={() => toggle.mutate(j)}>{j.is_open ? "Close" : "Reopen"}</Button><Button look="quiet" className="text-coral!" onClick={() => setRemoving(j)}>Delete</Button></div>
        </li>
      ))}</ul>
      {removing && <Dialog title={`Delete ${removing.title}?`} onClose={() => setRemoving(null)}><p className="mb-5">This also deletes {removing.applicants} application{removing.applicants === 1 ? "" : "s"} and can't be undone. To stop new applications, close the job instead.</p><ErrorNote error={remove.error} /><div className="mt-4 flex justify-end gap-3"><Button look="plain" onClick={() => setRemoving(null)}>Keep job</Button><Button look="danger" busy={remove.isPending} onClick={() => remove.mutate(removing)}>Delete job</Button></div></Dialog>}
    </Page>
  );
}

const blank = { title: "", description: "", skills: [] as string[], nice_skills: [] as string[], location: "", work_mode: "hybrid", job_type: "full_time", min_experience: 0, low: "", high: "", deadline: "" };

function JobEditor({ job, company }: { job?: Job; company: Company }) {
  const [form, setForm] = useState(job ? { ...blank, ...job, low: job.salary_min ? String(job.salary_min / 1e5) : "", high: job.salary_max ? String(job.salary_max / 1e5) : "", deadline: job.deadline ?? "" } : { ...blank, location: company.location });
  const client = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const set = (values: Partial<typeof form>) => setForm((f) => ({ ...f, ...values }));
  const rupees = (v: string) => (v ? Math.round(Number(v) * 1e5) : null);
  const save = useMutation({
    mutationFn: () => {
      const { title, description, skills, nice_skills, location, work_mode, job_type, min_experience, low, high, deadline } = form;
      const body = { title, description, skills, nice_skills, location, work_mode, job_type, min_experience, salary_min: rupees(low), salary_max: rupees(high), ...(deadline !== (job?.deadline ?? "") && { deadline: deadline || null }) };
      return api<Job>(job ? `employer/jobs/${job.id}` : "employer/jobs", { method: job ? "PATCH" : "POST", body });
    },
    onSuccess: (d) => { for (const key of ["employer-jobs", "dashboard", "jobs", "job"]) client.invalidateQueries({ queryKey: [key] }); toast(job ? "Job saved" : "Job posted"); navigate(`/employer/jobs/${d.id}`); },
  });
  const draft = useMutation({ mutationFn: () => api<{ text: string; source: string }>("employer/job-description", { method: "POST", body: { title: form.title, skills: form.skills, min_experience: form.min_experience } }), onSuccess: (d) => set({ description: d.text }) });
  const errors = { ...fieldErrors(draft.error), ...fieldErrors(save.error) };
  return (
    <form className="max-w-2xl space-y-6" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <TextField label="Job title" required maxLength={140} value={form.title} error={errors.title} onChange={(e) => set({ title: e.target.value })} />
      <SkillPicker label="Required skills" hint="People are matched on these, so list only what they need on day one." value={form.skills} error={errors.skills} onChange={(skills) => set({ skills })} />
      <SkillPicker label="Nice to have" value={form.nice_skills} error={errors.nice_skills} onChange={(nice_skills) => set({ nice_skills })} />
      <div><Field label="Description" error={errors.description} hint={draft.data ? (draft.data.source === "gemini" ? "Drafted by AI. Check every line before you post." : "Drafted from your details. Edit it to add what makes this job yours.") : undefined}>{(p) => <textarea className="field" rows={12} required maxLength={8000} {...p} value={form.description} onChange={(e) => set({ description: e.target.value })} />}</Field>
        <Button look="plain" className="mt-3" busy={draft.isPending} disabled={!form.title.trim()} onClick={() => (!form.description || confirm("Replace the current description?")) && draft.mutate()}><Sparkles size={18} />Draft it for me</Button></div>
      <div className="grid gap-6 sm:grid-cols-2">
        <TextField label="City" required maxLength={120} value={form.location} error={errors.location} onChange={(e) => set({ location: e.target.value })} />
        <Field label="Where people work">{(p) => <select className="field" {...p} value={form.work_mode} onChange={(e) => set({ work_mode: e.target.value as Job["work_mode"] })}>{Object.entries(MODES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>}</Field>
        <Field label="Type of job">{(p) => <select className="field" {...p} value={form.job_type} onChange={(e) => set({ job_type: e.target.value })}>{Object.entries(TYPES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>}</Field>
        <TextField label="Minimum years of experience" type="number" min={0} max={40} value={form.min_experience} error={errors.min_experience} onChange={(e) => set({ min_experience: Number(e.target.value) })} />
        <TextField label="Lowest pay, lakh a year" type="number" min={0} max={1000} step={0.1} value={form.low} error={errors.salary_min} onChange={(e) => set({ low: e.target.value })} />
        <TextField label="Highest pay, lakh a year" type="number" min={0} max={1000} step={0.1} value={form.high} error={errors.salary_max} onChange={(e) => set({ high: e.target.value })} />
        <TextField label="Apply by (optional)" type="date" value={form.deadline} error={errors.deadline} onChange={(e) => set({ deadline: e.target.value })} />
      </div>
      <ErrorNote error={save.error ?? draft.error} /><Button type="submit" busy={save.isPending}>{job ? "Save job" : "Post job"}</Button>
    </form>
  );
}

export function JobForm() {
  const { id } = useParams();
  const company = useCompany();
  const jobs = useJobs();
  if (company.isPending || jobs.isPending) return <Loading />;
  const job = id ? jobs.data?.find((j) => j.id === Number(id)) : undefined;
  const title = id ? "Edit job" : "Post a job";
  if (company.error || jobs.error) return <Page title={title}><ErrorNote error={company.error ?? jobs.error} /></Page>;
  if (!company.data) return <Page title={title}><NeedCompany /></Page>;
  if (id && !job) return <Page title="Job not found"><Link className={button()} to="/employer/jobs">See your jobs</Link></Page>;
  return <Page title={title}><PublicNote company={company.data} /><JobEditor key={id ?? "new"} job={job} company={company.data} /></Page>;
}

export function CompanyPage() {
  const { data, error, isPending, refetch } = useCompany();
  const client = useQueryClient();
  const toast = useToast();
  const save = useMutation({ mutationFn: (body: unknown) => api<Company>("employer/company", { method: "PUT", body }), onSuccess: (d) => { client.setQueryData(["company"], d); client.invalidateQueries({ queryKey: ["employer-jobs"] }); toast("Company saved"); } });
  if (isPending) return <Loading />;
  if (error) return <Page title="Company"><ErrorNote error={error} retry={refetch} /></Page>;
  const errors = fieldErrors(save.error);
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); save.mutate(Object.fromEntries(new FormData(e.currentTarget))); };
  return (
    <Page title="Company" intro="Shown to candidates next to your jobs.">
      <form className="max-w-2xl space-y-6" onSubmit={submit}>
        <TextField label="Company name" name="name" required maxLength={120} defaultValue={data?.name} error={errors.name} hint={data?.is_verified ? "Changing the name sends your company to be checked again." : undefined} />
        <div className="grid gap-6 sm:grid-cols-2"><TextField label="Industry" name="industry" maxLength={80} defaultValue={data?.industry} error={errors.industry} /><Field label="Number of people">{(p) => <select name="size" className="field" {...p} defaultValue={data?.size}><option value="">Choose</option>{["1-10", "11-50", "51-200", "201-500", "500+"].map((s) => <option key={s}>{s}</option>)}</select>}</Field><TextField label="City" name="location" maxLength={120} defaultValue={data?.location} error={errors.location} /><TextField label="Website" name="website" type="url" placeholder="https://" defaultValue={data?.website} error={errors.website} /></div>
        <Field label="About the company" error={errors.about}>{(p) => <textarea name="about" className="field" rows={5} maxLength={3000} {...p} defaultValue={data?.about} />}</Field>
        <ErrorNote error={save.error} /><div className="flex gap-4"><Button type="submit" busy={save.isPending}>Save company</Button>{data && <Link to="/employer/jobs/new" className={button("plain")}>Post a job</Link>}</div>
      </form>
    </Page>
  );
}

const STAGES = ["applied", "shortlisted", "interview", "hired", "rejected"] as const;

export function Board() {
  const { id } = useParams();
  const jobs = useJobs();
  const client = useQueryClient();
  const toast = useToast();
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState<Status | null>(null);
  const [booking, setBooking] = useState<Application | null>(null);
  const key = ["applications", id];
  const { data, error, isPending, refetch } = useQuery({ queryKey: key, queryFn: () => api<Application[]>(`applications?job=${id}`) });
  const move = useMutation({
    mutationFn: ({ app, status, ...extra }: { app: Application; status: Status; interview_at?: string; interview_place?: string }) => api(`applications/${app.id}/status`, { method: "POST", body: { status, ...extra } }),
    onMutate: async ({ app, status }) => {
      // Interviews can still be refused (time in the past), so only move those once saved.
      if (status === "interview") return;
      await client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<Application[]>(key);
      client.setQueryData<Application[]>(key, (list) => list?.map((a) => (a.id === app.id ? { ...a, status } : a)));
      return before;
    },
    onError: (e, v, before) => { if (before) client.setQueryData(key, before); if (v.status !== "interview") toast(e.message); },
    onSuccess: (_, { app, status }) => { setBooking(null); toast(`${app.candidate!.name} moved to ${STATUS[status].toLowerCase()}`); },
    onSettled: () => { for (const k of ["applications", "application", "dashboard", "employer-jobs"]) client.invalidateQueries({ queryKey: [k] }); },
  });
  const request = (app: Application, status: Status) => { if (app.status === status) return; if (status === "interview") { move.reset(); setBooking(app); } else move.mutate({ app, status }); };
  if (isPending || jobs.isPending) return <Loading />;
  const job = jobs.data?.find((j) => j.id === Number(id));
  if (error || !job) return <Page title="Applicants"><ErrorNote error={error ?? jobs.error ?? new Error()} retry={refetch} /></Page>;
  return (
    <Page title={job.title} intro={data.length ? "Best matches first. Drag a person to another stage, or use the menu on their card." : undefined} actions={<div className="flex gap-3"><Link className={button("plain")} to={`/jobs/${id}`}>View job</Link><Link className={button("plain")} to={`/employer/jobs/${id}/edit`}>Edit job</Link></div>}>
      {data.length === 0 ? <Empty title="No applicants yet">People will appear here as soon as they apply.</Empty> : (
        <div className="-mx-5 overflow-x-auto px-5 pb-4"><div className="grid min-w-[62rem] grid-cols-5 gap-3">
          {STAGES.map((stage) => {
            const people = data.filter((a) => a.status === stage);
            return (
              <section key={stage} aria-label={STATUS[stage]} onDragOver={(e) => { e.preventDefault(); setOver(stage); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }}
                onDrop={(e) => { e.preventDefault(); setOver(null); const app = data.find((a) => a.id === dragging); setDragging(null); if (app) request(app, stage); }}
                className={`min-h-96 rounded-lg p-3 ${over === stage && dragging ? "bg-marigold-soft outline-2 outline-marigold" : "bg-paper"}`}>
                <h2 className="mb-3 flex justify-between px-1 text-lg"><span>{STATUS[stage]}</span><span className="text-mute">{people.length}</span></h2>
                <ul className="space-y-2.5">{people.map((a) => (
                  <li key={a.id} draggable onDragStart={(e) => { e.dataTransfer.setData("text/plain", String(a.id)); e.dataTransfer.effectAllowed = "move"; setDragging(a.id); }} onDragEnd={() => { setDragging(null); setOver(null); }} className={`cursor-grab rounded-md border border-line bg-white p-3 ${dragging === a.id ? "opacity-50" : ""}`}>
                    <div className="flex items-start justify-between gap-2"><Link draggable={false} to={`/applications/${a.id}`} className="font-semibold underline-offset-4 hover:underline">{a.candidate!.name}</Link>{a.match_score !== null && <span title="Match" className="font-display font-bold tabular-nums">{a.match_score}%</span>}</div>
                    <p className="text-sm text-mute">{a.candidate!.headline}</p>
                    {stage === "interview" && a.interview_at && <p className="mt-1 text-sm font-medium">{dayTime(a.interview_at)}</p>}
                    <select aria-label={`Move ${a.candidate!.name}`} className="mt-2 w-full rounded border border-line bg-white py-1.5 text-sm" value={a.status} onChange={(e) => request(a, e.target.value as Status)}>{STAGES.map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}</select>
                  </li>
                ))}</ul>
              </section>
            );
          })}
        </div></div>
      )}
      {booking && <InterviewDialog name={booking.candidate!.name} busy={move.isPending} error={move.error} onClose={() => setBooking(null)} onSave={(interview_at, interview_place) => move.mutate({ app: booking, status: "interview", interview_at, interview_place })} />}
    </Page>
  );
}