# SNOOKER LEGENDS 3D ONLINE

A mobile-first browser game for 3D online multiplayer snooker.

## Current implementation

The repository currently completes the project foundation and PHASE 2 premium main menu:

- Vite ES module application entry point
- Modular application bootstrap and error handling
- Testable application state store
- Reusable toast component
- Procedural Three.js table preview
- Responsive Thai-language menu with only Create Room and Join Room as primary actions
- Thai utility controls for friends/chat, room notifications, and settings
- Clearly marked sample profile data
- Mobile safe-area and reduced-motion support
- Mobile touch handling that prevents double-tap zoom and text selection without blocking menu scrolling or editable fields
- Landscape-first gameplay with Screen Orientation API locking and Thai portrait rotation fallback
- Genuine WebXR hit-test AR placement with real-world metric table scale and locked placement
- Rear-camera-only permission flow with live `getUserMedia()` video preview and track cleanup

Room creation/joining, lobby readiness, server-authoritative match state, aim synchronization, chat, and fixed-timestep physics are implemented. Account/database persistence and genuine cross-device shared AR anchors require additional providers and credentials.

## Mobile touch behavior

- The application uses `touch-action: manipulation` for normal controls so a double tap does not zoom the page.
- Gameplay canvases and gameplay scenes reserve `touch-action: none` for future camera and aiming gestures.
- Game interface text and buttons cannot be selected or long-pressed for text selection.
- Input fields, room-code fields, chat inputs, and text areas remain selectable and editable.
- Menu content retains vertical scrolling.
- Action buttons use a single click handler with repeat protection, avoiding overlapping touch and click listeners.

## Landscape and AR behavior

- Gameplay requests `screen.orientation.lock('landscape')` after a user interaction.
- Unsupported browsers show a full-screen Thai portrait rotation instruction.
- Gameplay controls and the table use a landscape-first layout with safe-area support.
- WebXR AR uses real hit testing on compatible browsers.
- The AR table uses a 0.283 world-unit scale, representing a 3.66 m external table length and a 0.85 m table height.
- Placement preview follows the detected surface, can be rotated, and locks after confirmation.
- The table, balls, cue, and trajectory objects share one anchored transform.
- Shared AR anchors are not claimed when only WebXR local anchors are available. A compatible cloud/shared-anchor provider and credentials are required for cross-device physical alignment.

## Camera permission behavior

- AR starts with a Thai permission screen before requesting camera access.
- The browser is requested with `facingMode: { exact: "environment" }`.
- Front/selfie cameras are never selected as a fallback.
- If exact rear-camera constraints fail, available video devices are inspected and a rear-facing device is selected where exposed.
- The live rear-camera stream is shown with `autoplay`, `muted`, and `playsinline`.
- Permission denied, no rear camera, camera in use, unsupported browser, and startup failures have Thai error messages.
- Camera tracks are stopped when leaving AR or destroying the game screen.
- Camera access requires HTTPS or a secure localhost context.
- Camera permission does not imply WebXR plane detection support. Unsupported browsers receive a clear limitation and the normal 3D fallback.

## Development

```bash
npm install
npm run dev
```

Open `http://localhost:5173`.

## Validation

```bash
npm test
npm run build
npm run check
```

## Structure

- `src/main.js` - browser entry point
- `src/app.js` - application bootstrap and UI actions
- `src/state/appStore.js` - testable state management
- `src/components/Toast.js` - reusable notification component
- `src/three/TablePreview.js` - Three.js menu preview
- `src/styles/global.css` - global and mobile foundation
- `src/style.css` - premium menu presentation
- `test/` - Node.js tests

## Deployment notes

The Docker image runs the Vite frontend and the Node.js/Socket.IO backend together. A static-only host cannot provide the required persistent WebSocket connections.

### Docker

The repository includes a multi-stage Dockerfile for the current frontend:

```bash
docker build -t snooker-legends-3d .
docker run --rm -p 8080:3001 snooker-legends-3d
```

Open `http://localhost:8080`.

The Docker image serves the Vite production build and manages rooms, live player state, chat, and server-authoritative match physics through Socket.IO.
