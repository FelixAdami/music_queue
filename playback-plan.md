# Playback Logic Microservice Plan

## Goal and requirement

Run Spotify playback orchestration in its own Docker container. The Music Queue application communicates with that container over HTTP, using JSON for request and response bodies. The browser continues to use the existing Music Queue API; the backend acts as the gateway to the private playback service.

The extraction must preserve the host and guest workflows while removing direct imports between the two service directories.

## Current state and gaps

- The playback logic is spread across playback-logic and music-queue/backend. The playback monitor is started by music-queue/backend/server.js, and music-queue/backend/routes/rooms.js imports Spotify playback code directly from playback-logic.
- playback-logic/routes/songs.js currently combines queue operations, genre analysis, and playback commands. It imports the Room model from music-queue/backend, which will not work in a container built from playback-logic alone.
- Playback state is stored in the Music Queue Room model. Song and SpotifyToken models are in playback-logic.
- playback-logic/server.js currently contains the genre-analysis HTTP handler rather than a playback service bootstrap. It calls getSongGenre without importing it. The playback-logic Dockerfile expects package.json and package-lock.json, which are not currently present in that folder.
- docker-compose.yml has a playback-logic service, but its health check probes port 3001 while the playback Dockerfile exposes port 3002. The Music Queue service has no playback-service URL configured and does not wait for playback readiness.

## Target ownership

### Music Queue application

Keep these responsibilities in music-queue:

- Room creation, guest joining, host authorization, and ending rooms.
- Song queue persistence and queue management: add, list, remove, reorder, duplicate checks, genre filtering, and selection of the next eligible queue entry.
- Moderation integration through genreClient and the genre-service.
- The browser-facing API and session authentication. The app validates the signed-in user and room permissions before forwarding playback commands.
- Spotify catalog search used by the song search interface.

### Playback service

Move these responsibilities into playback-logic:

- Spotify OAuth callback handling, encrypted Spotify token storage, and token refresh.
- Spotify device discovery and transfer.
- Starting, pausing, resuming, skipping, and observing Spotify playback.
- Playback state and progress tracking.
- The monitor that detects a finished or failed track and requests the next eligible queue entry from Music Queue.

The playback service must not import Music Queue files or read/write Music Queue Room or Song collections directly. Keep its own Spotify token and playback-state persistence. This can use a separate database on the existing MongoDB cluster, configured with a playback-specific URI.

## HTTP and JSON contract

Keep the existing browser-facing paths where possible. The Music Queue backend forwards playback requests to the private playback service and relays status, JSON bodies, redirects, and OAuth cookies.

Use versioned service endpoints, JSON request/response bodies, finite request timeouts, and a shared error shape:

    {
      "error": "Human-readable description",
      "code": "STABLE_MACHINE_CODE",
      "requestId": "optional-correlation-id"
    }

The main service authenticates the browser session and authorizes the room. It then calls the playback service with a private service credential and the verified host Spotify user ID. Do not trust a user ID supplied directly by the browser. Keep the playback container off published host ports.

Suggested playback API:

- GET /health ? readiness check, returns 200 only after required configuration and storage are ready.
- POST /api/v1/rooms/{roomId}/playback/next ? start the next queue entry. JSON includes the verified hostSpotifyId and a requestId.
- PUT /api/v1/rooms/{roomId}/playback/pause ? pause playback.
- PUT /api/v1/rooms/{roomId}/playback/resume ? resume the current track.
- GET /api/v1/rooms/{roomId}/playback/status ? return isPlaying, isPaused, hasActiveDevice, spotifyId, and playback position where available.
- GET /api/v1/spotify/me and the OAuth login/callback routes ? keep these behind the Music Queue gateway so the browser stays on the app origin.

Suggested service-to-service queue contract:

- GET /internal/v1/playback/rooms/active ? Music Queue returns rooms with active playback context needed by the monitor.
- POST /internal/v1/rooms/{roomId}/queue/claim-next ? playback requests the next eligible queue entry. Music Queue atomically claims it and returns queueEntryId, spotifyId, title, artist, durationMs, and a claimId, or returns an empty-queue response.
- POST /internal/v1/rooms/{roomId}/queue/claims/{claimId}/complete ? playback reports whether Spotify started the claimed entry. Music Queue commits the current-song/played state on success and releases the claim on failure.

