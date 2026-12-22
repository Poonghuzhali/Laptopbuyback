from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone


class AdminUser(AbstractUser):
    ACCOUNT_TYPES = [
        ('administrator', 'Administrator'),
        ('vendor', 'Vendor'),
        ('employee', 'Employee'),
    ]

    role = models.CharField(max_length=50, default='Administrator')
    account_type = models.CharField(max_length=20, choices=ACCOUNT_TYPES, default='administrator')
    phone = models.CharField(max_length=30, blank=True)
    avatar_initials = models.CharField(max_length=4, default='AU')

    def __str__(self):
        return self.username


class Seller(models.Model):
    user = models.OneToOneField(
        'AdminUser', null=True, blank=True, on_delete=models.SET_NULL, related_name='seller_profile'
    )
    name = models.CharField(max_length=120)
    initials = models.CharField(max_length=4, blank=True)
    avatar_color = models.CharField(max_length=20, default='#F25C19')
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    address = models.TextField(blank=True)
    city = models.CharField(max_length=80, blank=True)
    reference_id = models.CharField(max_length=20, unique=True)
    kyc_status = models.CharField(max_length=20, default='pending')
    total_buyback_requests = models.PositiveIntegerField(default=0)
    active_requests = models.PositiveIntegerField(default=0)
    latest_request_status = models.CharField(max_length=20, default='active')
    last_activity = models.DateTimeField(default=timezone.now)
    listed = models.BooleanField(default=True)

    class Meta:
        ordering = ['reference_id']

    def __str__(self):
        return self.name


class Employee(models.Model):
    user = models.OneToOneField(
        'AdminUser', null=True, blank=True, on_delete=models.SET_NULL, related_name='employee_profile'
    )
    employee_code = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=120)
    role = models.CharField(max_length=80, default='Field Executive')
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    assigned_tasks = models.PositiveIntegerField(default=0)
    pending_tasks = models.PositiveIntegerField(default=0)
    completed_tasks = models.PositiveIntegerField(default=0)
    verification_status = models.CharField(max_length=20, default='Verified')
    availability = models.CharField(max_length=20, default='available')
    avatar_color = models.CharField(max_length=20, default='#F25C19')

    class Meta:
        ordering = ['employee_code']

    def __str__(self):
        return f'{self.employee_code} {self.name}'


