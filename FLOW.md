# Application Execution Flow

This document maps out how execution travels through the COSMOS application, detailing the interaction between the frontend, backend, and specific modules.

## 1. Backend Startup (`backend/src/index.ts`)
1. **Database Initialization (`initDb`)**: Loads or initializes `data/cosmos.json` via `backend/src/db.ts` and resets all persisted users to `is_online: false` on startup.
2. **Resource Seeding**: Synchronously loads static community resources from `backend/data/resources.json` into memory.
3. **Express & Static Files**:
   - Configures CORS (`*`) for LAN clients.
   - Serves offline map tiles at `/tiles` (checking an external `tiles/` directory next to `cosmos-server.exe` when packaged, falling back to bundled `../tiles`). Registers a 404 terminator on `/tiles` so missing tiles do not fall through to `index.html`.
   - Serves the compiled React frontend from `backend/public` (`../public` relative to `dist/index.js`).
   - Exposes `GET /api/network-info` returning all active non-internal IPv4 `https://<ip>:<port>` URLs for QR sharing.
   - Registers the SPA catch-all route to serve `public/index.html` after API and tile routes.
4. **Local HTTPS & Socket.io (`startServer`)**:
   - Calls `getOrCreateTlsCert(ips)` (`backend/src/tls.ts`) to load or generate a self-signed TLS certificate (cached in `data/tls-cert.json`) with SAN entries for `localhost`, `127.0.0.1`, and active LAN IPv4 addresses.
   - Creates `https.createServer({ key, cert }, app)` and attaches the Socket.io server (`io.attach(server)`).
   - Listens on `process.env.PORT || 3001`, prints the local/network `https://` URLs, and prints a compact UTF-8 QR code to the terminal via `qrcode`.
5. **Connection Handler (`io.on('connection')`)**: When a client connects, the backend:
   - Extracts `name` and `id` from `socket.handshake.query` and upserts the user via `upsertUser(userId, userName)`.
   - Immediately emits `chat-history`, `pins-history`, `users-history`, `requests-history`, and `resources-history` to the connecting client.
   - Broadcasts `user-updated` (via `getPublicUser` so `medical_notes` are never leaked) to other clients.
   - Registers listeners for:
     - `request-chat-history`, `request-pins-history`, `request-users-history`, `request-requests-history`, `request-resources`: Re-emit current state to the requester.
     - `location-update`: Validates `{ lat, lng }`, persists to `cosmos.json`, and broadcasts `user-updated` to all clients.
     - `status-update`: Updates user status and broadcasts `user-updated` to all clients.
     - `user-message`: Appends message (with optional `attachment`) to `chatHistory` and broadcasts `server-message` to all *other* clients.
     - `add-pin`: Pushes legacy pin and broadcasts `pin-added` to *all* clients.
     - `create-request`: Validates and pushes a new `DisasterRequest` and broadcasts `request-created` to *all* clients.
     - `update-request`: Validates lifecycle/cooldown rules, mutates request, and broadcasts `request-updated` to *all* clients.
     - `update-resource`: Updates resource availability/verification metadata and broadcasts `resource-updated` to *all* clients.
     - `disconnect`: Marks user offline and broadcasts `user-updated`.

## 2. Frontend Startup
1. **Entry Point (`frontend/cosmos/src/main.tsx`)**: Imports `index.css` and `leaflet/dist/leaflet.css`, then mounts `<App />` into `#root`.
2. **Global Socket (`frontend/cosmos/src/socket.ts`)**:
   - Reads `chat-username` and `chat-userid` from `localStorage` (generating a UUID via `crypto.randomUUID()` when available or a `Math.random()` UUID v4 fallback in non-secure contexts).
   - Connects to `${window.location.protocol}//${window.location.hostname}:3001` when served from another port (e.g., Vite dev server), or `window.location.origin` in production.
