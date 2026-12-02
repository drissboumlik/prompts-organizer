(() => {
    class ChatGPTPlatform {
        constructor() {
            this.id = 'chatgpt';
            this.hostnames = ['chatgpt.com'];
            this.baseUrl = 'https://chatgpt.com';
        }

        supportsHost(hostname) {
            return this.hostnames.includes(hostname);
        }

        getChatId(link) {
            try {
                const url = new URL(link, this.baseUrl);
                if (!this.supportsHost(url.hostname)) return null;
                return url.pathname.match(/\/(?:g\/[^/]+\/)?c\/([^/]+)/)?.[1] || null;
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
            icon.setAttribute('aria-label', 'ChatGPT chat');
            icon.classList.add('po--platform-icon', 'po--platform-icon-chatgpt');

            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d', 'M4 5.5h16v12H9l-5 4v-16Z');
            path.setAttribute('fill', 'none');
            path.setAttribute('stroke', 'currentColor');
            path.setAttribute('stroke-width', '1.8');
            path.setAttribute('stroke-linejoin', 'round');
            icon.appendChild(path);
            return icon;
        }

        getChatEntries() {
            return [...document.querySelectorAll(
                '[data-sidebar-cycle-item], li[class~="group/project-chat"]'
            )]
                .map((item) => {
                    if (item.closest('#po--folder-wrapper')) return null;
                    const isProjectChat = item.matches('li[class~="group/project-chat"]');
                    const conversationElement = item.querySelector('[data-sidebar-archive-chatgpt-id]')
                        || item.closest('[data-sidebar-chatgpt-conversation-key]')
                        || item;
                    const linkElement = item.querySelector('a[href*="/c/"]');
                    const chatActionsButton = item.querySelector(
                        'button[aria-label="Chat actions"], button[aria-label^="Actions for "]'
                    );
                    const actionSlot = chatActionsButton?.closest('[class*="actionSlot"]')
                        || chatActionsButton?.closest('[data-dropdown-overlay-side]')?.parentElement
                        || chatActionsButton?.parentElement;
                    if (!linkElement || !actionSlot) return null;

                    actionSlot.classList.add('po--chatgpt-action-slot');
                    if (isProjectChat) {
                        actionSlot.classList.add('po--chatgpt-project-action-slot');
                    }

                    return {
                        item,
                        link: this.normalizeLink(linkElement.getAttribute('href')),
                        name: conversationElement?.getAttribute('aria-label')
                            || item.getAttribute('aria-label')
                            || item.querySelector('[data-thread-title-trigger]')?.textContent.trim()
                            || linkElement.querySelector('.font-medium')?.textContent.trim()
                            || linkElement.textContent.trim(),
                        actionSlot,
                    };
                })
                .filter(Boolean);
        }

        getCurrentChat() {
            const link = this.getChatId(window.location.href);
            return link
                ? { name: document.title.trim(), link: this.normalizeLink(window.location.href) }
                : null;
        }

        getMainContentElement() {
            return document.querySelector('#main');
        }
    }

    globalThis.PromptOrganizerPlatforms = globalThis.PromptOrganizerPlatforms || {};
    globalThis.PromptOrganizerPlatforms.chatgpt = new ChatGPTPlatform();
})();
