# TraffIQ — Smart Signal Timing & Route Optimizer

Real-time traffic signal synchronization with time-dependent Dijkstra routing. Minimize intersection delays. Optimize every commute.

**Live demo:** https://traffiq-sand.vercel.app ([dashboard](https://traffiq-sand.vercel.app/dashboard))

| 424 | 2,367 | 699 km | 0.27 ms | 99% |
|:---:|:---:|:---:|:---:|:---:|
| signalised intersections | road junctions | of directed road | median route search | of signal wait removed by the corridor optimizer |

## Features

- **Every Chandigarh intersection** — The `/dashboard` map is built from OpenStreetMap: 2,367 road junctions and 3,960 road segments on Chandigarh's major roads, with a traffic signal at each of the 424 intersections (64 of them roundabouts). Routes follow the real roads and one-way rules.
- **Realistic signal plans** — Each intersection runs a two-phase plan (main road / cross road) sized to the roads that meet: 120 s cycles where major roads cross, 90 s elsewhere, with more green for the bigger road.
- **Time-Dependent Dijkstra** — Finds the fastest route for any departure time, using rush-hour slowdowns (IST) and each signal's phase at your predicted arrival, plus two genuinely different alternatives (penalty re-routing; Yen's K-shortest paths is also implemented in the engine).
- **Signal-aware vs signal-blind** — Every trip is compared with the route a navigator that ignores signal timings would pick, showing the time saved.
- **Corridor optimizer** — One click retimes the signals along the selected route so the trip meets green at each one.
- **Manual Signal Override** — Override individual signal colors, change phase timings, green-wave, randomize or reset the whole network.
- **Live Trajectory Playback** — Replay the trip on a simulation clock; the car stops at every red and arrives exactly when predicted.
- **Shareable trips** — Start, destination and departure time live in the URL.

## By the numbers

All figures come from running the app's own engine (`FE/src/engine/`) on the bundled Chandigarh network, not from estimates. Signal timings are modelled (see [Road network data](#road-network-data)), so treat trip and saving figures as simulation results, not field measurements.

**The network**

| Metric | Value |
|--------|------:|
| Road junctions (graph nodes) | 2,367 |
| Directed road segments (graph edges) | 3,960 |
| Directed road length | 699 km |
| Signalised intersections | 424 |
| of which roundabouts | 64 |
| of which match a signal already mapped in OpenStreetMap | 23 |
| Signal cycle lengths | 90 s, or 120 s where major roads meet; 4 s yellow |
| Network data file | 310 KB |

**Routing**, over 1,946 random trips across the city (500 origin/destination pairs at four departure times, trips under 1.5 km skipped)

| Metric | Value |
|--------|------:|
| Average trip | 6.7 km, 16.6 min, 12.7 signals |
| Share of trip time spent waiting at signals | 10% |
| Fastest route, median search time | 0.27 ms (95th percentile 0.50 ms) |
| Fastest route plus two alternatives, median | 1.2 ms |
| Trips where the signal-aware route differs from the signal-blind one | 56% |
| Time saved on those trips, on average | 7.6% |
| Largest saving seen on one trip | 6 min 46 s |
| Replay arrival vs. predicted arrival | within 0.1 s (40 trips checked) |

**Time of day** (same trips, average door-to-door time)

| Departure (IST) | Congestion factor on main roads | Average trip |
|-----------------|:---:|---:|
| 08:30 morning peak | ×1.44 | 18.8 min |
| 13:00 midday | ×1.15 | 15.2 min |
| 18:30 evening peak | ×1.70 | 20.5 min |
| 23:00 night | ×0.90 | 12.1 min |

**Corridor optimizer**, on 97 random midday trips

| Metric | Value |
|--------|------:|
| Signal wait removed along the route | 99% |
| Average trip time | 14.8 min → 13.3 min (−10%) |

**Landing-page junction demo** (one simulated four-way junction, 20 simulated minutes, identical arrivals)

| Controller | Average wait per car |
|------------|---:|
| Fixed timers | 5.4 s |
| Adaptive timing | 3.1 s (−43%) |

**Engineering**

| Metric | Value |
|--------|------:|
| Automated tests | 15 frontend + 9 backend, run by CI on every PR |
| Landing page JavaScript (gzipped) | 82 KB, with three.js (134 KB) loaded only when the 3D scenes are needed |
| Scrolling the landing page / zooming the map | 60 fps in Chrome |

