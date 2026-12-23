import csv
import os
import secrets
from datetime import datetime, timedelta

from django.conf import settings
from django.contrib.auth import authenticate
from django.db.models import Q, Sum
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from .models import (
    ActivityLog,
    AdminUser,
    BuybackRequest,
    CompanyProfile,
    Employee,
    InventoryItem,
    MonthlyPurchaseStat,
    Notification,
    PasswordResetToken,
    Payment,
    Seller,
)
from .serializers import (
    ActivitySerializer,
    BuybackSerializer,
    CompanySerializer,
    EmployeeSerializer,
    InventorySerializer,
    NotificationSerializer,
    PaymentSerializer,
    SellerSerializer,
    UserSerializer,
)
from .services import (
    actor_name,
    dashboard_kpis,
    log_action,
    paginate,
    parse_non_negative_int,
    purchase_trend,
    status_distribution,
)

WORKFLOW_LABELS = dict(BuybackRequest.WORKFLOW_CHOICES)


class HealthView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        from django.conf import settings

        brevo = bool((getattr(settings, 'BREVO_API_KEY', '') or '').strip())
        resend = bool((getattr(settings, 'RESEND_API_KEY', '') or '').strip())
        smtp_host = bool((getattr(settings, 'EMAIL_HOST', '') or '').strip())
        if brevo:
            otp_delivery = 'brevo'
        elif resend:
            otp_delivery = 'resend'
        elif smtp_host:
            otp_delivery = 'smtp'
        else:
            otp_delivery = 'unconfigured'
        return Response({'status': 'ok', 'otp_delivery': otp_delivery})


def initials_of(name):
    parts = [p for p in (name or '').split() if p]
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
    return f'{prefix}{number:0{width}d}' if prefix.endswith('-') else f'{prefix}-{number:0{width}d}'


class LoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        username = (request.data.get('username') or '').strip()
        password = request.data.get('password') or ''
        user = authenticate(username=username, password=password)
        if user is None or not user.is_active:
            return Response({'detail': 'Invalid username or password.'}, status=status.HTTP_401_UNAUTHORIZED)
        if getattr(user, 'account_type', 'administrator') != 'administrator':
            return Response({'detail': 'Use the Vetri Buyback mobile app to sign in with this account.'}, status=status.HTTP_401_UNAUTHORIZED)
        refresh = RefreshToken.for_user(user)
        return Response({
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'user': UserSerializer(user).data,
        })


