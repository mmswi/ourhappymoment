// MapsProvider interface (D9 OPEN). No vendor picked; the fallback returns public Google links and
// empty nearby so the UI degrades gracefully (never a broken embed). Real adapters run worker-only.
export type LatLng = { lat: number; lng: number }

export type MapsProvider = {
  staticMapUrl: (point: LatLng) => string
  directionsUrl: (point: LatLng) => string
  findNearby: (point: LatLng, kind: 'hotel' | 'parking') => Promise<LatLng[]>
}

export const fallbackMapsProvider: MapsProvider = {
  staticMapUrl: ({ lat, lng }) => `https://www.google.com/maps?q=${lat},${lng}&output=embed`,
  directionsUrl: ({ lat, lng }) =>
    `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
  findNearby: async () => [], // no provider configured (D9)
}
