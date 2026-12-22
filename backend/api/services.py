import calendar
from datetime import datetime

from django.db.models import Count, Q, Sum
from django.db.models.functions import Coalesce
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from .models import (
    ActivityLog,
    BuybackRequest,
    InventoryItem,
    KpiBaseline,
    MonthlyPurchaseStat,
    Notification,
    Payment,
)

STATUS_ORDER = [key for key, _label in BuybackRequest.STATUS_CHOICES]
STATUS_LABELS = dict(BuybackRequest.STATUS_CHOICES)


def actor_name(user):
    if not user or not getattr(user, 'is_authenticated', False):
        return 'Admin User'
    return user.get_full_name() or 'Admin User'


def log_action(*, action_type, title, description, request_id='', actor='Admin User', color='#F25C19'):
    ActivityLog.objects.create(
        action_type=action_type,
        title=title,
        description=description,
        request_id=request_id,
        actor_name=actor,
        color=color,
    )
    Notification.objects.create(title=title, body=description)


def trend(current, baseline):
    if not baseline:
        return 0
    return round((current - baseline) / baseline * 100, 1)


def _shift_month(year, month, delta):
    index = year * 12 + (month - 1) + delta
    return index // 12, index % 12 + 1


def _month_window(period):
    today = timezone.localdate()
    if period == 'year':
        return [(today.year, month) for month in range(1, 13)]
    count = 12 if period == '12m' else 6
    return [_shift_month(today.year, today.month, offset) for offset in range(-(count - 1), 1)]


def purchase_trend(period='6m'):
    """Return monthly purchase value series from MonthlyPurchaseStat or dynamically from BuybackRequest."""
    stats = MonthlyPurchaseStat.objects.all()
    if stats.exists():
        if period == 'year':
            latest_year = stats.order_by('-year').values_list('year', flat=True).first()
            stats = stats.filter(year=latest_year or timezone.now().year)
        elif period == '12m':
            stats = stats.order_by('sort_order')
        else:
            last_ids = list(stats.order_by('-sort_order').values_list('id', flat=True)[:6])
            stats = stats.filter(id__in=last_ids).order_by('sort_order')
        return [{'label': row.month_label, 'value': row.purchase_value_lakhs} for row in stats]

    months = _month_window(period)
    totals = {(year, month): 0 for year, month in months}
    rows = (
        BuybackRequest.objects.exclude(workflow_status='rejected')
        .values_list('created_at', 'final_price', 'quoted_price')
    )
    for created_at, final_price, quoted_price in rows:
        if not created_at:
            continue
        local_dt = timezone.localtime(created_at)
        key = (local_dt.year, local_dt.month)
        if key in totals:
            totals[key] += (final_price if final_price is not None else (quoted_price or 0))
    return [
        {
            'label': datetime(year, month, 1).strftime("%b '%y"),
            'value': round(totals[(year, month)] / 100000, 2),
        }
        for year, month in months
    ]


def status_distribution():
    grouped = {
        row['status']: row['c']
        for row in BuybackRequest.objects.values('status').annotate(c=Count('id'))
    }
    total_count = sum(grouped.get(key, 0) for key in STATUS_ORDER)
    rows = []
    running = 0
    for index, key in enumerate(STATUS_ORDER):
        count = grouped.get(key, 0)
        if total_count == 0:
            percent = 0.0
        elif index == len(STATUS_ORDER) - 1:
            percent = round(max(0.0, 100 - running), 1)
        else:
            percent = round(count / total_count * 100, 1)
            running += percent
        rows.append({
            'key': key,
            'label': STATUS_LABELS[key],
            'count': count,
            'percent': percent,
        })
    return rows, total_count


def _month_bounds(year, month):
    tz = timezone.get_current_timezone()
    start = timezone.make_aware(datetime(year, month, 1, 0, 0, 0), tz)
    last_day = calendar.monthrange(year, month)[1]
    end = timezone.make_aware(datetime(year, month, last_day, 23, 59, 59, 999999), tz)
    return start, end


