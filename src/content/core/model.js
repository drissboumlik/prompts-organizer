(() => {
    const PO = (globalThis.PromptOrganizer ??= {});
    const {
        MIN_FOLDER_NAME_LENGTH,
        MAX_FOLDER_NAME_LENGTH,
        DEFAULT_FOLDER_COLOR,
        FOLDER_ORDER_START,
    } = globalThis.PromptOrganizerConstants;

    const reindex = list => list.map((folder, index) => ({ ...folder, order: index }));

    function normalizePrompts(prompts) {
        return (Array.isArray(prompts) ? prompts : [])
            .filter(prompt => prompt && typeof prompt.link === 'string')
            .map(prompt => {
                const platform = PO.platform.getPlatformForLink(prompt.link, prompt.platform);
                return {
                    ...prompt,
                    platform: platform?.id || prompt.platform,
                    link: platform?.normalizeLink(prompt.link) || prompt.link,
                };
            });
    }

    function keepFirstFolderMembership(folders) {
        const seen = [];
        return folders.map(folder => ({
            ...folder,
            prompts: folder.prompts.filter(prompt => {
                if (seen.some(item => PO.platform.areSameConversationLinks(item, prompt.link))) {
                    return false;
                }
                seen.push(prompt.link);
                return true;
            }),
        }));
    }

    /** Always returns a valid { folders, prompts } trash object; never mutates the input. */
    function normalizeTrash(trash) {
        const source = trash && typeof trash === 'object' ? trash : {};
        const folders = (Array.isArray(source.folders) ? source.folders : [])
            .filter(folder => folder && typeof folder.folderName === 'string' && folder.folderName.trim())
            .map((folder, index) => ({
                folderName: folder.folderName,
                color: folder.color || DEFAULT_FOLDER_COLOR,
                hidden: Boolean(folder.hidden),
                prompts: normalizePrompts(folder.prompts),
                order: Number.isFinite(Number(folder.order)) ? Number(folder.order) : index,
                deletedAt: Number.isFinite(Number(folder.deletedAt)) ? Number(folder.deletedAt) : null,
            }));
        const prompts = (Array.isArray(source.prompts) ? source.prompts : [])
            .filter(prompt => prompt && typeof prompt.link === 'string')
            .map(prompt => {
                const platform = PO.platform.getPlatformForLink(prompt.link, prompt.platform);
                return {
                    name: prompt.name,
                    link: platform?.normalizeLink(prompt.link) || prompt.link,
                    platform: platform?.id || prompt.platform,
                    folderName: typeof prompt.folderName === 'string' ? prompt.folderName : '',
                    deletedAt: Number.isFinite(Number(prompt.deletedAt)) ? Number(prompt.deletedAt) : null,
                };
            });
        return { folders, prompts };
    }

    /** Always returns a valid { hidden, folders, trash } object; never mutates the input. */
    function normalizeFolders(wrapper) {
        const source = Array.isArray(wrapper?.folders) ? wrapper : { hidden: true, folders: [] };
        const folders = source.folders
            .map((folder, index) => ({
                folderName: folder?.folderName || `Folder ${index + FOLDER_ORDER_START}`,
                color: folder?.color || DEFAULT_FOLDER_COLOR,
                hidden: Boolean(folder?.hidden),
                prompts: normalizePrompts(folder?.prompts),
                order: Number.isFinite(Number(folder?.order)) ? Number(folder.order) : index,
            }))
            .sort((a, b) => a.order - b.order);

        return {
            ...source,
            hidden: Boolean(source.hidden),
            folders: reindex(keepFirstFolderMembership(folders)),
            trash: normalizeTrash(source.trash),
        };
    }

    function moveFolder(wrapper, folderName, newIndex) {
        const list = [...wrapper.folders];
        const sourceIndex = list.findIndex(folder => folder.folderName === folderName);
        if (sourceIndex === -1) return wrapper;

        const [folder] = list.splice(sourceIndex, 1);
        const target = Math.max(0, Math.min(list.length, Number(newIndex) || 0));
        list.splice(target, 0, folder);
        return { ...wrapper, folders: reindex(list) };
    }

    function insertFolder(wrapper, folder, index) {
        const list = [...wrapper.folders];
        list.splice(Math.max(0, Math.min(list.length, index)), 0, folder);
        return { ...wrapper, folders: reindex(list) };
    }

    function placePromptInFolder(folders, targetFolderName, prompt) {
        const target = folders.folders.find(folder => folder.folderName === targetFolderName);
        if (!target) return false;

        const existing = folders.folders
            .flatMap(folder => folder.prompts)
            .find(item => PO.platform.areSameConversationLinks(item.link, prompt.link));
        const alreadyInTarget = target.prompts.some(item =>
            PO.platform.areSameConversationLinks(item.link, prompt.link)
        );
        if (alreadyInTarget && folders.folders.every(folder =>
            folder === target || !folder.prompts.some(item =>
                PO.platform.areSameConversationLinks(item.link, prompt.link)
            )
        )) return false;

        const savedPrompt = existing || prompt;
        folders.folders.forEach(folder => {
            folder.prompts = folder.prompts.filter(item =>
                !PO.platform.areSameConversationLinks(item.link, prompt.link)
            );
        });
        target.prompts.push({
            name: savedPrompt.name,
            link: savedPrompt.link,
            platform: savedPrompt.platform || PO.platform.getPlatformForLink(savedPrompt.link)?.id,
        });
        return true;
    }

    /** Move a chat to `newIndex` in the target folder. Same-folder drops reorder in place. */
    function movePrompt(wrapper, sourceFolderName, link, targetFolderName, newIndex) {
        const source = wrapper.folders.find(folder => folder.folderName === sourceFolderName);
        const target = wrapper.folders.find(folder => folder.folderName === targetFolderName);
        if (!source || !target) return wrapper;

        const sourceIndex = source.prompts.findIndex(item =>
            PO.platform.areSameConversationLinks(item.link, link)
        );
        if (sourceIndex === -1) return wrapper;

        const [prompt] = source.prompts.splice(sourceIndex, 1);
        const index = Math.max(0, Math.min(target.prompts.length, Number(newIndex) || 0));
        target.prompts.splice(index, 0, prompt);
        return wrapper;
    }

    function validateFolderName(name) {
        if (!name) return 'Please enter a folder name.';
        if (name.length < MIN_FOLDER_NAME_LENGTH) {
            return `Folder name must be at least ${MIN_FOLDER_NAME_LENGTH} characters.`;
        }
        if (name.length > MAX_FOLDER_NAME_LENGTH) {
            return `Folder name must be no more than ${MAX_FOLDER_NAME_LENGTH} characters.`;
        }
        return null;
    }

    PO.model = Object.freeze({
        normalizeFolders,
        normalizeTrash,
        moveFolder,
        insertFolder,
        placePromptInFolder,
        movePrompt,
        validateFolderName,
    });
})();
