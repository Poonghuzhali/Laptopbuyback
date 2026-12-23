import re
import secrets
from datetime import timedelta

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from django.conf import settings as django_settings

from .email_from import is_free_mailbox_domain
from .mail_errors import MailError
from .mailer import send_otp_email
from .models import ActivityLog, AdminUser, BuybackRequest, EmailOtp, Employee, Payment, Seller
from .services import log_action, parse_non_negative_int


def initials_of(name):
    parts = [part for part in (name or '').split() if part]
    if len(parts) >= 2:
        return (parts[0][0] + parts[-1][0]).upper()
    return ((name or 'NA')[:2]).upper()


def next_code(prefix, existing, width=4, start=1001):
    nums = []
    for value in existing:
        try:
            nums.append(int(str(value).split('-')[-1]))
        except ValueError:
            continue
    number = (max(nums) + 1) if nums else start
    if prefix.endswith('-'):
        return f'{prefix}{number:0{width}d}'
    return f'{prefix}-{number:0{width}d}'

BRAND_BASE = {
    'apple': 42000,
    'dell': 28000,
    'hp': 26000,
    'lenovo': 27000,
    'asus': 25000,
    'acer': 22000,
    'msi': 30000,
    'samsung': 24000,
    'microsoft': 32000,
}


def digits_only(value):
    return re.sub(r'\D', '', value or '')


def split_name(name):
    parts = [part for part in (name or '').split() if part]
    first = parts[0] if parts else ''
    last = ' '.join(parts[1:]) if len(parts) > 1 else ''
    return first[:150], last[:150]


def public_user(user, role, profile):
    payload = {
        'id': profile.id if profile is not None else user.id,
        'user_id': user.id,
        'name': profile.name if profile is not None else (user.get_full_name() or user.username),
        'email': (profile.email if profile is not None and profile.email else user.email) or '',
        'phone': (profile.phone if profile is not None and profile.phone else user.phone) or '',
        'username': user.username,
    }
    if role == 'vendor' and profile is not None:
        payload.update({
            'reference_id': profile.reference_id,
            'kyc_status': profile.kyc_status,
            'city': profile.city,
            'address': profile.address,
        })
    if role == 'employee' and profile is not None:
        payload.update({
            'employee_code': profile.employee_code,
            'job_role': profile.role,
            'availability': profile.availability,
            'verification_status': profile.verification_status,
            'joined_on': user.date_joined.isoformat() if user.date_joined else None,
        })
    return payload


def issue_tokens(user, role, profile):
    refresh = RefreshToken.for_user(user)
    refresh['role'] = role
    refresh['account_type'] = role
    return {
        'access': str(refresh.access_token),
        'refresh': str(refresh),
        'role': role,
        'user': public_user(user, role, profile),
    }


def profile_for(user):
    if user.account_type == 'vendor':
        return 'vendor', getattr(user, 'seller_profile', None)
    if user.account_type == 'employee':
        return 'employee', getattr(user, 'employee_profile', None)
    return user.account_type, None


def require_mobile_profile(user, expected_role, role_detail, missing_status=403):
    role, profile = profile_for(user)
    if role != expected_role:
        return None, Response({'detail': role_detail}, status=403)
    if profile is None:
        return None, Response({'detail': 'This login is not linked to a profile yet.'}, status=missing_status)
    return profile, None


def same_phone(stored, incoming):
    left = digits_only(stored)
    right = digits_only(incoming)
    if len(left) < 10 or len(right) < 10:
        return False
    return left[-10:] == right[-10:]


def find_vendor_user(identifier):
    ident = (identifier or '').strip()
    if not ident:
        return None
    linked = Seller.objects.select_related('user').filter(user__account_type='vendor')
    seller = linked.filter(email__iexact=ident).first()
    if seller is None:
        seller = linked.filter(user__email__iexact=ident).first()
    if seller is None:
        seller = linked.filter(user__username__iexact=ident).first()
    if seller is None:
        for row in linked.exclude(phone=''):
            if same_phone(row.phone, ident) or same_phone(row.user.phone, ident):
                seller = row
                break
    return seller.user if seller and seller.user_id else None


def find_employee_user(identifier):
    ident = (identifier or '').strip()
    if not ident:
        return None
    user = AdminUser.objects.filter(account_type='employee', username__iexact=ident).first()
    if user:
        return user
    employee = Employee.objects.select_related('user').filter(employee_code__iexact=ident).first()
    if employee is None:
        employee = Employee.objects.select_related('user').filter(email__iexact=ident).first()
    if employee and employee.user_id and employee.user.account_type == 'employee':
        return employee.user
    return None