def dashboard_kpis():
    total = BuybackRequest.objects.count()
    pending_approvals = (
        BuybackRequest.objects.filter(
            Q(status='under_admin_review') | Q(in_admin_review=True) | Q(status='new', pending_approval=True)
        )
        .exclude(workflow_status__in=('completed', 'rejected'))
        .exclude(status='completed')
        .count()
    )
    pending_payments = Payment.objects.filter(status='pending').count()
    purchase_value = (
        BuybackRequest.objects.exclude(workflow_status='rejected').aggregate(
            total=Sum(Coalesce('final_price', 'quoted_price'))
        )['total']
        or 0
    )

    base = KpiBaseline.objects.first()
    if base is not None:
        return {
            'total_requests': total,
            'total_trend': trend(total, base.total_requests),
            'pending_approvals': pending_approvals,
            'pending_trend': trend(pending_approvals, base.pending_approvals),
            'pending_payments': pending_payments,
            'payments_trend': trend(pending_payments, base.pending_payments),
            'purchase_value': purchase_value,
            'purchase_trend': trend(purchase_value, base.purchase_value),
            'inventory_yield': base.inventory_yield,
        }

    today = timezone.localdate()
    cur_start, cur_end = _month_bounds(today.year, today.month)
    prev_y, prev_m = _shift_month(today.year, today.month, -1)
    prev_start, prev_end = _month_bounds(prev_y, prev_m)

    cur_reqs = BuybackRequest.objects.filter(created_at__range=(cur_start, cur_end))
    prev_reqs = BuybackRequest.objects.filter(created_at__range=(prev_start, prev_end))
    cur_value = cur_reqs.exclude(workflow_status='rejected').aggregate(t=Sum(Coalesce('final_price', 'quoted_price')))['t'] or 0
    prev_value = prev_reqs.exclude(workflow_status='rejected').aggregate(t=Sum(Coalesce('final_price', 'quoted_price')))['t'] or 0
    cur_pend_pay = Payment.objects.filter(status='pending', created_at__range=(cur_start, cur_end)).count()
    prev_pend_pay = Payment.objects.filter(status='pending', created_at__range=(prev_start, prev_end)).count()
    cur_pend_app = cur_reqs.filter(
        Q(status='under_admin_review') | Q(in_admin_review=True) | Q(status='new', pending_approval=True)
    ).count()
    prev_pend_app = prev_reqs.filter(
        Q(status='under_admin_review') | Q(in_admin_review=True) | Q(status='new', pending_approval=True)
    ).count()

    inv_total = InventoryItem.objects.count()
    inv_ready = InventoryItem.objects.filter(status__in=('refurbished', 'ready_for_dispatch')).count()
    inventory_yield = round(inv_ready / inv_total * 100, 1) if inv_total else 0.0

    return {
        'total_requests': total,
        'total_trend': trend(cur_reqs.count(), prev_reqs.count()),
        'pending_approvals': pending_approvals,
        'pending_trend': trend(cur_pend_app, prev_pend_app),
        'pending_payments': pending_payments,
        'payments_trend': trend(cur_pend_pay, prev_pend_pay),
        'purchase_value': purchase_value,
        'purchase_trend': trend(cur_value, prev_value),
        'inventory_yield': inventory_yield,
    }


def parse_non_negative_int(value, field_name='value', default=0):
    """Parse an integer input >= 0 or raise a DRF 400 ValidationError."""
    if value in (None, ''):
        return default
    if isinstance(value, bool):
        raise ValidationError({'detail': f'{field_name} must be a valid non-negative integer.'})
    try:
        parsed = int(value)
    except (TypeError, ValueError) as exc:
        raise ValidationError({'detail': f'{field_name} must be a valid non-negative integer.'}) from exc
    if parsed < 0:
        raise ValidationError({'detail': f'{field_name} cannot be negative.'})
    return parsed


def paginate(qs, request, default_size=10, max_size=500):
    try:
        page = max(int(request.query_params.get('page', 1)), 1)
    except ValueError:
        page = 1
    try:
        size = int(request.query_params.get('page_size', default_size))
    except ValueError:
        size = default_size
    size = min(max(size, 1), max_size)
    total = qs.count()
    start = (page - 1) * size
    return qs[start:start + size], total, page, size
