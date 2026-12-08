import { importLibrary } from "@googlemaps/js-api-loader";
import { loadGoogleMaps } from "@/lib/google-maps";
import type { FleetRental } from "./types";

type Location = NonNullable<FleetRental["tracking"]["location"]>;

export function getFleetLocationAddress(location: Location, signal?: AbortSignal): Promise<string | null> {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const valid = Number.isFinite(location.latitude) && Math.abs(location.latitude) <= 90
    && Number.isFinite(location.longitude) && Math.abs(location.longitude) <= 180
    && Date.parse(location.expiresAt) > Date.now();
  if (!apiKey || !valid || signal?.aborted) return Promise.resolve(null);

  return new Promise(resolve => {
    let settled = false;
    const finish = (address: string | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      signal?.removeEventListener("abort", abort);
      resolve(address);
    };
    const abort = () => finish(null);
    const timeout = setTimeout(abort, 8_000);
    signal?.addEventListener("abort", abort, { once: true });
    void (async () => {
      await loadGoogleMaps(apiKey);
      if (settled) return;
      const { Geocoder } = await importLibrary("geocoding") as google.maps.GeocodingLibrary;
      if (settled || Date.parse(location.expiresAt) <= Date.now()) return finish(null);
      const { results } = await new Geocoder().geocode({
        location: { lat: location.latitude, lng: location.longitude },
      });
      const address = results.find(result => !result.types.includes("plus_code") && result.formatted_address.trim())?.formatted_address.trim() ?? null;
      finish(Date.parse(location.expiresAt) > Date.now() ? address : null);
    })().catch(() => finish(null));
  });
}
