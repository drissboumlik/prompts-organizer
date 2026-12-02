(() => {
    class PerplexityPlatform {
        constructor() {
            this.id = 'perplexity';
            this.hostnames = ['perplexity.ai', 'www.perplexity.ai'];
            this.baseUrl = 'https://www.perplexity.ai';
        }

        supportsHost(hostname) {
            return this.hostnames.includes(hostname);
        }

        getChatId(link) {
            try {
                const url = new URL(link, this.baseUrl);
                if (!this.supportsHost(url.hostname)) return null;
                return url.pathname.match(/^\/(?:session|search)\/([^/]+)/)?.[1] || null;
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
            icon.setAttribute('aria-label', 'Perplexity chat');
            icon.classList.add('po--platform-icon', 'po--platform-icon-perplexity');

            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d', 'M12 3 21 7.5v9L12 21l-9-4.5v-9L12 3Zm0 3.1L6.2 9.2v5.6l5.8 2.9 5.8-2.9V9.2L12 6.1Z');
            path.setAttribute('fill', 'currentColor');
            icon.appendChild(path);
            return icon;
        }

        getChatEntries() {
            return [...document.querySelectorAll('[data-sidebar-session-row], [role="row"]')]
                .map((item) => {
                    if (item.closest('#po--folder-wrapper, .po--prompt-item-wrapper')) return null;

                    const chatLinks = [...item.querySelectorAll('a[href*="/session/"], a[href*="/search/"]')]
                        .filter(link => this.getChatId(link.getAttribute('href')));
                    const linkElement = chatLinks.find(link => link.textContent.trim()) || chatLinks[0];
                    if (!linkElement || !this.getChatId(linkElement.getAttribute('href'))) return null;

                    const actionButton = item.querySelector(
                        '[aria-label="Session actions"], [aria-label="Session options"]'
                    );
                    const actionSlot = actionButton?.parentElement;
                    if (!actionSlot) return null;

                    const name = linkElement.textContent.trim();
                    if (!name) return null;

                    item.classList.add('po--perplexity-chat-item');
                    actionSlot.classList.add('po--perplexity-action-slot');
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
    globalThis.PromptOrganizerPlatforms.perplexity = new PerplexityPlatform();
})();
