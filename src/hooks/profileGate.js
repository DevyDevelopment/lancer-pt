// Decides what the app does with each snapshot of the signed-in cadet's profile.
// Kept pure (no React, no Firebase) so it can be tested on the emulator.
//
//   profile: the profile data, or null if the doc doesn't exist in this snapshot
//   meta:    snapshot metadata { hasPendingWrites, fromCache }
//   saved:   true once a server-confirmed (or cached) profile has been seen
//
// Returns { action, saved }:
//   'show'    use this profile and open the app
//   'wait'    a brand-new profile that isn't on the server yet: keep waiting
//             (opening now would start listeners the server rules still refuse)
//   'none'    the server says there is no profile: show the join screen
//   'offline' no profile in the offline cache: we can't tell yet, so use the
//             last profile saved on this phone, if any
export function profileGate(profile, meta, saved) {
  if (!profile) {
    if (meta?.fromCache) return { action: 'offline', saved };
    return { action: 'none', saved: false };
  }
  if (!saved && meta?.hasPendingWrites) return { action: 'wait', saved };
  return { action: 'show', saved: true };
}
