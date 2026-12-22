# Lancer PT

Lancer PT is an open source physical training app for JROTC battalions. Cadets log
push-ups, planks and mile runs, take the fitness test, see their scores against the
official standards, earn ranks and badges, and compete on battalion leaderboards.
Instructors and cadet staff get an admin screen to manage the battalion, its access
keys and its training calendar.

It is built with [Expo](https://expo.dev) and React Native, so one codebase runs on
iOS, Android and the web, with [Firebase](https://firebase.google.com) for sign-in
and data.

> **Status:** early and actively changing. Issues and pull requests are welcome.

## Features

- **Train:** guided push-up, plank and mile sessions, plus the full fitness test
  with scores from the official chart.
- **Form check:** the camera counts push-ups and times planks on the phone with
  Google's MoveNet pose model, and checks form against the cadence and the rules.
  Video never leaves the device.
- **Progress:** ranks, badges, personal bests and streaks.
- **Competition:** battalion leaderboards, group goals and competition events.
- **Battalion tools:** access keys that control who can join, a training calendar
  that admins can fill from a PDF, and an admin screen for staff.
- **Accounts:** start anonymously, then save the account with an email to sign in on
  another phone or the web.
- **Offline support:** sessions recorded offline are queued and synced later.

## Getting started

You need [Node.js](https://nodejs.org) 20 or newer and npm.

```bash
git clone https://github.com/DevyDevelopment/lancer-pt.git
cd lancer-pt
npm install        # also downloads the MoveNet pose model
cp .env.example .env.local   # then fill it in, see below
npm run web        # run in a browser
npm start          # run on a phone with a development build
```

The camera form check uses native code, so on a phone it needs a
[development build](https://docs.expo.dev/develop/development-builds/introduction/)
rather than Expo Go.

### Set up your own Firebase project

Each battalion runs its own copy with its own Firebase project. Nothing in this
repository connects to anyone else's data.

1. Create a Firebase project. Turn on Authentication with the **Anonymous** and
   **Email/Password** providers, and create a Cloud Firestore database.
2. Register a web app and copy its config values into `.env.local`
   (see `.env.example`). These values identify your project and are not secrets;
   the security rules protect the data.
3. Copy `.firebaserc.example` to `.firebaserc` and put in your project id.
4. Deploy the rules and indexes with the
   [Firebase CLI](https://firebase.google.com/docs/cli):
   `firebase deploy --only firestore`.
5. Create the one-time setup code with `tools/reset-database` (see its
   README), then open the app and finish setup with it. That makes you the owner
   and admin and creates the first access key. Share keys from
   **Admin > Config > Access keys**.

For EAS builds, add the same `EXPO_PUBLIC_FIREBASE_*` values as environment
variables in your Expo project on expo.dev.

[BACKEND.md](BACKEND.md) explains how scoring, security rules and access keys work.
To work without a real project, `firebase emulators:start` runs everything locally,
and the tests in `firebase-tests/` run against the emulator.

### Cadence audio

`assets/audio/cadence.mp3` (and its web copy in `public/audio/`) is a silent placeholder, because the recording the
battalion uses is a third-party recording that can't be shared here. Replace it with
a cadence recording you have the rights to use. The beat timing the form checker
expects is in `src/formcheck/cadenceSchedule.js`.

Never commit API keys, passwords or service account files. See
[SECURITY.md](SECURITY.md).

## Project layout

```
App.js                 App entry and providers
src/screens/           Screens, grouped by area
src/formcheck/         Camera pose detection and push-up and plank form rules
src/fitnessTest/       Fitness test flow and scoring
src/calendarImport/    PDF calendar reader for admins
src/firebase/          Firebase setup, data access, scoring writes, security rules
src/utils/             Scoring, rank, badge, notification and offline-queue logic
src/constants/, src/data/   Theme, ranks, badges and score tables
firebase-tests/        Security rules and scoring tests (Firebase emulator)
tools/                 Maintenance scripts
```

## Contributing

Contributions are welcome, from bug reports to new features. Read
[CONTRIBUTING.md](CONTRIBUTING.md) to get set up, and follow the
[Code of Conduct](CODE_OF_CONDUCT.md).

## License

Lancer PT is released under the [MIT License](LICENSE). Third-party parts are listed
in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Lancer PT is a student-built project. It is not an official product of the U.S.
Army, U.S. Army Cadet Command or any JROTC program.
