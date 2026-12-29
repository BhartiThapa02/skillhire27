import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, ChevronDown, Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from "react-router";
import { api } from "./api";
import { ago } from "./format";
import { useAuth, useSession } from "./session";
import { button, useToast } from "./ui";

type Notes = { unread: number; items: { id: number; text: string; is_read: boolean; at: string; application: number }[] };

function Notifications() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const client = useQueryClient();
  const { data } = useQuery({ queryKey: ["notifications"], queryFn: () => api<Notes>("notifications"), refetchInterval: 45_000 });
  const read = useMutation({ mutationFn: () => api<Notes>("notifications", { method: "POST" }), onSuccess: (d) => client.setQueryData(["notifications"], d) });
  useEffect(() => setOpen(false), [location]);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  const unread = data?.unread ?? 0;
  return (
    <div ref={box} className="relative">
      <button aria-label={`Notifications, ${unread} unread`} aria-expanded={open} onClick={() => setOpen(!open)} className="relative flex size-11 items-center justify-center rounded-md hover:bg-paper">
        <Bell size={21} />{unread > 0 && <span className="absolute top-1 right-0.5 min-w-5 rounded-full bg-marigold px-1 text-center text-xs leading-5 font-bold">{unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-[min(23rem,calc(100vw-2.5rem))] rounded-lg border border-line bg-white shadow-xl max-sm:-right-12">
          <div className="flex items-center justify-between border-b border-line px-4 py-2"><h2 className="text-lg">Notifications</h2>{unread > 0 && <button className={button("quiet")} onClick={() => read.mutate()}>Mark all read</button>}</div>
          {data?.items.length ? (
            <ul className="max-h-96 overflow-auto">
              {data.items.map((n) => (
                <li key={n.id}><Link to={`/applications/${n.application}`} className={`block border-b border-line px-4 py-3 hover:bg-paper ${n.is_read ? "" : "border-l-4 border-l-marigold"}`}>{n.text}<span className="block text-sm text-mute">{ago(n.at)}</span></Link></li>
              ))}
            </ul>
          ) : <p className="px-4 py-6 text-mute">Updates about your applications will show here.</p>}
        </div>
      )}
    </div>
  );
}

export function Logo() {
  return <span className="flex items-center gap-2.5 font-display text-2xl font-bold tracking-tight"><img src="/favicon.svg" alt="" className="size-8" />SkillHire27</span>;
}

const JOB_LINKS = [["/jobs", "All jobs"], ["/jobs?work_mode=remote", "Remote jobs"], ["/jobs?work_mode=hybrid", "Hybrid jobs"], ["/jobs?job_type=internship", "Internships"], ["/jobs?experience=0", "Jobs for freshers"]];
const CITY_LINKS = ["Bengaluru", "Pune", "Mumbai", "Delhi", "Hyderabad"].map((city) => [`/jobs?location=${city}`, `Jobs in ${city}`]);
const EMPLOYER_LINKS = [["/register?role=employer", "Post a job"], ["/login", "Employer login"], ["/#employers", "How hiring works"]];

