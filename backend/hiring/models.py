from django.conf import settings
from django.db import models
from django.utils import timezone

USER = settings.AUTH_USER_MODEL


class Application(models.Model):
    class Status(models.TextChoices):
        APPLIED = "applied"
        SHORTLISTED = "shortlisted"
        INTERVIEW = "interview"
        HIRED = "hired"
        REJECTED = "rejected", "Not selected"
        WITHDRAWN = "withdrawn"

    candidate = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="applications")
    job = models.ForeignKey("jobs.Job", on_delete=models.CASCADE, related_name="applications")
    cover_letter = models.TextField(blank=True, max_length=4000)
    status = models.CharField(max_length=12, choices=Status, default=Status.APPLIED)
    match_score = models.PositiveSmallIntegerField(null=True)
    interview_at = models.DateTimeField(null=True, blank=True)
    interview_place = models.CharField(max_length=200, blank=True)
    notes = models.TextField(blank=True, max_length=4000)  # private to the employer
    created_at = models.DateTimeField(default=timezone.now)
    viewed_at = models.DateTimeField(null=True, blank=True)  # when the employer first opened it

    class Meta:
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint(fields=["candidate", "job"], name="apply_once")]

    def __str__(self):
        return f"{self.candidate} for {self.job}"


class StatusChange(models.Model):
    application = models.ForeignKey(Application, on_delete=models.CASCADE, related_name="history")
    status = models.CharField(max_length=12, choices=Application.Status)
    at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["at", "id"]


class Message(models.Model):
    application = models.ForeignKey(Application, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="+")
    text = models.TextField(max_length=2000)
    at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["at", "id"]


class Notification(models.Model):
    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="notifications")
    application = models.ForeignKey(Application, on_delete=models.CASCADE, related_name="+")
    text = models.CharField(max_length=300)
    is_read = models.BooleanField(default=False)
    at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-at", "-id"]