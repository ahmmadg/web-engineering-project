"""Custom User model for CineReview Phase 3 (Member 1: Ahmad Hassan)."""

from django.contrib.auth.models import AbstractUser, UserManager
from django.core.exceptions import ValidationError
from django.core.validators import MaxLengthValidator, MinLengthValidator, RegexValidator
from django.db import models
from django.db.models.functions import Lower
from django.urls import NoReverseMatch, reverse

username_pattern_validator = RegexValidator(
    regex=r'^[A-Za-z0-9_]+$',
    message='Use only letters, numbers, or underscores.',
)


class CineReviewUserManager(UserManager):
    """Custom manager ensuring email normalization and super_admin role."""

    def create_user(self, username, email=None, password=None, **extra_fields):
        if not email:
            raise ValueError('An email address is required.')
        email = email.strip().lower()
        username = (username or '').strip()
        extra_fields.setdefault('role', User.Role.USER)
        return super().create_user(username, email=email, password=password, **extra_fields)

    def create_superuser(self, username, email=None, password=None, **extra_fields):
        extra_fields['role'] = User.Role.SUPER_ADMIN
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        return self.create_user(username, email=email, password=password, **extra_fields)


class User(AbstractUser):
    """Custom user model with role-based access control and case-insensitive uniqueness."""

    class Role(models.TextChoices):
        USER = 'user', 'User'
        ADMIN = 'admin', 'Administrator'
        SUPER_ADMIN = 'super_admin', 'Super Admin'

    class AdminRequestStatus(models.TextChoices):
        NONE = 'None', 'None'
        PENDING = 'Pending', 'Pending'
        APPROVED = 'Approved', 'Approved'
        REJECTED = 'Rejected', 'Rejected'

    SIGNUP_ROLE_CHOICES = [
        (Role.USER, 'User'),
        (Role.ADMIN, 'Administrator'),
    ]

    username = models.CharField(
        max_length=20,
        unique=True,
        validators=[
            MinLengthValidator(3, message='Username must be at least 3 characters long.'),
            MaxLengthValidator(20, message='Username must be at most 20 characters long.'),
            username_pattern_validator,
        ],
        error_messages={
            'unique': 'That username is already taken.',
        },
        help_text='3 to 20 characters: letters, numbers, or underscores only.',
    )

    email = models.EmailField(
        unique=True,
        error_messages={
            'unique': 'That email address is already registered.',
        },
    )

    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.USER,
        db_index=True,
    )

    admin_request_status = models.CharField(
        max_length=20,
        choices=AdminRequestStatus.choices,
        default=AdminRequestStatus.NONE,
        db_index=True,
    )

    objects = CineReviewUserManager()

    class Meta:
        db_table = 'accounts_user'
        constraints = [
            models.UniqueConstraint(
                Lower('username'),
                name='unique_user_username_ci',
            ),
            models.UniqueConstraint(
                Lower('email'),
                name='unique_user_email_ci',
            ),
        ]

    def __str__(self):
        return f'{self.username} ({self.get_role_display()})'

    def clean(self):
        super().clean()
        if self.username:
            self.username = self.username.strip()
            existing_username = User.objects.filter(username__iexact=self.username)
            if self.pk:
                existing_username = existing_username.exclude(pk=self.pk)
            if existing_username.exists():
                raise ValidationError({'username': 'That username is already taken.'})

        if self.email:
            self.email = self.email.strip().lower()
            existing_email = User.objects.filter(email__iexact=self.email)
            if self.pk:
                existing_email = existing_email.exclude(pk=self.pk)
            if existing_email.exists():
                raise ValidationError({'email': 'That email address is already registered.'})

    def save(self, *args, **kwargs):
        if self.username:
            self.username = self.username.strip()
        if self.email:
            self.email = self.email.strip().lower()
        super().save(*args, **kwargs)

    @property
    def is_regular_user(self):
        return self.role == self.Role.USER

    @property
    def is_admin_role(self):
        return self.role == self.Role.ADMIN

    @property
    def is_super_admin(self):
        return self.role == self.Role.SUPER_ADMIN

    def get_role_home(self):
        """Return the landing page URL for this user's role."""
        if self.role == self.Role.SUPER_ADMIN:
            return reverse('accounts:super_dashboard')

        if self.role == self.Role.ADMIN:
            for name in ('movies:manage_movies', 'movies:admin_dashboard', 'movies:movie_list'):
                try:
                    return reverse(name)
                except NoReverseMatch:
                    continue
            return reverse('home')

        for name in ('movies:movies_list', 'movies:list', 'movies:movie_list'):
            try:
                return reverse(name)
            except NoReverseMatch:
                continue
        return reverse('home')
