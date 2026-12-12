(() => {
    const PO = (globalThis.PromptOrganizer ??= {});
    PO.ui ??= {};
    const { DEFAULT_FOLDER_COLOR } = globalThis.PromptOrganizerConstants;
    const { h } = PO.dom;

    function createOption(folder, index, selectedFolderName) {
        const id = `po--folder-option-${index}`;
        const radio = h('input', {
            type: 'radio',
            id,
            name: 'po--folder-selection',
            checked: folder.folderName === selectedFolderName,
            dataset: { folderName: folder.folderName },
        });
        const label = h('label', {
            className: 'po--folder-list-modal-btn',
            htmlFor: id,
            on: {
                mouseover: () => { label.style.backgroundColor = folder.color || DEFAULT_FOLDER_COLOR; },
                mouseout: () => { label.style.backgroundColor = ''; },
            },
        }, h('span', { text: folder.folderName }), radio);
        return label;
    }

    /** onSubmit receives the selected folder name. */
    function show(folders, onSubmit, {
        description = 'Choose one folder for this chat. If it is already saved, it will be moved.',
        selectedFolderName = '',
        submitText = 'Add to Folder',
    } = {}) {
        const overlay = h('div', { className: 'po--folder-list-modal-overlay' });
        const close = () => overlay.remove();
        const folderOptions = h('div', { className: 'po--folder-list-modal-options' },
            ...folders.folders.map((folder, index) =>
                createOption(folder, index, selectedFolderName))
        );

        const modal = h('form', {
            className: 'po--folder-list-modal',
            on: {
                submit: event => {
                    event.preventDefault();
                    const selected = modal.querySelector('input[type="radio"]:checked');
                    if (!selected) return;
                    Promise.resolve(onSubmit(selected.dataset.folderName)).catch(error => {
                        console.error('Failed to place chat in folder:', error);
                        PO.ui.toast.show('Could not update the chat folder.');
                    });
                    close();
                },
            },
        },
            h('div', { className: 'po--folder-list-modal-title-row' },
                h('h2', { className: 'po--folder-list-modal-header', text: 'Choose Folder' }),
                h('button', {
                    type: 'button',
                    className: 'po--folder-list-modal-close',
                    text: '×',
                    attrs: { 'aria-label': 'Close folder picker' },
                    on: { click: close },
                })
            ),
            h('p', {
                className: 'po--folder-list-modal-description',
                text: description,
            }),
            folderOptions,
            h('div', { className: 'po--folder-list-modal-buttons' },
                h('button', {
                    type: 'button',
                    className: 'po--folder-list-modal-create-btn',
                    text: 'Create folder',
                    on: {
                        click: () => PO.ui.folderModal.show({
                            onCreated: async folderName => {
                                try {
                                    const updatedFolders = await PO.storage.load();
                                    folders = updatedFolders;
                                    folderOptions.replaceChildren(
                                        ...folders.folders.map((folder, index) =>
                                            createOption(folder, index, folderName))
                                    );
                                } catch (error) {
                                    console.error('Failed to refresh folders after creation:', error);
                                    PO.ui.toast.show('Folder created, but the folder list could not be refreshed.');
                                }
                            },
                        }),
                    },
                }),
                h('button', { type: 'submit', text: submitText })
            )
        );

        overlay.addEventListener('click', event => {
            if (event.target === overlay) close();
        });
        overlay.appendChild(modal);
        document.body.appendChild(overlay);
    }

    /** Shared flow used by the sidebar "+" buttons and the main "Add to folder" button. */
    async function promptAddToFolder(prompt) {
        const folders = await PO.storage.load();
        const existingFolder = folders.folders.find(folder =>
            folder.prompts.some(item =>
                PO.platform.areSameConversationLinks(item.link, prompt.link)
            )
        );
        show(folders, folderName => PO.folders.addPromptToFolder(folderName, prompt), {
            description: existingFolder
                ? `This chat is in "${existingFolder.folderName}". Choose its new folder to move it.`
                : folders.folders.length
                    ? undefined
                    : 'Create a folder to add this chat.',
            selectedFolderName: existingFolder?.folderName || '',
            submitText: existingFolder ? 'Move Chat' : 'Add to Folder',
        });
    }

    PO.ui.folderPicker = Object.freeze({ show, promptAddToFolder });
})();
