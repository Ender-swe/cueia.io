# Move production browser services to Go

## Why

Start this follow-up only after `build-browser` is complete. Moving Cueia's browser operations into the existing Go server removes a second production runtime and a service hop while keeping BrowserOS Neo on its isolated host.

## What Changes

- Move MCP calls, destination checks, viewer access, input control and file transfers into the Go browser service. Retire the production Bun worker.
- Use Go for restricted launch and stop, liveness and joint MCP and viewer readiness. Keep container management privileges on the browser host and out of the application server and Neo.
- Preserve authenticated, encrypted communication between hosts. Keep Neo's MCP and noVNC ports private.
- Keep Bun and Playwright for development and testing. Verify the production browser deployment runs without Bun by repeating the browser journeys against the pinned Neo image, including profile recovery, owner takeover and transfers.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. The migration preserves the browser session, control and transfer behavior established by `build-browser`.

## Impact

The change affects `apps/server/internal/browser/`, the browser host services, `apps/browser-worker/`, the root Dockerfile and deployment configuration. BrowserOS Neo remains the browser engine. Existing dashboard clients, API contracts and saved profiles must continue to work across the migration.
