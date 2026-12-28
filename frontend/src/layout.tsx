import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Menu, X } from "lucide-react";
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

export function Layout() {
  const { user, loading } = useSession();
  const auth = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location]);
  const links = user?.role === "employer"
    ? [["/employer", "Overview"], ["/employer/jobs", "Jobs and applicants"], ["/employer/company", "Company"]]
    : user ? [["/matches", "For you"], ["/jobs", "All jobs"], ["/applications", "Applications"], ["/saved", "Saved"], ["/profile", "Profile"]] : [["/jobs", "Find jobs"], ["/#how-it-works", "How it works"], ["/#employers", "For employers"]];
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
          <nav aria-label="Main" className="hidden gap-8 lg:flex">{nav}</nav>
          <div className="ml-auto flex items-center gap-2">
            {user && <Notifications />}
            {!loading && !user && <><Link to="/login" className="px-4 py-2 font-semibold hover:text-peacock max-sm:hidden">Log in</Link><Link to="/register" className={`${button()} whitespace-nowrap sm:px-5!`}>Sign up</Link></>}
            {user && <><Link to="/account" className="hidden items-center gap-2.5 rounded-md px-2 py-1.5 font-medium hover:bg-paper lg:flex"><span aria-hidden className="flex size-9 items-center justify-center rounded-full bg-peacock text-sm font-semibold text-white">{initials}</span>{user.name}</Link><button onClick={signOut} className={`${button("plain")} hidden! lg:inline-flex!`}>Log out</button></>}
            <button className="flex size-11 items-center justify-center lg:hidden" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
          </div>
        </div>
        {open && (
          <nav aria-label="Menu" className="flex flex-col items-start gap-1 border-t border-line px-5 py-4 lg:hidden">
            {nav}{user ? <><NavLink to="/account" className="py-2 font-medium">Account</NavLink><button className="py-2 font-medium" onClick={signOut}>Log out</button></> : <Link to="/login" className="py-2 font-medium">Log in</Link>}
          </nav>
        )}
      </header>
      {user?.is_demo && (
        <div className="bg-marigold-soft"><p className="mx-auto max-w-6xl px-5 py-2.5"><strong>Demo workspace.</strong> Only you can see it, and it's deleted after 24 hours. Change anything you like.</p></div>
      )}
      <div className="flex-1"><Outlet /></div>
      <footer className="border-t border-line bg-paper"><p className="mx-auto max-w-6xl px-5 py-6 text-mute">SkillHire27 is a portfolio project. Companies, jobs and people marked “sample” are fictional.</p></footer>
      <ScrollRestoration />
    </div>
  );
}