const {
    MIN_FOLDER_NAME_LENGTH,
    MAX_FOLDER_NAME_LENGTH,
    DEFAULT_FOLDER_COLOR,
    FOLDER_ORDER_START,
    FOLDER_BACKGROUND_OPACITY,
    PROMPT_BACKGROUND_OPACITY,
    PLATFORM_LABELS,
} = globalThis.PromptOrganizerConstants;

let activeSearchQuery = '';
let activePlatformFilter = 'all';

function injectStyles(platform) {
    const stylesheetPaths = ['styles.css', `platforms/${platform.id}.css`];
    return Promise.all(stylesheetPaths.map(async path => {
        const response = await fetch(chrome.runtime.getURL(path));
        if (!response.ok) {
            throw new Error(`Failed to load stylesheet: ${path} (${response.status})`);
        }
        return response.text();
    }))
        .then(stylesheets => {
            const style = document.createElement('style');
            style.textContent = stylesheets.join('\n').replace(
                '__INTER_FONT_URL__',
                chrome.runtime.getURL('assets/fonts/Inter-Variable.ttf')
            );
            document.head.appendChild(style);
        })
}

function getPlatformForLink(link, platformId = null) {
    const platforms = globalThis.PromptOrganizerPlatforms || {};
    if (platformId && platforms[platformId]) return platforms[platformId];
    if (typeof link !== 'string') return null;

    if (/^[a-z][a-z\d+.-]*:\/\//i.test(link)) {
        try {
            const hostname = new URL(link).hostname;
            const matchingPlatform = Object.values(platforms).find(platform => platform.supportsHost(hostname));
            if (matchingPlatform) return matchingPlatform;
        } catch {
            return null;
        }
    }

    return Object.values(platforms).find(platform => platform.getChatId(link)) || null;
}

function getFoldersOrDefault(foldersWrapper) {
    const normalized = (Array.isArray(foldersWrapper?.folders)
        ? foldersWrapper
        : { hidden: true, folders: [] });

    normalized.hidden = Boolean(normalized.hidden);
    normalized.folders = (Array.isArray(normalized.folders) ? normalized.folders : [])
        .map((folder, index) => ({
            folderName: folder?.folderName || `Folder ${index + FOLDER_ORDER_START}`,
            color: folder?.color || DEFAULT_FOLDER_COLOR,
            hidden: Boolean(folder?.hidden),
            prompts: (Array.isArray(folder?.prompts) ? folder.prompts : [])
                .filter(prompt => prompt && typeof prompt.link === 'string')
                .map(prompt => {
                    const platform = getPlatformForLink(prompt.link, prompt.platform);
                    return {
                        ...prompt,
                        platform: platform?.id || prompt.platform,
                        link: platform?.normalizeLink(prompt.link) || prompt.link,
                    };
                }),
            order: Number.isFinite(Number(folder?.order)) ? Number(folder.order) : index,
        }))
        .sort((a, b) => Number(a.order) - Number(b.order))
        .map((folder, index) => ({ ...folder, order: index }));

    return normalized;
}

