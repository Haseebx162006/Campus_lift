# CampusLift

**CampusLift** is a verified university carpooling platform built for **COMSATS University Islamabad, Lahore Campus** (`@cuilahore.edu.pk` students and staff). Instead of matching commuters only on static pickup/drop-off names, CampusLift matches drivers and passengers **along real driving corridors** using SQL Server `GEOGRAPHY` spatial queries and Python polyline scoring, with race-safe atomic seat booking and real-time WebSocket chat.

---

## Key Features

- **Verified Campus Trust & Security**
  - Registration and access restricted strictly to `@cuilahore.edu.pk` email addresses.
  - **Argon2id** password hashing, login lockout after 5 failed attempts (15 minutes), email verification, and SHA-256 hashed password-reset tokens.
  - Short-lived HS256 JWT access tokens (15 min) paired with opaque SHA-256 hashed refresh tokens in `HttpOnly; SameSite=Strict` cookies (14 days) featuring token rotation and family-wide reuse theft revocation.
- **Driver Verification & Admin Console**
  - New accounts start in passenger mode (`can_drive = False`).
  - Users register an active vehicle and submit a driver request; Admins review and approve/reject requests via `/admin` before drivers can publish rides.
- **Two-Stage Spatial Corridor Matching**
  - Drivers publish road routes once via **OSRM** (`/route/v1/driving/...`) with Ramer-Douglas-Peucker simplification (falling back to 250 m densified straight segments when OSRM is unconfigured or unreachable).
  - **Stage 1 (SQL Server Spatial Prefilter):** Filters scheduled rides with available seats within ±30 min of desired departure using `GEOGRAPHY::STDistance` (within 3,000 m of pickup and 2,000 m of drop-off).
  - **Stage 2 (Python Polyline Scoring):** Enforces forward travel direction, corridor overlap ratio (`>= 60%`), and detour limits, computing a weighted **0–100 compatibility score**:
    - `30%` Pickup proximity
    - `15%` Drop-off proximity
    - `25%` Corridor overlap ratio
    - `20%` Departure time closeness
    - `10%` Low detour
- **Race-Safe Atomic Seat Booking**
  - SQL Server stored procedures (`usp_AcceptRideRequest`, `usp_CancelBooking`, `usp_CancelRide`) run inside transactions with `UPDLOCK, ROWLOCK` row locks and automatic retry on deadlock error `1205` to prevent overbooking on concurrent requests.
- **Location Privacy**
  - Coordinates are rounded to 3 decimal places (~110 m) for unconfirmed viewers; exact pickup coordinates are revealed only to confirmed participants within 24 hours of departure.
- **Real-Time Chat & Notifications**
  - Persistent WebSocket endpoint (`/api/v1/ws`) supporting live delivery/read receipts, typing indicators, cursor-paginated message history, and offline `NewMessage` notifications.

---

## Tech Stack & Architecture

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Next.js 16.5 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, Leaflet, Lucide Icons, GSAP, Motion, React Three Fiber |
| **Backend** | FastAPI (Python 3.14), Pydantic v2 / `pydantic-settings`, SlowAPI, Uvicorn |
| **Database** | Microsoft SQL Server (`GEOGRAPHY` spatial types, stored procedures), SQLAlchemy 2.1, `mssql-python`, Alembic |
| **Auth & Security** | `argon2-cffi` (Argon2id), `pyjwt` (HS256), `HttpOnly; SameSite=Strict` refresh cookies |
| **Maps & Routing** | OSRM driving API + Leaflet / OpenStreetMap |
| **Testing** | `pytest` + `httpx` (FastAPI `TestClient`), ESLint + Next.js build |

### Request & WebSocket Flow

```text
Browser
  ├── HTTP (/api/v1/*) ───────▶ Next.js Proxy (src/app/api/v1/[...path]/route.ts) ──▶ FastAPI Backend
  └── WebSocket (/api/v1/ws) ─▶ Runtime URL from /api/ws-config ────────────────────▶ FastAPI WebSocket
                                                                                            │
                                                                                   SQL Server (GEOGRAPHY,
                                                                                   Stored Procs, 17 Tables)
```

---

## Repository Structure

```text
Campuslift/
├── backend/
│   ├── alembic/                 # Alembic migrations & stored procedures
│   ├── core/                    # Settings, JWT/Argon2 security, FastAPI dependencies, rate limiter
│   ├── db/                      # SQLAlchemy engine & session dependency
│   ├── matching/                # Geometry helpers (Haversine, WKT, RDP) & 5-factor scoring engine
│   ├── Models/                  # SQLAlchemy ORM models (16 domain models + alembic_version)
│   ├── repositories/            # Raw SQL, GEOGRAPHY queries, and stored-procedure wrappers
│   ├── routes/                  # FastAPI routers (auth, users, admin, vehicles, locations, rides, matching, requests, chat)
│   ├── schemas/                 # Pydantic request/response & WebSocket event schemas
│   ├── services/                # Business logic, OSRM route builder, WebSocket ConnectionManager
│   ├── tests/                   # Pytest unit & integration suite
│   ├── Dockerfile               # Production container (runs alembic upgrade head + uvicorn)
│   └── main.py                  # FastAPI app factory & /health endpoint
├── frontend/
│   ├── public/                  # Self-hosted fonts & static assets
│   ├── src/
│   │   ├── app/
│   │   │   ├── (app)/           # Authenticated app routes (dashboard, search, rides, requests, chat, vehicles, locations, profile, users, admin)
│   │   │   ├── api/             # Server-side /api/v1/[...path] reverse proxy & /api/ws-config endpoint
│   │   │   ├── login/           # Sign in & registration
│   │   │   ├── verify-email/    # Email verification
│   │   │   ├── reset-password/  # Password reset flow
│   │   │   └── page.tsx         # Public landing page
│   │   ├── components/          # Auth/Chat contexts, AppShell, Leaflet PinMap, matching/booking UI, landing sections
│   │   ├── data/                # Corridor demonstration data
│   │   └── lib/                 # Typed API client with automatic token refresh & auth helpers
│   ├── Dockerfile               # Multi-stage Node 22 Alpine standalone build
│   ├── next.config.ts           # Standalone output & Turbopack config
│   └── package.json
├── DESIGN.md                    # Visual design tokens & palette specification
└── PRODUCT.md                   # Product scope, positioning, and domain notes
```

