"""Movie model for CineReview Phase 3 (Member 4: Moneer Magdi)."""

from datetime import date

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MinLengthValidator, MinValueValidator, RegexValidator
from django.db import models
from django.db.models.functions import Lower

DIRECTOR_REGEX = r'^[A-Za-z .\-]+$'
MIN_RELEASE_YEAR = 1888

director_validator = RegexValidator(
    regex=DIRECTOR_REGEX,
    message='Director name may only contain letters, spaces, dots, and hyphens.',
)


def max_release_year():
    """Return next calendar year as the upper bound for movie release year."""
    return date.today().year + 1


class Movie(models.Model):
    """Core movie catalog record."""

    class Genre(models.TextChoices):
        ACTION = 'Action', 'Action'
        ADVENTURE = 'Adventure', 'Adventure'
        ANIMATION = 'Animation', 'Animation'
        COMEDY = 'Comedy', 'Comedy'
        CRIME = 'Crime', 'Crime'
        DRAMA = 'Drama', 'Drama'
        HORROR = 'Horror', 'Horror'
        MUSIC = 'Music', 'Music'
        SCI_FI = 'Sci-Fi', 'Sci-Fi'
        THRILLER = 'Thriller', 'Thriller'

    title = models.CharField(
        max_length=100,
        validators=[MinLengthValidator(1, message='Movie title is required.')],
    )
    genre = models.CharField(
        max_length=40,
        choices=Genre.choices,
        db_index=True,
    )
    release_year = models.IntegerField(
        validators=[
            MinValueValidator(
                MIN_RELEASE_YEAR,
                message=f'Release year must be at least {MIN_RELEASE_YEAR}.',
            ),
        ],
        db_index=True,
    )
    director = models.CharField(
        max_length=100,
        validators=[director_validator],
    )
    description = models.TextField(
        max_length=1000,
        validators=[
            MinLengthValidator(
                20,
                message='Description must be at least 20 characters long.',
            ),
        ],
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_movies',
    )

    class Meta:
        db_table = 'movies_movie'
        ordering = ['id']
        constraints = [
            models.UniqueConstraint(
                Lower('title'),
                'release_year',
                name='unique_movie_title_year_ci',
            ),
        ]

    def __str__(self):
        return f'{self.title} ({self.release_year})'

    @property
    def monogram(self):
        """Return a 1-3 character uppercase monogram for poster thumbnails."""
        words = [w for w in (self.title or '').strip().split() if w]
        if not words:
            return 'MOV'
        if len(words) == 1:
            return words[0][:3].upper()
        return ''.join(w[0] for w in words[:3]).upper()

    def clean(self):
        super().clean()
        if self.title:
            self.title = self.title.strip()
        if self.director:
            self.director = self.director.strip()
        if self.description:
            self.description = self.description.strip()

        upper_year = max_release_year()
        if self.release_year is not None and self.release_year > upper_year:
            raise ValidationError(
                {'release_year': f'Release year cannot be greater than {upper_year}.'}
            )

        if self.title and self.release_year is not None:
            duplicates = Movie.objects.filter(
                title__iexact=self.title,
                release_year=self.release_year,
            )
            if self.pk:
                duplicates = duplicates.exclude(pk=self.pk)
            if duplicates.exists():
                raise ValidationError(
                    f'A movie titled "{self.title}" ({self.release_year}) already exists in the catalog.'
                )

    def save(self, *args, **kwargs):
        if self.title:
            self.title = self.title.strip()
        if self.director:
            self.director = self.director.strip()
        if self.description:
            self.description = self.description.strip()
        super().save(*args, **kwargs)