function showChatSearchModal(folders, triggerButton) {
    const overlay = document.createElement('div');
    overlay.className = 'po--search-modal-overlay';

    const dialog = document.createElement('section');
    dialog.className = 'po--search-modal';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'po--search-modal-title');
    dialog.setAttribute('aria-describedby', 'po--search-modal-description');

    const header = document.createElement('div');
    header.className = 'po--search-modal-header';

    const heading = document.createElement('div');
    const title = document.createElement('h2');
    title.id = 'po--search-modal-title';
    title.className = 'po--search-modal-title';
    title.textContent = 'Search your chats';
    const description = document.createElement('p');
    description.id = 'po--search-modal-description';
    description.className = 'po--search-modal-description';
    description.textContent = 'Find chats by title or folder, across your AI platforms.';
    heading.append(title, description);

    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'po--search-modal-close';
    closeButton.textContent = 'Close';
    closeButton.setAttribute('aria-label', 'Close search');
    header.append(heading, closeButton);

    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'po--search-modal-input';
    searchInput.placeholder = 'Search chats or folders';
    searchInput.setAttribute('aria-label', 'Search chats or folders');
    searchInput.autocomplete = 'off';
    searchInput.value = activeSearchQuery;

    const platformLabel = document.createElement('label');
    platformLabel.className = 'po--search-modal-platform-label';
    platformLabel.textContent = 'Platform';
    const platformSelect = document.createElement('select');
    platformSelect.className = 'po--search-modal-platform';
    platformSelect.setAttribute('aria-label', 'Filter chats by platform');
    const allPlatformsOption = document.createElement('option');
    allPlatformsOption.value = 'all';
    allPlatformsOption.textContent = 'All platforms';
    platformSelect.appendChild(allPlatformsOption);
    Object.keys(globalThis.PromptOrganizerPlatforms || {})
        .sort()
        .forEach(platformId => {
            const option = document.createElement('option');
            option.value = platformId;
            option.textContent = PLATFORM_LABELS[platformId]
                || platformId.charAt(0).toUpperCase() + platformId.slice(1);
            platformSelect.appendChild(option);
        });
    platformSelect.value = activePlatformFilter;
    platformLabel.appendChild(platformSelect);

    const filters = document.createElement('div');
    filters.className = 'po--search-modal-filters';
    filters.append(searchInput, platformLabel);

    const resultStatus = document.createElement('div');
    resultStatus.className = 'po--search-results-status';
    resultStatus.setAttribute('role', 'status');
    resultStatus.setAttribute('aria-live', 'polite');

    const results = document.createElement('ul');
    results.className = 'po--search-results';
    results.setAttribute('aria-label', 'Search results');

    const closeModal = () => {
        overlay.remove();
        if (triggerButton.isConnected) triggerButton.focus();
    };

    const renderResults = () => {
        const query = activeSearchQuery.trim().toLocaleLowerCase();
        const resultItems = [];

        folders.folders.forEach(folder => {
            const folderMatches = query
                && String(folder.folderName).toLocaleLowerCase().includes(query);
            const matchingPrompts = folder.prompts.filter(prompt => {
                const platform = getPlatformForLink(prompt.link, prompt.platform);
                const matchesPlatform = activePlatformFilter === 'all'
                    || (platform?.id || prompt.platform) === activePlatformFilter;
                const matchesSearch = !query
                    || folderMatches
                    || String(prompt.name || '').toLocaleLowerCase().includes(query);
                return matchesPlatform && matchesSearch;
            });

            matchingPrompts.forEach(prompt => {
                resultItems.push({ folder, prompt });
            });

            if (folderMatches && activePlatformFilter === 'all' && matchingPrompts.length === 0) {
                resultItems.push({ folder, prompt: null });
            }
        });

        results.replaceChildren();
        resultItems.forEach(({ folder, prompt }) => {
            const item = document.createElement('li');
            if (prompt) {
                const link = document.createElement('a');
                link.className = 'po--search-result';
                link.href = prompt.link;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                link.addEventListener('click', closeModal);

                const platform = getPlatformForLink(prompt.link, prompt.platform);
                if (platform?.createIcon) link.appendChild(platform.createIcon());

                const text = document.createElement('span');
                text.className = 'po--search-result-text';
                const promptTitle = document.createElement('span');
                promptTitle.className = 'po--search-result-title';
                promptTitle.textContent = prompt.name || 'Untitled chat';
                const metadata = document.createElement('span');
                metadata.className = 'po--search-result-metadata';
                const platformName = PLATFORM_LABELS[platform?.id || prompt.platform]
                    || platform?.id
                    || prompt.platform
                    || 'AI chat';
                metadata.textContent = `${folder.folderName} · ${platformName}`;
                text.append(promptTitle, metadata);
                link.appendChild(text);
                item.appendChild(link);
            } else {
                const folderButton = document.createElement('button');
                folderButton.type = 'button';
                folderButton.className = 'po--search-result po--search-folder-result';
                const folderTitle = document.createElement('span');
                folderTitle.className = 'po--search-result-title';
                folderTitle.textContent = folder.folderName;
                const metadata = document.createElement('span');
                metadata.className = 'po--search-result-metadata';
                metadata.textContent = 'Empty folder';
                folderButton.append(folderTitle, metadata);
                folderButton.addEventListener('click', () => {
                    closeModal();
                    const folderElement = [...document.querySelectorAll(
                        '#po--folders .po--folder-item-container'
                    )].find(element => element.dataset.folderName === folder.folderName);
                    if (!folderElement) return;
                    if (folder.hidden) {
                        folderElement.querySelector('.po--folder-title')?.click();
                    }
                    folderElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                });
                item.appendChild(folderButton);
            }
            results.appendChild(item);
        });

        if (resultItems.length) {
            resultStatus.textContent = `${resultItems.length} ${resultItems.length === 1 ? 'result' : 'results'}`;
        } else if (query) {
            resultStatus.textContent = 'No matching chats or folders.';
        } else if (activePlatformFilter !== 'all') {
            const platformName = PLATFORM_LABELS[activePlatformFilter] || activePlatformFilter;
            resultStatus.textContent = `No chats saved for ${platformName}.`;
        } else {
            resultStatus.textContent = 'No chats saved in your folders yet.';
        }
    };

    searchInput.addEventListener('input', () => {
        activeSearchQuery = searchInput.value;
        renderResults();
    });
    platformSelect.addEventListener('change', () => {
        activePlatformFilter = platformSelect.value;
        renderResults();
    });
    closeButton.addEventListener('click', closeModal);
    overlay.addEventListener('click', event => {
        if (event.target === overlay) closeModal();
    });
    dialog.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            closeModal();
            return;
        }

        if (event.key !== 'Tab') return;
        const focusableElements = [...dialog.querySelectorAll(
            'input:not(:disabled), select:not(:disabled), button:not(:disabled), a[href]'
        )];
        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];
        if (event.shiftKey && document.activeElement === firstElement) {
            event.preventDefault();
            lastElement.focus();
        } else if (!event.shiftKey && document.activeElement === lastElement) {
            event.preventDefault();
            firstElement.focus();
        }
    });

    dialog.append(header, filters, resultStatus, results);
    overlay.appendChild(dialog);
    document.body.appendChild(overlay);
    renderResults();
    searchInput.focus();
}

