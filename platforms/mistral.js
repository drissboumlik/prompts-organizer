(() => {
    class MistralPlatform {
        constructor() {
            this.id = 'mistral';
            this.hostnames = ['chat.mistral.ai'];
            this.baseUrl = 'https://chat.mistral.ai';
        }

        supportsHost(hostname) {
            return this.hostnames.includes(hostname);
        }

        getChatId(link) {
            try {
                const url = new URL(link, this.baseUrl);
                if (!this.supportsHost(url.hostname)) return null;
                return url.pathname.match(/^\/(?:work|chat)\/([^/]+)/)?.[1] || null;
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
            icon.setAttribute('aria-label', 'Mistral chat');
            icon.classList.add('po--platform-icon', 'po--platform-icon-mistral');

            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d', 'M4 5h4v4H4V5Zm6 0h4v4h-4V5Zm6 0h4v4h-4V5ZM7 11h4v4H7v-4Zm6 0h4v4h-4v-4Zm-3 6h4v4h-4v-4Z');
            path.setAttribute('fill', 'currentColor');
            icon.appendChild(path);
            return icon;
        }

        getChatEntries() {
            return [...document.querySelectorAll('a[href*="/work/"], a[href*="/chat/"]')]
                .map((linkElement) => {
                    if (linkElement.closest('#po--folder-wrapper, .po--prompt-item-wrapper')) return null;

                    const item = linkElement.closest('[data-sidebar="menu-item"], [role="listitem"], li');
                    if (!item || !this.getChatId(linkElement.getAttribute('href'))) return null;

                    const moreButton = item.querySelector(
                        'button[aria-label="More options"], button[aria-label="Chat actions"]'
                    );
                    const actionSlot = moreButton?.parentElement
                        || item.querySelector('[data-sidebar="menu-fold-row"]');
                    if (!actionSlot) return null;

                    const name = linkElement.querySelector('.hover-scroll-content')
                        ?.textContent.trim()
                        || linkElement.getAttribute('aria-label')?.trim()
                        || linkElement.textContent.trim();
                    if (!name) return null;

                    item.classList.add('po--mistral-chat-item');
                    actionSlot.classList.add('po--mistral-action-slot');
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
    globalThis.PromptOrganizerPlatforms.mistral = new MistralPlatform();
})();
