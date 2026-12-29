from datetime import timedelta

from django.db import IntegrityError, transaction
from django.db.models import Avg, Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import CandidateProfile
from accounts.permissions import IsCandidate, IsEmployer
from accounts.views import resume_response
from demo.replies import reply_as_sample_companies
from jobs.models import Job
from matching.service import matches_for

from .models import Application, Message, Notification, StatusChange
from .serializers import (
    CandidateDetailSerializer, CandidateListSerializer, EmployerDetailSerializer, EmployerListSerializer,
    MessageSerializer, NotificationSerializer,
)

Status = Application.Status


def my_applications(user):
    """The one place that decides which applications a person may see."""
    if user.role == "employer":
        mine = Application.objects.filter(job__company__owner=user)
    else:
        mine = Application.objects.filter(candidate=user)
    return mine.select_related("job__company", "candidate__profile").defer(
        "candidate__profile__resume_data", "candidate__profile__resume_text"
    )


def notify(user, application, text):
    if user.is_active:  # sample people can't sign in, so nobody would read these
        Notification.objects.create(user=user, application=application, text=text[:300])


def set_status(application, status):
    application.status = status
    application.save()
    StatusChange.objects.create(application=application, status=status)


class ApplyView(APIView):
    permission_classes = [IsCandidate]

    def post(self, request, pk):
        job = get_object_or_404(Job.objects.public().select_related("company__owner"), pk=pk)
        letter = str(request.data.get("cover_letter", "")).strip()
        if len(letter) > 4000:
            raise ValidationError({"cover_letter": ["Keep this under 4,000 characters."]})
        if not CandidateProfile.objects.filter(user=request.user).exclude(skills=[]).exists():
            raise ValidationError({"detail": "Add your skills to your profile before applying."})
        match = matches_for(request.user, [job]).get(job.id)
        try:
            with transaction.atomic():
                application = Application.objects.create(
                    candidate=request.user, job=job, cover_letter=letter, match_score=match and match["score"]
                )
                StatusChange.objects.create(application=application, status=Status.APPLIED)
                notify(job.company.owner, application, f"{request.user.name} applied for {job.title}")
                notify(request.user, application, f"Your application for {job.title} was sent to {job.company.name}")
        except IntegrityError as error:
            raise ValidationError({"detail": "You've already applied for this job."}) from error
        return Response({"id": application.id}, status=201)


class ApplicationListView(APIView):
    def get(self, request):
        reply_as_sample_companies(request.user)
        applications = my_applications(request.user)
        employer = request.user.role == "employer"
        if employer:
            if (job := request.query_params.get("job", "")).isdecimal():
                applications = applications.filter(job_id=int(job))
            applications = applications.exclude(status=Status.WITHDRAWN).order_by("-match_score", "-created_at")
        serializer = EmployerListSerializer if employer else CandidateListSerializer
        return Response(serializer(applications[:500], many=True).data)


class ApplicationView(APIView):
    def application(self, request, pk):
        return get_object_or_404(my_applications(request.user), pk=pk)

    def answer(self, request, application):
        application = self.application(request, application.pk)
        serializer = EmployerDetailSerializer if request.user.role == "employer" else CandidateDetailSerializer
        return Response(serializer(application, context={"request": request}).data)

    def get(self, request, pk):
        reply_as_sample_companies(request.user)
        application = self.application(request, pk)
        if request.user.role == "employer" and application.status != Status.WITHDRAWN:
            # Only the first visit counts, and update() makes sure the candidate is told once.
            if Application.objects.filter(pk=pk, viewed_at=None).update(viewed_at=timezone.now()):
                notify(application.candidate, application, f"{application.job.company.name} opened your application for {application.job.title}")
        request.user.notifications.filter(application=application, is_read=False).update(is_read=True)
        return self.answer(request, application)


class StatusInput(serializers.Serializer):
    status = serializers.ChoiceField(["applied", "shortlisted", "interview", "hired", "rejected"])
    interview_at = serializers.DateTimeField(required=False, allow_null=True)
    interview_place = serializers.CharField(max_length=200, required=False, allow_blank=True)

    def validate(self, attrs):
        if attrs["status"] == "interview":
            if not attrs.get("interview_at"):
                raise serializers.ValidationError({"interview_at": ["Choose a date and time."]})
            if attrs["interview_at"] < timezone.now():
                raise serializers.ValidationError({"interview_at": ["Choose a time in the future."]})
        return attrs