function getConversationId(link) {
    return getPlatformForLink(link)?.getChatId(link) || null;
}

function areSameConversationLinks(firstLink, secondLink) {
    const firstPlatform = getPlatformForLink(firstLink);
    const secondPlatform = getPlatformForLink(secondLink);
    if (firstPlatform?.id !== secondPlatform?.id) return false;

    const firstId = getConversationId(firstLink);
    const secondId = getConversationId(secondLink);
    return firstId && secondId ? firstId === secondId : firstLink === secondLink;
}

function createPlusIcon() {
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('fill', 'none');
    icon.setAttribute('aria-hidden', 'true');
    icon.classList.add('po--plus-icon');

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M12 5v14M5 12h14');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '2');
    path.setAttribute('stroke-linecap', 'round');
    icon.appendChild(path);

    return icon;
}

function createSearchIcon() {
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('fill', 'none');
    icon.setAttribute('aria-hidden', 'true');
    icon.classList.add('po--search-icon');

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'm20 20-4.2-4.2m1.7-5.3a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.8');
    path.setAttribute('stroke-linecap', 'round');
    icon.appendChild(path);
    return icon;
}

function createActionIcon(type) {
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('fill', 'none');
    icon.setAttribute('aria-hidden', 'true');
    icon.classList.add('po--action-icon');

    const paths = type === 'edit'
        ? [
            'M12 20h9',
            'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z'
        ]
        : [
            'M3 6h18',
            'M8 6V4h8v2',
            'M19 6l-1 14H6L5 6',
            'M10 10v6M14 10v6'
        ];

    paths.forEach((pathData) => {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', pathData);
        path.setAttribute('stroke', 'currentColor');
        path.setAttribute('stroke-width', '1.8');
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('stroke-linejoin', 'round');
        icon.appendChild(path);
    });

    return icon;
}

function createSyncIcon() {
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('fill', 'none');
    icon.setAttribute('aria-hidden', 'true');
    icon.classList.add('po--sync-icon');

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M20 7v5h-5M4 17v-5h5m-4.1-3a8 8 0 0 1 13.2-2L20 12M4 12l1.9 5a8 8 0 0 0 13.2-2');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.8');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    icon.appendChild(path);

    return icon;
}

function moveFolderToOrder(folders, folderName, newOrderIndex) {
    const list = [...folders.folders];
    const sourceIndex = list.findIndex(folder => folder.folderName === folderName);

    if (sourceIndex === -1) {
        return folders;
    }

    const [folder] = list.splice(sourceIndex, 1);
    const targetIndex = Math.max(0, Math.min(list.length, Number(newOrderIndex) || 0));
    list.splice(targetIndex, 0, folder);

    folders.folders = list.map((item, index) => ({
        ...item,
        order: index,
    }));

    return folders;
}

function syncFolders(folders) {
    const normalizedFolders = getFoldersOrDefault(folders);
    chrome.storage.local.set({ folders: normalizedFolders }, () => {
        renderFolders();
        applySidebarPromptColors(normalizedFolders);
    });
}

function addPromptToFolderAndSync(folders, prompt) {
    showFolderPicker(folders, (folderName) => {
        folders = addPromptToFolder(folderName, prompt, folders);
        syncFolders(folders);
    });
}

function showFolderPicker(folders, callback) {
    const overlay = document.createElement('div');
    overlay.className = 'po--folder-list-modal-overlay';

    const modal = document.createElement('form');
    modal.className = 'po--folder-list-modal';

    const title = document.createElement('h2');
    title.className = 'po--folder-list-modal-header';
    title.textContent = 'Choose Folder';

    const description = document.createElement('p');
    description.className = 'po--folder-list-modal-description';
    description.textContent = 'Select one or more folders to add this prompt.';
    modal.append(title, description);

    folders.folders.forEach(folder => {
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.setAttribute('data-folder-name', folder.folderName);
        checkbox.id = `po--folder-${folder.folderName}`;
        const text = document.createElement('span');
        text.textContent = folder.folderName;
        const label = document.createElement('label');
        label.className = 'po--folder-list-modal-btn';
        label.setAttribute('for', `po--folder-${folder.folderName}`);
        label.addEventListener('mouseover', () => {
            label.style.backgroundColor = folder.color || DEFAULT_FOLDER_COLOR;
        });
        label.addEventListener('mouseout', () => {
            label.style.backgroundColor = '';
        });
        label.appendChild(text);
        label.appendChild(checkbox);
        modal.appendChild(label);
    });
    
    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.textContent = 'Close';
    closeButton.addEventListener('click', () => {
        overlay.remove();
    });
    
    const addButton = document.createElement('button');
    addButton.type = 'submit';
    addButton.textContent = 'Submit';
    modal.addEventListener('submit', (event) => {
        event.preventDefault();
        const selectedFolders = modal.querySelectorAll('input[type="checkbox"]:checked');
        if (selectedFolders.length === 0) return;

        selectedFolders.forEach((checkbox) => {
            const folderName = checkbox.getAttribute('data-folder-name');
            callback(folderName);
        });
        overlay.remove();
    });
    
    const buttonsContainer = document.createElement('div');
    buttonsContainer.className = 'po--folder-list-modal-buttons';
    buttonsContainer.appendChild(closeButton);
    buttonsContainer.appendChild(addButton);
    modal.appendChild(buttonsContainer);

    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
            document.body.removeChild(overlay);
        }
    });
}

