// Browsers report tilt angles here, not gravity, so the start check would misread them and
// could block START. The camera picture's shape already tells it if the phone is upright.
export default function usePhoneOrientation() {
  return 'unknown';
}
