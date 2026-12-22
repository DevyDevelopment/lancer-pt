// expo-location drops every GPS update in the browser when the browser's watch number
// differs from its own count, which left the mile stuck at 0 m. So use the browser directly.
// Browsers have no distanceInterval, so small moves are skipped here, like the iPhone does.
// Without it, GPS drift while standing still adds up to distance.
export async function watchPosition({ distanceInterval = 0 } = {}, onLocation) {
  let last = null;
  const id = navigator.geolocation.watchPosition(
    (loc) => {
      if (last && meters(last, loc.coords) < distanceInterval) return;
      last = loc.coords;
      onLocation(loc);
    },
    e => console.warn('[web] GPS:', e.message),
    { enableHighAccuracy: true, maximumAge: 0 },
  );
  return { remove: () => navigator.geolocation.clearWatch(id) };
}

// Close enough for a few meters.
function meters(a, b) {
  const perDegree = 111320;
  const y = (b.latitude - a.latitude) * perDegree;
  const x = (b.longitude - a.longitude) * perDegree * Math.cos((a.latitude * Math.PI) / 180);
  return Math.hypot(x, y);
}
