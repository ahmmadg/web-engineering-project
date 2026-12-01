(function (root) {
    'use strict';

    if (!root.movieReviewSessions ||
        typeof root.movieReviewSessions.requireRole !== 'function') {
        throw new Error('Load the movieReviewSessions module before manage-users.');
    }

    if (!root.movieReviewSessions.requireRole(['super_admin'])) {
        return;
    }

    function normalizeRole(role) {
        if (typeof role !== 'string') {
            return '';
        }

        var normalized = role.trim().toLowerCase().replace(/[\s-]+/g, '_');
        if (normalized === 'superadmin') {
            return 'super_admin';
        }
        return normalized;
    }

    function formatRoleLabel(role) {
        var normalized = normalizeRole(role);
        if (normalized === 'super_admin') {
            return 'Super Admin';
        }
        if (normalized === 'admin') {
            return 'Admin';
        }
        if (normalized === 'user') {
            return 'User';
        }
        return role || 'Unknown';
    }

    function getRoleBadgeClass(role) {
        var normalized = normalizeRole(role);
        if (normalized === 'super_admin') {
            return 'badge badge--role-super';
        }
        if (normalized === 'admin') {
            return 'badge badge--role-admin';
        }
        return 'badge badge--role-user';
    }

    function openConfirmDialog(options) {
        if (typeof root.confirmDialog === 'function') {
            root.confirmDialog(options);
            return;
        }
        if (root.movieReviewDialog && typeof root.movieReviewDialog.confirmDialog === 'function') {
            root.movieReviewDialog.confirmDialog(options);
            return;
        }

        var doc = root.document;
        var dialog = doc.getElementById('confirm-delete-dialog');
        if (!dialog) {
            dialog = doc.createElement('dialog');
            dialog.id = 'confirm-delete-dialog';
            dialog.className = 'adm-dialog';

            var heading = doc.createElement('h3');
            heading.id = 'confirm-dialog-title';
            dialog.appendChild(heading);

            var body = doc.createElement('p');
            body.id = 'confirm-dialog-message';
            dialog.appendChild(body);

            var actions = doc.createElement('div');
            actions.className = 'adm-dialog-actions';

            var cancelBtn = doc.createElement('button');
            cancelBtn.type = 'button';
            cancelBtn.id = 'confirm-dialog-cancel';
            cancelBtn.className = 'btn btn--secondary btn--sm';
            cancelBtn.textContent = 'Cancel';
            actions.appendChild(cancelBtn);

            var confirmBtn = doc.createElement('button');
            confirmBtn.type = 'button';
            confirmBtn.id = 'confirm-dialog-confirm';
            confirmBtn.className = 'btn btn--danger btn--sm';
            confirmBtn.textContent = 'Delete';
            actions.appendChild(confirmBtn);

            dialog.appendChild(actions);
            doc.body.appendChild(dialog);
        }

        var titleEl = doc.getElementById('confirm-dialog-title');
        var msgEl = doc.getElementById('confirm-dialog-message');
        var cancelAction = doc.getElementById('confirm-dialog-cancel');
        var confirmAction = doc.getElementById('confirm-dialog-confirm');

        titleEl.textContent = options.title || 'Confirm Delete';
        msgEl.textContent = options.message || 'Are you sure?';

        var newCancel = cancelAction.cloneNode(true);
        var newConfirm = confirmAction.cloneNode(true);
        cancelAction.replaceWith(newCancel);
        confirmAction.replaceWith(newConfirm);

        newCancel.addEventListener('click', function () {
            dialog.close();
        });

        newConfirm.addEventListener('click', function () {
            dialog.close();
            if (typeof options.onConfirm === 'function') {
                options.onConfirm();
            }
        });

        dialog.showModal();
    }

    function canDeleteUser(targetUser, currentUser) {
        if (!targetUser) {
            return { allowed: false, reason: 'User not found.' };
        }
        if (currentUser && Number(targetUser.id) === Number(currentUser.userId)) {
            return { allowed: false, reason: 'Cannot delete your own account.' };
        }
        if (normalizeRole(targetUser.role) === 'super_admin') {
            return { allowed: false, reason: 'Cannot delete a Super Admin account.' };
        }
        return { allowed: true, reason: '' };
    }

    function deleteUserAndReviews(targetUserId) {
        var currentUser = root.movieReviewSessions.getCurrentUser();
        if (!currentUser || normalizeRole(currentUser.role) !== 'super_admin') {
            return { ok: false, message: 'Only a Super Admin can delete users.' };
        }

        var targetUser = root.movieReviewStorage.getById('users', targetUserId);
        var check = canDeleteUser(targetUser, currentUser);
        if (!check.allowed) {
            return { ok: false, message: check.reason };
        }

        var userReviews = root.movieReviewStorage.find('reviews', function (review) {
            return review && Number(review.userId) === Number(targetUserId);
        });

        userReviews.forEach(function (review) {
            root.movieReviewStorage.remove('reviews', review.id);
        });

        var removed = root.movieReviewStorage.remove('users', targetUserId);
        if (!removed) {
            return { ok: false, message: 'Unable to delete user #' + String(targetUserId) + '.' };
        }

        return {
            ok: true,
            message: 'Deleted user "' + (targetUser.username || ('#' + String(targetUserId))) +
                '" and ' + String(userReviews.length) +
                (userReviews.length === 1 ? ' associated review.' : ' associated reviews.')
        };
    }

    function init() {
        if (!root.movieReviewStorage || typeof root.movieReviewStorage.find !== 'function') {
            throw new Error('Load the movieReviewStorage module before manage-users.');
        }

        var doc = root.document;
        var filterForm = doc.getElementById('users-filter-form');
        var usernameInput = doc.getElementById('filter-username');
        var roleSelect = doc.getElementById('filter-role');
        var clearBtn = doc.getElementById('clear-user-filters');
        var emptyClearBtn = doc.getElementById('empty-clear-users');
        var countLabel = doc.getElementById('users-result-count');
        var statusBanner = doc.getElementById('manage-users-status');
        var tableWrapper = doc.getElementById('users-table-wrapper');
        var tbody = doc.getElementById('users-table-body');
        var emptyState = doc.getElementById('users-empty-state');
        var emptyMessage = doc.getElementById('users-empty-message');

        function showStatus(text, type) {
            if (!statusBanner) {
                return;
            }
            if (root.movieReviewUtils && typeof root.movieReviewUtils.showMessage === 'function') {
                root.movieReviewUtils.showMessage(statusBanner, text, type);
            } else {
                statusBanner.textContent = text;
                statusBanner.className = 'alert alert--' + type;
            }
            statusBanner.hidden = false;
        }

        function countReviewsForUser(userId) {
            return root.movieReviewStorage.find('reviews', function (review) {
                return review && Number(review.userId) === Number(userId);
            }).length;
        }

        function renderUsers() {
            var currentUser = root.movieReviewSessions.getCurrentUser();
            var usernameQuery = usernameInput ? usernameInput.value.trim().toLowerCase() : '';
            var roleFilter = roleSelect ? normalizeRole(roleSelect.value) : '';
            var totalUsers = root.movieReviewStorage.getAll('users').length;

            var matchedUsers = root.movieReviewStorage.find('users', function (user) {
                if (!user) {
                    return false;
                }
                if (usernameQuery !== '') {
                    var name = String(user.username || '').toLowerCase();
                    if (name.indexOf(usernameQuery) === -1) {
                        return false;
                    }
                }
                if (roleFilter !== '') {
                    if (normalizeRole(user.role) !== roleFilter) {
                        return false;
                    }
                }
                return true;
            });

            if (countLabel) {
                countLabel.textContent = 'Showing ' + String(matchedUsers.length) + ' of ' + String(totalUsers) +
                    (totalUsers === 1 ? ' user' : ' users');
            }

            tbody.innerHTML = '';

            if (matchedUsers.length === 0) {
                if (tableWrapper) tableWrapper.hidden = true;
                if (emptyState) emptyState.hidden = false;
                if (emptyMessage) {
                    emptyMessage.textContent = totalUsers === 0
                        ? 'No users are registered yet.'
                        : 'No users match the selected username or role filter.';
                }
                if (emptyClearBtn) {
                    emptyClearBtn.hidden = !(usernameQuery || roleFilter);
                }
                return;
            }

            if (tableWrapper) tableWrapper.hidden = false;
            if (emptyState) emptyState.hidden = true;

            matchedUsers.forEach(function (user) {
                var row = doc.createElement('tr');

                var idCell = doc.createElement('td');
                idCell.className = 'rv-cell-id';
                idCell.textContent = '#' + String(user.id);
                row.appendChild(idCell);

                var usernameCell = doc.createElement('td');
                var strongName = doc.createElement('strong');
                strongName.textContent = user.username || 'Unknown';
                usernameCell.appendChild(strongName);
                if (currentUser && Number(user.id) === Number(currentUser.userId)) {
                    var youSpan = doc.createElement('span');
                    youSpan.className = 'adm-movie-meta-sub';
                    youSpan.textContent = '(Signed-in account)';
                    usernameCell.appendChild(youSpan);
                }
                row.appendChild(usernameCell);

                var emailCell = doc.createElement('td');
                emailCell.textContent = user.email || '—';
                row.appendChild(emailCell);

                var roleCell = doc.createElement('td');
                var roleBadge = doc.createElement('span');
                roleBadge.className = getRoleBadgeClass(user.role);
                roleBadge.textContent = formatRoleLabel(user.role);
                roleCell.appendChild(roleBadge);
                row.appendChild(roleCell);

                var reviewCount = countReviewsForUser(user.id);
                var reviewsCell = doc.createElement('td');
                reviewsCell.textContent = String(reviewCount);
                row.appendChild(reviewsCell);

                var actionsCell = doc.createElement('td');
                actionsCell.style.textAlign = 'right';

                var permission = canDeleteUser(user, currentUser);
                if (!permission.allowed) {
                    var protectedTag = doc.createElement('span');
                    protectedTag.className = 'adm-protected-tag';
                    protectedTag.textContent = normalizeRole(user.role) === 'super_admin'
                        ? 'Super Admin (Protected)'
                        : 'Current Account';
                    actionsCell.appendChild(protectedTag);
                } else {
                    var deleteBtn = doc.createElement('button');
                    deleteBtn.type = 'button';
                    deleteBtn.className = 'btn btn--danger btn--sm';
                    deleteBtn.textContent = 'Delete';
                    deleteBtn.addEventListener('click', function () {
                        var latestReviewCount = countReviewsForUser(user.id);
                        openConfirmDialog({
                            title: 'Delete User "' + (user.username || '#' + String(user.id)) + '"?',
                            message: 'This will permanently delete the user account and ' +
                                String(latestReviewCount) +
                                (latestReviewCount === 1 ? ' review' : ' reviews') +
                                ' written by them.',
                            onConfirm: function () {
                                var result = deleteUserAndReviews(user.id);
                                showStatus(result.message, result.ok ? 'success' : 'danger');
                                renderUsers();
                            }
                        });
                    });
                    actionsCell.appendChild(deleteBtn);
                }

                row.appendChild(actionsCell);
                tbody.appendChild(row);
            });
        }

        function clearFilters() {
            if (usernameInput) usernameInput.value = '';
            if (roleSelect) roleSelect.value = '';
            renderUsers();
        }

        if (filterForm) {
            filterForm.addEventListener('submit', function (event) {
                event.preventDefault();
                renderUsers();
            });
        }

        if (usernameInput) {
            usernameInput.addEventListener('input', renderUsers);
        }

        if (roleSelect) {
            roleSelect.addEventListener('change', renderUsers);
        }

        if (clearBtn) {
            clearBtn.addEventListener('click', clearFilters);
        }

        if (emptyClearBtn) {
            emptyClearBtn.addEventListener('click', clearFilters);
        }

        renderUsers();
    }

    if (root.document.readyState === 'loading') {
        root.document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
}(typeof globalThis !== 'undefined' ? globalThis : this));
