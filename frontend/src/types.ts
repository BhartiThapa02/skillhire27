export type Role = "candidate" | "employer";
export type Status = "applied" | "shortlisted" | "interview" | "hired" | "rejected" | "withdrawn";
export type User = { id: number; email: string; name: string; role: Role; is_demo: boolean };
export type SkillMatch = { name: string; state: "have" | "related" | "missing"; via: string | null };
export type Match = {
  score: number;
  skills: SkillMatch[];
  nice_skills: SkillMatch[];
  parts?: { key: string; points: number; max: number; note: string }[];
};
export type Company = {
  id: number; name: string; industry: string; size: string; location: string; website: string; about: string;
  is_verified: boolean; is_sample: boolean;
};
export type Job = {
  id: number; company: Company; title: string; description: string; skills: string[]; nice_skills: string[];
  location: string; work_mode: "remote" | "hybrid" | "onsite"; job_type: string; min_experience: number;
  salary_min: number | null; salary_max: number | null; deadline: string | null; is_open: boolean;
  accepts_applications: boolean; created_at: string; match: Match | null; saved: boolean; application_id: number | null;
  views?: number; applicants?: number; new_applicants?: number;
};
export type Profile = {
  name: string; email: string; headline: string; location: string; experience_years: number; skills: string[]; about: string;
  linkedin: string; github: string; portfolio: string; resume_name: string; completeness: number;
};
export type Application = {
  id: number; job: { id: number; title: string; location: string; company: Company }; status: Status;
  match_score: number | null; interview_at: string | null; interview_place: string; created_at: string; viewed_at: string | null;
  candidate?: Pick<Profile, "name" | "headline" | "location" | "experience_years" | "skills"> &
    Partial<Pick<Profile, "email" | "about" | "linkedin" | "github" | "portfolio" | "resume_name">>;
};
export type ApplicationDetail = Application & {
  cover_letter: string; history: { status: Status; at: string }[]; notes?: string; match?: Match | null;
  messages: { id: number; text: string; at: string; sender: string; mine: boolean }[];
};
export type Dashboard = {
  funnel: { stage: Status; count: number }[]; waiting: number; reply_days: number | null;
  per_day: { day: string; count: number }[];
  interviews: { id: number; name: string; job: string; at: string; place: string }[];
  jobs: { id: number; title: string; views: number; applicants: number; is_open: boolean; average: number | null }[];
};