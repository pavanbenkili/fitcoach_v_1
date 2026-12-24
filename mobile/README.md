# FitCoach — React Native Android

A native Expo / React Native app (no WebView). Uses the same existing NestJS API and user accounts as the website. The backend and Next.js frontend do not need to change.

## Quickest way to get an Android APK (no Android Studio)

1. Open the repository's **Actions → Build FitCoach Android APK** workflow.
2. Open a run triggered by a push to `native-android` or `main`. After the workflow reaches the default branch, it can also be launched with **Run workflow**.
3. Wait for the build to succeed; open the run and download **FitCoach-Android-APK** under Artifacts.
4. Extract the ZIP and transfer `FitCoach-android.apk` to an Android phone. Allow installation from the file manager if prompted.
5. Open FitCoach and use your existing account. New accounts may require admin activation.

The GitHub APK is a standalone release-mode build with bundled JS and Expo's generated debug signing key. It is for internal testing on ARM Android phones, not production distribution. If a previous APK uses a different signing key, Android won't allow an in-place update. Verify your server data is saved before removing the old app, or use the original signing key for a release build.

## Run from source (Windows CMD)

Install Node.js 24 LTS and Git. From your clone:

```cmd
git fetch origin
git switch native-android
git pull --ff-only origin native-android
cd mobile
npm ci
npm start
```

Scan the QR code with a compatible Expo Go Android app. The phone needs to reach the development machine and the backend. If Expo Go doesn't support the project's SDK, use the standalone APK workflow or an EAS build. For native development with Android Studio installed, use `npm run android`.

## API configuration

The default HTTPS API is `https://fitcoach-apiv1.duckdns.org`, the same public URL as the web project's production configuration. Override it locally by copying `.env.example` to `.env.local` and editing `EXPO_PUBLIC_API_URL`. GitHub's Actions repository variable `API_URL` can override the URL in CI. It is compiled into the app, so rebuilding is required when changing it. Never put secrets or tokens in Expo public variables.

The app stores JWT authentication in Expo SecureStore rather than browser storage. The app requires a reachable backend for login, training, and saved workout history.

## EAS cloud build (optional, signed builds)

From `mobile/`:

```cmd
npm ci
npx eas-cli@latest login
npx eas-cli@latest build:configure
npx eas-cli@latest build --platform android --profile preview
```

Complete Expo project linking and Android signing prompts using your own Expo account. The preview profile builds an APK; the production profile builds an AAB. For an update to an already-signed installed app, use the original signing credentials. Never commit the private keystore or credentials.

## Local verification

```cmd
npm ci
npm run check
npm run bundle:android
npx expo prebuild --platform android --clean --no-install
```

The generated `android/` directory is ignored. Build it locally only with a compatible Android SDK and JDK installed. The GitHub workflow installs the required SDK components automatically.

## Features

- Login, signup with pending-approval support, session restoration and secure token storage.
- Onboarding and profile editing, training preferences and equipment selection.
- Today's training dashboard, weekly plan generation, custom plans and exercise library.
- Native exercise GIF previews and form guidance.
- Manual and guided set logging, rest timer, undo, add sets, pause/resume, completion and history.
- Progress charts, records and server insights.
- AI coach chat and explicit apply/dismiss of plan proposals.
- Light and dark appearance, password change and basic admin activation / logs.

## Verify on a physical Android phone

- Sign in with your account, confirm the existing profile loads, and sign out / restore a session.
- Generate or inspect a plan and open a movement preview.
- Start a workout, save a set, close/reopen the app, resume, and finish the session.
- Confirm history and progress change in both mobile and web.
- Send a coach message and inspect any proposal (only apply changes you want).
- Verify keyboard, Android back navigation, small-screen layouts and light/dark appearance.

This is the native Android implementation. Web-only fine-grained appearance palettes, rich chart filters and advanced admin management are not yet mirrored exactly.
