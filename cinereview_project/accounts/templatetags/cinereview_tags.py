"""Template tags for safe cross-app URL resolution and role-based links."""

from django import template
from django.urls import NoReverseMatch, reverse

register = template.Library()


@register.simple_tag
def nav_url(url_name, fallback='#'):
    """Reverse a named URL, falling back gracefully when teammate apps are not merged."""
    for candidate in url_name.split('|'):
        candidate = candidate.strip()
        if not candidate:
            continue
        try:
            return reverse(candidate)
        except NoReverseMatch:
            continue
    return fallback


@register.simple_tag
def is_nav_active(request, target_path):
    """Return 'active' when the current request path matches the target path."""
    if not request or not target_path or target_path == '#':
        return ''
    current = request.path.rstrip('/') or '/'
    target = target_path.rstrip('/') or '/'
    return 'active' if current == target else ''
