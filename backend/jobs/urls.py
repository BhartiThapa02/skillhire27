from django.urls import include, path
from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter(trailing_slash=False)
router.register("employer/jobs", views.EmployerJobViewSet, basename="employer-job")

urlpatterns = [
    path("jobs", views.JobListView.as_view()),
    path("jobs/<int:pk>", views.JobDetailView.as_view()),
    path("jobs/<int:pk>/save", views.SaveJobView.as_view()),
    path("jobs/<int:pk>/cover-letter", views.CoverLetterView.as_view()),
    path("matches", views.MatchesView.as_view()),
    path("preview", views.PreviewView.as_view()),
    path("skills", views.SkillsView.as_view()),
    path("saved", views.SavedView.as_view()),
    path("employer/company", views.MyCompanyView.as_view()),
    path("employer/job-description", views.JobDescriptionView.as_view()),
    path("", include(router.urls)),
]