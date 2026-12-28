import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, FileText, MapPin, Search, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { api } from "../api";
import { place, salary } from "../format";
import { home, useAuth, useSession } from "../session";
import type { Job, Match, Role } from "../types";
import { button, Button, ErrorNote, MatchStrip, SkillList } from "../ui";

const CHOICES = ["Python", "Django", "React", "JavaScript", "SQL", "Node.js", "AWS", "Docker", "Figma", "Excel", "Machine Learning", "SEO"];
type Preview = { good: number; jobs: { id: number; title: string; company: string; location: string; match: Match }[] };

export function DemoButtons({ dark = false }: { dark?: boolean }) {
  const auth = useAuth();
  const [busy, setBusy] = useState<Role | null>(null);
  const [error, setError] = useState<unknown>(null);
  const start = (role: Role) => {
    setBusy(role); setError(null);
    auth("demo", { role }).catch((e) => { setError(e); setBusy(null); });
  };
  return (
    <div>
      <div className="flex flex-wrap gap-3">
        <Button look="accent" busy={busy === "candidate"} disabled={!!busy} onClick={() => start("candidate")}>Try it as a candidate</Button>
        <Button look="plain" className={dark ? "border-white! bg-transparent! text-white! hover:bg-white/10!" : ""} busy={busy === "employer"} disabled={!!busy} onClick={() => start("employer")}>Try it as an employer</Button>
      </div>
      {error != null && <div className="mt-3"><ErrorNote error={error} /></div>}
    </div>
  );
}

const SHORT_LIST = 4;

function MatchDemo() {
  const [skills, setSkills] = useState(["Python", "React", "SQL"]);
  const [picked, setPicked] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const query = useQuery({
    queryKey: ["preview", skills], placeholderData: keepPreviousData,
    queryFn: () => api<Preview>(`preview?skills=${encodeURIComponent(skills.join(","))}`),
  });
  const jobs = skills.length ? (query.data?.jobs ?? []) : [];
  const good = query.data?.good ?? 0;
  const shown = all ? jobs : jobs.slice(0, SHORT_LIST);
  const job = shown.find((j) => j.id === picked) ?? shown[0];
  const toggle = (s: string) => {
    setSkills(skills.includes(s) ? skills.filter((x) => x !== s) : [...skills, s]);
    setPicked(null); setAll(false);
  };
  return (
    <section aria-label="Try the match" className="overflow-hidden rounded-xl border border-line bg-white text-ink shadow-[0_24px_60px_-32px_rgb(8_60_65/0.45)]">
      <div className="border-b border-line p-5 sm:p-7">
        <h2 className="text-2xl sm:text-3xl">Try it: pick the skills you know</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {CHOICES.map((s) => {
            const on = skills.includes(s);
            return <button key={s} aria-pressed={on} onClick={() => toggle(s)} className={`flex min-h-10 items-center gap-1.5 rounded-full border px-4 font-medium ${on ? "border-peacock bg-peacock text-white" : "border-line hover:border-peacock hover:bg-paper"}`}>{on && <Check size={16} aria-hidden />}{s}</button>;
          })}
        </div>
      </div>
      {query.isError ? <div className="p-7"><ErrorNote error={query.error} retry={query.refetch} /></div> : !job ? <p className="min-h-96 p-7 text-mute">{skills.length ? "Finding jobs…" : "Pick a skill to see jobs."}</p> : (
        <div className="grid lg:grid-cols-[1fr_24rem]">
          <div className="p-5 sm:p-7">
            <p className="mb-3 font-semibold" aria-live="polite">{good ? `${good} job${good === 1 ? "" : "s"} where you have half the skills or more` : "Closest jobs. Add another skill to improve them."}</p>
            <ul className={all ? "max-h-104 overflow-y-auto pr-2" : ""}>
              {shown.map((j) => (
                <li key={j.id}>
                  <button aria-pressed={j.id === job.id} onClick={() => setPicked(j.id)} className={`grid w-full items-center gap-x-6 gap-y-2 rounded-lg border px-4 py-3 text-left sm:grid-cols-[1fr_11rem] ${j.id === job.id ? "border-peacock bg-paper" : "border-transparent hover:bg-paper"}`}>
                    <span><span className="block font-semibold">{j.title}</span><span className="text-mute">{j.company}, {j.location}</span></span>
                    <MatchStrip match={j.match} />
                  </button>
                </li>
              ))}
            </ul>
            {jobs.length > SHORT_LIST && <button onClick={() => { setAll(!all); setPicked(null); }} aria-expanded={all} className={`${button("quiet")} mt-3 ml-4`}>{all ? "Show fewer" : `Show all ${jobs.length} jobs`}</button>}
          </div>
          <div className="flex flex-col border-t border-line bg-paper p-5 sm:p-7 lg:border-t-0 lg:border-l">
            <p className="text-mute">Why it's a {job.match.score}% match</p>
            <h3 className="mt-1 text-2xl">{job.title}</h3>
            <div className="mt-5 mb-6"><SkillList skills={job.match.skills} /></div>
            <Link to={`/jobs/${job.id}`} className={`${button()} mt-auto`}>View this job</Link>
          </div>
        </div>
      )}
    </section>
  );
}