class BuybackRequest(models.Model):
    STATUS_CHOICES = [
        ('new', 'New Requests'),
        ('under_admin_review', 'Under Admin Review'),
        ('verification_pending', 'Verification Pending'),
        ('price_revision', 'Price Revision'),
        ('final_price_pending', 'Final Price Pending'),
        ('completed', 'Completed'),
    ]
    WORKFLOW_CHOICES = [
        ('new', 'New'),
        ('under_admin_review', 'Under Admin Review'),
        ('employee_assigned', 'Employee Assigned'),
        ('verification_pending', 'Verification Pending'),
        ('verification_completed', 'Verification Completed'),
        ('price_revision', 'Price Revision'),
        ('price_revision_requested', 'Price Revision Requested'),
        ('final_price_pending', 'Final Price Pending'),
        ('acceptance', 'Acceptance'),
        ('pending_review', 'Pending Review'),
        ('completed', 'Completed'),
        ('rejected', 'Rejected'),
    ]

    request_id = models.CharField(max_length=30, unique=True)
    lead_id = models.CharField(max_length=30, blank=True)
    seller = models.ForeignKey(Seller, null=True, blank=True, on_delete=models.SET_NULL, related_name='buybacks')
    seller_name = models.CharField(max_length=120)
    seller_initials = models.CharField(max_length=4, blank=True)
    seller_color = models.CharField(max_length=20, default='#F25C19')
    seller_email = models.CharField(max_length=120, blank=True)
    seller_phone = models.CharField(max_length=30, blank=True)
    seller_address = models.CharField(max_length=180, blank=True)
    assigned_employee = models.ForeignKey(
        Employee, null=True, blank=True, on_delete=models.SET_NULL, related_name='assignments'
    )
    assigned_name = models.CharField(max_length=120, blank=True)
    laptop_brand = models.CharField(max_length=40, blank=True)
    laptop_model = models.CharField(max_length=120)
    specs = models.CharField(max_length=120, blank=True)
    spec_chips = models.CharField(max_length=180, blank=True)
    serial_number = models.CharField(max_length=40, blank=True)
    quoted_price = models.PositiveIntegerField(default=0)
    final_price = models.PositiveIntegerField(null=True, blank=True)
    status = models.CharField(max_length=40, choices=STATUS_CHOICES, default='new', db_index=True)
    workflow_status = models.CharField(max_length=40, choices=WORKFLOW_CHOICES, default='new')
    kyc_status = models.CharField(max_length=20, default='verified')
    grade = models.CharField(max_length=20, blank=True, default='Good')
    condition_summary = models.CharField(max_length=180, blank=True)
    processor = models.CharField(max_length=80, blank=True)
    ram_storage = models.CharField(max_length=80, blank=True)
    acquisition_channel = models.CharField(max_length=80, blank=True, default='Website Buyback Portal')
    inspection_photo_count = models.PositiveIntegerField(default=5)
    kyc_aadhaar = models.BooleanField(default=True)
    kyc_pan = models.BooleanField(default=True)
    kyc_bank = models.BooleanField(default=True)
    customer_status = models.CharField(max_length=40, default='Active Customer')
    in_buyback_queue = models.BooleanField(default=False, db_index=True)
    in_admin_review = models.BooleanField(default=False, db_index=True)
    show_on_dashboard = models.BooleanField(default=False, db_index=True)
    pending_approval = models.BooleanField(default=False)
    admin_sort = models.PositiveIntegerField(default=0)
    task_id = models.CharField(max_length=20, blank=True)
    display_model = models.CharField(max_length=120, blank=True)
    verification_model = models.CharField(max_length=120, blank=True)
    verification_lead_id = models.CharField(max_length=30, blank=True)
    acceptance_lead_id = models.CharField(max_length=30, blank=True)
    verification_location = models.CharField(max_length=80, blank=True)
    assignment_status = models.CharField(max_length=30, blank=True)
    scheduled_at = models.DateTimeField(null=True, blank=True)
    claimed_specs = models.JSONField(default=dict, blank=True)
    verified_specs = models.JSONField(default=dict, blank=True)
    photo_labels = models.JSONField(default=list, blank=True)
    seller_response = models.CharField(max_length=20, blank=True)
    shared_at = models.DateTimeField(null=True, blank=True)
    responded_at = models.DateTimeField(null=True, blank=True)
    estimated_value = models.PositiveIntegerField(null=True, blank=True)
    offer_price = models.PositiveIntegerField(null=True, blank=True)
    battery_health = models.CharField(max_length=40, blank=True)
    defect_notes = models.CharField(max_length=180, blank=True)
    verified_by = models.CharField(max_length=80, blank=True)
    handover_scheduled = models.BooleanField(default=False)
    show_assignment = models.BooleanField(default=False, db_index=True)
    show_verification = models.BooleanField(default=False, db_index=True)
    show_acceptance = models.BooleanField(default=False, db_index=True)
    assignment_sort = models.PositiveIntegerField(default=0)
    verification_sort = models.PositiveIntegerField(default=0)
    acceptance_sort = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.request_id


class MonthlyPurchaseStat(models.Model):
    month_label = models.CharField(max_length=20)
    purchase_value_lakhs = models.PositiveIntegerField()
    sort_order = models.PositiveIntegerField()
    year = models.PositiveIntegerField()

    class Meta:
        ordering = ['sort_order']


class ActivityLog(models.Model):
    action_type = models.CharField(max_length=30)
    title = models.CharField(max_length=160)
    description = models.CharField(max_length=255, blank=True)
    request_id = models.CharField(max_length=30, blank=True)
    actor_name = models.CharField(max_length=120, default='Admin User')
    color = models.CharField(max_length=20, default='#F25C19')
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ['-created_at']


