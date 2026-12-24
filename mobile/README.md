# Restaurant OS — Mobile App (Waiter)

React Native + Expo app for waiter handhelds. Connects to the same backend, auth, and websocket infrastructure as the web app.

## Supported Roles

| Role | Experience |
|------|-----------|
| `waiter` | Tables overview → POS order entry → Cart submit |
| `kitchen` | Realtime kitchen queue (KDS) |
| `manager` / `owner` | Tables overview + KDS access |

## Stack

- **Expo SDK 52** + Expo Router v4
- **React Query v5** — server state, cache invalidation
- **Socket.io-client** — realtime sync (same events as web)
- **Supabase JS SDK** — auth with AsyncStorage session persistence
- **AsyncStorage** — cart crash recovery, active table, restaurant preference
- **SecureStore** — auth token (handled by Supabase SDK automatically)

## Setup

```bash
cd mobile
cp .env.example .env
# Fill in EXPO_PUBLIC_API_URL, EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY
npm install
npm start
```

Use the **Expo Go** app on your phone to scan the QR code. For production builds use `eas build`.

## Environment Variables

| Variable | Description |
|----------|-------------|
| `EXPO_PUBLIC_API_URL` | Your backend Express server URL (e.g. `http://192.168.1.10:3000`) |
| `EXPO_PUBLIC_SUPABASE_URL` | Same Supabase project URL as the web app |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Same Supabase anon key as the web app |

## Architecture

```
app/
  _layout.tsx           Root — providers + auth guard
  (auth)/login.tsx      Email/password login
  (app)/
    _layout.tsx         Role-based bottom tab navigation
    index.tsx           Tables screen (all roles)
    pos.tsx             POS order entry (waiter only)
    kds.tsx             Kitchen queue (kitchen + manager)
    account.tsx         Profile + sign out

src/
  lib/
    supabase.ts         Supabase client (AsyncStorage session)
    api.ts              Fetch wrapper with token + timeout
    socket.ts           Socket.io singleton
    storage.ts          AsyncStorage helpers (cart, table)
    queryClient.ts      React Query configuration
    types.ts            Domain types (mirror of backend schema)
  context/
    AuthContext.tsx      Supabase session + signIn/signOut
    RestaurantContext.tsx Active restaurant + role resolution
  hooks/
    useOrders.ts         Order CRUD mutations
    useMenu.ts           Menu items query
    useTables.ts         Tables query
    useRealtimeSync.ts   Socket event → React Query invalidation
    useSocketStatus.ts   Connection status (connected/reconnecting/disconnected)
  components/
    ui/                  Button, Spinner, Badge, ConnectionBanner
    pos/                 TableGrid, CategoryBar, MenuGrid, CartSheet
    kds/                 BatchCard
```

## Realtime Strategy

- Socket connects on mount, disconnects on app background (battery efficiency)
- On foreground resume: reconnect + flush all relevant React Query caches
- `socket.io.on('reconnect')` triggers full cache invalidation
- Events consumed: `orders-updated`, `inventory-updated`, `tables-updated`

## Offline/Crash Resilience

- Cart persisted to AsyncStorage on every change (TTL: 2 hours)
- Cart restored on table re-selection after crash
- Idempotency key stored with cart — prevents duplicate orders on retry
- Session persisted by Supabase SDK (survives app kill/restart)

## Building for Production

```bash
# Install EAS CLI
npm install -g eas-cli
eas login

# Configure
eas build:configure

# Build for Android
eas build --platform android --profile production

# Build for iOS
eas build --platform ios --profile production
```
