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

The room creation/joining, multiplayer, physics, rules, account, and database systems are not implemented yet.

## Mobile touch behavior

- The application uses `touch-action: manipulation` for normal controls so a double tap does not zoom the page.
- Gameplay canvases and gameplay scenes reserve `touch-action: none` for future camera and aiming gestures.
- Game interface text and buttons cannot be selected or long-pressed for text selection.
- Input fields, room-code fields, chat inputs, and text areas remain selectable and editable.
- Menu content retains vertical scrolling.
- Action buttons use a single click handler with repeat protection, avoiding overlapping touch and click listeners.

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