## How It Works

1. **Plot Waypoints** — Select origin and destination using interactive presets or custom map coordinates.
2. **Sync Signal Phases** — Use each intersection's green, yellow and red timings and offsets, plus time-of-day congestion, to predict exactly when you'd reach each signal.
3. **Compute & Navigate** — Calculate minimal-delay routes using dynamic time-dependent costs and track vehicle trajectories live.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, Vite, Tailwind CSS, three.js (`FE/`) |
| Map | [Leaflet.js](https://leafletjs.com/) with [OpenStreetMap](https://www.openstreetmap.org/) tiles |
| Road data | [OpenStreetMap](https://www.openstreetmap.org/copyright) via Overpass API, prebuilt into `FE/src/data/chandigarh-network.json` |
| Routing | Custom time-dependent Dijkstra (binary heap), penalty-based alternatives, Yen's K-shortest paths (`FE/src/engine/`) |
| Backend | Node.js, Express, MongoDB Atlas, Mongoose |
| Authentication | bcrypt password hashing, JWT bearer tokens |
| Persistence | MongoDB (user accounts and per-user signal settings) |
| Hosting | Vercel (static site + serverless API), or Render |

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
│   │   ├── assets/         # Credited Chandigarh photos
│   │   ├── components/     # Landing page sections
│   │   ├── dashboard/      # /dashboard: map, route/signal/metrics panels, auth dialog
│   │   ├── data/           # chandigarh-network.json (generated, committed)
│   │   ├── engine/         # Road graph, time-dependent Dijkstra, alternatives, signal network, trip playback
│   │   ├── hooks/          # Scroll and interaction effects
│   │   ├── three/          # three.js models and 3D scenes for the landing page
│   │   └── lib/            # API client (JWT session) and minimal router
│   ├── test/               # Engine tests (node --test)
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
├── api/index.js            # Vercel serverless entry for the CE-2 API
├── vercel.json             # Vercel build, rewrites and headers
├── .github/workflows/ci.yml  # Lint, tests and build on every PR
├── postman/TraffIQ.postman_collection.json
└── render.yaml
```

## Dashboard

Open `/dashboard` (or **Find the fastest route in Chandigarh** on the landing page). It lands on the Chandigarh map with three panels:

- **Route** — Click the map for start and destination (drag the pins to adjust) or pick a landmark preset such as PGIMER → Chandigarh Railway Station. Points snap to the nearest point on a main road. Choose **Leave now** or a departure time (rush hour is slower). The optimal route and two alternatives are drawn along the real roads with total time, distance, drive time and signal wait, next to what a signal-blind navigator would pick. **Optimize signals for this route** retimes the signals along it; **Share** copies a link to the trip. **Start vehicle** replays the trip on a simulation clock (1–30×) and stops at every red; the arrival time matches the router's prediction.
- **Signals** — Live list of all 424 intersection signals with search (road, sector, junction) and filters (state, manual, retimed, roundabout, OSM-mapped). Use the search box on the map to jump to a junction, or click one on the map or in the list to force red/yellow/green, change its main-road green/yellow/red, or return it to auto. Bulk actions: green wave out of Sector 17, randomize, reset all.
- **Metrics** — Network snapshot (green share, red/yellow, manual overrides, tracked vehicles, queued vehicles) and the drive vs. signal-wait breakdown for the selected route.

Any signal change re-plans the current trip. When signed in, changes autosave to your account; only signals that differ from the default plan are saved. On phones the controls open as a bottom sheet.

## Road network data

`FE/src/data/chandigarh-network.json` is generated from OpenStreetMap by `FE/scripts/build-network.mjs` and committed, so builds don't need network access. To refresh it with the latest OSM data:

```bash
cd FE && npm run build:network
```

How it's built: major roads inside the Chandigarh boundary (trunk → tertiary, link roads, unclassified) are split at junctions into directed segments, respecting one-way streets and roundabouts, and only the largest strongly connected part is kept, so every point can reach every other. Travel times use urban free-flow speeds by road class, multiplied by a time-of-day congestion profile (morning and evening peaks) in the app. Every place where three or more through-roads meet becomes one intersection with one signal; roundabout rings and dual-carriageway crossings are merged so each physical intersection gets a single controller, and slip-lane merges are ignored. Each intersection's approaches are split into a main-road and a cross-road phase by direction, so the two never have green together. OSM currently maps signals at only part of the city's junctions, so the dashboard marks which signals match an OSM-mapped signal and which were placed by TraffIQ. Default timings are modelled, not measured: 120 s cycles where two major roads meet (and at roundabouts), 90 s elsewhere, 4 s yellow, green split by road importance, and uncoordinated offsets.

Road data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the ODbL.

Photos (Wikimedia Commons, resized):
- [Dakshin Marg, Chandigarh (6063)](https://commons.wikimedia.org/wiki/File:Dakshin_Marg_-_NH_5_-_Hallomajra_-_Chandigarh_2016-08-05_6063.JPG) and [(6065)](https://commons.wikimedia.org/wiki/File:Dakshin_Marg_-_NH_5_-_Hallomajra_-_Chandigarh_2016-08-05_6065.JPG) by Biswarup Ganguly, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
- [Chandigarh road at dusk](https://commons.wikimedia.org/wiki/File:Chandigarhroad.JPG) by Pm.madhav, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)
- [Traffic light arrows](https://commons.wikimedia.org/wiki/File:Mumbai_traffic_light_-_Flickr_-_askmeaks.jpg) by Abhishek Singh, [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/)
- [CTU bus, Chandigarh](https://commons.wikimedia.org/wiki/File:CTUbus2.jpg) by Blessonprakash92, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

The 3D models on the landing page (traffic signal, junction, cars, trees, buildings) are built in code with three.js.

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
| DELETE | `/api/signals/:id` | Delete one saved signal for this account |

Signal IDs are the intersection IDs from the road network (`j` + OSM node ID, e.g. `j1429381113`); a plan holds up to 1,000 signals.

Protected endpoints require `Authorization: Bearer <token>`. Request bodies and signal timing values are validated by the API.

## Deploy and test

**Vercel (live demo).** `vercel.json` builds `FE/dist` as the static site and runs the CE-2 API as a serverless function (`api/index.js`) at `/api`. Set `MONGODB_URI` and `JWT_SECRET` in the Vercel project's environment variables to enable login and saving; without them the map, routing and landing page still work and the API answers with a clear "not configured" error. Deploy with `npx vercel deploy --prod`.

**Render.** The repository also includes a Render Blueprint in `render.yaml`. In Render, create a Blueprint from this existing GitHub repository, provide `MONGODB_URI` from MongoDB Atlas, and deploy. The build installs CE-2, builds `FE/dist`, and Render generates `JWT_SECRET`; the service serves both the React app (including `/dashboard`) and `/api` from the same deployed URL. In MongoDB Atlas, allow the Render service to connect to the cluster (use network access rules appropriate for your deployment).

Import `postman/TraffIQ.postman_collection.json` into Postman, set `baseUrl`, then run **Sign up** (or **Log in** if the test account already exists) to store a JWT. For the individual signal demo, run **Save signal settings**, **Get one signal**, **Update one signal position**, then **Delete one signal**. These protected requests use the collection's `signalId` variable (default `j1429381113`, Sukhna Path × Madhya Marg) and only access the signed-in user's saved settings. The browser uses the same-origin `/api` URL; if hosting the frontend separately, build it with `VITE_API_URL=https://your-api.example/api` and set `CLIENT_ORIGIN` on the API service to the exact frontend origin.

Run backend checks with `cd CE-2 && npm test`, and frontend checks with `cd FE && npm run lint && npm test && npm run build`. GitHub Actions runs all of them on every pull request.

Map tiles default to the public OpenStreetMap servers, which are fine for development but not for heavy production use. Before a public launch, set `VITE_TILE_URL` to a keyed tile provider (see `FE/.env.example`).

## Team

| Member | GitHub | Role |
|--------|--------|------|
| Lucifer | [@lucifer230407](https://github.com/lucifer230407) | Core engine, graph model, routing algorithms |
| Taniya | [@taniyaggarwal](https://github.com/taniyaggarwal) | Traffic simulation, map visualization, dashboard UI |
| Himani | [@Himani-batra](https://github.com/Himani-batra) | Landing page, design system, authentication |