def create_portal_user(*, username, password, name, email, phone, account_type, role_label):
    first, last = split_name(name)
    user = AdminUser(
        username=username,
        email=(email or '').strip().lower(),
        phone=phone or '',
        first_name=first,
        last_name=last,
        role=role_label,
        account_type=account_type,
        avatar_initials=initials_of(name),
        is_staff=False,
        is_superuser=False,
    )
    user.set_password(password)
    user.save()
    return user


def check_password_length(password):
    if len(password or '') < 6:
        return 'Password must be at least 6 characters.'
    try:
        validate_password(password)
    except DjangoValidationError as exc:
        return ' '.join(exc.messages)
    return ''


class MobileLoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        role = (request.data.get('role') or '').strip().lower()
        identifier = (request.data.get('identifier') or '').strip()
        password = request.data.get('password') or ''
        if role not in ('vendor', 'employee'):
            return Response({'detail': 'Choose Vendor Partner or Field Employee.'}, status=400)
        if not identifier or not password:
            return Response({'detail': 'Enter your sign-in details and password.'}, status=400)

        user = find_vendor_user(identifier) if role == 'vendor' else find_employee_user(identifier)
        if user is None or not user.check_password(password) or not user.is_active:
            if role == 'vendor':
                detail = 'Invalid mobile number, email, or password.'
            else:
                detail = 'Invalid username or password.'
            return Response({'detail': detail}, status=401)
        if user.account_type != role:
            return Response({'detail': 'This account does not match the selected role.'}, status=401)

        _role, profile = profile_for(user)
        if profile is None:
            return Response({'detail': 'This login is not linked to a profile yet.'}, status=401)
        return Response(issue_tokens(user, role, profile))


def _vendor_signup_error(name, email, phone, password):
    if not name:
        return 'Full name is required.'
    try:
        validate_email(email)
    except DjangoValidationError:
        return 'Enter a valid email address.'
    if len(digits_only(phone)) < 10:
        return 'Enter a valid phone number.'
    password_error = check_password_length(password)
    if password_error:
        return password_error
    if AdminUser.objects.filter(username__iexact=email).exists() or AdminUser.objects.filter(email__iexact=email).exclude(account_type='vendor').exists():
        return 'An account with this email already exists.'
    return ''


class VendorSendOtpView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        name = (request.data.get('name') or '').strip()
        email = (request.data.get('email') or '').strip().lower()
        phone = (request.data.get('phone') or '').strip()
        password = request.data.get('password') or ''
        problem = _vendor_signup_error(name, email, phone, password)
        if problem:
            return Response({'detail': problem}, status=400)

        recent = EmailOtp.objects.filter(
            email__iexact=email,
            purpose='vendor_register',
            created_at__gt=timezone.now() - timedelta(seconds=45),
        ).exists()
        if recent:
            return Response({'detail': 'Please wait a moment before requesting another code.'}, status=429)

        code = f'{secrets.randbelow(1000000):06d}'
        record = EmailOtp.objects.create(
            email=email,
            code=code,
            purpose='vendor_register',
            expires_at=timezone.now() + timedelta(minutes=10),
        )
        try:
            send_otp_email(email, name, code)
        except MailError as exc:
            record.delete()
            return Response({'detail': str(exc)}, status=502)
        EmailOtp.objects.filter(email__iexact=email, purpose='vendor_register', used=False).exclude(pk=record.pk).update(used=True)
        reveal = getattr(django_settings, 'OTP_INCLUDE_IN_RESPONSE', True) or is_free_mailbox_domain(
            getattr(django_settings, 'DEFAULT_FROM_EMAIL', '')
        )
        payload = {
            'detail': (
                f'Your verification code is {code}. Enter it in the app. Gmail often does not show this mail; use the code on screen.'
                if reveal
                else 'Verification code sent to your email.'
            ),
            'email': email,
            'inbox_hint': (
                'If the mail is missing, check Spam and Promotions. Mail from a Gmail sender via Brevo often arrives '
                'from an address like *@t-sender-sib.com, not from Gmail.'
            ),
        }
        if reveal:
            payload['code'] = code
        return Response(payload)


