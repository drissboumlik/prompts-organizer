(() => {
    class CopilotPlatform {
        constructor() {
            this.id = 'copilot';
            this.hostnames = ['copilot.com', 'copilot.microsoft.com'];
            this.baseUrl = 'https://copilot.com';
        }

        supportsHost(hostname) {
            return this.hostnames.includes(hostname);
        }

        getChatId(link) {
            try {
                const url = new URL(link, this.baseUrl);
                if (!this.supportsHost(url.hostname)) return null;
                return url.pathname.match(/^\/chat\/(?:conversation\/)?([^/]+)/)?.[1] || null;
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
            icon.setAttribute('aria-label', 'Copilot chat');
            icon.classList.add('po--platform-icon', 'po--platform-icon-copilot');

            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d', 'M12 2.5 14.2 9.8 21.5 12l-7.3 2.2L12 21.5l-2.2-7.3L2.5 12l7.3-2.2L12 2.5Z');
            path.setAttribute('fill', 'currentColor');
            icon.appendChild(path);
            return icon;
        }

        getChatEntries() {
            return [...document.querySelectorAll('a[href*="/chat/conversation/"]')]
                .map((linkElement) => {
                    if (linkElement.closest('#po--folder-wrapper, .po--prompt-item-wrapper')) return null;
                    if (!this.getChatId(linkElement.getAttribute('href'))) return null;

                    const item = linkElement.closest('[data-tabster]');
                    const moreButton = item?.querySelector(
                        'button[data-chat-history-more-button-conversation-id]'
                    );
                    const actionSlot = moreButton?.parentElement;
                    if (!item || !actionSlot) return null;

                    const name = linkElement.getAttribute('aria-label')?.trim()
                        || linkElement.textContent.trim();
                    if (!name) return null;

                    item.classList.add('po--copilot-chat-item');
                    item.classList.toggle(
                        'po--copilot-chat-active',
                        ['page', 'true'].includes(linkElement.getAttribute('aria-current'))
                    );
                    actionSlot.classList.add('po--copilot-action-slot');
                    return {
                        item,
                        link: this.normalizeLink(linkElement.getAttribute('href')),
                        name,
                        actionSlot,
                    };
                })
                .filter(Boolean);
        }

        getCurrentChat() {
            const chatId = this.getChatId(window.location.href);
            if (!chatId) return null;

            const entry = this.getChatEntries().find(chat => this.getChatId(chat.link) === chatId);
            return {
                name: entry?.name || document.title.trim(),
                link: this.normalizeLink(window.location.href),
            };
        }

        getMainContentElement() {
            return document.querySelector('main');
        }
    }

    globalThis.PromptOrganizerPlatforms = globalThis.PromptOrganizerPlatforms || {};
    globalThis.PromptOrganizerPlatforms.copilot = new CopilotPlatform();
})();
