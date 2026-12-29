import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { api } from "../api";
import { ago, day, dayTime, STATUS } from "../format";
import { useSession } from "../session";
import type { ApplicationDetail, Status } from "../types";
import { Button, button, Dialog, ErrorNote, Field, fieldErrors, Loading, Page, StatusTag, TextField, useToast } from "../ui";
import { MatchReasons } from "./jobs";

/** Moving someone to "Interview" always asks for a time, on the board and here. */
export function InterviewDialog({ name, busy, error, onSave, onClose }: { name: string; busy: boolean; error: unknown; onSave: (at: string, place: string) => void; onClose: () => void }) {
  const [at, setAt] = useState("");
  const [where, setWhere] = useState("Video call");
  const errors = fieldErrors(error);
  return (
    <Dialog title={`Interview ${name}`} onClose={onClose}>
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); onSave(new Date(at).toISOString(), where); }}>
        <TextField label="Date and time" type="datetime-local" required value={at} error={errors.interview_at} onChange={(e) => setAt(e.target.value)} />
        <TextField label="Where" maxLength={200} value={where} error={errors.interview_place} onChange={(e) => setWhere(e.target.value)} />
        {errors.detail && <ErrorNote error={error} />}
        <Button type="submit" busy={busy}>Book interview</Button>
      </form>
    </Dialog>
  );
}

function Notes({ app }: { app: ApplicationDetail }) {
  const [notes, setNotes] = useState(app.notes ?? "");
  const client = useQueryClient();
  const toast = useToast();
  const save = useMutation({ mutationFn: () => api<ApplicationDetail>(`applications/${app.id}/notes`, { method: "PUT", body: { notes } }), onSuccess: (d) => { client.setQueryData(["application", String(app.id)], d); toast("Notes saved"); } });
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <Field label="Private notes" hint="The candidate never sees these.">{(p) => <textarea className="field" rows={4} maxLength={4000} {...p} value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
      <ErrorNote error={save.error} /><Button look="plain" type="submit" busy={save.isPending} disabled={notes === (app.notes ?? "")}>Save notes</Button>
    </form>
  );
}

function Messages({ app }: { app: ApplicationDetail }) {
  const [text, setText] = useState("");
  const client = useQueryClient();
  const send = useMutation({ mutationFn: () => api<ApplicationDetail>(`applications/${app.id}/messages`, { method: "POST", body: { text } }), onSuccess: (d) => { client.setQueryData(["application", String(app.id)], d); setText(""); } });
  return (
    <section><h2 className="mb-4 text-2xl">Messages</h2>
      {app.messages.length === 0 && <p className="text-mute">No messages yet.</p>}
      <ul className="space-y-3">{app.messages.map((m) => <li key={m.id} className={`w-fit max-w-[85%] rounded-lg px-4 py-3 ${m.mine ? "ml-auto bg-peacock text-white" : "bg-paper"}`}><p className="break-words whitespace-pre-line">{m.text}</p><p className={`mt-1 text-sm ${m.mine ? "text-[#dcebea]" : "text-mute"}`}>{m.mine ? "You" : m.sender}, {ago(m.at)}</p></li>)}</ul>
      {app.status !== "withdrawn" && (
        <form className="mt-5 space-y-3" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send.mutate(); }}>
          <Field label="Write a message">{(p) => <textarea className="field" rows={3} maxLength={2000} required {...p} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
          <ErrorNote error={send.error} /><Button type="submit" busy={send.isPending}>Send message</Button>
        </form>
      )}
    </section>
  );
}

