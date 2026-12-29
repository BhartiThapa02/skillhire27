import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { api } from "../api";
import { ago, dayTime } from "../format";
import type { Application, Job, Profile } from "../types";
import { Button, button, Empty, ErrorNote, Field, fieldErrors, Loading, Page, SkillPicker, StatusTag, TextField, useToast } from "../ui";
import { JobRow } from "./jobs";

type MatchData = { jobs: Job[]; gaps: { name: string; jobs: number }[]; has_skills: boolean };

export function Matches() {
  const { data, error, isPending, refetch } = useQuery({ queryKey: ["matches"], queryFn: () => api<MatchData>("matches") });
  if (isPending) return <Loading />;
  if (error) return <Page title="For you"><ErrorNote error={error} retry={refetch} /></Page>;
  if (!data.has_skills) return <Page title="For you"><Empty title="Add your skills to see matches">Upload your resume and we'll read them for you, or type them in.<br /><Link to="/profile" className={`${button()} mt-5`}>Set up your profile</Link></Empty></Page>;
  return (
    <Page title="For you" intro="Your strongest matches, leaving out jobs you've applied for.">
      <div className="grid gap-12 lg:grid-cols-[1fr_17rem]">
        <section aria-label="Best matches">{data.jobs.length ? <ul className="border-t border-line">{data.jobs.map((j) => <JobRow key={j.id} job={j} />)}</ul> : <Empty title="No strong matches right now">New jobs are added often. You can also <Link className="underline" to="/profile">add more skills</Link> or <Link className="underline" to="/jobs">browse all jobs</Link>.</Empty>}</section>
        {data.gaps.length > 0 && (
          <aside className="h-fit rounded-lg bg-paper p-6">
            <h2 className="text-xl">Skills worth learning</h2><p className="mt-1 mb-4 text-mute">Missing from your profile, wanted by the 15 jobs you're closest to.</p>
            <ul className="space-y-2">{data.gaps.map((g) => <li key={g.name} className="flex justify-between gap-3"><span className="font-semibold">{g.name}</span><span className="text-mute">{g.jobs} job{g.jobs === 1 ? "" : "s"}</span></li>)}</ul>
            <Link to="/profile" className={`${button("quiet")} mt-3`}>I know one of these</Link>
          </aside>
        )}
      </div>
    </Page>
  );
}

export function Saved() {
  const { data, error, isPending, refetch } = useQuery({ queryKey: ["saved"], queryFn: () => api<Job[]>("saved") });
  if (isPending) return <Loading />;
  return <Page title="Saved jobs"><ErrorNote error={error} retry={refetch} />{data && (data.length ? <ul className="border-t border-line">{data.map((j) => <JobRow key={j.id} job={j} />)}</ul> : <Empty title="Nothing saved yet">Use the bookmark on any job to keep it here.</Empty>)}</Page>;
}

export function Applications() {
  const { data, error, isPending, refetch } = useQuery({ queryKey: ["applications"], queryFn: () => api<Application[]>("applications"), refetchInterval: 30_000 });
  if (isPending) return <Loading />;
  return (
    <Page title="Your applications">
      <ErrorNote error={error} retry={refetch} />
      {data?.length === 0 && <Empty title="No applications yet">When you apply, you can follow each step here.<br /><Link to="/matches" className={`${button()} mt-5`}>See your matches</Link></Empty>}
      <ul className="border-t border-line">
        {data?.map((a) => (
          <li key={a.id}><Link to={`/applications/${a.id}`} className="grid items-center gap-x-6 gap-y-1 border-b border-line py-5 hover:bg-paper sm:grid-cols-[1fr_auto_8rem]">
            <span><span className="block font-display text-xl font-semibold">{a.job.title}</span><span className="text-mute">{a.job.company.name}, {a.job.location}</span>{a.status === "interview" && a.interview_at && <span className="mt-1 block font-medium">Interview {dayTime(a.interview_at)}</span>}{a.status === "applied" && <span className="mt-1 block font-medium">{a.viewed_at ? `Opened by ${a.job.company.name} ${ago(a.viewed_at)}` : "Not opened yet"}</span>}</span>
            <span><StatusTag status={a.status} /></span><span className="text-mute sm:text-right">Sent {ago(a.created_at)}</span>
          </Link></li>
        ))}
      </ul>
    </Page>
  );
}

