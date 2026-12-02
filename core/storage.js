(() => {
    const PO = (globalThis.PromptOrganizer ??= {});
    const KEY = 'folders';

    function load() {
        return new Promise(resolve => {
            chrome.storage.local.get([KEY], data => resolve(PO.model.normalizeFolders(data?.[KEY])));
        });
    }

    function save(folders) {
        return new Promise(resolve => {
            chrome.storage.local.set({ [KEY]: PO.model.normalizeFolders(folders) }, resolve);
        });
    }

    /** mutator receives fresh folders; return the next value, or a falsy value to abort. */
    async function update(mutator) {
        const next = mutator(await load());
        if (!next) return false;
        await save(next);
        return true;
    }

    PO.storage = Object.freeze({ KEY, load, save, update });
})();
