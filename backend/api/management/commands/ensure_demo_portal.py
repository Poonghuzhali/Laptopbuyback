from django.core.management.base import BaseCommand
from django.db import transaction

from api.mobile import attach_employee_login, create_portal_user
from api.models import AdminUser, Employee, Seller


class Command(BaseCommand):
    help = 'Idempotent demo vendor/employee portal logins for mobile (production-friendly).'

    def handle(self, *args, **options):
        demo_password = 'demo123'
        with transaction.atomic():
            seller, _ = Seller.objects.get_or_create(
                reference_id='LAP-DEMO',
                defaults={
                    'name': 'Demo Vendor',
                    'initials': 'DV',
                    'avatar_color': '#F25C19',
                    'email': 'vendor@lappify.demo',
                    'phone': '+91 98765 40001',
                    'city': 'Coimbatore, Tamil Nadu',
                    'address': 'Coimbatore, Tamil Nadu',
                    'kyc_status': 'approved',
                    'listed': True,
                },
            )
            if not seller.user_id:
                user = create_portal_user(
                    username='vendor@lappify.demo',
                    password=demo_password,
                    name=seller.name,
                    email=seller.email,
                    phone=seller.phone,
                    account_type='vendor',
                    role_label='Vendor Partner',
                )
                seller.user = user
                seller.save(update_fields=['user'])
                self.stdout.write(self.style.SUCCESS('Created demo vendor login.'))
            else:
                seller.user.set_password(demo_password)
                seller.user.save()
                self.stdout.write('Demo vendor login password refreshed.')

            employee, _ = Employee.objects.get_or_create(
                employee_code='EMP-DEMO',
                defaults={
                    'name': 'Demo Field Executive',
                    'role': 'Field Executive',
                    'email': 'field.demo@lappify.com',
                    'phone': '+91 98765 40002',
                    'verification_status': 'Verified',
                    'availability': 'available',
                },
            )
            attach_employee_login(employee, 'field.demo', demo_password)
            self.stdout.write(self.style.SUCCESS('Demo employee login ready (field.demo).'))

            if AdminUser.objects.filter(username='admin', account_type='administrator').exists():
                self.stdout.write('Admin web login: username admin (see ADMIN_PASSWORD on Render).')