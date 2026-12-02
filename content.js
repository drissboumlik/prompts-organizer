// Entry point. Load order is defined in manifest.json (see README); this file must be last.
(() => {
    const PO = globalThis.PromptOrganizer;

    async function start() {
        const platform = PO.platform.getActivePlatform();
        if (!platform) return;

        try {
            await PO.styles.inject(platform);
        } catch (error) {
            console.error('Failed to initialize Prompt Organizer:', error);
            return;
        }

        // Single source of truth: every write to storage (any tab) re-renders here.
        chrome.storage.onChanged.addListener((changes, area) => {
            if (area !== 'local' || !changes[PO.storage.KEY]) return;
            PO.ui.panel.render();
            PO.ui.sidebar.applyColors(PO.model.normalizeFolders(changes[PO.storage.KEY].newValue));
        });

        PO.ui.panel.render(true);
        PO.ui.addButton.inject();
        PO.ui.sidebar.observe(platform, { onMutation: PO.ui.addButton.inject });
        PO.ui.addButton.observe(platform);
    }

    start();
})();
