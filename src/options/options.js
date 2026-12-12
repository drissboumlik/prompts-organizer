document.addEventListener('DOMContentLoaded', () => {
  const textarea = document.getElementById('po--folders');
  const notifications = document.getElementById('po--notifications');
  const restoreOptions = document.getElementById('po--restore-options');
  const restoreSummary = document.getElementById('po--restore-summary');
  const restoreWarnings = document.getElementById('po--restore-warnings');
  const saveButton = document.getElementById('po--save-button');
  const notificationDuration = 10000;
  const defaultFolderColor = '#262626';
  const { PANEL_SHORTCUT_KEY, DEFAULT_PANEL_SHORTCUT } = globalThis.PromptOrganizerConstants;
  const shortcutInput = document.getElementById('po--shortcut-input');
  const shortcutResetButton = document.getElementById('po--shortcut-reset');
  let restoreMode = 'replace';
  let isRestoreLoaded = false;

  const getEventCombo = event => {
    const parts = [];
    if (event.ctrlKey) parts.push('Ctrl');
    if (event.altKey) parts.push('Alt');
    if (event.shiftKey) parts.push('Shift');
    if (event.metaKey) parts.push('Meta');
    parts.push(event.key === ' ' ? 'Space'
      : event.key.length === 1 ? event.key.toUpperCase() : event.key);
    return parts.join('+');
  };
  const hasModifier = event => event.ctrlKey || event.altKey || event.shiftKey || event.metaKey;
  const isModifierOnly = key => ['Control', 'Alt', 'Shift', 'Meta'].includes(key);

  const showNotification = (message, type = 'success') => {
    const notification = document.createElement('div');
    notification.className = `po--notification po--notification-${type}`;
    notification.setAttribute('role', type === 'error' ? 'alert' : 'status');

    const indicator = document.createElement('span');
    indicator.className = 'po--notification-indicator';
    indicator.setAttribute('aria-hidden', 'true');
    indicator.textContent = type === 'success' ? '\u2713' : '!';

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

  const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

  const getConversationKey = link => {
    try {
      const url = new URL(link);
      url.hash = '';
      url.search = '';
      url.pathname = url.pathname.replace(/\/+$/, '') || '/';
      return url.href;
    } catch {
      return link;
    }
  };

  const validateFolderData = value => {
    const errors = [];
    const duplicateFolderNames = new Set();
    let duplicatePrompts = 0;
    const savedChatKeys = new Set();

    if (!isRecord(value)) {
      return { errors: ['The JSON root must be an object.'], warnings: [], data: null };
    }
    if (value.hidden !== undefined && typeof value.hidden !== 'boolean') {
      errors.push('"hidden" must be true or false.');
    }
    if (!Array.isArray(value.folders)) {
      return { errors: [...errors, '"folders" must be an array.'], warnings: [], data: null };
    }

    const folderNames = new Set();
    const folders = value.folders.map((folder, folderIndex) => {
      const label = `Folder ${folderIndex + 1}`;
      if (!isRecord(folder)) {
        errors.push(`${label} must be an object.`);
        return null;
      }

      if (typeof folder.folderName !== 'string' || !folder.folderName.trim()) {
        errors.push(`${label} needs a non-empty "folderName".`);
      } else {
        if (folder.folderName.trim().length < 3 || folder.folderName.trim().length > 50) {
          errors.push(`${label} name must be between 3 and 50 characters.`);
        }
        if (folderNames.has(folder.folderName)) duplicateFolderNames.add(folder.folderName);
        folderNames.add(folder.folderName);
      }
      if (folder.color !== undefined
        && (typeof folder.color !== 'string' || !/^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(folder.color))) {
        errors.push(`${label} "color" must be a 3- or 6-digit hex color.`);
      }
      if (folder.hidden !== undefined && typeof folder.hidden !== 'boolean') {
        errors.push(`${label} "hidden" must be true or false.`);
      }
      if (folder.order !== undefined
        && (!Number.isInteger(folder.order) || folder.order < 0)) {
        errors.push(`${label} "order" must be a non-negative integer.`);
      }
      if (!Array.isArray(folder.prompts)) {
        errors.push(`${label} "prompts" must be an array.`);
        return null;
      }

      const prompts = folder.prompts.map((prompt, promptIndex) => {
        const promptLabel = `${label}, chat ${promptIndex + 1}`;
        if (!isRecord(prompt)) {
          errors.push(`${promptLabel} must be an object.`);
          return null;
        }
        if (typeof prompt.name !== 'string') {
          errors.push(`${promptLabel} needs a string "name".`);
        }
        let duplicateChat = false;
        if (typeof prompt.link !== 'string' || !prompt.link.trim()) {
          errors.push(`${promptLabel} needs a non-empty "link".`);
        } else {
          try {
            const url = new URL(prompt.link);
            if (url.protocol !== 'http:' && url.protocol !== 'https:') {
              errors.push(`${promptLabel} link must use HTTP or HTTPS.`);
            }
          } catch {
            errors.push(`${promptLabel} link must be a valid absolute URL.`);
          }
          const key = getConversationKey(prompt.link);
          duplicateChat = savedChatKeys.has(key);
          if (duplicateChat) {
            duplicatePrompts += 1;
          } else {
            savedChatKeys.add(key);
          }
        }
        if (prompt.platform !== undefined
          && (typeof prompt.platform !== 'string' || !prompt.platform.trim())) {
          errors.push(`${promptLabel} "platform" must be a non-empty string when provided.`);
        }
        return duplicateChat ? null : prompt;
      });

      return {
        ...folder,
        color: folder.color || defaultFolderColor,
        hidden: Boolean(folder.hidden),
        prompts,
        order: Number.isInteger(folder.order) && folder.order >= 0 ? folder.order : folderIndex,
      };
    });

    const warnings = [];
    if (duplicateFolderNames.size) {
      warnings.push(`${duplicateFolderNames.size} duplicate folder name(s); merge will combine matching folders.`);
    }
    if (duplicatePrompts) {
      warnings.push(`${duplicatePrompts} duplicate chat entry/entries were skipped; each chat can be in only one folder.`);
    }

    return {
      errors,
      warnings,
      data: errors.length ? null : {
        ...value,
        hidden: Boolean(value.hidden),
        folders: folders.filter(Boolean).map(folder => ({
          ...folder,
          prompts: folder.prompts.filter(Boolean),
        })),
      },
    };
  };

  const formatWarnings = warnings => warnings.length
    ? `Warnings: ${warnings.join(' ')}`
    : 'No duplicate folders or chats detected.';

  const getValidationError = errors => {
    const visibleErrors = errors.slice(0, 4);
    const remaining = errors.length - visibleErrors.length;
    return `${visibleErrors.join(' ')}${remaining > 0 ? ` And ${remaining} more issue(s).` : ''}`;
  };

  const parseAndValidate = text => {
    let value;
    try {
      value = JSON.parse(text);
    } catch {
      return { errors: ['Invalid JSON. Please check your input.'], warnings: [], data: null };
    }
    return validateFolderData(value);
  };

  const setSaveButtonLabel = () => {
    saveButton.querySelector('span').textContent = isRestoreLoaded
      ? restoreMode === 'merge' ? 'Merge with saved folders' : 'Replace saved folders'
      : 'Save changes';
  };

  const mergeFolderData = (existing, incoming) => {
    const merged = {
      ...existing,
      hidden: existing.hidden,
      folders: existing.folders.map(folder => ({
        ...folder,
        prompts: [...folder.prompts],
      })),
    };
    let duplicatesSkipped = 0;
    const promptKeys = new Set(merged.folders.flatMap(folder =>
      folder.prompts.map(prompt => getConversationKey(prompt.link))
    ));

    incoming.folders.forEach(importedFolder => {
      let target = merged.folders.find(folder => folder.folderName === importedFolder.folderName);
      if (!target) {
        target = { ...importedFolder, prompts: [] };
        merged.folders.push(target);
      }

      importedFolder.prompts.forEach(prompt => {
        const key = getConversationKey(prompt.link);
        if (promptKeys.has(key)) {
          duplicatesSkipped += 1;
          return;
        }
        target.prompts.push(prompt);
        promptKeys.add(key);
      });
    });

    merged.folders = merged.folders.map((folder, order) => ({ ...folder, order }));
    return { data: merged, duplicatesSkipped };
  };

  const loadStoredFolders = () => new Promise((resolve, reject) => {
    chrome.storage.local.get('folders', result => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve(result.folders ?? { hidden: true, folders: [] });
    });
  });

  const saveStoredFolders = folders => new Promise((resolve, reject) => {
    chrome.storage.local.set({ folders }, () => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve();
    });
  });

  // Load from storage
  chrome.storage.local.get('folders', result => {
    if (chrome.runtime.lastError) {
      showNotification('Could not load folders from this browser.', 'error');
      return;
    }
    const folders = result.folders || { hidden: true, folders: [] };
    textarea.value = JSON.stringify(folders, null, 2);
  });

  // Save to storage
  saveButton.addEventListener('click', () => {
    const validation = parseAndValidate(textarea.value);
    if (validation.errors.length) {
      showNotification(getValidationError(validation.errors), 'error');
      return;
    }

    const save = async () => {
      const appliedMode = isRestoreLoaded ? restoreMode : 'replace';
      let foldersToSave = validation.data;
      let duplicatesSkipped = 0;

      if (appliedMode === 'merge') {
        const existingValidation = validateFolderData(await loadStoredFolders());
        if (existingValidation.errors.length) {
          throw new Error(`Saved folder data is invalid: ${getValidationError(existingValidation.errors)}`);
        }
        const result = mergeFolderData(existingValidation.data, validation.data);
        foldersToSave = result.data;
        duplicatesSkipped = result.duplicatesSkipped;
      }

      await saveStoredFolders(foldersToSave);
      textarea.value = JSON.stringify(foldersToSave, null, 2);
      isRestoreLoaded = false;
      restoreOptions.hidden = true;
      setSaveButtonLabel();

      const warning = validation.warnings.length
        ? ` ${formatWarnings(validation.warnings)}`
        : '';
      const mergeSummary = appliedMode === 'merge' && duplicatesSkipped
        ? ` ${duplicatesSkipped} duplicate chat(s) were skipped.`
        : '';
      showNotification(
        `${appliedMode === 'merge' ? 'Folders merged' : 'Folders saved'} successfully.${mergeSummary}${warning}`,
        warning || mergeSummary ? 'warning' : 'success'
      );
    };

    save().catch(error => {
      showNotification(error.message || 'Could not save folders. Please try again.', 'error');
    });
  });
  
  const downloadButton = document.getElementById('po--backup-button');
  downloadButton.addEventListener('click', () => {
    const validation = parseAndValidate(textarea.value);
    if (validation.errors.length) {
      showNotification(getValidationError(validation.errors), 'error');
      return;
    }

    const blob = new Blob([JSON.stringify(validation.data, null, 2)], { type: 'application/json' });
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
    const warning = validation.warnings.length
      ? ` ${formatWarnings(validation.warnings)}`
      : '';
    showNotification(`Backup downloaded successfully.${warning}`, warning ? 'warning' : 'success');
  });

  const uploadInput = document.getElementById('po--restore-backup');
  uploadInput.addEventListener('change', (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const validation = parseAndValidate(reader.result);
      if (validation.errors.length) {
        showNotification(getValidationError(validation.errors), 'error');
        uploadInput.value = '';
        return;
      }

      textarea.value = JSON.stringify(validation.data, null, 2);
      restoreMode = 'replace';
      isRestoreLoaded = true;
      restoreSummary.textContent =
        `Backup contains ${validation.data.folders.length} folder(s) and ${validation.data.folders.reduce((count, folder) => count + folder.prompts.length, 0)} chat(s). Choose how to apply it, then save.`;
      restoreWarnings.textContent = formatWarnings(validation.warnings);
      restoreWarnings.classList.toggle('po--restore-warning', validation.warnings.length > 0);
      restoreOptions.hidden = false;
      restoreOptions.querySelector('input[value="replace"]').checked = true;
      setSaveButtonLabel();
      showNotification('Valid backup loaded. Choose replace or merge, then save.');
      uploadInput.value = '';
    };
    reader.onerror = () => {
      showNotification('Could not read the selected backup file.', 'error');
      uploadInput.value = '';
    };
    reader.readAsText(file);
  });

  // Load the panel toggle shortcut
  chrome.storage.local.get(PANEL_SHORTCUT_KEY, result => {
    const stored = result?.[PANEL_SHORTCUT_KEY];
    shortcutInput.value = typeof stored === 'string' && stored.trim()
      ? stored.trim()
      : DEFAULT_PANEL_SHORTCUT;
  });

  // Record a new shortcut: focus the field and press the desired keys
  shortcutInput.addEventListener('keydown', event => {
    event.preventDefault();
    if (isModifierOnly(event.key)) return;
    if (!hasModifier(event)) {
      showNotification('Include at least one modifier (Ctrl, Alt, Shift, or Meta).', 'error');
      return;
    }
    const combo = getEventCombo(event);
    shortcutInput.value = combo;
    chrome.storage.local.set({ [PANEL_SHORTCUT_KEY]: combo });
    showNotification(`Shortcut set to ${combo}.`);
  });

  shortcutResetButton.addEventListener('click', () => {
    shortcutInput.value = DEFAULT_PANEL_SHORTCUT;
    chrome.storage.local.set({ [PANEL_SHORTCUT_KEY]: DEFAULT_PANEL_SHORTCUT });
    showNotification(`Shortcut reset to ${DEFAULT_PANEL_SHORTCUT}.`);
  });

  restoreOptions.querySelectorAll('input[name="po--restore-mode"]').forEach(input => {
    input.addEventListener('change', () => {
      restoreMode = input.value;
      setSaveButtonLabel();
    });
  });
});
