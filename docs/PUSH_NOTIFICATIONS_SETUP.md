# Setting up push notifications

The code is done, but it stays quiet until these steps are. They need accounts, so a person has to do them once. Android needs a free Expo account and a free Firebase project. iOS also needs a paid Apple Developer account.

Until then the app works as before, and shows nothing about notifications.

## Before you start

The Android package name is `com.chillar.app`, in `apps/mobile/app.json` under `android.package`. Firebase is tied to this name, and the Play Store never lets you change it after publishing.

## Android

Run the commands from `apps/mobile`.

1. **Expo.** Done: `app.json` has the project ID.
2. **Firebase app.** Done: `google-services.json` is in `apps/mobile`, and `app.json` points to it. It may be committed.
3. **Firebase key.** In the [Firebase console](https://console.firebase.google.com), open Project settings > Service accounts and choose "Generate new private key". Keep this file private: anyone who has it can send notifications as Chillar. **Never commit it.**
4. **Give the key to Expo.** Run `npx eas-cli@latest credentials` and choose Android > production > Google Service Account > Manage your Google Service Account Key for Push Notifications (FCM V1) > Set up > Upload a new service account key.
5. **Build again.** Run `npx expo prebuild --platform android --clean`, then `npm run android` from the top folder. `--clean` replaces the generated `android` folder.

## Try it

1. Sign in on the phone and turn on notifications on Home or under Profile.
2. From another account in the same group, record a payment to the first one.
3. The notification should arrive within a few seconds, also when Chillar is closed.

If nothing arrives, look at what Expo answered, in the SQL editor of the Supabase dashboard. Supabase keeps these answers for a few hours:

```sql
SELECT created, status_code, content, error_msg FROM net._http_response ORDER BY created DESC LIMIT 5;
```

- **No rows:** the other person has no registered device. Check that notifications are on under their Profile.
- **`"status":"error"`:** the message next to it says what is wrong.
- **`"status":"ok"`:** Expo accepted it, but Google may still have refused it. Ask Expo with the `id` from the answer. `InvalidCredentials` means that step 4 is missing.

```bash
curl -H "Content-Type: application/json" -d '{"ids":["THE-ID"]}' https://exp.host/--/api/v2/push/getReceipts
```
