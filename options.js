document.addEventListener('DOMContentLoaded', () => {
  const textarea = document.getElementById('po--folders');
  const notifications = document.getElementById('po--notifications');
  const notificationDuration = 10000;

  const showNotification = (message, type = 'success') => {
    const notification = document.createElement('div');
    notification.className = `po--notification po--notification-${type}`;
    notification.setAttribute('role', type === 'error' ? 'alert' : 'status');

    const indicator = document.createElement('span');
    indicator.className = 'po--notification-indicator';
    indicator.setAttribute('aria-hidden', 'true');
    indicator.textContent = type === 'error' ? '!' : '\u2713';

    const text = document.createElement('span');
    text.className = 'po--notification-message';
    text.textContent = message;

    const progress = document.createElement('span');
    progress.className = 'po--notification-progress';
    progress.setAttribute('aria-hidden', 'true');
    progress.style.animationDuration = `${notificationDuration}ms`;

    notification.append(indicator, text, progress);
    notifications.appendChild(notification);

    window.setTimeout(() => {
      notification.classList.add('po--notification-hiding');
      notification.addEventListener('transitionend', () => notification.remove(), { once: true });
      window.setTimeout(() => notification.remove(), 300);
    }, notificationDuration);
  };

  // Load from storage
  chrome.storage.local.get('folders', (result) => {
    const folders = result.folders || {};
    textarea.value = JSON.stringify(folders, null, 2);
  });

  // Save to storage
  const saveButton = document.getElementById('po--save-button');
  saveButton.addEventListener('click', () => {
    try {
      const folders = JSON.parse(textarea.value);
      chrome.storage.local.set({ folders }, () => {
        if (chrome.runtime.lastError) {
          showNotification('Could not save folders. Please try again.', 'error');
          return;
        }
        showNotification('Folders saved successfully.');
      });
    } catch (e) {
      showNotification('Invalid JSON. Please check your input.', 'error');
    }
  });
  
  const downloadButton = document.getElementById('po--backup-button');
  downloadButton.addEventListener('click', () => {
    try {
      const folders = JSON.parse(textarea.value); // Validate JSON
      console.log(folders);
      const blob = new Blob([JSON.stringify(folders, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);

      const a = document.createElement('a');
      a.href = url;
      const now = new Date();
      const timestamp = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, '0'),
        String(now.getDate()).padStart(2, '0')
      ].join('-') + '_' + [
        String(now.getHours()).padStart(2, '0'),
        String(now.getMinutes()).padStart(2, '0'),
      ].join('-');
      a.download = `folders-${timestamp}.json`;
      a.click();

      URL.revokeObjectURL(url);
      showNotification('Backup downloaded successfully.');
    } catch (e) {
      showNotification('Invalid JSON. Please check your input.', 'error');
    }
  });

  const uploadInput = document.getElementById('po--restore-backup');
  uploadInput.addEventListener('change', (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const json = JSON.parse(e.target.result); // Validate JSON
        textarea.value = JSON.stringify(json, null, 2);
        showNotification('Backup loaded into the editor.');
      } catch (err) {
        showNotification('Invalid JSON file.', 'error');
      }
    };
    reader.onerror = () => {
      showNotification('Could not read the selected backup file.', 'error');
    };
    reader.readAsText(file);
  });

});
