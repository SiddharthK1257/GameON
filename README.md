<div align="center">
  <img src="client/public/logo.svg" alt="GameON Logo" width="72" height="72" />
  <h1>GameON</h1>
  <p><strong>A dark, futuristic PC gaming marketplace &amp; social storefront inspired by Steam and Epic Games.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 18" />
    <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
    <img src="https://img.shields.io/badge/Node.js-Express_5-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Express 5" />
    <img src="https://img.shields.io/badge/Turso-libSQL-4FF8B3?style=flat-square&logo=sqlite&logoColor=black" alt="Turso" />
    <img src="https://img.shields.io/badge/Socket.IO-4-010101?style=flat-square&logo=socketdotio&logoColor=white" alt="Socket.IO" />
  </p>
</div>

---

## Overview

**GameON** is a full-stack digital gaming marketplace built with React, TypeScript, Express, Turso (libSQL), and Socket.IO. It delivers a Steam/Epic-inspired storefront experience with 170+ catalogued games, genre spotlight artwork across 18 categories, personalized discovery queues and recommendations, cart & coupon checkout, a personal game library, community hubs, real-time messaging, and an admin console.

---

## Key Features

### Storefront & Discovery
- **Dynamic Home & Storefront**: Featured hero carousel, Trending Games, Best Sellers, New Releases, Coming Soon, Free-to-Play, Special Offers, Recently Viewed, and official News & Announcements.
- **18 Genre Categories with Spotlight Artwork**: Curated game artwork in both the **Spotlight** carousel and **All genres** views with dark gradient overlays, hover zoom, violet glow accents, and per-genre game browsing (`/categories` & `/categories/:slug`).
- **Advanced Store Filtering & Global Search**: Filter by category, price range, free/paid, discount status, minimum rating, and multiplayer support; search across games, users, community groups, posts, and discussions.
- **Discovery Queue & Personalized Recommendations**: Interactive Steam-style discovery queue (`/discover`) and multi-section personalized recommendations (`/recommendations`) driven by library, wishlist, favourites, and feedback signals.
- **Rich Game Detail Pages**: Screenshots gallery, hover trailer previews (`dash.js` DASH streams & YouTube embeds), editions, system requirements, verified-owner reviews, and per-game discussions.

### Commerce, Library & User Account
- **Wishlist, Favourites & Cart**: Price-drop tracking on wishlist items, multi-edition cart support, coupon validation (`WELCOME10`, `GAMEON500`, `SUMMER25`, `FREEGAMES`), and subtotal/discount calculation.
- **Checkout, Orders & Invoices**: Built-in HMAC-signed demo payment gateway (`/checkout`), order history, downloadable plain-text invoices, and refund requests.
- **Library & Downloads**: Playtime and completion-status tracking (`unplayed`, `playing`, `completed`, `abandoned`), activity logs, personal notes, and download/install tracking.
- **Authentication & Security**: JWT sessions stored in `httpOnly` cookies, `bcryptjs` password hashing, brute-force login lockout, NoSQL input sanitization, `helmet`, CORS, and rate limiting.

### Social, Seasonal & Admin
- **Community & Real-Time Social**: Community feed posts with likes/comments, player groups, game discussions, friends management, real-time 1:1/group chat, and live notifications over Socket.IO.
- **Seasonal Theme Toggle**: Instant switch between the default dark neon theme and a snowy Christmas festival theme.
- **Admin Console**: Store analytics, user/role/ban management, game & category management, coupon controls, refund processing, and moderation reports.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite 6, Tailwind CSS, React Router v6, TanStack React Query, Zustand, Axios, Framer Motion, Lucide React, `dashjs`, Socket.IO Client |
| **Backend** | Node.js (ESM), Express 5, Turso/libSQL (`@libsql/client`), Socket.IO, JWT, `bcryptjs`, Multer, Helmet, Zod |

---

## Project Structure

