## ADDED Requirements

### Requirement: Show a contextual live browser on the homepage

When an agent starts browser work in the selected conversation, the dashboard SHALL show that session's live BrowserOS display in the existing right pane. It SHALL show the site, connection state and controller, offer resize, expand, dismiss and **View browser**, and preserve the conversation draft, scroll and prior Tasks state. Dismissal SHALL detach the viewer without ending delegated work. Other conversations and repeated progress events SHALL NOT replace the current view. The dashboard SHALL keep the normal navigation rail and follow the workspace's compact pane rules.

#### Scenario: Dismiss a working browser

1. **WHEN** a browser becomes active in Main with Tasks open and a draft in progress
2. **THEN** the owner sees the same page the agent drives beside chat and can resize and expand it.
3. **WHEN** the owner dismisses it and the agent navigates
4. **THEN** Tasks returns with its previous size, the draft survives and the pane stays dismissed.
5. **WHEN** the owner chooses **View browser** in chat or task detail
6. **THEN** the viewer connects to the current page without causing navigation or starting another task.

#### Scenario: Change threads on a phone

1. **WHEN** the owner changes conversation while viewing a browser at 600 px or less
2. **THEN** the old stream detaches and background events cannot expose it in the new conversation.
3. **WHEN** the owner returns and opens the browser
4. **THEN** it fills the space beside the rail and keyboard-accessible controls let the owner return to the intact draft.
5. **WHEN** the viewport changes to 700 px
6. **THEN** only one side pane is open and the browser uses the right side.

### Requirement: Authorize and renew access to the live display

The gateway SHALL authenticate the owner, validate the web origin and bind short-lived, single-use viewer access to the issuing login, workspace, session, generation, control revision and permitted mode. It SHALL reject stale or foreign access, terminate invalid streams and enforce spectator restrictions server-side. The client SHALL stop hidden streams, show disconnection and obtain fresh access without navigating. Viewer credentials SHALL stay out of history, durable results and URLs.

#### Scenario: Deny spectator input

1. **WHEN** a spectator sends pointer, keyboard or clipboard input directly over the viewing connection while the agent works
2. **THEN** no input reaches the remote browser.
3. **WHEN** a different owner, an unapproved origin or a previously consumed grant requests frames
4. **THEN** the gateway exposes no display or control.

#### Scenario: Renew and revoke independent logins

1. **WHEN** the owner's viewing access expires or the tab becomes hidden
2. **THEN** streaming stops and a fresh authorized connection restores the same page with no navigation.
3. **WHEN** the issuing login is revoked
4. **THEN** its stream closes and outstanding grants fail while a second valid login retains independent authority.

### Requirement: Transfer control exclusively and privately

The owner SHALL be able to request **Take control** while the agent works. The agent SHALL be able to request help. Both paths SHALL suspend new agent operations, checkpoint task work and release its worker slot without consuming retries. The system SHALL wait for outstanding operations to settle or be isolated before enabling owner input. Only one confirmed controller SHALL be able to send pointer, scroll, supported key and text input. During private control the system SHALL block other viewers, agent reads, screenshots, input and model observations. Private input SHALL stay out of chat, logs, recordings and checkpoints.

#### Scenario: Take over during navigation

1. **WHEN** two clients request control while a navigation is in flight
2. **THEN** the service blocks new agent actions, shows the pending transition and grants input to at most one client after the host acknowledges the transition.
3. **WHEN** the controller clicks a scaled form field, scrolls and edits an answer
4. **THEN** the intended field changes once and neither other clients nor delayed agent operations can change it.

#### Scenario: Take control during a direct read

1. **WHEN** an owner requests control during a live turn-scoped read
2. **THEN** the existing browser becomes part of one waiting task in the same conversation without opening another instance.
3. **WHEN** cancellation of a separate direct read wins the race with takeover
4. **THEN** the takeover fails and creates no task.

#### Scenario: Sign in privately

1. **WHEN** the fixture site requests sign-in and the agent asks for help
2. **THEN** the task waits with an actionable prompt and another task can run in the released slot.
3. **WHEN** the owner takes control and enters a test password and verification code
4. **THEN** the agent receives no observations and the secrets appear in no tool result, recording, log or saved task input.

### Requirement: Resume only on explicit return

The system SHALL retain a pending handoff through viewer dismissal, disconnect, sign-out and service restart. Only **Return to agent** by the current owner controller for the current request, task run, version and control revision SHALL authorize continuation. The system SHALL revoke manual input before queuing the continuation, handle matching retries once and reject stale changes. On return the agent SHALL inspect the current page before deciding what to do and preserve owner edits. A changed destination or missing page SHALL require clarification before disclosure. Returning control SHALL NOT authorize an external write.

#### Scenario: Disconnect and change the form

1. **WHEN** the owner edits an answer, disconnects during control and the API and task worker restart
2. **THEN** the task stays waiting and no agent command runs.
3. **WHEN** the owner reconnects, reclaims control and submits **Return to agent** twice with the same idempotency key
4. **THEN** one continuation inspects the edited page first, preserves the correction and rejects further input from the former controller.

#### Scenario: Pause during help

1. **WHEN** a waiting task is paused and resumed and the old return request arrives
2. **THEN** the old control fails and the reissued help request remains pending.
3. **WHEN** the owner changes to another site and returns control on the current request
4. **THEN** Cueia asks for direction before entering information or transferring files there.

#### Scenario: Submit the application

1. **WHEN** the application is ready on an unfamiliar site
2. **THEN** the agent asks the owner to review and perform the final submission without automatically clicking or pressing Enter.
3. **WHEN** the owner submits and returns control on the confirmation page
4. **THEN** the agent can report the verified confirmation without resubmitting.
