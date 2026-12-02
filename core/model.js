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

    /** Always returns a valid { hidden, folders } object; never mutates the input. */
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

        return { ...source, hidden: Boolean(source.hidden), folders: reindex(folders) };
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

    /** Mutates the given folder in place. Returns true if the prompt was added. */
    function addPrompt(folder, prompt) {
        if (!folder) return false;
        const exists = folder.prompts.some(p => PO.platform.areSameConversationLinks(p.link, prompt.link));
        if (exists) return false;
        folder.prompts.push({
            name: prompt.name,
            link: prompt.link,
            platform: prompt.platform || PO.platform.getPlatformForLink(prompt.link)?.id,
        });
        return true;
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
        moveFolder,
        insertFolder,
        addPrompt,
        validateFolderName,
    });
})();