class ApplicationStatusView(ApplicationView):
    permission_classes = [IsEmployer]
    TEXT = {
        "applied": "moved back to applied", "shortlisted": "shortlisted", "interview": "moved to interview",
        "hired": "accepted. You're hired!", "rejected": "not selected this time",
    }

    @transaction.atomic
    def post(self, request, pk):
        application = self.application(request, pk)
        if application.status == Status.WITHDRAWN:
            raise ValidationError({"detail": "The candidate withdrew this application."})
        serializer = StatusInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        if data["status"] == "interview":
            application.interview_at = data["interview_at"]
            application.interview_place = data.get("interview_place", "")
        elif data["status"] in {"applied", "shortlisted"}:
            application.interview_at, application.interview_place = None, ""
        if data["status"] != application.status or data["status"] == "interview":
            set_status(application, data["status"])
            notify(
                application.candidate, application,
                f"{application.job.title} at {application.job.company.name}: your application was {self.TEXT[data['status']]}",
            )
        return self.answer(request, application)


class NotesView(ApplicationView):
    permission_classes = [IsEmployer]

    def put(self, request, pk):
        application = self.application(request, pk)
        serializer = EmployerDetailSerializer(application, data={"notes": request.data.get("notes", "")}, partial=True)
        serializer.is_valid(raise_exception=True)
        application.notes = serializer.validated_data["notes"]
        application.save(update_fields=["notes"])
        return self.answer(request, application)


class WithdrawView(ApplicationView):
    permission_classes = [IsCandidate]

    @transaction.atomic
    def post(self, request, pk):
        application = self.application(request, pk)
        if application.status in {Status.HIRED, Status.REJECTED, Status.WITHDRAWN}:
            raise ValidationError({"detail": "This application is already closed."})
        set_status(application, Status.WITHDRAWN)
        notify(application.job.company.owner, application, f"{request.user.name} withdrew from {application.job.title}")
        return self.answer(request, application)


class MessagesView(ApplicationView):
    def post(self, request, pk):
        application = self.application(request, pk)
        if application.status == Status.WITHDRAWN:
            raise ValidationError({"detail": "This application was withdrawn."})
        serializer = MessageSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        Message.objects.create(application=application, sender=request.user, text=serializer.validated_data["text"])
        owner = application.job.company.owner
        other = application.candidate if request.user.id == owner.id else owner
        notify(other, application, f"{request.user.name} sent a message about {application.job.title}")
        return self.answer(request, application)


class ApplicantResumeView(ApplicationView):
    permission_classes = [IsEmployer]

    def get(self, request, pk):
        application = self.application(request, pk)
        if application.status == Status.WITHDRAWN:
            raise PermissionDenied("The candidate withdrew this application.")
        return resume_response(CandidateProfile.objects.get(user=application.candidate_id))


class NotificationsView(APIView):
    def get(self, request):
        reply_as_sample_companies(request.user)
        mine = request.user.notifications
        return Response({
            "unread": mine.filter(is_read=False).count(),
            "items": NotificationSerializer(mine.all()[:20], many=True).data,
        })

    def post(self, request):
        request.user.notifications.filter(is_read=False).update(is_read=True)
        return self.get(request)


class DashboardView(APIView):
    permission_classes = [IsEmployer]

    def get(self, request):
        applications = Application.objects.filter(job__company__owner=request.user)
        active = applications.exclude(status=Status.WITHDRAWN)
        reached = {
            stage: StatusChange.objects.filter(application__in=active, status=stage).values("application").distinct().count()
            for stage in ("shortlisted", "interview", "hired")
        }
        first_replies = []
        for app in active.prefetch_related("history"):
            change = next((h for h in app.history.all() if h.status != "applied"), None)
            if change:
                first_replies.append((change.at - app.created_at).total_seconds() / 86400)
        today = timezone.localdate()
        per_day = {today - timedelta(days=n): 0 for n in range(13, -1, -1)}
        for at in applications.filter(created_at__gte=timezone.now() - timedelta(days=15)).values_list("created_at", flat=True):
            day = timezone.localtime(at).date()
            if day in per_day:
                per_day[day] += 1
        interviews = active.filter(status="interview", interview_at__gte=timezone.now()).select_related("job", "candidate")
        jobs = Job.objects.filter(company__owner=request.user).annotate(
            applicants=Count("applications", filter=~Q(applications__status="withdrawn")),
            average=Avg("applications__match_score", filter=~Q(applications__status="withdrawn")),
        )
        return Response({
            "funnel": [{"stage": "applied", "count": active.count()}, *[{"stage": s, "count": c} for s, c in reached.items()]],
            "waiting": active.filter(status="applied").count(),
            "reply_days": round(sum(first_replies) / len(first_replies), 1) if first_replies else None,
            "per_day": [{"day": day.isoformat(), "count": count} for day, count in per_day.items()],
            "interviews": [
                {"id": a.id, "name": a.candidate.name, "job": a.job.title, "at": a.interview_at, "place": a.interview_place}
                for a in interviews.order_by("interview_at")[:5]
            ],
            "jobs": [
                {"id": j.id, "title": j.title, "views": j.views, "applicants": j.applicants, "is_open": j.is_open,
                 "average": round(j.average) if j.average is not None else None}
                for j in jobs
            ],
        })