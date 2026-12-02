(() => {
    const PO = (globalThis.PromptOrganizer ??= {});
    PO.ui ??= {};
    const { FOLDER_ORDER_START, FOLDER_BACKGROUND_OPACITY, DEFAULT_FOLDER_COLOR } = globalThis.PromptOrganizerConstants;
    const { h } = PO.dom;

    const WRAPPER_ID = 'po--folder-wrapper';
    const countLabel = count => `${count} ${count === 1 ? 'prompt' : 'prompts'}`;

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
                if (!confirm(`Are you sure you want to delete the prompt "${prompt.name}"? This action cannot be undone.`)) return;
                PO.folders.removePrompt(folder.folderName, prompt.link);
            },
        });

        const isActive = PO.platform.areSameConversationLinks(window.location.href, prompt.link);
        return h('div', { className: `po--prompt-item-wrapper${isActive ? ' po--active' : ''}` }, link, removeButton);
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
                if (!confirm(`Are you sure you want to delete the folder "${folder.folderName}"? This action cannot be undone.`)) return;
                PO.folders.deleteFolder(folder.folderName);
            },
        });

        const promptList = h('div', {
            className: `po--prompt-item ${folder.hidden ? 'po--hidden' : 'po--visible'}`,
        }, ...folder.prompts.map(prompt => createPromptItem(folder, prompt)));

        const title = h('span', {
            className: 'po--pointer po--folder-title',
            attrs: { 'data-folderName': folder.folderName },
            on: {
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
        }, header, promptList);
    }

    function createContent(folders) {
        const newFolderButton = h('button', {
            id: 'po--prompt-folder-btn',
            on: { click: () => PO.ui.folderModal.show() },
        }, PO.icons.plus(), 'New Folder');

        const container = h('div', {
            id: 'po--folder-wrapper-container',
            className: 'po--folder-wrapper-container',
        }, newFolderButton);

        if (!folders.folders.length) {
            container.append(h('div', {
                className: 'po--no-folders-message',
                text: '📂 No folders yet. Create one to get started!',
            }));
            return container;
        }

        const searchButton = h('button', {
            type: 'button',
            className: 'po--folder-search-button',
            attrs: { 'aria-label': 'Search chats and folders' },
            on: { click: () => PO.ui.searchModal.show(folders, searchButton) },
        }, PO.icons.search(), h('span', { text: 'Search chats' }));

        container.append(
            searchButton,
            h('div', { id: 'po--folders-container' },
                h('div', { id: 'po--folders' }, ...folders.folders.map(createFolderItem))
            )
        );
        return container;
    }

    async function render(animateInitialVisibility = false) {
        const folders = await PO.storage.load();
        const scrollTop = document.getElementById('po--folders-container')?.scrollTop ?? 0;

        const wrapper = h('div', { id: WRAPPER_ID, className: 'po--folder-wrapper' });
        if (!animateInitialVisibility && !folders.hidden) wrapper.classList.add('po--visible');
        wrapper.append(createTab(wrapper, folders.hidden), createContent(folders));

        document.getElementById(WRAPPER_ID)?.remove();
        document.body.appendChild(wrapper);

        if (animateInitialVisibility && !folders.hidden) {
            requestAnimationFrame(() => {
                if (wrapper.isConnected) wrapper.classList.add('po--visible');
            });
        }

        const list = document.getElementById('po--folders-container');
        if (list) list.scrollTop = scrollTop;
    }

    PO.ui.panel = Object.freeze({ render });
})();
