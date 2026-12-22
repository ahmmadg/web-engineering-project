"""User catalog, movie details, and Super Admin user management views (Member 2: Mostafa Raafat)."""

from django.contrib import messages
from django.contrib.auth import get_user_model
from django.db.models import Avg, Count, Q
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse
from django.views.decorators.http import require_GET, require_POST

from accounts.decorators import is_ajax_request, role_required
from reviews.forms import ReviewForm
from reviews.models import Review

from .models import Movie

User = get_user_model()


def _parse_movie_filters(params):
    """Extract and validate movie search/filter parameters from request.GET."""
    filters = {
        'id': (params.get('id') or '').strip(),
        'title': (params.get('title') or '').strip(),
        'genre': (params.get('genre') or '').strip(),
        'release_year': (params.get('release_year') or '').strip(),
        'director': (params.get('director') or '').strip(),
    }
    errors = []

    movie_id = None
    if filters['id']:
        try:
            movie_id = int(filters['id'])
            if movie_id < 1:
                errors.append('Movie ID must be a positive number.')
        except ValueError:
            errors.append('Movie ID must be a valid number.')

    release_year = None
    if filters['release_year']:
        try:
            release_year = int(filters['release_year'])
        except ValueError:
            errors.append('Release year must be a valid number.')

    return filters, movie_id, release_year, errors


def _get_filtered_movies(filters, movie_id, release_year):
    """Return annotated Movie queryset filtered with Django Q objects."""
    query = Q()
    if movie_id is not None:
        query &= Q(id=movie_id)
    if filters['title']:
        query &= Q(title__icontains=filters['title'])
    if filters['genre']:
        query &= Q(genre=filters['genre'])
    if release_year is not None:
        query &= Q(release_year=release_year)
    if filters['director']:
        query &= Q(director__icontains=filters['director'])

    return (
        Movie.objects.filter(query)
        .annotate(
            avg_rating=Avg(
                'reviews__rating',
                filter=Q(reviews__status=Review.Status.APPROVED),
            ),
            review_count=Count(
                'reviews',
                filter=Q(reviews__status=Review.Status.APPROVED),
            ),
        )
        .order_by('id')
    )


@role_required(['user'])
@require_GET
def movies_list_view(request):
    """Browse movies with combined search/filter and live AJAX support."""
    filters, movie_id, release_year, errors = _parse_movie_filters(request.GET)
    if errors:
        for err in errors:
            messages.error(request, err)
        movies = Movie.objects.none()
    else:
        movies = _get_filtered_movies(filters, movie_id, release_year)

    has_filters = any(filters.values())
    return render(
        request,
        'movies/movies_list.html',
        {
            'movies': movies,
            'genres': Movie.Genre.choices,
            'filters': filters,
            'has_filters': has_filters,
            'total_count': movies.count(),
        },
    )


@role_required(['user'])
@require_GET
def search_movies_api(request):
    """AJAX #2: Live movie search & filter returning JSON."""
    filters, movie_id, release_year, errors = _parse_movie_filters(request.GET)
    if errors:
        return JsonResponse({'ok': False, 'error': ' '.join(errors)}, status=400)

    movies = _get_filtered_movies(filters, movie_id, release_year)
    results = []
    for movie in movies:
        avg_val = round(float(movie.avg_rating), 1) if movie.avg_rating is not None else None
        results.append(
            {
                'id': movie.id,
                'title': movie.title,
                'genre': movie.genre,
                'release_year': movie.release_year,
                'director': movie.director,
                'description': movie.description,
                'monogram': movie.monogram,
                'avg_rating': avg_val,
                'review_count': movie.review_count,
                'detail_url': reverse('movies:movie_detail', args=[movie.id]),
            }
        )

    return JsonResponse(
        {
            'ok': True,
            'count': len(results),
            'movies': results,
        }
    )


@role_required(['user', 'admin', 'super_admin'])
@require_GET
def movie_detail_view(request, movie_id):
    """Show full movie details, live average rating, Approved reviews, and review form for users."""
    movie = get_object_or_404(Movie, pk=movie_id)
    approved_reviews = (
        movie.reviews.filter(status=Review.Status.APPROVED)
        .select_related('user')
        .order_by('-review_date', '-id')
    )
    stats = approved_reviews.aggregate(
        avg_rating=Avg('rating'),
        review_count=Count('id'),
    )
    avg_rating = round(float(stats['avg_rating']), 1) if stats['avg_rating'] is not None else None

    review_form = None
    existing_review = None
    if request.user.role == 'user':
        existing_review = (
            Review.objects.filter(user=request.user, movie=movie)
            .exclude(status=Review.Status.REJECTED)
            .first()
        )
        review_form = ReviewForm(user=request.user, movie=movie)

    return render(
        request,
        'movies/movie_detail.html',
        {
            'movie': movie,
            'approved_reviews': approved_reviews,
            'avg_rating': avg_rating,
            'review_count': stats['review_count'],
            'review_form': review_form,
            'existing_review': existing_review,
        },
    )


@role_required(['super_admin'])
@require_GET
def manage_users_view(request):
    """Super Admin: List and filter users by role and username."""
    role_filter = (request.GET.get('role') or '').strip()
    username_filter = (request.GET.get('username') or '').strip()

    query = Q()
    if role_filter:
        query &= Q(role=role_filter)
    if username_filter:
        query &= Q(username__icontains=username_filter)

    users = (
        User.objects.filter(query)
        .annotate(review_count=Count('reviews'))
        .order_by('id')
    )

    return render(
        request,
        'movies/manage_users.html',
        {
            'users': users,
            'role_choices': User.Role.choices,
            'filters': {
                'role': role_filter,
                'username': username_filter,
            },
            'has_filters': bool(role_filter or username_filter),
            'total_count': users.count(),
        },
    )


@role_required(['super_admin'])
@require_POST
def delete_user_view(request, user_id):
    """Super Admin: Delete a user (cascade-deletes reviews; blocks self and super_admin)."""
    target = User.objects.filter(pk=user_id).first()
    if target is None:
        if is_ajax_request(request):
            return JsonResponse({'ok': False, 'error': 'User not found.'}, status=404)
        messages.error(request, 'User not found.')
        return redirect('movies:manage_users')

    if target.pk == request.user.pk:
        error_msg = 'You cannot delete your own account.'
        if is_ajax_request(request):
            return JsonResponse({'ok': False, 'error': error_msg}, status=403)
        messages.error(request, error_msg)
        return redirect('movies:manage_users')

    if target.role == User.Role.SUPER_ADMIN:
        error_msg = 'Super Admin accounts cannot be deleted.'
        if is_ajax_request(request):
            return JsonResponse({'ok': False, 'error': error_msg}, status=403)
        messages.error(request, error_msg)
        return redirect('movies:manage_users')

    username = target.username
    target.delete()

    if is_ajax_request(request):
        return JsonResponse(
            {
                'ok': True,
                'deleted_id': user_id,
                'message': f'User "{username}" and their reviews were deleted.',
            }
        )

    messages.success(request, f'User "{username}" and their reviews were deleted.')
    return redirect('movies:manage_users')
