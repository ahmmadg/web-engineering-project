"""URL routes for movies app (app_name='movies')."""

from django.urls import path

from . import views_admin, views_user

app_name = 'movies'

urlpatterns = [
    # Member 4 (Moneer): Admin Movie CRUD & Dashboard
    path('admin/', views_admin.manage_movies_view, name='manage_movies'),
    path('admin/dashboard/', views_admin.admin_dashboard_view, name='admin_dashboard'),
    path('admin/add/', views_admin.add_movie_view, name='add_movie'),
    path('admin/<int:movie_id>/edit/', views_admin.edit_movie_view, name='edit_movie'),
    path('admin/<int:movie_id>/delete/', views_admin.delete_movie_view, name='delete_movie'),

    # Member 4 (Moneer): Super Admin — Manage Admins & Pending Approval Queue
    path('manage-admins/', views_admin.manage_admins_view, name='manage_admins'),
    path('manage-admins/<int:user_id>/approve-request/', views_admin.approve_admin_request_view, name='approve_admin_request'),
    path('manage-admins/<int:user_id>/reject-request/', views_admin.reject_admin_request_view, name='reject_admin_request'),
    path('manage-admins/<int:user_id>/promote/', views_admin.promote_user_view, name='promote_user'),
    path('manage-admins/<int:user_id>/demote/', views_admin.demote_admin_view, name='demote_admin'),
    path('manage-admins/<int:user_id>/delete/', views_admin.delete_admin_view, name='delete_admin'),

    # Member 2 (Mostafa): User catalog, movie details & Super Admin Manage Users
    path('', views_user.movies_list_view, name='movies_list'),
    path('api/search/', views_user.search_movies_api, name='search_movies_api'),
    path('<int:movie_id>/', views_user.movie_detail_view, name='movie_detail'),
    path('manage-users/', views_user.manage_users_view, name='manage_users'),
    path('manage-users/<int:user_id>/delete/', views_user.delete_user_view, name='delete_user'),
]
