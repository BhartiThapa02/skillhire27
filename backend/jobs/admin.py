from django.contrib import admin

from .models import Company, Job


@admin.register(Company)
class CompanyAdmin(admin.ModelAdmin):
    list_display = ["name", "owner", "industry", "is_verified", "is_sample"]
    list_filter = ["is_verified", "is_sample"]
    search_fields = ["name", "owner__email"]
    actions = ["verify"]

    @admin.action(description="Verify selected companies and publish their jobs")
    def verify(self, request, queryset):
        self.message_user(request, f"{queryset.update(is_verified=True)} companies verified.")


@admin.register(Job)
class JobAdmin(admin.ModelAdmin):
    list_display = ["title", "company", "location", "is_open", "views", "created_at"]
    list_filter = ["is_open", "work_mode", "job_type"]
    search_fields = ["title", "company__name"]