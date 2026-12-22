// Native GPS updates. The browser version is watchPosition.web.js.
import * as Location from 'expo-location';

export function watchPosition(options, onLocation) {
  return Location.watchPositionAsync(options, onLocation);
}
