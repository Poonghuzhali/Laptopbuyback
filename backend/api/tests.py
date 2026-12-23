from unittest.mock import MagicMock, patch

from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework.test import APITestCase

from .models import AdminUser, BuybackRequest, EmailOtp, Employee, InventoryItem, Payment, Seller


class BackendRectificationTests(APITestCase):
    def setUp(self):
        self.admin = AdminUser.objects.create_user(
            username='admin_test',
            password='password123',
            account_type='administrator',
            role='Administrator',
        )
        self.vendor_user = AdminUser.objects.create_user(
            username='vendor_no_profile',
            password='password123',
            account_type='vendor',
            role='Vendor',
        )
        self.employee_user = AdminUser.objects.create_user(
            username='emp_linked',
            password='password123',
            account_type='employee',
            role='Field Executive',
        )

    @override_settings(DEBUG=False)
    def test_forgot_password_disabled_when_debug_false(self):
        res = self.client.post('/api/auth/forgot-password/', {'username': 'admin_test'}, format='json')
        self.assertEqual(res.status_code, 403)
        self.assertNotIn('reset_token', res.data)

    @override_settings(DEBUG=True)
    def test_forgot_and_reset_password_in_debug(self):
        res = self.client.post('/api/auth/forgot-password/', {'username': 'admin_test'}, format='json')
        self.assertEqual(res.status_code, 200)
        token = res.data['reset_token']
        reset_res = self.client.post(
            '/api/auth/reset-password/',
            {'username': 'ADMIN_TEST', 'reset_token': token, 'new_password': 'newpassword123'},
            format='json',
        )
        self.assertEqual(reset_res.status_code, 200)
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.check_password('newpassword123'))

    def test_mobile_login_missing_profile_returns_401(self):
        res = self.client.post(
            '/api/auth/mobile-login/',
            {'role': 'employee', 'identifier': 'emp_linked', 'password': 'password123'},
            format='json',
        )
        self.assertEqual(res.status_code, 401)

    def test_mobile_vendor_missing_profile_returns_403(self):
        self.client.force_authenticate(user=self.vendor_user)
        res = self.client.get('/api/mobile/buybacks/')
        self.assertEqual(res.status_code, 403)

    def test_invalid_numeric_fields_return_400(self):
        self.client.force_authenticate(user=self.admin)
        b_res = self.client.post(
            '/api/buybacks/',
            {'seller_name': 'Ravi', 'laptop_model': 'ThinkPad', 'quoted_price': 'abc'},
            format='json',
        )
        self.assertEqual(b_res.status_code, 400)

        p_res = self.client.post(
            '/api/payments/',
            {'seller_name': 'Ravi', 'amount': -50},
            format='json',
        )
        self.assertEqual(p_res.status_code, 400)

        i_res = self.client.post(
            '/api/inventory/',
            {'brand': 'Dell', 'model': 'XPS 13', 'price': 'not-a-number'},
            format='json',
        )
        self.assertEqual(i_res.status_code, 400)

    def test_reassign_employee_decrements_old_pending_tasks(self):
        self.client.force_authenticate(user=self.admin)
        emp1 = Employee.objects.create(
            employee_code='EMP-1001',
            name='Emp One',
            assigned_tasks=1,
            pending_tasks=1,
            availability='busy',
        )
        emp2 = Employee.objects.create(
            employee_code='EMP-1002',
            name='Emp Two',
            assigned_tasks=0,
            pending_tasks=0,
            availability='available',
        )
        req = BuybackRequest.objects.create(
            request_id='BR-2026-1001',
            seller_name='Test Seller',
            laptop_model='MacBook Air',
            assigned_employee=emp1,
            assigned_name=emp1.name,
            status='verification_pending',
            workflow_status='employee_assigned',
        )
        res = self.client.patch(f'/api/buybacks/{req.id}/', {'assigned_employee': emp2.id}, format='json')
        self.assertEqual(res.status_code, 200)
        emp1.refresh_from_db()
        emp2.refresh_from_db()
        self.assertEqual(emp1.assigned_tasks, 0)
        self.assertEqual(emp1.pending_tasks, 0)
        self.assertEqual(emp1.availability, 'available')
        self.assertEqual(emp2.assigned_tasks, 1)
        self.assertEqual(emp2.pending_tasks, 1)
        self.assertEqual(emp2.availability, 'busy')

    def test_company_logo_rejects_non_image_extension(self):
        self.client.force_authenticate(user=self.admin)
        bad_file = SimpleUploadedFile('malware.exe', b'MZ...', content_type='application/octet-stream')
        res = self.client.post('/api/settings/logo/', {'logo': bad_file}, format='multipart')
        self.assertEqual(res.status_code, 400)

    def test_mobile_buybacks_tab_filter_before_slice(self):
        seller = Seller.objects.create(
            user=self.vendor_user,
            name='Vendor Test',
            email='vendor@example.com',
            reference_id='LAP-0001',
        )
        for i in range(52):
            BuybackRequest.objects.create(
                request_id=f'REQ-2026-{i:05d}',
                seller=seller,
                seller_name=seller.name,
                seller_email=seller.email,
                laptop_model=f'Laptop {i}',
                status='new' if i < 2 else 'completed',
                workflow_status='new' if i < 2 else 'completed',
            )
        self.client.force_authenticate(user=self.vendor_user)
        res = self.client.get('/api/mobile/buybacks/?tab=active')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['count'], 2)

    def test_vendor_send_otp_uses_django_email_backend_and_registers(self):
        res = self.client.post(
            '/api/auth/vendor-send-otp/',
            {
                'name': 'New Vendor',
                'email': 'newvendor@example.com',
                'phone': '9876543210',
                'password': 'StrongPassword123',
            },
            format='json',
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ['newvendor@example.com'])
        otp_row = EmailOtp.objects.get(email='newvendor@example.com', used=False)
        self.assertIn(otp_row.code, mail.outbox[0].body)

        reg_res = self.client.post(
            '/api/auth/vendor-register/',
            {
                'name': 'New Vendor',
                'email': 'newvendor@example.com',
                'phone': '9876543210',
                'password': 'StrongPassword123',
                'otp': otp_row.code,
            },
            format='json',
        )
        self.assertEqual(reg_res.status_code, 201)
        self.assertEqual(reg_res.data['role'], 'vendor')

    @override_settings(
        BREVO_API_KEY='xkeysib-test-key',
        DEFAULT_FROM_EMAIL='Vetri Buyback <verified@example.com>',
        EMAIL_BACKEND='django.core.mail.backends.smtp.EmailBackend',
        EMAIL_HOST='',
    )
    @patch('api.email_brevo.urllib.request.urlopen')
    def test_vendor_send_otp_uses_brevo_when_configured(self, mock_urlopen):
        mock_resp = MagicMock()
        mock_resp.__enter__ = MagicMock(return_value=mock_resp)
        mock_resp.__exit__ = MagicMock(return_value=False)
        mock_resp.status = 201
        mock_resp.read = MagicMock(return_value=b'{}')
        mock_urlopen.return_value = mock_resp

        res = self.client.post(
            '/api/auth/vendor-send-otp/',
            {
                'name': 'New Vendor',
                'email': 'brevo-otp@example.com',
                'phone': '9876543213',
                'password': 'StrongPassword123',
            },
            format='json',
        )
        self.assertEqual(res.status_code, 200)
        self.assertTrue(EmailOtp.objects.filter(email='brevo-otp@example.com').exists())
        self.assertIn('code', res.data)
        self.assertEqual(len(res.data['code']), 6)

    @override_settings(
        EMAIL_BACKEND='django.core.mail.backends.smtp.EmailBackend',
        EMAIL_HOST='',
    )
    def test_vendor_send_otp_requires_smtp_host(self):
        res = self.client.post(
            '/api/auth/vendor-send-otp/',
            {
                'name': 'New Vendor',
                'email': 'smtpcheck@example.com',
                'phone': '9876543211',
                'password': 'StrongPassword123',
            },
            format='json',
        )
        self.assertEqual(res.status_code, 502)
        self.assertIn('EMAIL_HOST', res.data['detail'])
        self.assertFalse(EmailOtp.objects.filter(email='smtpcheck@example.com').exists())

    @override_settings(
        EMAIL_BACKEND='django.core.mail.backends.smtp.EmailBackend',
        EMAIL_HOST='smtp.gmail.com',
        EMAIL_HOST_USER='',
        EMAIL_HOST_PASSWORD='',
    )
    def test_vendor_send_otp_requires_smtp_credentials_for_remote_host(self):
        res = self.client.post(
            '/api/auth/vendor-send-otp/',
            {
                'name': 'New Vendor',
                'email': 'smtpauth@example.com',
                'phone': '9876543212',
                'password': 'StrongPassword123',
            },
            format='json',
        )
        self.assertEqual(res.status_code, 502)
        self.assertIn('EMAIL_HOST_USER', res.data['detail'])

    def test_dynamic_dashboard_empty_and_completed_flow(self):
        self.client.force_authenticate(user=self.admin)
        empty_res = self.client.get('/api/dashboard/summary/')
        self.assertEqual(empty_res.status_code, 200)
        self.assertEqual(empty_res.data['kpis']['total_requests'], 0)
        self.assertEqual(empty_res.data['kpis']['purchase_value'], 0)
        self.assertEqual(empty_res.data['kpis']['inventory_yield'], 0.0)
        self.assertTrue(all(row['percent'] == 0.0 for row in empty_res.data['status_distribution']))
        self.assertEqual(len(empty_res.data['trend']), 6)

        seller = Seller.objects.create(
            name='Dynamic Vendor',
            email='dyn@example.com',
            reference_id='LAP-0001',
        )
        create_res = self.client.post(
            '/api/buybacks/',
            {
                'seller_name': 'Dynamic Vendor',
                'seller_email': 'dyn@example.com',
                'laptop_brand': 'Apple',
                'laptop_model': 'MacBook Air M2',
                'quoted_price': 50000,
                'status': 'under_admin_review',
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, 201)
        req_id = create_res.data['id']

        seller.refresh_from_db()
        self.assertEqual(seller.total_buyback_requests, 1)
        self.assertEqual(seller.active_requests, 1)

        dash_res = self.client.get('/api/dashboard/summary/')
        self.assertEqual(dash_res.data['kpis']['total_requests'], 1)
        self.assertEqual(dash_res.data['kpis']['pending_approvals'], 1)
        self.assertEqual(dash_res.data['kpis']['purchase_value'], 50000)
        self.assertEqual(dash_res.data['trend'][-1]['value'], 0.5)

        accept_res = self.client.patch(
            f'/api/buybacks/{req_id}/',
            {'seller_response': 'accepted', 'final_price': 52000, 'status': 'completed'},
            format='json',
        )
        self.assertEqual(accept_res.status_code, 200)
        self.assertTrue(Payment.objects.filter(request_id=create_res.data['request_id']).exists())
        self.assertTrue(InventoryItem.objects.filter(buyback_ref=create_res.data['request_id']).exists())
        seller.refresh_from_db()
        self.assertEqual(seller.active_requests, 0)
        self.assertEqual(seller.latest_request_status, 'completed')

    def test_end_to_end_mobile_vendor_admin_employee_payment_inventory_flow(self):
        seller = Seller.objects.create(
            user=self.vendor_user,
            name='Arun Kumar',
            email='arun@example.com',
            phone='9876501234',
            reference_id='LAP-0001',
            kyc_status='approved',
        )
        employee = Employee.objects.create(
            user=self.employee_user,
            employee_code='EMP-1001',
            name='Karthik Nair',
            availability='available',
        )

        # 1. Vendor submits buyback via mobile endpoint
        self.client.force_authenticate(user=self.vendor_user)
        quote_res = self.client.post(
            '/api/mobile/quote/',
            {'brand': 'Apple', 'processor': 'Apple M2', 'ram': '16GB', 'storage': '512GB SSD'},
            format='json',
        )
        self.assertEqual(quote_res.status_code, 200)

        create_res = self.client.post(
            '/api/mobile/buybacks/',
            {
                'brand': 'Apple',
                'generation': '2023',
                'processor': 'Apple M2',
                'ram': '16GB',
                'storage': '512GB SSD',
                'address': 'Coimbatore',
                'upi': 'arun@upi',
                'photo_count': 4,
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, 201)
        req_pk = create_res.data['id']
        req_code = create_res.data['request_id']

        # 2. Admin assigns employee
        self.client.force_authenticate(user=self.admin)
        assign_res = self.client.patch(
            f'/api/buybacks/{req_pk}/',
            {
                'assigned_employee': employee.id,
                'workflow_status': 'employee_assigned',
                'status': 'verification_pending',
                'show_assignment': True,
                'assignment_status': 'scheduled',
            },
            format='json',
        )
        self.assertEqual(assign_res.status_code, 200)
        employee.refresh_from_db()
        self.assertEqual(employee.availability, 'busy')
        self.assertEqual(employee.pending_tasks, 1)

        # 3. Employee sees request and marks verified via mobile endpoint
        self.client.force_authenticate(user=self.employee_user)
        emp_home = self.client.get('/api/mobile/employee/home/')
        self.assertEqual(emp_home.status_code, 200)
        self.assertEqual(emp_home.data['stats']['pending'], 1)

        verify_res = self.client.post(
            f'/api/mobile/employee/verify/{req_pk}/',
            {'status': 'verified', 'message': 'All good'},
            format='json',
        )
        self.assertEqual(verify_res.status_code, 200)
        employee.refresh_from_db()
        self.assertEqual(employee.completed_tasks, 1)
        self.assertEqual(employee.pending_tasks, 0)
        self.assertEqual(employee.availability, 'available')

        emp_home_after = self.client.get('/api/mobile/employee/home/')
        self.assertEqual(emp_home_after.data['stats']['completed'], 1)
        self.assertEqual(emp_home_after.data['stats']['pending'], 0)

        # 4. Admin sets final price -> triggers acceptance stage
        self.client.force_authenticate(user=self.admin)
        price_res = self.client.patch(
            f'/api/buybacks/{req_pk}/',
            {'final_price': 48000, 'offer_price': 48000},
            format='json',
        )
        self.assertEqual(price_res.status_code, 200)
        self.assertTrue(price_res.data['show_acceptance'])
        self.assertEqual(price_res.data['workflow_status'], 'final_price_pending')

        # 5. Vendor accepts final price -> creates pending payment
        self.client.force_authenticate(user=self.vendor_user)
        accept_res = self.client.post(
            f'/api/mobile/buybacks/{req_pk}/respond/',
            {'decision': 'accept'},
            format='json',
        )
        self.assertEqual(accept_res.status_code, 200)
        payment = Payment.objects.get(request_id=req_code)
        self.assertEqual(payment.status, 'pending')
        self.assertEqual(payment.amount, 48000)

        # 6. Admin marks payment paid -> completes buyback and adds inventory asset
        self.client.force_authenticate(user=self.admin)
        pay_res = self.client.patch(f'/api/payments/{payment.id}/', {'status': 'paid'}, format='json')
        self.assertEqual(pay_res.status_code, 200)
        req_obj = BuybackRequest.objects.get(pk=req_pk)
        self.assertEqual(req_obj.status, 'completed')
        self.assertEqual(req_obj.workflow_status, 'completed')
        self.assertTrue(InventoryItem.objects.filter(buyback_ref=req_code).exists())
        seller.refresh_from_db()
        self.assertEqual(seller.active_requests, 0)
        self.assertEqual(seller.latest_request_status, 'completed')

        # 7. Dashboard reflects dynamic totals
        dash_res = self.client.get('/api/dashboard/summary/')
        self.assertEqual(dash_res.status_code, 200)
        self.assertEqual(dash_res.data['kpis']['total_requests'], 1)
        self.assertEqual(dash_res.data['kpis']['pending_payments'], 0)
        self.assertEqual(dash_res.data['kpis']['purchase_value'], 48000)
