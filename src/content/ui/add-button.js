(() => {
    const PO = (globalThis.PromptOrganizer ??= {});
    PO.ui ??= {};
    const { h } = PO.dom;
    const BUTTON_ID = 'po--add-to-folder-btn';

    /** Shows/hides/updates the floating "add current chat" button. Idempotent. */
    function inject() {
        const platform = PO.platform.getActivePlatform();
        const currentChat = platform?.getCurrentChat();
        const existing = document.getElementById(BUTTON_ID);

        if (!currentChat) {
            existing?.remove();
            return;
        }
        if (existing?.dataset.conversationLink === currentChat.link) return;
        existing?.remove();

        const button = h('button', {
            id: BUTTON_ID,
            className: BUTTON_ID,
            title: 'Add to Folder',
            dataset: { conversationLink: currentChat.link },
            attrs: { 'aria-label': 'Add current chat to folder' },
            on: {
                click: event => {
                    event.preventDefault();
                    event.stopPropagation();

                    const chat = platform.getCurrentChat();
                    if (!chat) {
                        PO.ui.toast.show("Can't add an empty prompt to folders!");
                        return;
                    }
                    PO.ui.folderPicker.promptAddToFolder({ ...chat, platform: platform.id });
                },
            },
        }, PO.icons.plus());

        document.body.append(button);
    }

    /** Re-runs inject() whenever the main thread element appears, is replaced, or changes. */
    function observe(platform) {
        let observedThread = null;
        let threadObserver = null;

        const attach = () => {
            const thread = platform.getMainContentElement();
            if (!thread || thread === observedThread) return;

            threadObserver?.disconnect();
            observedThread = thread;
            threadObserver = new MutationObserver(inject);
            threadObserver.observe(thread, { childList: true, subtree: true });
            inject();
        };

        new MutationObserver(attach).observe(document.documentElement, { childList: true, subtree: true });
        attach();
    }

    PO.ui.addButton = Object.freeze({ inject, observe });
})();
