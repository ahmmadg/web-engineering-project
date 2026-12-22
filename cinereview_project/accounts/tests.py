"""Tests for Member 1 (Ahmad Hassan): User model, forms, auth views, RBAC, AJAX #1, dashboard."""

from io import StringIO

from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.http import HttpResponse, JsonResponse
from django.test import Client, RequestFactory, TestCase
from django.urls import reverse

from accounts.decorators import role_required
from accounts.forms import LoginForm, SignUpForm
from accounts.models import User


class UserModelTests(TestCase):
    def test_create_user_normalizes_email_and_hashes_password(self):
        user = User.objects.create_user(
            username='Alice_01',
            email='ALICE@Example.com',
            password='Password123',
            role=User.Role.USER,
        )
        self.assertEqual(user.email, 'alice@example.com')
        self.assertNotEqual(user.password, 'Password123')
        self.assertTrue(user.check_password('Password123'))
        self.assertEqual(user.role, User.Role.USER)

    def test_create_superuser_sets_super_admin_role(self):
        su = User.objects.create_superuser(
            username='RootAdmin',
            email='root@example.com',
            password='Password123',
        )
        self.assertEqual(su.role, User.Role.SUPER_ADMIN)
        self.assertTrue(su.is_super_admin)

    def test_case_insensitive_uniqueness_validation(self):
        User.objects.create_user(
            username='Ahmad',
            email='ahmad@example.com',
            password='Password123',
        )
        dup_username = User(
            username='ahmad',
            email='other@example.com',
            password='Password123',
        )
        with self.assertRaises(ValidationError) as ctx:
            dup_username.full_clean()
        self.assertIn('username', ctx.exception.message_dict)

        dup_email = User(
            username='otheruser',
            email='AHMAD@example.com',
            password='Password123',
        )
        with self.assertRaises(ValidationError) as ctx2:
            dup_email.full_clean()
        self.assertIn('email', ctx2.exception.message_dict)

    def test_username_validators_enforce_length_and_pattern(self):
        short_user = User(username='ab', email='ab@example.com', password='Password123')
        with self.assertRaises(ValidationError):
            short_user.full_clean()

        bad_chars = User(username='bad-name!', email='bad@example.com', password='Password123')
        with self.assertRaises(ValidationError):
            bad_chars.full_clean()


class SignUpFormTests(TestCase):
    def _valid_data(self, **overrides):
        data = {
            'username': 'CinemaFan_1',
            'email': 'Fan@Example.com',
            'password': 'Password1',
            'confirm_password': 'Password1',
            'role': 'user',
            'terms': 'on',
        }
        data.update(overrides)
        return data

    def test_valid_signup_saves_hashed_user(self):
        form = SignUpForm(data=self._valid_data())
        self.assertTrue(form.is_valid(), form.errors)
        user = form.save()
        self.assertEqual(user.username, 'CinemaFan_1')
        self.assertEqual(user.email, 'fan@example.com')
        self.assertEqual(user.role, 'user')
        self.assertTrue(user.check_password('Password1'))
        self.assertNotEqual(user.password, 'Password1')

    def test_signup_allows_admin_request_as_pending_user_and_rejects_super_admin(self):
        admin_form = SignUpForm(data=self._valid_data(role='admin'))
        self.assertTrue(admin_form.is_valid())
        requested_user = admin_form.save()
        self.assertEqual(requested_user.role, User.Role.USER)
        self.assertEqual(requested_user.admin_request_status, User.AdminRequestStatus.PENDING)

        su_form = SignUpForm(data=self._valid_data(username='OtherFan', email='other@example.com', role='super_admin'))
        self.assertFalse(su_form.is_valid())
        self.assertIn('role', su_form.errors)

    def test_signup_rejects_weak_password_and_mismatch(self):
        weak_form = SignUpForm(
            data=self._valid_data(password='lowercase', confirm_password='lowercase')
        )
        self.assertFalse(weak_form.is_valid())
        self.assertIn('password', weak_form.errors)

        mismatch_form = SignUpForm(
            data=self._valid_data(confirm_password='Password2')
        )
        self.assertFalse(mismatch_form.is_valid())
        self.assertIn('confirm_password', mismatch_form.errors)

    def test_signup_rejects_duplicate_username_and_email_case_insensitive(self):
        User.objects.create_user(
            username='ExistingUser',
            email='existing@example.com',
            password='Password1',
        )
        form = SignUpForm(
            data=self._valid_data(
                username='existinguser',
                email='EXISTING@example.com',
            )
        )
        self.assertFalse(form.is_valid())
        self.assertIn('username', form.errors)
        self.assertIn('email', form.errors)

    def test_signup_rejects_invalid_username_pattern(self):
        form = SignUpForm(data=self._valid_data(username='bad name!'))
        self.assertFalse(form.is_valid())
        self.assertIn('username', form.errors)


