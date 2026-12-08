"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { MetadataList } from "@/components/common/data-display/MetadataList";
import { TablePagination } from "@/components/common/tables/TablePagination";
import { formatReturnDateTime } from "@/services/booking/return-time";
import type { FleetRental } from "@/services/fleet/types";
import { FleetActivityCard } from "./FleetActivityCard";
import { useFleetLocationAddress } from "../useFleetLocationAddress";

const PAGE_SIZE = 10;

export function FleetGeofenceLog({ bookingCode, activity, tracking, onRefresh }: {
  bookingCode: string;
  activity: FleetRental["geofenceActivity"];
  tracking: FleetRental["tracking"];
  onRefresh: () => void;
}) {
  const [page, setPage] = useState(1);
  const [addressRevision, setAddressRevision] = useState(0);
  const address = useFleetLocationAddress(bookingCode, tracking.location, addressRevision);
  const lastPage = Math.max(1, Math.ceil(activity.length / PAGE_SIZE));
  const currentPage = Math.min(page, lastPage);
  const events = activity.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const trackingDetails = [
    { label: "Last location", value: address.label },
    { label: "Accuracy", value: tracking.location ? `±${Math.round(tracking.location.accuracy)} m` : "Unavailable" },
  ];

  return (
    <FleetActivityCard
      title="Geofencing Log"
      description={address.locationAt ? `Location as of ${formatReturnDateTime(address.locationAt, true)}` : tracking.lastLocationAt ? `Last location update ${formatReturnDateTime(tracking.lastLocationAt)}` : "No location received"}
      onRefresh={() => { setAddressRevision(value => value + 1); onRefresh(); }}
    >
      <div aria-live="polite"><MetadataList items={trackingDetails} className="grid-cols-1 gap-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto] [&_dt]:text-xs" /></div>
      {events.length ? <div className="divide-y divide-border">
        {events.map((event) => <div key={event.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
          <div className="min-w-0 break-words">
            <p className="font-medium">{event.type === "geofence_initial_inside" ? "Inside" : event.type === "geofence_enter" ? "Entered" : "Exited"} {event.zoneName}</p>
            <p className="text-xs text-muted-foreground">{event.occurredAt ? `Occurred ${formatReturnDateTime(event.occurredAt, true)}` : "Event time unavailable"}</p>
          </div>
          {event.notificationRequested ? <Badge variant="outline" className="border-warning-border bg-warning-surface text-warning">Alert sent</Badge> : null}
        </div>)}
      </div> : <p className="text-sm text-muted-foreground">No geofence activity recorded.</p>}
      {activity.length > PAGE_SIZE ? <TablePagination page={currentPage} lastPage={lastPage} total={activity.length} onPageChange={setPage} label="Geofencing log pagination" /> : null}
      {address.attribution.length ? <footer className="flex flex-wrap justify-end gap-x-1 text-xs text-muted-foreground">
        {address.attribution.map((source, index) => <span key={source.url}>{index > 0 ? " · " : ""}<a href={source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">{source.url === "https://www.geoapify.com/" ? "Geoapify" : source.text}</a></span>)}
      </footer> : null}
    </FleetActivityCard>
  );
}