3. **Gatekeeper, Geolocation & Routing (`frontend/cosmos/src/App.tsx`)**:
   - Conditionally renders `<UsernamePrompt />` if `chat-username` is missing from `localStorage`.
   - As soon as `username` is present, starts `navigator.geolocation.getCurrentPosition` + `watchPosition` globally (throttled to >20m movement or >15s interval), queuing coordinates in `pendingLocation` until `socket.connected` so the node's location is shared immediately on open.
   - Mounts `<AlertBanner />` globally and sets up `BrowserRouter` routes:
     - `/` -> `<Dashboard />`
     - `/map` -> `<Map userLocation={...} onSetUserLocation={...} />`
     - `/chat` -> `<Chat />`

## 3. Component Flows

### A. Dashboard (`<Dashboard />`) & QR Onboarding (`<ShareQRModal />`)
- **Live Stats**: Subscribes to `users-history`, `requests-history`, and `resources-history` to render online count, active/critical requests, and available resources.
- **Quick Actions**: Buttons navigate to `/map?intent=[category]` to streamline dropping categorized requests.
- **QR Code Sharing**: Clicking **Share Network QR Code** opens `<ShareQRModal />`, which fetches `/api/network-info`, generates a local QR code image via `qrcode.toDataURL()`, lets the host switch between network interfaces if multiple exist, and provides a one-tap URL copy button.

### B. Chat Room (`<Chat />`)
1. **Socket Connection (`useEffect`)**: Ensures socket connection, listens for `connect`, `disconnect`, `chat-history`, `server-message`, `requests-history`, `resources-history`, and emits initial history requests.
2. **Sending a Message (`handleSend`)**: Appends locally with `self: true` (optimistic UI), emits `user-message`, and scrolls smoothly to the bottom.
3. **Resource & Request Attachments**: A sliding drawer lists available (`OPEN`/`LIMITED`) resources for one-tap sharing; messages with `attachment` render structured `<RequestCard />` or `<ResourceCard />` inline.

### C. Map View (`<Map />`)
1. **Socket Listeners (`useEffect`)**: Subscribes to pins, requests, resources, and users histories and live updates.
2. **Tile Rendering**: `<TileLayer />` loads local offline tiles from `${window.location.protocol}//${window.location.hostname}:3001/tiles/{z}/{x}/{y}.png`.
3. **Live Node Locations**:
   - Renders a `"You"` marker from `effectiveUserLocation` (`App.tsx` GPS location or server-stored coordinates for `userId`) and markers for all other online users with coordinates (`u.id !== userId`).
   - Provides a **Pin My Location / Update My Pin** toggle button so any user can tap the map to manually broadcast their node coordinates (`onSetUserLocation`) if GPS is unavailable or denied.
4. **Dropping a Request**: Clicking the map (when not pinning self) opens `<RequestModal />`; submitting emits `create-request`. Active requests are also listed and sorted in `<RequestListPanel />`, filtered alongside markers by the global search bar and filter toggles.

### D. Backend Background Jobs
- **Time-Based Evaluation (`setInterval`)**: Runs every 60 seconds (`EVALUATION_INTERVAL_MS = 60000`).
  - Marks requests `expired` once `Date.now() > expiresAt`.
  - Auto-escalates unresolved requests (excluding `LOW` / priority 5) by 1 level after 60 minutes and 2 levels after 120 minutes, capped at Priority 1 (`CRITICAL`).
  - Broadcasts `request-updated` for modified requests.

### E. Resource Aggregator & Request/Resource Matching
- **Resource Status Updates**: Users tap square resource markers to open `<ResourceCard />` and update status (`OPEN`, `LIMITED`, `CLOSED`), emitting `update-resource` and broadcasting `resource-updated`.
- **Nearby Help Matching**: `<RequestCard />` uses the local Haversine formula and `CATEGORY_RESOURCE_MAP` (`frontend/cosmos/src/utils.ts`) to rank and surface the top 3 nearby resources without external APIs.

### F. Global Critical Alerts (`<AlertBanner />`)
- Listens to `request-created` and `request-updated` at the root `<App />` level and plays a synthesized HTML5 `AudioContext` beep with a slide-down alert banner whenever a Priority 1 (`CRITICAL`) request arrives or escalates.
