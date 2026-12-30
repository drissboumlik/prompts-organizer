# Prompts Organizer

A Chrome extension designed to organize chats into folders on ChatGPT, Claude, DeepSeek, Gemini, Mistral, Perplexity, and Copilot.



## 🧠 Overview

The organizer enhances your AI chat experience by providing:

- **Folder Management**: Create, rename, update (including folder color), and delete folders to categorize your prompts.
- **Prompt Organization**: Add, move, remove, and organize prompts within folders. Each chat belongs to one folder at a time; existing duplicates are kept in the earliest ordered folder.



## 🚀 Features

- **Folder Operations**:
  - Create new folders with custom names and colors.
  - Create a folder directly from the folder picker when adding a prompt.
  - Rename and update folder details including color.
  - Delete folders you no longer need.
- **Prompt Management**:
  - Add a chat to one folder; choosing another folder moves it.
  - Drag chats between folders and drag folder headers to change their order.
  - Delete prompts from folders.
  - Organize prompts efficiently.
- **Trash**: Deleted folders and chats are moved to a trash instead of being lost. View, restore, or permanently delete them from the options page; restoring a chat recreates its original folder if needed.
- **Bulk organization**: Select chats in the folder panel, then use the bulk-action dialog to move or remove them together.
- **Search and filter**: Find organized chats by title or folder, and filter results by AI platform.
- **Backup and restore**: Validate folder data before saving or exporting; restore by replacing or merging with existing data, with duplicate warnings. Backups include the trash, and the options page live-syncs with changes made in the folder panel.
- **Multi-platform support**: Organize ChatGPT, Claude, DeepSeek, Gemini, Mistral, Perplexity, and Copilot chats in the same folders.

Platform-specific URL, DOM, and styling logic lives in `src/content/platforms/`. Each
platform's CSS is loaded alongside the shared `src/content/styles/styles.css`. To add
another service, create an adapter and stylesheet there, then register both in the manifest.



## 🛠️ Installation

### 🔧 Manual Installation

1. Clone this repository:

   ```bash
   git clone https://github.com/drissboumlik/prompts-organizer.git
   ```
2. Open Chrome and navigate to chrome://extensions/.
3. Enable Developer mode (toggle switch on the top-right).
4. Click Load unpacked and select the cloned repository folder.


## 📸 Screenshots

### Creating folders

<img src="assets/images/panel-hidden.png" width="600" />
<img src="assets/images/panel-shown.png" width="600" />
<img src="assets/images/create-folder-form.png" width="600" />
<img src="assets/images/fill-form.png" width="600" />
<img src="assets/images/preview-created-folder.png" width="600" />

---

### Add prompts to folders from the chats sidebar

<img src="assets/images/show-btn-on-chats-sidebar.png" width="600" />
<img src="assets/images/folder-selected.png" width="600" />
<img src="assets/images/chat-added-to-folder.png" width="600" />

---

### Add current prompt to folders

<img src="assets/images/btn-add-on-current-chat.png" width="600" />

---

### Add prompts from ChatGPT, Claude, DeepSeek, Gemini, Mistral, Perplexity, and Copilot

<img src="assets/images/add-gpt-prompt.png" width="600" />
<img src="assets/images/add-claude-prompt.png" width="600" />
<img src="assets/images/add-deepseek-prompt.png" width="600" />
<img src="assets/images/add-gemini-prompt.png" width="600" />

### Added prompts get background of containing folder

<img src="assets/images/chat-bg-same-as-folder.png" width="600" />

### Searching prompts

<img src="assets/images/click-search-btn.png" width="600" />
<img src="assets/images/search-modal.png" width="600" />

### Moving/Removing chats to/from folders

<img src="assets/images/click-select-btn.png" width="600" />
<img src="assets/images/select-chats.png" width="600" />
<img src="assets/images/organize-selected-chats.png" width="600" />


## 🤝 Contributing
Feel free to open issues or submit pull requests. Contributions are welcome!
