"""Tests for Member 3 (Malak Hany): Review model, forms, views, moderation AJAX #3."""

import json

from django.db import IntegrityError, transaction
from django.template import Context, Template
from django.test import Client, RequestFactory, TestCase
from django.urls import reverse

from accounts.models import User
from movies.models import Movie

from .forms import ModerationForm, ReviewForm
from .models import Review

AJAX = {'HTTP_ACCEPT': 'application/json', 'HTTP_X_REQUESTED_WITH': 'XMLHttpRequest'}
GOOD_COMMENT = 'A thoughtful and detailed comment about the film.'


def make_user(username, role=User.Role.USER):
    return User.objects.create_user(
        username=username, email=f'{username.lower()}@example.com',
        password='Password123', role=role,
    )


def make_movie(title='Test Movie', year=2020):
    return Movie.objects.create(
        title=title, genre='Drama', release_year=year, director='Jane Doe',
        description='A description that is comfortably longer than twenty characters.',
    )


def make_review(user, movie, status=Review.Status.PENDING, rating=4, comment=GOOD_COMMENT, note=''):
    return Review.objects.create(
        user=user, movie=movie, rating=rating, comment=comment,
        status=status, rejection_message=note,
    )


class BaseCase(TestCase):
    def setUp(self):
        self.user = make_user('Alice')
        self.other = make_user('Bob')
        self.admin = make_user('Admin1', User.Role.ADMIN)
        self.root = make_user('Root1', User.Role.SUPER_ADMIN)
        self.movie = make_movie()
        self.movie2 = make_movie('Second Movie', 2021)

    def login(self, user):
        client = Client()
        client.force_login(user)
        return client


# ---------------------------------------------------------------------------
class ReviewModelTests(BaseCase):
    def test_defaults_and_str(self):
        review = Review.objects.create(user=self.user, movie=self.movie, rating=5, comment=GOOD_COMMENT)
        self.assertEqual(review.status, Review.Status.PENDING)
        self.assertEqual(review.rejection_message, '')
        self.assertIsNotNone(review.review_date)
        self.assertIn('Pending', str(review))

    def test_one_review_per_user_and_movie_at_db_level(self):
        make_review(self.user, self.movie)
        with self.assertRaises(IntegrityError), transaction.atomic():
            make_review(self.user, self.movie)

    def test_cascade_delete_movie_and_user(self):
        make_review(self.user, self.movie)
        make_review(self.other, self.movie)
        make_review(self.user, self.movie2)
        self.movie.delete()
        self.assertEqual(Review.objects.count(), 1)
        self.user.delete()
        self.assertEqual(Review.objects.count(), 0)

    def test_approved_manager_and_counts(self):
        make_review(self.user, self.movie, Review.Status.APPROVED)
        make_review(self.other, self.movie, Review.Status.PENDING)
        make_review(self.user, self.movie2, Review.Status.REJECTED, note='no')
        self.assertEqual(Review.objects.approved().count(), 1)
        self.assertEqual(
            Review.objects.status_counts(),
            {'total': 3, 'pending': 1, 'approved': 1, 'rejected': 1},
        )

    def test_related_name_reviews_works_for_member2_average(self):
        from django.db.models import Avg, Q
        make_review(self.user, self.movie, Review.Status.APPROVED, rating=5)
        make_review(self.other, self.movie, Review.Status.APPROVED, rating=3)
        make_review(self.admin, self.movie, Review.Status.PENDING, rating=1)
        movie = Movie.objects.annotate(
            avg=Avg('reviews__rating', filter=Q(reviews__status='Approved'))
        ).get(pk=self.movie.pk)
        self.assertEqual(movie.avg, 4)


