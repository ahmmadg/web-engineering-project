"""Admin & Super Admin views for movies app (Member 4: Moneer Magdi)."""

from django.apps import apps
from django.contrib import messages
from django.contrib.auth import get_user_model
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import NoReverseMatch, reverse
from django.views.decorators.http import require_GET, require_POST

from accounts.decorators import is_ajax_request, role_required

from .forms import MovieForm
from .models import Movie

User = get_user_model()


def _get_review_model():
    """Return reviews.Review model if Member 3's app is installed, otherwise None."""
    if not apps.is_installed('reviews'):
        return None
    try:
        return apps.get_model('reviews', 'Review')
    except LookupError:
        return None


def _get_movie_detail_url(movie_id):
    """Resolve Member 2's movie_detail URL safely once merged."""
    for name in ('movies:movie_detail', 'movies:detail'):
        try:
            return reverse(name, args=[movie_id])
        except NoReverseMatch:
            continue
    return None


@role_required(['admin', 'super_admin'])
@require_GET
def manage_movies_view(request):
    """List all movies with View, Edit, Delete, and Add Movie actions."""
    movies = list(Movie.objects.select_related('created_by').order_by('id'))
    review_model = _get_review_model()

    for movie in movies:
        movie.detail_url = _get_movie_detail_url(movie.id)
        movie.review_count = (
            review_model.objects.filter(movie_id=movie.id).count()
            if review_model is not None
            else 0
        )

    return render(
        request,
        'movies/manage_movies.html',
        {
            'movies': movies,
            'movies_count': len(movies),
            'detail_route_ready': _get_movie_detail_url(movies[0].id) is not None if movies else False,
        },
    )


@role_required(['admin', 'super_admin'])
@require_GET
def admin_dashboard_view(request):
    """Live KPI overview dashboard for Admin and Super Admin."""
    movies = Movie.objects.all()
    movies_count = movies.count()
    genres_count = movies.values('genre').distinct().count()

    users_count = User.objects.count()
    admins_count = User.objects.filter(
        role__in=[User.Role.ADMIN, User.Role.SUPER_ADMIN]
    ).count()

    review_model = _get_review_model()
    if review_model is not None:
        reviews_count = review_model.objects.count()
        pending_count = review_model.objects.filter(status__iexact='Pending').count()
        approved_count = review_model.objects.filter(status__iexact='Approved').count()
        rejected_count = review_model.objects.filter(status__iexact='Rejected').count()
        recent_reviews = list(
            review_model.objects.select_related('user', 'movie').order_by('-id')[:4]
        )
    else:
        reviews_count = 0
        pending_count = 0
        approved_count = 0
        rejected_count = 0
        recent_reviews = []

    recent_movies = list(Movie.objects.select_related('created_by').order_by('-id')[:4])

    activity = []
    for review in recent_reviews:
        status = str(getattr(review, 'status', 'Pending'))
        dot_class = (
            'adm-log-dot--success'
            if status == 'Approved'
            else 'adm-log-dot--danger'
            if status == 'Rejected'
            else 'adm-log-dot--warning'
        )
        tag_class = 'adm-log-tag--reject' if status == 'Rejected' else 'adm-log-tag--review'
        activity.append(
            {
                'dot_class': dot_class,
                'time': str(getattr(review, 'review_date', 'Recent')),
                'text': (
                    f'{review.user.username} review #{review.id} on '
                    f'"{review.movie.title}" ({review.rating}/5)'
                ),
                'tag': status,
                'tag_class': tag_class,
            }
        )

    for movie in recent_movies:
        activity.append(
            {
                'dot_class': 'adm-log-dot--info',
                'time': f'ID #{movie.id}',
                'text': f'Movie "{movie.title}" ({movie.release_year}) in {movie.genre}',
                'tag': 'Catalog Entry',
                'tag_class': 'adm-log-tag--movie',
            }
        )

    return render(
        request,
        'movies/admin_dashboard.html',
        {
            'movies_count': movies_count,
            'genres_count': genres_count,
            'reviews_count': reviews_count,
            'pending_count': pending_count,
            'approved_count': approved_count,
            'rejected_count': rejected_count,
            'users_count': users_count,
            'admins_count': admins_count,
            'activity': activity[:6],
        },
    )