class VendorRegisterView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        name = (request.data.get('name') or '').strip()
        email = (request.data.get('email') or '').strip().lower()
        phone = (request.data.get('phone') or '').strip()
        password = request.data.get('password') or ''
        otp = (request.data.get('otp') or '').strip()
        problem = _vendor_signup_error(name, email, phone, password)
        if problem:
            return Response({'detail': problem}, status=400)
        if not otp:
            return Response({'detail': 'Enter the verification code sent to your email.'}, status=400)
        record = (
            EmailOtp.objects.filter(email__iexact=email, purpose='vendor_register', used=False, expires_at__gt=timezone.now())
            .order_by('-created_at')
            .first()
        )
        if record is None or record.code != otp:
            return Response({'detail': 'That verification code is incorrect or has expired.'}, status=400)
        if AdminUser.objects.filter(username__iexact=email).exists() or AdminUser.objects.filter(email__iexact=email).exclude(account_type='vendor').exists():
            return Response({'detail': 'An account with this email already exists.'}, status=400)

        phone_taken = False
        for row in Seller.objects.exclude(phone='').select_related('user'):
            if same_phone(row.phone, phone) and row.user_id:
                phone_taken = True
                break
        if phone_taken:
            return Response({'detail': 'An account with this mobile number already exists.'}, status=400)

        seller = Seller.objects.filter(email__iexact=email).first()
        if seller is None:
            for row in Seller.objects.exclude(phone=''):
                if same_phone(row.phone, phone):
                    seller = row
                    break
        if seller is not None and seller.user_id:
            return Response({'detail': 'This seller already has a mobile login. Please sign in.'}, status=400)

        try:
            with transaction.atomic():
                record.used = True
                record.save(update_fields=['used'])
                user = create_portal_user(
                    username=email,
                    password=password,
                    name=name,
                    email=email,
                    phone=phone,
                    account_type='vendor',
                    role_label='Vendor',
                )
                if seller is None:
                    seller = Seller.objects.create(
                        user=user,
                        name=name,
                        initials=initials_of(name),
                        avatar_color='#F25C19',
                        email=email,
                        phone=phone,
                        reference_id=next_code('LAP-', Seller.objects.values_list('reference_id', flat=True), start=1),
                        kyc_status='pending',
                        latest_request_status='active',
                        listed=True,
                    )
                else:
                    seller.user = user
                    seller.name = name
                    seller.initials = initials_of(name)
                    seller.email = email
                    seller.phone = phone
                    seller.listed = True
                    if seller.kyc_status not in ('approved', 'rejected'):
                        seller.kyc_status = 'pending'
                    seller.save()
        except Exception as exc:
            if 'Duplicate' in str(exc) or 'unique' in str(exc).lower():
                return Response({'detail': 'An account with these details already exists.'}, status=400)
            raise

        log_action(
            action_type='seller',
            title='Vendor registered on mobile',
            description=f'{seller.name} ({seller.reference_id}) created a vendor account',
            actor=seller.name,
            color='#F25C19',
        )
        return Response(issue_tokens(user, 'vendor', seller), status=201)


class MobileSessionView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        role, profile = profile_for(user)
        if role not in ('vendor', 'employee') or profile is None:
            return Response({'detail': 'This token is not a mobile vendor or employee session.'}, status=403)
        return Response({'role': role, 'user': public_user(user, role, profile)})


class MobileKycView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        seller, error = require_mobile_profile(request.user, 'vendor', 'Only vendor partners submit KYC here.')
        if error is not None:
            return error
        identity = bool(request.data.get('identity'))
        pan = bool(request.data.get('pan'))
        if not identity or not pan:
            return Response({'detail': 'Upload both identity proof and PAN card.'}, status=400)
        seller.kyc_status = 'pending'
        seller.last_activity = timezone.now()
        seller.save(update_fields=['kyc_status', 'last_activity'])
        log_action(
            action_type='kyc',
            title='KYC submitted',
            description=f'{seller.name} uploaded identity proof and PAN card',
            actor=seller.name,
            color='#3B5BDB',
        )
        return Response({'detail': 'Documents submitted for approval.', 'kyc_status': seller.kyc_status})


def _damage_flags(payload):
    keys = [
        'screen_patches', 'keyboard_impression', 'top_panel', 'bottom_panel',
        'flicker', 'black_dots', 'cracked', 'lines',
    ]
    hits = []
    for key in keys:
        value = str(payload.get(key) or 'no').strip().lower()
        if value in ('yes', 'damaged', 'not working', 'severe', 'minor'):
            hits.append(key)
    return hits


