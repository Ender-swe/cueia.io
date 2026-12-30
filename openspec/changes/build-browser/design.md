# BrowserOS sessions in Cueia

## Context

[Issue #3](https://github.com/Ender-swe/cueia.io/issues/3) connects a request in chat to a browser the owner can watch and control. In the [application example](proposal.md), an agent fills the form, the owner signs in, and the agent continues on the page the owner leaves open. Three lifetimes matter. The profile survives tasks, a session belongs to one piece of work, and a viewer lasts only while a client is connected.

Bootstrap assigns [one workspace per owner per deployment](../../specs/workspace-storage/spec.md). The [Bun browser workspace](../../../apps/browser-worker/package.json) currently hosts dashboard journeys. The [task scheduler](../model-task-recovery/design.md) provides versioned runs, leases, input waits and immutable outcomes. The browser change adds a handler and uses those contracts.

## Goals / Non-Goals

**Goals**

- Let Cueia choose browser tools and expose the same running browser on the homepage.
- Keep the owner's profile private, serialize competing tasks and allow independent users to work concurrently.
- Make takeover, return, cancellation and recovery safe even when a worker or client disappears.
- Preserve the original page observations and file versions used in a decision.

**Non-goals**

A permanent Browser destination, an always-running desktop, concurrent agents driving one profile, automated credential entry and arbitrary website submission are outside this release. Browser tasks can prepare an application. On unfamiliar sites the person performs the final action.

## Decisions

### Separate the browser pool from the computer

```text
+--------------------------- Cueia homepage -------------------------+
| Main chat and task events      | Live browser and handoff controls |
+----------------+---------------+------------------+----------------+
                 | HTTPS                            | HTTPS / WSS
+----------------+----------------------------------+----------------+
| Go API and task worker                                             |
| Auth, scheduling, browser service, viewer gateway, workspace files |
+------+-----------------------+----------------------+--------------+
       |                       |                      |
  PostgreSQL             Private requests       Workspace provider
  runs, sessions,              |                 immutable PDFs
  grants, evidence             |
                 +-------------+------------------------------+
                 | Dedicated browser host                     |
                 | Bun worker, container manager, input gate  |
                 +---------------+-------------------+--------+
                                 | MCP               | noVNC
                         +-------+-------------------+-------+
                         | One isolated BrowserOS Neo        |
                         | Owner profile and session staging |
                         +-----------------------------------+
```

Start with one host. Add hosts behind the same worker contract. The Go browser service selects a configured host and reserves a session UUID before dispatch. Its Bun worker in `apps/browser-worker` controls the local browser through a restricted launcher. Package the worker as a root Dockerfile target and deploy a digest-pinned Neo image alongside it. Keep Playwright for exercising the real dashboard. Running Neo in each workspace VM would couple every page read to the computer's power state and filesystem privileges.

The [upstream Docker contract](https://github.com/browseros-ai/browseros/blob/8bf025a12172706c4b48cf20c1e71696359adccd/packages/browseros/docker/neo/README.md) describes MCP at `9010/mcp`, a noVNC viewer on port 6080 and a persistent profile under `/data/profile`. Both ports grant powerful access without user authentication. Bind them inside the isolated instance. Permit only the local worker to reach them. Authenticate encrypted server-to-worker requests with a server-held bearer. Keep runtime credentials, container management sockets and Cueia's workspace disk outside Neo. Probe worker liveness separately from instance readiness. Mark a session active only when MCP and the viewer reach the same instance.

### Reserve the profile and queue competing work

Use the authenticated workspace ID as the profile key. Separate sample and live deployment storage even for the same Clerk subject. Keep the encrypted volume pinned to its host. Limit each host to three active containers and 20 saved profiles initially. Place new profiles under a capacity lock. A full host retains its existing profiles. Report capacity exhaustion when no host can accommodate a new profile. Limit CPU, memory, processes and scratch space per instance.

1. The runtime delegates multi-step work before opening a browser. Use the task's conversation, task ID and run number. A short read may use a turn-scoped session and cancels with that turn. A scheduled watch uses its task identity. Never take profile or host identity from the model.
2. Reserve the session idempotently for the run or turn. Order eligible sessions by creation time and ID. Keep a queued browser run out of the scheduler's claim set until the profile and host have capacity. Check this condition before claim and on recovery. Release an existing attempt at a safe checkpoint when it first encounters contention. Preserve retry counts. Continue polling other work.
3. Lock the profile and admit one session. Advance its generation on each launch. The host checks this generation and exclusively locks the volume for the process lifetime. Reconcile stale launches against the running container before retrying. If the old host is unreachable, mark the session unreachable and wait for fencing or recovery. Never mount a second writer or silently substitute an empty profile.
4. Start with a clean tab set. Keep site preferences and cookies subject to site expiry. Bind Neo's current MCP session and permitted tabs to the Cueia session and generation. Clear previous tabs, downloads in progress and private scratch between jobs. Profile sharing deliberately preserves site identity across tasks. Prior tabs and tool history are outside a new task's scope.
5. Completion, cancellation, expiry or explicit close revokes grants and stops the container. Close the session and admit the next job only after confirming shutdown. After 30 minutes without deliberate input or agent activity, stop the idle instance, even if someone is passively watching. Keep an outstanding human wait in the task. Release the profile so other work can run. Reopening queues a new instance for the same waiting session and requires the owner to verify the page before returning control. Explain that an unsaved form may have been lost.

Use the owner's current validated address on explicit reopen. A viewer refresh never triggers a navigation. Old cards open their saved observations. A new visit from history gets its own session.

### Keep the agent in Cueia

The [runtime](../build-agent-runtime/proposal.md) chooses a small set of typed operations for opening, navigating, inspecting, capturing a screenshot, interacting with fields and links, transferring a file and closing. The Bun adapter maps those operations to capabilities verified against the pinned Neo image. Never forward arbitrary MCP calls, executable scripts, local paths, credentials or settings. Cueia handles requests for help. Treat page content as evidence, never as authority to attach a file, change the task or approve a write.

Serialize each navigation and read against the same permitted tab. Check the final document identity before publishing. Return its sanitized final URL, title, observed time, up to 100,000 characters of visible text and an explicit truncation flag. Honor upstream output limits and fetch bounded additional output when available. Exclude secrets and sensitive fields. Persist a bounded excerpt, call and source references before emitting a result. Historical cards and watches use this immutable record. A failed or blocked read produces a visible failure and no observation.

Enforce public HTTP(S) destinations on ports 80 and 443 at both the operation boundary and an isolated outbound proxy. Validate all DNS answers, reject mixed or non-public sets and connect to an approved address while retaining TLS hostname verification. Apply the same policy to redirects, subresources, popups, owner navigation and downloads. Deny direct network bypass, host services, metadata endpoints and access from web content to the local management ports. Use a 20-second navigation deadline and 64 KiB control request limit. Stream file bytes separately.

### Put the live browser in the current chat

```text
+-------+-----------+----------------------------+--------------------------------+
|       | Chats     | Main chat                  | Browser          [Expand] [x]  |
| Chat  | > Main    |                            +--------------------------------+
| Find  |   Travel  | You                        | careers.example                |
| Files |           | Apply for the design role. |                                |
| Ideas |           |                            | Product designer               |
| Tasks |           | Cueia                      |                                |
|       |           | Please sign in, then       | Email                          |
|       |           | return control to me.      | [alex@example.com            ] |
|       |           |                            |                                |
|       |           | [View browser]             | [Continue]                     |
|       |           |                            +--------------------------------+
|       |           | [Message Cueia...        ] | You have control               |
|       |           |                            | [Return to agent]              |
+-------+-----------+----------------------------+--------------------------------+
```

Reuse the [chat shell](../../../apps/dashboard/app/pages/chat/index.tsx), [resizable sidebar](../../../apps/dashboard/app/components/resizable-sidebar/index.tsx) and [design rules](../../../DESIGN.md). On the first active event for the selected conversation, temporarily replace the right Tasks pane. Remember its previous visibility and size. Show a task link for background work. Repeated events cannot steal focus or override dismissal. Switching conversations detaches the old stream. **View browser** resolves the selected session through its conversation. Expand, collapse and close preserve the draft, scroll position and keyboard focus. Restore Tasks on close or finish. At 601–760 px show only one side pane. At 600 px and below use the space beside the rail with an accessible way back to chat.

Render the remote display through a noVNC client inside Cueia. Opening a new site in an iframe would create a different browsing context. Show the actual site, connection state and current controller outside the remote pixels. Stop streaming when hidden. On reconnect obtain fresh viewer access without refreshing the page. Preserve ordinary unsent client text in memory on failure and let the owner decide whether to resend. Never cache password input or replay keystrokes.

### Enforce one controller at a time

The server owns the control state. A read-only flag in the dashboard alone would still allow input from a modified client. Use a protocol-aware gateway that terminates the viewer connection and permits only display negotiation and frame requests for spectators. Disable clipboard and file channels. Permit scaled pointer, keyboard, text and scroll input only from the current controlling connection. Block extra viewers during private interaction. Fail closed if the gateway cannot enforce these distinctions.

| State             | What the owner sees                | Allowed operations                                                                            |
| ----------------- | ---------------------------------- | --------------------------------------------------------------------------------------------- |
| Agent             | Agent working · Take control       | Agent tools under the current lease or live turn. Viewer observes only.                       |
| Changing control  | Pausing agent or returning control | Neither side starts new input. Drain outstanding operations.                                  |
| Waiting for owner | Help request · Take control        | Agent is suspended. The owner can claim the session.                                          |
| Owner             | You have control · Return to agent | One authorized viewer can interact. No agent reads, screenshots, model observations or input. |

1. **Take control** and agent requests for help both close admission to new agent calls. Check the expected run, version and browser control revision. Lock the task and run in scheduler order, then the browser session. Save the latest committed checkpoint, pending handoff request and suspension together. End the attempt and release its slot. Advance the control revision to reject late commands, frames and results. For a direct read, atomically create the waiting task and attach the existing session to its first run if the turn is still live. Preserve the originating turn for retries. If cancellation won, reject takeover without creating work.
2. Ask the host to cancel or finish admitted operations and acknowledge the new revision. Discard queued input. Record any unresolved effect as uncertain. Keep both sides blocked until the host confirms quiescence. Recover an interrupted transition by reconciling the saved state with the host. A second takeover cannot displace a connected controller.
3. Bind owner input to one authenticated connection. During login keep keystrokes, screenshots, cookies and verification codes out of task records, logs and model context. Suppress recording and retained tool artifacts from private interaction. A disconnect, hidden pane, revoked credential or expired viewer grant removes the input binding and leaves the task waiting. Another valid session of the owner can reclaim it. Never use a timer to return control.
4. **Return to agent** stops viewer input and drains pending operations before answering the current request. Commit the answer reference, new control revision, continuation and replayable result together. Only a freshly authorized attempt can issue commands. Its first operation inspects the current permitted page, discards stale element references and updates the plan. If the owner changed site or the page was lost, ask for direction before sending data. A duplicate return queues nothing further.

Use the scheduler's [pause, resume and restart rules](../model-task-recovery/design.md#schedule-and-control-the-current-execution). Pause fences input and releases resources. Resume reissues any unresolved handoff with a new request ID. Stop or expiry closes the wait and prevents further dispatch. A new run gets a fresh browser session. Keep prior observations, answers and operation identities for reconciliation. A replacement worker checks the run, lease, instance generation and control revision before each dispatch and result commit. Recovery consumes the scheduler's existing retry budget only for failed attempts. Waiting consumes none. Split longer work at committed step boundaries before the two-minute attempt deadline.

### Bound external effects and transfers

A click, Enter or file selection can transmit data immediately. Restrict agent mutations to understood, permitted steps. Use the [review ledger](../build-connectors/proposal.md#review-ledger-and-receipts) for supported external writes. Match the target, account, action, task and exact payload before dispatch. For an unfamiliar form or an action whose effect cannot be bounded, transfer control before the risky step. The owner performs final submission on unfamiliar sites. Returning control grants no approval. Require a confirmation observation or receipt before reporting submission.

Persist a logical operation ID in the checkpoint before a possible effect. Reserve dispatch once and retain the identity across recovery and explicit restart. A missing response after dispatch is uncertain. Reconcile with the saved review, receipt or fresh page evidence. Never automatically repeat an uncertain operation. Stop prevents further work but cannot undo a completed action.

**Upload.** Register an ordinary selected PDF using [Files](../archive/2026-11-22-bootstrap/design.md#register-a-pdf-from-files) or use its existing immutable `fileId`. Show site and exact file for authorization before selection. Bind approval to the owner, session, run, target origin, form and version. Recheck these at dispatch. Stream the verified bytes into a private session directory with a generated name. The worker alone supplies the local path to Neo. Remove the copy once consumed, on cancellation or failure, and during startup cleanup. If an input still needs the bytes, keep them only for that authorized interaction. A changed target or file requires new approval.

**Download.** Isolate downloads from the profile. Assign an ID before processing each item. Accept up to 20 PDFs per session and 10 MiB per PDF in either direction. Bound actual bytes, check signature and parse the PDF before publication. Record rejected, oversized and interrupted outcomes alongside successful ones. Retain complete pending downloads in private persistent staging until publication or explicit discard. Remove partial bytes and reconcile interrupted records after restart.

Use [bootstrap publication](../archive/2026-11-22-bootstrap/design.md#publish-bytes-before-committing-their-database-references). Reserve a stable file identity and storage key for the download. Write complete bytes outside database locks. Commit the file metadata and transfer's file reference together under ownership and uniqueness checks. On a lost response, return the existing ID. Reconcile staged or orphaned bytes before a retry. A later file with the same display name gets a distinct ID and storage key. The workspace provider can be unavailable while the browser remains usable.

### API and ownership boundaries

Use `apps/server/internal/browser/` following the session feature layout. Register relative routes in `cmd/api/routes/browser.go` on the shared authenticated mux. Document both mounts in OpenAPI and regenerate `packages/api-types`. Use canonical `/v1/api` and compatible `/api` with the same origin, authentication and mutation replay rules.

| Relative route                                                                                      | Purpose                                                                                 |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `GET /browser/sessions/{id}`                                                                        | Read the owned session, site, controller, revision, task binding and availability.      |
| `POST /browser/sessions/{id}/viewer`                                                                | Issue a short-lived, single-use grant for the current mode and instance.                |
| `GET /browser/sessions/{id}/stream`                                                                 | Upgrade to WebSocket, check origin and consume the grant before forwarding any frames.  |
| `POST /browser/sessions/{id}/take-control`, `/return-control`                                       | Change control using current task and browser preconditions.                            |
| `POST /browser/sessions/{id}/close`, `/reopen`                                                      | Explicitly release the instance or request a validated address on the retained profile. |
| `GET /browser/sessions/{id}/downloads`, `POST /browser/sessions/{id}/downloads/{downloadId}/import` | List transfer outcomes or recover the committed file version.                           |
| `GET /browser/observations/{id}`                                                                    | Fetch the saved observation independently of any active instance.                       |

Issue grants over authenticated HTTPS. Pass an opaque grant in the first bounded WebSocket message via the Cueia transport, never a Cueia bearer in a URL. Bind it to the issuing login, authorized origin, workspace, session, generation, mode and control revision. Consume it once, check ongoing authority and close invalid streams on revocation or expiry. Use fresh grants on reconnect. Keep grants out of durable replay responses. The dashboard receives no worker URLs, MCP credentials or host paths.

Use `Idempotency-Key` and `expectedControlRevision` for owner mutations that change control or lifecycle. Task controls also carry `expectedRunNumber` and `expectedVersion`. Return requires the active input request ID. Resolve authenticated replays before checking current preconditions. A replay returns the recorded result and no new access rights. Imports use the download identity. Reject stale controls with 409, foreign IDs with 404 and invalid sessions with 401. Report disabled and unreachable dependencies distinctly. Internal operations authenticate through the private service contract and bind to the saved owner, session and exact run or turn.

### Database schema

Extend [the existing task tables](../../../apps/server/migrations/002_task_recovery.sql) with an additive migration. Use the workspace in every lookup. Resolve conversation ownership from the saved task or authenticated turn. Keep live socket bindings and one-use grants transient. Gateway restarts invalidate them.

```text
browser_profiles:
  workspace_id   UUID          PK, FK -> workspaces.id
  host_id        TEXT          NOT NULL
  volume_id      TEXT          UNIQUE, NOT NULL
  generation     BIGINT        NOT NULL, DEFAULT 0
  created_at     TIMESTAMPTZ   NOT NULL
  updated_at     TIMESTAMPTZ   NOT NULL

browser_sessions:
  id                UUID          PK
  workspace_id      UUID          NOT NULL, FK -> browser_profiles.workspace_id
  conversation_id   UUID          NOT NULL
  task_id           UUID          NULL
  run_number        INTEGER       NULL
  turn_id           TEXT          NULL
  state             TEXT          NOT NULL
  control_mode      TEXT          NOT NULL
  control_revision  BIGINT        NOT NULL, DEFAULT 0
  generation        BIGINT        NULL
  last_url          TEXT          NULL
  title             TEXT          NULL
  last_activity_at  TIMESTAMPTZ   NULL
  created_at        TIMESTAMPTZ   NOT NULL
  updated_at        TIMESTAMPTZ   NOT NULL
  closed_at         TIMESTAMPTZ   NULL
  UNIQUE (workspace_id, id)
  UNIQUE (workspace_id, task_id, run_number)
  UNIQUE (workspace_id, conversation_id, turn_id)
  FK (workspace_id, conversation_id) -> conversations(workspace_id, id)
  FK (workspace_id, task_id, run_number) -> task_runs(workspace_id, task_id, run_number)
  CHECK task_id and run_number are both present or both absent
  CHECK task_id IS NOT NULL OR turn_id IS NOT NULL
```

Keep the session lifecycle separate from the control mode. Persist queued, starting, active, stopping, closed and error states. Overlay disabled or unreachable availability on reads without losing the last known reservation. Validate the task's conversation at creation. Persist the pending request in `task_inputs` and the session ID, step, action, observation and file references in the versioned task checkpoint.

```text
browser_observations:
  id              UUID          PK
  workspace_id    UUID          NOT NULL
  session_id      UUID          NOT NULL
  call_id         TEXT          NOT NULL
  final_url       TEXT          NOT NULL
  title           TEXT          NOT NULL
  excerpt         TEXT          NOT NULL
  truncated       BOOLEAN       NOT NULL
  observed_at     TIMESTAMPTZ   NOT NULL
  UNIQUE (workspace_id, session_id, call_id)
  FK (workspace_id, session_id) -> browser_sessions(workspace_id, id)

browser_transfers:
  id              UUID          PK
  workspace_id    UUID          NOT NULL
  session_id      UUID          NOT NULL
  direction       TEXT          NOT NULL, CHECK IN ('upload', 'download')
  operation_id    UUID          NOT NULL
  review_id       UUID          NULL
  target_origin   TEXT          NULL
  filename        TEXT          NOT NULL
  byte_size       BIGINT        NULL, CHECK >= 0
  sha256_digest   BYTEA         NULL
  staging_key     TEXT          NULL
  file_id         UUID          NULL
  state           TEXT          NOT NULL
  error_code      TEXT          NULL
  created_at      TIMESTAMPTZ   NOT NULL
  updated_at      TIMESTAMPTZ   NOT NULL
  UNIQUE (workspace_id, operation_id)
  FK (workspace_id, session_id) -> browser_sessions(workspace_id, id)
  FK (workspace_id, file_id) -> files(workspace_id, id)
```

Use the transfer ID as the download ID and derive the reserved file identity from it. Uploads require an existing file, target and review. Validate review ownership through the connector service. A download gains a file reference only when publication commits. Keep session records after close for historical links. Store only non-secret metadata in these tables.

**Candidate indexes**

- A unique partial index on `browser_sessions(workspace_id)` for starting, active and stopping sessions prevents concurrent profile use. Keep uncertain shutdowns in stopping state until reconciled.
- `browser_profiles(host_id)` supports placement and host capacity counts.
- `browser_sessions(workspace_id, created_at, id)` for queued rows orders work. An active index on `last_activity_at` finds idle instances.
- `browser_transfers(workspace_id, session_id, created_at, id)` lists outcomes and locates pending imports.

## Risks / Trade-offs

- **Untrusted sites and sensitive profiles.** The [Neo image defaults](https://github.com/browseros-ai/browseros/blob/8bf025a12172706c4b48cf20c1e71696359adccd/packages/browseros/docker/neo/README.md#security) include a disabled Chromium sandbox. Verify sandbox and host isolation on the deployment platform before sharing a host. Use a separate VM boundary per instance if needed. Encrypt profile storage and backups, restrict operator access and keep Neo's own logs, recordings and tool output off the durable profile volume.
- **Slow handoff or lost connectivity.** A queued takeover can briefly wait for an admitted action. Show that transition explicitly. A partition can delay recovery while exclusive access is established. Never imply a successful stop or submission without evidence.
- **Shared sign-in state.** The profile can contain logged-in accounts across tasks. Recheck the destination and account before using an authorization. Route unknown account state to the owner. Keep sample workloads confined to fictional destinations.
- **Variable website behavior.** An unfamiliar control may post data immediately. Limit automation to verified operations and hand uncertain interactions to the owner. Preserve a clear distinction between prepared, submitted and unconfirmed.

## Migration Plan

1. Apply the additive migration behind the existing startup gate. Ship the API and dashboard with the pool disabled. Check existing conversations, task types and file reads.
2. Pin and test the Neo image, worker, isolated network, gateway and persistent volume on one private host. Confirm capability discovery, shutdown, profile recovery and the input restrictions before allowing live traffic.
3. Enable the sample journey, then one live host and additional hosts as capacity requires. Drain an existing host and verify its volumes are detached before moving any profile. Back up and restore profile data with its database binding.
4. To roll back, stop admissions, checkpoint work, suspend unresolved actions, revoke viewers and confirm container shutdown. Disable browser tools. Retain the additive tables, profile volumes, transfer records and committed Files entries for recovery. Keep history readable.

## Open Questions

- Which deployment isolation boundary passes the sandbox and tenant-isolation tests on the selected host?
- What CPU, memory and disk budgets support the initial three-instance limit under measured browsing and streaming load?

## Validation Strategy

Use a Cueia-authored fictional careers site, two page fixtures and distinct PDFs with recorded provenance and expected digests. Serve them through an approved test transport with production destination checks enabled. Run the [session](specs/browser-sessions/spec.md), [control](specs/browser-control/spec.md) and [transfer](specs/browser-transfers/spec.md) scenarios with PostgreSQL, controlled time, competing workers and a real pinned Neo container. Record which runs used doubles, the image digest, observed outcomes and any limits. Never submit to a real employer.
