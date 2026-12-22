import random
from collections import Counter
from datetime import timedelta

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from api.models import (
    ActivityLog,
    AdminUser,
    BuybackRequest,
    CompanyProfile,
    Employee,
    InventoryItem,
    KpiBaseline,
    MonthlyPurchaseStat,
    Notification,
    PasswordResetToken,
    Payment,
    Seller,
)

TARGETS = {
    'new': 312,
    'under_admin_review': 228,
    'verification_pending': 186,
    'price_revision': 142,
    'final_price_pending': 138,
    'completed': 242,
}

LAPTOPS = [
    ('Dell', 'Inspiron 15 3520', 'i5 11th • 8GB • 512GB'),
    ('HP', 'Pavilion 14', 'i5 • 8GB • 512GB'),
    ('Lenovo', 'ThinkPad E14', 'i7 12th • 16GB • 512GB'),
    ('Apple', 'MacBook Air M1', 'M1 • 8GB • 256GB'),
    ('Dell', 'Latitude 7420', 'i7 • 16GB • 512GB'),
    ('HP', 'EliteBook 840 G7', 'i5 • 16GB • 256GB'),
    ('Asus', 'VivoBook 15', 'i3 • 8GB • 512GB'),
    ('Acer', 'Aspire 5', 'Ryzen 5 • 8GB • 512GB'),
    ('MSI', 'Modern 14', 'i7 • 16GB • 512GB'),
    ('Lenovo', 'IdeaPad Slim 3', 'Ryzen 5 • 8GB • 512GB'),
]

COLORS = ['#F25C19', '#F97316', '#EC4899', '#EF4444', '#8B5CF6', '#0EA5E9', '#10B981', '#1E293B']
FIRST = ['Aarav', 'Diya', 'Ishaan', 'Meera', 'Kabir', 'Anika', 'Rahul', 'Sneha', 'Vikram', 'Priya', 'Arjun', 'Kavya', 'Nikhil', 'Pooja', 'Rohan', 'Divya']
LAST = ['Sharma', 'Iyer', 'Nair', 'Reddy', 'Menon', 'Gupta', 'Patel', 'Singh', 'Kumar', 'Das', 'Joshi', 'Rao', 'Pillai', 'Chopra', 'Bose', 'Malhotra']


def aware(y, m, d, hh=10, mm=0):
    from datetime import datetime
    return timezone.make_aware(datetime(y, m, d, hh, mm), timezone.get_current_timezone())


def add_months(day, count):
    import calendar
    index = day.month - 1 + count
    year = day.year + index // 12
    month = index % 12 + 1
    return day.replace(year=year, month=month, day=min(day.day, calendar.monthrange(year, month)[1]))


def on_day(value, day):
    if value is None:
        return None
    local = timezone.localtime(value)
    return local.replace(year=day.year, month=day.month, day=day.day)


def history_month_rows(values):
    from datetime import datetime
    end = add_months(timezone.localdate().replace(day=1), -1)
    cursor = add_months(end, -(len(values) - 1))
    rows = []
    for value in values:
        stamp = datetime(cursor.year, cursor.month, 1)
        rows.append((stamp.strftime("%b '%y"), value, cursor.year))
        cursor = add_months(cursor, 1)
    return rows


def shift_stored_dates():
    past = add_months(timezone.localdate(), -1)
    future = add_months(timezone.localdate(), 1)
    buybacks = list(BuybackRequest.objects.all())
    for row in buybacks:
        row.created_at = on_day(row.created_at, past)
        row.updated_at = on_day(row.updated_at, past)
        row.scheduled_at = on_day(row.scheduled_at, future)
        row.shared_at = on_day(row.shared_at, past)
        row.responded_at = on_day(row.responded_at, past)
    if buybacks:
        BuybackRequest.objects.bulk_update(
            buybacks,
            ['created_at', 'updated_at', 'scheduled_at', 'shared_at', 'responded_at'],
            batch_size=400,
        )
    for model, fields in (
        (Seller, ['last_activity']),
        (Payment, ['created_at', 'paid_at']),
        (InventoryItem, ['intake_at']),
        (ActivityLog, ['created_at']),
        (Notification, ['created_at']),
    ):
        rows = list(model.objects.all())
        for row in rows:
            for field in fields:
                setattr(row, field, on_day(getattr(row, field), past))
        if rows:
            model.objects.bulk_update(rows, fields, batch_size=400)
    return past, future


def initials(name):
    parts = [p for p in name.split() if p]
    if len(parts) >= 2:
        return (parts[0][0] + parts[-1][0]).upper()
    return name[:2].upper()