def build_quote(payload):
    brand = str(payload.get('brand') or '').strip()
    base = BRAND_BASE.get(brand.lower(), 23000)
    ram = str(payload.get('ram') or '')
    ram_bonus = 8000 if '32' in ram else 4000 if '16' in ram else 0
    storage = str(payload.get('storage') or '')
    storage_bonus = 4000 if 'TB' in storage.upper() else 2000 if '512' in storage else 0
    processor = str(payload.get('processor') or '').lower()
    if any(token in processor for token in ('i7', 'i9', 'm2', 'm3', 'm4', 'ryzen 7', 'ryzen 9')):
        cpu_bonus = 3500
    elif any(token in processor for token in ('i5', 'm1', 'ryzen 5')):
        cpu_bonus = 1500
    else:
        cpu_bonus = 0
    charger = 2000 if str(payload.get('charger') or '').lower() == 'available' else 0
    box = 1000 if str(payload.get('box') or '').lower() == 'available' else 0
    penalty = 1500 * len(_damage_flags(payload))
    if str(payload.get('keyboard') or 'working').lower() == 'not working':
        penalty += 2500
    if str(payload.get('speaker') or 'working').lower() == 'not working':
        penalty += 800
    market = base + storage_bonus
    low = max(5000, market + ram_bonus + cpu_bonus + charger + box - penalty - 1750)
    high = low + 3500
    processor_label = payload.get('processor') or 'Selected processor'
    ram_label = payload.get('ram') or 'RAM'
    return {
        'low': int(low),
        'high': int(high),
        'device_label': ' '.join(part for part in [brand, payload.get('model') or payload.get('generation') or ''] if part).strip() or 'Laptop',
        'specs_label': ' • '.join(part for part in [payload.get('processor'), payload.get('ram'), payload.get('storage')] if part),
        'condition_label': _condition_label(payload),
        'breakdown': [
            {
                'label': 'Base Device Market Value',
                'detail': f'{brand or "Laptop"} (Standard base)',
                'amount': market,
                'kind': 'money',
            },
            {
                'label': 'Processor & RAM Tier Bonus',
                'detail': f'{processor_label} • {ram_label}',
                'amount': ram_bonus + cpu_bonus,
                'kind': 'included' if (ram_bonus + cpu_bonus) else 'money',
            },
            {
                'label': 'Original Power Adapter',
                'detail': 'Working condition charger' if charger else 'Charger not included',
                'amount': charger,
                'kind': 'plus',
            },
            {
                'label': 'Original Box & Bill Available',
                'detail': 'Box and documentation' if box else 'Box not included',
                'amount': box,
                'kind': 'plus',
            },
            {
                'label': 'Condition Adjustments',
                'detail': 'Based on the physical checks you entered',
                'amount': -penalty,
                'kind': 'minus',
            },
        ],
    }


def _condition_label(payload):
    damages = _damage_flags(payload)
    charger = str(payload.get('charger') or '').lower() == 'available'
    box = str(payload.get('box') or '').lower() == 'available'
    if not damages:
        grade = 'Good Condition'
    elif len(damages) < 3:
        grade = 'Fair Condition'
    else:
        grade = 'Needs Attention'
    extras = []
    if charger and box:
        extras.append('Original Charger & Box')
    elif charger:
        extras.append('Original Charger')
    elif box:
        extras.append('Original Box')
    return ' • '.join([grade, *extras]) if extras else grade


class MobileQuoteView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if request.user.account_type != 'vendor':
            return Response({'detail': 'Only vendor partners can request a quote.'}, status=403)
        if not (request.data.get('brand') or '').strip():
            return Response({'detail': 'Select the laptop brand before estimating.'}, status=400)
        return Response(build_quote(request.data))


def next_request_id():
    year = timezone.localtime().year
    prefix = f'REQ-{year}-'
    nums = []
    for value in BuybackRequest.objects.filter(request_id__startswith=prefix).values_list('request_id', flat=True):
        try:
            nums.append(int(str(value).split('-')[-1]))
        except ValueError:
            continue
    number = (max(nums) + 1) if nums else 1
    return f'{prefix}{number:05d}'


def mobile_chip(obj, paid_ids):
    workflow = obj.workflow_status
    if obj.status == 'completed' or workflow == 'completed':
        if obj.request_id in paid_ids:
            return {'label': 'Payout Released', 'tone': 'green', 'step': 4, 'steps': 4, 'value_label': 'Final Value'}
        return {'label': 'Payment Completed', 'tone': 'green', 'step': 4, 'steps': 4, 'value_label': 'Final Value'}
    if obj.seller_response == 'accepted':
        return {'label': 'Pending Payment', 'tone': 'orange', 'step': 3, 'steps': 4, 'value_label': 'Final Value'}
    if workflow in ('final_price_pending', 'acceptance') or obj.status == 'final_price_pending':
        return {'label': 'Pending Payment', 'tone': 'orange', 'step': 3, 'steps': 4, 'value_label': 'Estimated Value'}
    if workflow in ('verification_completed',):
        return {'label': 'Verification Completed', 'tone': 'green', 'step': 4, 'steps': 4, 'value_label': 'Final Value'}
    if workflow in ('price_revision', 'price_revision_requested') or obj.status == 'price_revision':
        return {'label': 'Price Revision', 'tone': 'orange', 'step': 3, 'steps': 4, 'value_label': 'Estimated Value'}
    if workflow in ('employee_assigned', 'verification_pending') or obj.status == 'verification_pending':
        return {'label': 'Employee Verification', 'tone': 'orange', 'step': 2, 'steps': 4, 'value_label': 'Estimated Value'}
    return {'label': 'In Review', 'tone': 'slate', 'step': 1, 'steps': 4, 'value_label': 'Estimated Value'}


