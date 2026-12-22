"""Review model for CineReview Phase 3 (Member 3: Malak Hany)."""

from django.conf import settings
from django.core.validators import (
    MaxLengthValidator,
    MaxValueValidator,
    MinLengthValidator,
    MinValueValidator,
)
from django.db import models
from django.db.models import Count, Q
from django.utils import timezone

RATING_MIN = 1
RATING_MAX = 5
COMMENT_MIN = 10
COMMENT_MAX = 500
REJECTION_MAX = 300


class ReviewQuerySet(models.QuerySet):
    """Reusable filters (Member 2 can call ``Review.objects.approved()``)."""

    def approved(self):
        return self.filter(status=Review.Status.APPROVED)

    def pending(self):
        return self.filter(status=Review.Status.PENDING)

    def rejected(self):
        return self.filter(status=Review.Status.REJECTED)

    def status_counts(self):
        """Return {'total', 'pending', 'approved', 'rejected'} in ONE query."""
        return self.aggregate(
            total=Count('id'),
            pending=Count('id', filter=Q(status=Review.Status.PENDING)),
            approved=Count('id', filter=Q(status=Review.Status.APPROVED)),
            rejected=Count('id', filter=Q(status=Review.Status.REJECTED)),
        )


class Review(models.Model):
    """A user's review of a movie. Public only once an admin has Approved it."""

    class Status(models.TextChoices):
        PENDING = 'Pending', 'Pending'
        APPROVED = 'Approved', 'Approved'
        REJECTED = 'Rejected', 'Rejected'

    # Deleting a user or a movie cascade-deletes its reviews (project rule).
    # related_name='reviews' is what Member 2 uses in Avg('reviews__rating', ...).
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='reviews',
    )
    movie = models.ForeignKey(
        'movies.Movie',
        on_delete=models.CASCADE,
        related_name='reviews',
    )
    rating = models.PositiveSmallIntegerField(
        validators=[
            MinValueValidator(RATING_MIN, message='Rating must be at least 1.'),
            MaxValueValidator(RATING_MAX, message='Rating must be at most 5.'),
        ],
    )
    comment = models.TextField(
        max_length=COMMENT_MAX,
        validators=[
            MinLengthValidator(
                COMMENT_MIN,
                message=f'Comment must be at least {COMMENT_MIN} characters long.',
            ),
            MaxLengthValidator(
                COMMENT_MAX,
                message=f'Comment must be at most {COMMENT_MAX} characters long.',
            ),
        ],
    )
    review_date = models.DateTimeField(auto_now_add=True)
    status = models.CharField(
        max_length=10,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )
    rejection_message = models.CharField(max_length=REJECTION_MAX, blank=True, default='')

    objects = ReviewQuerySet.as_manager()

    class Meta:
        db_table = 'reviews_review'
        ordering = ['-review_date', '-id']
        constraints = [
            # One review per (user, movie). A Rejected review is revised and
            # resubmitted in place, so a user never has two reviews of a movie.
            models.UniqueConstraint(fields=['user', 'movie'], name='unique_review_per_user_movie'),
        ]

    def __str__(self):
        return f'Review #{self.pk} by {self.user_id} on movie {self.movie_id} ({self.status})'

    @property
    def is_pending(self):
        return self.status == self.Status.PENDING

    @property
    def is_approved(self):
        return self.status == self.Status.APPROVED

    @property
    def is_rejected(self):
        return self.status == self.Status.REJECTED

    def reset_to_pending(self):
        """Used after a user edits: back to Pending, old rejection note cleared."""
        self.status = self.Status.PENDING
        self.rejection_message = ''
        self.review_date = timezone.now()
