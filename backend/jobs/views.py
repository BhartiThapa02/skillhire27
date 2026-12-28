from django.db.models import Count, F, Q, TextField
from django.db.models.functions import Cast
from django.shortcuts import get_object_or_404
from rest_framework import viewsets
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.generics import ListAPIView, RetrieveAPIView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import CandidateProfile
from accounts.permissions import IsCandidate, IsEmployer
from hiring.models import Application
from matching import ai
from matching.engine import score_skills_only
from matching.service import matches_for
from matching.skills import ALIASES, normalise

from .models import Company, Job, SavedJob
from .serializers import CompanySerializer, EmployerJobSerializer, JobSerializer


def personal_context(request, jobs):
    user, jobs = request.user, list(jobs)
    context = {"request": request, "matches": matches_for(user, jobs)}
    if user.is_authenticated and user.role == "candidate":
        ids = [job.id for job in jobs]
        context["saved"] = set(SavedJob.objects.filter(user=user, job__in=ids).values_list("job_id", flat=True))
        context["applied"] = dict(Application.objects.filter(candidate=user, job__in=ids).values_list("job_id", "id"))
    return context


class JobListView(ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = JobSerializer

    def filtered(self):
        params = self.request.query_params
        jobs = Job.objects.public().select_related("company").annotate(skill_text=Cast("skills", TextField()))
        for word in params.get("q", "").split()[:6]:
            jobs = jobs.filter(
                Q(title__icontains=word) | Q(company__name__icontains=word)
                | Q(skill_text__icontains=word) | Q(description__icontains=word)
            )
        if location := params.get("location", "").strip():
            jobs = jobs.filter(location__icontains=location)
        for name in ("work_mode", "job_type"):
            if values := [v for v in params.get(name, "").split(",") if v]:
                jobs = jobs.filter(**{f"{name}__in": values})
        for name, lookup in (("experience", "min_experience__lte"), ("salary", "salary_max__gte")):
            if value := params.get(name):
                if not value.isascii() or not value.isdigit() or len(value) > 9:
                    raise ValidationError({name: ["Enter a whole number."]})
                jobs = jobs.filter(**{lookup: int(value)})
        return jobs

    def list(self, request):
        jobs = self.filtered()
        if request.query_params.get("sort") == "match":
            jobs = list(jobs[:500])
            matches = matches_for(request.user, jobs)
            jobs.sort(key=lambda job: -matches[job.id]["score"] if job.id in matches else 0)
        page = self.paginate_queryset(jobs)
        data = JobSerializer(page, many=True, context=personal_context(request, page)).data
        return self.get_paginated_response(data)


class JobDetailView(RetrieveAPIView):
    permission_classes = [AllowAny]

    def retrieve(self, request, pk):
        # Candidates can still open a closed job they applied to or saved.
        allowed = Q(pk__in=Job.objects.visible_to(request.user).values("pk"))
        if request.user.is_authenticated:
            allowed |= Q(applications__candidate=request.user) | Q(saves__user=request.user)
        job = get_object_or_404(Job.objects.filter(allowed).select_related("company").distinct(), pk=pk)
        if job.company.owner_id != request.user.id:
            Job.objects.filter(pk=pk).update(views=F("views") + 1)
        return Response(JobSerializer(job, context=personal_context(request, [job])).data)


class MatchesView(APIView):
    """The candidate's best open jobs, leaving out ones they already applied to."""

    permission_classes = [IsCandidate]

    def get(self, request):
        jobs = list(
            Job.objects.public().select_related("company").exclude(applications__candidate=request.user)[:500]
        )
        matches = matches_for(request.user, jobs)
        has_skills = bool(matches) or not jobs
        jobs = sorted((j for j in jobs if j.id in matches), key=lambda j: -matches[j.id]["score"])
        top = [j for j in jobs if matches[j.id]["score"] >= 40][:12]
        # Skills that would open the most doors among jobs the person nearly fits.
        gaps = {}
        for job in jobs[:15]:
            for skill in matches[job.id]["skills"]:
                if skill["state"] != "have":
                    gaps[skill["name"]] = gaps.get(skill["name"], 0) + 1
        return Response({
            "jobs": JobSerializer(top, many=True, context=personal_context(request, top)).data,
            "gaps": [{"name": n, "jobs": c} for n, c in sorted(gaps.items(), key=lambda g: (-g[1], g[0]))[:6]],
            "has_skills": has_skills,
        })


class PreviewView(APIView):
    """Homepage demo: pick skills, see matching jobs, no account needed."""

    permission_classes = [AllowAny]
    throttle_scope = "preview"

    def get(self, request):
        skills = normalise(request.query_params.get("skills", "").split(",")[:12])
        jobs = Job.objects.public().select_related("company")[:300]
        scored = [(job, score_skills_only(skills, job)) for job in jobs] if skills else []
        scored.sort(key=lambda pair: -pair[1]["score"])
       
        good = sum(match["score"] >= 50 for _, match in scored)
        return Response({
            "good": good,
            "jobs": [
                {"id": j.id, "title": j.title, "company": j.company.name, "location": j.location, "match": m}
                for j, m in scored[:max(good, 4)]
            ],
        })


class SkillsView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        return Response(sorted(ALIASES))


class SavedView(APIView):
    permission_classes = [IsCandidate]

    def get(self, request):
        jobs = Job.objects.filter(saves__user=request.user).select_related("company").order_by("-saves__created_at")
        return Response(JobSerializer(jobs, many=True, context=personal_context(request, jobs)).data)


class SaveJobView(APIView):
    permission_classes = [IsCandidate]

    def put(self, request, pk):
        SavedJob.objects.get_or_create(user=request.user, job=get_object_or_404(Job.objects.public(), pk=pk))
        return Response({"saved": True})

    def delete(self, request, pk):
        SavedJob.objects.filter(user=request.user, job_id=pk).delete()
        return Response({"saved": False})


class MyCompanyView(APIView):
    permission_classes = [IsEmployer]

    def get(self, request):
        company = Company.objects.filter(owner=request.user).first()
        return Response(CompanySerializer(company).data if company else None)

    def put(self, request):
        company = Company.objects.filter(owner=request.user).first()
        serializer = CompanySerializer(company, data=request.data)
        serializer.is_valid(raise_exception=True)
        # A verified company that changes its name goes back for checking.
        renamed = company and company.is_verified and serializer.validated_data["name"] != company.name
        serializer.save(owner=request.user, **({"is_verified": False} if renamed else {}))
        return Response(serializer.data)


def require_company(user):
    company = Company.objects.filter(owner=user).first()
    if not company:
        raise ValidationError({"detail": "Add your company details first."})
    return company


class EmployerJobViewSet(viewsets.ModelViewSet):
    permission_classes = [IsEmployer]
    serializer_class = EmployerJobSerializer
    pagination_class = None

    def get_queryset(self):
        # Every action goes through this filter, so employers only ever reach their own jobs.
        return Job.objects.filter(company__owner=self.request.user).select_related("company").annotate(
            applicants=Count("applications", filter=~Q(applications__status="withdrawn")),
            new_applicants=Count("applications", filter=Q(applications__status="applied")),
        )

    def perform_create(self, serializer):
        serializer.save(company=require_company(self.request.user))


class CoverLetterView(APIView):
    permission_classes = [IsCandidate]
    throttle_scope = "ai"

    def post(self, request, pk):
        job = get_object_or_404(Job.objects.public().select_related("company"), pk=pk)
        profile = CandidateProfile.objects.filter(user=request.user).first()
        if not profile:
            raise NotFound("Fill in your profile first.")
        text, source = ai.cover_letter(request.user, profile, job, matches_for(request.user, [job]).get(job.id))
        return Response({"text": text, "source": source})


class JobDescriptionView(APIView):
    permission_classes = [IsEmployer]
    throttle_scope = "ai"

    def post(self, request):
        title = str(request.data.get("title", "")).strip()[:140]
        skills = request.data.get("skills")
        if not title:
            raise ValidationError({"title": ["Add a job title first."]})
        skills = normalise(skills[:20]) if isinstance(skills, list) else []
        years = request.data.get("min_experience")
        text, source = ai.job_description(
            require_company(request.user), title, skills, years if isinstance(years, int) else 0,
            str(request.data.get("notes", "")),
        )
        return Response({"text": text, "source": source})