class Command(BaseCommand):
    help = 'Seed the Vetri Buyback admin database so every screen matches the reference data.'

    def handle(self, *args, **options):
        rng = random.Random(42)
        with transaction.atomic():
            self._wipe()
            self._admin()
            self._company()
            self._months()
            employees = self._employees()
            sellers = self._sellers(rng)
            hidden = self._hidden_sellers()
            buybacks = self._buybacks(rng, sellers, hidden)
            self._inventory(rng)
            self._payments(rng, sellers)
            self._activity()
            self._notifications()
            shift_stored_dates()
        self._assert_counts(buybacks)
        self.stdout.write(self.style.SUCCESS('Seed complete. Login with admin / admin123'))

    def _wipe(self):
        PasswordResetToken.objects.all().delete()
        Notification.objects.all().delete()
        ActivityLog.objects.all().delete()
        Payment.objects.all().delete()
        InventoryItem.objects.all().delete()
        BuybackRequest.objects.all().delete()
        MonthlyPurchaseStat.objects.all().delete()
        Employee.objects.all().delete()
        Seller.objects.all().delete()
        KpiBaseline.objects.all().delete()
        CompanyProfile.objects.all().delete()
        AdminUser.objects.all().delete()

    def _admin(self):
        AdminUser.objects.create_user(
            username='admin',
            email='admin@lappify.com',
            password='admin123',
            first_name='Admin',
            last_name='User',
            role='Administrator',
            phone='+91 98765 43210',
            avatar_initials='AU',
            is_staff=True,
            is_superuser=True,
        )

    def _company(self):
        CompanyProfile.objects.create(
            company_name='Vetri Buyback',
            company_email='info@lappify.com',
            company_phone='+91 98765 43210',
            company_address='123 Innovation Street,\nTech Park, Coimbatore - 641004\nTamil Nadu, India',
            app_name='Vetri Buyback',
            app_description='Laptop Buyback Management Platform',
            app_version='v1.0.0',
            support_email='support@lappify.com',
            about=(
                'Vetri Buyback is a trusted laptop buyback platform that makes it easy for '
                'individuals and businesses to sell their used laptops. We help extend the life '
                'of devices and create value for our users, securely and transparently.'
            ),
            terms=(
                'Vetri Buyback Administrative Gateway terms: admin access is limited to authorised staff. '
                'Seller KYC, device custody and payout data must be used only to operate buyback, '
                'inspection and settlement. Credentials are personal. Activity on this gateway is logged.'
            ),
        )
        KpiBaseline.objects.create(
            total_requests=1052,
            pending_approvals=211.74,
            pending_payments=143.514,
            purchase_value=19710378,
            inventory_yield=24.8,
        )

    def _months(self):
        rows = history_month_rows([12, 14, 15, 17, 19, 21, 18, 26, 32, 45, 54, 48])
        MonthlyPurchaseStat.objects.bulk_create([
            MonthlyPurchaseStat(month_label=label, purchase_value_lakhs=value, sort_order=index, year=year)
            for index, (label, value, year) in enumerate(rows, start=1)
        ])

    def _employees(self):
        featured = [
            ('EMP-1001', 'Amit Verma', 'Field Lead', 'amit.verma@lappify.com', '+91 98765 43210', 8, 3, 15, 'available'),
            ('EMP-1002', 'Neha Patel', 'Field Executive', 'neha.patel@lappify.com', '+91 91234 56789', 7, 2, 12, 'available'),
            ('EMP-1003', 'Rohit Kumar', 'Field Executive', 'rohit.kumar@lappify.com', '+91 99876 54321', 6, 4, 10, 'busy'),
            ('EMP-1004', 'Priya Singh', 'Field Executive', 'priya.singh@lappify.com', '+91 90087 65432', 5, 1, 9, 'available'),
            ('EMP-1005', 'Karthik Nair', 'Field Executive', 'karthik.nair@lappify.com', '+91 95432 10987', 4, 2, 7, 'available'),
            ('EMP-1006', 'Vikram Reddy', 'Field Executive', 'vikram.reddy@lappify.com', '+91 96789 12345', 3, 1, 6, 'available'),
            ('EMP-1007', 'Ananya Gupta', 'Field Executive', 'ananya.gupta@lappify.com', '+91 87965 43219', 2, 0, 5, 'available'),
            ('EMP-1008', 'Siddharth Iyer', 'Field Executive', 'siddharth.iyer@lappify.com', '+91 81234 56780', 5, 2, 8, 'busy'),
        ]
        extras = [
            'Meera Krishnan', 'Arjun Das', 'Deepa Mohan', 'Suresh Babu', 'Anitha Kumari', 'Ramesh Pillai',
            'Lakshmi Rao', 'Hari Prasad', 'Divya Shah', 'Naveen Kumar', 'Pooja Iyer', 'Sanjay Reddy',
            'Fatima Khan', 'Joseph Mathew', 'Keerthi Nair', 'Varun Sharma',
        ]
        rows = []
        for code, name, role, email, phone, assigned, pending, completed, availability in featured:
            rows.append(Employee(
                employee_code=code, name=name, role=role, email=email, phone=phone,
                assigned_tasks=assigned, pending_tasks=pending, completed_tasks=completed,
                verification_status='Verified', availability=availability, avatar_color='#F25C19',
            ))
        for index, name in enumerate(extras, start=9):
            rows.append(Employee(
                employee_code=f'EMP-10{index:02d}',
                name=name,
                role='Field Executive',
                email=f"{name.split()[0].lower()}.{name.split()[-1].lower()}@lappify.com",
                phone=f'+91 98{index:03d} {10000 + index * 17:05d}'[:17],
                assigned_tasks=max(1, 8 - (index % 6)),
                pending_tasks=index % 4,
                completed_tasks=4 + (index % 7),
                verification_status='Verified',
                availability='busy' if index % 5 == 0 else 'available',
                avatar_color=COLORS[index % len(COLORS)],
            ))
        Employee.objects.bulk_create(rows)
        return list(Employee.objects.all())

    def _sellers(self, rng):
        featured = [
            ('Arjun Sharma', 'AS', '#F25C19', 'LAP-0001', '+91 98765 43210', 'arjun.sharma@email.com', 5, 1, 'approved', 'active', aware(2025, 8, 28, 10, 24), 'Coimbatore, Tamil Nadu'),
            ('Priya S', 'PS', '#F59E0B', 'LAP-0002', '+91 87654 32109', 'priya.s@email.com', 3, 0, 'pending', 'completed', aware(2025, 8, 27, 16, 32), 'Chennai, Tamil Nadu'),
            ('Rahul Kumar', 'RK', '#EC4899', 'LAP-0003', '+91 76543 21098', 'rahul.k@email.com', 7, 2, 'approved', 'active', aware(2025, 8, 27, 12, 17), 'Bengaluru, Karnataka'),
            ('Sneha Devi', 'SD', '#EF4444', 'LAP-0004', '+91 65432 10987', 'sneha.d@email.com', 2, 0, 'rejected', 'rejected', aware(2025, 8, 26, 9, 48), 'Madurai, Tamil Nadu'),
            ('Vikram T', 'VT', '#F97316', 'LAP-0005', '+91 54321 09876', 'vikram.t@email.com', 4, 1, 'approved', 'completed', aware(2025, 8, 25, 15, 22), 'Hyderabad, Telangana'),
            ('Neha Malhotra', 'NM', '#1F2937', 'LAP-0006', '+91 43210 98765', 'neha.m@email.com', 6, 1, 'pending', 'active', aware(2025, 8, 24, 11, 6), 'Tirunelveli, Tamil Nadu'),
        ]
        rows = []
        for name, ini, color, ref, phone, email, total, active, kyc, latest, when, city in featured:
            rows.append(Seller(
                name=name, initials=ini, avatar_color=color, reference_id=ref, phone=phone, email=email,
                total_buyback_requests=total, active_requests=active, kyc_status=kyc,
                latest_request_status=latest, last_activity=when, city=city, address=city, listed=True,
            ))
        kyc_cycle = ['approved', 'pending', 'rejected']
        latest_cycle = ['active', 'completed', 'rejected']
        for index in range(7, 37):
            name = f'{FIRST[index % len(FIRST)]} {LAST[(index * 3) % len(LAST)]}'
            when = aware(2025, 8, max(1, 24 - (index % 20)), 9 + (index % 8), (index * 7) % 60)
            rows.append(Seller(
                name=name,
                initials=initials(name),
                avatar_color=COLORS[index % len(COLORS)],
                reference_id=f'LAP-{index:04d}',
                phone=f'+91 9{(index * 137) % 100000:05d} {(index * 91) % 100000:05d}',
                email=f'{name.split()[0].lower()}.{name.split()[-1].lower()}{index}@email.com',
                total_buyback_requests=1 + (index % 8),
                active_requests=index % 3,
                kyc_status=kyc_cycle[index % 3],
                latest_request_status=latest_cycle[index % 3],
                last_activity=when,
                city='Coimbatore, Tamil Nadu',
                address='Coimbatore, Tamil Nadu',
                listed=True,
            ))
        Seller.objects.bulk_create(rows)
        return list(Seller.objects.filter(listed=True))

    def _hidden_sellers(self):
        people = [
            ('Rahul Sharma', '#F25C19'),
            ('Priya Menon', '#8B5CF6'),
            ('Vikram Reddy', '#0EA5E9'),
            ('Ananya Gupta', '#10B981'),
            ('Siddharth Iyer', '#F59E0B'),
            ('Karthik Nair', '#EC4899'),
        ]
        rows = []
        for index, (name, color) in enumerate(people, start=1):
            rows.append(Seller(
                name=name, initials=initials(name), avatar_color=color, reference_id=f'LAP-D{index:03d}',
                phone=f'+91 98111 {10000 + index:05d}', email=f'{name.split()[0].lower()}.{name.split()[-1].lower()}@email.com',
                address='Chennai, Tamil Nadu', city='Chennai', listed=False, kyc_status='approved',
                total_buyback_requests=1, active_requests=1, latest_request_status='active',
            ))
        Seller.objects.bulk_create(rows)
        return {row.name: row for row in Seller.objects.filter(listed=False)}

    def _buybacks(self, rng, sellers, hidden):
        now = timezone.now()
        queue = [
            dict(request_id='REQ-1001', lead_id='LD-45821', seller_name='Arun Kumar', seller_initials='AK', seller_color='#F97316',
                 seller_phone='+91 98410 11221', seller_email='arun.kumar@example.com', seller_address='Chennai, Tamil Nadu',
                 assigned_name='Vikram S', laptop_brand='Apple', laptop_model='MacBook Air M2', specs='(15, 8GB, 256GB)',
                 spec_chips='Apple M2 • 8GB • 256GB SSD', quoted_price=48000, status='new', workflow_status='new',
                 kyc_status='verified', processor='Apple M2 (8-Core CPU)', ram_storage='8GB / 256GB SSD', grade='Good',
                 condition_summary='Light keyboard shine', created_at=aware(2025, 6, 12, 10, 24), in_admin_review=True, admin_sort=2),
            dict(request_id='REQ-1002', lead_id='LD-45820', seller_name='Priya R', seller_initials='PR', seller_color='#FB7185',
                 seller_phone='+91 98765 43210', seller_email='priya.kumar@example.com', seller_address='Tirunelveli, Tamil Nadu',
                 assigned_name='Anitha K', laptop_brand='Dell', laptop_model='Inspiron 15', specs='(15, 8GB, 512GB)',
                 spec_chips='Intel i5 • 8GB • 512GB SSD', quoted_price=32000, status='under_admin_review', workflow_status='under_admin_review',
                 kyc_status='verified', processor='Intel Core i5 (11th Gen)', ram_storage='8GB / 512GB SSD', grade='Good',
                 condition_summary='Minor cosmetic scratches', created_at=aware(2025, 6, 12, 9, 18), in_admin_review=True, admin_sort=1,
                 customer_status='Active Customer'),
            dict(request_id='REQ-1003', lead_id='LD-45819', seller_name='Karthik S', seller_initials='KS', seller_color='#8B5CF6',
                 seller_phone='+91 97654 22110', seller_email='karthik.s@example.com', seller_address='Coimbatore, Tamil Nadu',
                 assigned_name='Ramesh P', laptop_brand='HP', laptop_model='Pavilion 14', specs='(15, 8GB, 512GB)',
                 spec_chips='Intel i5 • 8GB • 512GB SSD', quoted_price=36000, status='verification_pending', workflow_status='employee_assigned',
                 kyc_status='verified', processor='Intel Core i5 (11th Gen)', ram_storage='8GB / 512GB SSD', grade='Good',
                 condition_summary='Hinge is firm, body clean', created_at=aware(2025, 6, 11, 16, 50)),
            dict(request_id='REQ-1004', lead_id='LD-45818', seller_name='Sneha V', seller_initials='SV', seller_color='#10B981',
                 seller_phone='+91 96543 77881', seller_email='sneha.v@example.com', seller_address='Madurai, Tamil Nadu',
                 assigned_name='Deepa M', laptop_brand='Lenovo', laptop_model='ThinkPad E14', specs='(15, 8GB, 512GB)',
                 spec_chips='Intel i5 • 8GB • 512GB SSD', quoted_price=28000, status='final_price_pending', workflow_status='verification_completed',
                 kyc_status='verified', processor='Intel Core i5 (11th Gen)', ram_storage='8GB / 512GB SSD', grade='Good',
                 condition_summary='Verified, ready for pricing', created_at=aware(2025, 6, 11, 11, 20)),
            dict(request_id='REQ-1005', lead_id='LD-45817', seller_name='Ravi T', seller_initials='RT', seller_color='#EF4444',
                 seller_phone='+91 95432 66009', seller_email='ravi.t@example.com', seller_address='Trichy, Tamil Nadu',
                 assigned_name='Suresh B', laptop_brand='Asus', laptop_model='VivoBook 15', specs='(13, 8GB, 512GB)',
                 spec_chips='Intel i3 • 8GB • 512GB SSD', quoted_price=26000, status='price_revision', workflow_status='price_revision_requested',
                 kyc_status='verified', processor='Intel Core i3 (11th Gen)', ram_storage='8GB / 512GB SSD', grade='Fair',
                 condition_summary='Seller requested a price revision', created_at=aware(2025, 6, 10, 15, 45), in_admin_review=True, admin_sort=3),
            dict(request_id='REQ-1006', lead_id='LD-45816', seller_name='Nisha P', seller_initials='NP', seller_color='#0EA5E9',
                 seller_phone='+91 94431 22008', seller_email='nisha.p@example.com', seller_address='Salem, Tamil Nadu',
                 assigned_name='Karthik N', laptop_brand='Acer', laptop_model='Aspire 5', specs='(15, 8GB, 512GB)',
                 spec_chips='Intel i5 • 8GB • 512GB SSD', quoted_price=30000, status='completed', workflow_status='completed',
                 kyc_status='verified', processor='Intel Core i5', ram_storage='8GB / 512GB SSD', grade='Good',
                 condition_summary='Payout completed', created_at=aware(2025, 6, 10, 12, 0)),
            dict(request_id='REQ-1007', lead_id='LD-45815', seller_name='Sathish P', seller_initials='SP', seller_color='#7C3AED',
                 seller_phone='+91 98941 33445', seller_email='sathish.p@example.com', seller_address='Erode, Tamil Nadu',
                 assigned_name='Meera K', laptop_brand='Dell', laptop_model='Latitude 5420', specs='(14, 16GB, 512GB)',
                 spec_chips='Intel i5 • 16GB • 512GB SSD', quoted_price=42000, status='under_admin_review', workflow_status='under_admin_review',
                 kyc_status='verified', processor='Intel Core i5 (11th Gen)', ram_storage='16GB / 512GB SSD', grade='Good',
                 condition_summary='Palm rest wear only', created_at=aware(2025, 6, 9, 10, 0), in_admin_review=True, admin_sort=4),
            dict(request_id='REQ-1008', lead_id='LD-45814', seller_name='Aravind M', seller_initials='AM', seller_color='#F59E0B',
                 seller_phone='+91 97518 66770', seller_email='aravind.m@example.com', seller_address='Bengaluru, Karnataka',
                 assigned_name='Arjun D', laptop_brand='HP', laptop_model='EliteBook 840', specs='(14, 16GB, 512GB)',
                 spec_chips='Intel i5 • 16GB • 512GB SSD', quoted_price=38000, status='verification_pending', workflow_status='employee_assigned',
                 kyc_status='verified', processor='Intel Core i5', ram_storage='16GB / 512GB SSD', grade='Good',
                 condition_summary='Assigned for doorstep check', created_at=aware(2025, 6, 9, 9, 0), in_admin_review=True, admin_sort=6),
            dict(request_id='REQ-1009', lead_id='LD-45813', seller_name='Bala K', seller_initials='BK', seller_color='#FB923C',
                 seller_phone='+91 96261 77889', seller_email='bala.k@example.com', seller_address='Thoothukudi, Tamil Nadu',
                 assigned_name='Deepa M', laptop_brand='Apple', laptop_model='MacBook Pro 13', specs='(13, 8GB, 256GB)',
                 spec_chips='Apple M1 • 8GB • 256GB SSD', quoted_price=55000, status='new', workflow_status='pending_review',
                 kyc_status='pending', processor='Apple M1', ram_storage='8GB / 256GB SSD', grade='Good',
                 condition_summary='KYC documents still pending', created_at=aware(2025, 6, 8, 14, 0),
                 in_admin_review=True, admin_sort=5, kyc_aadhaar=False, kyc_pan=False, kyc_bank=False, customer_status='New Customer'),
            dict(request_id='REQ-1010', lead_id='LD-45812', seller_name='Divya S', seller_initials='DS', seller_color='#14B8A6',
                 seller_phone='+91 95142 88990', seller_email='divya.s@example.com', seller_address='Hyderabad, Telangana',
                 assigned_name='Ramesh P', laptop_brand='Lenovo', laptop_model='IdeaPad Slim 5', specs='(15, 8GB, 512GB)',
                 spec_chips='Ryzen 5 • 8GB • 512GB SSD', quoted_price=27000, status='verification_pending', workflow_status='verification_pending',
                 kyc_status='verified', processor='AMD Ryzen 5', ram_storage='8GB / 512GB SSD', grade='Good',
                 condition_summary='Awaiting physical verification', created_at=aware(2025, 6, 8, 11, 0), in_admin_review=True, admin_sort=7),
            dict(request_id='REQ-1011', lead_id='LD-45811', seller_name='Hari V', seller_initials='HV', seller_color='#6366F1',
                 seller_phone='+91 94422 10101', seller_email='hari.v@example.com', seller_address='Kochi, Kerala',
                 assigned_name='Anitha K', laptop_brand='Asus', laptop_model='TUF F15', specs='(15, 16GB, 512GB)',
                 spec_chips='Ryzen 7 • 16GB • 512GB SSD', quoted_price=31000, status='price_revision', workflow_status='price_revision_requested',
                 kyc_status='verified', processor='AMD Ryzen 7', ram_storage='16GB / 512GB SSD', grade='Fair',
                 condition_summary='Quote sent back to seller', created_at=aware(2025, 6, 7, 16, 0), in_admin_review=True, admin_sort=8),
            dict(request_id='REQ-1012', lead_id='LD-45810', seller_name='Lakshmi N', seller_initials='LN', seller_color='#0F766E',
                 seller_phone='+91 98947 25252', seller_email='lakshmi.n@example.com', seller_address='Thanjavur, Tamil Nadu',
                 assigned_name='Suresh B', laptop_brand='Dell', laptop_model='Vostro 14', specs='(14, 8GB, 256GB)',
                 spec_chips='Intel i3 • 8GB • 256GB SSD', quoted_price=44000, status='final_price_pending', workflow_status='acceptance',
                 kyc_status='verified', processor='Intel Core i3', ram_storage='8GB / 256GB SSD', grade='Good',
                 condition_summary='Waiting for seller acceptance', created_at=aware(2025, 6, 7, 10, 0)),
        ]
        dashboard = [
            dict(request_id='BR-2025-1248', seller_name='Rahul Sharma', laptop_brand='Dell', laptop_model='Inspiron 15 3520',
                 specs='i5 • 8GB • 512GB', quoted_price=29500, status='new', created_at=aware(2026, 12, 3, 10, 24), assigned_name=''),
            dict(request_id='BR-2025-1247', seller_name='Priya Menon', laptop_brand='HP', laptop_model='Pavilion 14',
                 specs='i5 • 8GB • 512GB', quoted_price=36000, status='under_admin_review', created_at=aware(2026, 12, 3, 9, 18), assigned_name='Neha Patel'),
            dict(request_id='BR-2025-1246', seller_name='Vikram Reddy', laptop_brand='Lenovo', laptop_model='ThinkPad E14',
                 specs='i7 • 16GB • 512GB', quoted_price=41500, status='verification_pending', created_at=aware(2026, 12, 2, 16, 50), assigned_name='Vikram Reddy'),
            dict(request_id='BR-2025-1245', seller_name='Ananya Gupta', laptop_brand='Apple', laptop_model='MacBook Air M1',
                 specs='M1 • 8GB • 256GB', quoted_price=54000, status='price_revision', created_at=aware(2026, 12, 2, 11, 20), assigned_name='Ananya Gupta'),
            dict(request_id='BR-2025-1244', seller_name='Siddharth Iyer', laptop_brand='Dell', laptop_model='Latitude 7420',
                 specs='i7 • 16GB • 512GB', quoted_price=33000, status='final_price_pending', created_at=aware(2026, 12, 1, 15, 45), assigned_name='Rohit Kumar'),
            dict(request_id='BR-2025-1243', seller_name='Karthik Nair', laptop_brand='HP', laptop_model='EliteBook 840 G7',
                 specs='i5 • 16GB • 256GB', quoted_price=45000, status='completed', created_at=aware(2026, 12, 1, 9, 5), assigned_name='Amit Verma'),
        ]
        objects = []
        for row in queue:
            objects.append(BuybackRequest(
                lead_id=row['lead_id'],
                seller_initials=row['seller_initials'],
                seller_color=row['seller_color'],
                seller_phone=row['seller_phone'],
                seller_email=row['seller_email'],
                seller_address=row['seller_address'],
                spec_chips=row['spec_chips'],
                kyc_status=row['kyc_status'],
                processor=row['processor'],
                ram_storage=row['ram_storage'],
                grade=row['grade'],
                condition_summary=row['condition_summary'],
                in_buyback_queue=True,
                in_admin_review=row.get('in_admin_review', False),
                admin_sort=row.get('admin_sort', 0),
                customer_status=row.get('customer_status', 'Active Customer'),
                kyc_aadhaar=row.get('kyc_aadhaar', True),
                kyc_pan=row.get('kyc_pan', True),
                kyc_bank=row.get('kyc_bank', True),
                workflow_status=row['workflow_status'],
                acquisition_channel='Website Buyback Portal',
                inspection_photo_count=5,
                show_on_dashboard=False,
                request_id=row['request_id'],
                seller_name=row['seller_name'],
                assigned_name=row['assigned_name'],
                laptop_brand=row['laptop_brand'],
                laptop_model=row['laptop_model'],
                specs=row['specs'],
                quoted_price=row['quoted_price'],
                status=row['status'],
                created_at=row['created_at'],
                updated_at=row['created_at'],
                serial_number=row['request_id'].replace('-', ''),
            ))
        for row in dashboard:
            person = hidden[row['seller_name']]
            objects.append(BuybackRequest(
                request_id=row['request_id'],
                lead_id=f"LD-{row['request_id'][-4:]}",
                seller=person,
                seller_name=person.name,
                seller_initials=person.initials,
                seller_color=person.avatar_color,
                seller_phone=person.phone,
                seller_email=person.email,
                seller_address=person.address,
                assigned_name=row['assigned_name'],
                laptop_brand=row['laptop_brand'],
                laptop_model=row['laptop_model'],
                specs=row['specs'],
                spec_chips=row['specs'],
                quoted_price=row['quoted_price'],
                status=row['status'],
                workflow_status=row['status'],
                show_on_dashboard=True,
                kyc_status='verified',
                grade='Good',
                condition_summary='Catalogued from the buyback desk',
                acquisition_channel='Website Buyback Portal',
                created_at=row['created_at'],
                updated_at=row['created_at'],
                serial_number=row['request_id'].replace('-', ''),
                ram_storage=row['specs'],
                processor=row['specs'].split('•')[0].strip(),
            ))

        have = Counter(obj.status for obj in objects)
        filler_statuses = []
        for key, target in TARGETS.items():
            filler_statuses.extend([key] * (target - have[key]))
        if len(filler_statuses) != 1230:
            raise CommandError(f'Expected 1230 filler requests, got {len(filler_statuses)}')
        rng.shuffle(filler_statuses)
        fillers = []
        for index, status in enumerate(filler_statuses, start=1):
            seller = sellers[index % len(sellers)]
            brand, model, chips = LAPTOPS[index % len(LAPTOPS)]
            created = now - timedelta(days=rng.randint(1, 200), hours=rng.randint(0, 20))
            fillers.append(BuybackRequest(
                request_id=f'BR-2024-{index:04d}',
                lead_id=f'LD-{40000 + index}',
                seller=seller,
                seller_name=seller.name,
                seller_initials=seller.initials,
                seller_color=seller.avatar_color,
                seller_phone=seller.phone,
                seller_email=seller.email,
                seller_address=seller.address,
                laptop_brand=brand,
                laptop_model=model,
                specs=chips,
                spec_chips=chips,
                serial_number=f'SN{index:06d}',
                quoted_price=rng.randint(15000, 55000),
                status=status,
                workflow_status=status,
                created_at=created,
                updated_at=created,
                kyc_status='verified',
                grade='Good',
                acquisition_channel='Website Buyback Portal',
            ))
        known = sum(obj.quoted_price for obj in objects)
        raw_sum = sum(obj.quoted_price for obj in fillers) or 1
        remain = 24500000 - known
        scaled = [max(8000, int(obj.quoted_price * remain / raw_sum)) for obj in fillers]
        drift = 24500000 - known - sum(scaled)
        scaled[-1] += drift
        for obj, price in zip(fillers, scaled):
            obj.quoted_price = price
        objects.extend(fillers)
        flagged = 0
        for obj in objects:
            if obj.status == 'new' and flagged < 10:
                obj.pending_approval = True
                flagged += 1
        BuybackRequest.objects.bulk_create(objects, batch_size=400)
        self._apply_stage_details()
        return objects

    def _apply_stage_details(self):
        photos = ['Front Display', 'Top Lid', 'Keyboard', 'Bottom Panel']
        matched = {
            'Processor': 'i5', 'RAM': '8GB', 'Storage': '256GB',
            'Graphics': 'Integrated', 'Display': '14"', 'Battery': 'Good',
        }
        pool = list(BuybackRequest.objects.filter(request_id__startswith='BR-2024-').order_by('id')[:5])
        renamed = [
            ('REQ-1013', 'LD-45808', 'Karthik N', 'KN', 'Dell', 'Latitude 5420', 'Amit Verma', 'Coimbatore'),
            ('REQ-1014', 'LD-44912', 'Vignesh S', 'VS', 'Lenovo', 'ThinkPad E15', 'Deepa M', 'Madurai'),
            ('REQ-1015', 'LD-47002', 'Harini V', 'HV', 'HP', 'Pavilion 15', 'Ramesh P', 'Salem'),
            ('REQ-1016', 'LD-46110', 'Mohammed A', 'MA', 'Asus', 'VivoBook 14', 'Anitha K', 'Trichy'),
            ('REQ-1017', 'LD-45219', 'Sathya S', 'SS', 'Apple', 'MacBook Pro 13', 'Kavitha R', 'Tirunelveli'),
        ]
        for row, (request_id, lead_id, seller, initials, brand, model, employee, city) in zip(pool, renamed):
            row.request_id = request_id
            row.lead_id = lead_id
            row.seller_name = seller
            row.seller_initials = initials
            row.seller_color = '#F25C19'
            row.seller_phone = '+91 98400 11220'
            row.laptop_brand = brand
            row.laptop_model = model
            row.assigned_name = employee
            row.verification_location = city
            row.seller_address = f'{city}, Tamil Nadu'
            row.save()

        def put(request_id, **fields):
            BuybackRequest.objects.filter(request_id=request_id).update(**fields)

        put('REQ-1004', seller_name='Sneha V', seller_initials='SV', seller_phone='+91 97876 54321',
            laptop_brand='Lenovo', laptop_model='ThinkPad E14', display_model='ThinkPad E14', verification_model='ThinkPad E14',
            verification_lead_id='LD-45818', ram_storage='i5 / 8GB / 256GB',
            assigned_name='Deepa M', task_id='PICK-001', verification_location='Tirunelveli',
            assignment_status='scheduled', scheduled_at=aware(2025, 6, 11, 10, 30),
            claimed_specs=matched, verified_specs=matched, photo_labels=photos, verified_by='Deepa M',
            show_assignment=True, show_verification=True, assignment_sort=1, verification_sort=1)
        put('REQ-1006', seller_name='Meena L', seller_initials='ML', seller_color='#0EA5E9', lead_id='LD-45816',
            laptop_brand='Acer', laptop_model='Aspire 5', display_model='Acer Aspire 5', verification_model='Acer Aspire 5',
            verification_lead_id='LD-44312', ram_storage='i5 / 8GB / 512GB',
            assigned_name='Kavitha R', task_id='PICK-002', verification_location='Tenkasi',
            assignment_status='in_progress', scheduled_at=aware(2025, 6, 10, 14, 15),
            claimed_specs=matched, verified_specs={**matched, 'RAM': '8GB'}, photo_labels=photos, verified_by='Kavitha R',
            show_assignment=True, show_verification=True, assignment_sort=2, verification_sort=2)
        put('REQ-1008', seller_name='Divya M', seller_initials='DM', seller_color='#F97316', lead_id='LD-45814',
            seller_phone='+91 97918 22001', laptop_brand='HP', laptop_model='Envy x360',
            display_model='HP Envy x360', verification_model='HP Envy x360',
            verification_lead_id='LD-41103', acceptance_lead_id='LD-48815', ram_storage='i5 / 8GB / 512GB',
            assigned_name='Priya S', task_id='PICK-003', verification_location='Tirunelveli',
            assignment_status='scheduled', scheduled_at=aware(2025, 6, 9, 11, 30),
            claimed_specs=matched, verified_specs=matched, photo_labels=photos, verified_by='Priya S',
            grade='Good', condition_summary='Minor scratches', battery_health='84%', defect_notes='Minor scratches',
            seller_response='accepted', shared_at=aware(2025, 6, 11, 16, 15), responded_at=aware(2025, 6, 12, 14, 10),
            estimated_value=42000, offer_price=36000,
            show_assignment=True, show_verification=True, show_acceptance=True,
            assignment_sort=3, verification_sort=3, acceptance_sort=2)
        put('REQ-1010', seller_name='Lavanya S', seller_initials='LS', seller_color='#8B5CF6', lead_id='LD-45812',
            laptop_brand='Lenovo', laptop_model='IdeaPad 3', display_model='Lenovo IdeaPad 3', verification_model='Lenovo IdeaPad',
            verification_lead_id='LD-43892', ram_storage='i3 / 8GB / 256GB',
            assigned_name='Anitha K', task_id='PICK-004', verification_location='Tenkasi',
            assignment_status='pending', scheduled_at=aware(2025, 6, 8, 16, 20),
            claimed_specs=matched, verified_specs={**matched, 'Storage': '256GB'}, photo_labels=photos, verified_by='Anitha K',
            show_assignment=True, show_verification=True, assignment_sort=4, verification_sort=4)
        put('REQ-1012', seller_name='Kavya P', seller_initials='KP', seller_color='#10B981', lead_id='LD-45810',
            laptop_brand='Apple', laptop_model='MacBook Air M1', display_model='MacBook Air M1', verification_model='MacBook Air M1',
            verification_lead_id='LD-48201', ram_storage='M1 / 8GB / 256GB',
            assigned_name='Ramesh P', task_id='PICK-005', verification_location='Tirunelveli',
            assignment_status='on_field', scheduled_at=aware(2025, 6, 7, 16, 30),
            claimed_specs={'Processor': 'M1', 'RAM': '8GB', 'Storage': '256GB', 'Graphics': 'Integrated', 'Display': '13"', 'Battery': 'Good'},
            verified_specs={'Processor': 'M1', 'RAM': '8GB', 'Storage': '256GB', 'Graphics': 'Integrated', 'Display': '13"', 'Battery': 'Good'},
            photo_labels=photos, verified_by='Ramesh P',
            show_assignment=True, show_verification=True, assignment_sort=5, verification_sort=5)
        put('REQ-1013', task_id='PICK-006', assignment_status='scheduled', scheduled_at=aware(2025, 6, 6, 10, 0),
            claimed_specs=matched, verified_specs=matched, photo_labels=photos,
            show_assignment=True, assignment_sort=6)
        put('REQ-1015', scheduled_at=aware(2025, 6, 6, 15, 45), claimed_specs=matched, verified_specs=matched,
            photo_labels=photos, show_verification=True, verification_sort=6, task_id='PICK-007')
        put('REQ-1005', display_model='Asus VivoBook 15', acceptance_lead_id='LD-45617',
            seller_response='pending', shared_at=aware(2025, 6, 12, 10, 20),
            estimated_value=32000, offer_price=28000, show_acceptance=True, acceptance_sort=1,
            grade='Good', battery_health='79%', defect_notes='Light wear on palm rest', verified_by='Suresh B')
        put('REQ-1011', seller_name='Ganesh R', seller_initials='GR', laptop_brand='Acer', laptop_model='Nitro 5',
            display_model='Acer Nitro 5', acceptance_lead_id='LD-43821',
            seller_response='rejected', shared_at=aware(2025, 6, 11, 13, 30),
            estimated_value=45000, offer_price=39000, show_acceptance=True, acceptance_sort=3,
            grade='Fair', battery_health='76%', defect_notes='Corner scuff', verified_by='Anitha K')
        put('REQ-1014', display_model='ThinkPad E15', acceptance_lead_id='LD-44912',
            seller_response='accepted', shared_at=aware(2025, 6, 10, 11, 45), responded_at=aware(2025, 6, 11, 13, 20),
            estimated_value=38000, offer_price=32000, show_acceptance=True, acceptance_sort=4,
            grade='Good', battery_health='88%', defect_notes='No functional defects', verified_by='Deepa M',
            ram_storage='i5 / 8GB / 512GB')
        put('REQ-1017', display_model='MacBook Pro 13', acceptance_lead_id='LD-45219',
            seller_response='accepted', shared_at=aware(2025, 6, 9, 15, 40), responded_at=aware(2025, 6, 10, 15, 40),
            estimated_value=58000, offer_price=50000, show_acceptance=True, acceptance_sort=5,
            grade='Good', battery_health='91%', defect_notes='Battery cycle count moderate', verified_by='Kavitha R',
            ram_storage='M1 / 8GB / 256GB')
        put('REQ-1016', seller_response='pending', shared_at=aware(2025, 6, 8, 9, 15),
            estimated_value=30000, offer_price=26000, show_acceptance=True, acceptance_sort=6,
            grade='Good', battery_health='82%', defect_notes='Keyboard shine', verified_by='Anitha K')

    def _inventory(self, rng):
        featured = [
            dict(asset_id='AST-2026-0842', brand='Apple', brand_short='Apple', model='MacBook Air M2 13.6"',
                 specs='M2 • 8GB • 256GB', price=45000, seller_name='Sneha Raj', seller_phone='+91 98765 43210',
                 seller_ref='REQ-00124', status='purchased_received', intake_at=aware(2025, 6, 12, 10, 30),
                 processor='Apple M2 (8-Core CPU)', ram='8GB Unified Memory', storage='256GB NVMe SSD',
                 gpu='8-Core Integrated GPU', color='Space Gray', battery_health='94% Health (128 Cycles)',
                 buyback_ref='REQ-2026-00124', custody='Central Hub Dock B-4', rack='Shelf #A14-Bay3', grade='A',
                 condition_summary='Certified intake, ready for QC sign-off',
                 inspection={'cosmetic': 'Light wear', 'functional': 'Pass', 'battery': '94% / 128 cycles', 'ports': 'Pass'},
                 timeline=[
                     {'label': 'Dock intake at Central Hub', 'at': '12 Jun 2025, 10:30 AM'},
                     {'label': 'Encrypted asset token assigned', 'at': '12 Jun 2025, 11:05 AM'},
                     {'label': 'Spec audit completed', 'at': '12 Jun 2025, 02:40 PM'},
                 ],
                 payment_info={'seller': 'Sneha Raj', 'phone': '+91 98765 43210', 'amount': 45000, 'kyc': 'Verified', 'channel': 'Website Buyback Portal'}),
            dict(asset_id='AST-2026-0841', brand='Dell', brand_short='DELL', model='Inspiron 15 3520',
                 specs='i5 11th • 16GB • 512GB', price=29500, seller_name='Rahul Sharma', seller_phone='+91 98111 10002',
                 seller_ref='REQ-00123', status='purchased_received', intake_at=aware(2025, 6, 12, 9, 10),
                 processor='Intel Core i5 11th Gen', ram='16GB DDR4', storage='512GB SSD', gpu='Intel Iris Xe',
                 color='Platinum Silver', battery_health='88% Health', buyback_ref='REQ-00123'),
            dict(asset_id='AST-2026-0840', brand='HP', brand_short='HP', model='Pavilion Gaming 15',
                 specs='Ryzen 5 • 8GB • GTX1650', price=33000, seller_name='Amit Verma', seller_phone='+91 98765 43210',
                 seller_ref='REQ-00118', status='refurbished', intake_at=aware(2025, 6, 11, 15, 0),
                 processor='AMD Ryzen 5', ram='8GB DDR4', storage='512GB SSD', gpu='NVIDIA GTX 1650',
                 color='Shadow Black', battery_health='81% Health', buyback_ref='REQ-00118', grade='A'),
            dict(asset_id='AST-2026-0839', brand='Lenovo', brand_short='LN', model='ThinkPad E14 Gen 4',
                 specs='i7 12th • 16GB • 512GB', price=41500, seller_name='Vikram Reddy', seller_phone='+91 96789 12345',
                 seller_ref='REQ-00115', status='refurbished', intake_at=aware(2025, 6, 11, 11, 40),
                 processor='Intel Core i7 12th Gen', ram='16GB DDR4', storage='512GB SSD', gpu='Intel Iris Xe',
                 color='Thunder Black', battery_health='90% Health', buyback_ref='REQ-00115', grade='A+'),
            dict(asset_id='AST-2026-0838', brand='Asus', brand_short='ASUS', model='ROG Strix G15',
                 specs='Ryzen 7 • 16GB • RTX3060', price=54000, seller_name='Karthik Nair', seller_phone='+91 95432 10987',
                 seller_ref='REQ-00109', status='in_qc', intake_at=aware(2025, 6, 10, 17, 20),
                 processor='AMD Ryzen 7', ram='16GB DDR4', storage='512GB SSD', gpu='NVIDIA RTX 3060',
                 color='Eclipse Gray', battery_health='86% Health', buyback_ref='REQ-00109', grade='A'),
        ]
        items = []
        for row in featured:
            payload = {
                'custody': 'Central Hub Dock B-4',
                'rack': 'Shelf #A14-Bay3',
                'grade': 'A',
                'condition_summary': 'Warehouse custody',
                'channel': 'Website Buyback Portal',
                'inspection': {'cosmetic': 'Pass', 'functional': 'Pass', 'battery': 'Good', 'ports': 'Pass'},
                'timeline': [{'label': 'Received at dock', 'at': 'Warehouse intake'}],
                'payment_info': {'seller': row['seller_name'], 'amount': row['price'], 'kyc': 'Verified', 'channel': 'Website Buyback Portal'},
            }
            payload.update(row)
            items.append(InventoryItem(**payload))

        plan = (['purchased_received'] * 46) + (['refurbished'] * 212) + (['in_qc'] * 39) + (['ready_for_dispatch'] * 40)
        brands = [
            ('Dell', 'DELL', 'Inspiron 15'), ('HP', 'HP', 'Pavilion 15'), ('Lenovo', 'LN', 'ThinkPad E14'),
            ('Asus', 'ASUS', 'VivoBook 15'), ('Acer', 'ACER', 'Aspire 7'), ('Apple', 'Apple', 'MacBook Air M1'),
        ]
        raw_prices = []
        generated = []
        week_cutoff = 24
        now = timezone.now()
        for index, status in enumerate(plan):
            number = 837 - index
            brand, short, model = brands[index % len(brands)]
            price = rng.randint(22000, 68000)
            raw_prices.append(price)
            intake = now - timedelta(hours=index) if index < week_cutoff else aware(2025, 5, max(1, 28 - (index % 27)), 10, index % 50)
            generated.append(InventoryItem(
                asset_id=f'AST-2026-{number:04d}',
                brand=brand,
                brand_short=short,
                model=f'{model} #{number}',
                specs='8GB • 512GB SSD',
                price=price,
                seller_name=f'{FIRST[index % len(FIRST)]} {LAST[index % len(LAST)]}',
                seller_phone='+91 98000 00000',
                seller_ref=f'REQ-{10000 + index}',
                status=status,
                intake_at=intake,
                processor='Intel Core i5',
                ram='8GB',
                storage='512GB SSD',
                gpu='Integrated',
                color='Silver',
                battery_health='85% Health',
                buyback_ref=f'REQ-{10000 + index}',
                grade='A' if status == 'refurbished' else 'B',
                inspection={'cosmetic': 'Pass', 'functional': 'Pass', 'battery': 'Good', 'ports': 'Pass'},
                timeline=[{'label': 'Catalogued', 'at': 'Vault intake'}],
                payment_info={'seller': 'Vault seller', 'amount': price, 'kyc': 'Verified', 'channel': 'Website Buyback Portal'},
            ))
        known = sum(item.price for item in items)
        raw_sum = sum(raw_prices) or 1
        remain = 14200000 - known
        scaled = [max(9000, int(price * remain / raw_sum)) for price in raw_prices]
        scaled[-1] += 14200000 - known - sum(scaled)
        for item, price in zip(generated, scaled):
            item.price = price
            item.payment_info = {'seller': item.seller_name, 'amount': price, 'kyc': 'Verified', 'channel': 'Website Buyback Portal'}
        items.extend(generated)
        InventoryItem.objects.bulk_create(items, batch_size=200)

    def _payments(self, rng, sellers):
        rows = []
        plan = (['pending'] * 156) + (['paid'] * 80) + (['failed'] * 12)
        methods = ['NEFT', 'UPI', 'IMPS']
        now = timezone.now()
        featured = [
            ('PAY-5001', 'Arun Kumar', 'REQ-1001', 48000, 'NEFT', 'pending'),
            ('PAY-5002', 'Priya R', 'REQ-1002', 32000, 'UPI', 'pending'),
            ('PAY-5003', 'Sneha V', 'REQ-1004', 28000, 'NEFT', 'paid'),
            ('PAY-5004', 'Rahul Sharma', 'BR-2025-1248', 29500, 'IMPS', 'pending'),
            ('PAY-5005', 'Ananya Gupta', 'BR-2025-1245', 54000, 'NEFT', 'failed'),
        ]
        for code, seller, request_id, amount, method, status in featured:
            rows.append(Payment(
                payment_code=code, seller_name=seller, request_id=request_id, amount=amount,
                method=method, status=status, created_at=now - timedelta(days=len(rows)),
                paid_at=now if status == 'paid' else None,
            ))
        used = {row.payment_code for row in rows}
        status_iter = [item for item in plan]
        for row in rows:
            if row.status in status_iter:
                status_iter.remove(row.status)
        number = 5006
        for status in status_iter:
            seller = sellers[number % len(sellers)]
            code = f'PAY-{number}'
            while code in used:
                number += 1
                code = f'PAY-{number}'
            used.add(code)
            created = now - timedelta(days=number % 40, hours=number % 10)
            rows.append(Payment(
                payment_code=code,
                seller_name=seller.name,
                request_id=f'REQ-{1000 + (number % 80)}',
                amount=rng.randint(18000, 62000),
                method=methods[number % 3],
                status=status,
                created_at=created,
                paid_at=created if status == 'paid' else None,
            ))
            number += 1
        Payment.objects.bulk_create(rows, batch_size=200)

    def _activity(self):
        now = timezone.localtime()

        def stamp(days, hour, minute):
            return (now - timedelta(days=days)).replace(hour=hour, minute=minute, second=0, microsecond=0)

        rows = [
            ('status', 'Request status updated', 'BR-2025-1247 moved to Under Admin Review', 'BR-2025-1247', 'Admin User', '#F97316', stamp(0, 10, 15)),
            ('assign', 'Employee assigned', 'Vikram Reddy assigned to BR-2025-1246', 'BR-2025-1246', 'Admin User', '#0284C7', stamp(0, 9, 42)),
            ('price', 'Price revised', 'BR-2025-1245 price set to ₹54,000', 'BR-2025-1245', 'Admin User', '#65A30D', stamp(1, 18, 30)),
            ('create', 'New buyback request received', 'BR-2025-1248 opened for Rahul Sharma', 'BR-2025-1248', 'Rahul Sharma', '#EF4444', stamp(1, 16, 18)),
            ('status', 'Verification completed', 'BR-2025-1244 cleared physical verification', 'BR-2025-1244', 'Deepa M', '#059669', stamp(1, 14, 5)),
            ('payment', 'Payment released', 'Settlement posted for REQ-1004', 'REQ-1004', 'Admin User', '#7C3AED', stamp(1, 11, 40)),
        ]
        ActivityLog.objects.bulk_create([
            ActivityLog(
                action_type=kind, title=title, description=desc, request_id=request_id,
                actor_name=actor, color=color, created_at=when,
            )
            for kind, title, desc, request_id, actor, color, when in rows
        ])

    def _notifications(self):
        now = timezone.now()
        notes = [
            ('New buyback request', 'BR-2025-1248 arrived from Rahul Sharma'),
            ('Moved to admin review', 'Priya Menon · BR-2025-1247 is waiting'),
            ('Price revision requested', 'Ananya Gupta · BR-2025-1245'),
            ('Payment still pending', 'REQ-1002 · Priya R · ₹32,000'),
            ('Employee assigned', 'Vikram Reddy picked up BR-2025-1246'),
            ('Vault intake', 'AST-2026-0842 MacBook Air M2 is in Dock B-4'),
            ('KYC still pending', 'Bala K · REQ-1009 needs documents'),
            ('Seller follow-up', 'Arjun Sharma has an active buyback'),
        ]
        Notification.objects.bulk_create([
            Notification(title=title, body=body, is_read=False, created_at=now - timedelta(minutes=20 * index))
            for index, (title, body) in enumerate(notes)
        ])

    def _assert_counts(self, _objects):
        counts = Counter(BuybackRequest.objects.values_list('status', flat=True))
        for key, target in TARGETS.items():
            if counts[key] != target:
                raise CommandError(f'{key} is {counts[key]}, expected {target}')
        total_price = sum(BuybackRequest.objects.values_list('quoted_price', flat=True))
        if total_price != 24500000:
            raise CommandError(f'Purchase value {total_price} != 24500000')
        pending = (
            BuybackRequest.objects.filter(status='under_admin_review').count()
            + BuybackRequest.objects.filter(status='new', pending_approval=True).count()
        )
        if pending != 238:
            raise CommandError(f'Pending approvals {pending} != 238')
        if Payment.objects.filter(status='pending').count() != 156:
            raise CommandError('Pending payments did not seed to 156')
        if Seller.objects.filter(listed=True).count() != 36:
            raise CommandError('Expected 36 listed sellers')
        if Employee.objects.count() != 24:
            raise CommandError('Expected 24 employees')
        if InventoryItem.objects.count() != 342:
            raise CommandError('Expected 342 inventory assets')
        vault = sum(InventoryItem.objects.values_list('price', flat=True))
        if vault != 14200000:
            raise CommandError(f'Vault value {vault} != 14200000')
        if BuybackRequest.objects.filter(in_buyback_queue=True).count() != 12:
            raise CommandError('Expected 12 buyback queue rows')
        if BuybackRequest.objects.filter(show_on_dashboard=True).count() != 6:
            raise CommandError('Expected 6 dashboard rows')
