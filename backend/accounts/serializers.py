from django.contrib.auth import password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from matching.skills import normalise

from .models import CandidateProfile, User


class SkillListField(serializers.ListField):
    child = serializers.CharField(max_length=40)

    def __init__(self, **kwargs):
        super().__init__(max_length=40, **kwargs)

    def to_internal_value(self, data):
        return normalise(super().to_internal_value(data))


class WebURLField(serializers.URLField):
    def to_internal_value(self, data):
        if data and not str(data).lower().startswith(("http://", "https://")):
            raise serializers.ValidationError("Start the link with https://")
        return super().to_internal_value(data)


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "email", "name", "role", "is_demo"]


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, max_length=128)

    class Meta:
        model = User
        fields = ["email", "name", "role", "password"]

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate(self, attrs):
        try:
            password_validation.validate_password(
                attrs["password"], User(email=attrs["email"], name=attrs["name"])
            )
        except DjangoValidationError as error:
            raise serializers.ValidationError({"password": error.messages}) from error
        return attrs

    def create(self, data):
        return User.objects.create_user(**data)


class ProfileSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="user.name", max_length=120)
    email = serializers.EmailField(source="user.email", read_only=True)
    skills = SkillListField(required=False)
    experience_years = serializers.IntegerField(min_value=0, max_value=50, required=False)
    linkedin = WebURLField(required=False, allow_blank=True)
    github = WebURLField(required=False, allow_blank=True)
    portfolio = WebURLField(required=False, allow_blank=True)
    completeness = serializers.SerializerMethodField()

    class Meta:
        model = CandidateProfile
        fields = [
            "name", "email", "headline", "location", "experience_years", "skills", "about",
            "linkedin", "github", "portfolio", "resume_name", "completeness",
        ]
        read_only_fields = ["resume_name"]

    def get_completeness(self, profile):
        parts = [
            profile.headline, profile.location, profile.skills, profile.about,
            profile.resume_name, profile.linkedin or profile.github or profile.portfolio,
        ]
        return round(100 * sum(bool(part) for part in parts) / len(parts))

    def update(self, profile, data):
        if user_data := data.pop("user", None):
            profile.user.name = user_data["name"]
            profile.user.save(update_fields=["name"])
        return super().update(profile, data)