function applySidebarPromptColors(folders, platform = getActivePlatform()) {
    if (!platform) return;

    platform.getChatEntries().forEach(({ item, link, name }) => {
        const group = folders.folders.find(folder =>
            folder.prompts.some(prompt =>
                (prompt.platform === platform.id && areSameConversationLinks(prompt.link, link))
                || (prompt.platform === platform.id && prompt.name === name)
            )
        );
        item.style.backgroundColor = group
            ? `rgb(from ${group.color} r g b / ${PROMPT_BACKGROUND_OPACITY})`
            : '';
    });
}

function observeSidebarPrompts() {
    const platform = getActivePlatform();
    const processSidebarPrompts = () => {
        platform.getChatEntries().forEach(({ item, link, name, actionSlot }) => {
            if (!link || !name || actionSlot.querySelector('.po--folder-icon')) return;

            const folderBtn = document.createElement('button');
            folderBtn.type = 'button';
            folderBtn.className = 'po--folder-icon';
            folderBtn.title = 'Add to Folder';
            folderBtn.setAttribute('aria-label', `Add ${name} to folder`);
            folderBtn.appendChild(createPlusIcon());

            folderBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();

                chrome.storage.local.get(['folders'], (data) => {
                    const folders = getFoldersOrDefault(data?.folders);
                    if (folders.folders.length === 0) {
                        alert('You need to create a folder first!');
                        return;
                    }
                    addPromptToFolderAndSync(folders, { name, link, platform: platform.id });
                });
            });

            actionSlot.appendChild(folderBtn);
        });

        chrome.storage.local.get(['folders'], (data) => {
            applySidebarPromptColors(getFoldersOrDefault(data?.folders), platform);
        });
    };

    processSidebarPrompts();
    const observer = new MutationObserver(() => {
        processSidebarPrompts();
        injectAddToFolderButton();
    });
    observer.observe(document.body, { childList: true, subtree: true });
}

function observeMainThread() {
    const platform = getActivePlatform();
    let observedThread = null;
    let threadObserver = null;

    const observeAvailableThread = () => {
        const thread = platform.getMainContentElement();
        if (!thread) return;
        if (thread === observedThread) return;

        threadObserver?.disconnect();
        observedThread = thread;
        if (!thread) return;

        threadObserver = new MutationObserver(() => {
            injectAddToFolderButton();
        });
        threadObserver.observe(thread, { childList: true, subtree: true });
        injectAddToFolderButton();
    };

    const pageObserver = new MutationObserver(observeAvailableThread);
    pageObserver.observe(document.documentElement, { childList: true, subtree: true });
    observeAvailableThread();
}

function getActivePlatform() {
    const platforms = globalThis.PromptOrganizerPlatforms || {};
    return Object.values(platforms).find(platform => platform.supportsHost(window.location.hostname));
}

