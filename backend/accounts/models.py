from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models


class UserManager(BaseUserManager):
    def create_user(self, email, password=None, **extra):
        if not email:
            raise ValueError("An email address is required.")
        user = self.model(email=email.strip().lower(), **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra):
        return self.create_user(email, password, is_staff=True, is_superuser=True, **extra)


class User(AbstractUser):
    class Role(models.TextChoices):
        CANDIDATE = "candidate"
        EMPLOYER = "employer"

    username = None
    first_name = None
    last_name = None
    email = models.EmailField(unique=True)
    name = models.CharField(max_length=120)
    role = models.CharField(max_length=12, choices=Role, default=Role.CANDIDATE)
    # Demo visitors get their own temporary account, removed after 24 hours.
    is_demo = models.BooleanField(default=False)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["name"]
    objects = UserManager()

    def __str__(self):
        return self.email


class CandidateProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="profile")
    headline = models.CharField(max_length=140, blank=True)
    location = models.CharField(max_length=120, blank=True)
    experience_years = models.PositiveSmallIntegerField(default=0)
    skills = models.JSONField(default=list, blank=True)
    about = models.TextField(blank=True, max_length=3000)
    linkedin = models.URLField(blank=True)
    github = models.URLField(blank=True)
    portfolio = models.URLField(blank=True)
    # Kept in the database because free hosts wipe the disk on every restart.
    resume_name = models.CharField(max_length=160, blank=True)
    resume_data = models.BinaryField(null=True, blank=True)
    resume_text = models.TextField(blank=True)

    def __str__(self):
        return f"Profile of {self.user}"