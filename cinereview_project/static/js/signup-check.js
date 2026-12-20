/* ==========================================================================
   CineReview Phase 3 — AJAX #1: Live Username / Email Availability Check
   Plain Vanilla JS (fetch() only — zero external libraries).
   Endpoint: GET /accounts/check-availability/?field=username|email&value=...
   ========================================================================== */

(function () {
    'use strict';

    const form = document.getElementById('signup-form');
    if (!form) {
        return;
    }

    const usernameInput = document.getElementById('username');
    const emailInput = document.getElementById('email');
    const usernameError = document.getElementById('username-error');
    const emailError = document.getElementById('email-error');
    const passwordInput = document.getElementById('password');
    const confirmInput = document.getElementById('confirm_password');
    const passwordMatchError = document.getElementById('password-match-error');
    const passwordConstraints = document.getElementById('password-constraints');

    const debounceTimers = new Map();
    const requestControllers = new Map();

    const constraintChecks = {
        length: function (value) { return value.length >= 8; },
        lowercase: function (value) { return /[a-z]/.test(value); },
        uppercase: function (value) { return /[A-Z]/.test(value); },
        number: function (value) { return /[0-9]/.test(value); },
    };

    function setFeedback(el, input, text, variant) {
        if (!el || !input) {
            return;
        }
        el.classList.remove('auth-form-message--success', 'auth-form-message--checking');

        if (!text) {
            el.textContent = '';
            el.hidden = true;
            input.setAttribute('aria-invalid', 'false');
            return;
        }

        el.textContent = text;
        el.hidden = false;
        if (variant === 'success') {
            el.classList.add('auth-form-message--success');
            input.setAttribute('aria-invalid', 'false');
        } else if (variant === 'checking') {
            el.classList.add('auth-form-message--checking');
        } else {
            input.setAttribute('aria-invalid', 'true');
        }
    }

    function updatePasswordConstraints() {
        if (!passwordConstraints || !passwordInput) {
            return;
        }
        const value = passwordInput.value;
        passwordConstraints.querySelectorAll('[data-constraint]').forEach(function (item) {
            const key = item.getAttribute('data-constraint');
            const check = constraintChecks[key];
            if (!check) {
                return;
            }
            const isMet = check(value);
            item.classList.toggle('is-met', isMet);
            item.classList.toggle('is-unmet', !isMet);
            const icon = item.querySelector('.constraint-icon');
            if (icon) {
                icon.textContent = isMet ? '\u2713' : '\u2717';
            }
        });
    }

    function updatePasswordMatch() {
        if (!passwordInput || !confirmInput || !passwordMatchError) {
            return;
        }
        if (confirmInput.value && confirmInput.value !== passwordInput.value) {
            setFeedback(passwordMatchError, confirmInput, 'Passwords do not match.', 'error');
        } else {
            setFeedback(passwordMatchError, confirmInput, '', null);
        }
    }

    function checkAvailability(field, input, feedbackEl) {
        const value = input.value.trim();
        const endpoint = input.getAttribute('data-check-url') || '/accounts/check-availability/';

        const previousController = requestControllers.get(field);
        if (previousController) {
            previousController.abort();
            requestControllers.delete(field);
        }

        if (!value) {
            setFeedback(feedbackEl, input, '', null);
            return;
        }

        const controller = new AbortController();
        requestControllers.set(field, controller);

        const url = endpoint + '?field=' + encodeURIComponent(field) + '&value=' + encodeURIComponent(value);
        setFeedback(feedbackEl, input, 'Checking availability...', 'checking');

        fetch(url, {
            method: 'GET',
            headers: {
                Accept: 'application/json',
            },
            signal: controller.signal,
        })
            .then(function (response) {
                return response
                    .json()
                    .catch(function () {
                        return { ok: false, error: 'Unexpected server response.' };
                    })
                    .then(function (data) {
                        return { status: response.status, data: data };
                    });
            })
            .then(function (result) {
                if (input.value.trim() !== value) {
                    return;
                }
                const payload = result.data;
                if (!payload || payload.ok === false) {
                    const errorText = (payload && payload.error) || 'Could not validate ' + field + '.';
                    setFeedback(feedbackEl, input, errorText, 'error');
                    return;
                }

                if (payload.available) {
                    setFeedback(feedbackEl, input, payload.message || 'Available.', 'success');
                } else {
                    setFeedback(
                        feedbackEl,
                        input,
                        payload.message || 'That ' + field + ' is already taken.',
                        'error'
                    );
                }
            })
            .catch(function (error) {
                if (error && error.name === 'AbortError') {
                    return;
                }
                setFeedback(
                    feedbackEl,
                    input,
                    'Unable to check availability right now. Validation will run on submit.',
                    'error'
                );
            })
            .finally(function () {
                if (requestControllers.get(field) === controller) {
                    requestControllers.delete(field);
                }
            });
    }

    function bindAvailabilityField(field, input, feedbackEl) {
        if (!input || !feedbackEl) {
            return;
        }

        input.addEventListener('input', function () {
            const existingTimer = debounceTimers.get(field);
            if (existingTimer) {
                clearTimeout(existingTimer);
            }
            const timer = setTimeout(function () {
                checkAvailability(field, input, feedbackEl);
            }, 250);
            debounceTimers.set(field, timer);
        });

        input.addEventListener('blur', function () {
            const existingTimer = debounceTimers.get(field);
            if (existingTimer) {
                clearTimeout(existingTimer);
            }
            if (input.value.trim()) {
                checkAvailability(field, input, feedbackEl);
            }
        });
    }

    bindAvailabilityField('username', usernameInput, usernameError);
    bindAvailabilityField('email', emailInput, emailError);

    if (passwordInput) {
        passwordInput.addEventListener('input', function () {
            updatePasswordConstraints();
            updatePasswordMatch();
        });
        updatePasswordConstraints();
    }

    if (confirmInput) {
        confirmInput.addEventListener('input', updatePasswordMatch);
    }
})();