function renderFolders(animateInitialVisibility = false) {

    chrome.storage.local.get(['folders'], (result) => {
        let folders = getFoldersOrDefault(result?.folders);
        const folderScrollTop = document.getElementById('po--folders-container')?.scrollTop ?? 0;

        document.getElementById('po--prompt-folder-btn')?.remove();
        const button = document.createElement('button');
        button.id = 'po--prompt-folder-btn';
        button.textContent = 'New Folder';
        button.prepend(createPlusIcon());
        button.addEventListener('click', () => {
            // Show prompt to enter folder name
            showFolderModal();
        });

        document.getElementById('po--folder-wrapper')?.remove();
        const foldersWrapper = document.createElement('div');
        foldersWrapper.innerHTML = '';

        foldersWrapper.id = 'po--folder-wrapper';
        foldersWrapper.className = 'po--folder-wrapper';
        if (!animateInitialVisibility && !folders.hidden) {
            foldersWrapper.classList.add('po--visible');
        }
        
        const toggleFolderWrapper = document.createElement('div');
        toggleFolderWrapper.id = 'po--toggle-folder-wrapper';
        toggleFolderWrapper.className = 'po--toggle-folder-wrapper';

        const folderTab = document.createElement('div');
        folderTab.className = 'po--folder-tab';

        const toggleButton = document.createElement('button');
        toggleButton.type = 'button';
        toggleButton.className = 'po--folder-tab-toggle';
        toggleButton.textContent = 'Folders';
        toggleButton.setAttribute('aria-expanded', String(!folders.hidden));
        toggleButton.addEventListener('click', () => {
            foldersWrapper.classList.toggle('po--visible');
            toggleButton.setAttribute('aria-expanded', String(foldersWrapper.classList.contains('po--visible')));
            chrome.storage.local.get(['folders'], (result) => {
                let folders = getFoldersOrDefault(result?.folders);
                folders.hidden = ! foldersWrapper.classList.contains('po--visible');
                syncFolders(folders);
            });
        });

        const refreshButton = document.createElement('button');
        refreshButton.type = 'button';
        refreshButton.className = 'po--folder-sync-button';
        refreshButton.title = 'Sync folders';
        refreshButton.setAttribute('aria-label', 'Sync folders from other tabs');
        refreshButton.appendChild(createSyncIcon());
        refreshButton.addEventListener('click', (event) => {
            event.stopPropagation();
            renderFolders();
        });

        folderTab.append(toggleButton, refreshButton);
        toggleFolderWrapper.appendChild(folderTab);
        foldersWrapper.append(toggleFolderWrapper);
        
        const isValidFoldersArray = Array.isArray(folders?.folders) && folders.folders.length > 0;

        const toggleFolderWrapperContainer = document.createElement('div');
        toggleFolderWrapperContainer.id = 'po--folder-wrapper-container'
        toggleFolderWrapperContainer.className = 'po--folder-wrapper-container'
        toggleFolderWrapperContainer.append(button)
        if (! isValidFoldersArray) {
            const noFoldersMessage = document.createElement('div');
            noFoldersMessage.className = 'po--no-folders-message';
            noFoldersMessage.textContent = "📂 No folders yet. Create one to get started!";
            toggleFolderWrapperContainer.appendChild(noFoldersMessage);
        } else {
            // 🆕 Show folders with prompts below
            const container = foldersWithPromptsContainer = document.createElement('div');
            foldersWithPromptsContainer.id = 'po--folders';
            const folderContainerParent = document.createElement('div');
            folderContainerParent.id = 'po--folders-container'
            folderContainerParent.append(foldersWithPromptsContainer);
            toggleFolderWrapperContainer.append(folderContainerParent);

            const searchButton = document.createElement('button');
            searchButton.type = 'button';
            searchButton.className = 'po--folder-search-button';
            searchButton.appendChild(createSearchIcon());
            const searchButtonLabel = document.createElement('span');
            searchButtonLabel.textContent = 'Search chats';
            searchButton.appendChild(searchButtonLabel);
            searchButton.setAttribute('aria-label', 'Search chats and folders');
            searchButton.addEventListener('click', () => {
                showChatSearchModal(folders, searchButton);
            });
            toggleFolderWrapperContainer.insertBefore(searchButton, folderContainerParent);

            folders.folders.forEach(folder => {
                const folderDiv = document.createElement('div');
                folderDiv.className = 'po--folder-item-container';
                folderDiv.dataset.folderName = folder.folderName;
                
                // Folder header with toggle
                const folderItem = document.createElement('div');
                folderItem.className = 'po--folder-list-item';
                folderItem.style.backgroundColor = `rgb(from ${folder.color || DEFAULT_FOLDER_COLOR} r g b / ${FOLDER_BACKGROUND_OPACITY})`;

                const title = document.createElement('span');
                title.className = 'po--pointer po--folder-title';
                title.setAttribute('data-folderName', folder.folderName)
                const folderOrder = document.createElement('span');
                folderOrder.className = 'po--folder-order';
                folderOrder.textContent = `#${folder.order + FOLDER_ORDER_START}`;
                folderOrder.title = `Folder order: ${folder.order + FOLDER_ORDER_START}`;
                const folderName = document.createElement('span');
                folderName.className = 'po--folder-name';
                folderName.textContent = folder.folderName;
                const promptCount = document.createElement('span');
                promptCount.className = 'po--folder-prompt-count';
                promptCount.textContent = String(folder.prompts.length);
                promptCount.setAttribute(
                    'aria-label',
                    `${folder.prompts.length} ${folder.prompts.length === 1 ? 'prompt' : 'prompts'}`
                );
                promptCount.title = `${folder.prompts.length} ${folder.prompts.length === 1 ? 'prompt' : 'prompts'}`;
                title.append(folderOrder, folderName, promptCount);
                const editFolderNameBtn = document.createElement('button');
                editFolderNameBtn.type = 'button';
                editFolderNameBtn.className = 'po--pointer po--action-button';
                editFolderNameBtn.title = 'Edit folder';
                editFolderNameBtn.setAttribute('aria-label', `Edit folder ${folder.folderName}`);
                editFolderNameBtn.appendChild(createActionIcon('edit'));
                editFolderNameBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const folderName = folder.folderName?.trim();
                    if (! folderName) {
                        return;
                    }
                    chrome.storage.local.get(['folders'], (result) => {
                        let folders = getFoldersOrDefault(result?.folders);
                        const folder = folders.folders.find(f => f.folderName === folderName);
                        if (! folder) {
                            return;
                        }
                        showFolderModal(folder.folderName, folder.color, folderName, folder.order);
                    });
                });
                const trashIcon = document.createElement('button');
                trashIcon.type = 'button';
                trashIcon.className = 'po--pointer po--action-button po--delete-button';
                trashIcon.title = 'Delete folder';
                trashIcon.setAttribute('aria-label', `Delete folder ${folder.folderName}`);
                trashIcon.appendChild(createActionIcon('delete'));
                trashIcon.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (! confirm(`Are you sure you want to delete the folder "${folder.folderName}"? This action cannot be undone.`)) {
                        return;
                    }
                    
                    chrome.storage.local.get(['folders'], (result) => {
                        let folders = getFoldersOrDefault(result?.folders);
                        folders.folders = folders.folders.filter(f => f.folderName !== folder.folderName);
                        syncFolders(folders);
                    });
                });
                
                const folderActions = document.createElement('div');
                folderActions.className = 'po--folder-actions';
                folderActions.appendChild(editFolderNameBtn);
                folderActions.appendChild(trashIcon);

                folderItem.appendChild(title);
                folderItem.appendChild(folderActions);

                // Prompts container
                const promptList = document.createElement('div');
                promptList.className = `po--prompt-item ${folder.hidden ? 'po--hidden' : 'po--visible'}`;

                folder.prompts.forEach(prompt => {
                    const link = document.createElement('a');
                    link.href = prompt.link;
                    link.target = '_blank';
                    link.rel = 'noopener noreferrer';
                    link.className = 'po--prompt-item-link';
                    const platform = getPlatformForLink(prompt.link, prompt.platform);
                    if (platform?.createIcon) {
                        link.appendChild(platform.createIcon());
                    }
                    const promptName = document.createElement('span');
                    promptName.className = 'po--prompt-item-title';
                    promptName.textContent = prompt.name;
                    link.appendChild(promptName);
                    const trashIcon = document.createElement('button');
                    trashIcon.type = 'button';
                    trashIcon.className = 'po--pointer po--action-button po--delete-button';
                    trashIcon.title = 'Remove prompt';
                    trashIcon.setAttribute('aria-label', `Remove prompt ${prompt.name}`);
                    trashIcon.appendChild(createActionIcon('delete'));
                    trashIcon.addEventListener('click', (e) => {
                        e.stopPropagation();
                        
                        if (! confirm(`Are you sure you want to delete the prompt "${prompt.name}"? This action cannot be undone.`)) {
                            return;
                        }
                        // Remove prompt from folder
                        chrome.storage.local.get(['folders'], (result) => {
                            let folders = getFoldersOrDefault(result?.folders);
                            folders.folders.map((f) => {
                                if (f.folderName === folder.folderName) {
                                    f.prompts = f.prompts.filter(p => p.link !== prompt.link);
                                    syncFolders(folders);
                                }
                            });
                            
                        });   
                    });
                    
                    const promptWrapper = document.createElement('div');
                    promptWrapper.className = 'po--prompt-item-wrapper';

                    if (areSameConversationLinks(window.location.href, prompt.link)) {
                        promptWrapper.classList.add('po--active');
                    } else {
                        promptWrapper.classList.remove('po--active');
                    }
                    
                    promptWrapper.appendChild(link);
                    promptWrapper.appendChild(trashIcon);
                    
                    
                    promptList.appendChild(promptWrapper);
                });

                title.addEventListener('click', () => {
                    folder.hidden = ! folder.hidden;
                    promptList.classList.toggle('po--hidden', folder.hidden);
                    syncFolders(folders);
                });

                folderDiv.appendChild(folderItem);
                folderDiv.appendChild(promptList);
                container.appendChild(folderDiv);
            });
        }

        foldersWrapper.append(toggleFolderWrapperContainer);
        
        // sidebar.parentNode.insertBefore(foldersWrapper, sidebar);
        document.body.appendChild(foldersWrapper);
        if (animateInitialVisibility && !folders.hidden) {
            requestAnimationFrame(() => {
                if (foldersWrapper.isConnected) {
                    foldersWrapper.classList.add('po--visible');
                }
            });
        }
        const folderListContainer = document.getElementById('po--folders-container');
        if (folderListContainer) {
            folderListContainer.scrollTop = folderScrollTop;
        }

        
    });
}


