(() => {
    const PO = (globalThis.PromptOrganizer ??= {});
    PO.ui ??= {};
    const { PROMPT_BACKGROUND_OPACITY } = globalThis.PromptOrganizerConstants;
    const { h, scheduleOnce } = PO.dom;

    function applyColors(folders, platform = PO.platform.getActivePlatform()) {
        if (!platform) return;

        platform.getChatEntries().forEach(({ item, link, name }) => {
            const group = folders.folders.find(folder =>
                folder.prompts.some(prompt =>
                    prompt.platform === platform.id
                    && (PO.platform.areSameConversationLinks(prompt.link, link) || prompt.name === name)
                )
            );
            item.style.backgroundColor = group
                ? `rgb(from ${group.color} r g b / ${PROMPT_BACKGROUND_OPACITY})`
                : '';
        });
    }

    function createFolderButton(platform, link, name) {
        return h('button', {
            type: 'button',
            className: 'po--folder-icon',
            title: 'Add to Folder',
            attrs: { 'aria-label': `Add ${name} to folder` },
            on: {
                click: event => {
                    event.preventDefault();
                    event.stopPropagation();
                    PO.ui.folderPicker.promptAddToFolder({ name, link, platform: platform.id });
                },
            },
        }, PO.icons.plus());
    }

    /** Decorates sidebar entries and keeps their colors in sync as the host app re-renders. */
    function observe(platform, { onMutation } = {}) {
        const process = () => {
            platform.getChatEntries().forEach(({ link, name, actionSlot }) => {
                if (!link || !name || actionSlot.querySelector('.po--folder-icon')) return;
                actionSlot.appendChild(createFolderButton(platform, link, name));
            });
            PO.storage.load().then(folders => applyColors(folders, platform));
        };

        const scheduled = scheduleOnce(() => {
            process();
            onMutation?.();
        });

        process();
        new MutationObserver(scheduled).observe(document.body, { childList: true, subtree: true });
    }

    PO.ui.sidebar = Object.freeze({ applyColors, observe });
})();