# ---------------------------------------------------------------------------
class ReviewFormTests(BaseCase):
    def form(self, data, **kw):
        kw.setdefault('user', self.user)
        kw.setdefault('movie', self.movie)
        return ReviewForm(data, **kw)

    def test_valid(self):
        f = self.form({'rating': '5', 'comment': GOOD_COMMENT})
        self.assertTrue(f.is_valid(), f.errors)
        review, outcome = f.save_review()
        self.assertEqual(outcome, 'created')
        self.assertEqual((review.rating, review.status, review.user), (5, 'Pending', self.user))

    def test_rating_required_and_range(self):
        for bad in ('', '0', '6', 'abc', '3.5', '-1'):
            f = self.form({'rating': bad, 'comment': GOOD_COMMENT})
            self.assertFalse(f.is_valid(), bad)
            self.assertIn('rating', f.errors)

    def test_comment_length(self):
        for bad in ('', 'short', ' ' * 20, 'x' * 9, 'x' * 501):
            f = self.form({'rating': '4', 'comment': bad})
            self.assertFalse(f.is_valid(), repr(bad))
            self.assertIn('comment', f.errors)
        for good in ('x' * 10, 'x' * 500):
            self.assertTrue(self.form({'rating': '4', 'comment': good}).is_valid())

    def test_comment_is_stripped(self):
        f = self.form({'rating': '4', 'comment': '   ' + GOOD_COMMENT + '   '})
        self.assertTrue(f.is_valid())
        self.assertEqual(f.cleaned_data['comment'], GOOD_COMMENT)

    def test_duplicate_blocked_when_pending_or_approved(self):
        for status in (Review.Status.PENDING, Review.Status.APPROVED):
            Review.objects.all().delete()
            make_review(self.user, self.movie, status)
            f = self.form({'rating': '4', 'comment': GOOD_COMMENT})
            self.assertFalse(f.is_valid())
            self.assertIn('already reviewed', f.non_field_errors()[0])

    def test_rejected_existing_is_resubmitted_not_duplicated(self):
        old = make_review(self.user, self.movie, Review.Status.REJECTED, note='too short')
        f = self.form({'rating': '2', 'comment': GOOD_COMMENT})
        self.assertTrue(f.is_valid(), f.errors)
        review, outcome = f.save_review()
        self.assertEqual(outcome, 'resubmitted')
        self.assertEqual(review.pk, old.pk)
        self.assertEqual(Review.objects.count(), 1)
        self.assertEqual((review.status, review.rejection_message, review.rating), ('Pending', '', 2))

    def test_edit_goes_back_to_pending(self):
        review = make_review(self.user, self.movie, Review.Status.APPROVED)
        f = self.form({'rating': '1', 'comment': GOOD_COMMENT}, instance=review)
        self.assertTrue(f.is_valid())
        saved, outcome = f.save_review()
        self.assertEqual(outcome, 'updated')
        saved.refresh_from_db()
        self.assertEqual((saved.status, saved.rating), ('Pending', 1))

    def test_edit_without_changes_keeps_status(self):
        review = make_review(self.user, self.movie, Review.Status.APPROVED, rating=4)
        f = self.form({'rating': '4', 'comment': GOOD_COMMENT}, instance=review)
        self.assertTrue(f.is_valid())
        saved, outcome = f.save_review()
        self.assertEqual(outcome, 'unchanged')
        saved.refresh_from_db()
        self.assertEqual(saved.status, 'Approved')

    def test_rejected_edit_always_resets_even_if_identical(self):
        review = make_review(self.user, self.movie, Review.Status.REJECTED, rating=4, note='fix it')
        f = self.form({'rating': '4', 'comment': GOOD_COMMENT}, instance=review)
        self.assertTrue(f.is_valid())
        saved, outcome = f.save_review()
        self.assertEqual(outcome, 'resubmitted')
        saved.refresh_from_db()
        self.assertEqual((saved.status, saved.rejection_message), ('Pending', ''))

    def test_movie_dropdown_when_movie_not_fixed(self):
        f = ReviewForm({'rating': '4', 'comment': GOOD_COMMENT}, user=self.user)
        self.assertIn('movie', f.fields)
        self.assertFalse(f.is_valid())
        self.assertIn('movie', f.errors)
        f = ReviewForm({'movie': '99999', 'rating': '4', 'comment': GOOD_COMMENT}, user=self.user)
        self.assertFalse(f.is_valid())
        f = ReviewForm({'movie': self.movie.pk, 'rating': '4', 'comment': GOOD_COMMENT}, user=self.user)
        self.assertTrue(f.is_valid(), f.errors)
        self.assertEqual(f.save_review()[0].movie, self.movie)


