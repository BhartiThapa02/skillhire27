"""Creates the shared sample catalogue and each visitor's private demo workspace."""
import io
import secrets
from datetime import timedelta

from django.contrib.sessions.models import Session
from django.db import transaction
from django.utils import timezone

from accounts.models import CandidateProfile, User
from hiring.models import Application, Message, Notification, StatusChange
from jobs.models import Company, Job, SavedJob
from matching.service import matches_for

from .catalog import COMPANIES, JOBS, PEOPLE

LIFETIME = timedelta(hours=24)
LAKH = 100_000


def catalogue_jobs():
    """Only the shared sample jobs, never the ones inside another visitor's workspace."""
    return Job.objects.filter(company__is_sample=True, company__owner__is_demo=False).select_related("company__owner")


def describe(summary, tasks, years):
    tasks = "\n".join(f"- {task}" for task in tasks)
    looking = f"{years}+ years of related work" if years else "Projects or coursework that show what you can do"
    return (
        f"About the role\n{summary}\n\nWhat you'll do\n{tasks}\n\nWhat we're looking for\n- {looking}\n"
        "- Clear writing and a habit of asking questions early\n- Care for the people who use what you build"
    )


def resume_docx(name, headline, city, years, skills, about):
    from docx import Document

    document = Document()
    document.add_heading(name, 0)
    document.add_paragraph(f"{headline}, {city}")
    document.add_heading("Summary", 1)
    document.add_paragraph(about)
    document.add_heading("Experience", 1)
    document.add_paragraph(f"{years} years" if years else "Recent graduate")
    document.add_heading("Skills", 1)
    document.add_paragraph(", ".join(skills))
    document.add_paragraph("Sample resume for a fictional person.")
    buffer = io.BytesIO()
    document.save(buffer)
    return buffer.getvalue()


@transaction.atomic
def seed_catalogue():
    """Safe to run on every start: creates what is missing and keeps posting dates recent."""
    now = timezone.now()
    companies = []
    for index, (name, industry, size, location, about) in enumerate(COMPANIES):
        # Owners and sample people are inactive with no password, so nobody can sign in as them.
        owner, _ = User.objects.get_or_create(
            email=f"owner{index}@sample.invalid",
            defaults={"name": f"{name} hiring team", "role": "employer", "is_active": False, "password": "!"},
        )
        company, _ = Company.objects.update_or_create(
            owner=owner,
            defaults={
                "name": name, "industry": industry, "size": size, "location": location, "about": about,
                "is_verified": True, "is_sample": True,
            },
        )
        companies.append(company)
    for c, title, skills, nice, location, mode, kind, years, low, high, days, summary, tasks in JOBS:
        job, _ = Job.objects.get_or_create(
            company=companies[c], title=title,
            defaults={
                "description": describe(summary, tasks, years), "skills": skills, "nice_skills": nice,
                "location": location, "work_mode": mode, "job_type": kind, "min_experience": years,
                "salary_min": low * LAKH, "salary_max": high * LAKH,
            },
        )
        Job.objects.filter(pk=job.pk).update(created_at=now - timedelta(days=days, hours=job.pk % 7))
    for index, (name, headline, city, years, skills, about) in enumerate(PEOPLE):
        person, _ = User.objects.get_or_create(
            email=f"person{index}@sample.invalid",
            defaults={"name": name, "role": "candidate", "is_active": False, "password": "!"},
        )
        CandidateProfile.objects.get_or_create(
            user=person,
            defaults={
                "headline": headline, "location": city, "experience_years": years, "skills": skills, "about": about,
                "resume_name": f"{name} resume.docx",
                "resume_data": resume_docx(name, headline, city, years, skills, about),
            },
        )


def remove_old_workspaces():
    User.objects.filter(is_demo=True, date_joined__lt=timezone.now() - LIFETIME).delete()
    Session.objects.filter(expire_date__lt=timezone.now()).delete()


def add_application(user, job, status, days_ago, letter="", notes="", interview_in=None):
    """Create an application with a believable history behind it."""
    now = timezone.now()
    created = now - timedelta(days=days_ago, hours=3)
    match = matches_for(user, [job]).get(job.id)
    application = Application.objects.create(
        candidate=user, job=job, status=status, cover_letter=letter, notes=notes, created_at=created,
        match_score=match and match["score"],
        interview_at=(timezone.localtime() + timedelta(days=interview_in)).replace(hour=11, minute=30, second=0, microsecond=0)
        if interview_in else None,
        interview_place="Video call" if interview_in else "",
    )
    path = {
        "applied": ["applied"], "shortlisted": ["applied", "shortlisted"],
        "interview": ["applied", "shortlisted", "interview"], "hired": ["applied", "shortlisted", "interview", "hired"],
        "rejected": ["applied", "rejected"],
    }[status]
    step = timedelta(days=days_ago) / len(path)
    StatusChange.objects.bulk_create(
        StatusChange(application=application, status=s, at=created + step * i) for i, s in enumerate(path)
    )
    return application