function ProfileForm({ profile }: { profile: Profile }) {
  const [form, setForm] = useState(profile);
  const file = useRef<HTMLInputElement>(null);
  const client = useQueryClient();
  const toast = useToast();
  const done = (saved: Profile) => {
    client.setQueryData(["profile"], saved);
    for (const key of ["matches", "jobs", "job", "session", "saved"]) client.invalidateQueries({ queryKey: [key] });
  };
  const save = useMutation({ mutationFn: () => api<Profile>("profile", { method: "PATCH", body: form }), onSuccess: (d) => { done(d); setForm(d); toast("Profile saved"); } });
  const upload = useMutation({
    mutationFn: (f: File) => { const body = new FormData(); body.append("resume", f); return api<{ profile: Profile; added_skills: string[] }>("profile/resume", { method: "POST", body }); },
    onSuccess: ({ profile: p, added_skills: added }) => {
      done(p);
      // Keep anything typed but not saved yet; only the skills and file come from the upload.
      setForm((f) => ({ ...f, resume_name: p.resume_name, completeness: p.completeness, skills: [...f.skills, ...added.filter((s) => !f.skills.includes(s))] }));
      toast(added.length ? `Found ${added.length} new skill${added.length === 1 ? "" : "s"}: ${added.slice(0, 5).join(", ")}` : "Resume uploaded");
    },
    onSettled: () => { if (file.current) file.current.value = ""; },
  });
  const removeResume = useMutation({ mutationFn: () => api<Profile>("profile/resume", { method: "DELETE" }), onSuccess: (p) => { done(p); setForm((f) => ({ ...f, resume_name: "", completeness: p.completeness })); toast("Resume removed"); } });
  const errors = fieldErrors(save.error);
  const text = (name: "name" | "headline" | "location" | "linkedin" | "github" | "portfolio") => ({ value: form[name], error: errors[name], onChange: (e: { target: { value: string } }) => setForm({ ...form, [name]: e.target.value }) });
  return (
    <div className="grid gap-12 lg:grid-cols-[1fr_19rem]">
      <form className="max-w-2xl space-y-6" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <TextField label="Full name" required maxLength={120} {...text("name")} />
        <TextField label="What you do" placeholder="Python and web developer" maxLength={140} {...text("headline")} />
        <div className="grid gap-6 sm:grid-cols-2"><TextField label="City" maxLength={120} {...text("location")} /><TextField label="Years of experience" type="number" min={0} max={50} value={form.experience_years} error={errors.experience_years} onChange={(e) => setForm({ ...form, experience_years: Number(e.target.value) })} /></div>
        <SkillPicker label="Skills" value={form.skills} error={errors.skills} onChange={(skills) => setForm({ ...form, skills })} />
        <Field label="About you" hint="What you've built and what you want to do next." error={errors.about}>{(p) => <textarea className="field" rows={5} maxLength={3000} {...p} value={form.about} onChange={(e) => setForm({ ...form, about: e.target.value })} />}</Field>
        <TextField label="LinkedIn (optional)" type="url" placeholder="https://" {...text("linkedin")} /><TextField label="GitHub (optional)" type="url" placeholder="https://" {...text("github")} /><TextField label="Portfolio (optional)" type="url" placeholder="https://" {...text("portfolio")} />
        <ErrorNote error={save.error} /><Button type="submit" busy={save.isPending}>Save profile</Button>
      </form>
      <aside className="h-fit rounded-lg bg-paper p-6 max-lg:row-start-1">
        <h2 className="text-xl">Resume</h2>
        {form.resume_name ? <p className="mt-3 flex items-start gap-2 font-medium break-all"><FileText size={20} className="mt-0.5 flex-none" />{form.resume_name}</p> : <p className="mt-2 text-mute">Upload a PDF or DOCX up to 2 MB. We'll add the skills we find.</p>}
        <input ref={file} type="file" aria-label="Resume file" accept=".pdf,.docx" className="sr-only" tabIndex={-1} onChange={(e) => e.target.files?.[0] && upload.mutate(e.target.files[0])} />
        <Button className="mt-4 w-full" busy={upload.isPending} onClick={() => file.current?.click()}><Upload size={18} />{form.resume_name ? "Replace resume" : "Upload resume"}</Button>
        {form.resume_name && <div className="mt-2 flex gap-5"><a className={button("quiet")} href="/api/profile/resume">Download</a><Button look="quiet" onClick={() => removeResume.mutate()}>Remove</Button></div>}
        <div className="mt-3"><ErrorNote error={upload.error ?? removeResume.error} /></div>
        <div className="mt-6 border-t border-line pt-4"><p className="flex justify-between font-medium"><span>Profile complete</span><span>{form.completeness}%</span></p><div aria-hidden className="mt-2 h-2.5 rounded bg-peacock-soft"><div className="h-full rounded bg-peacock" style={{ width: `${form.completeness}%` }} /></div></div>
      </aside>
    </div>
  );
}

export function ProfilePage() {
  const { data, error, isPending, refetch } = useQuery({ queryKey: ["profile"], queryFn: () => api<Profile>("profile") });
  if (isPending) return <Loading />;
  return <Page title="Your profile" intro="Employers see this when you apply. Your matches come from it too.">{error ? <ErrorNote error={error} retry={refetch} /> : <ProfileForm profile={data} />}</Page>;
}