class ModerationFormTests(TestCase):
    def test_accept(self):
        f = ModerationForm({'action': 'accept', 'rejection_message': 'ignored'})
        self.assertTrue(f.is_valid())
        self.assertEqual(f.cleaned_data['rejection_message'], '')

    def test_reject_requires_message(self):
        for msg in ('', '   '):
            f = ModerationForm({'action': 'reject', 'rejection_message': msg})
            self.assertFalse(f.is_valid())
            self.assertEqual(f.first_error(), 'A rejection message is required.')

    def test_reject_message_max_length_and_bad_action(self):
        self.assertFalse(ModerationForm({'action': 'reject', 'rejection_message': 'x' * 301}).is_valid())
        self.assertTrue(ModerationForm({'action': 'reject', 'rejection_message': 'x' * 300}).is_valid())
        self.assertFalse(ModerationForm({'action': 'delete'}).is_valid())
        self.assertFalse(ModerationForm({}).is_valid())


# ---------------------------------------------------------------------------
class SubmitAndEditViewTests(BaseCase):
    def test_roles_and_anonymous(self):
        url = reverse('reviews:submit_review')
        resp = Client().get(url)
        self.assertEqual(resp.status_code, 302)
        self.assertIn(reverse('accounts:login'), resp['Location'])
        for account in (self.admin, self.root):
            self.assertEqual(self.login(account).get(url).status_code, 403)
            self.assertEqual(
                self.login(account).post(url, {'movie': self.movie.pk, 'rating': 5, 'comment': GOOD_COMMENT}).status_code,
                403,
            )
        self.assertEqual(Review.objects.count(), 0)

    def test_get_forms(self):
        c = self.login(self.user)
        self.assertContains(c.get(reverse('reviews:submit_review')), 'review-movie')
        resp = c.get(reverse('reviews:submit_review_for_movie', args=[self.movie.pk]))
        self.assertContains(resp, self.movie.title)
        self.assertNotContains(resp, 'id="review-movie"')
        self.assertEqual(c.get(reverse('reviews:submit_review_for_movie', args=[9999])).status_code, 404)

    def test_preselect_movie_via_query(self):
        resp = self.login(self.user).get(reverse('reviews:submit_review') + f'?movie_id={self.movie2.pk}')
        self.assertContains(resp, f'value="{self.movie2.pk}" selected')

    def test_submit_creates_pending_review(self):
        c = self.login(self.user)
        resp = c.post(reverse('reviews:submit_review_for_movie', args=[self.movie.pk]),
                      {'rating': 5, 'comment': GOOD_COMMENT})
        self.assertRedirects(resp, reverse('reviews:my_reviews'))
        review = Review.objects.get()
        self.assertEqual((review.user, review.movie, review.status), (self.user, self.movie, 'Pending'))

    def test_user_cannot_forge_status_or_owner(self):
        c = self.login(self.user)
        c.post(reverse('reviews:submit_review_for_movie', args=[self.movie.pk]),
               {'rating': 5, 'comment': GOOD_COMMENT, 'status': 'Approved', 'user': self.other.pk})
        review = Review.objects.get()
        self.assertEqual((review.status, review.user), ('Pending', self.user))

    def test_invalid_submit_shows_errors_and_saves_nothing(self):
        c = self.login(self.user)
        resp = c.post(reverse('reviews:submit_review'), {'movie': '', 'rating': '', 'comment': 'short'})
        self.assertEqual(resp.status_code, 200)
        self.assertContains(resp, 'Please select the movie')
        self.assertContains(resp, 'Please choose a rating')
        self.assertContains(resp, 'at least 10 characters')
        self.assertEqual(Review.objects.count(), 0)

    def test_second_review_same_movie_refused(self):
        make_review(self.user, self.movie)
        resp = self.login(self.user).post(
            reverse('reviews:submit_review_for_movie', args=[self.movie.pk]),
            {'rating': 3, 'comment': GOOD_COMMENT})
        self.assertContains(resp, 'already reviewed')
        self.assertEqual(Review.objects.count(), 1)

    def test_edit_own_and_not_others(self):
        review = make_review(self.user, self.movie, Review.Status.APPROVED)
        url = reverse('reviews:edit_review', args=[review.pk])
        self.assertEqual(self.login(self.other).get(url).status_code, 403)
        self.assertEqual(self.login(self.other).post(url, {'rating': 1, 'comment': GOOD_COMMENT}).status_code, 403)
        self.assertEqual(self.login(self.admin).get(url).status_code, 403)
        c = self.login(self.user)
        self.assertContains(c.get(url), 'Edit Your Review')
        c.post(url, {'rating': 2, 'comment': 'Updated comment text goes here.'})
        review.refresh_from_db()
        self.assertEqual((review.status, review.rating), ('Pending', 2))
        self.assertEqual(c.get(reverse('reviews:edit_review', args=[9999])).status_code, 404)

    def test_edit_rejected_shows_note_then_resets(self):
        review = make_review(self.user, self.movie, Review.Status.REJECTED, note='Please add detail')
        c = self.login(self.user)
        url = reverse('reviews:edit_review', args=[review.pk])
        resp = c.get(url)
        self.assertContains(resp, 'Please add detail')
        self.assertContains(resp, 'Resubmit for Moderation')
        c.post(url, {'rating': 5, 'comment': 'Much better and more detailed now.'})
        review.refresh_from_db()
        self.assertEqual((review.status, review.rejection_message), ('Pending', ''))

    def test_submit_for_movie_when_rejected_resubmits(self):
        old = make_review(self.user, self.movie, Review.Status.REJECTED, note='bad')
        self.login(self.user).post(
            reverse('reviews:submit_review_for_movie', args=[self.movie.pk]),
            {'rating': 3, 'comment': 'Fresh attempt with a good comment.'})
        self.assertEqual(Review.objects.count(), 1)
        old.refresh_from_db()
        self.assertEqual((old.status, old.rejection_message, old.rating), ('Pending', '', 3))


