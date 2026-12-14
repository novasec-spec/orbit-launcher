# Orbit launcher

Your own Android home screen, built with Expo SDK 58, React Native 0.88 and TypeScript. Ionicons everywhere, no emoji in the UI. The full feature spec lives in the "Orbit Launcher spec" Claude Doc.

## New in 0.8: setup flow, Quick Controls and weather

- **First-run setup:** welcome, pick a wallpaper (dark or light), set Orbit as the home app, then switch on the permissions the extras need. Settings > General > Run setup again shows it again.
- **Quick Controls:** swipe down on home. Wi-Fi, Bluetooth, airplane and mobile data show their state; a now playing card with play, pause and skip that opens into a big card; tall brightness and volume sliders; rotation lock; dark mode; a timer (long press to change minutes); torch and up to 8 custom tiles. Background, tile style and swipe area are in Settings > Quick Controls.
- **Widgets:** weather now and for the next hours (Open-Meteo, no account), recently opened apps, and a month calendar for page one.
- **General settings:** hide the navigation bar or status bar, auto arrange the home screen A to Z, turn the blur effect off for speed, and flexible text size.
- **Themes:** one tap sets wallpaper, light or dark, and accent colour.
- **App Library:** a Hidden card that opens after your fingerprint, face or PIN.
- **Limits Android sets:** apps can't switch Wi-Fi, mobile data, airplane mode or screen recording on and off, so those buttons open the phone's own setting. A launcher can't replace the lock screen or draw a notification island.
- No ads, no analytics.

## New in 0.7: smoother scrolling and more widgets

- **Faster swipes:** home pages stop on the next page with a quicker flick, and the page dots follow your finger on the native side, so the home pages no longer redraw at the end of every swipe.
- **Lighter widgets:** widgets and cards inside pages and lists use a tinted glass with no live blur, which keeps the Today view, App Library and page one smooth. The dock, Search pill and folders keep the real blur.
- **App Library:** drawn as a list that only keeps the rows on screen, with a new Recently Opened group.
- **New widgets:** an analog clock, Opened today (how often you opened each app from Orbit today), and Quick actions (torch, Wi-Fi, Bluetooth, a 5 minute timer and a new note).
- **Choose your widgets:** Settings > Look picks the two widgets on page one (calendar, clock or battery) and which Today view widgets show, in what order.
- **Snappier menus and folders:** faster springs, and a Reduce motion switch that swaps them for a short fade.

## New in 0.6: an iOS style look, now the only look

iOS is used as a style reference only: no Apple icons, wallpapers or artwork are included.

- **Flat rounded-square icons** with small labels, a plain frosted dock and a small Search pill above it. Page dots show while you swipe.
- **Rows spread evenly** down each page, with two small widgets (calendar day and battery ring) at the top of page one.
- **Today view.** Swipe right from page one for the date and time, a search field, a Suggestions widget with your most used apps, mode and focus, and notes.
- **App Library.** Swipe left past your last page, or swipe up, to see every app sorted into groups. Tap a group's small icons to see all of it, or the search field for the A to Z list.
- **iOS style app menu.** Long press an app for its shortcuts, Edit Home Screen, Add or Remove from Home Screen and Dock, App Info, More Options and Uninstall.
- **Spotlight style search** with a Cancel button, and folders that open as a frosted card.
- The Liquid / Classic switch is gone. Older saves move to the new look. The Classic code is still in the project but can't be reached from Settings.

## New in 0.5: cleaner Liquid icons, a solid drawer and drag and drop

- **Liquid glass icons without white tiles.** White squares and circles behind app icons (common on vivo and other phones) are swapped for a tile that suits the app, in the Liquid look too. Settings > Look > App icons picks Tinted tiles, Colour tiles or As the app made it, for both looks.
- **The app drawer no longer shows the home screen behind it.** Settings > Look > App drawer background: Blurred wallpaper (default), Solid, or See-through (the old glass).
- **Smoother, faster drawer scrolling.** Rows are memoised, icons are rendered ahead of time after start, and the list draws a screenful at once.
- **Drag and drop on the home screen.** Long press empty space, then drag an icon to a new spot. Let go at the left or right edge to move it to the page before or after.

## New in 0.4: rounded Classic icons, shortcuts, dots and lock

