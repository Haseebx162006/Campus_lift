# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js App Router + TypeScript + Tailwind CSS + shadcn/ui in `frontend/` (with GSAP + ScrollTrigger, React Three Fiber, and React Bits / Magic UI / Animate UI components).

## Users

Verified COMSATS University Islamabad, Lahore Campus (`@cuilahore.edu.pk`) students and staff commuting between surrounding towns/areas (such as Kasur, Mustafaabad, Chunian) and campus gates, acting as either passengers or student/staff drivers.

## Product Purpose

CampusLift is a verified university carpooling platform that matches commuting students and staff along real driving corridors, coordinates seat bookings safely, and connects confirmed riders through real-time chat. The landing page (`Persuade` mode) introduces CampusLift, explains how the two-stage route matching engine and verified campus-only access work, and invites students to join or offer a ride.

## Positioning

- **Verified campus trust:** Access is restricted strictly to verified `@cuilahore.edu.pk` university emails with Argon2id security and role/driver capability guards.
- **Corridor route matching (not static point names):** Drivers publish real road polylines once via OSRM; SQL Server spatial `STDistance` prefiltering + Python polyline projection scores pickup/drop-off offsets, travel direction, overlap ratio (`>= 60%`), detour limits, and departure window.
- **Race-safe seat booking:** SQL Server stored procedures with atomic seat guards prevent double-booking even when multiple students request the last seat at once.
- **Location privacy:** Exact pickup coordinates are revealed only to confirmed participants within 24 hours of departure; unconfirmed views round coordinates to 3 decimals (~110 m).

## Operating Context

Daily morning and afternoon university commutes across Lahore and neighboring corridors (Kasur -> Mustafaabad -> COMSATS Lahore Main Gate). Mobile and desktop web usage before departure.

## Capabilities and Constraints

- Backend API implemented in FastAPI + SQL Server (`POST /api/v1/auth/*`, `GET/PATCH /api/v1/users/*`, `/api/v1/vehicles/*`, `/api/v1/locations/*`, `/api/v1/rides/*`, `POST /api/v1/matching/search`, `/api/v1/requests/*`).
- This task covers **only the landing page** in `frontend/` (no backend modifications, no fabricated user counts, testimonials, or unbuilt payment promises).

## Brand Commitments

- **Name:** CampusLift
- **Pinned color & pattern (user provided Examify reference):** Clean graph-paper canvas (`#ffffff`, `#f2f7fc`, `24px` `#e3eff9` grid, `#e04f5f` margin detail) with deep slate-navy primary ink (`#172a46` / `#3c5072`), bright highlighter yellow accents (`#f7e64a`), verified green chips (`#1d7a46` / `#e1f3e8`), and dark slate bands (`#0f1a2b`).
- **Requested visual & motion elements:** Cursor-follower words and interactive character lift (`SplitText`) on the main heading, Examify-style icon system, lightweight 3D campus route hero (`@react-three/fiber`), GSAP + ScrollTrigger scroll choreography, and Magic UI components.

## Evidence on Hand

- Architectural blueprint & verified domain examples in `CampusLift_Blueprint.md.pdf` (Kasur -> Mustafaabad -> COMSATS Lahore Main Gate corridor, compatibility scoring components: 30% pickup, 15% drop-off, 25% overlap, 20% time, 10% detour; 3 km pickup / 2 km drop-off corridor radius).
- No live user testimonials, active rider totals, or production photographs exist yet (illustrations/3D visuals and synthetic route demos must be labeled synthetic where shown as examples).

## Product Principles

1. **Trust through verification:** Every interaction reinforces verified `@cuilahore.edu.pk` identity and privacy-first pickup sharing.
2. **Spatial clarity over jargon:** Show how corridor matching works visually rather than burying students in technical terms.
3. **Speed on mobile and desktop:** Responsive, zero-layout-shift transitions that respect `prefers-reduced-motion`.
