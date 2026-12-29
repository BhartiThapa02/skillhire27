from rest_framework import serializers

from jobs.serializers import CompanySerializer

from .models import Application, Message, Notification, StatusChange


class HistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = StatusChange
        fields = ["status", "at"]


class MessageSerializer(serializers.ModelSerializer):
    sender = serializers.CharField(source="sender.name", read_only=True)
    mine = serializers.SerializerMethodField()

    class Meta:
        model = Message
        fields = ["id", "text", "at", "sender", "mine"]
        read_only_fields = ["at"]

    def get_mine(self, message):
        return message.sender_id == self.context["request"].user.id


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "text", "is_read", "at", "application"]


class CandidateListSerializer(serializers.ModelSerializer):
    """What a candidate sees. Employer notes are deliberately not listed here."""

    job = serializers.SerializerMethodField()

    class Meta:
        model = Application
        fields = ["id", "job", "status", "match_score", "interview_at", "interview_place", "created_at", "viewed_at"]

    def get_job(self, app):
        return {
            "id": app.job_id, "title": app.job.title, "location": app.job.location,
            "company": CompanySerializer(app.job.company).data,
        }


class EmployerListSerializer(CandidateListSerializer):
    candidate = serializers.SerializerMethodField()

    class Meta:
        model = Application
        fields = [*CandidateListSerializer.Meta.fields, "candidate"]

    def get_candidate(self, app):
        profile = getattr(app.candidate, "profile", None)
        return {
            "name": app.candidate.name,
            "headline": profile.headline if profile else "",
            "location": profile.location if profile else "",
            "experience_years": profile.experience_years if profile else 0,
            "skills": profile.skills if profile else [],
        }


class DetailMixin(serializers.Serializer):
    history = HistorySerializer(many=True, read_only=True)
    messages = MessageSerializer(many=True, read_only=True)


class CandidateDetailSerializer(DetailMixin, CandidateListSerializer):
    class Meta:
        model = Application
        fields = [*CandidateListSerializer.Meta.fields, "cover_letter", "history", "messages"]


class EmployerDetailSerializer(DetailMixin, EmployerListSerializer):
    match = serializers.SerializerMethodField()

    class Meta:
        model = Application
        fields = [*EmployerListSerializer.Meta.fields, "cover_letter", "history", "messages", "notes", "match"]
        read_only_fields = [f for f in fields if f != "notes"]

    def get_candidate(self, app):
        data = super().get_candidate(app)
        if profile := getattr(app.candidate, "profile", None):
            data |= {
                "email": app.candidate.email, "about": profile.about, "linkedin": profile.linkedin,
                "github": profile.github, "portfolio": profile.portfolio, "resume_name": profile.resume_name,
            }
        return data

    def get_match(self, app):
        from matching.service import matches_for

        return matches_for(app.candidate, [app.job]).get(app.job_id)