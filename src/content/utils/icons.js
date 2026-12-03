(() => {
    const PO = (globalThis.PromptOrganizer ??= {});
    const SVG_NS = 'http://www.w3.org/2000/svg';

    function createIcon(className, paths, { strokeWidth = '1.8', roundJoin = false } = {}) {
        const icon = document.createElementNS(SVG_NS, 'svg');
        icon.setAttribute('viewBox', '0 0 24 24');
        icon.setAttribute('fill', 'none');
        icon.setAttribute('aria-hidden', 'true');
        icon.classList.add(className);

        paths.forEach(d => {
            const path = document.createElementNS(SVG_NS, 'path');
            path.setAttribute('d', d);
            path.setAttribute('stroke', 'currentColor');
            path.setAttribute('stroke-width', strokeWidth);
            path.setAttribute('stroke-linecap', 'round');
            if (roundJoin) path.setAttribute('stroke-linejoin', 'round');
            icon.appendChild(path);
        });
        return icon;
    }

    const ACTION_PATHS = {
        edit: ['M12 20h9', 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z'],
        delete: ['M3 6h18', 'M8 6V4h8v2', 'M19 6l-1 14H6L5 6', 'M10 10v6M14 10v6'],
    };

    PO.icons = Object.freeze({
        plus: () => createIcon('po--plus-icon', ['M12 5v14M5 12h14'], { strokeWidth: '2' }),
        search: () => createIcon('po--search-icon', ['m20 20-4.2-4.2m1.7-5.3a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z']),
        select: () => createIcon('po--selection-icon', ['M5 5h14v14H5z', 'm8.5 12 2.2 2.2 5.3-5.3']),
        sync: () => createIcon(
            'po--sync-icon',
            ['M20 7v5h-5M4 17v-5h5m-4.1-3a8 8 0 0 1 13.2-2L20 12M4 12l1.9 5a8 8 0 0 0 13.2-2'],
            { roundJoin: true }
        ),
        action: type => createIcon('po--action-icon', ACTION_PATHS[type] || ACTION_PATHS.delete, { roundJoin: true }),
    });
})();