@role_required(['admin', 'super_admin'])
def add_movie_view(request):
    """Create a new movie record with server-side MovieForm validation."""
    if request.method == 'POST':
        form = MovieForm(request.POST)
        if form.is_valid():
            movie = form.save(commit=False)
            movie.created_by = request.user
            movie.save()
            messages.success(request, f'Added "{movie.title}" ({movie.release_year}) to the catalog.')
            return redirect('movies:manage_movies')
    else:
        form = MovieForm()

    return render(
        request,
        'movies/movie_form.html',
        {
            'form': form,
            'is_edit': False,
            'movie': None,
            'max_year': form.max_year,
        },
    )


@role_required(['admin', 'super_admin'])
def edit_movie_view(request, movie_id):
    """Edit an existing movie record pre-filled from the database."""
    movie = get_object_or_404(Movie, pk=movie_id)

    if request.method == 'POST':
        form = MovieForm(request.POST, instance=movie)
        if form.is_valid():
            updated = form.save()
            messages.success(request, f'Updated "{updated.title}" ({updated.release_year}).')
            return redirect('movies:manage_movies')
    else:
        form = MovieForm(instance=movie)

    review_model = _get_review_model()
    review_count = (
        review_model.objects.filter(movie_id=movie.id).count()
        if review_model is not None
        else 0
    )

    return render(
        request,
        'movies/movie_form.html',
        {
            'form': form,
            'is_edit': True,
            'movie': movie,
            'max_year': form.max_year,
            'detail_url': _get_movie_detail_url(movie.id),
            'review_count': review_count,
        },
    )


@role_required(['admin', 'super_admin'])
@require_POST
def delete_movie_view(request, movie_id):
    """
    AJAX #4 & POST fallback: Delete a movie (ORM cascades all its reviews).
    """
    movie = Movie.objects.filter(pk=movie_id).first()
    if movie is None:
        if is_ajax_request(request):
            return JsonResponse(
                {'ok': False, 'error': f'Movie #{movie_id} was not found.'},
                status=404,
            )
        messages.error(request, f'Movie #{movie_id} was not found.')
        return redirect('movies:manage_movies')

    review_model = _get_review_model()
    deleted_reviews_count = (
        review_model.objects.filter(movie_id=movie.id).count()
        if review_model is not None
        else 0
    )

    title = movie.title
    movie.delete()
    remaining_count = Movie.objects.count()
    msg = (
        f'Deleted "{title}" and {deleted_reviews_count} associated review(s).'
    )

    if is_ajax_request(request):
        return JsonResponse(
            {
                'ok': True,
                'deleted_movie_id': movie_id,
                'deleted_reviews_count': deleted_reviews_count,
                'remaining_count': remaining_count,
                'message': msg,
            }
        )

    messages.success(request, msg)
    return redirect('movies:manage_movies')


@role_required(['super_admin'])
@require_GET
def manage_admins_view(request):
    """Super Admin view listing pending admin requests, regular admins, and standard users."""
    pending_requests = list(
        User.objects.filter(
            role=User.Role.USER,
            admin_request_status=User.AdminRequestStatus.PENDING,
        ).order_by('id')
    )
    admins = list(User.objects.filter(role=User.Role.ADMIN).order_by('id'))
    standard_users = list(
        User.objects.filter(role=User.Role.USER)
        .exclude(admin_request_status=User.AdminRequestStatus.PENDING)
        .order_by('id')
    )

    return render(
        request,
        'movies/manage_admins.html',
        {
            'pending_requests': pending_requests,
            'pending_requests_count': len(pending_requests),
            'admins': admins,
            'standard_users': standard_users,
            'admins_count': len(admins),
            'users_count': len(standard_users),
        },
    )


@role_required(['super_admin'])
@require_POST
def approve_admin_request_view(request, user_id):
    """AJAX #4 & POST fallback: Approve a pending Administrator request."""
    target = User.objects.filter(pk=user_id).first()
    if target is None:
        return _admin_role_response(request, False, 'User account not found.', 404)

    if (
        target.role != User.Role.USER
        or target.admin_request_status != User.AdminRequestStatus.PENDING
    ):
        return _admin_role_response(
            request,
            False,
            'This account does not have a pending Administrator request.',
            400,
        )

    target.role = User.Role.ADMIN
    target.admin_request_status = User.AdminRequestStatus.APPROVED
    target.save(update_fields=['role', 'admin_request_status'])
    return _admin_role_response(
        request,
        True,
        f'Approved Administrator request for "{target.username}".',
        200,
        extra={
            'user': {
                'id': target.id,
                'username': target.username,
                'email': target.email,
                'role': target.role,
                'admin_request_status': target.admin_request_status,
            }
        },
    )


