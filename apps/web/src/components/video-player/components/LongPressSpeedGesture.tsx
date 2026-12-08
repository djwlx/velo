import { useLongPressSpeed } from '../hooks/useLongPressSpeed';


export function LongPressSpeedGesture() {
  const active = useLongPressSpeed();

  return active ? (
    <span aria-hidden="true">
      <span>2×</span>
    </span>
  ) : null;
}