@transaction.atomic
def create_workspace(role):
    user = User(email=f"demo-{secrets.token_hex(8)}@demo.invalid", role=role, is_demo=True)
    user.set_unusable_password()
    return _candidate(user) if role == "candidate" else _employer(user)


def _candidate(user):
    user.name = "Asha Verma"
    user.save()
    CandidateProfile.objects.create(
        user=user, headline="Python and web developer", location="Pune", experience_years=2,
        skills=["Python", "Django", "React", "JavaScript", "SQL", "Git", "HTML", "CSS"],
        about="I build web apps from the database to the screen. My last project cut a clinic's booking time from five minutes to one.",
        github="https://github.com/",
    )
    jobs = {job.title: job for job in catalogue_jobs()}
    letter = "Hello,\n\nI've spent two years building Django and React apps, and I'd like to do that for your customers.\n\nAsha Verma"
    talk = add_application(user, jobs["Full Stack Developer"], "interview", 6, letter, interview_in=2)
    add_application(user, jobs["Junior Python Developer"], "shortlisted", 4, letter)
    add_application(user, jobs["Django Developer"], "applied", 1, letter)
    add_application(user, jobs["Node.js Developer"], "rejected", 9, letter)
    owner = talk.job.company.owner
    now = timezone.now()
    Message.objects.create(application=talk, sender=owner, at=now - timedelta(hours=20), text="Hi Asha, we liked your clinic project. Could you walk us through it on the call?")
    Message.objects.create(application=talk, sender=user, at=now - timedelta(hours=18), text="Happy to. I'll share a short demo and the code.")
    Message.objects.create(application=talk, sender=owner, at=now - timedelta(hours=2), text="Perfect. The call link will be in your email. See you then.")
    Notification.objects.create(user=user, application=talk, at=now - timedelta(hours=2), text="Mango Ledger sent a message about Full Stack Developer")
    SavedJob.objects.create(user=user, job=jobs["Python Developer"])
    SavedJob.objects.create(user=user, job=jobs["React Developer"])
    return user


def _employer(user):
    user.name = "Nikhil Desai"
    user.save()
    company = Company.objects.create(
        owner=user, name="Northlight Labs", industry="Travel technology", size="11-50", location="Pune", is_sample=True,
        about="We make trip-planning tools for small travel agencies.",
    )
    made = []
    for source, views in (("Full Stack Developer", 184), ("Python Backend Engineer", 131), ("React Developer", 96)):
        job = catalogue_jobs().get(title=source)
        job.pk, job._state.adding, job.company, job.views = None, True, company, views
        job.created_at = timezone.now() - timedelta(days=14)
        job.save()
        made.append(job)
    people = list(User.objects.filter(email__startswith="person", email__endswith="@sample.invalid").order_by("id"))
    plan = [
        (0, 2, "interview", 9, 1), (0, 10, "shortlisted", 7, None), (0, 0, "shortlisted", 5, None),
        (0, 11, "applied", 2, None), (0, 1, "applied", 1, None), (0, 5, "rejected", 10, None), (0, 9, "applied", 1, None),
        (1, 8, "interview", 8, 3), (1, 0, "applied", 3, None), (1, 10, "applied", 2, None), (1, 7, "rejected", 6, None),
        (2, 6, "hired", 13, None), (2, 3, "shortlisted", 6, None), (2, 9, "applied", 4, None), (2, 4, "applied", 1, None),
    ]
    first = None
    for job_index, person, status, days, interview in plan:
        candidate = people[person]
        application = add_application(
            candidate, made[job_index], status, days,
            f"Hello,\n\n{candidate.profile.about} I'd like to bring that to Northlight Labs.\n\n{candidate.name}",
            "Strong take-home task. Ask about working with travel agents." if status == "interview" else "", interview,
        )
        first = first or application
    now = timezone.now()
    Message.objects.create(application=first, sender=user, at=now - timedelta(hours=30), text="Hi Farah, are you free for a 45-minute call this week?")
    Message.objects.create(application=first, sender=first.candidate, at=now - timedelta(hours=26), text="Yes, any morning works for me. Looking forward to it.")
    Notification.objects.create(user=user, application=first, at=now - timedelta(hours=26), text=f"Farah Siddiqui sent a message about {first.job.title}")
    return user