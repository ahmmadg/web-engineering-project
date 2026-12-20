"""Server-side Django forms for authentication (Member 1: Ahmad Hassan)."""

import re

from django import forms
from django.core.exceptions import ValidationError

from .models import User

USERNAME_RE = re.compile(r'^[A-Za-z0-9_]{3,20}$')


def validate_password_strength(password):
    """Enforce min 8 characters with uppercase, lowercase, and digit."""
    errors = []
    if len(password) < 8:
        errors.append('Password must be at least 8 characters long.')
    if not re.search(r'[a-z]', password):
        errors.append('Password must contain at least one lowercase letter (a-z).')
    if not re.search(r'[A-Z]', password):
        errors.append('Password must contain at least one uppercase letter (A-Z).')
    if not re.search(r'[0-9]', password):
        errors.append('Password must contain at least one number (0-9).')
    if errors:
        raise ValidationError(errors)


class SignUpForm(forms.ModelForm):
    """Registration form allowing only 'user' or 'admin' roles with hashed passwords."""

    username = forms.CharField(
        min_length=3,
        max_length=20,
        required=True,
        strip=True,
        widget=forms.TextInput(
            attrs={
                'id': 'username',
                'placeholder': 'Choose a username',
                'autocomplete': 'username',
                'minlength': '3',
                'maxlength': '20',
                'pattern': '[A-Za-z0-9_]+',
                'title': 'Use 3 to 20 letters, numbers, or underscores.',
                'aria-describedby': 'username-error',
                'data-check-url': '/accounts/check-availability/',
            }
        ),
        error_messages={
            'required': 'Username is required.',
            'min_length': 'Username must be at least 3 characters long.',
            'max_length': 'Username must be at most 20 characters long.',
        },
    )

    email = forms.EmailField(
        required=True,
        widget=forms.EmailInput(
            attrs={
                'id': 'email',
                'placeholder': 'name@example.com',
                'autocomplete': 'email',
                'aria-describedby': 'email-error',
                'data-check-url': '/accounts/check-availability/',
            }
        ),
        error_messages={
            'required': 'Email address is required.',
            'invalid': 'Enter a valid email address.',
        },
    )

    password = forms.CharField(
        min_length=8,
        required=True,
        strip=False,
        widget=forms.PasswordInput(
            attrs={
                'id': 'password',
                'placeholder': 'At least 8 characters',
                'autocomplete': 'new-password',
                'minlength': '8',
                'aria-describedby': 'password-constraints password-error',
            }
        ),
        error_messages={
            'required': 'Password is required.',
            'min_length': 'Password must be at least 8 characters long.',
        },
    )

    confirm_password = forms.CharField(
        required=True,
        strip=False,
        widget=forms.PasswordInput(
            attrs={
                'id': 'confirm_password',
                'placeholder': 'Repeat password',
                'autocomplete': 'new-password',
                'aria-describedby': 'password-match-error',
            }
        ),
        error_messages={
            'required': 'Please confirm your password.',
        },
    )

    role = forms.ChoiceField(
        choices=User.SIGNUP_ROLE_CHOICES,
        required=True,
        widget=forms.Select(attrs={'id': 'role'}),
        error_messages={
            'required': 'Please choose an account role.',
            'invalid_choice': 'Choose User or Administrator.',
        },
    )

    terms = forms.BooleanField(
        required=True,
        initial=True,
        error_messages={
            'required': 'You must agree to the Terms & Conditions.',
        },
    )

    class Meta:
        model = User
        fields = ['username', 'email', 'role']

    def clean_username(self):
        username = (self.cleaned_data.get('username') or '').strip()
        if not USERNAME_RE.match(username):
            raise ValidationError('Use 3 to 20 letters, numbers, or underscores.')
        if User.objects.filter(username__iexact=username).exists():
            raise ValidationError('That username is already taken.')
        return username

    def clean_email(self):
        email = (self.cleaned_data.get('email') or '').strip().lower()
        if User.objects.filter(email__iexact=email).exists():
            raise ValidationError('That email address is already registered.')
        return email

    def clean_role(self):
        role = self.cleaned_data.get('role')
        if role not in (User.Role.USER, User.Role.ADMIN):
            raise ValidationError('Choose User or Administrator.')
        return role

    def clean_password(self):
        password = self.cleaned_data.get('password') or ''
        validate_password_strength(password)
        return password

    def clean(self):
        cleaned_data = super().clean()
        password = cleaned_data.get('password')
        confirm_password = cleaned_data.get('confirm_password')

        if password and confirm_password and password != confirm_password:
            self.add_error('confirm_password', 'Passwords do not match.')

        return cleaned_data

    def save(self, commit=True):
        user = super().save(commit=False)
        user.username = self.cleaned_data['username']
        user.email = self.cleaned_data['email']
        requested_role = self.cleaned_data['role']
        if requested_role == User.Role.ADMIN:
            # Enterprise approval queue: never grant admin privileges directly on public sign-up.
            user.role = User.Role.USER
            user.admin_request_status = User.AdminRequestStatus.PENDING
        else:
            user.role = User.Role.USER
            user.admin_request_status = User.AdminRequestStatus.NONE
        user.set_password(self.cleaned_data['password'])
        if commit:
            user.save()
        return user


class LoginForm(forms.Form):
    """Login form supporting username or email (case-insensitive) with generic error."""

    GENERIC_ERROR = 'Invalid username or password'

    identifier = forms.CharField(
        required=True,
        strip=True,
        widget=forms.TextInput(
            attrs={
                'id': 'identifier',
                'placeholder': 'Enter username or email',
                'autocomplete': 'username',
            }
        ),
        error_messages={'required': 'Username or email is required.'},
    )

    password = forms.CharField(
        required=True,
        strip=False,
        widget=forms.PasswordInput(
            attrs={
                'id': 'password',
                'placeholder': 'Enter your password',
                'autocomplete': 'current-password',
            }
        ),
        error_messages={'required': 'Password is required.'},
    )

    remember = forms.BooleanField(
        required=False,
        initial=True,
    )

    def __init__(self, *args, **kwargs):
        self.user_cache = None
        super().__init__(*args, **kwargs)

    def clean(self):
        cleaned_data = super().clean()
        identifier = (cleaned_data.get('identifier') or '').strip()
        password = cleaned_data.get('password')

        if not identifier or not password:
            return cleaned_data

        user = (
            User.objects.filter(username__iexact=identifier).first()
            or User.objects.filter(email__iexact=identifier).first()
        )

        if user is None or not user.is_active or not user.check_password(password):
            raise ValidationError(self.GENERIC_ERROR)

        self.user_cache = user
        return cleaned_data

    def get_user(self):
        return self.user_cache
