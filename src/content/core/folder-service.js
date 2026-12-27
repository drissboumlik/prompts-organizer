(() => {
    const PO = (globalThis.PromptOrganizer ??= {});
    const { DEFAULT_FOLDER_COLOR, FOLDER_ORDER_START } = globalThis.PromptOrganizerConstants;

    /** Create (oldName falsy) or edit a folder. `order` is a 0-based index. Returns { error? }. */
    async function upsertFolder({ name, color, oldName = null, order = null }) {
        const trimmed = name.trim();
        const nameError = PO.model.validateFolderName(trimmed);
        if (nameError) return { error: nameError };

        const folders = await PO.storage.load();
        const isEdit = Boolean(oldName);
        const maxCount = folders.folders.length + (isEdit ? 0 : FOLDER_ORDER_START);
        const index = Number.isFinite(order) ? order : (isEdit ? 0 : folders.folders.length);

        if (index < 0 || index >= maxCount) {
            return { error: `Please choose an order between ${FOLDER_ORDER_START} and ${maxCount}.` };
        }

        if (isEdit) {
            const duplicate = folders.folders.some(f => f.folderName === trimmed && f.folderName !== oldName);
            if (duplicate) return { error: 'A folder with that name already exists.' };

            const original = folders.folders.find(f => f.folderName === oldName);
            if (!original) return { error: 'This folder no longer exists.' };

            original.folderName = trimmed;
            original.color = color || original.color || DEFAULT_FOLDER_COLOR;
            await PO.storage.save(PO.model.moveFolder(folders, trimmed, index));
            return {};
        }

        if (folders.folders.some(f => f.folderName === trimmed)) {
            return { error: 'A folder with that name already exists.' };
        }

        const newFolder = {
            folderName: trimmed,
            color: color || DEFAULT_FOLDER_COLOR,
            hidden: true,
            prompts: [],
            order: index,
        };
        await PO.storage.save(PO.model.insertFolder(folders, newFolder, index));
        return {};
    }

    const deleteFolder = folderName => PO.storage.update(folders => {
        const folder = folders.folders.find(f => f.folderName === folderName);
        if (!folder) return null;
        folders.folders = folders.folders
            .filter(f => f !== folder)
            .map((f, index) => ({ ...f, order: index }));
        folders.trash.folders.push({
            ...folder,
            prompts: folder.prompts.map(prompt => ({ ...prompt })),
            deletedAt: Date.now(),
        });
        return folders;
    });

    const removePrompt = (folderName, link) => PO.storage.update(folders => {
        const folder = folders.folders.find(f => f.folderName === folderName);
        if (!folder) return null;
        const index = folder.prompts.findIndex(p =>
            PO.platform.areSameConversationLinks(p.link, link)
        );
        if (index === -1) return null;
        const [prompt] = folder.prompts.splice(index, 1);
        folders.trash.prompts.push({
            name: prompt.name,
            link: prompt.link,
            platform: prompt.platform,
            folderName,
            deletedAt: Date.now(),
        });
        return folders;
    });

    const setFolderHidden = (folderName, hidden) => PO.storage.update(folders => {
        const folder = folders.folders.find(f => f.folderName === folderName);
        if (!folder) return null;
        folder.hidden = Boolean(hidden);
        return folders;
    });

    const setPanelHidden = hidden => PO.storage.update(folders => ({ ...folders, hidden: Boolean(hidden) }));

    const addPromptToFolder = (folderName, prompt) => PO.storage.update(folders =>
        PO.model.placePromptInFolder(folders, folderName, prompt) ? folders : null
    );

    const movePromptToFolder = (sourceFolderName, targetFolderName, link) => PO.storage.update(folders => {
        const source = folders.folders.find(folder => folder.folderName === sourceFolderName);
        const prompt = source?.prompts.find(item =>
            PO.platform.areSameConversationLinks(item.link, link)
        );
        if (!prompt || sourceFolderName === targetFolderName) return null;
        return PO.model.placePromptInFolder(folders, targetFolderName, prompt) ? folders : null;
    });

    const reorderFolder = (folderName, newIndex) => PO.storage.update(folders => {
        if (!Number.isInteger(newIndex)
            || !folders.folders.some(folder => folder.folderName === folderName)) return null;
        return PO.model.moveFolder(folders, folderName, newIndex);
    });

    const reorderPrompt = (sourceFolderName, link, targetFolderName, newIndex) => PO.storage.update(folders => {
        if (!Number.isInteger(newIndex)) return null;
        const source = folders.folders.find(folder => folder.folderName === sourceFolderName);
        const target = folders.folders.find(folder => folder.folderName === targetFolderName);
        if (!source || !target) return null;

        const sourceIndex = source.prompts.findIndex(item =>
            PO.platform.areSameConversationLinks(item.link, link)
        );
        if (sourceIndex === -1) return null;
        if (source === target && sourceIndex === newIndex) return null;
        return PO.model.movePrompt(folders, sourceFolderName, link, targetFolderName, newIndex);
    });

    async function bulkOrganize({ action, selections, targetFolderName }) {
        let changedCount = 0;
        const changed = await PO.storage.update(folders => {
            if (!['move', 'remove'].includes(action)) return null;

            const target = action === 'remove'
                ? null
                : folders.folders.find(folder => folder.folderName === targetFolderName);
            if (action !== 'remove' && !target) return null;

            const selectedPrompts = selections.map(selection => {
                const source = folders.folders.find(folder => folder.folderName === selection.folderName);
                const prompt = source?.prompts.find(item => item.link === selection.link);
                return source && prompt ? { source, prompt } : null;
            }).filter(Boolean);

            selectedPrompts.forEach(({ source, prompt }) => {
                if (action === 'remove') {
                    const previousLength = source.prompts.length;
                    source.prompts = source.prompts.filter(item => item.link !== prompt.link);
                    if (source.prompts.length < previousLength) {
                        changedCount += 1;
                        folders.trash.prompts.push({
                            name: prompt.name,
                            link: prompt.link,
                            platform: prompt.platform,
                            folderName: source.folderName,
                            deletedAt: Date.now(),
                        });
                    }
                    return;
                }

                if (source === target) return;
                if (PO.model.placePromptInFolder(folders, target.folderName, prompt)) {
                    changedCount += 1;
                }
            });

            return changedCount ? folders : null;
        });

        return { changed, count: changedCount };
    }

    PO.folders = Object.freeze({
        upsertFolder,
        deleteFolder,
        removePrompt,
        setFolderHidden,
        setPanelHidden,
        addPromptToFolder,
        movePromptToFolder,
        reorderFolder,
        reorderPrompt,
        bulkOrganize,
    });
})();
