"""URL routes for the reviews app (Member 3: Malak Hany)."""

from django.urls import path

from . import views

app_name = 'reviews'

urlpatterns = [
    # Users
    path('my/', views.my_reviews_view, name='my_reviews'),
    path('submit/', views.submit_review_view, name='submit_review'),
    path('submit/<int:movie_id>/', views.submit_review_view, name='submit_review_for_movie'),
    path('<int:review_id>/edit/', views.edit_review_view, name='edit_review'),
    path('<int:review_id>/delete/', views.delete_review_view, name='delete_review'),

    # Admin / Super Admin
    path('manage/', views.manage_reviews_view, name='manage_reviews'),
    path('<int:review_id>/moderate/', views.moderate_review_view, name='moderate_review'),
]
