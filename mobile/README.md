# School ERP mobile app

Expo (React Native) app for parents, students, teachers and the director. School admins keep using the web app (`web-2/`).

It talks to the backend directly (`/api`, `x-tenant-id` = school code, bearer token with refresh).

## Run it

1. Start the backend (`backend/`, port 3900).
2. In this folder:

```bash
npm install
npx expo start
```

Press `i` for the iOS simulator or `a` for an Android emulator. For a phone on the same Wi-Fi, set the backend address first, for example:

```bash
EXPO_PUBLIC_API_URL=http://192.168.1.20:3900/api npx expo start
```

## Checks

```bash
npm run typecheck
npm run lint
```

## Layout

- `src/app/` – screens (Expo Router). `(parent)/` holds the parent tabs; `staff.tsx` is the placeholder for teachers and the director.
- `src/lib/` – API client, sign-in session (stored in the keychain), config.
- `src/features/portal/` – family portal API and the child switcher.
- `src/i18n/` – English and Hindi text, date and rupee formatting.
