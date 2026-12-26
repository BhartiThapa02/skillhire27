from django.urls import path

from . import views

urlpatterns = [
    path("jobs/<int:pk>/apply", views.ApplyView.as_view()),
    path("applications", views.ApplicationListView.as_view()),
    path("applications/<int:pk>", views.ApplicationView.as_view()),
    path("applications/<int:pk>/status", views.ApplicationStatusView.as_view()),
    path("applications/<int:pk>/notes", views.NotesView.as_view()),
    path("applications/<int:pk>/withdraw", views.WithdrawView.as_view()),
    path("applications/<int:pk>/messages", views.MessagesView.as_view()),
    path("applications/<int:pk>/resume", views.ApplicantResumeView.as_view()),
    path("notifications", views.NotificationsView.as_view()),
    path("employer/dashboard", views.DashboardView.as_view()),
]