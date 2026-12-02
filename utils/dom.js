(() => {
    const PO = (globalThis.PromptOrganizer ??= {});

    /** Tiny element factory: h('div', { className, text, attrs, dataset, on, ...domProps }, ...children) */
    function h(tag, props = {}, ...children) {
        const { className, text, attrs, dataset, on, ...rest } = props;
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        if (attrs) Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
        if (dataset) Object.assign(node.dataset, dataset);
        Object.assign(node, rest);
        if (on) Object.entries(on).forEach(([type, handler]) => node.addEventListener(type, handler));
        node.append(...children.filter(Boolean));
        return node;
    }

    /** Coalesces many calls in the same frame into one. */
    function scheduleOnce(fn) {
        let queued = false;
        return () => {
            if (queued) return;
            queued = true;
            requestAnimationFrame(() => {
                queued = false;
                fn();
            });
        };
    }

    PO.dom = Object.freeze({ h, scheduleOnce });
})();