def progress_rows(obj):
    workflow = obj.workflow_status
    order = {
        'new': 0,
        'under_admin_review': 1,
        'pending_review': 1,
        'employee_assigned': 2,
        'verification_pending': 3,
        'verification_completed': 4,
        'price_revision': 5,
        'price_revision_requested': 5,
        'final_price_pending': 5,
        'acceptance': 6,
        'completed': 7,
        'rejected': 5,
    }
    cursor = order.get(workflow, 0)
    if obj.status == 'completed':
        cursor = 7
    if obj.seller_response == 'accepted' and cursor < 6:
        cursor = 6
    labels = [
        ('KYC Submitted', obj.created_at),
        ('Admin Assigned', obj.updated_at if cursor >= 1 else None),
        ('Employee Assigned', obj.scheduled_at or (obj.updated_at if cursor >= 2 else None)),
        ('Physical Verification', obj.updated_at if cursor >= 3 else None),
        ('Verification Completed', obj.updated_at if cursor >= 4 else None),
        ('Final Price', obj.shared_at or (obj.updated_at if cursor >= 5 else None)),
        ('Payment', obj.responded_at if cursor >= 6 else None),
        ('Completed', obj.updated_at if cursor >= 7 else None),
    ]
    rows = []
    for index, (label, when) in enumerate(labels):
        state = 'done' if index < cursor else 'current' if index == cursor else 'todo'
        if cursor >= len(labels):
            state = 'done'
        rows.append({
            'label': label,
            'state': state,
            'at': timezone.localtime(when).strftime('%d %b %Y, %I:%M %p') if when and state == 'done' else '',
        })
    return rows


def buyback_card(obj, paid_ids):
    chip = mobile_chip(obj, paid_ids)
    amount = obj.final_price if obj.final_price is not None else (obj.offer_price or obj.quoted_price)
    specs = obj.spec_chips or obj.specs or ''
    return {
        'id': obj.id,
        'request_id': obj.request_id,
        'lead_id': obj.lead_id,
        'model': obj.display_model or obj.laptop_model,
        'brand': obj.laptop_brand,
        'specs': specs,
        'processor': obj.processor,
        'ram_storage': obj.ram_storage,
        'color': (obj.claimed_specs or {}).get('color') or '',
        'storage': (obj.claimed_specs or {}).get('storage') or '',
        'ram': (obj.claimed_specs or {}).get('ram') or '',
        'amount': amount,
        'quoted_price': obj.quoted_price,
        'final_price': obj.final_price,
        'offer_low': (obj.claimed_specs or {}).get('quote_low') or obj.quoted_price,
        'offer_high': (obj.claimed_specs or {}).get('quote_high') or obj.quoted_price,
        'status': obj.status,
        'workflow_status': obj.workflow_status,
        'chip': chip,
        'seller_name': obj.seller_name,
        'seller_phone': obj.seller_phone,
        'seller_address': obj.seller_address,
        'assigned_name': obj.assigned_name,
        'kyc_status': obj.kyc_status,
        'seller_response': obj.seller_response,
        'condition_summary': obj.condition_summary,
        'created_at': obj.created_at.isoformat(),
        'submitted_label': timezone.localtime(obj.created_at).strftime('%d %b %Y, %I:%M %p'),
        'date_label': timezone.localtime(obj.created_at).strftime('%d %b %Y'),
        'grade': obj.grade,
        'defect_notes': obj.defect_notes,
        'progress': progress_rows(obj),
        'verification_location': obj.verification_location,
        'assignment_status': obj.assignment_status,
        'scheduled_label': timezone.localtime(obj.scheduled_at).strftime('%I:%M %p') if obj.scheduled_at else '',
    }


def vendor_queryset(seller):
    return BuybackRequest.objects.filter(Q(seller=seller) | Q(seller_email__iexact=seller.email) | Q(seller_phone=seller.phone)).distinct()


def names_match(employee_name, assigned):
    employee_name = (employee_name or '').strip()
    assigned = (assigned or '').strip()
    if not employee_name or not assigned:
        return False
    if employee_name.lower() == assigned.lower():
        return True
    employee_parts = employee_name.split()
    assigned_parts = assigned.split()
    if employee_parts[0].lower() != assigned_parts[0].lower():
        return False
    if len(assigned_parts) == 1:
        return True
    return employee_parts[-1].lower().startswith(assigned_parts[-1].lower().rstrip('.'))


def employee_queryset(employee):
    first = employee.name.split()[0] if employee.name else ''
    query = Q(assigned_employee=employee) | Q(verified_by__iexact=employee.name)
    if first and len(first) > 2:
        query |= Q(assigned_name__istartswith=first)
    matched = [
        row.id
        for row in BuybackRequest.objects.filter(query).only('id', 'assigned_name', 'assigned_employee_id', 'verified_by')
        if row.assigned_employee_id == employee.id or names_match(employee.name, row.assigned_name) or names_match(employee.name, row.verified_by)
    ]
    return BuybackRequest.objects.filter(id__in=matched or [-1])


