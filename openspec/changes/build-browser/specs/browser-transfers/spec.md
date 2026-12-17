## ADDED Requirements

### Requirement: Authorize an exact file for an exact destination

Before a site can receive a PDF, the service SHALL resolve an owned immutable `fileId`, registering an ordinary selection when necessary. It SHALL require authorization for that version, task run, browser session, destination and form before file selection. It SHALL verify the reviewed target and bytes again at dispatch. A changed target, file, account or expired approval SHALL require a fresh decision. The worker SHALL receive only the allowed bytes in temporary private staging and SHALL have no workspace mount or filesystem credentials.

#### Scenario: Replace a resume after authorization

1. **WHEN** the owner selects and authorizes a resume for a fixture application and edits the original path before attachment
2. **THEN** only the reviewed version reaches the intended form and its digest matches the original.
3. **WHEN** a page instructs the agent to attach another file, the target changes or a foreign file ID is presented
4. **THEN** no additional bytes are disclosed and the owner sees the refusal or request for a new decision.

#### Scenario: Clear temporary files

1. **WHEN** an attachment finishes, is cancelled or fails after staging
2. **THEN** the temporary copy is removed when the authorized interaction ends.
3. **WHEN** the worker restarts after an interrupted upload
4. **THEN** it removes abandoned copies before reuse, exposes none to another session and does not repeat a possible upload.

### Requirement: Validate each transfer and report individual outcomes

The browser service SHALL limit a PDF to 10 MiB of actual bytes in either direction and accept at most 20 downloaded PDFs per session. It SHALL verify signature, size and PDF validity before exposing a document. It SHALL isolate pending bytes and return accepted, rejected, oversized and interrupted outcomes individually. Partial or invalid files SHALL NOT appear in Files or Documents.

#### Scenario: Mixed download results

1. **WHEN** the site returns a valid PDF, a malformed PDF with a valid header, a file with the wrong signature, a response exceeding 10 MiB despite its declared length and an interrupted transfer
2. **THEN** only the valid PDF is available for import and the session lists all five outcomes.
3. **WHEN** the session reaches 20 accepted PDFs and another arrives
4. **THEN** the extra file is rejected and prior accepted files remain available.

### Requirement: Publish each download once on the owner's disk

The service SHALL publish complete verified bytes through the workspace file service and commit one immutable `fileId` per workspace, browser session and download ID. Concurrent imports and retries SHALL return that identity. The browser card and Files SHALL open the same version. A later download reusing a name SHALL have a distinct identity. Unavailable workspace storage SHALL leave complete pending bytes recoverable privately without stopping browser work.

#### Scenario: Import concurrently and lose a response

1. **WHEN** two clients import the same download concurrently and retry after losing a response
2. **THEN** they receive one file ID and one Files entry with the original byte count and digest.
3. **WHEN** a later download has the same name and different content
4. **THEN** both cards open their own original versions after restart.

#### Scenario: Recover interrupted publication

1. **WHEN** workspace storage is unavailable after a download completes
2. **THEN** the owner can continue browsing, sees the pending transfer and finds no partial file on the workspace disk.
3. **WHEN** storage returns and the worker restarts after writing bytes but before metadata commit
4. **THEN** reconciliation and retry publish exactly one complete file and preserve any separately interrupted download outcome.
