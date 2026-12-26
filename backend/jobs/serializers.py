from django.utils import timezone
from rest_framework import serializers

from accounts.serializers import SkillListField, WebURLField

from .models import Company, Job


class CompanySerializer(serializers.ModelSerializer):
    website = WebURLField(required=False, allow_blank=True)

    class Meta:
        model = Company
        fields = ["id", "name", "industry", "size", "location", "website", "about", "is_verified", "is_sample"]
        read_only_fields = ["is_verified", "is_sample"]


class JobSerializer(serializers.ModelSerializer):
    """`match`, `saved` and `application_id` are filled in for the signed-in candidate."""

    company = CompanySerializer(read_only=True)
    skills = SkillListField(allow_empty=False)
    nice_skills = SkillListField(required=False)
    min_experience = serializers.IntegerField(min_value=0, max_value=40, required=False)
    match = serializers.SerializerMethodField()
    saved = serializers.SerializerMethodField()
    application_id = serializers.SerializerMethodField()

    class Meta:
        model = Job
        fields = [
            "id", "company", "title", "description", "skills", "nice_skills", "location", "work_mode", "job_type",
            "min_experience", "salary_min", "salary_max", "deadline", "is_open", "accepts_applications", "created_at",
            "match", "saved", "application_id",
        ]
        read_only_fields = ["created_at"]

    def get_match(self, job):
        return self.context.get("matches", {}).get(job.id)

    def get_saved(self, job):
        return job.id in self.context.get("saved", ())

    def get_application_id(self, job):
        return self.context.get("applied", {}).get(job.id)

    def validate(self, attrs):
        def value(name):
            return attrs.get(name, getattr(self.instance, name, None))

        if value("salary_min") and value("salary_max") and value("salary_min") > value("salary_max"):
            raise serializers.ValidationError({"salary_max": ["This must be at least the minimum salary."]})
        if attrs.get("deadline") and attrs["deadline"] < timezone.localdate():
            raise serializers.ValidationError({"deadline": ["Choose today or a later date."]})
        required = {s.lower() for s in value("skills") or []}
        if "nice_skills" in attrs:
            attrs["nice_skills"] = [s for s in attrs["nice_skills"] if s.lower() not in required]
        return attrs


class EmployerJobSerializer(JobSerializer):
    applicants = serializers.IntegerField(read_only=True)
    new_applicants = serializers.IntegerField(read_only=True)

    class Meta(JobSerializer.Meta):
        fields = [*JobSerializer.Meta.fields, "views", "applicants", "new_applicants"]
        read_only_fields = ["created_at", "views"]