function addFolderIfNotExists(folderName, color, oldValue = null, order = null) {
    chrome.storage.local.get(['folders'], (result) => {
        let folders = getFoldersOrDefault(result?.folders);
        const trimmedName = folderName.trim();
        const maxFolderCount = folders.folders.length + (oldValue ? 0 : FOLDER_ORDER_START);
        const normalizedOrder = Number.isFinite(Number(order)) ? Number(order) : (oldValue ? 0 : folders.folders.length);

        if (! trimmedName) {
            alert('Please enter a folder name.');
            return;
        }

        const nameLengthError = getFolderNameLengthError(trimmedName);
        if (nameLengthError) {
            alert(nameLengthError);
            return;
        }

        if (normalizedOrder < 0 || normalizedOrder >= maxFolderCount) {
            alert(`Please choose an order between 1 and ${maxFolderCount}.`);
            return;
        }

        if (oldValue) {
            const duplicateFolder = folders.folders.find(f => f.folderName === trimmedName && f.folderName !== oldValue);
            if (duplicateFolder) {
                alert('A folder with that name already exists.');
                return;
            }

            const originalFolder = folders.folders.find(f => f.folderName === oldValue);
            if (! originalFolder) {
                return;
            }

            originalFolder.folderName = trimmedName;
            originalFolder.color = color || originalFolder.color || DEFAULT_FOLDER_COLOR;
            moveFolderToOrder(folders, trimmedName, normalizedOrder);
            syncFolders(folders);
            return;
        }

        if (folders.folders.find(f => f.folderName === trimmedName)) {
            alert('A folder with that name already exists.');
            return;
        }

        const nextOrderIndex = normalizedOrder;
        const folderList = [...folders.folders];
        const newFolder = { folderName: trimmedName, color: color || DEFAULT_FOLDER_COLOR, hidden: true, prompts: [], order: nextOrderIndex };
        folderList.splice(Math.max(0, Math.min(folderList.length, nextOrderIndex)), 0, newFolder);
        folders.folders = folderList.map((folder, index) => ({ ...folder, order: index }));
        syncFolders(folders);
    });
}

