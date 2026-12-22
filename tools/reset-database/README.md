# Back up, wipe and set up the database

`reset.mjs` runs on your computer with a Firebase service account. It can back up
your Firestore data, wipe it, and create the one-time setup code the first admin
needs. It never deletes anything without `wipe` and typing the project id.

## 1. Get a key for the script (one time)

1. Firebase console > Project settings > Service accounts.
2. Click **Generate new private key**. A `.json` file downloads.
3. Keep it outside this repository, never commit it, and delete it when done.

## 2. Run it

```bash
cd tools/reset-database
npm install
export GOOGLE_APPLICATION_CREDENTIALS=/path/to/key.json   # PowerShell: $env:GOOGLE_APPLICATION_CREDENTIALS = "C:\path\to\key.json"
export RESET_PROJECT_ID=your-firebase-project             # PowerShell: $env:RESET_PROJECT_ID = "your-firebase-project"

node reset.mjs setup-code       # create the one-time setup code for the first admin
node reset.mjs backup           # backup only, deletes nothing
node reset.mjs wipe             # backup, then delete all data
node reset.mjs wipe --logins    # same, and delete every sign-in account too
```

Backups hold cadets' personal information. Keep them off GitHub and out of shared
folders.

## 3. First admin

Open the app and finish setup with the setup code. That makes you the owner and
admin and creates the first access key. A setup code works once.
