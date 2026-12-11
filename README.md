# TraffIQ — Smart Signal Timing & Route Optimizer

Real-time traffic signal synchronization with time-dependent Dijkstra routing. Minimize intersection delays. Optimize every commute.

## Features

- **Every Chandigarh intersection** — The `/dashboard` map is built from OpenStreetMap: 2,367 road junctions and 3,960 road segments on Chandigarh's major roads, with a traffic signal at each of the 424 intersections (64 of them roundabouts). Routes follow the real roads and one-way rules.
- **Dynamic Signal Sync** — Real-time simulation of live signal states, countdowns, green phase durations, and offsets at every intersection.
- **Time-Dependent Dijkstra** — Computes the fastest route using each signal's phase at your predicted arrival time, plus two genuinely different alternatives (penalty re-routing; Yen's K-shortest paths is also implemented in the engine).
- **Manual Signal Override** — Instantly override individual signal colors, modify phase timings, or randomize the entire network.
- **Live Trajectory Playback** — Animate virtual vehicles along calculated routes with real-time signal detection and stopping behavior.

## How It Works

1. **Plot Waypoints** — Select origin and destination using interactive presets or custom map coordinates.
2. **Sync Signal Phases** — Fetch active green, yellow, and red cycle lengths with arrival time offsets across all 40 intersections.
3. **Compute & Navigate** — Calculate minimal-delay routes using dynamic time-dependent costs and track vehicle trajectories live.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, Vite, Tailwind CSS (`FE/`) |
| Map | [Leaflet.js](https://leafletjs.com/) with [OpenStreetMap](https://www.openstreetmap.org/) tiles |
| Road data | [OpenStreetMap](https://www.openstreetmap.org/copyright) via Overpass API, prebuilt into `FE/src/data/chandigarh-network.json` |
| Routing | Custom time-dependent Dijkstra (binary heap), penalty-based alternatives, Yen's K-shortest paths (`FE/src/engine/`) |
| Backend | Node.js, Express, MongoDB Atlas, Mongoose |
| Authentication | bcrypt password hashing, JWT bearer tokens |
| Persistence | MongoDB (user accounts and per-user signal settings) |

## Getting Started

### Run Locally

1. Install Node.js 20.19+ (or 22.12+) and create a MongoDB Atlas database.
2. Configure and start the API:

```bash
git clone https://github.com/lucifer230407/Traffic-light-timing-route-optimiser.git
cd Traffic-light-timing-route-optimiser/CE-2
cp .env.example .env
# Set MONGODB_URI and a random JWT_SECRET (at least 32 characters) in .env
npm install
npm start            # API on http://localhost:3000
```

3. Build or run the React frontend (in a second terminal):

```bash
cd FE
npm install
npm run dev          # http://localhost:5173, proxies /api to :3000
# or: npm run build  # then open http://localhost:3000, served by Express
```

`/` is the landing page and `/dashboard` is the Chandigarh route optimizer. The dashboard works as a guest (changes stay in the tab); log in to save your signal plan to MongoDB.

## Project Structure

```
├── FE/                     # Main site: React + Vite + Tailwind
│   ├── scripts/
│   │   └── build-network.mjs  # Downloads Chandigarh roads + signals from OSM and builds the network
│   ├── src/
│   │   ├── components/     # Landing page sections
│   │   ├── dashboard/      # /dashboard: map, route/signal/metrics panels, auth dialog
│   │   ├── data/           # chandigarh-network.json (generated, committed)
│   │   ├── engine/         # Road graph, time-dependent Dijkstra, alternatives, signal network
│   │   └── lib/            # API client (JWT session) and minimal router
│   └── dist/               # Production build (served by CE-2)
├── CE-2/                   # Express + MongoDB API; also serves FE/dist
│   ├── src/
│   │   ├── config/         # MongoDB connection
│   │   ├── controllers/    # Auth and signal logic
│   │   ├── middleware/     # JWT authentication
│   │   ├── models/         # Mongoose schemas
│   │   ├── routes/         # REST endpoints
│   │   ├── app.js
│   │   └── server.js
│   └── test/
├── CE-1/                   # Original vanilla-JS app (superseded by FE, no longer served)
├── postman/TraffIQ.postman_collection.json
└── render.yaml
```

## Dashboard

Open `/dashboard` (or **Find the fastest route in Chandigarh** on the landing page). It lands on the Chandigarh map with three panels:

- **Route** — Click the map for start and destination (drag the pins to adjust) or pick a landmark preset such as PGIMER → Chandigarh Railway Station. Points snap to the nearest main-road junction. The optimal route and two alternatives are drawn along the real roads with total time, distance, drive time and signal wait. **Start vehicle** replays the trip on a simulation clock (1–30×) and stops at every red; the arrival time matches the router's prediction.
- **Signals** — Live list of all 424 intersection signals with search (road, sector, junction) and filters (state, manual, roundabout, OSM-mapped). Click a signal on the map or in the list to force red/yellow/green, change its green/yellow/red durations, or return it to auto. Bulk actions: green wave out of Sector 17, randomize, reset all.
- **Metrics** — Network snapshot (green share, red/yellow, manual overrides, tracked vehicles, queued vehicles) and the drive vs. signal-wait breakdown for the selected route.

Any signal change re-plans the current trip. When signed in, changes autosave to your account.

## Road network data

`FE/src/data/chandigarh-network.json` is generated from OpenStreetMap by `FE/scripts/build-network.mjs` and committed, so builds don't need network access. To refresh it with the latest OSM data:

```bash
cd FE && npm run build:network
```

How it's built: major roads inside the Chandigarh boundary (trunk → tertiary, link roads, unclassified) are split at junctions into directed segments, respecting one-way streets and roundabouts, and only the largest strongly connected part is kept, so every point can reach every other. Travel times use urban free-flow speeds by road class. Every place where three or more through-roads meet becomes one intersection with one signal; roundabout rings and dual-carriageway crossings are merged so each physical intersection gets a single controller, and slip-lane merges are ignored. OSM currently maps signals at only part of the city's junctions, so the dashboard marks which signals match an OSM-mapped signal and which were placed by TraffIQ. All signals start on a 30 s green / 5 s yellow / 25 s red cycle with uncoordinated offsets.

Road data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the ODbL.

## Authentication

Account records and bcrypt-hashed passwords are stored in MongoDB. Signup and login (from the dashboard header) return a seven-day JWT; the browser stores the token for authenticated API requests. Each signed-in user has their own MongoDB traffic signal settings.

## API

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | `/api/health` | Deployment health check |
| POST | `/api/auth/signup` | Create an account and return a JWT |
| POST | `/api/auth/login` | Sign in and return a JWT |
| GET | `/api/auth/me` | Return the authenticated account |
| GET | `/api/signals` | Load this account's saved signal settings |
| PUT | `/api/signals` | Save this account's signal settings |
| GET | `/api/signals/:id` | Get one saved signal for this account |
| PATCH | `/api/signals/:id` | Update a signal's position or timing |

Signal IDs are the intersection IDs from the road network (`j` + OSM node ID, e.g. `j1431072917`); a plan holds up to 1,000 signals.
| DELETE | `/api/signals/:id` | Delete one saved signal for this account |

Protected endpoints require `Authorization: Bearer <token>`. Request bodies and signal timing values are validated by the API.

## Deploy and test

The repository includes a Render Blueprint in `render.yaml`. In Render, create a Blueprint from this existing GitHub repository, provide `MONGODB_URI` from MongoDB Atlas, and deploy. The build installs CE-2, builds `FE/dist`, and Render generates `JWT_SECRET`; the service serves both the React app (including `/dashboard`) and `/api` from the same deployed URL. In MongoDB Atlas, allow the Render service to connect to the cluster (use network access rules appropriate for your deployment).

Import `postman/TraffIQ.postman_collection.json` into Postman, set `baseUrl`, then run **Sign up** (or **Log in** if the test account already exists) to store a JWT. For the individual signal demo, run **Save signal settings**, **Get one signal**, **Update one signal position**, then **Delete one signal**. These protected requests use the collection's `signalId` variable (default `s1`) and only access the signed-in user's saved settings. The browser uses the same-origin `/api` URL; if hosting the frontend separately, build it with `VITE_API_URL=https://your-api.example/api` and set `CLIENT_ORIGIN` on the API service to the exact frontend origin.

Run backend checks with `cd CE-2 && npm test`, and frontend lint/build with `cd FE && npm run lint && npm run build`.

## Team

| Member | GitHub | Role |
|--------|--------|------|
| Lucifer | [@lucifer230407](https://github.com/lucifer230407) | Core engine, graph model, routing algorithms |
| Taniya | [@taniyaggarwal](https://github.com/taniyaggarwal) | Traffic simulation, map visualization, dashboard UI |
| Himani | [@Himani-batra](https://github.com/Himani-batra) | Landing page, design system, authentication |
