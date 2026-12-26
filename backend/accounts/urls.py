from django.urls import path

from . import views

urlpatterns = [
    path("auth/session", views.SessionView.as_view()),
    path("auth/register", views.RegisterView.as_view()),
    path("auth/login", views.LoginView.as_view()),
    path("auth/logout", views.LogoutView.as_view()),
    path("auth/password", views.PasswordView.as_view()),
    path("auth/account", views.AccountView.as_view()),
    path("profile", views.ProfileView.as_view()),
    path("profile/resume", views.ResumeView.as_view()),
]