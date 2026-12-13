# ChatQA Intelligence — UI Overview

This document records the visible product screens represented in the UI references and provides a consistent location/naming convention for repository screenshots.

## Screens

### 1. Sign in
- Brand panel with ChatQA Intelligence identity and product value statement.
- Email and password fields, password visibility control, and Sign in action.
- Link to account creation.

Suggested asset: `docs/screenshots/sign-in.png`

### 2. Create account
- Full name, email, and password fields.
- Create account action and return-to-sign-in link.
- Account responsibility/privacy note.

Suggested asset: `docs/screenshots/register.png`

### 3. Workspace / new conversation
- Navigation sidebar with New conversation, conversation search, and recent conversation list.
- Settings and sign-out actions, plus account identity.
- Main workspace welcome state, suggested prompts, and configured provider/model indicator.

Suggested asset: `docs/screenshots/workspace.png`

### 4. Conversation view
- Breadcrumb/title and provider/model metadata.
- User and assistant message bubbles.
- Message composer with send action and keyboard guidance.

Suggested asset: `docs/screenshots/conversation.png`

### 5. Settings
- Profile information and save action.
- Password/security update form.
- Light, dark, and system appearance choices.
- Account metadata.

Suggested asset: `docs/screenshots/settings.png`

## Adding the actual image files

Place the original screenshot files in this directory using the suggested names above. Keep images unaltered where possible, and ensure any test email addresses or personal data are intentionally safe to publish. Once the image assets are present, add Markdown image embeds to this page, for example:

```markdown
![ChatQA sign-in](screenshots/sign-in.png)
```

**Repository integration note:** this commit documents the supplied UI references and establishes the image asset convention. The GitHub text-file operation cannot upload the binary screenshot attachments themselves; the actual PNG/JPG files still need to be added to `docs/screenshots/` (via a local git commit/push or an image-capable upload path).
