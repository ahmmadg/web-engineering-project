"""Review views for CineReview Phase 3 (Member 3: Malak Hany).

* submit / edit / delete / my reviews   -> role ``user``
* manage reviews + AJAX #3 moderation   -> roles ``admin`` and ``super_admin``
* delete any review                     -> role ``super_admin`` (and own reviews for ``user``)
"""

from django.contrib import messages
from django.db import transaction
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.http import require_GET, require_POST

from accounts.decorators import is_ajax_request, role_required
from movies.models import Movie

from .forms import ModerationForm, ReviewForm
from .models import Review

OUTCOME_MESSAGES = {
    'created': 'Your review was submitted and is waiting for moderation.',
    'updated': 'Your review was updated and is waiting for moderation again.',
    'resubmitted': 'Your review was resubmitted and is waiting for moderation.',
    'unchanged': 'Nothing was changed.',
}


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _review_payload(review):
    """Small JSON-safe description of a review for AJAX responses."""
    return {
        'id': review.id,
        'status': review.status,
        'rejection_message': review.rejection_message,
    }


def _json_error(message, status=400, **extra):
    return JsonResponse({'ok': False, 'error': message, **extra}, status=status)


def _render_review_form(request, form, movie, review=None):
    return render(
        request,
        'reviews/submit_review.html',
        {
            'form': form,
            'movie': movie,
            'review': review,
            'is_edit': review is not None,
            'is_resubmit': review is not None and review.is_rejected,
        },
    )


# ---------------------------------------------------------------------------
# Users: submit, edit, delete, list
# ---------------------------------------------------------------------------
@role_required(['user'])
def submit_review_view(request, movie_id=None):
    """Write a review. With ``movie_id`` the movie is fixed, otherwise the user picks one."""
    movie = get_object_or_404(Movie, pk=movie_id) if movie_id is not None else None

    # /reviews/submit/?movie_id=3 pre-selects movie 3 in the drop-down.
    preselected = request.GET.get('movie_id') if movie is None else None

    if request.method == 'POST':
        form = ReviewForm(request.POST, user=request.user, movie=movie)
        if form.is_valid():
            _review, outcome = form.save_review()
            messages.success(request, OUTCOME_MESSAGES[outcome])
            return redirect('reviews:my_reviews')
    else:
        initial = {'movie': preselected} if preselected else None
        form = ReviewForm(user=request.user, movie=movie, initial=initial)

    return _render_review_form(request, form, movie)


@role_required(['user'])
def edit_review_view(request, review_id):
    """Edit (or revise & resubmit) one of the user's OWN reviews."""
    review = get_object_or_404(Review.objects.select_related('movie'), pk=review_id)
    if review.user_id != request.user.id:
        return render(request, 'access_denied.html', {'required_roles': ['owner']}, status=403)

    if request.method == 'POST':
        form = ReviewForm(request.POST, instance=review, user=request.user, movie=review.movie)
        if form.is_valid():
            _review, outcome = form.save_review()
            messages.success(request, OUTCOME_MESSAGES[outcome])
            return redirect('reviews:my_reviews')
    else:
        form = ReviewForm(instance=review, user=request.user, movie=review.movie)

    return _render_review_form(request, form, review.movie, review=review)


@role_required(['user'])
@require_GET
def my_reviews_view(request):
    """Every review of the logged-in user (all statuses) + status counters."""
    reviews = Review.objects.filter(user=request.user).select_related('movie')
    counts = Review.objects.filter(user=request.user).status_counts()
    return render(
        request,
        'reviews/my_reviews.html',
        {'reviews': reviews, 'counts': counts},
    )


@role_required(['user', 'super_admin'])
@require_POST
def delete_review_view(request, review_id):
    """A user deletes THEIR OWN review; a super admin may delete ANY review.

    Works as a normal POST (redirect + flash message) and as AJAX (JSON).
    """
    review = Review.objects.select_related('movie').filter(pk=review_id).first()
    ajax = is_ajax_request(request)

    if review is None:
        if ajax:
            return _json_error('This review does not exist.', 404)
        messages.error(request, 'This review does not exist.')
        return redirect(_after_delete_url(request))

    if request.user.role == 'user' and review.user_id != request.user.id:
        if ajax:
            return _json_error('You can only delete your own reviews.', 403)
        return render(request, 'access_denied.html', {'required_roles': ['owner']}, status=403)

    review.delete()
    message = 'The review was deleted.'

    if ajax:
        return JsonResponse(
            {
                'ok': True,
                'message': message,
                'deleted_review_id': review_id,
                'counts': Review.objects.status_counts(),
            }
        )

    messages.success(request, message)
    return redirect(_after_delete_url(request))


def _after_delete_url(request):
    return 'reviews:manage_reviews' if request.user.role == 'super_admin' else 'reviews:my_reviews'


# ---------------------------------------------------------------------------
# Admins: manage + moderate
# ---------------------------------------------------------------------------
@role_required(['admin', 'super_admin'])
@require_GET
def manage_reviews_view(request):
    """All reviews with moderation buttons. Super admin also gets the status filter."""
    is_super = request.user.role == 'super_admin'
    reviews = Review.objects.select_related('user', 'movie')

    selected_status = ''
    if is_super:
        requested = request.GET.get('status', '')
        if requested in Review.Status.values:
            selected_status = requested
            reviews = reviews.filter(status=selected_status)

    return render(
        request,
        'reviews/manage_reviews.html',
        {
            'reviews': reviews,
            'counts': Review.objects.status_counts(),
            'shown_count': reviews.count(),
            'is_super': is_super,
            'selected_status': selected_status,
            'status_choices': Review.Status.choices,
        },
    )


@role_required(['admin', 'super_admin'])
@require_POST
def moderate_review_view(request, review_id):
    """AJAX #3 (and plain-POST fallback): Accept / Reject a PENDING review.

    POST /reviews/<id>/moderate/   fields: action=accept|reject, rejection_message
    Success -> {'ok': True, 'message', 'review': {...}, 'counts': {...}}
    Failure -> {'ok': False, 'error': '...'} with status 400 / 403 / 404
    """
    ajax = is_ajax_request(request)

    def respond_error(message, status, **extra):
        if ajax:
            return _json_error(message, status, **extra)
        messages.error(request, message)
        return redirect('reviews:manage_reviews')

    if not Review.objects.filter(pk=review_id).exists():
        return respond_error('This review does not exist.', 404)

    form = ModerationForm(request.POST)
    if not form.is_valid():
        errors = {field: errs[0] for field, errs in form.errors.items()}
        return respond_error(form.first_error(), 400, errors=errors)

    action = form.cleaned_data['action']
    if action == 'accept':
        new_status, note = Review.Status.APPROVED, ''
    else:
        new_status, note = Review.Status.REJECTED, form.cleaned_data['rejection_message']

    # Atomic "only if still Pending": two admins cannot decide the same review twice.
    with transaction.atomic():
        changed = Review.objects.filter(pk=review_id, status=Review.Status.PENDING).update(
            status=new_status,
            rejection_message=note,
        )
    if not changed:
        return respond_error('Only Pending reviews can be accepted or rejected.', 400)

    review = Review.objects.get(pk=review_id)
    message = (
        'The review was approved and is now public.'
        if action == 'accept'
        else 'The review was rejected and the author will see your message.'
    )

    if ajax:
        return JsonResponse(
            {
                'ok': True,
                'message': message,
                'review': _review_payload(review),
                'counts': Review.objects.status_counts(),
            }
        )

    messages.success(request, message)
    return redirect('reviews:manage_reviews')