class MyReviewsViewTests(BaseCase):
    def test_only_user_role(self):
        url = reverse('reviews:my_reviews')
        self.assertEqual(Client().get(url).status_code, 302)
        self.assertEqual(self.login(self.admin).get(url).status_code, 403)
        self.assertEqual(self.login(self.root).get(url).status_code, 403)
        self.assertEqual(self.login(self.user).get(url).status_code, 200)

    def test_lists_only_own_reviews_with_counts(self):
        make_review(self.user, self.movie, Review.Status.APPROVED, comment='Alice approved review here')
        make_review(self.user, self.movie2, Review.Status.REJECTED, note='Needs work', comment='Alice rejected review here')
        make_review(self.other, self.movie, Review.Status.PENDING, comment='Bobs private review text')
        resp = self.login(self.user).get(reverse('reviews:my_reviews'))
        self.assertContains(resp, 'Alice approved review here')
        self.assertContains(resp, 'Needs work')
        self.assertContains(resp, 'Revise &amp; Resubmit')
        self.assertNotContains(resp, 'Bobs private review text')
        self.assertEqual(resp.context['counts'],
                         {'total': 2, 'pending': 0, 'approved': 1, 'rejected': 1})

    def test_empty_state(self):
        self.assertContains(self.login(self.user).get(reverse('reviews:my_reviews')),
                            "haven't written any reviews yet")

    def test_html_in_comment_is_escaped(self):
        make_review(self.user, self.movie, comment='<script>alert(1)</script> hello there')
        resp = self.login(self.user).get(reverse('reviews:my_reviews'))
        self.assertNotContains(resp, '<script>alert(1)</script>')
        self.assertContains(resp, '&lt;script&gt;alert(1)&lt;/script&gt;')


