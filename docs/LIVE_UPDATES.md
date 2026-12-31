# Sending live updates

EAS Update sends changes to phones that already have Chillar, without a new install. The app downloads an update when it opens and uses it the next time it is opened.

Only builds made by Expo (`eas build`) receive updates. The development app from `npm run android` loads its code from your computer instead.

Run the commands from `apps/mobile`.

## Once: give Expo the app's settings

Expo doesn't see `.env.local`, so it needs its own copy of the Supabase address and publishable key. Without them the app can't start.

```bash
npx eas-cli@latest env:push --environment preview --environment production
```

Everything in `.env.local` is sent, so check that it holds only the two `EXPO_PUBLIC_` values. Those are already readable inside the app. Never put a secret or service-role key there.

## Make a build

```bash
npx eas-cli@latest build --platform android --profile preview
```

This gives a link to an app file (APK) that can be installed directly. Use `--profile production` for the Play Store.

## Send an update

```bash
npx eas-cli@latest update --channel preview --environment preview --platform android --message "What changed"
```

Use `production` in both places for people who have the Play Store version. Then close and reopen the app twice: once to download, once to use it.

## When a new build is needed

An update can change screens, text and logic. It can't change native code: new native packages, an Expo upgrade, permissions, the icon or the package name.

Expo works this out itself. Each build has a runtime version calculated from its native parts (`"policy": "fingerprint"` in `app.json`), and an update only reaches builds with the same one. If an update doesn't arrive, compare the runtime versions of the build and the update on [expo.dev](https://expo.dev). If they differ, make a new build.
