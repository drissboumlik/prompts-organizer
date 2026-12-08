(() => {
    class ClaudePlatform {
        constructor() {
            this.id = 'claude';
            this.hostnames = ['claude.ai'];
            this.baseUrl = 'https://claude.ai';
        }

        supportsHost(hostname) {
            return this.hostnames.includes(hostname);
        }

        getChatId(link) {
            try {
                const url = new URL(link, this.baseUrl);
                if (!this.supportsHost(url.hostname)) return null;
                return url.pathname.match(/^\/chat\/([^/]+)/)?.[1] || null;
            } catch {
                return null;
            }
        }

        normalizeLink(link) {
            try {
                const url = new URL(link, this.baseUrl);
                return this.getChatId(url.href) ? url.href : link;
            } catch {
                return link;
            }
        }

        createIcon() {
            const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            icon.setAttribute('viewBox', '0 0 24 24');
            icon.setAttribute('role', 'img');
            icon.setAttribute('aria-label', 'Claude chat');
            icon.classList.add('po--platform-icon', 'po--platform-icon-claude');

            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d', 'M12 2.5 14 10l7.5 2-7.5 2-2 7.5-2-7.5-7.5-2 7.5-2 2-7.5Z');
            path.setAttribute('fill', 'currentColor');
            icon.appendChild(path);
            return icon;
        }

        getChatEntries() {
            return [...document.querySelectorAll('a[href*="/chat/"]')]
                .map((linkElement) => {
                    if (linkElement.closest('#po--folder-wrapper, .po--prompt-item-wrapper')) return null;
                    const item = linkElement.closest(
                        '[data-row-key^="chat:"], [data-select-row-key^="chat:"], [data-pin-under], tr[data-clickable]'
                    );
                    if (!item) return null;

                    const rowActionButton = item.querySelector('[data-row-action]');
                    const actionSlot = item.querySelector('[data-row-controls]')
                        || item.querySelector('[data-row-menu-focus-rescue]')
                        || item.querySelector('[data-row-button]')
                        || item.querySelector('.kp-end')
                        || rowActionButton?.parentElement;
                    if (!actionSlot) return null;

                    if (rowActionButton) item.classList.add('po--claude-chat-row');
                    if (
                        item.matches('[data-select-row-key^="chat:"]')
                        || item.hasAttribute('data-pin-under')
                        || item.matches('tr[data-history-row]')
                        || linkElement.hasAttribute('data-row-link')
                    ) {
                        item.classList.add('po--claude-project-chat');
                    }

                    return {
                        item,
                        link: this.normalizeLink(linkElement.getAttribute('href')),
                        name: linkElement.getAttribute('aria-label')
                            || item.querySelector('[data-row-name]')?.textContent.trim()
                            || item.querySelector('[data-row-label]')?.textContent.trim()
                            || linkElement.textContent.trim(),
                        actionSlot,
                    };
                })
                .filter(Boolean);
        }

        getCurrentChat() {
            return this.getChatId(window.location.href)
                ? { name: document.title.trim(), link: this.normalizeLink(window.location.href) }
                : null;
        }

        getMainContentElement() {
            return document.querySelector('main');
        }
    }

    globalThis.PromptOrganizerPlatforms = globalThis.PromptOrganizerPlatforms || {};
    globalThis.PromptOrganizerPlatforms.claude = new ClaudePlatform();
})();
