"""Management command to seed the initial super_admin account idempotently."""

import os

from django.core.management.base import BaseCommand

from accounts.models import User


class Command(BaseCommand):
    help = 'Seed a default super_admin account if none exists in the database.'

    def handle(self, *args, **options):
        if User.objects.filter(role=User.Role.SUPER_ADMIN).exists():
            self.stdout.write(
                self.style.WARNING('A super_admin account already exists. Skipping seed.')
            )
            return

        username = os.environ.get('CINEREVIEW_SUPERADMIN_USERNAME', 'superAdmin').strip()
        email = os.environ.get(
            'CINEREVIEW_SUPERADMIN_EMAIL', 'superadmin@cinereview.local'
        ).strip().lower()
        password = os.environ.get('CINEREVIEW_SUPERADMIN_PASSWORD', 'SuperAdmin123')

        if User.objects.filter(username__iexact=username).exists():
            self.stdout.write(
                self.style.WARNING(
                    f'User "{username}" already exists with a different role. Skipping seed.'
                )
            )
            return

        user = User.objects.create_superuser(
            username=username,
            email=email,
            password=password,
        )
        self.stdout.write(
            self.style.SUCCESS(
                f'Seeded super_admin account: {user.username} ({user.email})'
            )
        )
