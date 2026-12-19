import { managementApiPath } from "@/services/management/portal";
import { apiGet } from "@/services/http";
import type { FleetRental } from "./types";

type Location = NonNullable<FleetRental["tracking"]["location"]>;
export type FleetLocationAddress = {
  address: string | null;
  location: Location | null;
  locationAt: string | null;
  attribution: { text: string; url: string }[];
  retryAfterSeconds: number;
};

export async function getFleetLocationAddress(bookingCode: string, location: Location, signal?: AbortSignal): Promise<FleetLocationAddress | null> {
  const valid = Number.isFinite(location.latitude) && Math.abs(location.latitude) <= 90
    && Number.isFinite(location.longitude) && Math.abs(location.longitude) <= 180
    && Date.parse(location.expiresAt) > Date.now();
  if (!bookingCode || !valid || signal?.aborted) return null;
  const request = new AbortController();
  const abort = () => request.abort();
  signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, 8_000);
  try {
    const { data } = await apiGet<FleetLocationAddress>(managementApiPath(`/fleet-tracker/${encodeURIComponent(bookingCode)}/location-address`), { signal: request.signal });
    if (request.signal.aborted || Date.parse(location.expiresAt) <= Date.now()
      || data.location?.latitude !== location.latitude || data.location?.longitude !== location.longitude
      || Date.parse(data.location.expiresAt) <= Date.now()) return null;
    return data;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}
