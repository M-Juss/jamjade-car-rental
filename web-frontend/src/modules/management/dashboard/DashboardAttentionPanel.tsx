import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { BookingAttention } from "@/services/booking";
import type { DashboardResponse } from "@/services/report";

const attentionLabels: Record<BookingAttention["key"], string> = {
  overdue_return: "Return overdue",
  not_started: "Schedule ended",
  return_processing: "Processing return",
  awaiting_settlement: "Awaiting payment",
  ready_to_complete: "Ready to complete",
};

type Props = {
  bookings: DashboardResponse["attentionBookings"];
  total: number;
  bookingPath: string;
};

export function DashboardAttentionPanel({ bookings, total, bookingPath }: Props) {
  return (
    <Card className="min-w-0 rounded-2xl border-border bg-surface">
      <CardContent className="flex min-h-0 flex-col px-4">
        <div className="mb-3 flex items-start justify-between gap-2">
          <h2 className="min-w-0 text-sm font-semibold text-foreground">Needs attention</h2>
          <span className="shrink-0 text-sm font-semibold text-foreground">{total}</span>
        </div>
        {bookings.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No bookings require action.</p>
        ) : (
          <div>
          <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,1.4fr)_1rem] gap-3 border-b border-border px-3 pb-2 text-xs font-medium text-muted-foreground lg:grid">
            <span>Booking</span><span>Vehicle</span><span>Customer</span><span>Needs attention</span><span />
          </div>
          <ul aria-label="Bookings requiring action" className="min-h-0 divide-y divide-border">
            {bookings.map((booking) => {
              const overdue = booking.attention?.key === "overdue_return";
              const duration = overdue && booking.elapsedMinutes > 0
                ? booking.elapsedMinutes < 60
                  ? `${booking.elapsedMinutes}m`
                  : `${Math.floor(booking.elapsedMinutes / 60)}h ${booking.elapsedMinutes % 60}m`
                : null;

              return (
                <li key={booking.id}>
                  <Link
                    href={`${bookingPath}?booking=${booking.id}`}
                    aria-label={`Open booking ${booking.bookingCode}`}
                    className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-xl p-3 outline-none transition-colors hover:bg-background focus-visible:ring-2 focus-visible:ring-ring lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,1.4fr)_1rem] lg:items-start lg:gap-3"
                  >
                    <p className="min-w-0 break-words font-mono text-xs font-semibold text-primary">{booking.bookingCode}</p>
                    <p className="col-start-1 min-w-0 text-xs text-muted-foreground [overflow-wrap:anywhere] lg:col-auto">{booking.vehicleName || "Vehicle unavailable"}</p>
                    <p className="col-start-1 min-w-0 text-xs text-muted-foreground [overflow-wrap:anywhere] lg:col-auto">{booking.customerName}</p>
                    <div className="col-start-1 min-w-0 space-y-1 lg:col-auto">
                      {booking.attention && (
                        <p className={cn("text-xs font-medium", overdue ? "text-destructive" : "text-warning")}>
                          {attentionLabels[booking.attention.key]}{duration ? <span className="mt-0.5 block font-normal">{duration}</span> : null}
                        </p>
                      )}
                      {booking.upcomingBookings.length > 0 && (
                        <p className="text-xs font-medium text-warning">Upcoming pickup at risk</p>
                      )}
                    </div>
                    <ChevronRight aria-hidden="true" className="col-start-2 row-start-1 size-4 shrink-0 text-muted-foreground lg:col-auto lg:row-auto" />
                  </Link>
                </li>
              );
            })}
          </ul>
          </div>
        )}
        {bookings.length > 0 && (
          <Button asChild variant="outline" size="sm" className="mt-3 w-full shrink-0">
            <Link href={`${bookingPath}?attention=all_attention`}>View All</Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
