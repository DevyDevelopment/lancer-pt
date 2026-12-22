# Lancer PT backend

Firebase project: `your-firebase-project`. Free (Spark) plan. No Cloud Functions.

## How saving works

The app does all of the scoring itself, in Firestore transactions:

- `src/utils/progressRules.js` holds the pure rules: session scoring and limits,
  the daily cap (first 8 sessions per event per day earn points), streaks,
  personal bests, rank and badges (`computeProgress`), leaderboard scores,
  rank decay and the Iron threshold.
- `src/firebase/scoring.js` writes them: `submitSession`, `deleteSession`,
  `updateSessionScore`, challenge and group-goal bonuses, rank decay, the Iron
  check, profile sync and the one-time upgrade.
- `src/firebase/firestoreService.js` is what screens import. Its exports keep
  their old names.

A session's id is picked by the phone, so sending the same session twice
(for example from the offline queue) counts once.

`lancerScore` = sum of each session's `scoreForRanking` + `challengeBonus`
− `decayTotal` + `scoreAdjust`. `scoreAdjust` is set once per account
(`pointsVersion: 2`) so older scores don't change.

Other cadets are read from `publicProfiles/{uid}` and
`leaderboard/{pushups|plank|mile|overall|cc}/entries/{uid}`, which leave out
age, goals and invites.

## Security

`src/firebase/firestore.rules`:

- Each cadet can change only their own data. Only an admin can grant admin or
  ribbons, edit other cadets, or change events, challenges and config.
- Session scores must be 0 to 200, board scores 0 to 10,000,000, and a saved
  session can't be edited by the cadet.
- Joining needs an active access key (see below). Only admins can list keys.
- No secrets in Firestore: config can never hold `adminPassword` or
  `anthropicApiKey`.

These rules stop accidents and casual tampering. A determined cadet with
developer tools could still give themselves points, since the app is trusted to
do the math. That was the chosen trade-off to stay on the free plan.

## Access keys

The code can be public. The Firebase config in the app is not a secret, so the
rules do the protecting:

- Nobody can read or write anything until they've joined with an active
  access key (`battalion/{KEY}`). Signed-in strangers can only check whether a
  key they type is real.
- Admins make, list, turn off and delete keys (Admin > Config > Access keys).
  Turning a key off stops new people joining with it. People who already joined
  keep access; an admin can remove a cadet to take it away.
- Profile photos are small JPEGs stored in the cadet's Firestore doc (under
  450 KB), because Firebase Storage needs the paid plan. Joined cadets only.

### First-time setup

On an empty database the first person to finish setup becomes the owner and
admin, and gets the first access key (`admin/owner` is written once, in the
same write as their profile). Anyone who signs in first could take this, so
open the app and finish setup right after a wipe.

## Accounts

Everyone starts with an anonymous sign-in. In Profile, "Save your account"
links an email and password to that same account (same uid, so nothing moves).
On a new phone or the web, "Already have an account? Sign in" on the join
screen gets back in, with "Forgot password?" for a reset email. Code:
`src/firebase/account.js`, `src/components/AccountAuth.js`. Needs the
Email/Password provider turned on (below). Free on the Spark plan.

## Starting fresh (wipe) and deploying

1. Revoke the old Anthropic API key at console.anthropic.com.
2. Install the new app build on your phone.
   Turn on email sign-in: Firebase console > Authentication > Sign-in method >
   Email/Password > Enable. Leave Anonymous on too.
3. Deploy the rules (needs `firebase login` with access to the project):
   ```
   npx firebase-tools deploy --only firestore:rules,firestore:indexes
   ```
4. Back up and wipe: see `tools/reset-database/README.md` (needs a service
   account key from the Firebase console).
5. Open the app right away and finish setup. You become the admin. Share the
   access key from Admin > Config > Access keys with your cadets.

Rules go before the wipe, so old app builds can't write old-style data back:
with the new rules and no keys, nobody can join until step 5.

The Admin "Upgrade data to V2" button is only for a database that was not
wiped. After a wipe it isn't needed.

## Tests

```
cd firebase-tests && npm install && npm test
```

Runs 66 tests (rules, saving, access keys, first-time setup, email sign-in) on
the Firestore and Auth emulators (needs Java).

`functions/` is the earlier Cloud Functions version. It is not used or deployed.