class AuthViewsAndNavbarTests(TestCase):
    def setUp(self):
        self.client = Client()
        self.user = User.objects.create_user(
            username='MovieUser',
            email='user@example.com',
            password='Password123',
            role=User.Role.USER,
        )
        self.admin = User.objects.create_user(
            username='MovieAdmin',
            email='admin@example.com',
            password='Password123',
            role=User.Role.ADMIN,
        )
        self.super_admin = User.objects.create_superuser(
            username='superAdmin',
            email='superadmin@cinereview.local',
            password='SuperAdmin123',
        )

    def test_django_admin_route_not_exposed(self):
        response = self.client.get('/admin/')
        self.assertEqual(response.status_code, 404)

    def test_signup_redirects_to_login(self):
        response = self.client.post(
            reverse('accounts:signup'),
            {
                'username': 'NewMember',
                'email': 'new@example.com',
                'password': 'Password123',
                'confirm_password': 'Password123',
                'role': 'user',
                'terms': 'on',
            },
        )
        self.assertRedirects(response, reverse('accounts:login'))
        self.assertTrue(User.objects.filter(username='NewMember').exists())

    def test_login_accepts_username_or_email_case_insensitive(self):
        res_user = self.client.post(
            reverse('accounts:login'),
            {'identifier': 'movieuser', 'password': 'Password123', 'remember': 'on'},
        )
        self.assertRedirects(res_user, reverse('movies:movies_list'))
        self.client.logout()

        res_email = self.client.post(
            reverse('accounts:login'),
            {'identifier': 'USER@EXAMPLE.COM', 'password': 'Password123'},
        )
        self.assertRedirects(res_email, reverse('movies:movies_list'))
        # Unchecked remember -> expires on browser close.
        self.assertTrue(self.client.session.get_expire_at_browser_close())

    def test_login_failure_shows_generic_error(self):
        res_wrong_pass = self.client.post(
            reverse('accounts:login'),
            {'identifier': 'MovieUser', 'password': 'WrongPassword'},
        )
        self.assertEqual(res_wrong_pass.status_code, 200)
        self.assertContains(res_wrong_pass, LoginForm.GENERIC_ERROR)

        res_unknown = self.client.post(
            reverse('accounts:login'),
            {'identifier': 'nonexistent', 'password': 'WrongPassword'},
        )
        self.assertEqual(res_unknown.status_code, 200)
        self.assertContains(res_unknown, LoginForm.GENERIC_ERROR)

    def test_logged_in_user_redirected_from_login_and_signup(self):
        self.client.force_login(self.super_admin)
        expected = reverse('accounts:super_dashboard')
        self.assertRedirects(self.client.get(reverse('accounts:login')), expected)
        self.assertRedirects(self.client.get(reverse('accounts:signup')), expected)

    def test_logout_post_logs_out_and_redirects(self):
        self.client.force_login(self.user)
        response = self.client.post(reverse('accounts:logout'))
        self.assertRedirects(response, reverse('accounts:login'))
        self.assertNotIn('_auth_user_id', self.client.session)

    def test_dynamic_navbar_for_all_four_roles(self):
        # Visitor
        visitor_res = self.client.get(reverse('home'))
        self.assertContains(visitor_res, 'Home')
        self.assertContains(visitor_res, 'Login')
        self.assertContains(visitor_res, 'Sign up')
        self.assertNotContains(visitor_res, 'Logout')

        # User
        self.client.force_login(self.user)
        user_res = self.client.get(reverse('home'))
        self.assertContains(user_res, 'Movies')
        self.assertContains(user_res, 'My Reviews')
        self.assertContains(user_res, self.user.username)
        self.assertContains(user_res, 'Logout')

        # Admin
        self.client.force_login(self.admin)
        admin_res = self.client.get(reverse('home'))
        self.assertContains(admin_res, 'Movies')
        self.assertContains(admin_res, 'Add Movie')
        self.assertContains(admin_res, 'Manage Reviews')
        self.assertContains(admin_res, self.admin.username)
        self.assertContains(admin_res, 'Logout')

        # Super Admin
        self.client.force_login(self.super_admin)
        sa_res = self.client.get(reverse('home'))
        self.assertContains(sa_res, 'Dashboard')
        self.assertContains(sa_res, 'Users')
        self.assertContains(sa_res, 'Admins')
        self.assertContains(sa_res, 'Reviews')
        self.assertContains(sa_res, 'Movies')
        self.assertContains(sa_res, self.super_admin.username)
        self.assertContains(sa_res, 'Logout')

    def test_super_dashboard_rbac_and_live_counts(self):
        url = reverse('accounts:super_dashboard')

        # Visitor -> redirect to login
        visitor_res = self.client.get(url)
        self.assertEqual(visitor_res.status_code, 302)
        self.assertIn(reverse('accounts:login'), visitor_res.url)

        # User -> 403 access_denied.html
        self.client.force_login(self.user)
        user_res = self.client.get(url)
        self.assertEqual(user_res.status_code, 403)
        self.assertTemplateUsed(user_res, 'access_denied.html')

        # Admin -> 403 access_denied.html
        self.client.force_login(self.admin)
        admin_res = self.client.get(url)
        self.assertEqual(admin_res.status_code, 403)
        self.assertTemplateUsed(admin_res, 'access_denied.html')

        # Super Admin -> 200 with accurate ORM counts
        self.client.force_login(self.super_admin)
        sa_res = self.client.get(url)
        self.assertEqual(sa_res.status_code, 200)
        self.assertEqual(sa_res.context['users_count'], 1)
        self.assertEqual(sa_res.context['admins_count'], 2)  # admin + super_admin
        self.assertEqual(sa_res.context['pending_admin_requests_count'], 0)
        self.assertEqual(sa_res.context['movies_count'], 0)
        self.assertEqual(sa_res.context['pending_reviews_count'], 0)
        self.assertEqual(sa_res.context['approved_reviews_count'], 0)
        self.assertEqual(sa_res.context['rejected_reviews_count'], 0)


