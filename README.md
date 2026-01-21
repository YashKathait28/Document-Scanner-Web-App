# Doc Scanner (CamScanner-style)

Small full-stack React + Firebase app.

You can sign in, upload an image (PNG/JPEG) or a PDF (first page), and the app auto-detects the main document and applies perspective correction. It shows before/after and saves both files + metadata. A gallery lists previous scans for the signed-in user.

## Tech stack

- Frontend: React (Vite)
- Auth: Firebase Auth (email/password)
- DB: Firestore (`uploads` collection)
- Storage: Firebase Storage (`originals/` + `processed/`)
- Auto-crop: OpenCV.js (loaded via CDN, runs on the client)
- PDF support: `pdfjs-dist` (renders page 1 to a canvas)

## Setup

### 1) Create a Firebase project

In Firebase Console:

1. Create project
2. Enable **Authentication** -> **Email/Password**
3. Create **Firestore Database** (production or test mode)
4. Enable **Storage**

### 2) Configure environment variables

Copy `.env.example` to `.env` and fill it using your Firebase Web App config:

```
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

### 3) Install & run

```
npm install
npm run dev
```

Open: http://localhost:5173

## How auto-crop works (high level)

The pipeline is implemented in `src/utils/opencv.js`:

1. Convert image to grayscale
2. Blur to reduce noise
3. Canny edge detection
4. Find contours
5. Approximate each contour to a polygon (we keep quadrilaterals)
6. Pick the largest 4-point contour (by area)
7. Order points (top-left, top-right, bottom-right, bottom-left)
8. Compute perspective transform and warp to a rectangle

Fail-safe:

- If a confident quadrilateral is not found (or is too small), the app keeps the original and shows a warning.

## Data model

Firestore: `uploads/{uploadId}`

- `userId`
- `filename`
- `status` (`done` or `warning`)
- `warning`
- `originalUrl`, `processedUrl`
- `originalPath`, `processedPath`
- `createdAt`, `updatedAt`

## Security rules

This repo includes:

- `firestore.rules`: per-user document access on `uploads`
- `storage.rules`: per-user read/write on `originals/{uid}/...` and `processed/{uid}/...`

To apply them, paste into Firebase Console Rules (or wire them via Firebase CLI if you add it).

## Notes / limitations

- Zoom/pan is currently basic (scroll/overflow). You can enhance it later.
- Multi-document detection is not implemented yet.
