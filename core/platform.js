(() => {
    const PO = (globalThis.PromptOrganizer ??= {});

    const getRegistry = () => globalThis.PromptOrganizerPlatforms || {};

    function getActivePlatform() {
        return Object.values(getRegistry()).find(p => p.supportsHost(window.location.hostname));
    }

    function getPlatformForLink(link, platformId = null) {
        const platforms = getRegistry();
        if (platformId && platforms[platformId]) return platforms[platformId];
        if (typeof link !== 'string') return null;

        if (/^[a-z][a-z\d+.-]*:\/\//i.test(link)) {
            try {
                const { hostname } = new URL(link);
                const match = Object.values(platforms).find(p => p.supportsHost(hostname));
                if (match) return match;
            } catch {
                return null;
            }
        }
        return Object.values(platforms).find(p => p.getChatId(link)) || null;
    }

    function getConversationId(link) {
        return getPlatformForLink(link)?.getChatId(link) || null;
    }

    function areSameConversationLinks(firstLink, secondLink) {
        const firstPlatform = getPlatformForLink(firstLink);
        const secondPlatform = getPlatformForLink(secondLink);
        if (firstPlatform?.id !== secondPlatform?.id) return false;

        const firstId = getConversationId(firstLink);
        const secondId = getConversationId(secondLink);
        return firstId && secondId ? firstId === secondId : firstLink === secondLink;
    }

    PO.platform = Object.freeze({
        getRegistry,
        getActivePlatform,
        getPlatformForLink,
        getConversationId,
        areSameConversationLinks,
    });
})();
