(() => {
    const PO = (globalThis.PromptOrganizer ??= {});
    PO.ui ??= {};
    const { FOLDER_ORDER_START, FOLDER_BACKGROUND_OPACITY, DEFAULT_FOLDER_COLOR,
        PANEL_SHORTCUT_KEY, DEFAULT_PANEL_SHORTCUT } = globalThis.PromptOrganizerConstants;
    const { h } = PO.dom;

    const WRAPPER_ID = 'po--folder-wrapper';
    const countLabel = count => `${count} ${count === 1 ? 'prompt' : 'prompts'}`;
    let selectionMode = false;
    let selectedPrompts = new Map();
    let bulkTargetFolderName = '';
    let bulkFeedback = '';
    const PROMPT_DRAG_TYPE = 'application/x-prompts-organizer-prompt';
    const FOLDER_DRAG_TYPE = 'application/x-prompts-organizer-folder';

    const getSelectionKey = (folderName, link) => JSON.stringify([folderName, link]);

    function clearDragStyles() {
        document.querySelectorAll('.po--dragging, .po--drag-over').forEach(element => {
            element.classList.remove('po--dragging', 'po--drag-over');
        });
    }

    function dragTypes(event) {
        return [...(event.dataTransfer?.types || [])];
    }

    function supportsDrop(event) {
        const types = dragTypes(event);
        return types.includes(PROMPT_DRAG_TYPE) || types.includes(FOLDER_DRAG_TYPE);
    }

    function readDraggedPrompt(transfer) {
        const { sourceFolderName, link } = JSON.parse(transfer.getData(PROMPT_DRAG_TYPE));
        if (typeof sourceFolderName !== 'string' || typeof link !== 'string') {
            throw new Error('Invalid dragged chat data.');
        }
        return { sourceFolderName, link };
    }

    /** Index to insert at, using the vertical midpoint. `sourceIndex` adjusts same-list moves. */
    function dropIndex(event, element, targetIndex, sourceIndex = -1) {
        const rect = element.getBoundingClientRect();
        const insertAfter = event.clientY >= rect.top + rect.height / 2;
        let newIndex = targetIndex + Number(insertAfter);
        if (sourceIndex > -1 && sourceIndex < newIndex) newIndex -= 1;
        return newIndex;
    }

    async function applyDrop(event, targetFolderName, targetElement) {
        const transfer = event.dataTransfer;
        if (!transfer) return;

        try {
            if (transfer.types.includes(PROMPT_DRAG_TYPE)) {
                const { sourceFolderName, link } = readDraggedPrompt(transfer);
                await PO.folders.movePromptToFolder(sourceFolderName, targetFolderName, link);
                return;
            }

            if (transfer.types.includes(FOLDER_DRAG_TYPE)) {
                const draggedFolderName = transfer.getData(FOLDER_DRAG_TYPE);
                if (!draggedFolderName || draggedFolderName === targetFolderName) return;

                const folders = await PO.storage.load();
                const sourceIndex = folders.folders.findIndex(folder =>
                    folder.folderName === draggedFolderName
                );
                const targetIndex = folders.folders.findIndex(folder =>
                    folder.folderName === targetFolderName
                );
                if (sourceIndex === -1 || targetIndex === -1) return;

                await PO.folders.reorderFolder(
                    draggedFolderName,
                    dropIndex(event, targetElement, targetIndex, sourceIndex)
                );
            }
        } catch (error) {
            console.error('Failed to apply drag-and-drop folder action:', error);
            PO.ui.toast.show('Could not move the chat or folder.');
        }
    }

    async function applyPromptReorder(event, targetFolderName, targetLink, targetElement) {
        const transfer = event.dataTransfer;
        if (!transfer?.types.includes(PROMPT_DRAG_TYPE)) return;

        try {
            const { sourceFolderName, link } = readDraggedPrompt(transfer);
            const folders = await PO.storage.load();
            const sourceFolder = folders.folders.find(folder => folder.folderName === sourceFolderName);
            const targetFolder = folders.folders.find(folder => folder.folderName === targetFolderName);
            if (!sourceFolder || !targetFolder) return;

            const sourceIndex = sourceFolder.prompts.findIndex(item =>
                PO.platform.areSameConversationLinks(item.link, link)
            );
            const targetIndex = targetFolder.prompts.findIndex(item =>
                PO.platform.areSameConversationLinks(item.link, targetLink)
            );
            if (sourceIndex === -1 || targetIndex === -1) return;

            const sameFolder = sourceFolderName === targetFolderName;
            await PO.folders.reorderPrompt(
                sourceFolderName,
                link,
                targetFolderName,
                dropIndex(event, targetElement, targetIndex, sameFolder ? sourceIndex : -1)
            );
        } catch (error) {
            console.error('Failed to reorder chat:', error);
            PO.ui.toast.show('Could not reorder the chat.');
        }
    }

    function updateBulkToolbar() {
        const selectedCount = document.getElementById('po--bulk-selected-count');
        const organizeButton = document.getElementById('po--bulk-open-modal');
        if (!selectedCount || !organizeButton) return;

        selectedCount.textContent = bulkFeedback || `${selectedPrompts.size} selected`;
        document.querySelectorAll('.po--bulk-select-checkbox').forEach(checkbox => {
            checkbox.checked = selectedPrompts.has(checkbox.dataset.selectionKey);
        });
        organizeButton.disabled = selectedPrompts.size === 0;
    }

    async function executeBulkAction(action, targetFolderName) {
        try {
            return await PO.folders.bulkOrganize({
                action,
                selections: [...selectedPrompts.values()],
                targetFolderName,
            });
        } catch (error) {
            console.error('Failed to organize selected chats:', error);
            return { changed: false, count: 0, message: 'Could not organize selected chats.' };
        }
    }

    function createBulkToolbar(folders) {
        const toolbar = h('div', {
            id: 'po--bulk-toolbar',
            className: 'po--bulk-toolbar',
            hidden: !selectionMode,
        },
            h('span', {
                id: 'po--bulk-selected-count',
                className: 'po--bulk-selected-count',
                attrs: { 'aria-live': 'polite' },
                text: bulkFeedback || `${selectedPrompts.size} selected`,
            }),
            h('button', {
                    id: 'po--bulk-open-modal',
                    type: 'button',
                    disabled: true,
                    text: 'Organize selected',
                    on: {
                        click: event => {
                            const triggerButton = event.currentTarget;
                            PO.ui.bulkModal.show({
                                folders: folders.folders,
                                selections: [...selectedPrompts.values()],
                                initialTargetFolderName: bulkTargetFolderName,
                                triggerButton,
                                onAction: executeBulkAction,
                                onComplete: async ({ action, targetFolderName, result }) => {
                                    selectedPrompts.clear();
                                    if (targetFolderName) bulkTargetFolderName = targetFolderName;
                                    const verb = { move: 'Moved', remove: 'Removed' }[action];
                                    bulkFeedback = `${verb} ${result.count} chat(s).`;
                                    try {
                                        await render();
                                    } catch (error) {
                                        console.error('Failed to refresh folders after bulk organization:', error);
                                    }
                                },
                            });
                        },
                    },
                })
        );

        updateBulkToolbar();
        return toolbar;
    }

    function createActionButton({ title, label, icon, danger = false, onClick }) {
        return h('button', {
            type: 'button',
            className: `po--pointer po--action-button${danger ? ' po--delete-button' : ''}`,
            title,
            attrs: { 'aria-label': label },
            on: {
                click: event => {
                    event.stopPropagation();
                    onClick();
                },
            },
        }, PO.icons.action(icon));
    }

    function createTab(wrapper, panelHidden) {
        const toggleButton = h('button', {
            type: 'button',
            className: 'po--folder-tab-toggle',
            text: 'Folders',
            attrs: { 'aria-expanded': String(!panelHidden) },
        });
        toggleButton.addEventListener('click', () => {
            wrapper.classList.toggle('po--visible');
            const visible = wrapper.classList.contains('po--visible');
            toggleButton.setAttribute('aria-expanded', String(visible));
            PO.folders.setPanelHidden(!visible);
        });

        const syncButton = h('button', {
            type: 'button',
            className: 'po--folder-sync-button',
            title: 'Sync folders',
            attrs: { 'aria-label': 'Sync folders from other tabs' },
            on: {
                click: event => {
                    event.stopPropagation();
                    render();
                },
            },
        }, PO.icons.sync());

        return h('div', { id: 'po--toggle-folder-wrapper', className: 'po--toggle-folder-wrapper' },
            h('div', { className: 'po--folder-tab' }, toggleButton, syncButton)
        );
    }

    function createPromptItem(folder, prompt) {
        const platform = PO.platform.getPlatformForLink(prompt.link, prompt.platform);
        const selectionKey = getSelectionKey(folder.folderName, prompt.link);
        const selectionCheckbox = selectionMode
            ? h('input', {
                type: 'checkbox',
                className: 'po--bulk-select-checkbox',
                checked: selectedPrompts.has(selectionKey),
                dataset: { selectionKey },
                attrs: { 'aria-label': `Select ${prompt.name || 'chat'} in ${folder.folderName}` },
                on: {
                    change: event => {
                        if (event.target.checked) {
                            selectedPrompts.set(selectionKey, { folderName: folder.folderName, link: prompt.link });
                        } else {
                            selectedPrompts.delete(selectionKey);
                        }
                        bulkFeedback = '';
                        updateBulkToolbar();
                    },
                },
            })
            : null;

        const link = h('a', {
            className: 'po--prompt-item-link',
            href: prompt.link,
            target: '_blank',
            rel: 'noopener noreferrer',
        },
            platform?.createIcon?.(),
            h('span', { className: 'po--prompt-item-title', text: prompt.name })
        );

        const removeButton = createActionButton({
            title: 'Remove prompt',
            label: `Remove prompt ${prompt.name}`,
            icon: 'delete',
            danger: true,
            onClick: () => {
                PO.ui.confirmation.show({
                    title: 'Remove prompt',
                    message: `Are you sure you want to remove "${prompt.name}"? It will be moved to the trash and can be restored from the options page.`,
                    confirmText: 'Remove',
                    danger: true,
                    onConfirm: () => PO.folders.removePrompt(folder.folderName, prompt.link),
                });
            },
        });

        const isActive = PO.platform.areSameConversationLinks(window.location.href, prompt.link);
        return h('div', {
            className: `po--prompt-item-wrapper${isActive ? ' po--active' : ''}${selectionMode ? ' po--bulk-selecting' : ''}`,
            draggable: !selectionMode,
            on: {
                dragstart: event => {
                    if (selectionMode || event.target.closest('button, input')) {
                        event.preventDefault();
                        return;
                    }
                    event.dataTransfer.setData(PROMPT_DRAG_TYPE, JSON.stringify({
                        sourceFolderName: folder.folderName,
                        link: prompt.link,
                    }));
                    event.dataTransfer.effectAllowed = 'move';
                    event.currentTarget.classList.add('po--dragging');
                },
                dragend: clearDragStyles,
                dragover: event => {
                    if (!dragTypes(event).includes(PROMPT_DRAG_TYPE)) return;
                    event.preventDefault();
                    event.stopPropagation();
                    event.dataTransfer.dropEffect = 'move';
                    event.currentTarget.classList.add('po--drag-over');
                    event.currentTarget.closest('.po--folder-item-container')
                        ?.classList.remove('po--drag-over');
                },
                dragleave: event => {
                    if (!event.currentTarget.contains(event.relatedTarget)) {
                        event.currentTarget.classList.remove('po--drag-over');
                    }
                },
                drop: event => {
                    if (!dragTypes(event).includes(PROMPT_DRAG_TYPE)) return;
                    event.preventDefault();
                    event.stopPropagation();
                    event.currentTarget.classList.remove('po--drag-over');
                    applyPromptReorder(event, folder.folderName, prompt.link, event.currentTarget);
                },
            },
        }, selectionCheckbox, link, removeButton);
    }

    function createFolderItem(folder) {
        const editButton = createActionButton({
            title: 'Edit folder',
            label: `Edit folder ${folder.folderName}`,
            icon: 'edit',
            onClick: async () => {
                const folders = await PO.storage.load();
                const current = folders.folders.find(f => f.folderName === folder.folderName);
                if (!current) return;
                PO.ui.folderModal.show({
                    folderName: current.folderName,
                    color: current.color,
                    oldName: current.folderName,
                    order: current.order,
                });
            },
        });

        const deleteButton = createActionButton({
            title: 'Delete folder',
            label: `Delete folder ${folder.folderName}`,
            icon: 'delete',
            danger: true,
            onClick: () => {
                PO.ui.confirmation.show({
                    title: 'Delete folder',
                    message: `Are you sure you want to delete "${folder.folderName}"? It will be moved to the trash and can be restored from the options page.`,
                    confirmText: 'Delete',
                    danger: true,
                    onConfirm: () => PO.folders.deleteFolder(folder.folderName),
                });
            },
        });

        const promptList = h('div', {
            className: `po--prompt-item ${folder.hidden ? 'po--hidden' : 'po--visible'}`,
        }, ...folder.prompts.map(prompt => createPromptItem(folder, prompt)));

        const title = h('span', {
            className: 'po--pointer po--folder-title',
            draggable: true,
            attrs: { 'data-folderName': folder.folderName },
            on: {
                dragstart: event => {
                    event.dataTransfer.setData(FOLDER_DRAG_TYPE, folder.folderName);
                    event.dataTransfer.effectAllowed = 'move';
                    event.currentTarget.classList.add('po--dragging');
                },
                dragend: clearDragStyles,
                click: () => {
                    folder.hidden = !folder.hidden;
                    promptList.classList.toggle('po--hidden', folder.hidden);
                    PO.folders.setFolderHidden(folder.folderName, folder.hidden);
                },
            },
        },
            h('span', {
                className: 'po--folder-order',
                title: `Folder order: ${folder.order + FOLDER_ORDER_START}`,
                text: `#${folder.order + FOLDER_ORDER_START}`,
            }),
            h('span', { className: 'po--folder-name', text: folder.folderName }),
            h('span', {
                className: 'po--folder-prompt-count',
                title: countLabel(folder.prompts.length),
                text: String(folder.prompts.length),
                attrs: { 'aria-label': countLabel(folder.prompts.length) },
            })
        );

        const header = h('div', { className: 'po--folder-list-item' },
            title,
            h('div', { className: 'po--folder-actions' }, editButton, deleteButton)
        );
        header.style.backgroundColor =
            `rgb(from ${folder.color || DEFAULT_FOLDER_COLOR} r g b / ${FOLDER_BACKGROUND_OPACITY})`;

        return h('div', {
            className: 'po--folder-item-container',
            dataset: { folderName: folder.folderName },
            on: {
                dragover: event => {
                    if (!supportsDrop(event)) return;
                    event.preventDefault();
                    event.dataTransfer.dropEffect = 'move';
                    event.currentTarget.classList.add('po--drag-over');
                },
                dragleave: event => {
                    if (!event.currentTarget.contains(event.relatedTarget)) {
                        event.currentTarget.classList.remove('po--drag-over');
                    }
                },
                drop: event => {
                    if (!supportsDrop(event)) return;
                    event.preventDefault();
                    event.stopPropagation();
                    event.currentTarget.classList.remove('po--drag-over');
                    applyDrop(event, folder.folderName, event.currentTarget);
                },
            },
        }, header, promptList);
    }

    function createContent(folders) {
        const newFolderButton = h('button', {
            id: 'po--prompt-folder-btn',
            type: 'button',
            className: 'po--folder-new-button po--prompt-folder-btn',
            title: 'Create folder',
            attrs: { 'aria-label': 'Create folder' },
            on: { click: () => PO.ui.folderModal.show() },
        }, PO.icons.plus(), 'New Folder');

        const container = h('div', {
            id: 'po--folder-wrapper-container',
            className: 'po--folder-wrapper-container',
        });

        const searchButton = h('button', {
            type: 'button',
            className: 'po--folder-search-button',
            title: 'Search chats',
            attrs: { 'aria-label': 'Search chats and folders' },
            on: { click: () => PO.ui.searchModal.show(folders, searchButton) },
        }, PO.icons.search(), h('span', { text: 'Search' }));

        const selectionButton = h('button', {
            id: 'po--folder-select-button',
            type: 'button',
            className: `po--folder-select-button${selectionMode ? ' po--is-active' : ''}`,
            title: selectionMode ? 'Cancel chat selection' : 'Select chats for bulk actions',
            attrs: {
                'aria-label': selectionMode ? 'Cancel chat selection' : 'Select chats',
                'aria-pressed': String(selectionMode),
            },
            on: {
                click: () => {
                    selectionMode = !selectionMode;
                    bulkFeedback = '';
                    if (!selectionMode) selectedPrompts.clear();
                    render().then(() => {
                        document.getElementById('po--folder-select-button')?.focus();
                    }).catch(error => {
                        console.error('Failed to update chat selection mode:', error);
                    });
                },
            },
        }, PO.icons.select(), h('span', { text: selectionMode ? 'Done' : 'Select' }));

        if (!folders.folders.length) {
            container.append(
                h('div', { className: 'po--folder-panel-header' },
                    h('span', { className: 'po--folder-panel-title', text: 'Your folders' }),
                    h('div', { className: 'po--folder-panel-tools' }, newFolderButton)
                ),
                h('div', {
                    className: 'po--no-folders-message',
                    text: 'No folders yet. Create one to get started.',
                })
            );
            return container;
        }

        container.append(
            h('div', { className: 'po--folder-panel-header' },
                h('span', { className: 'po--folder-panel-title', text: 'Your folders' }),
                h('div', { className: 'po--folder-panel-tools' },
                    newFolderButton,
                    searchButton,
                    selectionButton
                )
            ),
            createBulkToolbar(folders),
            h('div', { id: 'po--folders-container', className: 'po--folders-container' },
                h('div', { id: 'po--folders', className: 'po--folders' }, ...folders.folders.map(createFolderItem))
            )
        );
        return container;
    }

    async function render(animateInitialVisibility = false) {
        const folders = await PO.storage.load();
        const scrollTop = document.getElementById('po--folders-container')?.scrollTop ?? 0;
        const availableSelections = new Set(folders.folders.flatMap(folder =>
            folder.prompts.map(prompt => getSelectionKey(folder.folderName, prompt.link))
        ));
        selectedPrompts.forEach((_selection, key) => {
            if (!availableSelections.has(key)) selectedPrompts.delete(key);
        });
        if (!folders.folders.some(folder => folder.folderName === bulkTargetFolderName)) {
            bulkTargetFolderName = '';
        }

        const wrapper = h('div', { id: WRAPPER_ID, className: 'po--folder-wrapper' });
        if (!animateInitialVisibility && !folders.hidden) wrapper.classList.add('po--visible');
        wrapper.append(createTab(wrapper, folders.hidden), createContent(folders));

        document.getElementById(WRAPPER_ID)?.remove();
        document.body.appendChild(wrapper);
        updateBulkToolbar();

        if (animateInitialVisibility && !folders.hidden) {
            requestAnimationFrame(() => {
                if (wrapper.isConnected) wrapper.classList.add('po--visible');
            });
        }

        const list = document.getElementById('po--folders-container');
        if (list) list.scrollTop = scrollTop;
    }

    // Configurable panel shortcut (set in the options page; default Alt+P).
    let panelShortcut = DEFAULT_PANEL_SHORTCUT;

    function normalizeShortcut(combo) {
        if (typeof combo !== 'string') return '';
        const parts = combo.split('+').map(part => part.trim()).filter(Boolean);
        const key = parts.pop() ?? '';
        const modifiers = ['Ctrl', 'Alt', 'Shift', 'Meta']
            .filter(mod => parts.some(part => part.toLowerCase() === mod.toLowerCase()));
        if (!modifiers.length) return '';
        const canonicalKey = key === 'Space' ? 'Space'
            : key.length === 1 ? key.toUpperCase() : key;
        return [...modifiers, canonicalKey].join('+');
    }

    function getEventCombo(event) {
        const parts = [];
        if (event.ctrlKey) parts.push('Ctrl');
        if (event.altKey) parts.push('Alt');
        if (event.shiftKey) parts.push('Shift');
        if (event.metaKey) parts.push('Meta');
        parts.push(event.key === ' ' ? 'Space'
            : event.key.length === 1 ? event.key.toUpperCase() : event.key);
        return parts.join('+');
    }

    const shortcut = () => normalizeShortcut(panelShortcut);

    chrome.storage.local.get(PANEL_SHORTCUT_KEY, result => {
        const stored = result?.[PANEL_SHORTCUT_KEY];
        if (typeof stored === 'string' && stored.trim()) panelShortcut = stored.trim();
    });
    chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes[PANEL_SHORTCUT_KEY]) {
            const stored = changes[PANEL_SHORTCUT_KEY].newValue;
            panelShortcut = typeof stored === 'string' && stored.trim() ? stored.trim() : DEFAULT_PANEL_SHORTCUT;
        }
    });

    document.addEventListener('keydown', event => {
        const expected = shortcut();
        if (!expected || getEventCombo(event) !== expected) return;
        event.preventDefault();
        document.querySelector('#po--toggle-folder-wrapper .po--folder-tab-toggle')?.click();
    });

    PO.ui.panel = Object.freeze({ render });
})();
