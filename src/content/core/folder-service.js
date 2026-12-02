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

    const deleteFolder = folderName => PO.storage.update(folders => ({
        ...folders,
        folders: folders.folders.filter(f => f.folderName !== folderName),
    }));

    const removePrompt = (folderName, link) => PO.storage.update(folders => {
        const folder = folders.folders.find(f => f.folderName === folderName);
        if (!folder) return null;
        folder.prompts = folder.prompts.filter(p => p.link !== link);
        return folders;
    });

    const setFolderHidden = (folderName, hidden) => PO.storage.update(folders => {
        const folder = folders.folders.find(f => f.folderName === folderName);
        if (!folder) return null;
        folder.hidden = Boolean(hidden);
        return folders;
    });

    const setPanelHidden = hidden => PO.storage.update(folders => ({ ...folders, hidden: Boolean(hidden) }));

    const addPromptToFolders = (folderNames, prompt) => PO.storage.update(folders => {
        const added = folderNames.map(name =>
            PO.model.addPrompt(folders.folders.find(f => f.folderName === name), prompt)
        );
        return added.some(Boolean) ? folders : null;
    });

    PO.folders = Object.freeze({
        upsertFolder,
        deleteFolder,
        removePrompt,
        setFolderHidden,
        setPanelHidden,
        addPromptToFolders,
    });
})();
