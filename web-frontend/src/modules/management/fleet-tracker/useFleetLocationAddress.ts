"use client";

import { useEffect, useRef, useState } from "react";
import { getFleetLocationAddress } from "@/services/fleet/location-address";
import type { FleetRental } from "@/services/fleet/types";

const LOOKUP_INTERVAL_MS = 15_000;
type AddressResult = { key: string; revision: number; address: string | null };

export function useFleetLocationAddress(location: FleetRental["tracking"]["location"], revision = 0) {
  const [result, setResult] = useState<AddressResult | null>(null);
  const [clock, setClock] = useState(Date.now);
  const lastLookup = useRef(0);
  const latestLocation = useRef(location);
  const latitude = location?.latitude;
  const longitude = location?.longitude;
  const expiresAt = location?.expiresAt;
  const key = latitude !== undefined && longitude !== undefined ? `${latitude},${longitude}` : null;
  const expiry = Date.parse(expiresAt ?? "");
  const available = key !== null && Number.isFinite(expiry) && expiry > clock;
  const resolved = result?.key === key && result?.revision === revision;

  useEffect(() => { latestLocation.current = location; }, [location]);

  useEffect(() => {
    if (!expiresAt) return;
    const expiryTime = Date.parse(expiresAt);
    if (!Number.isFinite(expiryTime)) return;
    const timer = setTimeout(() => setClock(Date.now()), Math.min(2_147_483_647, Math.max(1, expiryTime - Date.now())));
    return () => clearTimeout(timer);
  }, [expiresAt]);

  useEffect(() => {
    if (!available || resolved || key === null) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const point = latestLocation.current;
      if (!point || `${point.latitude},${point.longitude}` !== key) return;
      lastLookup.current = Date.now();
      void getFleetLocationAddress(point, controller.signal).then(address => {
        if (!controller.signal.aborted) setResult({ key, revision, address });
      });
    }, Math.max(0, LOOKUP_INTERVAL_MS - (Date.now() - lastLookup.current)));
    return () => { clearTimeout(timer); controller.abort(); };
  }, [available, resolved, key, revision]);

  if (!available) return "Unavailable";
  if (!resolved) return "Loading address…";
  return result.address ?? "Address unavailable";
}
