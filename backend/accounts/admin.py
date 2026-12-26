from django.contrib import admin

from .models import CandidateProfile, User


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ["email", "name", "role", "is_active", "is_demo", "date_joined"]
    list_filter = ["role", "is_active", "is_demo"]
    search_fields = ["email", "name"]
    exclude = ["password"]
    readonly_fields = ["last_login", "date_joined"]


@admin.register(CandidateProfile)
class ProfileAdmin(admin.ModelAdmin):
    list_display = ["user", "headline", "location"]
    search_fields = ["user__email", "headline"]
    exclude = ["resume_data"]