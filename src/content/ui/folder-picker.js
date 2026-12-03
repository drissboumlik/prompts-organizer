(() => {
    const PO = (globalThis.PromptOrganizer ??= {});
    PO.ui ??= {};
    const { DEFAULT_FOLDER_COLOR } = globalThis.PromptOrganizerConstants;
    const { h } = PO.dom;

    function createOption(folder, index) {
        const id = `po--folder-option-${index}`;
        const checkbox = h('input', { type: 'checkbox', id, dataset: { folderName: folder.folderName } });
        const label = h('label', {
            className: 'po--folder-list-modal-btn',
            htmlFor: id,
            on: {
                mouseover: () => { label.style.backgroundColor = folder.color || DEFAULT_FOLDER_COLOR; },
                mouseout: () => { label.style.backgroundColor = ''; },
            },
        }, h('span', { text: folder.folderName }), checkbox);
        return label;
    }

    /** onSubmit receives an array of selected folder names. */
    function show(folders, onSubmit) {
        const overlay = h('div', { className: 'po--folder-list-modal-overlay' });
        const close = () => overlay.remove();

        const modal = h('form', {
            className: 'po--folder-list-modal',
            on: {
                submit: event => {
                    event.preventDefault();
                    const names = [...modal.querySelectorAll('input[type="checkbox"]:checked')]
                        .map(checkbox => checkbox.dataset.folderName);
                    if (!names.length) return;
                    onSubmit(names);
                    close();
                },
            },
        },
            h('h2', { className: 'po--folder-list-modal-header', text: 'Choose Folder' }),
            h('p', {
                className: 'po--folder-list-modal-description',
                text: 'Select one or more folders to add this prompt.',
            }),
            ...folders.folders.map(createOption),
            h('div', { className: 'po--folder-list-modal-buttons' },
                h('button', { type: 'button', text: 'Close', on: { click: close } }),
                h('button', { type: 'submit', text: 'Submit' })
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
        if (!folders.folders.length) {
            PO.ui.toast.show('You need to create a folder first!');
            return;
        }
        show(folders, names => PO.folders.addPromptToFolders(names, prompt));
    }

    PO.ui.folderPicker = Object.freeze({ show, promptAddToFolder });
})();