function getFolderNameLengthError(name) {
    if (name.length < MIN_FOLDER_NAME_LENGTH) {
        return `Folder name must be at least ${MIN_FOLDER_NAME_LENGTH} characters.`;
    }
    if (name.length > MAX_FOLDER_NAME_LENGTH) {
        return `Folder name must be no more than ${MAX_FOLDER_NAME_LENGTH} characters.`;
    }
    return null;
}

function addPromptToFolder(folderName, prompt, folders) {
    const folder = folders.folders.find(f => f.folderName === folderName);
    const exists = folder.prompts.some(p => areSameConversationLinks(p.link, prompt.link));
    if (! exists) {
        folder.prompts.push({
            name: prompt.name,
            link: prompt.link,
            platform: prompt.platform || getPlatformForLink(prompt.link)?.id,
        });
    }
    return folders;
}

function showFolderModal(folderName = '', color = DEFAULT_FOLDER_COLOR, oldValue = '', order = null) {
    chrome.storage.local.get(['folders'], (result) => {
        const folders = getFoldersOrDefault(result?.folders);
        const validFolderCount = Math.max(
            FOLDER_ORDER_START,
            oldValue ? folders.folders.length : folders.folders.length + FOLDER_ORDER_START
        );
        const defaultOrder = order == null || !Number.isFinite(Number(order))
            ? validFolderCount
            : Number(order) + FOLDER_ORDER_START;

        const overlay = document.createElement('div');
        overlay.id = 'po--prompt-modal-overlay';

        const modal = document.createElement('form');
        modal.id = 'po--prompt-modal';

        const title = document.createElement('h2');
        title.className = 'po--prompt-modal-title';
        title.textContent = oldValue ? 'Edit folder' : 'Create a folder';

        const description = document.createElement('p');
        description.className = 'po--prompt-modal-description';
        description.textContent = 'Choose a name, color, and position for your folder.';
        modal.append(title, description);
        
        const createFolderBtn = document.createElement('button');
        createFolderBtn.type = 'submit';
        createFolderBtn.textContent = oldValue ? 'Save changes' : 'Create folder';
        createFolderBtn.className = 'po--folder-form-submit-btn';
        modal.addEventListener('submit', (event) => {
            event.preventDefault();
            const currentOldValue = document.getElementById('po--prompt-folder-input').getAttribute('data-old-value');
            const name = document.getElementById('po--prompt-folder-input').value.trim();
            const colorValue = document.getElementById('po--prompt-folder-color').value.trim();
            const orderValue = Number(document.getElementById('po--prompt-folder-order').value);

            if (! name) {
                alert('Please enter a folder name.');
                return;
            }

            const nameLengthError = getFolderNameLengthError(name);
            if (nameLengthError) {
                alert(nameLengthError);
                return;
            }

            if (! Number.isInteger(orderValue) || orderValue < FOLDER_ORDER_START || orderValue > validFolderCount) {
                alert(`Please choose an order between ${FOLDER_ORDER_START} and ${validFolderCount}.`);
                return;
            }

            addFolderIfNotExists(name, colorValue, currentOldValue || null, orderValue - FOLDER_ORDER_START);
            document.body.removeChild(overlay);
        });
        const closeButton = document.createElement('button');
        closeButton.type = 'button';
        closeButton.textContent = 'Close';
        closeButton.className = 'po--folder-form-close-btn';
        closeButton.addEventListener('click', () => {
            overlay.remove();
        });
        const buttonsContainer = document.createElement('div');
        buttonsContainer.className = 'po--prompt-modal-buttons';
        buttonsContainer.appendChild(closeButton);
        buttonsContainer.appendChild(createFolderBtn);

        const nameField = document.createElement('div');
        nameField.className = 'po--prompt-modal-field';
        const nameLabel = document.createElement('label');
        nameLabel.htmlFor = 'po--prompt-folder-input';
        nameLabel.textContent = 'Folder name';

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'po--prompt-modal-input';
        input.placeholder = 'e.g. Writing prompts';
        input.id = 'po--prompt-folder-input';
        input.value = folderName;
        input.maxLength = MAX_FOLDER_NAME_LENGTH;
        input.setAttribute('data-old-value', oldValue || folderName);
        input.autofocus = true;
        const nameHint = document.createElement('span');
        nameHint.className = 'po--prompt-modal-hint';
        nameHint.textContent = `Use ${MIN_FOLDER_NAME_LENGTH}-${MAX_FOLDER_NAME_LENGTH} characters.`;
        nameField.append(nameLabel, input, nameHint);

        const orderField = document.createElement('div');
        orderField.className = 'po--prompt-modal-field';
        const orderLabel = document.createElement('label');
        orderLabel.htmlFor = 'po--prompt-folder-order';
        orderLabel.textContent = 'Position';

        const orderInput = document.createElement('input');
        orderInput.type = 'number';
        orderInput.className = 'po--prompt-modal-input';
        orderInput.id = 'po--prompt-folder-order';
        orderInput.min = String(FOLDER_ORDER_START);
        orderInput.max = String(validFolderCount);
        orderInput.value = String(defaultOrder);
        orderInput.placeholder = 'Order';
        orderInput.addEventListener('input', () => {
            const rawValue = Number(orderInput.value);
            if (! Number.isFinite(rawValue)) {
                orderInput.value = String(FOLDER_ORDER_START);
                return;
            }
            const clampedValue = Math.min(Math.max(rawValue, FOLDER_ORDER_START), validFolderCount);
            orderInput.value = String(clampedValue);
        });
        orderField.append(orderLabel, orderInput);

        const colorField = document.createElement('div');
        colorField.className = 'po--prompt-modal-field po--prompt-modal-color-field';
        const colorLabel = document.createElement('label');
        colorLabel.htmlFor = 'po--prompt-folder-color';
        colorLabel.textContent = 'Folder color';

        const colorInput = document.createElement('input');
        colorInput.type = 'color';
        colorInput.id = 'po--prompt-folder-color';
        colorInput.value = color;
        colorField.append(colorLabel, colorInput);

        modal.append(nameField, orderField, colorField, buttonsContainer);

        overlay.appendChild(modal);
        document.body.appendChild(overlay);
        input.focus();

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                document.body.removeChild(overlay);
            }
        });
    });
}