export function ApplicationPage() {
  const { id } = useParams();
  const { user } = useSession();
  const client = useQueryClient();
  const toast = useToast();
  const [booking, setBooking] = useState(false);
  const { data: app, error, isPending, refetch } = useQuery({ queryKey: ["application", id], queryFn: () => api<ApplicationDetail>(`applications/${id}`), refetchInterval: 30_000 });
  useEffect(() => { if (app) client.invalidateQueries({ queryKey: ["notifications"] }); }, [app?.id]);
  const act = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: unknown }) => api<ApplicationDetail>(`applications/${id}/${path}`, { method: "POST", body }),
    onSuccess: (d) => { client.setQueryData(["application", id], d); for (const key of ["applications", "dashboard", "employer-jobs", "job"]) client.invalidateQueries({ queryKey: [key] }); setBooking(false); toast(d.status === "withdrawn" ? "Application withdrawn" : `Moved to ${STATUS[d.status].toLowerCase()}`); },
  });
  if (isPending) return <Loading />;
  if (error) return <Page title="Application not available"><ErrorNote error={error} retry={refetch} /></Page>;
  const employer = user?.role === "employer";
  const person = app.candidate;
  const open = !["hired", "rejected", "withdrawn"].includes(app.status);
  const links = person ? ([["LinkedIn", person.linkedin], ["GitHub", person.github], ["Portfolio", person.portfolio]] as const).filter(([, url]) => url) : [];
    // "Opened by employer" sits between the other steps, in the order things really happened.
  const steps = [...app.history.map((h) => ({ text: STATUS[h.status], at: h.at })), ...(app.viewed_at ? [{ text: employer ? "Opened by you" : "Opened by employer", at: app.viewed_at }] : [])].sort((a, b) => a.at.localeCompare(b.at));
  const move = (status: Status) => (status === "interview" ? (act.reset(), setBooking(true)) : act.mutate({ path: "status", body: { status } }));
  return (
    <Page
      title={employer ? person!.name : app.job.title}
      intro={employer ? <>{person!.headline} for <Link className="underline" to={`/employer/jobs/${app.job.id}`}>{app.job.title}</Link></> : <>{app.job.company.name}, {app.job.location}. <Link className="underline" to={`/jobs/${app.job.id}`}>View the job</Link></>}
      actions={employer && app.status !== "withdrawn"
        ? <label className="flex items-center gap-3 font-semibold">Stage<select className="field w-auto!" value={app.status} disabled={act.isPending} onChange={(e) => move(e.target.value as Status)}>{(["applied", "shortlisted", "interview", "hired", "rejected"] as const).map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}</select></label>
        : <StatusTag status={app.status} />}
    >
      {act.error && !booking && <div className="mb-6"><ErrorNote error={act.error} /></div>}
      {app.status === "interview" && app.interview_at && (
        <div className="mb-10 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-marigold px-6 py-5"><div><h2 className="text-2xl">Interview on {dayTime(app.interview_at)}</h2>{app.interview_place && <p className="mt-1 text-lg">{app.interview_place}</p>}</div>{employer && <Button look="plain" onClick={() => move("interview")}>Change time</Button>}</div>
      )}
      <div className="grid gap-12 lg:grid-cols-[1fr_21rem]">
        <div className="space-y-12">
          {employer && person && (
            <section><h2 className="mb-3 text-2xl">About {person.name}</h2>
              <p className="max-w-prose text-lg whitespace-pre-line">{person.about || "No summary added."}</p>
              <p className="mt-3 text-mute">{person.location && `${person.location}. `}{person.experience_years ? `${person.experience_years} years of experience.` : "New to work."} {!person.email?.endsWith(".invalid") && person.email}</p>
              <p className="mt-3"><span className="font-semibold">Skills:</span> {person.skills.join(", ")}</p>
              <div className="mt-4 flex flex-wrap items-center gap-5">{person.resume_name && app.status !== "withdrawn" && <a className={button("plain")} href={`/api/applications/${app.id}/resume`}><Download size={18} />Download resume</a>}{links.map(([name, url]) => <a key={name} className="font-semibold text-peacock underline" href={url} target="_blank" rel="noopener noreferrer nofollow">{name}</a>)}</div>
            </section>
          )}
          {app.cover_letter && <section><h2 className="mb-3 text-2xl">Cover letter</h2><p className="max-w-prose text-lg leading-relaxed break-words whitespace-pre-line">{app.cover_letter}</p></section>}
          <Messages app={app} />
        </div>
        <aside className="space-y-10">
          {employer && app.match && <section className="rounded-lg border border-line p-6"><h2 className="mb-4 text-xl">Why they match</h2><MatchReasons match={app.match} /></section>}
            <section><h2 className="mb-3 text-xl">Progress</h2><ol className="border-l-3 border-peacock">{steps.map((s, i) => <li key={i} className="pb-4 pl-4 last:pb-0"><span className="font-semibold">{s.text}</span><span className="block text-mute">{day(s.at)}</span></li>)}</ol>
            {!employer && app.status === "applied" && !app.viewed_at && <p className="mt-4 text-mute">We'll tell you when {app.job.company.name} opens it.</p>}
          </section>
          {!employer && <section className="rounded-lg bg-paper p-6"><h2 className="text-xl">About {app.job.company.name}</h2><p className="mt-1 text-mute">{[app.job.company.industry, app.job.company.size && `${app.job.company.size} people`, app.job.company.location].filter(Boolean).join(", ")}</p>{app.job.company.about && <p className="mt-3">{app.job.company.about}</p>}</section>}
          {employer ? <Notes key={app.id} app={app} /> : open && <Button look="danger" busy={act.isPending} onClick={() => confirm("Withdraw this application? You can't apply for this job again.") && act.mutate({ path: "withdraw" })}>Withdraw application</Button>}
        </aside>
      </div>
      {booking && <InterviewDialog name={person?.name ?? ""} busy={act.isPending} error={act.error} onClose={() => { setBooking(false); act.reset(); }} onSave={(interview_at, interview_place) => act.mutate({ path: "status", body: { status: "interview", interview_at, interview_place } })} />}
    </Page>
  );
}