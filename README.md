# COSMOS

COSMOS is a LAN-first, offline-capable disaster response coordination platform. It allows groups of people co-located on the same Wi-Fi network or mobile hotspot to:

- Chat in a shared global chatroom in real time.
- Mark and coordinate emergency requests on a shared offline map.
- Track community resource availability (hospitals, shelters, water points, etc.).
- Connect nearby devices instantly by scanning a locally generated QR code.
- Share live node locations automatically upon joining over local HTTPS (with a manual map-pin fallback).

## Quick Start

1. **Run the standalone Windows server** (from `backend/`):
   ```powershell
   cd backend
   .\cosmos-server.exe
   ```
2. Or **build and run from source**:
   ```powershell
   cd frontend/cosmos
   npm install
   npm run build
   Remove-Item -Recurse -Force ..\..\backend\public\*
   Copy-Item -Recurse -Force dist\* ..\..\backend\public\

   cd ..\..\backend
   npm install
   npm run dev
   ```
3. Open `https://localhost:3001` on the host machine, or scan the terminal / Dashboard QR code (`https://<LAN-IP>:3001`) from phones on the same Wi-Fi network (accept the one-time self-signed certificate prompt to enable GPS).

Please refer to [`PROJECT.md`](PROJECT.md) for a comprehensive architectural overview, [`FLOW.md`](FLOW.md) for execution flow documentation, and [`decisions.md`](decisions.md) for the technical decision log.
