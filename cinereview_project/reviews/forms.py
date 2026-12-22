"""Django forms for the review system (Member 3: Malak Hany).

* ReviewForm      - write / edit a review (rating 1-5, comment 10-500)
* ModerationForm  - Accept / Reject a Pending review (reject needs a message)
"""

from django import forms
from django.core.exceptions import ValidationError

from movies.models import Movie

from .models import (
    COMMENT_MAX,
    COMMENT_MIN,
    RATING_MAX,
    RATING_MIN,
    REJECTION_MAX,
    Review,
)

RATING_LABELS = {1: 'Poor', 2: 'Weak', 3: 'Good', 4: 'Great', 5: 'Masterpiece'}


class ReviewForm(forms.ModelForm):
    """Server-side validated review form.

    ``user``  - the logged-in author (needed for the one-review-per-movie rule).
    ``movie`` - fix the movie (movie page / edit). Leave None to show a movie drop-down.
    """

    rating = forms.TypedChoiceField(
        choices=[(value, str(value)) for value in range(RATING_MAX, RATING_MIN - 1, -1)],
        coerce=int,
        empty_value=None,
        widget=forms.RadioSelect,
        error_messages={
            'required': 'Please choose a rating from 1 to 5.',
            'invalid_choice': 'Rating must be a whole number from 1 to 5.',
        },
    )

    class Meta:
        model = Review
        fields = ['rating', 'comment']
        widgets = {
            'comment': forms.Textarea(
                attrs={
                    'id': 'review-comment',
                    'class': 'rv-control',
                    'rows': 6,
                    'minlength': str(COMMENT_MIN),
                    'maxlength': str(COMMENT_MAX),
                    'placeholder': 'What worked, what did not? (10 to 500 characters)',
                    'required': True,
                }
            ),
        }
        error_messages = {
            'comment': {'required': 'Please write a comment.'},
        }

    def __init__(self, *args, user=None, movie=None, **kwargs):
        super().__init__(*args, **kwargs)
        self.user = user
        self.fixed_movie = movie
        self._rejected_existing = None

        # Remember how the review looked BEFORE validation: ModelForm validation
        # copies the posted values onto self.instance, so we could not tell later.
        self._original = None
        if self.instance.pk:
            self._original = (self.instance.rating, self.instance.comment, self.instance.status)

        if movie is None:
            self.fields['movie'] = forms.ModelChoiceField(
                queryset=Movie.objects.order_by('title', 'release_year'),
                empty_label='Select the movie you watched…',
                label='Movie',
                error_messages={
                    'required': 'Please select the movie you want to review.',
                    'invalid_choice': 'This movie does not exist.',
                },
                widget=forms.Select(attrs={'id': 'review-movie', 'class': 'rv-control', 'required': True}),
            )
            self.order_fields(['movie', 'rating', 'comment'])

    # --- template helpers -------------------------------------------------
    @property
    def rating_options(self):
        """[(5, 'Masterpiece', checked), ... (1, 'Poor', checked)] for the star widget."""
        current = str(self['rating'].value() or '')
        return [
            (value, RATING_LABELS[value], str(value) == current)
            for value in range(RATING_MAX, RATING_MIN - 1, -1)
        ]

    # --- validation -------------------------------------------------------
    def clean_comment(self):
        comment = (self.cleaned_data.get('comment') or '').strip()
        if len(comment) < COMMENT_MIN:
            raise ValidationError(f'Comment must be at least {COMMENT_MIN} characters long.')
        if len(comment) > COMMENT_MAX:
            raise ValidationError(f'Comment must be at most {COMMENT_MAX} characters long.')
        return comment

    def clean(self):
        cleaned = super().clean()
        if self.user is None or not getattr(self.user, 'pk', None):
            raise ValidationError('You must be logged in to write a review.')

        movie = self.fixed_movie or cleaned.get('movie')
        if movie is None:
            return cleaned  # field errors are already attached

        existing = Review.objects.filter(user=self.user, movie=movie)
        if self.instance.pk:
            existing = existing.exclude(pk=self.instance.pk)
        earlier = existing.first()

        if earlier is not None:
            if earlier.status != Review.Status.REJECTED:
                raise ValidationError(
                    'You have already reviewed this movie. '
                    'You can edit your review from My Reviews.'
                )
            # Only a Rejected review exists: this submission is the resubmission.
            self._rejected_existing = earlier
        return cleaned

    # --- saving -----------------------------------------------------------
    def save_review(self):
        """Persist the review. Returns ``(review, outcome)``.

        outcome is one of: 'created', 'updated', 'resubmitted', 'unchanged'.
        Every real change goes back to Pending and clears the rejection message.
        """
        rating = self.cleaned_data['rating']
        comment = self.cleaned_data['comment']

        if self.instance.pk:
            review = self.instance
            old_rating, old_comment, old_status = self._original
            was_rejected = old_status == Review.Status.REJECTED
            if not was_rejected and rating == old_rating and comment == old_comment:
                return review, 'unchanged'
            outcome = 'resubmitted' if was_rejected else 'updated'
        elif self._rejected_existing is not None:
            review = self._rejected_existing
            outcome = 'resubmitted'
        else:
            movie = self.fixed_movie or self.cleaned_data['movie']
            review = Review(user=self.user, movie=movie)
            outcome = 'created'

        review.rating = rating
        review.comment = comment
        review.reset_to_pending()
        review.save()
        return review, outcome


class ModerationForm(forms.Form):
    """Accept / Reject decision. A rejection message is mandatory for Reject."""

    ACTION_CHOICES = [('accept', 'Accept'), ('reject', 'Reject')]

    action = forms.ChoiceField(
        choices=ACTION_CHOICES,
        error_messages={
            'required': 'Please choose Accept or Reject.',
            'invalid_choice': 'Invalid moderation action.',
        },
    )
    rejection_message = forms.CharField(
        required=False,
        max_length=REJECTION_MAX,
        error_messages={
            'max_length': f'The rejection message can be at most {REJECTION_MAX} characters.',
        },
    )

    def clean_rejection_message(self):
        return (self.cleaned_data.get('rejection_message') or '').strip()

    def clean(self):
        cleaned = super().clean()
        action = cleaned.get('action')
        message = cleaned.get('rejection_message', '')
        if action == 'reject' and not message and 'rejection_message' not in self.errors:
            self.add_error('rejection_message', 'A rejection message is required.')
        if action == 'accept':
            cleaned['rejection_message'] = ''
        return cleaned

    def first_error(self):
        """Single human-readable error string for the JSON contract."""
        for errors in self.errors.values():
            if errors:
                return errors[0]
        return 'Invalid request.'
