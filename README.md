## Habit Buddy (Expo / React Native)

Simple habit tracker with local storage and optional daily reminders (9:00 AM). Build-ready for Android.

### Prerequisites
- Node.js 18+
- Expo CLI: `npm i -g expo` (optional)
- Android: install Expo Go app from Play Store for local preview

### Install & Run
```bash
npm install
npm run android
```
This opens Expo Dev Tools and launches on your connected Android device or emulator.

### Features
- Add/delete habits
- Mark completion for today
- Streaks per habit
- Local persistence using AsyncStorage
- Daily reminder notification (9:00 AM). Toggle at bottom of the screen.

### Building an APK (no Play Store needed)
1) Login to Expo: `npx expo login` (or create an account)
2) Run: `npx expo install --fix` (ensures native deps match SDK)
3) Build APK: `npx eas build -p android --profile preview`
4) After build completes, download the APK from the build URL and install on your phone (enable "Install unknown apps").

### Notes on Notifications
- On first enabling reminders, the app requests notification permission.
- Android uses channel `daily-reminders`.
- To change reminder time, edit `scheduleDailyReminder` in `App.js` (variables `triggerHour`, `triggerMinute`).

### Troubleshooting
- If `expo-notifications` permissions are denied, enable them in device settings.
- If build fails, update Expo CLI and EAS: `npm i -g expo eas-cli`.
- Clear cache: `rm -rf node_modules && npm install && expo start -c`.

