(() => {
    const PO = (globalThis.PromptOrganizer ??= {});

    async function inject(platform) {
        const paths = ['src/content/styles/styles.css', `src/content/platforms/${platform.id}.css`];
        const stylesheets = await Promise.all(paths.map(async path => {
            const response = await fetch(chrome.runtime.getURL(path));
            if (!response.ok) {
                throw new Error(`Failed to load stylesheet: ${path} (${response.status})`);
            }
            return response.text();
        }));

        const style = document.createElement('style');
        style.textContent = stylesheets.join('\n').replace(
            '__INTER_FONT_URL__',
            chrome.runtime.getURL('assets/fonts/Inter-Variable.ttf')
        );
        document.head.appendChild(style);
    }

    PO.styles = Object.freeze({ inject });
})();
