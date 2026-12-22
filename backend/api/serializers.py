from django.utils import timezone
from rest_framework import serializers

from .models import (
    ActivityLog,
    AdminUser,
    BuybackRequest,
    CompanyProfile,
    Employee,
    InventoryItem,
    Notification,
    Payment,
    Seller,
)


def activity_time_label(dt):
    local = timezone.localtime(dt)
    now = timezone.localtime()
    clock = local.strftime('%I:%M %p')
    if local.date() == now.date():
        return clock
    if local.date() == (now.date().fromordinal(now.toordinal() - 1)):
        return f'Yesterday, {clock}'
    return local.strftime('%d %b %Y, ') + clock


class UserSerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()

    class Meta:
        model = AdminUser
        fields = ['id', 'username', 'email', 'first_name', 'last_name', 'full_name', 'role', 'account_type', 'phone', 'avatar_initials']

    def get_full_name(self, obj):
        return obj.get_full_name() or obj.username


class SellerSerializer(serializers.ModelSerializer):
    class Meta:
        model = Seller
        fields = '__all__'


class EmployeeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Employee
        fields = '__all__'
        read_only_fields = ['user']

    def to_representation(self, instance):
        data = super().to_representation(instance)
        account = getattr(instance, 'user', None)
        data['username'] = account.username if account is not None else ''
        return data


class BuybackSerializer(serializers.ModelSerializer):
    class Meta:
        model = BuybackRequest
        fields = '__all__'


class PaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = '__all__'


class InventorySerializer(serializers.ModelSerializer):
    class Meta:
        model = InventoryItem
        fields = '__all__'


class ActivitySerializer(serializers.ModelSerializer):
    time_label = serializers.SerializerMethodField()

    class Meta:
        model = ActivityLog
        fields = ['id', 'action_type', 'title', 'description', 'request_id', 'actor_name', 'color', 'created_at', 'time_label']

    def get_time_label(self, obj):
        return activity_time_label(obj.created_at)


class NotificationSerializer(serializers.ModelSerializer):
    time_label = serializers.SerializerMethodField()

    class Meta:
        model = Notification
        fields = ['id', 'title', 'body', 'is_read', 'created_at', 'time_label']

    def get_time_label(self, obj):
        return activity_time_label(obj.created_at)


class CompanySerializer(serializers.ModelSerializer):
    logo_url = serializers.SerializerMethodField()

    class Meta:
        model = CompanyProfile
        fields = '__all__'

    def get_logo_url(self, obj):
        request = self.context.get('request')
        if obj.logo and request:
            return request.build_absolute_uri(obj.logo.url)
        return None
