import type { PickupPoint } from '../data/pickup-points';
import { formatSchedule, nextPickupStart } from '../lib/pickup';

/** Pickup choices grouped by town, soonest pickup first within each town. */
export function PickupOptions({ points }: { points: PickupPoint[] }) {
  const towns = new Map<string, PickupPoint[]>();
  for (const point of points) {
    const town = point.town.trim() || 'Otros';
    towns.set(town, [...(towns.get(town) ?? []), point]);
  }
  const byNextPickup = (a: PickupPoint, b: PickupPoint) =>
    nextPickupStart(a.schedule) - nextPickupStart(b.schedule) || a.name.localeCompare(b.name, 'es');
  return (
    <>
      {[...towns.entries()]
        .sort(([a], [b]) => a.localeCompare(b, 'es'))
        .map(([town, list]) => (
          <optgroup key={town} label={town}>
            {[...list].sort(byNextPickup).map(point => (
              <option key={point.id} value={point.id}>
                {point.name} · {formatSchedule(point.schedule)}
              </option>
            ))}
          </optgroup>
        ))}
    </>
  );
}