- **Classic icons are rounded.** White squares and circles behind icons are swapped for a tile that suits the app. Settings > Look > App icons: Rounded (dark tinted tiles), Colour tiles, or As the app made it.
- **App shortcuts.** Long press an app to see its own shortcuts (new chat, scan, etc.). Android only shares these with the default home app.
- **Notification dots.** A red dot with a count on apps that have notifications waiting. Needs Notification access (Settings > Notification dots).
- **Lock gesture.** Any gesture can now lock the screen (Android 9+). Needs Orbit screen lock switched on in Accessibility settings.

On Android 13 and newer, sideloaded apps may need "Allow restricted settings" (App info > three dots) before Notification access or Accessibility can be switched on.

## New in 0.3: picture wallpapers and Most used

- Eight scenic wallpapers drawn by Orbit (Aurora, Savanna, Peaks, Lagoon, Dunes, Pines, Nebula, Liquid). Aurora is the new default. They live in `assets/wallpapers/` and are made by `python3 tools/wallpapers/make_wallpapers.py` (numpy + Pillow).
- The wallpaper slides a little as you swipe between home pages (Settings > Slide wallpaper with pages).
- A "Most used" glass row on page one fills itself from the apps you open most.
- Orbit can add often used apps to your home pages by itself (once each; a removed app stays removed).
- With Usage access turned on (Settings > Most used apps), Orbit also counts the last week of Android's own app usage, so Most used works from day one. Nothing leaves the phone.
- The gradient wallpapers and the classic look are still there.

## New in 0.2: Liquid look

The default look is now **Liquid glass**, an iPhone-style home screen. Switch back any time in Settings > Look > Classic.

- **Glass everywhere:** dock, widgets, folders, page dots, search pill and Control Centre are glass panels with a soft tint, a sheen on top and a bright rim.
- **Wallpapers:** Aurora, Sunset, Ocean, Graphite, Blossom and Forest are drawn by Orbit, so the glass really blurs them. Pick "Phone" to use your own wallpaper; Android draws that behind apps, so the glass is frosted instead of blurred.
- **Icons:** rounded-square icons with gloss and a shadow. Android adaptive icons are drawn full-bleed (new `getAppIconSquare` native function); older icons sit on a white tile.
- **Springy touch:** icons squish and bounce back when pressed.
- **Widgets on page one:** time and date, battery with a level bar, mode and focus. Notes show as a glass widget.
- **Edit mode:** long press empty space and the icons wobble. The minus button takes an icon off the home screen or dock, Add opens the Orbit menu, Done or a tap on empty space finishes.
- **Control Centre:** swipe down on the right half of home. Airplane, mobile data, Wi-Fi and Bluetooth, mode and focus, torch, timer, calculator, camera, brightness, volume, notes, notifications and Orbit settings. It can also be put on any gesture.
- **Folders** open as a large glass card with a 3 column grid; the dots button has rename, colour, apps and delete.
- **Settings > Look:** look, wallpaper, glass strength, widgets and Control Centre.
- Older saves switch to a 4 x 6 grid once when they first open 0.2.

## What is in M1

- **Home:** swipeable pages on an adjustable grid (3 to 7 columns), clock, date, greeting, mode chip, focus countdown and battery chip, system wallpaper shows through with an optional dim.
- **Dock:** up to 6 apps per mode, plus a search pill above it.
- **Drawer:** grid or list, fuzzy search (name, initials, package), letter rail, category tabs, sort by A to Z, most used or newest, new-app dots, suggestions row.
- **Command bar** (in search): `timer 10m`, `alarm 6:30`, `note buy milk`, `call 0712345678`, `focus 25`, `mode study`, `torch`, `wifi` and other settings, `open spotify`, `uninstall x`, maths like `12*7+3`, URLs, web search.
- **Gestures:** swipe up, swipe down, double tap, swipe in from the left edge and two-finger swipe up, each mapped to drawer, search, notifications, quick settings, notes, torch, modes, settings or any app.
- **Long-press app menu:** add to home or dock, move, folder, rename, lock, mindful launch, daily limit, hide, app info, uninstall.
- **Folders** with rename and colour.
- **Privacy:** hidden apps, a private phrase in search that opens hidden apps after your fingerprint, and fingerprint-locked apps.
- **Modes:** Everyday, Study and Night, each with its own dock, hidden categories, optional allowlist and schedule.
- **Wellbeing:** mindful launch pause card, daily open limits, focus sessions that switch to Study mode, clean-up list of apps unused for 30 days.
- **Smart suggestions** learned on the phone from the hour of day and recent use.
- **Quick notes** card on home.
- **Developer row** (Termux, Expo Go, GitHub) and device info.
- **Backup:** export and import your setup as JSON, reset to defaults.
- **Live app list:** installs and uninstalls show up straight away.
- **Home button** while Orbit is open closes everything and goes back to page one. Back never exits the launcher.