class DeleteReviewTests(BaseCase):
    def test_user_deletes_own_only(self):
        mine = make_review(self.user, self.movie)
        theirs = make_review(self.other, self.movie)
        c = self.login(self.user)
        self.assertEqual(c.post(reverse('reviews:delete_review', args=[theirs.pk])).status_code, 403)
        self.assertTrue(Review.objects.filter(pk=theirs.pk).exists())
        resp = c.post(reverse('reviews:delete_review', args=[mine.pk]))
        self.assertRedirects(resp, reverse('reviews:my_reviews'))
        self.assertFalse(Review.objects.filter(pk=mine.pk).exists())

    def test_user_ajax_delete_other_is_403_json(self):
        theirs = make_review(self.other, self.movie)
        resp = self.login(self.user).post(reverse('reviews:delete_review', args=[theirs.pk]), **AJAX)
        self.assertEqual(resp.status_code, 403)
        self.assertFalse(resp.json()['ok'])

    def test_admin_cannot_delete(self):
        review = make_review(self.user, self.movie)
        resp = self.login(self.admin).post(reverse('reviews:delete_review', args=[review.pk]), **AJAX)
        self.assertEqual(resp.status_code, 403)
        self.assertTrue(Review.objects.filter(pk=review.pk).exists())

    def test_super_admin_deletes_any_ajax(self):
        review = make_review(self.user, self.movie)
        make_review(self.other, self.movie)
        resp = self.login(self.root).post(reverse('reviews:delete_review', args=[review.pk]), **AJAX)
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertTrue(data['ok'])
        self.assertEqual(data['deleted_review_id'], review.pk)
        self.assertEqual(data['counts']['total'], 1)

    def test_delete_missing_404_and_get_not_allowed_and_anonymous(self):
        c = self.login(self.root)
        self.assertEqual(c.post(reverse('reviews:delete_review', args=[9999]), **AJAX).status_code, 404)
        review = make_review(self.user, self.movie)
        self.assertEqual(c.get(reverse('reviews:delete_review', args=[review.pk])).status_code, 405)
        self.assertEqual(Client().post(reverse('reviews:delete_review', args=[review.pk]), **AJAX).status_code, 401)
        self.assertTrue(Review.objects.filter(pk=review.pk).exists())

    def test_super_admin_plain_post_redirects_to_manage(self):
        review = make_review(self.user, self.movie)
        resp = self.login(self.root).post(reverse('reviews:delete_review', args=[review.pk]))
        self.assertRedirects(resp, reverse('reviews:manage_reviews'))


# ---------------------------------------------------------------------------
class ManageReviewsViewTests(BaseCase):
    def setUp(self):
        super().setUp()
        self.pending = make_review(self.user, self.movie, Review.Status.PENDING, comment='pending review text here')
        self.approved = make_review(self.other, self.movie, Review.Status.APPROVED, comment='approved review text here')
        self.rejected = make_review(self.user, self.movie2, Review.Status.REJECTED, note='nope', comment='rejected review text here')
        self.url = reverse('reviews:manage_reviews')

    def test_access(self):
        self.assertEqual(Client().get(self.url).status_code, 302)
        self.assertEqual(self.login(self.user).get(self.url).status_code, 403)
        self.assertEqual(self.login(self.admin).get(self.url).status_code, 200)
        self.assertEqual(self.login(self.root).get(self.url).status_code, 200)

    def test_admin_sees_all_reviews_counts_no_filter_no_delete(self):
        resp = self.login(self.admin).get(self.url)
        for text in ('pending review text', 'approved review text', 'rejected review text'):
            self.assertContains(resp, text)
        self.assertEqual(resp.context['counts'], {'total': 3, 'pending': 1, 'approved': 1, 'rejected': 1})
        self.assertNotContains(resp, 'id="status-filter"')
        self.assertNotContains(resp, 'js-delete-review-form')
        self.assertContains(resp, 'value="accept"')

    def test_admin_cannot_use_status_filter(self):
        resp = self.login(self.admin).get(self.url + '?status=Pending')
        self.assertContains(resp, 'approved review text')
        self.assertEqual(resp.context['shown_count'], 3)

    def test_super_admin_filter_and_delete_buttons(self):
        c = self.login(self.root)
        resp = c.get(self.url)
        self.assertContains(resp, 'id="status-filter"')
        self.assertContains(resp, 'js-delete-review-form')
        resp = c.get(self.url + '?status=Approved')
        self.assertContains(resp, 'approved review text')
        self.assertNotContains(resp, 'pending review text')
        self.assertEqual(resp.context['shown_count'], 1)
        # invalid filter value is ignored
        self.assertEqual(c.get(self.url + '?status=Bogus').context['shown_count'], 3)

    def test_empty_state(self):
        Review.objects.all().delete()
        self.assertContains(self.login(self.admin).get(self.url), 'No reviews to show')


