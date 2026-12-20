"""Django ModelForm for Movie CRUD (Member 4: Moneer Magdi)."""

import re

from django import forms
from django.core.exceptions import ValidationError

from .models import DIRECTOR_REGEX, MIN_RELEASE_YEAR, Movie, max_release_year

DIRECTOR_RE = re.compile(DIRECTOR_REGEX)


class MovieForm(forms.ModelForm):
    """Server-side validated form for creating and editing movies."""

    class Meta:
        model = Movie
        fields = ['title', 'genre', 'release_year', 'director', 'description']
        widgets = {
            'title': forms.TextInput(
                attrs={
                    'id': 'movie-title',
                    'class': 'adm-control',
                    'placeholder': 'Enter movie title',
                    'minlength': '1',
                    'maxlength': '100',
                    'autocomplete': 'off',
                    'required': True,
                }
            ),
            'genre': forms.Select(
                attrs={
                    'id': 'movie-genre',
                    'class': 'adm-control',
                    'required': True,
                }
            ),
            'release_year': forms.NumberInput(
                attrs={
                    'id': 'release-year',
                    'class': 'adm-control',
                    'placeholder': 'e.g. 2024',
                    'min': str(MIN_RELEASE_YEAR),
                    'step': '1',
                    'required': True,
                }
            ),
            'director': forms.TextInput(
                attrs={
                    'id': 'movie-director',
                    'class': 'adm-control',
                    'placeholder': 'e.g. Christopher Nolan',
                    'pattern': r'[A-Za-z .\-]+',
                    'title': 'Letters, spaces, dots, and hyphens only',
                    'maxlength': '100',
                    'autocomplete': 'off',
                    'required': True,
                }
            ),
            'description': forms.Textarea(
                attrs={
                    'id': 'movie-description',
                    'class': 'adm-control',
                    'rows': '5',
                    'minlength': '20',
                    'maxlength': '1000',
                    'placeholder': 'Provide a summary of the plot and themes (20 to 1000 characters)...',
                    'required': True,
                }
            ),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.max_year = max_release_year()

        # Empty first option followed by at least 5 genres.
        self.fields['genre'].choices = [('', '-- Select Genre --'), *Movie.Genre.choices]
        self.fields['genre'].error_messages['required'] = 'Please select a primary genre.'

        # Dynamically set release_year max to next year on every load.
        self.fields['release_year'].widget.attrs['max'] = str(self.max_year)
        self.fields['release_year'].error_messages['invalid'] = (
            'Release year must be a whole number.'
        )

    def clean_title(self):
        title = (self.cleaned_data.get('title') or '').strip()
        if not title:
            raise ValidationError('Movie title is required.')
        if len(title) > 100:
            raise ValidationError('Movie title must be at most 100 characters.')
        return title

    def clean_genre(self):
        genre = (self.cleaned_data.get('genre') or '').strip()
        valid_genres = {value for value, _ in Movie.Genre.choices}
        if genre not in valid_genres:
            raise ValidationError('Please select a valid genre.')
        return genre

    def clean_release_year(self):
        year = self.cleaned_data.get('release_year')
        if year is None:
            raise ValidationError('Release year is required.')
        if year < MIN_RELEASE_YEAR or year > self.max_year:
            raise ValidationError(
                f'Release year must be a whole number between {MIN_RELEASE_YEAR} and {self.max_year}.'
            )
        return year

    def clean_director(self):
        director = (self.cleaned_data.get('director') or '').strip()
        if not director:
            raise ValidationError('Director name is required.')
        if not DIRECTOR_RE.match(director):
            raise ValidationError(
                'Director name may only contain letters, spaces, dots, and hyphens.'
            )
        return director

    def clean_description(self):
        description = (self.cleaned_data.get('description') or '').strip()
        if len(description) < 20:
            raise ValidationError('Description must be at least 20 characters long.')
        if len(description) > 1000:
            raise ValidationError('Description must be at most 1000 characters long.')
        return description

    def clean(self):
        cleaned_data = super().clean()
        title = cleaned_data.get('title')
        release_year = cleaned_data.get('release_year')

        if title and release_year is not None:
            duplicates = Movie.objects.filter(
                title__iexact=title,
                release_year=release_year,
            )
            if self.instance and self.instance.pk:
                duplicates = duplicates.exclude(pk=self.instance.pk)
            if duplicates.exists():
                raise ValidationError(
                    f'A movie titled "{title}" ({release_year}) already exists in the catalog.'
                )

        return cleaned_data
