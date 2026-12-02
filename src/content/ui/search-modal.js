(() => {
    const PO = (globalThis.PromptOrganizer ??= {});
    PO.ui ??= {};
    const { PLATFORM_LABELS } = globalThis.PromptOrganizerConstants;
    const { h } = PO.dom;
    const { getPlatformForLink } = PO.platform;

    // Persist across openings within the page lifetime.
    let activeSearchQuery = '';
    let activePlatformFilter = 'all';

    const capitalize = value => value.charAt(0).toUpperCase() + value.slice(1);

    function findResults(folders, rawQuery, platformFilter) {
        const query = rawQuery.trim().toLocaleLowerCase();
        const items = [];

        folders.folders.forEach(folder => {
            const folderMatches = Boolean(query)
                && String(folder.folderName).toLocaleLowerCase().includes(query);

            const matchingPrompts = folder.prompts.filter(prompt => {
                const platform = getPlatformForLink(prompt.link, prompt.platform);
                const matchesPlatform = platformFilter === 'all'
                    || (platform?.id || prompt.platform) === platformFilter;
                const matchesSearch = !query
                    || folderMatches
                    || String(prompt.name || '').toLocaleLowerCase().includes(query);
                return matchesPlatform && matchesSearch;
            });

            matchingPrompts.forEach(prompt => items.push({ folder, prompt }));
            if (folderMatches && platformFilter === 'all' && matchingPrompts.length === 0) {
                items.push({ folder, prompt: null });
            }
        });

        return { items, query };
    }

    function getStatusText(count, query, platformFilter) {
        if (count) return `${count} ${count === 1 ? 'result' : 'results'}`;
        if (query) return 'No matching chats or folders.';
        if (platformFilter !== 'all') {
            return `No chats saved for ${PLATFORM_LABELS[platformFilter] || platformFilter}.`;
        }
        return 'No chats saved in your folders yet.';
    }

    function createPromptResult(folder, prompt, closeModal) {
        const platform = getPlatformForLink(prompt.link, prompt.platform);
        const platformName = PLATFORM_LABELS[platform?.id || prompt.platform]
            || platform?.id
            || prompt.platform
            || 'AI chat';

        return h('a', {
            className: 'po--search-result',
            href: prompt.link,
            target: '_blank',
            rel: 'noopener noreferrer',
            on: { click: closeModal },
        },
            platform?.createIcon?.(),
            h('span', { className: 'po--search-result-text' },
                h('span', { className: 'po--search-result-title', text: prompt.name || 'Untitled chat' }),
                h('span', { className: 'po--search-result-metadata', text: `${folder.folderName} · ${platformName}` })
            )
        );
    }

    function createFolderResult(folder, closeModal) {
        return h('button', {
            type: 'button',
            className: 'po--search-result po--search-folder-result',
            on: {
                click: () => {
                    closeModal();
                    const folderElement = [...document.querySelectorAll('#po--folders .po--folder-item-container')]
                        .find(element => element.dataset.folderName === folder.folderName);
                    if (!folderElement) return;
                    if (folder.hidden) folderElement.querySelector('.po--folder-title')?.click();
                    folderElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                },
            },
        },
            h('span', { className: 'po--search-result-title', text: folder.folderName }),
            h('span', { className: 'po--search-result-metadata', text: 'Empty folder' })
        );
    }

    function trapFocus(dialog, event) {
        const focusable = [...dialog.querySelectorAll('input:not(:disabled), select:not(:disabled), button:not(:disabled), a[href]')];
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

    function show(folders, triggerButton) {
        const overlay = h('div', { className: 'po--search-modal-overlay' });

        const closeModal = () => {
            overlay.remove();
            if (triggerButton.isConnected) triggerButton.focus();
        };

        const closeButton = h('button', {
            type: 'button',
            className: 'po--search-modal-close',
            text: 'Close',
            attrs: { 'aria-label': 'Close search' },
            on: { click: closeModal },
        });

        const searchInput = h('input', {
            type: 'search',
            className: 'po--search-modal-input',
            placeholder: 'Search chats or folders',
            autocomplete: 'off',
            value: activeSearchQuery,
            attrs: { 'aria-label': 'Search chats or folders' },
        });

        const platformSelect = h('select', {
            className: 'po--search-modal-platform',
            attrs: { 'aria-label': 'Filter chats by platform' },
        },
            h('option', { value: 'all', text: 'All platforms' }),
            ...Object.keys(PO.platform.getRegistry()).sort().map(id =>
                h('option', { value: id, text: PLATFORM_LABELS[id] || capitalize(id) })
            )
        );
        platformSelect.value = activePlatformFilter;

        const resultStatus = h('div', {
            className: 'po--search-results-status',
            attrs: { role: 'status', 'aria-live': 'polite' },
        });
        const results = h('ul', {
            className: 'po--search-results',
            attrs: { 'aria-label': 'Search results' },
        });

        const renderResults = () => {
            const { items, query } = findResults(folders, activeSearchQuery, activePlatformFilter);
            results.replaceChildren(...items.map(({ folder, prompt }) =>
                h('li', {}, prompt
                    ? createPromptResult(folder, prompt, closeModal)
                    : createFolderResult(folder, closeModal))
            ));
            resultStatus.textContent = getStatusText(items.length, query, activePlatformFilter);
        };

        searchInput.addEventListener('input', () => {
            activeSearchQuery = searchInput.value;
            renderResults();
        });
        platformSelect.addEventListener('change', () => {
            activePlatformFilter = platformSelect.value;
            renderResults();
        });

        const dialog = h('section', {
            className: 'po--search-modal',
            attrs: {
                role: 'dialog',
                'aria-modal': 'true',
                'aria-labelledby': 'po--search-modal-title',
                'aria-describedby': 'po--search-modal-description',
            },
            on: {
                keydown: event => {
                    if (event.key === 'Escape') {
                        event.preventDefault();
                        event.stopPropagation();
                        closeModal();
                    } else if (event.key === 'Tab') {
                        trapFocus(dialog, event);
                    }
                },
            },
        },
            h('div', { className: 'po--search-modal-header' },
                h('div', {},
                    h('h2', { id: 'po--search-modal-title', className: 'po--search-modal-title', text: 'Search your chats' }),
                    h('p', {
                        id: 'po--search-modal-description',
                        className: 'po--search-modal-description',
                        text: 'Find chats by title or folder, across your AI platforms.',
                    })
                ),
                closeButton
            ),
            h('div', { className: 'po--search-modal-filters' },
                searchInput,
                h('label', { className: 'po--search-modal-platform-label', text: 'Platform' }, platformSelect)
            ),
            resultStatus,
            results
        );

        overlay.addEventListener('click', event => {
            if (event.target === overlay) closeModal();
        });
        overlay.appendChild(dialog);
        document.body.appendChild(overlay);
        renderResults();
        searchInput.focus();
    }

    PO.ui.searchModal = Object.freeze({ show });
})();
