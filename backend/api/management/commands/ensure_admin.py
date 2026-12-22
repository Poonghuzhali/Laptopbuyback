import os

from django.core.management.base import BaseCommand

from api.models import AdminUser, CompanyProfile


class Command(BaseCommand):
    help = 'Create default admin and company profile if missing (safe on every deploy).'

    def handle(self, *args, **options):
        password = os.getenv('ADMIN_PASSWORD', 'admin123')
        user, created = AdminUser.objects.get_or_create(
            username='admin',
            defaults={
                'email': 'admin@lappify.com',
                'first_name': 'Admin',
                'last_name': 'User',
                'role': 'Administrator',
                'phone': '+91 98765 43210',
                'avatar_initials': 'AU',
                'is_staff': True,
                'is_superuser': True,
            },
        )
        user.role = 'Administrator'
        user.account_type = 'administrator'
        user.is_staff = True
        user.is_superuser = True
        user.is_active = True
        user.set_password(password)
        user.save()
        if created:
            self.stdout.write(self.style.SUCCESS('Created admin user; password set from ADMIN_PASSWORD.'))
        else:
            self.stdout.write(self.style.SUCCESS('Admin password synced from ADMIN_PASSWORD.'))

        if not CompanyProfile.objects.exists():
            CompanyProfile.objects.create(
                company_name='Vetri Buyback',
                company_email='info@lappify.com',
                company_phone='+91 98765 43210',
                company_address='123 Innovation Street,\nTech Park, Coimbatore - 641004\nTamil Nadu, India',
                app_name='Vetri Buyback',
                app_description='Laptop Buyback Management Platform',
                app_version='v1.0.0',
            )