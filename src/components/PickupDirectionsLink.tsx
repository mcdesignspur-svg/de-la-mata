import { pickupDirectionsHref } from '../lib/pickup';

export function PickupDirectionsLink({ point }: {
  point: { name: string; street: string; town: string };
}) {
  return (
    <a
      className="pickup-map-link"
      href={pickupDirectionsHref(point)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Cómo llegar a ${point.name}`}
    >
      Cómo llegar
    </a>
  );
}
