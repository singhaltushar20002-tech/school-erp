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

### Testing on a phone

Use Expo Go (App Store / Play Store), signed in to the same Expo account as `npx expo login`. Point the app at this computer's network address, and the backend's file store too, or receipts and attachments (signed MinIO links) won't open on the phone:

```bash
# backend/.env.local, then restart the backend
S3_ENDPOINT=http://<this-mac-ip>:9000
```

Online payments open Razorpay's checkout inside the app (`react-native-webview`); UPI links go to the phone's UPI apps.

## Push notifications

Every in-app notification the school sends (fees due, homework, diary notes, results, notices…) also goes to the phones its recipients are signed in on. The app registers the phone after sign-in (`PUT /notifications/devices`) and forgets it on sign-out; the backend sends through Expo's push service (`push_devices` table, `deliver-push` job, logged in the communication log as channel `push`). Tapping a notification opens the matching screen.

Push needs the app linked to an Expo project once:

```bash
npx eas-cli login
npx eas-cli init     # writes extra.eas.projectId into app.json
```

Expo Go on iPhone receives pushes; Android needs a development or store build.

## Store builds

`eas.json` has three profiles: `development` (a dev client), `preview` (internal install; an APK on Android) and `production` (App Store / Play Store, build numbers counted by EAS). Set `EXPO_PUBLIC_API_URL` in `preview` and `production` to the real server first, then:

```bash
npx eas-cli build --profile preview --platform all
npx eas-cli build --profile production --platform all
npx eas-cli submit --platform ios      # TestFlight; needs an Apple Developer account
npx eas-cli submit --platform android  # Play Console; needs a Google Play developer account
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
