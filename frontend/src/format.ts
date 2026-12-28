import type { Job, Status } from "./types";

export const STATUS: Record<Status, string> = {
  applied: "Applied", shortlisted: "Shortlisted", interview: "Interview", hired: "Hired", rejected: "Not selected", withdrawn: "Withdrawn",
};
export const MODES = { remote: "Remote", hybrid: "Hybrid", onsite: "On-site" };
export const TYPES: Record<string, string> = { full_time: "Full-time", part_time: "Part-time", internship: "Internship", contract: "Contract" };

const lakh = (n: number) => String(Math.round(n / 10_000) / 10);
export function salary(job: Job) {
  const { salary_min: low, salary_max: high } = job;
  if (low && high) return low === high ? `₹${lakh(low)} lakh a year` : `₹${lakh(low)}–${lakh(high)} lakh a year`;
  if (low) return `From ₹${lakh(low)} lakh a year`;
  if (high) return `Up to ₹${lakh(high)} lakh a year`;
  return "Pay not listed";
}
export const experience = (years: number) => (years ? `${years}+ years` : "No experience needed");
export const place = (job: Job) => (job.work_mode === "remote" ? "Remote" : `${job.location}, ${MODES[job.work_mode].toLowerCase()}`);
export const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
export const dayTime = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export function ago(iso: string) {
  const hours = Math.max(0, (Date.now() - new Date(iso).getTime()) / 3_600_000);
  if (hours < 1) return "just now";
  if (hours < 24) return `${Math.floor(hours)}h ago`;
  const days = Math.floor(hours / 24);
  return days < 30 ? `${days}d ago` : day(iso);
}