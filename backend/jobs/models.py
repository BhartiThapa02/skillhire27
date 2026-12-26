from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone


class Company(models.Model):
    owner = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="company")
    name = models.CharField(max_length=120)
    industry = models.CharField(max_length=80, blank=True)
    size = models.CharField(max_length=20, blank=True)
    location = models.CharField(max_length=120, blank=True)
    website = models.URLField(blank=True)
    about = models.TextField(blank=True, max_length=3000)
    # Jobs reach the public list only after an admin has checked the company.
    is_verified = models.BooleanField(default=False)
    is_sample = models.BooleanField(default=False)

    class Meta:
        verbose_name_plural = "companies"

    def __str__(self):
        return self.name


class JobQuerySet(models.QuerySet):
    def public(self):
        # Worked out on every request, so jobs disappear on the day they expire.
        return self.filter(is_open=True, company__is_verified=True).filter(
            Q(deadline__isnull=True) | Q(deadline__gte=timezone.localdate())
        )

    def visible_to(self, user):
        public = self.public()
        if user.is_authenticated and user.role == "employer":
            return public | self.filter(company__owner=user)
        return public


class Job(models.Model):
    class WorkMode(models.TextChoices):
        REMOTE = "remote"
        HYBRID = "hybrid"
        ONSITE = "onsite", "On-site"

    class JobType(models.TextChoices):
        FULL_TIME = "full_time", "Full-time"
        PART_TIME = "part_time", "Part-time"
        INTERNSHIP = "internship"
        CONTRACT = "contract"

    company = models.ForeignKey(Company, on_delete=models.CASCADE, related_name="jobs")
    title = models.CharField(max_length=140)
    description = models.TextField(max_length=8000)
    skills = models.JSONField(default=list)
    nice_skills = models.JSONField(default=list, blank=True)
    location = models.CharField(max_length=120)
    work_mode = models.CharField(max_length=10, choices=WorkMode, default=WorkMode.ONSITE)
    job_type = models.CharField(max_length=12, choices=JobType, default=JobType.FULL_TIME)
    min_experience = models.PositiveSmallIntegerField(default=0)
    salary_min = models.PositiveIntegerField(null=True, blank=True, help_text="Rupees per year")
    salary_max = models.PositiveIntegerField(null=True, blank=True, help_text="Rupees per year")
    deadline = models.DateField(null=True, blank=True)
    is_open = models.BooleanField(default=True)
    views = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(default=timezone.now, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = JobQuerySet.as_manager()

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.title} at {self.company}"

    @property
    def accepts_applications(self):
        return self.is_open and (self.deadline is None or self.deadline >= timezone.localdate())


class SavedJob(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="saved")
    job = models.ForeignKey(Job, on_delete=models.CASCADE, related_name="saves")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "job"], name="save_job_once")]