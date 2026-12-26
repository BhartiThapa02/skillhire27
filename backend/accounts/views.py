from urllib.parse import quote

from django.contrib.auth import authenticate, login, logout, password_validation, update_session_auth_hash
from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import HttpResponse
from django.middleware.csrf import get_token
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from matching.skills import extract, normalise

from .models import CandidateProfile
from .permissions import IsCandidate
from .resume import ResumeError, read_resume
from .serializers import ProfileSerializer, RegisterSerializer, UserSerializer


def session_payload(request):
    user = request.user
    return {
        "user": UserSerializer(user).data if user.is_authenticated else None,
        "csrf": get_token(request),
    }


class SessionView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        return Response(session_payload(request))


class PublicAuthView(APIView):
    """Login-type requests. Django's CSRF check is applied even to signed-out visitors."""

    permission_classes = [AllowAny]
    throttle_scope = "auth"

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        from rest_framework.authentication import SessionAuthentication

        SessionAuthentication().enforce_csrf(request)


class RegisterView(PublicAuthView):
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        if user.role == "candidate":
            CandidateProfile.objects.create(user=user)
        login(request._request, user)
        request.user = user
        return Response(session_payload(request._request), status=201)


class LoginView(PublicAuthView):
    def post(self, request):
        user = authenticate(
            request._request,
            username=str(request.data.get("email", "")).strip().lower(),
            password=str(request.data.get("password", "")),
        )
        if user is None:
            raise ValidationError({"detail": "Email or password is incorrect."})
        login(request._request, user)
        return Response(session_payload(request._request))


class LogoutView(APIView):
    def post(self, request):
        logout(request._request)
        return Response(session_payload(request._request))


class PasswordView(APIView):
    throttle_scope = "auth"

    def post(self, request):
        if request.user.is_demo:
            raise PermissionDenied("Demo accounts don't have a password.")
        if not request.user.check_password(str(request.data.get("current", ""))):
            raise ValidationError({"current": ["This isn't your current password."]})
        new = str(request.data.get("new", ""))
        try:
            password_validation.validate_password(new, request.user)
        except DjangoValidationError as error:
            raise ValidationError({"new": error.messages}) from error
        request.user.set_password(new)
        request.user.save(update_fields=["password"])
        update_session_auth_hash(request._request, request.user)
        return Response(session_payload(request._request))


class AccountView(APIView):
    throttle_scope = "auth"

    def delete(self, request):
        user = request.user
        if not user.is_demo and not user.check_password(str(request.data.get("password", ""))):
            raise ValidationError({"password": ["This isn't your current password."]})
        logout(request._request)
        user.delete()
        return Response(status=204)


class ProfileView(APIView):
    permission_classes = [IsCandidate]

    def profile(self, request):
        return CandidateProfile.objects.get_or_create(user=request.user)[0]

    def get(self, request):
        return Response(ProfileSerializer(self.profile(request)).data)

    def patch(self, request):
        serializer = ProfileSerializer(self.profile(request), data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


def resume_response(profile):
    """Always a download, never opened in the page, because the file is untrusted."""
    if not profile.resume_data:
        return HttpResponse(status=404)
    is_pdf = profile.resume_name.lower().endswith(".pdf")
    response = HttpResponse(
        bytes(profile.resume_data),
        content_type="application/pdf" if is_pdf else "application/octet-stream",
    )
    response["Content-Disposition"] = f"attachment; filename*=UTF-8''{quote(profile.resume_name)}"
    response["X-Content-Type-Options"] = "nosniff"
    return response


class ResumeView(ProfileView):
    throttle_scope = "upload"

    def get_throttles(self):
        return super().get_throttles() if self.request.method == "POST" else []

    def get(self, request):
        return resume_response(self.profile(request))

    def post(self, request):
        upload = request.FILES.get("resume")
        if not upload:
            raise ValidationError({"detail": "Choose a file first."})
        try:
            data, text = read_resume(upload)
        except ResumeError as error:
            raise ValidationError({"detail": str(error)}) from error
        profile = self.profile(request)
        found = extract(text)
        new = [skill for skill in found if skill not in profile.skills]
        extension = ".pdf" if data.startswith(b"%PDF") else ".docx"
        profile.resume_name = upload.name.rsplit(".", 1)[0][:140] + extension
        profile.resume_data, profile.resume_text = data, text
        profile.skills = normalise(profile.skills + new)[:40]
        profile.save()
        return Response({"profile": ProfileSerializer(profile).data, "added_skills": new})

    def delete(self, request):
        profile = self.profile(request)
        profile.resume_name, profile.resume_data, profile.resume_text = "", None, ""
        profile.save()
        return Response(ProfileSerializer(profile).data)