function injectAddToFolderButton() {
    const platform = getActivePlatform();
    const currentChat = platform?.getCurrentChat();
    const existingButton = document.getElementById('po--add-to-folder-btn');
    if (!currentChat) {
        existingButton?.remove();
        return;
    }
    if (existingButton?.dataset.conversationLink === currentChat.link) return;
    existingButton?.remove();

    const button = document.createElement('button');
    button.id = 'po--add-to-folder-btn';
    button.dataset.conversationLink = currentChat.link;
    button.title = 'Add to Folder';
    button.setAttribute('aria-label', 'Add current chat to folder');
    button.appendChild(createPlusIcon());
    button.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();

        const chat = platform.getCurrentChat();
        if (!chat) {
            alert("Can't add an empty prompt to folders!");
            return;
        }
        chrome.storage.local.get(['folders'], (data) => {
            const folders = getFoldersOrDefault(data?.folders);
            if (folders.folders.length === 0) {
                alert('You need to create a folder first!');
                return;
            }
            addPromptToFolderAndSync(folders, { ...chat, platform: platform.id });
        });
    });

    document.body.append(button);
}

function startOrganizer() {
    const platform = getActivePlatform();
    if (!platform) return;

    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === 'local' && changes.folders) {
            renderFolders();
        }
    });

    injectStyles(platform)
        .then(() => {
            renderFolders(true);
            injectAddToFolderButton();
            observeSidebarPrompts();
            observeMainThread();
        })
        .catch(error => {
            console.error('Failed to initialize Prompt Organizer:', error);
        });
}

startOrganizer();
