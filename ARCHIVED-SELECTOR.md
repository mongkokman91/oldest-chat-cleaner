# Archived Chat Selector (beta 0.2.0)

A standalone **browser userscript**, not an AI task. Adds multi-select checkboxes and **Select all loaded** to ChatGPT's web archive. Review titles, type the displayed confirmation phrase once, then it processes that exact batch through the site's own controls. Stop is available during a run.

[Install script](https://raw.githubusercontent.com/mongkokman91/oldest-chat-cleaner/main/archived-chat-selector.user.js)

## Install and use

1. Install a trusted userscript manager from your browser's official extension marketplace (for example Violentmonkey where supported, or Tampermonkey). Follow its instructions to enable userscripts in your browser.
2. Open the install link and review/approve the script in the manager.
3. Open [ChatGPT archived chats](https://chatgpt.com/settings/archived-chats) in that browser, signed into the intended account/workspace.
4. For Dot cleanup, leave **Only show verified stale Dot chats** on (default) and paste a privately reviewed JSON candidate list (format below). A missing or ambiguous fact keeps the chat out of the deletion batch. For general archive cleanup, explicitly uncheck that mode, then select individual conversations or **Select all loaded**. Deselect anything to keep.
5. Click **Review deletion**. Check every title, then type `DELETE N` with the displayed count and click **Delete reviewed batch**.

Deletion is permanent. Keep or export anything important first. A request already submitted may still complete after Stop.

## Candidate list for conservative Dot cleanup

Use explicit review evidence before adding a record. Confirm it was created by Dot, the work is closed or superseded, no open commitments or automation depend on it, the chat is not pinned or in an active project, and any unique files, trackers or decisions are retained elsewhere. Verify that the chat is not a scheduled task’s results destination before archiving or deleting it. Unknown facts must not be marked safe. Keep the review list private. The script cannot infer those facts from the archive UI.

```json
[
  {
    "url": "https://chatgpt.com/c/11111111-1111-1111-1111-111111111111",
    "createdByDot": true,
    "status": "closed",
    "hasOpenWork": false,
    "hasUniqueContent": false,
    "hasScheduledTask": false,
    "protected": false,
    "lastActivity": "2026-08-01",
    "archivedOn": "2026-09-08"
  }
]
```

A candidate needs at least 90 days since last activity and 14 days since it was archived. Only exact, loaded, deletable links qualify; no titles or browser history guesses. Changing the list clears any selection and prior confirmation. All real deletes still require the exact-batch review and typed confirmation. Date and archive rules use UTC calendar days.

## Exactly what is and is not supported

- **Supported:** English-language ChatGPT website archive rows with a conversation link and the site's visible `Delete archived chat …` button.
- **Not supported:** native ChatGPT desktop-only chats, native mobile apps, cloud-task rows that expose no Delete button, projects, or non-archived history.
- **Select all loaded is not select the whole account.** ChatGPT loads more archive entries while scrolling. The script deliberately does not guess an account-wide count, crawl private APIs, or silently include newly loaded entries. Scroll to load additional rows, then select/review a new batch. If the site virtualizes rows out of the document, they are no longer eligible in the current batch.
- If the site changes a row, dialog, language, or page state, the script stops rather than trying an alternate destructive action. It matches exact titles and conversation links.
- Only a matching native confirmation can be submitted. If an optional file deletion choice is selected or ambiguous, the script stops without submitting; it does not toggle the choice for you. The script waits for native dialog dismissal and disappearance of the conversation link. An uncertain result is **not retried** automatically. Refresh the archive and inspect the result before starting again.
- An error or count of zero is not proof your archive is empty. Unsupported or unloaded entries may remain.
- No AI, API key, special ChatGPT plan, or separate server is needed for the script itself.

## Across devices

Install the same GitHub script on each supported browser/device. `@updateURL` and `@downloadURL` point here, so the userscript manager can fetch a newer version when it checks for updates. Update timing and approval settings belong to the manager; this is not instant push synchronization. Each published update must bump `@version`.

The script does not sync private titles, credentials, selections, or deletion queues to GitHub or between devices. ChatGPT handles its own online account data synchronization. A deletion in the online account is not a local-only deletion. Native local chats remain device-specific and outside this script.

## Privacy and safeguards

No network requests, token access, browser storage, analytics, remote dependencies, or telemetry in the runtime script. It reads rendered archive rows and clicks only their existing UI controls after the user reviews an exact batch. Titles are rendered as text, not HTML. Selections start empty, are never restored after reload, and are cleared when the archive route changes. New rows are never automatically selected.

This is separate from `oldest-chat-cleaner.user.js`; that older tool is unchanged and uses undocumented endpoints. Do not run simultaneous cleanup operations with both tools.

## Verification, November 12, 2026

- JavaScript syntax check passed.
- Ten synthetic DOM tests passed: selection, deselection, cancel, typed-count check, exact batch, newly loaded exclusion, stop, stale title, navigation, missing/duplicate IDs, uncertain-result no-retry, text-only titles, and absence of runtime network/storage access (some combined into test groups).
- Tests use invented conversations in an isolated DOM fixture, with no real account access or real deletions.
- The row labels/link shape and irreversible confirmation text were observed in the live website. The exact dialog-role compatibility and full end-to-end live behavior remain unverified.
- A Chromium visual test could not run in the build environment because browser sockets were disallowed. No installation or live deletion test was performed for this release.

Treat this as a conservative beta, not a fully live-validated replacement for the native archive manager.

To run synthetic tests: `npm ci && npm test` (Node 22.13+). Tests do not contact ChatGPT. Runtime script has no package dependency; jsdom is a development-test dependency only.
