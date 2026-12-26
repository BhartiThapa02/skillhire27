"""Explainable matching. Every point in the score can be traced to a reason shown on screen.

    skills       70   required skills (nice-to-have skills share up to 15 of these)
    experience   15   years compared with the minimum asked
    relevance    10   wording overlap between profile/resume and job (TF-IDF cosine)
    location      5   same place, or remote
"""
import math
import re
from collections import Counter

from .skills import related_to

WEIGHTS = {"skills": 70, "experience": 15, "relevance": 10, "location": 5}
CREDIT = {"have": 1.0, "related": 0.5, "missing": 0.0}
STOP = set(
    "a an and are as at be by for from has have in is it of on or our that the their this to we will with you your "
    "work working team role job years experience who what can us not into about more than using use".split()
)


def tokens(text):
    return [w for w in re.findall(r"[a-z][a-z0-9+#.]*[a-z0-9+#]", text.lower()) if w not in STOP]


class Corpus:
    """Word rarity across all jobs, so "Django" counts for more than "develop"."""

    def __init__(self, documents):
        documents = [set(tokens(d)) for d in documents]
        self.size = len(documents)
        self.frequency = Counter(word for doc in documents for word in doc)

    def vector(self, text):
        counts = Counter(tokens(text))
        weights = {
            word: (1 + math.log(n)) * (math.log((1 + self.size) / (1 + self.frequency[word])) + 1)
            for word, n in counts.items()
        }
        length = math.sqrt(sum(w * w for w in weights.values())) or 1
        return {word: w / length for word, w in weights.items()}

    def similarity(self, left, right):
        a, b = self.vector(left), self.vector(right)
        if len(b) < len(a):
            a, b = b, a
        return sum(weight * b.get(word, 0) for word, weight in a.items())


def job_text(job):
    return f"{job.title} {job.title} {job.description} {' '.join(job.skills)}"


def profile_text(profile):
    return " ".join([profile.headline, profile.about, " ".join(profile.skills), profile.resume_text])


def compare_skills(wanted, owned):
    lookup = {s.lower() for s in owned}
    result = []
    for skill in wanted:
        if skill.lower() in lookup:
            result.append({"name": skill, "state": "have", "via": None})
        else:
            via = related_to(skill, owned)
            result.append({"name": skill, "state": "related" if via else "missing", "via": via})
    return result


def coverage(compared):
    return sum(CREDIT[s["state"]] for s in compared) / len(compared) if compared else 1.0


def skill_points(required, nice):
    if not nice:
        return coverage(required) * WEIGHTS["skills"]
    return coverage(required) * (WEIGHTS["skills"] - 15) + coverage(nice) * 15


def score_skills_only(owned, job):
    """Used by the homepage preview, where skills are all we know."""
    required = compare_skills(job.skills, owned)
    return {"score": round(100 * coverage(required)), "skills": required, "nice_skills": []}


def score(profile, job, corpus):
    required = compare_skills(job.skills, profile.skills)
    nice = compare_skills(job.nice_skills, profile.skills)

    gap = job.min_experience - profile.experience_years
    experience = 1.0 if gap <= 0 else max(0.0, 1 - gap / max(job.min_experience, 2))
    experience_note = (
        f"{profile.experience_years} years; the job asks for {job.min_experience}+"
        if job.min_experience else "Open to people starting out"
    )

    city = profile.location.split(",")[0].strip().lower()
    same_city = bool(city) and city in job.location.lower()
    location = 1.0 if job.work_mode == "remote" or same_city else 0.0
    location_note = (
        "Remote, so location doesn't matter" if job.work_mode == "remote"
        else f"Both in {job.location}" if same_city
        else f"The job is in {job.location}"
    )

    # Real resume-to-job similarity rarely passes 0.35, so that is treated as full marks.
    relevance = min(1.0, corpus.similarity(profile_text(profile), job_text(job)) / 0.35)

    points = {
        "skills": skill_points(required, nice),
        "experience": experience * WEIGHTS["experience"],
        "relevance": relevance * WEIGHTS["relevance"],
        "location": location * WEIGHTS["location"],
    }
    have = sum(s["state"] == "have" for s in required)
    notes = {
        "skills": f"{have} of {len(required)} required skills",
        "experience": experience_note,
        "relevance": "How closely the profile's wording fits the job",
        "location": location_note,
    }
    return {
        "score": round(sum(points.values())),
        "skills": required,
        "nice_skills": nice,
        "parts": [
            {"key": key, "points": round(points[key], 1), "max": WEIGHTS[key], "note": notes[key]}
            for key in WEIGHTS
        ],
    }