(() => {
    const PO = (globalThis.PromptOrganizer ??= {});
    PO.ui ??= {};
    const {
        MIN_FOLDER_NAME_LENGTH,
        MAX_FOLDER_NAME_LENGTH,
        DEFAULT_FOLDER_COLOR,
        FOLDER_ORDER_START,
    } = globalThis.PromptOrganizerConstants;
    const { h } = PO.dom;

    const field = (className, ...children) => h('div', { className }, ...children);

    /** Create (oldName empty) or edit a folder. `order` is the folder's current 0-based index. */
    async function show({
        folderName = '',
        color = DEFAULT_FOLDER_COLOR,
        oldName = '',
        order = null,
        onCreated = null,
    } = {}) {
        const folders = await PO.storage.load();
        const isEdit = Boolean(oldName);
        const maxPosition = Math.max(
            FOLDER_ORDER_START,
            isEdit ? folders.folders.length : folders.folders.length + FOLDER_ORDER_START
        );
        const defaultPosition = Number.isFinite(order) ? order + FOLDER_ORDER_START : maxPosition;

        const overlay = h('div', { id: 'po--prompt-modal-overlay', className: 'po--prompt-modal-overlay' });
        const close = () => overlay.remove();

        const nameInput = h('input', {
            type: 'text',
            id: 'po--prompt-folder-input',
            className: 'po--prompt-modal-input',
            placeholder: 'e.g. Writing prompts',
            value: folderName,
            maxLength: MAX_FOLDER_NAME_LENGTH,
            autofocus: true,
        });
        const orderInput = h('input', {
            type: 'number',
            id: 'po--prompt-folder-order',
            className: 'po--prompt-modal-input',
            min: String(FOLDER_ORDER_START),
            max: String(maxPosition),
            value: String(defaultPosition),
            placeholder: 'Order',
            on: {
                input: () => {
                    const raw = Number(orderInput.value);
                    orderInput.value = String(
                        Number.isFinite(raw)
                            ? Math.min(Math.max(raw, FOLDER_ORDER_START), maxPosition)
                            : FOLDER_ORDER_START
                    );
                },
            },
        });
        const colorInput = h('input', { type: 'color', id: 'po--prompt-folder-color', value: color });

        const onSubmit = async event => {
            event.preventDefault();
            const name = nameInput.value.trim();
            const position = Number(orderInput.value);

            const nameError = PO.model.validateFolderName(name);
            if (nameError) return PO.ui.toast.show(nameError);
            if (!Number.isInteger(position) || position < FOLDER_ORDER_START || position > maxPosition) {
                return PO.ui.toast.show(`Please choose an order between ${FOLDER_ORDER_START} and ${maxPosition}.`);
            }

            const { error } = await PO.folders.upsertFolder({
                name,
                color: colorInput.value.trim(),
                oldName: oldName || null,
                order: position - FOLDER_ORDER_START,
            });
            if (error) return PO.ui.toast.show(error);
            if (!isEdit) await onCreated?.(name);
            close();
        };

        const modal = h('form', { id: 'po--prompt-modal', className: 'po--prompt-modal', on: { submit: onSubmit } },
            h('div', { className: 'po--prompt-modal-header' },
                h('h2', { className: 'po--prompt-modal-title', text: isEdit ? 'Edit folder' : 'Create a folder' }),
                h('button', {
                    type: 'button',
                    className: 'po--prompt-modal-close',
                    text: '×',
                    attrs: { 'aria-label': 'Close folder form' },
                    on: { click: close },
                })
            ),
            h('p', {
                className: 'po--prompt-modal-description',
                text: 'Choose a name, color, and position for your folder.',
            }),
            field('po--prompt-modal-field',
                h('label', { htmlFor: nameInput.id, text: 'Folder name' }),
                nameInput,
                h('span', {
                    className: 'po--prompt-modal-hint',
                    text: `Use ${MIN_FOLDER_NAME_LENGTH}-${MAX_FOLDER_NAME_LENGTH} characters.`,
                })
            ),
            field('po--prompt-modal-field',
                h('label', { htmlFor: orderInput.id, text: 'Position' }),
                orderInput
            ),
            field('po--prompt-modal-field po--prompt-modal-color-field',
                h('label', { htmlFor: colorInput.id, text: 'Folder color' }),
                colorInput
            ),
            h('div', { className: 'po--prompt-modal-buttons' },
                h('button', {
                    type: 'submit',
                    className: 'po--folder-form-submit-btn',
                    text: isEdit ? 'Save changes' : 'Create folder',
                })
            )
        );

        overlay.addEventListener('click', event => {
            if (event.target === overlay) close();
        });
        overlay.appendChild(modal);
        document.body.appendChild(overlay);
        nameInput.focus();
    }

    PO.ui.folderModal = Object.freeze({ show });
})();
