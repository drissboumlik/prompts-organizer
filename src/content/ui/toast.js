(() => {
    const PO = (globalThis.PromptOrganizer ??= {});
    PO.ui ??= {};
    const { h } = PO.dom;
    const CONTAINER_ID = 'po--toast-container';
    const DURATION = 10000;

    function getContainer() {
        let container = document.getElementById(CONTAINER_ID);
        if (!container) {
            container = h('div', {
                id: CONTAINER_ID,
                className: CONTAINER_ID,
                attrs: { 'aria-live': 'polite', 'aria-atomic': 'false' },
            });
            document.body.appendChild(container);
        }
        return container;
    }

    function show(message, type = 'error') {
        const normalizedType = type === 'success' ? 'success' : type === 'warning' ? 'warning' : 'error';
        const container = getContainer();
        const toast = h('div', {
            className: `po--toast po--toast-${normalizedType}`,
            attrs: { role: normalizedType === 'error' ? 'alert' : 'status' },
        });
        const indicator = h('span', {
            className: 'po--toast-indicator',
            text: normalizedType === 'success' ? '\u2713' : normalizedType === 'warning' ? '!' : '\u00d7',
            attrs: { 'aria-hidden': 'true' },
        });
        const text = h('span', { className: 'po--toast-message', text: message });
        const progress = h('span', {
            className: 'po--toast-progress',
            attrs: { 'aria-hidden': 'true' },
        });
        progress.style.animationDuration = `${DURATION}ms`;
        const close = h('button', {
            className: 'po--toast-close',
            text: '\u00d7',
            attrs: { type: 'button', 'aria-label': 'Dismiss notification' },
        });

        let dismissed = false;
        const dismiss = () => {
            if (dismissed) return;
            dismissed = true;
            toast.classList.add('po--toast-hiding');
            toast.addEventListener('transitionend', () => toast.remove(), { once: true });
            window.setTimeout(() => toast.remove(), 300);
        };

        close.addEventListener('click', dismiss);
        toast.append(indicator, text, close, progress);
        container.appendChild(toast);

        while (container.children.length > 4) {
            container.firstElementChild?.remove();
        }

        window.setTimeout(dismiss, DURATION);
    }

    PO.ui.toast = Object.freeze({ show });
})();
