from django.contrib.auth import login
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from accounts.views import PublicAuthView, session_payload

from .workspace import create_workspace, remove_old_workspaces


class DemoView(PublicAuthView):
    """One click gives each visitor a private workspace, so visitors never see each other's data."""

    throttle_scope = "demo"

    def post(self, request):
        role = request.data.get("role")
        if role not in {"candidate", "employer"}:
            raise ValidationError({"detail": "Choose candidate or employer."})
        remove_old_workspaces()
        login(request._request, create_workspace(role))
        return Response(session_payload(request._request), status=201)