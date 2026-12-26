"""Connects the matching engine to the database."""
from django.core.cache import cache
from django.db.models import Count, Max

from accounts.models import CandidateProfile
from jobs.models import Job

from .engine import Corpus, job_text, score


def corpus():
    stamp = Job.objects.aggregate(n=Count("id"), latest=Max("updated_at"))
    key = f"corpus-{stamp['n']}-{stamp['latest'].timestamp() if stamp['latest'] else 0}"
    found = cache.get(key)
    if found is None:
        found = Corpus([job_text(job) for job in Job.objects.order_by("-id")[:1000]])
        cache.set(key, found, 600)
    return found


def matches_for(user, jobs):
    """Match details by job id, or nothing until the candidate has added some skills."""
    if not user.is_authenticated or user.role != "candidate":
        return {}
    profile = CandidateProfile.objects.defer("resume_data").filter(user=user).first()
    if not profile or not profile.skills:
        return {}
    words = corpus()
    return {job.id: score(profile, job, words) for job in jobs}