function JobCard({ job }: { job: Job }) {
  return (
    <li className="relative flex flex-col rounded-lg border border-line p-5 hover:border-peacock">
      <h3 className="text-lg"><Link to={`/jobs/${job.id}`} className="after:absolute after:inset-0">{job.title}</Link></h3>
      <p className="mt-0.5 text-mute">{job.company.name}</p>
      <p className="mt-4 font-semibold">{salary(job)}</p>
      <p className="text-mute">{place(job)}</p>
      <ul className="mt-4 flex flex-wrap gap-1.5 pt-1">{job.skills.slice(0, 3).map((s) => <li key={s} className="rounded bg-peacock-soft px-2 py-0.5 text-sm font-medium">{s}</li>)}</ul>
    </li>
  );
}

const Point = ({ children }: { children: string }) => <li className="flex gap-3"><Check size={20} aria-hidden className="mt-1 shrink-0 text-peacock" />{children}</li>;

/** Small pictures of the product, built from the same parts as the real pages. */
function ResumePicture() {
  return (
    <figure className="rounded-xl bg-peacock-soft p-5 sm:p-8">
      <div className="rounded-lg bg-white p-5 shadow-sm">
        <p className="flex items-center gap-2.5 font-semibold"><FileText size={20} aria-hidden className="text-peacock" />resume.pdf</p>
        <p className="mt-3 text-mute">Skills found</p>
        <ul className="mt-2 flex flex-wrap gap-2">{["Python", "Django", "SQL", "Git"].map((s) => <li key={s} className="rounded bg-peacock px-2.5 py-1 font-medium text-white">{s}</li>)}</ul>
      </div>
      <div className="mt-3 ml-6 rounded-lg bg-white p-5 shadow-sm sm:ml-16">
        <p className="flex items-center gap-2.5 font-semibold"><Sparkles size={20} aria-hidden className="text-peacock" />Cover letter, drafted for you</p>
        <div aria-hidden className="mt-4 space-y-2.5">{["w-full", "w-11/12", "w-4/5"].map((w) => <div key={w} className={`h-2 rounded-full bg-line ${w}`} />)}</div>
      </div>
      <figcaption className="mt-4 text-sm text-mute">Example from the candidate side</figcaption>
    </figure>
  );
}

const BOARD: [string, [string, number][]][] = [["Applied", [["Meera", 82], ["Rohan", 64]]], ["Shortlisted", [["Aditi", 91]]], ["Interview", [["Karan", 88]]], ["Hired", [["Sana", 94]]]];
function BoardPicture() {
  return (
    <figure className="rounded-xl bg-peacock-soft p-5 sm:p-8">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {BOARD.map(([stage, people]) => (
          <div key={stage}>
            <p className="mb-2 text-sm font-semibold">{stage}</p>
            <ul className="space-y-2">{people.map(([name, score]) => (
              <li key={name} className="rounded-lg bg-white p-3 shadow-sm"><span className="block font-medium">{name}</span><span className="font-display text-lg font-bold">{score}%</span><span aria-hidden className="mt-1 block h-1.5 rounded-full bg-line"><span className="block h-full rounded-full bg-peacock" style={{ width: `${score}%` }} /></span></li>
            ))}</ul>
          </div>
        ))}
      </div>
      <figcaption className="mt-4 text-sm text-mute">Example from the employer side</figcaption>
    </figure>
  );
}

