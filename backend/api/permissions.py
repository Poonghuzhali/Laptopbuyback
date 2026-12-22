from rest_framework.permissions import BasePermission


class IsAdministrator(BasePermission):
    """Admin portal endpoints stay limited to administrator accounts.

    Vendor and field-employee JWTs from the mobile app are valid users, but they
    must not read or change the admin portal.
    """

    message = 'This action is only available to Vetri Buyback administrators.'

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        return getattr(user, 'account_type', 'administrator') == 'administrator'
