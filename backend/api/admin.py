from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import (
    ActivityLog,
    AdminUser,
    BuybackRequest,
    CompanyProfile,
    Employee,
    InventoryItem,
    MonthlyPurchaseStat,
    Notification,
    Payment,
    Seller,
)

admin.site.register(AdminUser, UserAdmin)
admin.site.register(Seller)
admin.site.register(Employee)
admin.site.register(BuybackRequest)
admin.site.register(MonthlyPurchaseStat)
admin.site.register(ActivityLog)
admin.site.register(Payment)
admin.site.register(InventoryItem)
admin.site.register(Notification)
admin.site.register(CompanyProfile)
