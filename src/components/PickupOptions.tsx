import type { PickupPoint } from '../data/pickup-points';

/** Pickup choices grouped by town. */
export function PickupOptions({ points }: { points: PickupPoint[] }) {
  const towns = new Map<string, PickupPoint[]>();
  for (const point of points) {
    const town = point.town.trim() || 'Otros';
    towns.set(town, [...(towns.get(town) ?? []), point]);
  }
  return (
    <>
      {[...towns.entries()]
        .sort(([a], [b]) => a.localeCompare(b, 'es'))
        .map(([town, list]) => (
          <optgroup key={town} label={town}>
            {list.map(point => <option key={point.id} value={point.id}>{point.name}</option>)}
          </optgroup>
        ))}
    </>
  );
}
