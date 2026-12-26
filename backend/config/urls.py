from django.conf import settings
from django.contrib import admin
from django.http import HttpResponse, JsonResponse
from django.urls import include, path, re_path
from django.views.decorators.cache import never_cache

admin.site.site_header = "SkillHire27 admin"
admin.site.site_title = "SkillHire27"


def api_not_found(request, **kwargs):
    return JsonResponse({"detail": "Not found."}, status=404)


@never_cache
def react_app(request, **kwargs):
    """Send every other address to React, which handles page routing in the browser."""
    index = settings.FRONTEND_DIST / "index.html"
    if not index.exists():
        return HttpResponse("Build the frontend first: cd frontend && npm run build", status=503)
    return HttpResponse(index.read_bytes(), content_type="text/html")

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("accounts.urls")),
    path("api/", include("jobs.urls")),
    path("api/", include("hiring.urls")),
    path("api/", include("demo.urls")),
    re_path(r"^api/.*$", api_not_found),
    re_path(r"^.*$", react_app),
]