def paid_request_ids(ids):
    if not ids:
        return set()
    return set(Payment.objects.filter(request_id__in=ids, status='paid').values_list('request_id', flat=True))


class MobileBuybackListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        seller, error = require_mobile_profile(request.user, 'vendor', 'Only vendor partners can view these requests.')
        if error is not None:
            return error
        qs = vendor_queryset(seller).order_by('-created_at')
        tab = (request.query_params.get('tab') or 'all').lower()
        if tab == 'active':
            qs = qs.exclude(workflow_status='completed').exclude(status='completed')
        elif tab == 'completed':
            qs = qs.filter(Q(workflow_status='completed') | Q(status='completed'))
        rows = list(qs[:50])
        paid = paid_request_ids([row.request_id for row in rows])
        cards = [buyback_card(row, paid) for row in rows]
        total_paid = sum(card['amount'] or 0 for card in cards if tab == 'completed')
        return Response({'count': len(cards), 'total_paid': total_paid, 'results': cards})

    def post(self, request):
        seller, error = require_mobile_profile(request.user, 'vendor', 'Only vendor partners can list a laptop.')
        if error is not None:
            return error
        brand = (request.data.get('brand') or '').strip()
        if not brand:
            return Response({'detail': 'Laptop brand is required.'}, status=400)
        quote = build_quote(request.data)
        photo_count = parse_non_negative_int(request.data.get('photo_count'), 'Photo count')
        address = (request.data.get('address') or seller.address or seller.city or '').strip()
        upi = (request.data.get('upi') or '').strip()
        claimed = {
            'brand': brand,
            'processor': request.data.get('processor') or '',
            'generation': request.data.get('generation') or '',
            'ram': request.data.get('ram') or '',
            'storage': request.data.get('storage') or '',
            'warranty': request.data.get('warranty') or '',
            'size': request.data.get('size') or '',
            'color': request.data.get('color') or '',
            'keyboard': request.data.get('keyboard') or 'Working',
            'speaker': request.data.get('speaker') or 'Working',
            'wifi': request.data.get('wifi') or 'Working',
            'fan': request.data.get('fan') or 'Working',
            'charger': request.data.get('charger') or '',
            'box': request.data.get('box') or '',
            'graphics': request.data.get('graphics') or '',
            'graphics_model': request.data.get('graphics_model') or '',
            'screen_patches': request.data.get('screen_patches') or 'No',
            'keyboard_impression': request.data.get('keyboard_impression') or 'No',
            'top_panel': request.data.get('top_panel') or 'No',
            'bottom_panel': request.data.get('bottom_panel') or 'No',
            'hinges': request.data.get('hinges') or '',
            'flicker': request.data.get('flicker') or 'No',
            'black_dots': request.data.get('black_dots') or 'No',
            'cracked': request.data.get('cracked') or 'No',
            'lines': request.data.get('lines') or 'No',
            'photo_count': photo_count,
            'upi': upi,
            'quote_low': quote['low'],
            'quote_high': quote['high'],
        }
        model = (request.data.get('model') or request.data.get('generation') or f'{brand} Laptop').strip()
        specs = quote['specs_label']
        request_id = next_request_id()
        obj = BuybackRequest.objects.create(
            request_id=request_id,
            lead_id=request_id.replace('REQ-', 'LD-'),
            seller=seller,
            seller_name=seller.name,
            seller_initials=seller.initials or initials_of(seller.name),
            seller_color=seller.avatar_color or '#F25C19',
            seller_email=seller.email,
            seller_phone=seller.phone,
            seller_address=address,
            laptop_brand=brand,
            laptop_model=model,
            display_model=model,
            specs=specs,
            spec_chips=specs,
            processor=claimed['processor'],
            ram_storage=' • '.join(part for part in [claimed['ram'], claimed['storage']] if part),
            quoted_price=quote['low'],
            estimated_value=quote['high'],
            offer_price=quote['low'],
            status='new',
            workflow_status='new',
            kyc_status='verified' if seller.kyc_status == 'approved' else 'pending',
            grade='Good' if 'Good' in quote['condition_label'] else 'Fair',
            condition_summary=quote['condition_label'],
            acquisition_channel='Vetri Buyback Mobile App',
            inspection_photo_count=claimed['photo_count'],
            customer_status='Active Customer',
            in_buyback_queue=True,
            in_admin_review=True,
            show_on_dashboard=True,
            claimed_specs=claimed,
            kyc_aadhaar=seller.kyc_status in ('approved', 'pending'),
            kyc_pan=seller.kyc_status in ('approved', 'pending'),
        )
        seller.total_buyback_requests = (seller.total_buyback_requests or 0) + 1
        seller.active_requests = (seller.active_requests or 0) + 1
        seller.latest_request_status = 'active'
        seller.last_activity = timezone.now()
        if address:
            seller.address = address
        seller.save()
        log_action(
            action_type='request',
            title='New buyback request',
            description=f'{seller.name} listed {model} ({request_id})',
            request_id=request_id,
            actor=seller.name,
            color='#F25C19',
        )
        paid = set()
        return Response(buyback_card(obj, paid), status=201)


class MobileBuybackDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get_object(self, request, pk):
        role, profile = profile_for(request.user)
        if profile is None:
            return None
        if role == 'vendor':
            return vendor_queryset(profile).filter(pk=pk).first()
        if role == 'employee':
            return employee_queryset(profile).filter(pk=pk).first()
        return None

    def get(self, request, pk):
        obj = self.get_object(request, pk)
        if obj is None:
            return Response({'detail': 'Request not found.'}, status=404)
        paid = paid_request_ids([obj.request_id])
        card = buyback_card(obj, paid)
        payment = Payment.objects.filter(request_id=obj.request_id).order_by('-created_at').first()
        if payment:
            card['payment'] = {
                'id': payment.id,
                'code': payment.payment_code,
                'amount': payment.amount,
                'method': payment.method,
                'status': payment.status,
                'paid_at': timezone.localtime(payment.paid_at).strftime('%d %b %Y, %I:%M %p') if payment.paid_at else '',
            }
        else:
            card['payment'] = None
        return Response(card)


class MobilePriceResponseView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        seller, error = require_mobile_profile(request.user, 'vendor', 'Only the vendor can respond to a price.')
        if error is not None:
            return error
        obj = vendor_queryset(seller).filter(pk=pk).first()
        if obj is None:
            return Response({'detail': 'Request not found.'}, status=404)
        decision = (request.data.get('decision') or '').strip().lower()
        if decision not in ('accept', 'reject'):
            return Response({'detail': 'Decision must be accept or reject.'}, status=400)
        if obj.final_price is None and obj.workflow_status not in ('final_price_pending', 'price_revision', 'price_revision_requested', 'acceptance'):
            return Response({'detail': 'A final price is not ready yet.'}, status=400)
        now = timezone.now()
        if decision == 'accept':
            amount = obj.final_price if obj.final_price is not None else obj.quoted_price
            obj.seller_response = 'accepted'
            obj.responded_at = now
            obj.workflow_status = 'acceptance'
            obj.status = 'final_price_pending'
            obj.show_acceptance = True
            obj.save()
            if not Payment.objects.filter(request_id=obj.request_id).exists():
                Payment.objects.create(
                    payment_code=next_code('PAY-', Payment.objects.values_list('payment_code', flat=True), start=5001),
                    seller_name=obj.seller_name,
                    request_id=obj.request_id,
                    amount=amount or 0,
                    method='UPI',
                    status='pending',
                )
            log_action(
                action_type='price',
                title='Offer accepted',
                description=f'{obj.seller_name} accepted ₹{amount:,} for {obj.request_id}',
                request_id=obj.request_id,
                actor=obj.seller_name,
                color='#059669',
            )
        else:
            obj.seller_response = 'rejected'
            obj.responded_at = now
            obj.workflow_status = 'rejected'
            obj.save()
            log_action(
                action_type='price',
                title='Offer rejected',
                description=f'{obj.seller_name} rejected the offer for {obj.request_id}',
                request_id=obj.request_id,
                actor=obj.seller_name,
                color='#EF4444',
            )
        paid = paid_request_ids([obj.request_id])
        return Response(buyback_card(obj, paid))


class MobileAlertsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        role, profile = profile_for(request.user)
        if role == 'vendor' and profile is not None:
            ids = list(vendor_queryset(profile).values_list('request_id', flat=True)[:80])
            logs = ActivityLog.objects.filter(Q(request_id__in=ids) | Q(actor_name__iexact=profile.name)).order_by('-created_at')[:30]
        elif role == 'employee' and profile is not None:
            ids = list(employee_queryset(profile).values_list('request_id', flat=True)[:80])
            logs = ActivityLog.objects.filter(Q(request_id__in=ids) | Q(actor_name__iexact=profile.name)).order_by('-created_at')[:30]
        else:
            return Response({'detail': 'Mobile session required.'}, status=403)
        results = [
            {
                'id': row.id,
                'title': row.title,
                'body': row.description,
                'request_id': row.request_id,
                'color': row.color,
                'at': timezone.localtime(row.created_at).strftime('%d %b, %I:%M %p'),
            }
            for row in logs
        ]
        return Response({'count': len(results), 'results': results})


class MobileEmployeeHomeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        employee, error = require_mobile_profile(user, 'employee', 'Only field employees can open this workspace.')
        if error is not None:
            return error
        rows = list(employee_queryset(employee).order_by('-updated_at')[:40])
        pending = [
            row for row in rows
            if row.workflow_status not in ('verification_completed', 'completed', 'rejected')
            and row.status != 'completed'
        ]
        completed = [
            row for row in rows
            if row.workflow_status in ('verification_completed', 'completed') or row.status == 'completed'
        ]
        revisions = [row for row in rows if row.workflow_status in ('price_revision', 'price_revision_requested') or row.status == 'price_revision']
        paid = paid_request_ids([row.request_id for row in rows])
        return Response({
            'user': public_user(user, 'employee', employee),
            'stats': {
                'assigned': len(rows),
                'pending': len(pending),
                'completed': len(completed),
                'price_revision': len(revisions),
            },
            'results': [buyback_card(row, paid) for row in rows],
        })


class MobileVerificationView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        employee, error = require_mobile_profile(request.user, 'employee', 'Only field employees can submit verification.')
        if error is not None:
            return error
        obj = employee_queryset(employee).filter(pk=pk).first()
        if obj is None:
            return Response({'detail': 'This request is not assigned to you.'}, status=404)
        choice = (request.data.get('status') or '').strip().lower()
        message = (request.data.get('message') or '').strip()
        previous_workflow = obj.workflow_status
        now = timezone.now()
        if choice == 'verified':
            obj.workflow_status = 'verification_completed'
            obj.status = 'under_admin_review'
            obj.assignment_status = 'Verified'
            obj.show_verification = True
            obj.verified_by = employee.name
            obj.defect_notes = message
            if not obj.verified_specs and obj.claimed_specs:
                obj.verified_specs = dict(obj.claimed_specs)
        elif choice == 'needs_revision':
            obj.workflow_status = 'price_revision'
            obj.status = 'price_revision'
            obj.assignment_status = 'Needs Revision'
            obj.show_verification = True
            obj.verified_by = employee.name
            obj.defect_notes = message or 'Revision requested during physical verification.'
        elif choice == 'issue_found':
            if not message:
                return Response({'detail': 'Describe the issue before submitting.'}, status=400)
            obj.workflow_status = 'verification_pending'
            obj.status = 'verification_pending'
            obj.assignment_status = 'Issue Found'
            obj.show_verification = True
            obj.verified_by = employee.name
            obj.defect_notes = message
        else:
            return Response({'detail': 'Choose Verified, Needs Revision, or Issue Found.'}, status=400)
        obj.assigned_employee = employee
        obj.assigned_name = employee.name
        obj.updated_at = now
        obj.save()
        if choice == 'verified' and previous_workflow != 'verification_completed':
            updates = ['completed_tasks']
            employee.completed_tasks += 1
            if employee.pending_tasks:
                employee.pending_tasks -= 1
                updates.append('pending_tasks')
            still_assigned = BuybackRequest.objects.filter(assigned_employee_id=employee.id).exclude(
                status='completed',
            ).exclude(workflow_status__in=['completed', 'rejected', 'verification_completed']).exists()
            if not still_assigned and employee.availability != 'available':
                employee.availability = 'available'
                updates.append('availability')
            employee.save(update_fields=updates)
        log_action(
            action_type='verify',
            title='Verification updated',
            description=f'{employee.name} marked {obj.request_id} as {obj.assignment_status}',
            request_id=obj.request_id,
            actor=employee.name,
            color='#059669' if choice == 'verified' else '#F25C19',
        )
        paid = paid_request_ids([obj.request_id])
        return Response(buyback_card(obj, paid))


def attach_employee_login(employee, username, password):
    username = (username or '').strip()
    password = password or ''
    if employee.user_id:
        account = employee.user
        if username and username.lower() != account.username.lower():
            if AdminUser.objects.filter(username__iexact=username).exclude(pk=account.pk).exists():
                raise ValueError('That username is already in use.')
            account.username = username
        if password:
            password_error = check_password_length(password)
            if password_error:
                raise ValueError(password_error)
            account.set_password(password)
        first, last = split_name(employee.name)
        account.first_name = first
        account.last_name = last
        account.email = employee.email or account.email
        account.phone = employee.phone or ''
        account.role = employee.role or 'Field Executive'
        account.account_type = 'employee'
        account.avatar_initials = initials_of(employee.name)
        account.is_staff = False
        account.save()
        return account
    if not username and not password:
        return None
    if not username or not password:
        raise ValueError('Enter both a username and a password to enable mobile login.')
    password_error = check_password_length(password)
    if password_error:
        raise ValueError(password_error)
    if AdminUser.objects.filter(username__iexact=username).exists():
        raise ValueError('That username is already in use.')
    account = create_portal_user(
        username=username,
        password=password,
        name=employee.name,
        email=employee.email,
        phone=employee.phone,
        account_type='employee',
        role_label=employee.role or 'Field Executive',
    )
    employee.user = account
    employee.save(update_fields=['user'])
    return account