```text
GameON/
├── client/                  # React + Vite + TypeScript frontend
│   ├── public/              # Static assets (logo.svg)
│   └── src/
│       ├── components/      # UI cards, layout, navbar, search, media players, seasonal effects
│       ├── lib/             # Axios client, auth store, theme store, socket, types
│       └── pages/           # Store, Categories, GameDetail, Discover, Library, Cart, Checkout, Admin, etc.
├── server/                  # Express + Turso/libSQL + Socket.IO backend
│   ├── seed/.steam-cache/   # Cached Steam appdetails media metadata for fast seeding
│   └── src/
│       ├── config/          # Turso/libSQL client & adapter (db.js)
│       ├── controllers/     # Auth & user account controllers
│       ├── middleware/      # JWT auth, error handling, sanitization, Multer uploads
│       ├── models/          # Turso model definitions (Game, Category, User, Order, Cart, Library, etc.)
│       ├── routes/          # Modular REST API routes (/api/*)
│       ├── seed/            # Catalog, database seeder & diagnostic scripts
│       └── services/        # Game helpers, review aggregation, Socket.IO realtime
├── .env.example             # Environment variable template
└── package.json             # NPM workspaces configuration
```

---

## Getting Started

### Prerequisites
- **Node.js** 18+ (tested with Node 26)
- **npm**
- No database server needed locally -- the app uses an embedded libSQL file (`database/local.db`, created automatically) or a Turso cloud database via `TURSO_DATABASE_URL`/`TURSO_AUTH_TOKEN`

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/SiddharthK1257/GameON.git
cd GameON
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` into `server/.env` and fill in your values (never commit `.env`):

```bash
cp .env.example server/.env
```

Key variables in `server/.env`:
```env
NODE_ENV=development
PORT=4000
CLIENT_URL=http://localhost:5173
# Turso: leave unset locally for the embedded database/local.db file.
# Production (Render dashboard): TURSO_DATABASE_URL=libsql://... and
# TURSO_AUTH_TOKEN=... (never commit real values)
TURSO_DATABASE_URL=
TURSO_AUTH_TOKEN=
JWT_SECRET=change-me-to-a-long-random-string
JWT_EXPIRES_IN=7d
ADMIN_EMAIL=admin@gameon.dev
ADMIN_PASSWORD=Admin@12345
DEMO_EMAIL=demo@gameon.dev
DEMO_PASSWORD=Demo@12345
```

### 3. Run the Application

Start the backend API (creates tables on boot; auto-seeds on first boot when the `games` table is empty):
```bash
npm --workspace=server run dev
```

In a second terminal, start the frontend dev server:
```bash
npm --workspace=client run dev
```

- **Frontend**: `http://localhost:5173`
- **Backend API**: `http://localhost:4000` (Production Render API: `https://gameon-lr4t.onrender.com`)
- **Database**: Turso/libSQL -- local file `database/local.db` by default; production via `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` in the Render dashboard
- **Health Check**: `GET http://localhost:4000/api/health`

### Deployment Notes (Render Backend + Frontend Hosting)
- Production client builds read `VITE_API_URL` from [`client/.env.production`](client/.env.production) (configured to `https://gameon-lr4t.onrender.com`).
- On Render, set `CLIENT_URL` in your backend environment variables to your deployed frontend URL (comma-separated if multiple) so CORS and Socket.IO allow requests from your frontend, and keep `NODE_ENV=production` so cross-site auth cookies (`SameSite=None; Secure`) work across origins.

---

## Available Scripts

| Workspace | Command | Description |
| :--- | :--- | :--- |
| `server` | `npm --workspace=server run dev` | Start Express server in watch mode |
| `server` | `npm --workspace=server run start` | Start Express server |
| `server` | `npm --workspace=server run seed` | Seed categories, 170 games, users, coupons, reviews & community data |
| `server` | `npm --workspace=server run migrate:miles` | Idempotent in-place catalog & category artwork migration |
| `client` | `npm --workspace=client run dev` | Start Vite dev server on port `5173` |
| `client` | `npm --workspace=client run build` | Type-check (`tsc -b`) and build production bundle |

---

## Demo Credentials

When seeded with default `.env.example` values:
- **Demo User**: `demo@gameon.dev` / `Demo@12345`
- **Admin User**: `admin@gameon.dev` / `Admin@12345`

---

<p align="center">
  Built for gamers — demo marketplace project, not affiliated with Steam or Epic Games.
</p>
