# Restaurant OS — Tablet App (Kitchen & Manager)

React Native + Expo tablet app. Landscape-first. Connects to the same backend, auth, and websocket as the web and mobile apps.

## Supported Roles

| Role | Screens |
|------|---------|
| `kitchen` | KDS board only |
| `manager` / `owner` | KDS + Dashboard + Billing |

## Stack

- **Expo SDK 52** + Expo Router v4
- **React Query v5** — server state, cache invalidation
- **Socket.io-client** — same realtime contracts as web/mobile
- **Supabase JS SDK** — auth with AsyncStorage persistence
- **Persistent sidebar navigation** — landscape-first layout

## Setup

```bash
cd tab
cp .env.example .env
# Fill in EXPO_PUBLIC_API_URL, EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY
npm install
npm start -- --android    # or --ios
```

For a fixed kitchen display, use `expo start --no-dev --minify` and open in Expo Go on a locked-down tablet.

## Environment Variables

Same as mobile — same Supabase project, same backend URL.

## Architecture

```
app/
  _layout.tsx           Root — providers + auth guard (dark theme)
  (auth)/login.tsx      Login (dark panel, landscape-optimized)
  (app)/
    _layout.tsx         Persistent left sidebar + Slot
    index.tsx           KDS board (3-column grid)
    dashboard.tsx       Manager dashboard (stats + live orders)
    bill.tsx            Billing management (unpaid/paid tabs)
    account.tsx         Profile + restaurant switcher

src/
  lib/                  Same as mobile (api, socket, supabase, types)
  context/              Same as mobile (Auth, Restaurant)
  hooks/                Same as mobile (useOrders, useRealtimeSync, etc.)
  components/
    ui/                 Spinner, ConnectionBar
    kds/                BatchCard (large, kitchen-distance readable)
    dashboard/          StatCard
```

## KDS Design

- **3-column grid** in landscape
- Cards sorted by priority: `placed → confirmed → preparing`
- Color-coded borders: amber (new), blue (confirmed), orange (cooking), green (ready)
- Action buttons are 56px tall (easily tappable with greasy hands)
- Mark Ready → green primary button

## Realtime Strategy

Same as mobile:
- Socket connects on mount, disconnects on background
- Reconnect → full cache flush via `socket.io.on('reconnect')`

## Kitchen Deployment

Recommended setup for a fixed kitchen display:
1. Android tablet mounted on wall/shelf
2. Install via EAS build (APK)
3. Enable guided access / kiosk mode
4. Set screen timeout to Never
5. Point `.env` at your production backend URL

## Building

```bash
npm install -g eas-cli
eas login
eas build:configure
eas build --platform android --profile production
```