class ModerateAjaxTests(BaseCase):
    """AJAX #3: POST /reviews/<id>/moderate/"""

    def setUp(self):
        super().setUp()
        self.review = make_review(self.user, self.movie)
        self.url = reverse('reviews:moderate_review', args=[self.review.pk])

    def post(self, account, data, url=None):
        return self.login(account).post(url or self.url, data, **AJAX)

    def test_url_matches_contract(self):
        self.assertEqual(self.url, f'/reviews/{self.review.pk}/moderate/')

    def test_accept_by_admin(self):
        resp = self.post(self.admin, {'action': 'accept'})
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertTrue(data['ok'])
        self.assertEqual(data['review']['status'], 'Approved')
        self.assertEqual(data['counts'], {'total': 1, 'pending': 0, 'approved': 1, 'rejected': 0})
        self.review.refresh_from_db()
        self.assertEqual(self.review.status, 'Approved')

    def test_reject_by_super_admin_with_note(self):
        resp = self.post(self.root, {'action': 'reject', 'rejection_message': '  Too vague  '})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()['review'], {'id': self.review.pk, 'status': 'Rejected', 'rejection_message': 'Too vague'})
        self.review.refresh_from_db()
        self.assertEqual((self.review.status, self.review.rejection_message), ('Rejected', 'Too vague'))

    def test_reject_without_note_is_400_and_unchanged(self):
        for payload in ({'action': 'reject'}, {'action': 'reject', 'rejection_message': '   '}):
            resp = self.post(self.admin, payload)
            self.assertEqual(resp.status_code, 400)
            data = resp.json()
            self.assertFalse(data['ok'])
            self.assertEqual(data['error'], 'A rejection message is required.')
        self.review.refresh_from_db()
        self.assertEqual(self.review.status, 'Pending')

    def test_note_too_long_and_bad_action(self):
        self.assertEqual(self.post(self.admin, {'action': 'reject', 'rejection_message': 'x' * 301}).status_code, 400)
        self.assertEqual(self.post(self.admin, {'action': 'nuke'}).status_code, 400)
        self.assertEqual(self.post(self.admin, {}).status_code, 400)

    def test_only_pending_can_be_decided(self):
        self.post(self.admin, {'action': 'accept'})
        for payload in ({'action': 'accept'}, {'action': 'reject', 'rejection_message': 'late'}):
            resp = self.post(self.admin, payload)
            self.assertEqual(resp.status_code, 400)
            self.assertEqual(resp.json()['error'], 'Only Pending reviews can be accepted or rejected.')
        self.review.refresh_from_db()
        self.assertEqual((self.review.status, self.review.rejection_message), ('Approved', ''))

    def test_regular_user_forbidden(self):
        resp = self.post(self.user, {'action': 'accept'})
        self.assertEqual(resp.status_code, 403)
        self.assertFalse(resp.json()['ok'])
        self.review.refresh_from_db()
        self.assertEqual(self.review.status, 'Pending')

    def test_anonymous_gets_401_json(self):
        resp = Client().post(self.url, {'action': 'accept'}, **AJAX)
        self.assertEqual(resp.status_code, 401)
        self.assertFalse(resp.json()['ok'])

    def test_missing_review_404(self):
        resp = self.post(self.admin, {'action': 'accept'}, reverse('reviews:moderate_review', args=[9999]))
        self.assertEqual(resp.status_code, 404)
        self.assertFalse(resp.json()['ok'])

    def test_get_not_allowed(self):
        self.assertEqual(self.login(self.admin).get(self.url, **AJAX).status_code, 405)

    def test_csrf_enforced(self):
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.admin)
        resp = client.post(self.url, {'action': 'accept'}, **AJAX)
        self.assertEqual(resp.status_code, 403)
        self.review.refresh_from_db()
        self.assertEqual(self.review.status, 'Pending')

    def test_csrf_token_header_accepted(self):
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.admin)
        token = client.get(reverse('reviews:manage_reviews')).cookies['csrftoken'].value
        resp = client.post(self.url, {'action': 'accept'}, HTTP_X_CSRFTOKEN=token, **AJAX)
        self.assertEqual(resp.status_code, 200)

    def test_non_ajax_fallback_redirects_with_message(self):
        c = self.login(self.admin)
        resp = c.post(self.url, {'action': 'reject', 'rejection_message': ''})
        self.assertRedirects(resp, reverse('reviews:manage_reviews'))
        self.review.refresh_from_db()
        self.assertEqual(self.review.status, 'Pending')
        resp = c.post(self.url, {'action': 'accept'}, follow=True)
        self.assertContains(resp, 'approved and is now public')


