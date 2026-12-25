# BrowserOS implementation tasks

[Issue #3](https://github.com/Ender-swe/cueia.io/issues/3) · [Design and schema](design.md) · [Sessions](specs/browser-sessions/spec.md) · [Control](specs/browser-control/spec.md) · [Transfers](specs/browser-transfers/spec.md)

## 1. Prove the private BrowserOS deployment

- [ ] 1.1 Add a dedicated Docker Compose service for BrowserOS Neo on one isolated browser host. Pin the image by digest and verify the container starts independently of the workspace computer.
- [ ] 1.2 Mount a persistent profile volume at `/data/profile` and configure a private network. Verify that MCP (9010) and noVNC (6080) are inaccessible from outside the instance.
- [ ] 1.3 From inside the isolated instance, discover MCP tools, navigate to a controlled page, read it and capture a screenshot. Confirm noVNC shows the same page. Replace the container with the volume attached and verify a saved browser preference survives.
- [ ] 1.4 Package the Bun worker from `apps/browser-worker` as a root Dockerfile target. Add private authenticated transport, restricted launch and stop, liveness and joint MCP/viewer readiness. Test disabled, unreachable and partially ready states without disrupting Playwright journeys.
- [ ] 1.5 Verify sandboxing or a separate VM boundary, resource limits, encrypted profile storage and ephemeral tool output. Test that browsers cannot reach management endpoints, another instance, host files or workspace credentials. Record measured resource budgets before sharing a host. Enforce the public destination policy at the worker and outbound proxy. Test redirects, mixed DNS, private subresources, owner navigation, popups, downloads, the 20-second deadline and 64 KiB control limit with production checks enabled.
- [ ] 1.6 Create a fictional Cueia careers site with sign-in, editable fields, a resume input and confirmation. Include two linked pages, distinct same-name PDFs and malformed responses. Record fixture and expected-result provenance, including independent digests.
- [ ] 1.7 Run an end-to-end test through the Bun worker against the pinned Neo container and fictional site with production destination checks enabled. Fill a field, upload the resume, download both same-name PDFs and compare their digests with the expected values. Verify malformed responses are rejected.

## 2. Persist sessions and schedule the pool

- [ ] 2.1 Apply the four tables, ownership constraints and indexes from the design in an additive migration. Exercise fresh install, upgrade from task recovery, duplicate reservations and foreign references against PostgreSQL.
- [ ] 2.2 Add `internal/browser/` following the session layout with Go tests in the nearest `test/` directories. Resolve owner, origin, task run or turn on the server. Verify retry after a lost reservation response and isolation across owners and deployments.
- [ ] 2.3 Implement host placement, volume locking, instance generations and readiness reconciliation. Race two workers, lose launch and stop acknowledgements and simulate an unreachable host. Verify a single writer and no blank replacement profile.
- [ ] 2.4 Queue competing sessions in order and gate scheduler claims on capacity. Exercise three running instances, 20 profiles per host, cancellation while queued and an unrelated task progressing with one worker slot. Verify waits preserve retry counts.
- [ ] 2.5 Implement clean tab startup, explicit close and reopen, 30-minute idle shutdown and recovery of waiting sessions. Verify that passive viewers do not extend idle time and stale viewers cannot reach the next session.

## 3. Connect the runtime and task handler

- [ ] 3.1 Register typed browser tools and expose availability to the runtime. Delegate multi-step work, propagate direct-turn cancellation and emit session references for the correct conversation. Test denied scripts, out-of-scope tabs and instructions embedded in page content.
- [ ] 3.2 Serialize navigation and extraction. Verify a read of A racing navigation to B, truncation at the configured limit and redaction. Persist the observation before returning a result and reopen the original evidence after shutdown.
- [ ] 3.3 Checkpoint steps, observations, file versions and operation identities. Fence commands and results by run, lease, generation and revision. Test lease loss, safe continuation within the scheduler budget, pause, Stop, expiry and explicit restart.
- [ ] 3.4 Connect reviewed actions and reconcile dispatch with receipts or confirmation evidence. Test lost responses, changed accounts and an unfamiliar final submission. Verify no automatic repeat or unsupported success claim.

## 4. Implement live viewing and handoff

- [ ] 4.1 Register the browser routes under the shared mux in `cmd/api/routes/browser.go`. Document errors, state, revisions, replay semantics and the viewer handshake in OpenAPI. Regenerate `packages/api-types` and test both API mounts.
- [ ] 4.2 Implement short-lived, one-use viewer grants and a protocol-aware gateway. Verify origin, ownership, expiry, revocation and mode on the actual stream. Reject spectator input and clipboard traffic from a modified client.
- [ ] 4.3 Implement **Take control** and agent help requests with a durable input wait. Stop admission, drain in-flight work and authorize one controller. Race two clients, direct read cancellation and restart mid-transition. Verify no model observations, secret retention or competing input during handoff.
- [ ] 4.4 Implement **Return to agent** with current request, version and revision checks. Retry after response loss and verify one continuation begins with a fresh inspection. Exercise changed pages, disconnected controllers, pause and reissued requests.
- [ ] 4.5 Follow [DESIGN.md](../../../DESIGN.md) and the uncodixfy skill to extend the existing chat pane. Show live state, resize, expand, dismiss, **View browser** and handoff controls. Verify Tasks restoration, background events, thread isolation, draft, focus and scroll preservation.
- [ ] 4.6 Exercise keyboard, pointer, scroll, text and reconnect behavior on desktop and at 700 px and 600 px or less. Check hidden streams stop, refreshing viewer access preserves the page and failed input is never sent twice.

## 5. Transfer selected files

- [ ] 5.1 Bind upload authorization to the immutable PDF, destination, form, account and current task. Verify edits to the source path preserve the reviewed bytes and reject substituted files, foreign IDs, changed targets and expired reviews.
- [ ] 5.2 Stage verified bytes in private session storage and supply only the generated path to Neo. Exercise cleanup on consumption, failure, cancellation and restart without repeating an uncertain attachment.
- [ ] 5.3 Validate signatures, parsing, actual size and session count. Test 10 MiB and 20-download boundaries, misleading lengths and a mixed batch of valid, interrupted, oversized and malformed items.
- [ ] 5.4 Publish through the workspace file service and commit the download mapping once. Race imports, lose a response, interrupt publication and recover after storage downtime. Compare both same-name versions through Files and the original cards.

## 6. Verify and roll out

- [ ] 6.1 Run the application journey on the pinned Neo image from the production dashboard. Take control, sign in, disconnect, resume, correct a field, return control and submit manually on the fixture. Verify the saved confirmation and queued second task after restart.
- [ ] 6.2 Exercise pool disablement, host drain, backup and restore with the database binding, and rollback while a handoff is pending. Document deployment, recovery and resource limits. Confirm history and Files remain available.
- [ ] 6.3 Run affected Go, Bun and dashboard suites, generated-contract checks, root build, type-check and test tasks and `openspec validate build-browser --strict`. Record image digest, viewport, real services, doubles and observed acceptance results.
