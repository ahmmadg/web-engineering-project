"""Automated tests for Member 4 (Moneer): movies CRUD, validation, AJAX #4, and manage admins."""

from datetime import date

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse

from .forms import MovieForm
from .models import Movie

User = get_user_model()


class MoviesMember4Tests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username='viewer_one',
            email='viewer@example.com',
            password='Password1',
            role=User.Role.USER,
        )
        self.admin = User.objects.create_user(
            username='admin_one',
            email='admin@example.com',
            password='Password1',
            role=User.Role.ADMIN,
        )
        self.super_admin = User.objects.create_superuser(
            username='super_one',
            email='super@example.com',
            password='Password1',
        )
        self.movie = Movie.objects.create(
            title='The Dark Knight',
            genre=Movie.Genre.ACTION,
            release_year=2008,
            director='Christopher Nolan',
            description='When the menace known as the Joker wreaks havoc on Gotham, Batman must face him.',
            created_by=self.admin,
        )

    def test_movie_form_valid_and_duplicate_ci(self):
        form = MovieForm(
            data={
                'title': 'Inception',
                'genre': Movie.Genre.SCI_FI,
                'release_year': 2010,
                'director': 'Christopher Nolan',
                'description': 'A thief enters dreams to steal corporate secrets and plant an idea.',
            }
        )
        self.assertTrue(form.is_valid())

        dup_form = MovieForm(
            data={
                'title': 'the dark knight',
                'genre': Movie.Genre.ACTION,
                'release_year': 2008,
                'director': 'Christopher Nolan',
                'description': 'Duplicate entry test with sufficient description length.',
            }
        )
        self.assertFalse(dup_form.is_valid())
        self.assertIn('already exists', str(dup_form.non_field_errors()))

        # Editing the same movie skips itself in duplicate check.
        edit_form = MovieForm(
            data={
                'title': 'The Dark Knight',
                'genre': Movie.Genre.CRIME,
                'release_year': 2008,
                'director': 'Christopher Nolan',
                'description': 'Updated Dark Knight description with at least twenty characters.',
            },
            instance=self.movie,
        )
        self.assertTrue(edit_form.is_valid())

    def test_movie_form_rejects_bad_year_director_and_description(self):
        next_yr = date.today().year + 1
        form = MovieForm(
            data={
                'title': 'Bad Movie',
                'genre': '',
                'release_year': next_yr + 1,
                'director': 'Director 123!',
                'description': 'Too short',
            }
        )
        self.assertFalse(form.is_valid())
        self.assertIn('genre', form.errors)
        self.assertIn('release_year', form.errors)
        self.assertIn('director', form.errors)
        self.assertIn('description', form.errors)

    def test_manage_movies_rbac_guards(self):
        url = reverse('movies:manage_movies')
        # Guest -> redirect to login
        res = self.client.get(url)
        self.assertEqual(res.status_code, 302)
        self.assertIn(reverse('accounts:login'), res.url)

        # User -> 403 access denied
        self.client.force_login(self.user)
        res = self.client.get(url)
        self.assertEqual(res.status_code, 403)

        # Admin -> 200 OK
        self.client.force_login(self.admin)
        res = self.client.get(url)
        self.assertEqual(res.status_code, 200)
        self.assertContains(res, 'The Dark Knight')

        # Super Admin -> 200 OK
        self.client.force_login(self.super_admin)
        res = self.client.get(url)
        self.assertEqual(res.status_code, 200)

    def test_add_edit_and_ajax_delete_movie(self):
        self.client.force_login(self.admin)
        res = self.client.post(
            reverse('movies:add_movie'),
            {
                'title': 'Interstellar',
                'genre': Movie.Genre.SCI_FI,
                'release_year': 2014,
                'director': 'Christopher Nolan',
                'description': 'Explorers travel through a wormhole to secure humanity survival.',
            },
        )
        self.assertRedirects(res, reverse('movies:manage_movies'))
        created = Movie.objects.get(title='Interstellar')
        self.assertEqual(created.created_by, self.admin)

        res = self.client.post(
            reverse('movies:edit_movie', args=[created.id]),
            {
                'title': 'Interstellar',
                'genre': Movie.Genre.DRAMA,
                'release_year': 2014,
                'director': 'Christopher Nolan',
                'description': 'Updated description for Interstellar exploring love and time.',
            },
        )
        self.assertRedirects(res, reverse('movies:manage_movies'))
        created.refresh_from_db()
        self.assertEqual(created.genre, Movie.Genre.DRAMA)

        # AJAX delete
        res = self.client.post(
            reverse('movies:delete_movie', args=[created.id]),
            HTTP_ACCEPT='application/json',
        )
        self.assertEqual(res.status_code, 200)
        payload = res.json()
        self.assertTrue(payload['ok'])
        self.assertEqual(payload['deleted_movie_id'], created.id)
        self.assertFalse(Movie.objects.filter(pk=created.id).exists())

    def test_ajax_delete_denied_for_regular_user(self):
        self.client.force_login(self.user)
        res = self.client.post(
            reverse('movies:delete_movie', args=[self.movie.id]),
            HTTP_ACCEPT='application/json',
        )
        self.assertEqual(res.status_code, 403)
        self.assertFalse(res.json()['ok'])
        self.assertTrue(Movie.objects.filter(pk=self.movie.id).exists())

    def test_manage_admins_promote_demote_delete_keeps_movies(self):
        # Regular admin cannot access manage_admins
        self.client.force_login(self.admin)
        self.assertEqual(self.client.get(reverse('movies:manage_admins')).status_code, 403)

        self.client.force_login(self.super_admin)
        self.assertEqual(self.client.get(reverse('movies:manage_admins')).status_code, 200)

        # Promote user -> admin
        res = self.client.post(
            reverse('movies:promote_user', args=[self.user.id]),
            HTTP_ACCEPT='application/json',
        )
        self.assertEqual(res.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.role, User.Role.ADMIN)

        # Demote back -> user
        res = self.client.post(
            reverse('movies:demote_admin', args=[self.user.id]),
            HTTP_ACCEPT='application/json',
        )
        self.assertEqual(res.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.role, User.Role.USER)

        # Delete self (super_admin) is blocked
        res = self.client.post(
            reverse('movies:delete_admin', args=[self.super_admin.id]),
            HTTP_ACCEPT='application/json',
        )
        self.assertEqual(res.status_code, 403)
        self.assertTrue(User.objects.filter(pk=self.super_admin.id).exists())

        # Delete regular admin preserves movies created by them (created_by=NULL)
        res = self.client.post(
            reverse('movies:delete_admin', args=[self.admin.id]),
            HTTP_ACCEPT='application/json',
        )
        self.assertEqual(res.status_code, 200)
        self.assertFalse(User.objects.filter(pk=self.admin.id).exists())
        self.movie.refresh_from_db()
        self.assertIsNone(self.movie.created_by)

    def test_admin_dashboard_loads_live_counts(self):
        self.client.force_login(self.admin)
        res = self.client.get(reverse('movies:admin_dashboard'))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.context['movies_count'], 1)

    def test_pending_admin_approval_and_rejection_flow(self):
        requester_approve = User.objects.create_user(
            username='pending_alice',
            email='alice@example.com',
            password='Password1',
            role=User.Role.USER,
            admin_request_status=User.AdminRequestStatus.PENDING,
        )
        requester_reject = User.objects.create_user(
            username='pending_bob',
            email='bob@example.com',
            password='Password1',
            role=User.Role.USER,
            admin_request_status=User.AdminRequestStatus.PENDING,
        )

        # Requester does NOT have admin access while Pending
        self.client.force_login(requester_approve)
        self.assertEqual(self.client.get(reverse('movies:manage_movies')).status_code, 403)

        # Regular admin cannot approve/reject requests
        self.client.force_login(self.admin)
        self.assertEqual(
            self.client.post(
                reverse('movies:approve_admin_request', args=[requester_approve.id]),
                HTTP_ACCEPT='application/json',
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.post(
                reverse('movies:reject_admin_request', args=[requester_reject.id]),
                HTTP_ACCEPT='application/json',
            ).status_code,
            403,
        )

        # Super Admin approves Alice -> role becomes admin, status Approved
        self.client.force_login(self.super_admin)
        res = self.client.post(
            reverse('movies:approve_admin_request', args=[requester_approve.id]),
            HTTP_ACCEPT='application/json',
        )
        self.assertEqual(res.status_code, 200)
        requester_approve.refresh_from_db()
        self.assertEqual(requester_approve.role, User.Role.ADMIN)
        self.assertEqual(requester_approve.admin_request_status, User.AdminRequestStatus.APPROVED)

        # Approving again when no longer Pending returns 400
        self.assertEqual(
            self.client.post(
                reverse('movies:approve_admin_request', args=[requester_approve.id]),
                HTTP_ACCEPT='application/json',
            ).status_code,
            400,
        )

        # Super Admin rejects Bob -> stays user, status Rejected
        res = self.client.post(
            reverse('movies:reject_admin_request', args=[requester_reject.id]),
            HTTP_ACCEPT='application/json',
        )
        self.assertEqual(res.status_code, 200)
        requester_reject.refresh_from_db()
        self.assertEqual(requester_reject.role, User.Role.USER)
        self.assertEqual(requester_reject.admin_request_status, User.AdminRequestStatus.REJECTED)

        # Alice now has admin access; Bob does not
        self.client.force_login(requester_approve)
        self.assertEqual(self.client.get(reverse('movies:manage_movies')).status_code, 200)
        self.client.force_login(requester_reject)
        self.assertEqual(self.client.get(reverse('movies:manage_movies')).status_code, 403)