class ForgotPasswordView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        if not settings.DEBUG:
            return Response(
                {'detail': 'Direct password reset tokens are disabled when DEBUG is off. Contact an administrator.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        username = (request.data.get('username') or request.data.get('identifier') or '').strip()
        user = AdminUser.objects.filter(username__iexact=username).first()
        if user is None and '@' in username:
            user = AdminUser.objects.filter(email__iexact=username).first()
        if user is None:
            from .mobile import find_employee_user, find_vendor_user
            user = find_vendor_user(username) or find_employee_user(username)
        if user is None:
            return Response({'detail': 'No account matches those details.'}, status=status.HTTP_404_NOT_FOUND)
        token = secrets.token_urlsafe(24)
        PasswordResetToken.objects.create(
            user=user,
            token=token,
            expires_at=timezone.now() + timedelta(minutes=20),
        )
        return Response({
            'detail': 'Reset token issued. Set a new password to finish.',
            'reset_token': token,
            'username': user.username,
        })


class ResetPasswordView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        username = (request.data.get('username') or '').strip()
        token = (request.data.get('reset_token') or '').strip()
        new_password = request.data.get('new_password') or ''
        if len(new_password) < 6:
            return Response({'detail': 'Password must be at least 6 characters.'}, status=400)
        row = PasswordResetToken.objects.filter(token=token, used=False, user__username__iexact=username).first()
        if row is None or row.expires_at < timezone.now():
            return Response({'detail': 'Reset token is invalid or expired.'}, status=400)
        row.user.set_password(new_password)
        row.user.save()
        row.used = True
        row.save(update_fields=['used'])
        return Response({'detail': 'Password updated. You can sign in with the new password.'})


class MeView(APIView):
    def get(self, request):
        return Response(UserSerializer(request.user).data)


class DashboardSummaryView(APIView):
    def get(self, request):
        period = request.query_params.get('period', '6m')
        distribution, _total = status_distribution()
        recent = BuybackRequest.objects.filter(show_on_dashboard=True).order_by('-created_at')[:6]
        activity = ActivityLog.objects.all()[:6]
        return Response({
            'kpis': dashboard_kpis(),
            'status_distribution': distribution,
            'trend': purchase_trend(period),
            'recent_requests': BuybackSerializer(recent, many=True).data,
            'activity': ActivitySerializer(activity, many=True).data,
        })


class ActivityListView(APIView):
    def get(self, request):
        qs = ActivityLog.objects.all()
        rows, total, page, size = paginate(qs, request, 20)
        return Response({
            'count': total,
            'page': page,
            'page_size': size,
            'results': ActivitySerializer(rows, many=True).data,
        })


class BuybackListCreateView(APIView):
    def get(self, request):
        tab = request.query_params.get('tab', 'all')
        scope = request.query_params.get('scope', 'queue')
        qs = BuybackRequest.objects.all()
        stage_tabs = {
            'employee_assigned': ('show_assignment', 'assignment_sort', 'scheduled_at', 'assignment_status'),
            'verification': ('show_verification', 'verification_sort', 'scheduled_at', 'assignment_status'),
            'acceptance': ('show_acceptance', 'acceptance_sort', 'shared_at', 'seller_response'),
        }
        if scope != 'all':
            if tab == 'admin_review':
                qs = qs.filter(in_admin_review=True).order_by('admin_sort', '-created_at')
                date_field = 'created_at'
            elif tab in stage_tabs:
                flag, sort_field, date_field, _status_field = stage_tabs[tab]
                qs = qs.filter(**{flag: True}).order_by(sort_field, 'request_id')
            else:
                date_field = 'created_at'
                qs = qs.filter(in_buyback_queue=True)
                workflow_map = {
                    'price_revision': ['price_revision', 'price_revision_requested'],
                    'completed': ['completed'],
                }
                if tab in workflow_map:
                    qs = qs.filter(workflow_status__in=workflow_map[tab])
                qs = qs.order_by('-created_at')
        else:
            date_field = 'created_at'
            qs = qs.order_by('-created_at')

        search = (request.query_params.get('search') or '').strip()
        if search:
            qs = qs.filter(
                Q(request_id__icontains=search)
                | Q(lead_id__icontains=search)
                | Q(seller_name__icontains=search)
                | Q(laptop_model__icontains=search)
                | Q(task_id__icontains=search)
                | Q(assigned_name__icontains=search)
                | Q(verification_lead_id__icontains=search)
                | Q(acceptance_lead_id__icontains=search)
                | Q(display_model__icontains=search)
            )
        status_filter = (request.query_params.get('status') or '').strip()
        if status_filter and status_filter != 'all':
            if tab in stage_tabs:
                qs = qs.filter(**{stage_tabs[tab][3]: status_filter})
            else:
                qs = qs.filter(Q(workflow_status=status_filter) | Q(status=status_filter))
        qs = apply_dates(qs, request, field=date_field)
        rows, total, page, size = paginate(qs, request, 5)
        return Response({
            'count': total,
            'page': page,
            'page_size': size,
            'queue_count': BuybackRequest.objects.filter(in_buyback_queue=True).count(),
            'admin_review_count': BuybackRequest.objects.filter(in_admin_review=True).count(),
            'assignment_count': BuybackRequest.objects.filter(show_assignment=True).count(),
            'verification_count': BuybackRequest.objects.filter(show_verification=True).count(),
            'acceptance_count': BuybackRequest.objects.filter(show_acceptance=True).count(),
            'results': BuybackSerializer(rows, many=True).data,
        })

    def post(self, request):
        data = request.data
        seller_name = (data.get('seller_name') or '').strip()
        laptop_model = (data.get('laptop_model') or '').strip()
        if not seller_name or not laptop_model:
            return Response({'detail': 'Seller name and laptop model are required.'}, status=400)
        year = timezone.now().year
        request_id = next_code(
            f'BR-{year}-',
            BuybackRequest.objects.filter(request_id__startswith=f'BR-{year}-').values_list('request_id', flat=True),
        )
        status_key = data.get('status') or 'new'
        if status_key not in dict(BuybackRequest.STATUS_CHOICES):
            status_key = 'new'
        seller_email = (data.get('seller_email') or '').strip()
        seller_phone = (data.get('seller_phone') or '').strip()
        seller = _match_seller(data.get('seller'), seller_email, seller_phone, seller_name)
        obj = BuybackRequest.objects.create(
            request_id=request_id,
            lead_id=data.get('lead_id') or f'LD-{secrets.randbelow(90000) + 10000}',
            seller=seller,
            seller_name=seller_name,
            seller_initials=initials_of(seller_name),
            seller_color=seller.avatar_color if seller else '#F25C19',
            seller_phone=seller_phone,
            seller_email=seller_email,
            laptop_brand=data.get('laptop_brand') or '',
            laptop_model=laptop_model,
            specs=data.get('specs') or '',
            spec_chips=data.get('spec_chips') or data.get('specs') or '',
            quoted_price=parse_non_negative_int(data.get('quoted_price'), 'Quoted price'),
            status=status_key,
            workflow_status=data.get('workflow_status') or status_key,
            in_buyback_queue=True,
            show_on_dashboard=True,
            pending_approval=status_key in ('new', 'under_admin_review'),
            in_admin_review=status_key == 'under_admin_review',
            acquisition_channel='Website Buyback Portal',
            grade='Good',
        )
        if seller is not None:
            seller.total_buyback_requests = (seller.total_buyback_requests or 0) + 1
            if obj.status != 'completed' and obj.workflow_status not in ('completed', 'rejected'):
                seller.active_requests = (seller.active_requests or 0) + 1
                seller.latest_request_status = 'active'
            seller.last_activity = timezone.now()
            seller.save(update_fields=['total_buyback_requests', 'active_requests', 'latest_request_status', 'last_activity'])
        log_action(
            action_type='create',
            title='New buyback request received',
            description=f'{obj.request_id} opened for {obj.seller_name}',
            request_id=obj.request_id,
            actor=actor_name(request.user),
            color='#EF4444',
        )
        return Response(BuybackSerializer(obj).data, status=201)


class BuybackDetailView(APIView):
    def get(self, request, pk):
        obj = BuybackRequest.objects.filter(pk=pk).first()
        if obj is None:
            return Response({'detail': 'Request not found.'}, status=404)
        return Response(BuybackSerializer(obj).data)

    def patch(self, request, pk):
        obj = BuybackRequest.objects.filter(pk=pk).first()
        if obj is None:
            return Response({'detail': 'Request not found.'}, status=404)
        previous_status = obj.status
        previous_workflow = obj.workflow_status
        previous_final = obj.final_price
        previous_quoted = obj.quoted_price
        previous_employee = obj.assigned_employee_id
        previous_assignment = obj.assignment_status
        previous_response = obj.seller_response
        previous_handover = obj.handover_scheduled
        if 'assigned_employee' in request.data and request.data.get('assigned_employee') not in (None, ''):
            try:
                new_employee_id = int(request.data.get('assigned_employee'))
            except (TypeError, ValueError):
                return Response({'detail': 'Select an available employee.'}, status=400)
            if new_employee_id != previous_employee:
                chosen = Employee.objects.filter(pk=new_employee_id).first()
                if chosen is None:
                    return Response({'detail': 'Employee not found.'}, status=400)
                if chosen.availability != 'available':
                    return Response(
                        {'detail': f'{chosen.name} is not available. Choose an available employee.'},
                        status=400,
                    )
        serializer = BuybackSerializer(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        obj.refresh_from_db()
        actor = actor_name(request.user)

        if obj.assigned_employee_id and obj.assigned_employee_id != previous_employee:
            employee = obj.assigned_employee
            obj.assigned_name = employee.name
            if obj.workflow_status == previous_workflow and obj.workflow_status in ('new', 'under_admin_review', 'pending_review'):
                obj.workflow_status = 'employee_assigned'
            obj.save(update_fields=['assigned_name', 'workflow_status', 'updated_at'])
            employee.assigned_tasks += 1
            employee.pending_tasks += 1
            employee.availability = 'busy'
            employee.save(update_fields=['assigned_tasks', 'pending_tasks', 'availability'])
            if previous_employee:
                old = Employee.objects.filter(pk=previous_employee).first()
                if old:
                    old_updates = []
                    if old.assigned_tasks:
                        old.assigned_tasks -= 1
                        old_updates.append('assigned_tasks')
                    if (
                        old.pending_tasks
                        and previous_status != 'completed'
                        and previous_workflow not in ('verification_completed', 'completed', 'rejected')
                    ):
                        old.pending_tasks -= 1
                        old_updates.append('pending_tasks')
                    still_assigned = BuybackRequest.objects.filter(assigned_employee_id=old.id).exclude(
                        status='completed',
                    ).exclude(workflow_status__in=['completed', 'rejected']).exists()
                    if not still_assigned:
                        old.availability = 'available'
                        old_updates.append('availability')
                    if old_updates:
                        old.save(update_fields=old_updates)
            log_action(
                action_type='assign',
                title='Employee assigned',
                description=f'{employee.name} assigned to {obj.request_id}',
                request_id=obj.request_id,
                actor=actor,
                color='#0284C7',
            )

        if obj.status != previous_status:
            if obj.status != 'under_admin_review':
                obj.pending_approval = obj.status == 'new' and obj.pending_approval
            else:
                obj.pending_approval = True
            if obj.status == 'completed':
                obj.pending_approval = False
                obj.workflow_status = 'completed'
                obj.in_admin_review = False
            obj.save(update_fields=['pending_approval', 'workflow_status', 'in_admin_review', 'updated_at'])
            log_action(
                action_type='status',
                title='Request status updated',
                description=f'{obj.request_id} moved to {obj.get_status_display()}',
                request_id=obj.request_id,
                actor=actor,
                color='#F25C19',
            )

        if obj.workflow_status != previous_workflow:
            if obj.workflow_status in ('employee_assigned', 'rejected', 'completed'):
                obj.in_admin_review = False
                if obj.workflow_status == 'rejected':
                    obj.pending_approval = False
                obj.save(update_fields=['in_admin_review', 'pending_approval', 'updated_at'])
            if obj.status == previous_status:
                label = WORKFLOW_LABELS.get(obj.workflow_status, obj.workflow_status)
                log_action(
                    action_type='status',
                    title='Request status updated',
                    description=f'{obj.request_id} is now {label}',
                    request_id=obj.request_id,
                    actor=actor,
                    color='#F97316',
                )

        if obj.assignment_status != previous_assignment and obj.assignment_status:
            log_action(
                action_type='assign',
                title='Assignment updated',
                description=f'{obj.request_id} is now {obj.assignment_status.replace("_", " ")}',
                request_id=obj.request_id,
                actor=actor,
                color='#0284C7',
            )
        if obj.seller_response != previous_response and obj.seller_response:
            if obj.seller_response in ('accepted', 'rejected') and obj.responded_at is None:
                obj.responded_at = timezone.now()
                obj.save(update_fields=['responded_at'])
            if obj.seller_response == 'accepted':
                _ensure_payment_for_buyback(obj)
            log_action(
                action_type='status',
                title='Seller response updated',
                description=f'{obj.seller_name} {obj.seller_response} the offer on {obj.request_id}',
                request_id=obj.request_id,
                actor=actor,
                color='#059669' if obj.seller_response == 'accepted' else '#EF4444',
            )
        if obj.handover_scheduled and not previous_handover:
            log_action(
                action_type='assign',
                title='Handover scheduled',
                description=f'Pickup scheduled for {obj.request_id}',
                request_id=obj.request_id,
                actor=actor,
                color='#F25C19',
            )
        if obj.final_price != previous_final or obj.quoted_price != previous_quoted:
            price = obj.final_price if obj.final_price is not None else obj.quoted_price
            if obj.final_price is not None and obj.final_price != previous_final and obj.status != 'completed' and obj.workflow_status not in ('completed', 'rejected'):
                obj.show_acceptance = True
                obj.shared_at = obj.shared_at or timezone.now()
                obj.offer_price = obj.offer_price or obj.final_price
                obj.seller_response = obj.seller_response or 'pending'
                if obj.workflow_status != 'acceptance':
                    obj.workflow_status = 'final_price_pending'
                    obj.status = 'final_price_pending'
                    obj.in_admin_review = False
                obj.save(update_fields=['show_acceptance', 'shared_at', 'offer_price', 'seller_response', 'workflow_status', 'status', 'in_admin_review', 'updated_at'])
            log_action(
                action_type='price',
                title='Price revised',
                description=f'{obj.request_id} price set to ₹{price:,}',
                request_id=obj.request_id,
                actor=actor,
                color='#65A30D',
            )

        was_closed = previous_status == 'completed' or previous_workflow in ('completed', 'rejected')
        is_completed = obj.status == 'completed' or obj.workflow_status == 'completed'
        is_rejected = obj.workflow_status == 'rejected'
        if not was_closed and (is_completed or is_rejected):
            _sync_closed_request(obj, previous_workflow, is_completed)

        obj.refresh_from_db()
        return Response(BuybackSerializer(obj).data)

    def delete(self, request, pk):
        obj = BuybackRequest.objects.filter(pk=pk).first()
        if obj is None:
            return Response({'detail': 'Request not found.'}, status=404)
        request_id = obj.request_id
        seller_name = obj.seller_name
        was_open = obj.status != 'completed' and obj.workflow_status not in ('completed', 'rejected')
        employee = obj.assigned_employee
        seller = obj.seller
        obj.delete()
        if was_open and employee is not None:
            updates = []
            if employee.assigned_tasks:
                employee.assigned_tasks -= 1
                updates.append('assigned_tasks')
            if employee.pending_tasks and obj.workflow_status != 'verification_completed':
                employee.pending_tasks -= 1
                updates.append('pending_tasks')
            still_assigned = BuybackRequest.objects.filter(assigned_employee_id=employee.id).exclude(
                status='completed',
            ).exclude(workflow_status__in=['completed', 'rejected']).exists()
            if not still_assigned and employee.availability != 'available':
                employee.availability = 'available'
                updates.append('availability')
            if updates:
                employee.save(update_fields=updates)
        if was_open and seller is not None and seller.active_requests:
            seller.active_requests -= 1
            seller.save(update_fields=['active_requests'])
        log_action(
            action_type='delete',
            title='Buyback request deleted',
            description=f'{request_id} for {seller_name} was removed',
            request_id=request_id,
            actor=actor_name(request.user),
            color='#EF4444',
        )
        return Response(status=204)


class EmployeeListCreateView(APIView):
    def get(self, request):
        qs = Employee.objects.select_related('user').all()
        search = (request.query_params.get('search') or '').strip()
        if search:
            qs = qs.filter(
                Q(name__icontains=search) | Q(employee_code__icontains=search) | Q(email__icontains=search) | Q(phone__icontains=search)
            )
        availability = request.query_params.get('availability')
        if availability and availability != 'all':
            qs = qs.filter(availability=availability)
        rows, total, page, size = paginate(qs, request, 8)
        return Response({
            'count': total,
            'page': page,
            'page_size': size,
            'results': EmployeeSerializer(rows, many=True).data,
        })

    def post(self, request):
        name = (request.data.get('name') or '').strip()
        if not name:
            return Response({'detail': 'Employee name is required.'}, status=400)
        code = next_code('EMP-', Employee.objects.values_list('employee_code', flat=True))
        serializer = EmployeeSerializer(data={
            'employee_code': code,
            'name': name,
            'role': request.data.get('role') or 'Field Executive',
            'email': request.data.get('email') or '',
            'phone': request.data.get('phone') or '',
            'availability': request.data.get('availability') or 'available',
            'verification_status': 'Verified',
            'avatar_color': request.data.get('avatar_color') or '#F25C19',
            'assigned_tasks': 0,
            'pending_tasks': 0,
            'completed_tasks': 0,
        })
        serializer.is_valid(raise_exception=True)
        employee = serializer.save()
        try:
            from .mobile import attach_employee_login
            attach_employee_login(employee, request.data.get('username'), request.data.get('password'))
        except ValueError as exc:
            employee.delete()
            return Response({'detail': str(exc)}, status=400)
        employee = Employee.objects.select_related('user').get(pk=employee.pk)
        return Response(EmployeeSerializer(employee).data, status=201)


class EmployeeDetailView(APIView):
    def patch(self, request, pk):
        obj = Employee.objects.select_related('user').filter(pk=pk).first()
        if obj is None:
            return Response({'detail': 'Employee not found.'}, status=404)
        serializer = EmployeeSerializer(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        try:
            from .mobile import attach_employee_login
            attach_employee_login(obj, request.data.get('username'), request.data.get('password'))
        except ValueError as exc:
            return Response({'detail': str(exc)}, status=400)
        obj = Employee.objects.select_related('user').get(pk=obj.pk)
        return Response(EmployeeSerializer(obj).data)

    def delete(self, request, pk):
        obj = Employee.objects.select_related('user').filter(pk=pk).first()
        if obj is None:
            return Response({'detail': 'Employee not found.'}, status=404)
        account = obj.user if obj.user_id and obj.user.account_type == 'employee' else None
        obj.delete()
        if account is not None:
            account.delete()
        return Response(status=204)


class SellerListCreateView(APIView):
    def get(self, request):
        qs = Seller.objects.filter(listed=True)
        search = (request.query_params.get('search') or '').strip()
        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(reference_id__icontains=search)
                | Q(email__icontains=search)
                | Q(phone__icontains=search)
            )
        kyc = request.query_params.get('kyc')
        if kyc and kyc != 'all':
            qs = qs.filter(kyc_status=kyc)
        qs = apply_dates(qs, request, field='last_activity')
        rows, total, page, size = paginate(qs, request, 6)
        return Response({
            'count': total,
            'page': page,
            'page_size': size,
            'results': SellerSerializer(rows, many=True).data,
        })

    def post(self, request):
        name = (request.data.get('name') or '').strip()
        if not name:
            return Response({'detail': 'Seller name is required.'}, status=400)
        ref = next_code('LAP-', Seller.objects.values_list('reference_id', flat=True), start=1)
        payload = {
            'name': name,
            'initials': initials_of(name),
            'avatar_color': request.data.get('avatar_color') or '#F25C19',
            'email': request.data.get('email') or '',
            'phone': request.data.get('phone') or '',
            'address': request.data.get('address') or '',
            'city': request.data.get('city') or '',
            'reference_id': ref,
            'kyc_status': request.data.get('kyc_status') or 'pending',
            'latest_request_status': 'active',
            'listed': True,
        }
        serializer = SellerSerializer(data=payload)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=201)


class SellerDetailView(APIView):
    def get(self, request, pk):
        obj = Seller.objects.filter(pk=pk).first()
        if obj is None:
            return Response({'detail': 'Seller not found.'}, status=404)
        data = SellerSerializer(obj).data
        related = BuybackRequest.objects.filter(Q(seller=obj) | Q(seller_name=obj.name)).order_by('-created_at')[:8]
        data['buybacks'] = BuybackSerializer(related, many=True).data
        return Response(data)

    def patch(self, request, pk):
        obj = Seller.objects.filter(pk=pk).first()
        if obj is None:
            return Response({'detail': 'Seller not found.'}, status=404)
        previous_kyc = obj.kyc_status
        serializer = SellerSerializer(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        if obj.kyc_status != previous_kyc:
            mapped_kyc = 'verified' if obj.kyc_status == 'approved' else obj.kyc_status
            BuybackRequest.objects.filter(seller=obj).exclude(status='completed').update(kyc_status=mapped_kyc)
        return Response(serializer.data)

    def delete(self, request, pk):
        obj = Seller.objects.select_related('user').filter(pk=pk).first()
        if obj is None:
            return Response({'detail': 'Seller not found.'}, status=404)
        account = obj.user if obj.user_id and obj.user.account_type == 'vendor' else None
        obj.delete()
        if account is not None:
            account.delete()
        return Response(status=204)


class PaymentListCreateView(APIView):
    def get(self, request):
        qs = Payment.objects.all()
        search = (request.query_params.get('search') or '').strip()
        if search:
            qs = qs.filter(Q(payment_code__icontains=search) | Q(seller_name__icontains=search) | Q(request_id__icontains=search))
        pay_status = request.query_params.get('status')
        if pay_status and pay_status != 'all':
            qs = qs.filter(status=pay_status)
        rows, total, page, size = paginate(qs, request, 8)
        summary = {
            'pending': Payment.objects.filter(status='pending').count(),
            'paid': Payment.objects.filter(status='paid').count(),
            'failed': Payment.objects.filter(status='failed').count(),
            'pending_amount': Payment.objects.filter(status='pending').aggregate(s=Sum('amount'))['s'] or 0,
            'paid_amount': Payment.objects.filter(status='paid').aggregate(s=Sum('amount'))['s'] or 0,
        }
        return Response({
            'count': total,
            'page': page,
            'page_size': size,
            'summary': summary,
            'results': PaymentSerializer(rows, many=True).data,
        })

    def post(self, request):
        seller_name = (request.data.get('seller_name') or '').strip()
        if not seller_name:
            return Response({'detail': 'Seller name is required.'}, status=400)
        code = next_code('PAY-', Payment.objects.values_list('payment_code', flat=True), start=5001)
        amount = parse_non_negative_int(request.data.get('amount'), 'Payment amount')
        obj = Payment.objects.create(
            payment_code=code,
            seller_name=seller_name,
            request_id=request.data.get('request_id') or '',
            amount=amount,
            method=request.data.get('method') or 'NEFT',
            status=request.data.get('status') or 'pending',
        )
        return Response(PaymentSerializer(obj).data, status=201)


class PaymentDetailView(APIView):
    def patch(self, request, pk):
        obj = Payment.objects.filter(pk=pk).first()
        if obj is None:
            return Response({'detail': 'Payment not found.'}, status=404)
        previous = obj.status
        serializer = PaymentSerializer(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        if obj.status == 'paid' and previous != 'paid':
            obj.paid_at = timezone.now()
            obj.save(update_fields=['paid_at'])
            if obj.request_id:
                req = BuybackRequest.objects.filter(request_id=obj.request_id).first()
                if req is not None and req.status != 'completed' and req.workflow_status not in ('completed', 'rejected'):
                    previous_wf = req.workflow_status
                    req.status = 'completed'
                    req.workflow_status = 'completed'
                    req.in_admin_review = False
                    req.pending_approval = False
                    req.save(update_fields=['status', 'workflow_status', 'in_admin_review', 'pending_approval', 'updated_at'])
                    _sync_closed_request(req, previous_wf, is_completed=True)
            log_action(
                action_type='payment',
                title='Payment released',
                description=f'{obj.payment_code} of ₹{obj.amount:,} marked paid',
                request_id=obj.request_id,
                actor=actor_name(request.user),
                color='#059669',
            )
        return Response(PaymentSerializer(obj).data)

    def delete(self, request, pk):
        obj = Payment.objects.filter(pk=pk).first()
        if obj is None:
            return Response({'detail': 'Payment not found.'}, status=404)
        obj.delete()
        return Response(status=204)


class InventoryListCreateView(APIView):
    def get(self, request):
        qs = InventoryItem.objects.all()
        search = (request.query_params.get('search') or '').strip()
        if search:
            qs = qs.filter(
                Q(asset_id__icontains=search) | Q(model__icontains=search) | Q(brand__icontains=search) | Q(seller_name__icontains=search)
            )
        item_status = request.query_params.get('status')
        if item_status and item_status != 'all':
            qs = qs.filter(status=item_status)
        rows, total, page, size = paginate(qs, request, 5)
        week_ago = timezone.now() - timedelta(days=7)
        summary = {
            'total_units': InventoryItem.objects.count(),
            'purchased_received': InventoryItem.objects.filter(status='purchased_received').count(),
            'refurbished': InventoryItem.objects.filter(status='refurbished').count(),
            'vault_value': InventoryItem.objects.aggregate(s=Sum('price'))['s'] or 0,
            'units_this_week': InventoryItem.objects.filter(intake_at__gte=week_ago).count(),
            'yield_percent': dashboard_kpis()['inventory_yield'],
        }
        return Response({
            'count': total,
            'page': page,
            'page_size': size,
            'summary': summary,
            'results': InventorySerializer(rows, many=True).data,
        })

    def post(self, request):
        brand = (request.data.get('brand') or '').strip()
        model = (request.data.get('model') or '').strip()
        if not brand or not model:
            return Response({'detail': 'Brand and model are required.'}, status=400)
        asset_id = next_code(
            'AST-2026-',
            InventoryItem.objects.values_list('asset_id', flat=True),
            start=843,
        )
        price = parse_non_negative_int(request.data.get('price'), 'Price')
        obj = InventoryItem.objects.create(
            asset_id=asset_id,
            brand=brand,
            brand_short=(request.data.get('brand_short') or brand[:4]).upper(),
            model=model,
            specs=request.data.get('specs') or '',
            price=price,
            seller_name=request.data.get('seller_name') or '',
            seller_phone=request.data.get('seller_phone') or '',
            seller_ref=request.data.get('seller_ref') or '',
            status='purchased_received',
            processor=request.data.get('processor') or '',
            ram=request.data.get('ram') or '',
            storage=request.data.get('storage') or '',
            buyback_ref=request.data.get('buyback_ref') or '',
            inspection={'cosmetic': 'Pending', 'functional': 'Pending', 'battery': 'Pending', 'ports': 'Pending'},
            timeline=[{'label': 'Manual inward', 'at': timezone.localtime().strftime('%d %b %Y, %I:%M %p')}],
            payment_info={'seller': request.data.get('seller_name') or '', 'amount': price, 'kyc': 'Pending'},
        )
        return Response(InventorySerializer(obj).data, status=201)


class InventoryDetailView(APIView):
    def get(self, request, pk):
        obj = InventoryItem.objects.filter(pk=pk).first()
        if obj is None:
            return Response({'detail': 'Asset not found.'}, status=404)
        return Response(InventorySerializer(obj).data)

    def patch(self, request, pk):
        obj = InventoryItem.objects.filter(pk=pk).first()
        if obj is None:
            return Response({'detail': 'Asset not found.'}, status=404)
        serializer = InventorySerializer(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, pk):
        obj = InventoryItem.objects.filter(pk=pk).first()
        if obj is None:
            return Response({'detail': 'Asset not found.'}, status=404)
        obj.delete()
        return Response(status=204)


class InventoryExportView(APIView):
    def get(self, request):
        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = 'attachment; filename="lappify-inventory.csv"'
        writer = csv.writer(response)
        writer.writerow(['Asset ID', 'Brand', 'Model', 'Specs', 'Date', 'Seller', 'Seller Ref', 'Price', 'Status'])
        for item in InventoryItem.objects.all().order_by('-asset_id'):
            writer.writerow([
                item.asset_id, item.brand, item.model, item.specs,
                timezone.localtime(item.intake_at).strftime('%d %b %Y'),
                item.seller_name, item.seller_ref, item.price, item.status,
            ])
        return response


class NotificationListView(APIView):
    def get(self, request):
        qs = Notification.objects.all()
        return Response({
            'unread': qs.filter(is_read=False).count(),
            'results': NotificationSerializer(qs[:12], many=True).data,
        })

    def post(self, request):
        Notification.objects.filter(is_read=False).update(is_read=True)
        return Response({'unread': 0})


class NotificationReadView(APIView):
    def post(self, request, pk):
        Notification.objects.filter(pk=pk).update(is_read=True)
        return Response({'unread': Notification.objects.filter(is_read=False).count()})


class CompanyView(APIView):
    def get(self, request):
        profile = CompanyProfile.objects.first()
        if profile is None:
            profile = CompanyProfile.objects.create()
        return Response(CompanySerializer(profile, context={'request': request}).data)

    def patch(self, request):
        profile = CompanyProfile.objects.first() or CompanyProfile.objects.create()
        serializer = CompanySerializer(profile, data=request.data, partial=True, context={'request': request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


ALLOWED_LOGO_EXTENSIONS = {'.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'}
MAX_LOGO_SIZE_BYTES = 5 * 1024 * 1024


class CompanyLogoView(APIView):
    def post(self, request):
        profile = CompanyProfile.objects.first() or CompanyProfile.objects.create()
        upload = request.FILES.get('logo')
        if upload is None:
            return Response({'detail': 'Choose a logo file.'}, status=400)
        ext = os.path.splitext(upload.name or '')[1].lower()
        if ext not in ALLOWED_LOGO_EXTENSIONS:
            return Response({'detail': 'Logo must be a PNG, JPG, WEBP, GIF, or SVG image.'}, status=400)
        if upload.size > MAX_LOGO_SIZE_BYTES:
            return Response({'detail': 'Logo file must be 5 MB or smaller.'}, status=400)
        profile.logo = upload
        profile.save(update_fields=['logo'])
        return Response(CompanySerializer(profile, context={'request': request}).data)


class ReportsSummaryView(APIView):
    def get(self, request):
        distribution, _total = status_distribution()
        employees = Employee.objects.order_by('-completed_tasks')[:5]
        payments = {
            'pending': Payment.objects.filter(status='pending').count(),
            'paid': Payment.objects.filter(status='paid').count(),
            'failed': Payment.objects.filter(status='failed').count(),
            'paid_amount': Payment.objects.filter(status='paid').aggregate(s=Sum('amount'))['s'] or 0,
            'pending_amount': Payment.objects.filter(status='pending').aggregate(s=Sum('amount'))['s'] or 0,
        }
        return Response({
            'kpis': dashboard_kpis(),
            'status_distribution': distribution,
            'trend': purchase_trend('12m'),
            'payments': payments,
            'top_employees': EmployeeSerializer(employees, many=True).data,
            'inventory': {
                'total': InventoryItem.objects.count(),
                'refurbished': InventoryItem.objects.filter(status='refurbished').count(),
                'value': InventoryItem.objects.aggregate(s=Sum('price'))['s'] or 0,
            },
        })


def apply_dates(qs, request, field='created_at'):
    start = parse_date(request.query_params.get('date_from'))
    end = parse_date(request.query_params.get('date_to'))
    if start:
        qs = qs.filter(**{f'{field}__date__gte': start})
    if end:
        qs = qs.filter(**{f'{field}__date__lte': end})
    return qs


def parse_date(value):
    if not value:
        return None
    try:
        return datetime.strptime(value, '%Y-%m-%d').date()
    except ValueError:
        return None


def _match_seller(seller_id, email, phone, name):
    if seller_id:
        found = Seller.objects.filter(pk=seller_id).first()
        if found is not None:
            return found
    if email:
        found = Seller.objects.filter(email__iexact=email).first()
        if found is not None:
            return found
    if phone:
        found = Seller.objects.filter(phone=phone).first()
        if found is not None:
            return found
    if name:
        return Seller.objects.filter(name__iexact=name).first()
    return None


def _ensure_payment_for_buyback(obj):
    if Payment.objects.filter(request_id=obj.request_id).exists():
        return
    amount = obj.final_price if obj.final_price is not None else (obj.offer_price or obj.quoted_price or 0)
    Payment.objects.create(
        payment_code=next_code('PAY-', Payment.objects.values_list('payment_code', flat=True), start=5001),
        seller_name=obj.seller_name,
        request_id=obj.request_id,
        amount=amount,
        method='UPI',
        status='pending',
    )


def _sync_closed_request(obj, previous_workflow, is_completed):
    if obj.assigned_employee_id:
        employee = obj.assigned_employee
        updates = []
        if employee.pending_tasks and previous_workflow != 'verification_completed':
            employee.pending_tasks -= 1
            updates.append('pending_tasks')
        if is_completed and previous_workflow != 'verification_completed':
            employee.completed_tasks += 1
            updates.append('completed_tasks')
        still_assigned = BuybackRequest.objects.filter(assigned_employee_id=employee.id).exclude(
            status='completed',
        ).exclude(workflow_status__in=['completed', 'rejected']).exists()
        if not still_assigned and employee.availability != 'available':
            employee.availability = 'available'
            updates.append('availability')
        if updates:
            employee.save(update_fields=updates)

    if obj.seller_id:
        seller = obj.seller
        if seller.active_requests:
            seller.active_requests -= 1
        seller.latest_request_status = 'completed' if is_completed else 'rejected'
        seller.last_activity = timezone.now()
        seller.save(update_fields=['active_requests', 'latest_request_status', 'last_activity'])

    if is_completed and not InventoryItem.objects.filter(buyback_ref=obj.request_id).exists():
        brand = (obj.laptop_brand or (obj.laptop_model.split()[0] if obj.laptop_model else '') or 'Laptop')[:40]
        price = obj.final_price if obj.final_price is not None else (obj.offer_price or obj.quoted_price or 0)
        year = timezone.localtime().year
        asset_id = next_code(f'AST-{year}-', InventoryItem.objects.values_list('asset_id', flat=True), start=1)
        InventoryItem.objects.create(
            asset_id=asset_id,
            brand=brand,
            brand_short=brand[:4].upper(),
            model=obj.laptop_model,
            specs=obj.spec_chips or obj.specs,
            price=price,
            seller_name=obj.seller_name,
            seller_phone=obj.seller_phone,
            seller_ref=obj.request_id,
            status='purchased_received',
            processor=obj.processor,
            ram=(obj.claimed_specs or {}).get('ram', ''),
            storage=(obj.claimed_specs or {}).get('storage', ''),
            color=(obj.claimed_specs or {}).get('color', ''),
            battery_health=obj.battery_health,
            grade=obj.grade or 'Good',
            condition_summary=obj.condition_summary,
            buyback_ref=obj.request_id,
            channel=obj.acquisition_channel or 'Website Buyback Portal',
            inspection={'cosmetic': obj.grade or 'Good', 'functional': 'Verified', 'battery': obj.battery_health or 'Good', 'ports': 'Pass'},
            timeline=[{'label': 'Buyback completed', 'at': timezone.localtime().strftime('%d %b %Y, %I:%M %p')}],
            payment_info={'seller': obj.seller_name, 'amount': price, 'kyc': obj.kyc_status},
        )
