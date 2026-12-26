from django.http import JsonResponse


class HealthCheckMiddleware:
    """Answers the host's health checks first, before host names, HTTPS or the database matter."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path == "/api/health":
            return JsonResponse({"status": "ok"})
        return self.get_response(request)