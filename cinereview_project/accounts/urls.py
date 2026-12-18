"""URL routes for accounts app (Member 1: Ahmad Hassan)."""

from django.urls import path

from . import views

app_name = 'accounts'

urlpatterns = [
    path('signup/', views.signup_view, name='signup'),
    path('login/', views.login_view, name='login'),
    path('logout/', views.logout_view, name='logout'),
    path('super-dashboard/', views.super_dashboard_view, name='super_dashboard'),
    path('check-availability/', views.check_availability_view, name='check_availability'),
    path('access-denied/', views.access_denied_view, name='access_denied'),
]
