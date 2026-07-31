# PDF Highlighter

A full-stack app where users create an account, paste a link to any PDF (or
upload one), read it in the browser, and draw freehand highlights anywhere on
any page — saved permanently to their account. A "My PDFs" history lists
everything they've added, with all their highlights intact.

## How it works

- **Backend** — Node.js + Express + MongoDB. Handles signup/login (JWT +
  bcrypt), stores PDF metadata, and stores highlight strokes as normalized
  point arrays. When a user pastes a link, the **server downloads the PDF**
  itself (not the browser) and keeps a local copy — this sidesteps CORS
  issues that would otherwise block rendering a PDF hosted on someone else's
  domain, and means the highlight still works even if the original link
  later disappears.
- **Frontend** — React (Vite). Renders PDFs with `pdf.js`, and layers a
  transparent `<canvas>` on top of each page for drawing. Highlight strokes
  are stored as coordinates normalized to 0–1 relative to the page, so they
  stay perfectly aligned at any zoom level or screen size (responsive/mobile
  included).

## Project structure

```
pdf-highlighter/
  backend/     Express API, MongoDB models, PDF file storage
  frontend/    React app (Vite)
```

## Prerequisites

- Node.js 18+
- A MongoDB database — either local (`mongod`) or a free
  [MongoDB Atlas](https://www.mongodb.com/atlas) cluster (recommended, since
  it needs no local install and works with any hosting provider).

## 1. Backend setup

```bash
cd backend
npm install
copy .env.example .env
```

Edit `.env`:

```
PORT=5000
MONGO_URI=mongodb+srv://<user>:<password>@<cluster>/pdf_highlighter
JWT_SECRET=<generate a long random string>
JWT_EXPIRES_IN=7d
CLIENT_ORIGIN=http://localhost:5173
MAX_PDF_SIZE_MB=50
```

Generate a strong `JWT_SECRET`, e.g.:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Run it:

```bash
npm run dev      # with nodemon, auto-restarts
# or
npm start
```

The API runs at `http://localhost:5000`. Health check: `GET /api/health`.

## 2. Frontend setup

```bash
cd frontend
npm install
cp .env.example .env
```

Edit `.env` if your API isn't on the default port:

```
VITE_API_BASE_URL=http://localhost:5000/api
```

Run it:

```bash
npm run dev
```

Open `http://localhost:5173`.

## How the highlighting works (for reference)

- Each page gets a `<canvas>` for the rendered PDF and a second, transparent
  `<canvas>` on top for drawing.
- While drawing, pointer/touch positions are captured and normalized to the
  page's current on-screen size (`0..1` range), so a highlight drawn at any
  zoom level lands in the same relative spot later.
- On pointer-up, the finished stroke is POSTed to
  `POST /api/pdfs/:id/highlights` and saved with its page number, points,
  color, and thickness.
- Eraser mode hit-tests the pointer position against each saved stroke's
  path and deletes any stroke it's dragged over
  (`DELETE /api/pdfs/:id/highlights/:highlightId`), or "Clear page" wipes an
  entire page in one call.
- On reload, `GET /api/pdfs/:id/highlights` returns every stroke, grouped by
  page, and they're redrawn on top of the rendered PDF automatically.

## API summary

| Method | Route | Description |
|---|---|---|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Log in, returns JWT |
| GET | `/api/auth/me` | Current user (requires auth) |
| GET | `/api/pdfs` | List the logged-in user's PDF history |
| POST | `/api/pdfs/link` | Add a PDF from a URL (server downloads it) |
| POST | `/api/pdfs/upload` | Add a PDF via file upload (multipart) |
| GET | `/api/pdfs/:id` | Get one PDF's metadata |
| GET | `/api/pdfs/:id/file` | Stream the actual PDF binary |
| PATCH | `/api/pdfs/:id` | Update title / page count |
| DELETE | `/api/pdfs/:id` | Delete a PDF and its highlights |
| GET | `/api/pdfs/:id/highlights` | List all highlights for a PDF |
| POST | `/api/pdfs/:id/highlights` | Save a new highlight stroke |
| DELETE | `/api/pdfs/:id/highlights/:hid` | Delete one stroke (eraser) |
| DELETE | `/api/pdfs/:id/highlights?page=N` | Clear all strokes on a page |

All `/api/pdfs/*` routes require `Authorization: Bearer <token>`.

## Deploying

- **Backend**: any Node host (Render, Railway, Fly.io, a VPS). Point
  `MONGO_URI` at Atlas, set `CLIENT_ORIGIN` to your deployed frontend's URL,
  and make sure the `uploads/` folder persists (use a persistent disk, or
  swap the storage layer for S3/Cloudinary for a stateless deploy — see
  "Production notes" below).
- **Frontend**: any static host (Vercel, Netlify, Cloudflare Pages). Set
  `VITE_API_BASE_URL` to your deployed backend's `/api` URL and run
  `npm run build`; deploy the `dist/` folder.

## Production notes / suggested improvements

- **File storage**: PDFs are currently saved to `backend/uploads/` on disk.
  That's fine for a single server, but for serverless or multi-instance
  hosting, swap this for S3-compatible object storage (the only code to
  change is in `pdfController.js`).
- **Auth tokens**: JWTs are stored in `localStorage` for simplicity. For
  stronger XSS protection, move to an httpOnly cookie-based session.
- **Large PDFs**: pages currently all render at once. For very long
  documents, consider virtualizing the page list (render only pages near the
  viewport) using something like `react-window`.
- **Rate limiting**: add rate limiting (e.g. `express-rate-limit`) to the
  auth and link-fetching endpoints before going to production, since the
  link endpoint makes the server fetch arbitrary URLs.
