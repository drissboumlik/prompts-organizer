// popup.js
document.addEventListener('DOMContentLoaded', function() {
    document.getElementById('po--open-page').addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('src/options/options.html') });
    });
});