@role_required(['super_admin'])
@require_POST
def reject_admin_request_view(request, user_id):
    """AJAX #4 & POST fallback: Reject a pending Administrator request."""
    target = User.objects.filter(pk=user_id).first()
    if target is None:
        return _admin_role_response(request, False, 'User account not found.', 404)

    if (
        target.role != User.Role.USER
        or target.admin_request_status != User.AdminRequestStatus.PENDING
    ):
        return _admin_role_response(
            request,
            False,
            'This account does not have a pending Administrator request.',
            400,
        )

    target.admin_request_status = User.AdminRequestStatus.REJECTED
    target.save(update_fields=['admin_request_status'])
    return _admin_role_response(
        request,
        True,
        f'Rejected Administrator request for "{target.username}". Account remains a standard User.',
        200,
        extra={
            'user': {
                'id': target.id,
                'username': target.username,
                'email': target.email,
                'role': target.role,
                'admin_request_status': target.admin_request_status,
            }
        },
    )


@role_required(['super_admin'])
@require_POST
def promote_user_view(request, user_id):
    """AJAX #4 & POST fallback: Promote a standard user to Administrator."""
    target = User.objects.filter(pk=user_id).first()
    if target is None:
        return _admin_role_response(request, False, 'User account not found.', 404)

    if target.role != User.Role.USER:
        return _admin_role_response(
            request,
            False,
            'Only standard user accounts can be promoted to Administrator.',
            400,
        )

    target.role = User.Role.ADMIN
    target.admin_request_status = User.AdminRequestStatus.APPROVED
    target.save(update_fields=['role', 'admin_request_status'])
    return _admin_role_response(
        request,
        True,
        f'Promoted "{target.username}" to Administrator.',
        200,
        extra={
            'user': {
                'id': target.id,
                'username': target.username,
                'email': target.email,
                'role': target.role,
            }
        },
    )


@role_required(['super_admin'])
@require_POST
def demote_admin_view(request, user_id):
    """AJAX #4 & POST fallback: Demote a regular Administrator to standard User."""
    target = User.objects.filter(pk=user_id).first()
    if target is None:
        return _admin_role_response(request, False, 'Account not found.', 404)

    if target.id == request.user.id or target.role != User.Role.ADMIN:
        return _admin_role_response(
            request,
            False,
            'Only regular administrator accounts can be demoted.',
            403 if target.role == User.Role.SUPER_ADMIN else 400,
        )

    target.role = User.Role.USER
    target.admin_request_status = User.AdminRequestStatus.NONE
    target.save(update_fields=['role', 'admin_request_status'])
    return _admin_role_response(
        request,
        True,
        f'Demoted "{target.username}" to standard User.',
        200,
        extra={
            'user': {
                'id': target.id,
                'username': target.username,
                'email': target.email,
                'role': target.role,
            }
        },
    )


@role_required(['super_admin'])
@require_POST
def delete_admin_view(request, user_id):
    """
    AJAX #4 & POST fallback: Delete a regular Administrator account.
    Movies created by this admin are preserved (created_by=NULL via SET_NULL).
    """
    target = User.objects.filter(pk=user_id).first()
    if target is None:
        return _admin_role_response(request, False, 'Administrator account not found.', 404)

    if target.id == request.user.id or target.role != User.Role.ADMIN:
        return _admin_role_response(
            request,
            False,
            'Only regular administrator accounts can be deleted here.',
            403 if target.role == User.Role.SUPER_ADMIN else 400,
        )

    username = target.username
    target.delete()
    return _admin_role_response(
        request,
        True,
        f'Deleted administrator "{username}". Their created movies remain in the catalog.',
        200,
        extra={'deleted_user_id': user_id},
    )


def _admin_role_response(request, ok, message, status=200, extra=None):
    """Return consistent JSON for AJAX requests or redirect with flash message for HTML."""
    if is_ajax_request(request):
        payload = {'ok': ok}
        if ok:
            payload['message'] = message
            payload['pending_requests_count'] = User.objects.filter(
                role=User.Role.USER,
                admin_request_status=User.AdminRequestStatus.PENDING,
            ).count()
            payload['admins_count'] = User.objects.filter(role=User.Role.ADMIN).count()
            payload['users_count'] = (
                User.objects.filter(role=User.Role.USER)
                .exclude(admin_request_status=User.AdminRequestStatus.PENDING)
                .count()
            )
            if extra:
                payload.update(extra)
        else:
            payload['error'] = message
        return JsonResponse(payload, status=status)

    if ok:
        messages.success(request, message)
    else:
        messages.error(request, message)
    return redirect('movies:manage_admins')