# ---------------------------------------------------------------------------
class TemplateTagTests(BaseCase):
    def render(self, source, user, **ctx):
        request = RequestFactory().get('/movies/1/')
        request.user = user
        from django.template.context_processors import csrf
        context = Context({'request': request, 'movie': self.movie, **ctx, **csrf(request)})
        return Template('{% load review_tags %}' + source).render(context)

    def test_approved_list_shows_only_approved(self):
        make_review(self.user, self.movie, Review.Status.APPROVED, comment='visible approved comment')
        make_review(self.other, self.movie, Review.Status.PENDING, comment='hidden pending comment')
        html = self.render('{% approved_reviews_list movie %}', self.user)
        self.assertIn('visible approved comment', html)
        self.assertNotIn('hidden pending comment', html)

    def test_approved_list_empty(self):
        self.assertIn('No approved reviews yet', self.render('{% approved_reviews_list movie %}', self.user))

    def test_panel_form_for_user_without_review(self):
        html = self.render('{% review_panel movie %}', self.user)
        self.assertIn('Write a review', html)
        self.assertIn(f'/reviews/submit/{self.movie.pk}/', html)
        self.assertIn('csrfmiddlewaretoken', html)

    def test_panel_status_for_user_with_review(self):
        make_review(self.user, self.movie, Review.Status.REJECTED, note='add detail please')
        html = self.render('{% review_panel movie %}', self.user)
        self.assertIn('add detail please', html)
        self.assertIn('Revise', html)
        self.assertNotIn('Write a review', html)

    def test_panel_for_admin_and_visitor_has_no_form(self):
        from django.contrib.auth.models import AnonymousUser
        self.assertIn('Only registered users', self.render('{% review_panel movie %}', self.admin))
        html = self.render('{% review_panel movie %}', AnonymousUser())
        self.assertIn('log in', html)
        self.assertNotIn('<form', html)


class IntegrationTests(BaseCase):
    def test_navbar_links_resolve_for_all_roles(self):
        home = reverse('home')
        self.assertContains(self.login(self.user).get(home), reverse('reviews:my_reviews'))
        self.assertContains(self.login(self.admin).get(home), reverse('reviews:manage_reviews'))
        self.assertContains(self.login(self.root).get(home), reverse('reviews:manage_reviews'))

    def test_super_dashboard_counts_reviews(self):
        make_review(self.user, self.movie, Review.Status.PENDING)
        make_review(self.other, self.movie, Review.Status.APPROVED)
        resp = self.login(self.root).get(reverse('accounts:super_dashboard'))
        self.assertEqual(resp.context['pending_reviews_count'], 1)
        self.assertEqual(resp.context['approved_reviews_count'], 1)

    def test_admin_dashboard_and_movie_delete_cascade(self):
        make_review(self.user, self.movie)
        self.assertEqual(self.login(self.admin).get(reverse('movies:admin_dashboard')).status_code, 200)
        resp = self.login(self.admin).post(reverse('movies:delete_movie', args=[self.movie.pk]), **AJAX)
        self.assertEqual(resp.json()['deleted_reviews_count'], 1)
        self.assertEqual(Review.objects.count(), 0)

    def test_deleting_admin_does_not_touch_reviews_and_deleting_user_cascades(self):
        make_review(self.user, self.movie)
        self.login(self.root).post(reverse('movies:delete_admin', args=[self.admin.pk]), **AJAX)
        self.assertEqual(Review.objects.count(), 1)
        self.user.delete()
        self.assertEqual(Review.objects.count(), 0)

    def test_no_django_admin(self):
        self.assertEqual(Client().get('/admin/').status_code, 404)
