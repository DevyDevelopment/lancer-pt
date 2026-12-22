# Contributing to Lancer PT

Thanks for helping. This guide covers how to get set up and how changes get merged.

## Ways to help

- **Report a bug:** open an issue with steps to reproduce, what you expected, and
  your device and OS.
- **Suggest a feature:** open an issue describing the problem it solves for cadets
  or staff before writing code, so we can agree on the approach.
- **Fix something:** issues labelled `good first issue` are a good place to start.
  Comment on the issue so others know you are on it.

## Setting up

1. Fork the repository and clone your fork.
2. Run `npm install`.
3. Point the app at your own Firebase project or the local emulators (see
   "Using your own Firebase project" in the [README](README.md)). Please don't
   develop against the live battalion project.
4. Start the app with `npm run web` or `npm start`.

## Making a change

1. Create a branch from `main`: `git checkout -b fix/short-description`.
2. Keep each pull request to one change. Small PRs are reviewed faster.
3. Match the existing style: function components and hooks, styles from
   `src/constants/theme.js`, and data access through `src/firebase/` rather than
   calling Firestore from screens.
4. Test on at least one platform (web, iOS or Android) and say which in the PR.
5. If you change Firestore data shapes or security rules, explain the change and
   test it against the emulator.
6. Write clear commit messages in the imperative, for example
   "Fix plank timer pausing in background".

## Pull requests

- Describe what changed and why, and link the issue it fixes.
- Add screenshots or a short recording for UI changes.
- A maintainer will review it. Please respond to feedback, and push follow-up
  commits to the same branch.

## Security issues

Don't open a public issue for a security problem. Follow [SECURITY.md](SECURITY.md).

## Code of Conduct

By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

By contributing, you agree that your contributions are licensed under the
[MIT License](LICENSE).
