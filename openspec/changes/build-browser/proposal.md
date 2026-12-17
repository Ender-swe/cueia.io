# Cueia browser tasks with BrowserOS

## Why

An owner who asks Cueia to apply for a job needs to see the application, sign in privately and hand the same page back to the agent. A later task should reuse that person's signed-in profile while leaving earlier results intact.

## What Changes

- Run BrowserOS Neo on a dedicated pool, initially one browser server. Keep one persistent profile per owner in each deployment. Give each task run a separate session and queue competing work for the same profile. Stop idle containers independently of the owner's computer.
- Let Cueia choose browser tools from chat and drive the active page through a private MCP connection. Retain public destination checks, bounded reads, screenshots and immutable observations for chat, tasks and watches.
- Open a live noVNC view beside the originating conversation on the homepage. Support resize, expand, dismiss and **View browser**. Closing the viewer leaves delegated work running.
- Give the owner exclusive control on request or when the agent needs help. Suspend agent input and observations until **Return to agent**. Recover the wait after disconnects and inspect the current page before continuing.
- Transfer an authorized resume from Files by immutable version. Import validated PDF downloads once, report incomplete transfers, and keep profiles and temporary files private. Leave final submission on unfamiliar sites to the owner and verify the outcome before claiming success.

### Acceptance with BrowserOS Neo

1. Ask Cueia to apply on a fictional careers site. Watch the agent fill the form, sign in through **Take control**, close the client and reconnect. Correct an answer, return control and verify the agent continues from the edited page with the chosen resume. Submit manually and reopen the saved confirmation in chat.
2. Queue a second browser task during takeover. Verify it cannot see or drive the first session. Run an unrelated task, then finish the first application. Restart the browser server with its storage and verify the next task sees the saved preference and a fresh tab. A second owner has an independent profile.
3. Read page A, navigate to B and download a PDF. Check the saved A card, concurrent imports, a later same-name download with different bytes and recovery of an interrupted transfer. Compare the Files previews to the originals.
4. Block a private redirect, renew expired viewer access without navigating, revoke one viewing session and disable the pool. Verify visible failures, no unauthorized access and no invented page evidence.

## Capabilities

### New Capabilities

- `browser-sessions` covers profile ownership, scheduling, private BrowserOS operations, observations and recovery.
- `browser-control` covers contextual viewing, exclusive input, assistance and return to the agent.
- `browser-transfers` covers authorized uploads, download validation and durable publication.

### Modified Capabilities

## Impact

Implements [issue #3](https://github.com/Ender-swe/cueia.io/issues/3). Extends the Go API and task worker, PostgreSQL, OpenAPI and generated types, the Bun service in `apps/browser-worker`, the dashboard and deployment packaging. Playwright remains the dashboard test driver. BrowserOS supplies the production browser.

Depends on [workspace files](../archive/2026-11-22-bootstrap/design.md#publish-bytes-before-committing-their-database-references), [durable task recovery](../model-task-recovery/proposal.md), the [agent runtime](../build-agent-runtime/proposal.md), [clients](../build-clients/proposal.md) and the [review ledger](../build-connectors/proposal.md#review-ledger-and-receipts) for reviewed writes. The [computer](../build-computer/proposal.md) and browser share the file service and run independently.
