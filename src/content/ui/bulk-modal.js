(() => {
    const PO = (globalThis.PromptOrganizer ??= {});
    PO.ui ??= {};
    const { h } = PO.dom;

    function trapFocus(dialog, event) {
        const focusable = [...dialog.querySelectorAll(
            'input:not(:disabled), select:not(:disabled), button:not(:disabled):not([hidden])'
        )].filter(element => !element.closest('.po--bulk-modal-confirmation')?.hidden);
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    }

    function show({ folders, selections, initialTargetFolderName, triggerButton, onAction, onComplete }) {
        if (!selections.length) return;

        const overlay = h('div', { className: 'po--bulk-modal-overlay' });
        const closeModal = (restoreFocus = true) => {
            overlay.remove();
            if (!restoreFocus) return;
            if (triggerButton.isConnected) triggerButton.focus();
            else document.getElementById('po--folder-select-button')?.focus();
        };

        const closeButton = h('button', {
            type: 'button',
            className: 'po--bulk-modal-close',
            text: 'Close',
            attrs: { 'aria-label': 'Close bulk organization' },
            on: { click: () => closeModal() },
        });
        const target = h('select', {
            className: 'po--bulk-modal-target',
            attrs: { 'aria-label': 'Destination folder' },
        },
            h('option', { value: '', text: 'Choose destination folder' }),
            ...folders.map(folder => h('option', {
                value: folder.folderName,
                selected: folder.folderName === initialTargetFolderName,
                text: folder.folderName,
            }))
        );
        target.value = initialTargetFolderName || '';

        const status = h('div', {
            className: 'po--bulk-modal-status',
            attrs: { role: 'status', 'aria-live': 'polite' },
        });
        const confirmRemove = h('button', {
            type: 'button',
            className: 'po--bulk-modal-confirm-remove',
            text: 'Confirm remove',
            on: { click: () => runAction('remove', true) },
        });
        const cancelRemove = h('button', {
            type: 'button',
            className: 'po--bulk-modal-cancel-remove',
            text: 'Cancel',
            on: {
                click: () => {
                    confirmation.hidden = true;
                    status.textContent = '';
                    removeButton.focus();
                },
            },
        });
        const confirmation = h('div', {
            className: 'po--bulk-modal-confirmation',
            hidden: true,
        },
            h('p', {
                text: `Remove ${selections.length} selected chat(s) from their folders? This will not delete them from the AI platform.`,
            }),
            h('div', { className: 'po--bulk-modal-confirmation-actions' }, confirmRemove, cancelRemove)
        );

        let isBusy = false;
        const actionButtons = [];
        const updateActions = () => {
            actionButtons.forEach(({ button, action }) => {
                button.disabled = isBusy || (action !== 'remove' && !target.value);
            });
            target.disabled = isBusy;
            closeButton.disabled = isBusy;
            confirmRemove.disabled = isBusy;
            cancelRemove.disabled = isBusy;
        };

        async function runAction(action, confirmed = false) {
            if (isBusy) return;
            if (action === 'remove' && !confirmed) {
                confirmation.hidden = false;
                status.textContent = 'Confirm that you want to remove these chats from your folders.';
                confirmRemove.focus();
                return;
            }

            isBusy = true;
            status.textContent = 'Organizing selected chats...';
            updateActions();
            try {
                const targetFolderName = target.value;
                const result = await onAction(action, targetFolderName);
                if (!result.changed) {
                    status.textContent = result.message || 'No changes were needed.';
                    confirmation.hidden = true;
                    return;
                }

                closeModal(false);
                try {
                    await onComplete({ action, targetFolderName, result });
                } catch (error) {
                    console.error('Failed to finish bulk organization:', error);
                }
                document.getElementById('po--folder-select-button')?.focus();
            } catch (error) {
                console.error('Failed to organize selected chats:', error);
                status.textContent = 'Could not organize selected chats.';
            } finally {
                isBusy = false;
                updateActions();
            }
        }

        target.addEventListener('change', () => {
            status.textContent = '';
            updateActions();
        });

        const addButton = h('button', {
            type: 'button',
            className: 'po--bulk-modal-action',
            text: 'Add to folder',
            on: { click: () => runAction('add') },
        });
        const moveButton = h('button', {
            type: 'button',
            className: 'po--bulk-modal-action',
            text: 'Move to folder',
            on: { click: () => runAction('move') },
        });
        const removeButton = h('button', {
            type: 'button',
            className: 'po--bulk-modal-action po--bulk-modal-remove',
            text: 'Remove from folders',
            on: { click: () => runAction('remove') },
        });
        actionButtons.push(
            { button: addButton, action: 'add' },
            { button: moveButton, action: 'move' },
            { button: removeButton, action: 'remove' }
        );

        const selectionList = h('ul', {
            className: 'po--bulk-modal-selections',
            attrs: { 'aria-label': 'Selected chats' },
        }, ...selections.map(selection => {
            const folder = folders.find(item => item.folderName === selection.folderName);
            const prompt = folder?.prompts.find(item => item.link === selection.link);
            return h('li', { className: 'po--bulk-modal-selection' },
                h('span', { className: 'po--bulk-modal-selection-title', text: prompt?.name || 'Untitled chat' }),
                h('span', { className: 'po--bulk-modal-selection-folder', text: selection.folderName })
            );
        }));

        const dialog = h('section', {
            className: 'po--bulk-modal',
            attrs: {
                role: 'dialog',
                'aria-modal': 'true',
                'aria-labelledby': 'po--bulk-modal-title',
                'aria-describedby': 'po--bulk-modal-description',
            },
            on: {
                keydown: event => {
                    if (event.key === 'Escape' && !isBusy) {
                        event.preventDefault();
                        event.stopPropagation();
                        closeModal();
                    } else if (event.key === 'Tab') {
                        trapFocus(dialog, event);
                    }
                },
            },
        },
            h('div', { className: 'po--bulk-modal-header' },
                h('div', {},
                    h('h2', {
                        id: 'po--bulk-modal-title',
                        className: 'po--bulk-modal-title',
                        text: 'Organize selected chats',
                    }),
                    h('p', {
                        id: 'po--bulk-modal-description',
                        className: 'po--bulk-modal-description',
                        text: `${selections.length} selected. Choose a destination to add or move chats, or remove them from folders.`,
                    })
                ),
                closeButton
            ),
            selectionList,
            h('label', {
                className: 'po--bulk-modal-target-label',
                text: 'Destination folder',
            }, target),
            status,
            confirmation,
            h('div', { className: 'po--bulk-modal-actions' }, addButton, moveButton, removeButton)
        );

        overlay.addEventListener('click', event => {
            if (event.target === overlay && !isBusy) closeModal();
        });
        overlay.appendChild(dialog);
        document.body.appendChild(overlay);
        updateActions();
        target.focus();
    }

    PO.ui.bulkModal = Object.freeze({ show });
})();