class Payment(models.Model):
    payment_code = models.CharField(max_length=30, unique=True)
    seller_name = models.CharField(max_length=120)
    request_id = models.CharField(max_length=30, blank=True)
    amount = models.PositiveIntegerField(default=0)
    method = models.CharField(max_length=20, default='NEFT')
    status = models.CharField(max_length=20, default='pending', db_index=True)
    created_at = models.DateTimeField(default=timezone.now)
    paid_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']


class InventoryItem(models.Model):
    asset_id = models.CharField(max_length=30, unique=True)
    brand = models.CharField(max_length=40)
    brand_short = models.CharField(max_length=12, blank=True)
    model = models.CharField(max_length=120)
    specs = models.CharField(max_length=160, blank=True)
    price = models.PositiveIntegerField(default=0)
    seller_name = models.CharField(max_length=120, blank=True)
    seller_phone = models.CharField(max_length=30, blank=True)
    seller_ref = models.CharField(max_length=30, blank=True)
    status = models.CharField(max_length=40, default='purchased_received', db_index=True)
    intake_at = models.DateTimeField(default=timezone.now)
    custody = models.CharField(max_length=80, blank=True, default='Central Hub Dock B-4')
    rack = models.CharField(max_length=80, blank=True, default='Shelf #A14-Bay3')
    processor = models.CharField(max_length=80, blank=True)
    ram = models.CharField(max_length=80, blank=True)
    storage = models.CharField(max_length=80, blank=True)
    gpu = models.CharField(max_length=80, blank=True)
    color = models.CharField(max_length=40, blank=True)
    battery_health = models.CharField(max_length=80, blank=True)
    grade = models.CharField(max_length=20, blank=True, default='A')
    condition_summary = models.CharField(max_length=180, blank=True)
    buyback_ref = models.CharField(max_length=40, blank=True)
    channel = models.CharField(max_length=80, blank=True, default='Website Buyback Portal')
    inspection = models.JSONField(default=dict, blank=True)
    timeline = models.JSONField(default=list, blank=True)
    payment_info = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ['-asset_id']


class Notification(models.Model):
    title = models.CharField(max_length=160)
    body = models.CharField(max_length=255, blank=True)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ['-created_at']


class CompanyProfile(models.Model):
    company_name = models.CharField(max_length=120, default='Vetri Buyback')
    company_email = models.EmailField(default='info@lappify.com')
    company_phone = models.CharField(max_length=30, default='+91 98765 43210')
    company_address = models.TextField(default='123 Innovation Street,\nTech Park, Coimbatore - 641004\nTamil Nadu, India')
    logo = models.FileField(upload_to='logos/', blank=True, null=True)
    app_name = models.CharField(max_length=80, default='Vetri Buyback')
    app_description = models.CharField(max_length=160, default='Laptop Buyback Management Platform')
    app_version = models.CharField(max_length=20, default='v1.0.0')
    support_email = models.EmailField(default='support@lappify.com')
    about = models.TextField(blank=True)
    terms = models.TextField(blank=True)


class KpiBaseline(models.Model):
    total_requests = models.FloatField(default=1052)
    pending_approvals = models.FloatField(default=211.74)
    pending_payments = models.FloatField(default=143.514)
    purchase_value = models.FloatField(default=19710378)
    inventory_yield = models.FloatField(default=24.8)


class EmailOtp(models.Model):
    email = models.EmailField(db_index=True)
    code = models.CharField(max_length=6)
    purpose = models.CharField(max_length=40, default='vendor_register')
    expires_at = models.DateTimeField()
    used = models.BooleanField(default=False)
    created_at = models.DateTimeField(default=timezone.now)


class PasswordResetToken(models.Model):
    user = models.ForeignKey(AdminUser, on_delete=models.CASCADE, related_name='reset_tokens')
    token = models.CharField(max_length=80, unique=True)
    expires_at = models.DateTimeField()
    used = models.BooleanField(default=False)
    created_at = models.DateTimeField(default=timezone.now)
