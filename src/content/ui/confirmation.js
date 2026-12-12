(() => {
    const PO = (globalThis.PromptOrganizer ??= {});
    PO.ui ??= {};
    const { h } = PO.dom;

    function show({
        title = 'Confirm action',
        message,
        confirmText = 'Confirm',
        danger = false,
        onConfirm,
        onCancel,
    }) {
        const overlay = h('div', { className: 'po--confirmation-overlay' });
        const close = (confirmed = false) => {
            overlay.remove();
            document.removeEventListener('keydown', handleKeyDown);
            if (confirmed) onConfirm?.();
            else onCancel?.();
        };
        const handleKeyDown = event => {
            if (event.key === 'Escape') close();
        };

        const closeButton = h('button', {
            type: 'button',
            className: 'po--confirmation-close',
            text: '×',
            attrs: { 'aria-label': 'Close confirmation' },
            on: { click: () => close() },
        });
        const confirmButton = h('button', {
            type: 'button',
            className: `po--confirmation-confirm${danger ? ' po--confirmation-danger' : ''}`,
            text: confirmText,
            on: { click: () => close(true) },
        });
        const header = h('div', { className: 'po--confirmation-header' },
            h('h2', { id: 'po--confirmation-title', className: 'po--confirmation-title', text: title }),
            closeButton
        );
        const modal = h('div', {
            className: 'po--confirmation-modal',
            attrs: { role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'po--confirmation-title', 'aria-describedby': 'po--confirmation-message' },
        },
            header,
            h('p', { id: 'po--confirmation-message', className: 'po--confirmation-message', text: message }),
            h('div', { className: 'po--confirmation-actions' }, confirmButton)
        );

        overlay.addEventListener('click', event => {
            if (event.target === overlay) close();
        });
        document.addEventListener('keydown', handleKeyDown);
        overlay.appendChild(modal);
        document.body.appendChild(overlay);
        closeButton.focus();
    }

    PO.ui.confirmation = Object.freeze({ show });
})();
