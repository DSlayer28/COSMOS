# COSMOS Frontend (`frontend/cosmos`)

React 19 + TypeScript + Vite + Tailwind CSS v4 frontend for the COSMOS LAN disaster response platform.

## Scripts

```powershell
npm install       # Install dependencies
npm run dev       # Start Vite dev server (connects to backend on port 3001)
npm run build     # Type-check and build production bundle to dist/
npm run lint      # Run ESLint
npm run preview   # Preview production build
```

## Deploying to Backend Static Assets

The Express backend serves the compiled frontend from `backend/public/` (and `pkg` bundles `backend/public/**/*` into `cosmos-server.exe`). After running `npm run build`, sync `dist/` into `backend/public/`:

```powershell
Remove-Item -Recurse -Force ..\..\backend\public\*
Copy-Item -Recurse -Force dist\* ..\..\backend\public\
```
