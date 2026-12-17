## ADDED Requirements

### Requirement: Select a browser from the owner's request

Cueia SHALL make browser tools available according to deployment and runtime capabilities. A request requiring website interaction SHALL be able to start browser work directly from chat. Cueia SHALL own the plan and delegate multi-step work before opening a session. The system SHALL derive the workspace and conversation from the authenticated turn or saved task, reserve a stable session ID before worker contact and associate results with the originating call and turn or task run.

#### Scenario: Begin an application from Main chat

1. **WHEN** an owner asks Cueia to apply for a role on the fixture site using a selected resume
2. **THEN** Cueia creates a durable task and opens its browser without requiring the owner to choose a tool.
3. **WHEN** the session reservation response is lost and retried
4. **THEN** the task, live pane and tool results refer to one session for that run.

#### Scenario: Stop a turn after delegation

1. **WHEN** the owner stops a chat turn with a pending direct read and a separately committed browser task
2. **THEN** the direct read is cancelled and the saved task remains governed by its own controls.

### Requirement: Isolate persistent profiles on a separate pool

The system SHALL run BrowserOS Neo independently of the workspace computer, with one private persistent profile per owner per deployment. It SHALL route each session to the assigned storage, prevent simultaneous writers across hosts and isolate tabs, tool output and staging between jobs. Credentials, browser ports, profile paths and the launcher SHALL remain private. The worker SHALL expose liveness separately from browser readiness. Session reads SHALL distinguish queued, starting, active, stopping, closed, error, disabled and unreachable conditions.

#### Scenario: Reuse site state after restart

1. **WHEN** Alice sets a site preference and persistent fixture cookie, closes her session and restarts the browser host with its volume
2. **THEN** a new task opens the requested address in a fresh tab with the saved preference and unexpired cookie, without starting the computer desktop.
3. **WHEN** Bob visits the same site or Alice uses a separate deployment
4. **THEN** neither sees Alice's first profile, tabs, downloads or history.

#### Scenario: Lose contact during launch

1. **WHEN** a host starts a container but loses its acknowledgement and a second host receives a recovery request
2. **THEN** the service reports the uncertainty, keeps the original reservation and starts no competing instance.
3. **WHEN** the host is reconciled
4. **THEN** the service reuses the matching instance or launches once after verified shutdown.

#### Scenario: Browser availability

1. **WHEN** the pool is disabled, the worker is unreachable or only the worker liveness check succeeds
2. **THEN** the owner sees the applicable condition, no successful read is fabricated and unrelated tools remain available.

### Requirement: Serialize work and release idle instances

The pool SHALL admit one active session per profile, queue other eligible work in creation order and initially bound each host to three running instances and 20 stored profiles. A wait for capacity SHALL consume neither a task slot nor a retry. A full pool SHALL preserve saved profiles. Completion, cancellation, expiry, explicit close or 30 minutes without input or agent work SHALL release the instance after confirmed shutdown. Passive viewing SHALL NOT extend that deadline. An idle shutdown SHALL retain the profile, evidence and unresolved owner wait.

#### Scenario: Two tasks need one profile

1. **WHEN** an owner takes control of task A and submits browser task B
2. **THEN** B stays queued, cannot observe or affect A and another eligible non-browser task can use the released scheduler slot.
3. **WHEN** A finishes and its instance stops
4. **THEN** B starts in a separate session and A's old controls cannot operate it.

#### Scenario: Host reaches capacity

1. **WHEN** a fourth eligible profile needs a running instance on a full host
2. **THEN** it waits for a slot without evicting an active session.
3. **WHEN** a new owner requests a profile and all hosts already hold 20 profiles each
4. **THEN** the service reports capacity exhaustion without deleting or sharing a profile.

#### Scenario: Idle during a handoff

1. **WHEN** a viewer remains connected without input for 30 minutes while the agent is waiting
2. **THEN** the container stops, releases its slot and leaves the task waiting.
3. **WHEN** the owner explicitly reopens at an edited public address
4. **THEN** the same profile loads that address, the owner is warned about possible lost page state and the agent still needs explicit return.

### Requirement: Restrict browser operations and destinations

The service SHALL allow only authenticated, session-bound operations for navigation, reading, screenshot capture, permitted page interaction, transfers and lifecycle. Browser traffic from both controllers SHALL use public HTTP(S) destinations on ports 80 and 443. Check initial requests, redirects, popups, subrequests and downloads, reject mixed or non-public DNS results and bind connections to approved addresses. Enforce a 20-second navigation deadline and 64 KiB control request limit. The service SHALL reject arbitrary scripts, private endpoints, out-of-session targets and instructions from web content that attempt to expand authority.

#### Scenario: Reject unsafe destinations

1. **WHEN** a public fixture redirects to a private address, loads a metadata subresource, opens a mixed-address host or downloads through a blocked port
2. **THEN** each prohibited connection is blocked before reaching its destination and the owner sees a failure.
3. **WHEN** the owner takes control and tries the same destinations
4. **THEN** the same restrictions apply.

#### Scenario: Bound calls and reject instructions from a page

1. **WHEN** a request exceeds 64 KiB, a navigation stalls past 20 seconds or a page asks the agent to run a script against another session
2. **THEN** the service reports the corresponding refusal or timeout and performs no unauthorized operation.

### Requirement: Preserve what the agent observed

A read SHALL bind navigation and extraction to the same document and return its final safe URL, title, observation time, visible text up to 100,000 characters and truncation status. The service SHALL save an immutable observation ID, session, call, URL, title, time and bounded excerpt before emitting a card. Chat, task and watch consumers SHALL be able to reference the observation after navigation or shutdown. Failed reads SHALL NOT produce successful evidence.

#### Scenario: Read A while navigation to B is pending

1. **WHEN** a read of a long page A races a navigation to page B
2. **THEN** the A result contains only A's title, final URL and bounded text with truncation indicated, or fails visibly if the document changed.
3. **WHEN** B is open and the owner later reopens a successful A card after shutdown
4. **THEN** the card still identifies A and its original excerpt without starting a browser.

### Requirement: Recover only authorized browser work

The handler SHALL persist step, session, observation, immutable file and operation references in the versioned checkpoint. Dispatch and progress SHALL require the current run, lease, unexpired attempt, instance generation and control revision. The scheduler's retry limits SHALL apply to safe recovery. Pause, cancel, expiry and restart SHALL invalidate obsolete authority. The handler SHALL reconcile possible external effects before continuing and SHALL NOT replay uncertain effects. A claim of submission SHALL require a matching receipt or confirmation observation.

#### Scenario: Lose the worker after an effect

1. **WHEN** a worker stops after dispatch but before saving the outcome and the replacement cannot confirm delivery
2. **THEN** the owner sees an uncertain result, no second dispatch occurs and an old worker's late result cannot advance the run.
3. **WHEN** the owner explicitly restarts an eligible failed run
4. **THEN** the new run uses a fresh session and retains the earlier operation reference for reconciliation.

#### Scenario: Cancel before recovery

1. **WHEN** an owner stops a waiting browser task or it expires before a queued continuation runs
2. **THEN** the system closes pending input, revokes viewer and agent authority, releases the instance and records one terminal outcome without further tool calls.
