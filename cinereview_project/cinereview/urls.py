"""
URL configuration for cinereview project.

NOTE: /admin/ (Django Admin) is intentionally NOT included per Phase 3 rule #2.
"""

from django.conf import settings
from django.urls import include, path

from accounts import views as account_views

urlpatterns = [
    path('', account_views.home_view, name='home'),
    path('accounts/', include('accounts.urls')),
    path('access-denied/', account_views.access_denied_view, name='access_denied'),
]

# Automatically include teammate app URLs once merged.
if 'movies' in settings.INSTALLED_APPS:
    urlpatterns.append(path('movies/', include('movies.urls')))

if 'reviews' in settings.INSTALLED_APPS:
    urlpatterns.append(path('reviews/', include('reviews.urls')))
