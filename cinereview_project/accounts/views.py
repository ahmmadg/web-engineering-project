"""Views for CineReview Member 1 (Ahmad Hassan): home, auth, AJAX #1, super dashboard."""

from django.apps import apps
from django.contrib import messages
from django.contrib.auth import login as auth_login
from django.contrib.auth import logout as auth_logout
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db.models import Avg, Count, Q
from django.http import JsonResponse
from django.shortcuts import redirect, render
from django.urls import NoReverseMatch, reverse
from django.utils.http import url_has_allowed_host_and_scheme
from django.views.decorators.http import require_GET

from .decorators import role_required
from .forms import USERNAME_RE, LoginForm, SignUpForm
from .models import User


def _get_optional_model(app_label, model_name):
    """Return a teammate model if its app is installed, otherwise None."""
    if not apps.is_installed(app_label):
        return None
    try:
        return apps.get_model(app_label, model_name)
    except LookupError:
        return None


def _get_movie_detail_url(movie_id):
    """Resolve teammate movie detail URL safely, with a standard fallback path."""
    for name in ('movies:movie_detail', 'movies:detail'):
        try:
            return reverse(name, args=[movie_id])
        except NoReverseMatch:
            continue
    return f'/movies/{movie_id}/'


def home_view(request):
    """Render dynamic home page using Movie.objects (zero hardcoded movies)."""
    Movie = _get_optional_model('movies', 'Movie')
    Review = _get_optional_model('reviews', 'Review')

    movies = []
    total_movies_count = 0

    if Movie is not None:
        qs = Movie.objects.all()
        if Review is not None:
            approved_filter = Q(reviews__status__iexact='Approved')
            qs = qs.annotate(
                avg_rating=Avg('reviews__rating', filter=approved_filter),
                review_count=Count('reviews', filter=approved_filter),
            )
        total_movies_count = qs.count()
        movies = list(qs.order_by('-id')[:8])
        for movie in movies:
            movie.detail_url = _get_movie_detail_url(movie.id)
            if not hasattr(movie, 'avg_rating'):
                movie.avg_rating = None
            if not hasattr(movie, 'review_count'):
                movie.review_count = 0

    return render(
        request,
        'home.html',
        {
            'movies': movies,
            'total_movies_count': total_movies_count,
        },
    )


def signup_view(request):
    """User/Admin registration with server-side validation and hashed password storage."""
    if request.user.is_authenticated:
        return redirect(request.user.get_role_home())

    if request.method == 'POST':
        form = SignUpForm(request.POST)
        if form.is_valid():
            new_user = form.save()
            if new_user.admin_request_status == User.AdminRequestStatus.PENDING:
                messages.info(
                    request,
                    'Account created with User access. Your Administrator request is pending Super Admin approval.',
                )
            else:
                messages.success(
                    request,
                    'Account created successfully. Please log in with your new credentials.',
                )
            return redirect('accounts:login')
    else:
        form = SignUpForm()

    return render(request, 'accounts/signup.html', {'form': form})


def login_view(request):
    """Login via username or email; shows generic error on failure."""
    if request.user.is_authenticated:
        return redirect(request.user.get_role_home())

    next_url = request.POST.get('next') or request.GET.get('next') or ''

    if request.method == 'POST':
        form = LoginForm(request.POST)
        if form.is_valid():
            user = form.get_user()
            auth_login(request, user)
            if not form.cleaned_data.get('remember'):
                # Expire session when the browser closes.
                request.session.set_expiry(0)
            if next_url and url_has_allowed_host_and_scheme(
                url=next_url,
                allowed_hosts={request.get_host()},
                require_https=request.is_secure(),
            ):
                return redirect(next_url)
            return redirect(user.get_role_home())
    else:
        form = LoginForm()

    return render(
        request,
        'accounts/login.html',
        {
            'form': form,
            'next': next_url,
        },
    )


def logout_view(request):
    """Log out via POST (CSRF-protected); redirect to login page."""
    if request.method == 'POST':
        auth_logout(request)
        return redirect('accounts:login')
    return redirect('home')


def access_denied_view(request):
    """Render HTTP 403 access denied page."""
    return render(request, 'access_denied.html', status=403)


@role_required(['super_admin'])
def super_dashboard_view(request):
    """Super Admin dashboard displaying live ORM counts."""
    users_count = User.objects.filter(role=User.Role.USER).count()
    admins_count = User.objects.filter(
        role__in=[User.Role.ADMIN, User.Role.SUPER_ADMIN]
    ).count()
    pending_admin_requests_count = User.objects.filter(
        role=User.Role.USER,
        admin_request_status=User.AdminRequestStatus.PENDING,
    ).count()

    Movie = _get_optional_model('movies', 'Movie')
    Review = _get_optional_model('reviews', 'Review')

    movies_count = Movie.objects.count() if Movie is not None else 0

    if Review is not None:
        pending_reviews_count = Review.objects.filter(status__iexact='Pending').count()
        approved_reviews_count = Review.objects.filter(status__iexact='Approved').count()
        rejected_reviews_count = Review.objects.filter(status__iexact='Rejected').count()
    else:
        pending_reviews_count = 0
        approved_reviews_count = 0
        rejected_reviews_count = 0

    return render(
        request,
        'accounts/super_dashboard.html',
        {
            'users_count': users_count,
            'admins_count': admins_count,
            'pending_admin_requests_count': pending_admin_requests_count,
            'movies_count': movies_count,
            'pending_reviews_count': pending_reviews_count,
            'approved_reviews_count': approved_reviews_count,
            'rejected_reviews_count': rejected_reviews_count,
            'movies_app_installed': Movie is not None,
            'reviews_app_installed': Review is not None,
        },
    )


@require_GET
def check_availability_view(request):
    """
    AJAX #1: Live availability check for username or email on signup.html.

    GET /accounts/check-availability/?field=username|email&value=...
    Returns:
      - 200: {'ok': True, 'field': field, 'available': bool, 'message': str}
      - 400: {'ok': False, 'error': str}
    """
    field = (request.GET.get('field') or '').strip().lower()
    value = (request.GET.get('value') or '').strip()

    if field not in ('username', 'email'):
        return JsonResponse(
            {'ok': False, 'error': 'Invalid field. Expected "username" or "email".'},
            status=400,
        )

    if not value:
        return JsonResponse(
            {'ok': False, 'error': f'Please enter a {field}.'},
            status=400,
        )

    if field == 'username':
        if not USERNAME_RE.match(value):
            return JsonResponse(
                {'ok': False, 'error': 'Use 3 to 20 letters, numbers, or underscores.'},
                status=400,
            )
        exists = User.objects.filter(username__iexact=value).exists()
        if exists:
            return JsonResponse(
                {
                    'ok': True,
                    'field': 'username',
                    'available': False,
                    'message': 'That username is already taken.',
                }
            )
        return JsonResponse(
            {
                'ok': True,
                'field': 'username',
                'available': True,
                'message': 'Username is available.',
            }
        )

    # field == 'email'
    try:
        validate_email(value)
    except ValidationError:
        return JsonResponse(
            {'ok': False, 'error': 'Enter a valid email address.'},
            status=400,
        )

    exists = User.objects.filter(email__iexact=value).exists()
    if exists:
        return JsonResponse(
            {
                'ok': True,
                'field': 'email',
                'available': False,
                'message': 'That email address is already registered.',
            }
        )
    return JsonResponse(
        {
            'ok': True,
            'field': 'email',
            'available': True,
            'message': 'Email address is available.',
        }
    )