class RoleRequiredDecoratorTests(TestCase):
    def setUp(self):
        self.factory = RequestFactory()
        self.user = User.objects.create_user(
            username='Regular',
            email='regular@example.com',
            password='Password123',
            role=User.Role.USER,
        )

        @role_required(['admin'])
        def admin_only(request):
            return JsonResponse({'ok': True}) if 'application/json' in request.headers.get('Accept', '') else HttpResponse('OK')

        self.view = admin_only

    def test_ajax_unauthenticated_returns_401_json(self):
        from django.contrib.auth.models import AnonymousUser

        request = self.factory.get('/protected/', HTTP_ACCEPT='application/json')
        request.user = AnonymousUser()
        response = self.view(request)
        self.assertEqual(response.status_code, 401)
        self.assertJSONEqual(response.content, {'ok': False, 'error': 'Authentication required.'})

    def test_ajax_wrong_role_returns_403_json(self):
        request = self.factory.get('/protected/', HTTP_ACCEPT='application/json')
        request.user = self.user
        response = self.view(request)
        self.assertEqual(response.status_code, 403)
        self.assertJSONEqual(
            response.content,
            {'ok': False, 'error': 'You do not have permission to perform this action.'},
        )


class CheckAvailabilityAjaxTests(TestCase):
    def setUp(self):
        self.url = reverse('accounts:check_availability')
        User.objects.create_user(
            username='TakenName',
            email='taken@example.com',
            password='Password123',
        )

    def test_username_available_and_taken_case_insensitive(self):
        avail = self.client.get(
            self.url,
            {'field': 'username', 'value': 'FreeName_1'},
            HTTP_ACCEPT='application/json',
        )
        self.assertEqual(avail.status_code, 200)
        data = avail.json()
        self.assertTrue(data['ok'])
        self.assertTrue(data['available'])

        taken = self.client.get(
            self.url,
            {'field': 'username', 'value': 'takenname'},
            HTTP_ACCEPT='application/json',
        )
        self.assertEqual(taken.status_code, 200)
        data2 = taken.json()
        self.assertTrue(data2['ok'])
        self.assertFalse(data2['available'])

    def test_email_available_and_taken_case_insensitive(self):
        avail = self.client.get(
            self.url,
            {'field': 'email', 'value': 'free@example.com'},
            HTTP_ACCEPT='application/json',
        )
        self.assertEqual(avail.status_code, 200)
        self.assertTrue(avail.json()['available'])

        taken = self.client.get(
            self.url,
            {'field': 'email', 'value': 'TAKEN@EXAMPLE.COM'},
            HTTP_ACCEPT='application/json',
        )
        self.assertEqual(taken.status_code, 200)
        self.assertFalse(taken.json()['available'])

    def test_invalid_inputs_return_400_json(self):
        bad_field = self.client.get(self.url, {'field': 'role', 'value': 'admin'})
        self.assertEqual(bad_field.status_code, 400)
        self.assertFalse(bad_field.json()['ok'])

        empty_value = self.client.get(self.url, {'field': 'username', 'value': '   '})
        self.assertEqual(empty_value.status_code, 400)
        self.assertFalse(empty_value.json()['ok'])

        bad_username = self.client.get(self.url, {'field': 'username', 'value': 'a!'})
        self.assertEqual(bad_username.status_code, 400)
        self.assertFalse(bad_username.json()['ok'])

        bad_email = self.client.get(self.url, {'field': 'email', 'value': 'not-an-email'})
        self.assertEqual(bad_email.status_code, 400)
        self.assertFalse(bad_email.json()['ok'])


class SeedSuperAdminCommandTests(TestCase):
    def test_seed_command_is_idempotent(self):
        out1 = StringIO()
        call_command('seed_superadmin', stdout=out1)
        self.assertEqual(User.objects.filter(role=User.Role.SUPER_ADMIN).count(), 1)
        seeded = User.objects.get(username='superAdmin')
        self.assertTrue(seeded.check_password('SuperAdmin123'))

        out2 = StringIO()
        call_command('seed_superadmin', stdout=out2)
        self.assertEqual(User.objects.filter(role=User.Role.SUPER_ADMIN).count(), 1)
        self.assertIn('already exists', out2.getvalue())