/** A header menu that opens on click, and closes on Escape, on a click outside, or after choosing a link. */
function DropDown({ label, groups, right = false }: { label: string; groups: { title?: string; links: string[][] }[]; right?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button aria-expanded={open} onClick={() => setOpen(!open)} className="flex h-18 items-center gap-1.5 font-medium hover:text-peacock">{label}<ChevronDown size={17} aria-hidden className={open ? "rotate-180" : ""} /></button>
      {open && (
        <div className={`absolute top-full z-30 flex gap-10 rounded-b-lg border border-line bg-white p-6 shadow-xl ${right ? "right-0" : "-left-6"}`}>
          {groups.map((group, i) => (
            <div key={i} className="whitespace-nowrap">
              {group.title && <p className="mb-1.5 text-sm text-mute">{group.title}</p>}
              <ul>{group.links.map(([to, text]) => <li key={to}><Link to={to} onClick={() => setOpen(false)} className="block py-1.5 font-medium hover:text-peacock hover:underline hover:underline-offset-4">{text}</Link></li>)}</ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Layout() {
  const { user, loading } = useSession();
  const auth = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location]);
  const links = user?.role === "employer"
    ? [["/employer", "Overview"], ["/employer/jobs", "Jobs and applicants"], ["/employer/company", "Company"]]
    : user ? [["/matches", "For you"], ["/jobs", "All jobs"], ["/applications", "Applications"], ["/saved", "Saved"], ["/profile", "Profile"]] : [["/#how-it-works", "How it works"]];
  const base = "flex items-center border-y-3 border-t-transparent py-2 font-medium lg:h-18 lg:py-0";
  // Links with a # jump to a part of the homepage, so they are never marked as the current page.
  const nav = links.map(([to, text]) => to.includes("#")
    ? <Link key={to} to={to} className={`${base} border-b-transparent hover:text-peacock`}>{text}</Link>
    : <NavLink key={to} to={to} end={to === "/employer"} className={({ isActive }) => `${base} ${isActive ? "border-b-marigold text-peacock" : "border-b-transparent hover:text-peacock"}`}>{text}</NavLink>);
  const initials = user?.name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();
  const signOut = () => auth("logout").catch((e) => toast(e.message));
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only z-50 bg-marigold p-3 focus:not-sr-only focus:absolute">Skip to content</a>
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center gap-4 px-5 lg:min-h-18 lg:gap-10">
          <Link to="/" aria-label="SkillHire27 homepage"><Logo /></Link>
          <nav aria-label="Main" className="hidden gap-8 lg:flex">{!user && <DropDown label="Jobs" groups={[{ title: "Popular", links: JOB_LINKS }, { title: "By city", links: CITY_LINKS }]} />}{nav}</nav>
          <div className="ml-auto flex items-center gap-2">
            {user && <Notifications />}
            {!loading && !user && (
              <>
                <Link to="/login" className={`${button("plain")} px-5! max-lg:hidden!`}>Log in</Link>
                <Link to="/register" className={`${button()} px-5! max-lg:hidden!`}>Register</Link>
                <div className="ml-4 hidden border-l border-line pl-6 lg:block"><DropDown right label="For employers" groups={[{ links: EMPLOYER_LINKS }]} /></div>
              </>
            )}
            {user && <><Link to="/account" className="hidden items-center gap-2.5 rounded-md px-2 py-1.5 font-medium hover:bg-paper lg:flex"><span aria-hidden className="flex size-9 items-center justify-center rounded-full bg-peacock text-sm font-semibold text-white">{initials}</span>{user.name}</Link><button onClick={signOut} className={`${button("plain")} hidden! lg:inline-flex!`}>Log out</button></>}
            <button className="-mr-2.5 flex size-11 items-center justify-center rounded-md hover:bg-paper lg:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X size={27} /> : <Menu size={27} />}</button>
          </div>
        </div>
        {open && (
          <nav aria-label="Menu" className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-line bg-white px-5 pt-2 pb-6 shadow-xl lg:hidden">
            <ul className="divide-y divide-line">
              {(user ? [...links, ["/account", "Account"]] : [...JOB_LINKS, ...links, ["/#employers", "For employers"], ["/register?role=employer", "Post a job"]]).map(([to, text]) => (
                <li key={to}><Link to={to} onClick={() => setOpen(false)} className="block py-3.5 text-lg font-medium">{text}</Link></li>
              ))}
            </ul>
            {user
              ? <button onClick={signOut} className={`${button("plain")} mt-5 w-full`}>Log out</button>
              : <div className="mt-5 grid grid-cols-2 gap-3"><Link to="/login" className={button("plain")}>Log in</Link><Link to="/register" className={button()}>Register</Link></div>}
          </nav>
        )}
      </header>
      {user?.is_demo && (
               <div className="bg-marigold-soft"><p className="mx-auto max-w-6xl px-5 py-2.5"><strong>Demo workspace.</strong> Only you can see it, and it's deleted after 24 hours. Change anything you like.{user.role === "candidate" && " Sample companies reply about a minute after you apply."}</p></div>
      )}
      <div className="flex-1"><Outlet /></div>
      <footer className="border-t border-line bg-paper"><p className="mx-auto max-w-6xl px-5 py-6 text-mute">SkillHire27 is a portfolio project. Companies, jobs and people marked “sample” are fictional.</p></footer>
      <ScrollRestoration />
    </div>
  );
}