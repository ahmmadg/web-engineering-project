"""Template tags so Member 2 can plug reviews into Movie Details in two lines.

    {% load review_tags %}
    {% approved_reviews_list movie %}     {# Approved reviews only #}
    {% review_panel movie %}              {# review form / status for role "user" #}
"""

from django import template
from django.urls import NoReverseMatch, reverse

from reviews.forms import ReviewForm
from reviews.models import RATING_MAX, Review

register = template.Library()


@register.simple_tag
def movie_url(movie):
    """Movie Details URL (Member 2's route), with the contract path as fallback."""
    for name in ('movies:movie_detail', 'movies:detail'):
        try:
            return reverse(name, args=[movie.pk])
        except NoReverseMatch:
            continue
    return f'/movies/{movie.pk}/'


@register.simple_tag
def approved_reviews(movie):
    """Approved reviews of a movie, newest first: ``{% approved_reviews movie as items %}``."""
    return Review.objects.approved().filter(movie=movie).select_related('user')


@register.inclusion_tag('reviews/_stars.html')
def rating_stars(rating):
    rating = max(0, min(int(rating or 0), RATING_MAX))
    return {
        'rating': rating,
        'filled': '★' * rating,
        'empty': '☆' * (RATING_MAX - rating),
    }


@register.inclusion_tag('reviews/_approved_list.html')
def approved_reviews_list(movie):
    return {'reviews': approved_reviews(movie)}


@register.inclusion_tag('reviews/_review_panel.html', takes_context=True)
def review_panel(context, movie):
    """Review form (or the user's current review status) for the Movie Details page."""
    request = context.get('request')
    user = getattr(request, 'user', None)
    is_user_role = bool(user and user.is_authenticated and getattr(user, 'role', '') == 'user')

    panel = {
        'movie': movie,
        'request': request,
        'csrf_token': context.get('csrf_token'),
        'is_user_role': is_user_role,
        'is_visitor': not (user and user.is_authenticated),
        'review': None,
        'form': None,
    }
    if is_user_role:
        panel['review'] = Review.objects.filter(user=user, movie=movie).first()
        if panel['review'] is None:
            panel['form'] = ReviewForm(user=user, movie=movie)
    return panel