## Project layout

```
App.tsx                      root, overlays, gesture routing, Home and Back handling
plugins/withLauncher.js      config plugin: HOME intent filter, launcher flags, wallpaper theme
modules/launcher-apps/       local Expo module in Kotlin (app list, icons, launch, settings, torch, events)
src/state/                   store, reducer, defaults (persisted with AsyncStorage)
src/lib/                     search, calculator, command bar, native wrapper, theme
src/screens/                 HomeScreen, Drawer, Sheets, Settings, AppPicker
src/components/              AppIcon, HomeHeader, UI primitives
```

New features are meant to be added as new commands, new reducer actions and new settings, without removing existing ones.

## Install dependencies

```sh
npm install
npm run typecheck
```

## Option A: build the APK with EAS (works from Termux or Ubuntu)

EAS builds in Expo's cloud, so your phone does not need the Android SDK.

```sh
npm install -g eas-cli
eas login                    # your Expo account
eas init                     # links the project, adds an owner and projectId to app.json
npm run apk:eas              # same as: eas build -p android --profile preview
```

When it finishes, EAS prints a link and a QR code. Open it on the phone, download the APK, and install it (allow "install unknown apps" for your browser or file manager when Android asks).

For a development build that reloads your JS changes live:

```sh
npm run dev:eas              # install that APK once
npx expo start --dev-client  # then run Metro from Termux or Ubuntu
```

## Option B: build locally on Ubuntu

You need JDK 17 or 21 and the Android SDK (Android Studio, or the command line tools with platform-tools, a recent platform and build-tools).

```sh
sudo apt install openjdk-17-jdk
export ANDROID_HOME=$HOME/Android/Sdk
export PATH=$PATH:$ANDROID_HOME/platform-tools

npm run apk:local            # prebuild, then ./gradlew assembleRelease
# APK: android/app/build/outputs/apk/release/app-release.apk
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

The release build uses Expo's debug key so you can install it straight away. Before sharing it or publishing to the Play Store, make your own keystore (or let EAS manage one).

With a phone plugged in over USB debugging, `npm run run:android` builds and installs a debug build in one go.

## Option C: Termux on the phone

Termux is great for running Metro and EAS, as in option A. A full Gradle build inside Termux is possible but slow and fragile (aapt2 and the SDK are not built for Termux), so use EAS for the APK.

```sh
pkg install nodejs-lts git
npm install
npx expo start               # preview mode in Expo Go, or --dev-client with a dev build
```

## Option D: GitHub Actions (no setup on your side)

Every push to `main` builds a release APK on GitHub (workflow: `.github/workflows/android-apk.yml`).
The newest APK is always on the repo's **Releases** page under **Orbit latest build** (`orbit-<version>-<commit>.apk`).
Each run also tries to keep it as an **orbit-apk** artifact on the Actions tab, which fails when the account's artifact storage is full. You can also start a build by hand with **Run workflow**.
Pushing a tag like `v0.1.0` also attaches the APK to a GitHub Release.
Signing: add two repo secrets (Settings > Secrets and variables > Actions) and every build is signed with the same Orbit key, so new APKs install over the old one:
- `ORBIT_KEYSTORE_B64`: the keystore file, base64 encoded on one line
- `ORBIT_KEYSTORE_PASSWORD`: its password (the key alias is `orbit` and uses the same password)

Without them each build uses a throwaway debug key, and you have to uninstall Orbit before installing a newer APK.

## Preview mode

In Expo Go (or anywhere the native module is missing) Orbit shows a demo app list drawn with Ionicons, so you can try the UI. Launching apps, notifications and the torch need the real APK.

## First run on the phone

1. Install the APK and open Orbit.
2. Long press empty space, then "Set Orbit as default home app", and pick Orbit.
3. Press Home. Orbit is now your launcher. To go back, pick your old launcher in Android Settings > Apps > Default apps > Home app.

## Not in this build yet (see the spec for M2 and M3)

App shortcuts, notification dots, real usage stats, double-tap to lock the screen, contacts search, icon packs, Material You colours, hosting Android widgets, drag and drop on the home grid, NovaMesh and NovaNotes cards, Swahili.
