"""Sample companies have nobody behind them, so this gives their applicants a realistic, clearly marked reply."""
from datetime import timedelta

from django.db import transaction
from django.db.models import F
from django.utils import timezone

from hiring.models import Application, Message, Notification, StatusChange

OPENS_AFTER = timedelta(seconds=20)
ANSWERS_AFTER = timedelta(seconds=60)
NOTE = "\n\nThis is an automatic reply from a sample company."


def reply_as_sample_companies(user):
    """Runs when a candidate checks for news, so no background worker is needed."""
    if user.role != "candidate":
        return
    now = timezone.now()
    waiting = Application.objects.filter(
        candidate=user, status="applied", job__company__is_sample=True, job__company__owner__is_active=False,
        created_at__gte=F("candidate__date_joined"), created_at__lte=now - OPENS_AFTER,
    ).select_related("job__company__owner")
    for application in waiting:
        job, company = application.job, application.job.company
        this = Application.objects.filter(pk=application.pk)
        with transaction.atomic():
            # update() returns 1 only for the first request, so nobody gets the same news twice.
            if this.filter(viewed_at=None).update(viewed_at=now):
                Notification.objects.create(user=user, application=application, text=f"{company.name} opened your application for {job.title}")
            good = (application.match_score or 0) >= 50
            if application.created_at > now - ANSWERS_AFTER or application.messages.filter(sender=company.owner).exists():
                continue
            if good and not this.filter(status="applied").update(status="shortlisted"):
                continue
            if good:
                StatusChange.objects.create(application=application, status="shortlisted")
                news = f"{job.title} at {company.name}: your application was shortlisted"
                text = f"Hi {user.name.split()[0]}, your skills are a good fit for {job.title}. We've shortlisted you and will suggest a time to talk."
            else:
                news = f"{company.name} sent a message about {job.title}"
                text = f"Hi {user.name.split()[0]}, thank you for applying for {job.title}. We're still comparing applications and will update you here."
            Message.objects.create(application=application, sender=company.owner, text=text + NOTE)
            Notification.objects.create(user=user, application=application, text=news)