Protect internal endpoints with a dedicated PLAYBACK_SERVICE_TOKEN shared at runtime by the two containers. Do not reuse the LM Studio configuration for this credential. Avoid logging credentials, OAuth tokens, or full authorization headers.

## Request flow

### Manual playback command

1. The browser calls the existing Music Queue endpoint.
2. The Music Queue backend validates the session, room, and host permission.
3. The backend forwards a JSON request to playback-service over the Compose network with the verified Spotify user identity and service credential.
4. Playback-service performs the Spotify action and returns a JSON result.
5. The backend relays the response to the browser.

### Automatic advance

1. The playback monitor polls active playback through Spotify.
2. When a track ends, playback-service requests an atomic queue claim from Music Queue.
3. Playback-service starts the returned Spotify track.
4. Playback-service reports success or failure with the claimId; Music Queue updates queue state.
5. If the queue is empty, playback-service records an idle playback state.

## Migration steps

1. **Freeze responsibilities and API shapes.** Keep room and song queue ownership in Music Queue. Treat playback-logic as the Spotify playback service. Split mixed responsibilities in playback-logic/routes/songs.js accordingly.
2. **Make playback-logic independently buildable.** Replace its current genre-oriented server.js with the playback service entry point. Add a playback-specific package.json, lockfile, Dockerfile, and .dockerignore. Ensure every runtime import resolves within playback-logic.
3. **Move playback code.** Put Spotify OAuth/token refresh, device control, playback commands/status, playback monitor, and playback-state persistence behind playback-service routes. Move queue CRUD and genreClient back to Music Queue.
4. **Add Music Queue internal APIs.** Implement active-room context, atomic next-entry claim, claim completion/failure, and room cleanup endpoints. Authorize these endpoints with PLAYBACK_SERVICE_TOKEN.
5. **Add the gateway client.** Add a playback client in music-queue/backend that sends JSON to PLAYBACK_SERVICE_URL, forwards the authenticated user context, preserves OAuth redirects/cookies, applies timeouts, and maps downstream errors into the existing browser API shape.
6. **Remove direct coupling.** Remove the playback monitor loop and direct Spotify playback imports from music-queue/backend/server.js and rooms.js. Keep room lifecycle and queue authorization in the app; route playback status/commands through the HTTP client.
7. **Separate and migrate playback data.** Keep Room and Song queue fields in the Music Queue database. Store Spotify tokens and playback state in playback-service-owned persistence. Define a one-time migration for existing encrypted Spotify tokens and playback fields, preserving the existing encryption key during token migration.
8. **Wire Docker Compose.** Build playback-logic as an internal playback-service on port 3002; set PLAYBACK_SERVICE_URL to http://playback-service:3002 in music-queue; pass Spotify credentials, token-encryption key, playback database URI, and service token at runtime. Add a health check for port 3002 and make the browser-facing app depend on playback-service health. Do not publish port 3002.
9. **Update local development.** Add the playback process to the development start script and document required environment variables and Spotify callback URL routing.
10. **Roll out safely.** Enable the service in Compose, verify login and playback paths, then remove legacy direct calls and obsolete playback fields after the service is confirmed working.

## Failure handling and reliability

- Return 401/403 for authentication/authorization failures, 404 for missing rooms or queue entries, 409 for conflicting queue claims, 502/503 for Spotify or service failures, and 204 or a documented empty-queue response when no next song exists.
- Use a finite timeout for every service-to-service request. Return a clear 503 response if playback-service is unavailable.
- Give playback commands and queue claims a requestId/idempotency key so retries cannot start the same track twice.
- Start with a single playback-service replica because the monitor has process-local state. Before scaling replicas, add a distributed lease/lock for each room's monitor and transition.
- Do not silently mark a song as played before Spotify confirms it started. Release failed claims so the queue can recover.

## Acceptance criteria

- playback-service builds from the playback-logic directory without copying or importing files from music-queue.
- The app communicates with playback-service over HTTP using JSON; no direct Mongoose model sharing or cross-folder imports remain.
- The frontend retains its current Music Queue API behavior for login, status, next, pause, and resume.
- Queue order, duplicate handling, genre restrictions, and room lifecycle remain owned by Music Queue.
- OAuth cookies and redirects work through the gateway, and Spotify tokens remain encrypted at rest.
- Compose reports playback-service healthy on port 3002 before the app forwards playback operations.
- A completed track advances exactly once; an empty queue and Spotify/service failures leave the queue in a recoverable state.
