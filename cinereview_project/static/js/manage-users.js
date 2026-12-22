/**
 * Manage Users confirmation dialog (Super Admin)
 * External ES module using reusable native <dialog> modal (no inline script, no native confirm()).
 */
import { confirmDialog } from './dialog.js';

document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.delete-user-form').forEach((form) => {
        form.addEventListener('submit', (event) => {
            event.preventDefault();
            const username = form.getAttribute('data-username') || 'this user';
            confirmDialog({
                title: 'Delete User',
                message: `Are you sure you want to delete "${username}"? All of their reviews will be cascade-deleted.`,
                confirmLabel: 'Delete User',
                onConfirm: () => {
                    form.submit();
                },
            });
        });
    });
});