---

## Getting Started (Local Development)

### Prerequisites

- **Python** `3.14` and [`uv`](https://docs.astral.sh/uv/)
- **Node.js** `22+` and `npm`
- **Microsoft SQL Server** instance (with ODBC / `mssql-python` support)

### 1. Backend Setup

```bash
cd backend
uv sync
```

Create `backend/.env` with your environment configuration (see `backend/core/config.py` for all available settings):

```env
DATABASE_URL=mssql+mssqlpython://<user>:<password>@<host>:<port>/<database>
JWT_SECRET_KEY=change-this-in-production
ALLOWED_EMAIL_DOMAIN=cuilahore.edu.pk
FRONTEND_URL=http://localhost:3000
COOKIE_SECURE=false

# Optional: OSRM driving route service (falls back to densified straight segments if omitted)
OSRM_BASE_URL=

# Optional: Gmail API OAuth 2.0 credentials for verification, password reset & ride notification emails
# (falls back to logging links when omitted)
GMAIL_CLIENT_ID=
GMAIL_CLIENT_SECRET=
GMAIL_REFRESH_TOKEN=
GMAIL_SENDER_EMAIL=
GMAIL_SENDER_NAME=CampusLift
```

Run database migrations and start the FastAPI server:

```bash
uv run alembic upgrade head
uv run uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Verify the API is running:

- Health check: `GET http://localhost:8000/health`
- Interactive OpenAPI docs: `http://localhost:8000/docs`

### 2. Frontend Setup

```bash
cd frontend
npm install
```

Optionally configure `frontend/.env.local` (defaults to `http://127.0.0.1:8000` when unset):

```env
BACKEND_URL=http://127.0.0.1:8000
# Optional explicit WebSocket base URL (otherwise derived from BACKEND_URL at runtime)
# NEXT_PUBLIC_WS_URL=ws://127.0.0.1:8000
```

Start the Next.js development server:

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## Docker Deployment

Both services include production `Dockerfile`s:

- **Backend** (`backend/Dockerfile`): Installs `unixodbc` and Python dependencies via `uv`, runs `alembic upgrade head`, and starts `uvicorn main:app` on port `8000`.
  ```bash
  docker build -t campuslift-backend ./backend
  docker run -p 8000:8000 --env-file ./backend/.env campuslift-backend
  ```
- **Frontend** (`frontend/Dockerfile`): Multi-stage Node 22 Alpine build using Next.js `output: "standalone"` on port `3000`.
  ```bash
  docker build -t campuslift-frontend ./frontend
  docker run -p 3000:3000 -e BACKEND_URL=http://host.docker.internal:8000 campuslift-frontend
  ```

---

## API Overview

| Group | Base Path | Highlights |
| :--- | :--- | :--- |
| **Health** | `/health` | Basic liveness check |
| **Auth** | `/api/v1/auth` | `register`, `verify-email`, `resend-verification`, `login`, `refresh`, `logout`, `logout-all`, `forgot-password`, `reset-password` |
| **Users** | `/api/v1/users` | `GET/PATCH /me`, `POST /me/enable-driver`, `POST/GET /me/driver-request`, `GET /{user_id}` |
| **Admin** | `/api/v1/admin` | `GET /stats`, driver request `approve`/`reject`, user search, `block`/`unblock`, delete |
| **Vehicles** | `/api/v1/vehicles` | Driver vehicle CRUD |
| **Locations** | `/api/v1/locations` | Spatial nearby search, `/campuses`, create & delete user pins |
| **Rides** | `/api/v1/rides` | Create, browse, `/mine`, detail, update, `start`, `complete`, `cancel`, `passengers` |
| **Matching** | `/api/v1/matching` | `POST /search` (rate-limited two-stage corridor matching) |
| **Booking Requests** | `/api/v1` | `POST /rides/{ride_id}/requests`, `/requests/incoming`, `/requests/mine`, `accept`, `reject`, `cancel` |
| **Chat (WS)** | `/api/v1/ws` | WebSocket real-time messaging, read receipts, typing indicators, history, conversation list |

---

## Testing & Linting

### Backend (`pytest`)

```bash
cd backend
uv run pytest
```

Test modules in `backend/tests/` cover auth & token theft revocation, admin workflows, vehicles & spatial locations, OSRM route builder & fallback, polyline geometry & scoring, SQL Server `GEOGRAPHY` matching integration, ride lifecycle & privacy rounding, concurrent atomic seat booking, and WebSocket chat.

### Frontend (`eslint` & production build)

```bash
cd frontend
npm run lint
npm run build
```
