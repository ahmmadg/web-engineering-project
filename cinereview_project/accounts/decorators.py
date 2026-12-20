"""Shared RBAC decorator for CineReview Phase 3 (Member 1: Ahmad Hassan)."""

from functools import wraps

from django.conf import settings
from django.http import JsonResponse
from django.shortcuts import redirect, render
from django.urls import NoReverseMatch, reverse
from django.utils.http import urlencode


def is_ajax_request(request):
    """Detect plain fetch()/AJAX requests following the shared JSON contract."""
    accept = request.headers.get('Accept', '')
    x_requested_with = request.headers.get('X-Requested-With', '')
    return 'application/json' in accept or x_requested_with == 'XMLHttpRequest'


def normalize_role(role):
    """Normalize role identifiers (e.g. 'superAdmin' -> 'super_admin')."""
    if not isinstance(role, str):
        return ''
    normalized = role.strip().lower().replace('-', '_').replace(' ', '_')
    if normalized == 'superadmin':
        return 'super_admin'
    return normalized


def _get_login_url():
    login_url = getattr(settings, 'LOGIN_URL', 'accounts:login')
    try:
        return reverse(login_url)
    except NoReverseMatch:
        return login_url


def role_required(allowed_roles):
    """
    Restrict a view to users whose role is in `allowed_roles`.

    Shared Contract:
    - Unauthenticated users:
        * AJAX requests -> HTTP 401 JSON {'ok': False, 'error': '...'}
        * HTML requests -> redirect to Login with ?next=<current path>
    - Authenticated users with a disallowed role:
        * AJAX requests -> HTTP 403 JSON {'ok': False, 'error': '...'}
        * HTML requests -> render access_denied.html with HTTP 403
    """
    if isinstance(allowed_roles, str):
        allowed = {normalize_role(allowed_roles)}
    else:
        allowed = {normalize_role(role) for role in allowed_roles}

    if not allowed or '' in allowed:
        raise ValueError('allowed_roles must contain valid non-empty role names.')

    def decorator(view_func):
        @wraps(view_func)
        def wrapper(request, *args, **kwargs):
            if not request.user.is_authenticated:
                if is_ajax_request(request):
                    return JsonResponse(
                        {'ok': False, 'error': 'Authentication required.'},
                        status=401,
                    )
                login_url = _get_login_url()
                query = urlencode({'next': request.get_full_path()})
                return redirect(f'{login_url}?{query}')

            user_role = normalize_role(getattr(request.user, 'role', ''))
            if user_role not in allowed:
                if is_ajax_request(request):
                    return JsonResponse(
                        {
                            'ok': False,
                            'error': 'You do not have permission to perform this action.',
                        },
                        status=403,
                    )
                return render(
                    request,
                    'access_denied.html',
                    {
                        'required_roles': sorted(allowed),
                    },
                    status=403,
                )

            return view_func(request, *args, **kwargs)

        return wrapper

    return decorator