/** Sends the visitor to the real jobs page with what they typed already in the address. */
function HeroSearch() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const search = () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (city.trim()) params.set("location", city.trim());
    navigate(`/jobs?${params}`);
  };
  const input = "min-h-12 w-full rounded-md bg-transparent px-2 text-ink placeholder:text-mute";
  return (
    <form role="search" onSubmit={(e) => { e.preventDefault(); search(); }} className="grid items-center gap-x-4 gap-y-2 rounded-xl bg-white p-2.5 text-mute shadow-2xl md:grid-cols-[1.4fr_1fr_auto]">
      <label className="flex items-center pl-3"><Search size={21} aria-hidden className="shrink-0 text-peacock" /><input aria-label="Skill or job title" placeholder="Skill or job title" className={input} value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <label className="flex items-center border-line pl-3 max-md:border-t max-md:pt-2 md:border-l"><MapPin size={21} aria-hidden className="shrink-0 text-peacock" /><input aria-label="City" placeholder="City" className={input} value={city} onChange={(e) => setCity(e.target.value)} /></label>
      <Button type="submit" look="accent" className="min-h-12! px-7!">Search jobs</Button>
    </form>
  );
}

export function Landing() {
  const { user } = useSession();
  const jobs = useQuery({ queryKey: ["jobs", "newest"], queryFn: () => api<{ count: number; results: Job[] }>("jobs") });
  useEffect(() => { document.title = "SkillHire27: find the job your skills deserve"; }, []);
  return (
    <main id="main">
      <div className="relative isolate overflow-hidden bg-peacock-dark text-white">
               {/* On a phone the photo comes first. On a computer it fills the background. */}
        <img src="/office.jpg" alt="" fetchPriority="high" className="h-72 w-full object-cover object-[52%_65%] sm:h-96 lg:absolute lg:inset-0 lg:-z-20 lg:size-full lg:origin-bottom-left lg:scale-125 lg:object-center" />
        <div className="absolute inset-x-0 top-0 h-72 bg-linear-to-b from-transparent from-55% to-peacock-dark sm:h-96 lg:hidden" />
        <div className="absolute inset-0 -z-10 bg-linear-to-r from-peacock-dark/95 from-5% via-peacock-dark/80 via-40% to-transparent to-80% max-lg:hidden" />
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-10 px-5 pt-4 pb-10 lg:min-h-[43rem] lg:gap-14 lg:pt-24">
          <div>
            <h1 className="max-w-3xl text-5xl leading-none font-bold sm:text-6xl lg:text-[5.6rem]">Find the job your skills deserve</h1>
            <p className="mt-7 max-w-lg text-xl leading-relaxed text-peacock-soft">See which jobs suit you, which skills match and which ones you're missing.</p>
            <div className="mt-8">{user ? <Link to={home(user)} className={button("accent")}>Go to your workspace</Link> : <><DemoButtons dark /><p className="mt-3 text-peacock-soft">No sign-up needed for the demo.</p></>}</div>
          </div>
          <HeroSearch />
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-5 pt-16 lg:pt-24"><MatchDemo /></div>

      <section id="how-it-works" className="mx-auto max-w-6xl scroll-mt-10 space-y-16 px-5 py-20 lg:space-y-24 lg:py-28">
        <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 className="text-3xl sm:text-4xl">Looking for work? Start with your resume</h2>
            <ul className="mt-6 space-y-3 text-lg"><Point>Your skills are read from your resume, so there's less to type.</Point><Point>Your best matches come first, with the reasons shown.</Point><Point>AI drafts a cover letter that you edit and send.</Point><Point>You always see where each application stands.</Point></ul>
          </div>
          <ResumePicture />
        </div>
        <div id="employers" className="grid scroll-mt-28 items-center gap-8 lg:grid-cols-2 lg:gap-16">
          <div className="lg:order-2">
            <h2 className="text-3xl sm:text-4xl">Hiring? See the best fit first</h2>
            <ul className="mt-6 space-y-3 text-lg"><Point>Applicants are sorted by fit, and you can check why.</Point><Point>Drag people from applied to hired on one board.</Point><Point>AI drafts the job description from a title and skills.</Point><Point>Interviews, messages and private notes stay together.</Point></ul>
          </div>
          <BoardPicture />
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><h2 className="text-3xl sm:text-4xl">Newest jobs</h2><Link to="/jobs" className={button("quiet")}>See all {jobs.data?.count} jobs<ArrowRight size={18} aria-hidden /></Link></div>
          {jobs.isError && <ErrorNote error={jobs.error} retry={jobs.refetch} />}
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{jobs.data?.results.slice(0, 6).map((j) => <JobCard key={j.id} job={j} />)}</ul>
        </div>
      </section>

      {!user && (
        <section className="bg-peacock text-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-8 px-5 py-14"><h2 className="text-3xl sm:text-4xl">See it from both sides</h2><DemoButtons dark /></div>
        </section>
      )}
    </main>
  );
}