English | [简体中文](README.zh.md)

# Rules

A DeepSeek Harness plugin that lets you create and manage rules in Markdown and have the assistant follow them in chat.

## Features

- A **Rules** entry in DSH Settings (the gear at the bottom of the sidebar).
- **One page for all rules**: write every rule in a single Markdown document and save them all at once.
- Each rule is a `##` heading followed by its Markdown body; blank lines separate rules.
- Rules are rendered in a live Markdown preview before saving.
- Enabled rules are added to the assistant's instructions at every prompt assembly, for every session and subagent.
- Changes are saved to the profile configuration and take effect immediately; no restart is needed.

## Usage

Open **Settings → Rules**. Edit the whole document in the **Markdown source** tab, for example:

```markdown
## Python 使用规范
- Use the system Python directly; do not create virtual environments.
- Install packages with pip from the Tsinghua mirror.

## Backup before edits
- Back up an existing file before modifying it in workspace mode.
```

Switch to **Markdown preview** to check the rendered result, then click **Save all**. Rules appear in the assistant's instructions in document order.

If a rule's `##` heading is unchanged, its id and enabled state are preserved across saves. New rules are enabled by default. To disable a rule, remove its section from the document (a disabled rule can be re-enabled by restoring its section with the same heading before saving again).

Markdown supported by the preview: headings, bullet and numbered lists, blockquotes, fenced code blocks, bold, italic, inline code, and links.

## Storage

Rules are kept in this plugin's volatile configuration field (`rulesJson`) in the active profile patch. Because the field is volatile, writes apply in place without restarting the plugin. No data leaves the machine.

## Limitations

- Rules are global to the profile: they apply to every workspace and session, not just the current one.
- Rules are guidance and do not override system, developer, or direct user instructions.
- The editor provides a compact Markdown subset; it is not a full WYSIWYG editor.
- Bulk editing uses `##` headings as rule boundaries; headings at other levels are plain Markdown content.
