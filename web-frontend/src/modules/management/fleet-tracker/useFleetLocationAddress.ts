"use client";

import { useEffect, useRef, useState } from "react";
import { getFleetLocationAddress, type FleetLocationAddress } from "@/services/fleet/location-address";
import type { FleetRental } from "@/services/fleet/types";

const LOOKUP_INTERVAL_MS = 60_000;
const MAX_LOOKUP_ATTEMPTS = 3;
type Attempt = { key: string; revision: number; succeeded: boolean; attempts: number; retryAt: number };
type ResolvedAddress = { bookingCode: string; value: FleetLocationAddress };

export function useFleetLocationAddress(bookingCode: string, location: FleetRental["tracking"]["location"], revision = 0) {
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [resolved, setResolved] = useState<ResolvedAddress | null>(null);
  const [clock, setClock] = useState(Date.now);
  const [visible, setVisible] = useState(() => typeof document === "undefined" || document.visibilityState === "visible");
  const lastLookup = useRef(0);
  const latestLocation = useRef(location);
  const latitude = location?.latitude;
  const longitude = location?.longitude;
  const expiresAt = location?.expiresAt;
  const key = latitude !== undefined && longitude !== undefined ? `${bookingCode}:${latitude},${longitude}` : null;
  const expiry = Date.parse(expiresAt ?? "");
  const available = key !== null && Number.isFinite(expiry) && expiry > clock;
  const current = attempt?.key === key && attempt?.revision === revision ? attempt : null;
  const addressExpiry = Date.parse(resolved?.value.location?.expiresAt ?? "");
  const saved = available && resolved?.bookingCode === bookingCode && addressExpiry > clock ? resolved.value : null;

  useEffect(() => { latestLocation.current = location; }, [location]);
  useEffect(() => {
    const update = () => { setClock(Date.now()); setVisible(document.visibilityState === "visible"); };
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  useEffect(() => {
    const boundaries = [expiry, addressExpiry].filter(value => Number.isFinite(value) && value > clock);
    if (!boundaries.length) return;
    const timer = setTimeout(() => setClock(Date.now()), Math.min(2_147_483_647, Math.max(1, Math.min(...boundaries) - Date.now())));
    return () => clearTimeout(timer);
  }, [expiry, addressExpiry, clock]);

  useEffect(() => {
    if (!available || !visible || key === null || (current && ((current.succeeded && saved !== null) || (!current.succeeded && current.attempts >= MAX_LOOKUP_ATTEMPTS)))) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const point = latestLocation.current;
      if (!point || `${bookingCode}:${point.latitude},${point.longitude}` !== key) return;
      lastLookup.current = Date.now();
      void getFleetLocationAddress(bookingCode, point, controller.signal).then(value => {
        if (controller.signal.aborted) return;
        setAttempt({
          key, revision, succeeded: Boolean(value?.address), attempts: (current?.attempts ?? 0) + 1,
          retryAt: Date.now() + Math.max(LOOKUP_INTERVAL_MS, (value?.retryAfterSeconds ?? 0) * 1000),
        });
        if (value?.address) setResolved({ bookingCode, value });
      });
    }, Math.max(0, LOOKUP_INTERVAL_MS - (Date.now() - lastLookup.current), (current?.retryAt ?? 0) - Date.now()));
    return () => { clearTimeout(timer); controller.abort(); };
  }, [available, visible, current, key, bookingCode, revision, saved]);

  return {
    label: !available ? "Unavailable" : saved?.address ?? (current ? "Address unavailable" : "Loading address…"),
    locationAt: saved?.locationAt ?? null,
    attribution: saved?.attribution ?? [],
  };
}
