from rest_framework.permissions import BasePermission


class IsCandidate(BasePermission):
    message = "Only candidate accounts can do this."

    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == "candidate"


class IsEmployer(BasePermission):
    message = "Only employer accounts can do this."

    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == "employer"