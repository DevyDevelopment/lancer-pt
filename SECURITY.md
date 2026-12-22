# Security Policy

Lancer PT stores information about student cadets, so we take security reports
seriously.

## Reporting a vulnerability

Please don't open a public issue. Instead, use GitHub's
**Report a vulnerability** button on the repository's Security tab (private
vulnerability reporting). Include what you found, how to reproduce it, and what
data or actions it exposes.

You should get a reply within 7 days. We'll keep you updated while we fix it and
credit you in the release notes if you'd like.

## Supported versions

Only the latest release on `main` receives security fixes.

## For contributors

- Never commit API keys, passwords, tokens or service account files. Secrets for
  server-side features belong in Cloud Functions configuration or Secret Manager,
  never in the app or in client-readable Firestore documents.
- The Firebase web config in `src/firebase/config.js` is not a secret, but it
  means the security rules are the only thing protecting data. Any change to
  `firestore.rules` or `storage.rules` needs a careful review.
