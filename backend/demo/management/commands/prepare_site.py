import os

from django.core.management.base import BaseCommand

from accounts.models import User
from demo.workspace import remove_old_workspaces, seed_catalogue


class Command(BaseCommand):
    help = "Adds sample data and the admin account. Runs on every start and is safe to repeat."

    def handle(self, *args, **options):
        seed_catalogue()
        remove_old_workspaces()
        email = os.getenv("ADMIN_EMAIL", "").strip().lower()
        password = os.getenv("ADMIN_PASSWORD", "")
        if email and password:
            if not User.objects.filter(email=email).exists():
                User.objects.create_superuser(email, password, name="Site admin")
                self.stdout.write("Admin account created.")
        self.stdout.write("Site is ready.")