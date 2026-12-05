import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { DashboardOverview } from "@/services/report";
import { dashboardDateTime } from "./dashboard-format";

export function DashboardOperations({ overview, basePath }: { overview: DashboardOverview; basePath: string }) {
  return (
    <div className="space-y-6">
      {overview.operations !== null && (
        <Card className="rounded-2xl border-border bg-surface shadow-none">
          <CardContent className="px-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">Today’s pickups and returns</h2>
                <p className="mt-1 text-xs text-muted-foreground">{dashboardDateTime(`${overview.today}T12:00:00+08:00`, { weekday: "long", month: "long", day: "numeric" })}</p>
              </div>
              <Button asChild variant="outline" size="sm"><Link href={`${basePath}/booking`}>View bookings<ChevronRight className="size-4" /></Link></Button>
            </div>
            {overview.operations.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No pickups or outstanding returns scheduled today.</p>
            ) : (
              <div>
                <div aria-hidden="true" className="hidden grid-cols-[6rem_6rem_minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)_1rem] gap-3 border-b border-border px-3 pb-2 text-xs font-medium text-muted-foreground lg:grid">
                  <span>Time</span><span>Action</span><span>Vehicle</span><span>Customer</span><span>Location</span><span />
                </div>
                <ul aria-label="Today’s rental operations" className="divide-y divide-border">
                  {overview.operations.map((item) => (
                    <li key={`${item.kind}-${item.id}`}>
                      <Link href={`${basePath}/booking?booking=${item.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-lg px-3 py-4 outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-ring lg:grid-cols-[6rem_6rem_minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)_1rem] lg:items-start lg:gap-3">
                        <div className="flex items-center gap-3 lg:contents">
                          <p className="text-sm font-semibold tabular-nums">{dashboardDateTime(item.at, { hour: "numeric", minute: "2-digit" })}</p>
                          <div><Badge variant="outline" className={item.kind === "pickup" ? "border-border bg-muted text-primary" : "border-success-border bg-success-surface text-success"}>
                            {item.kind === "pickup" ? <ArrowUpRight /> : <ArrowDownLeft />}{item.kind === "pickup" ? "Pickup" : "Return"}
                          </Badge></div>
                        </div>
                        <div className="col-start-1 min-w-0 lg:col-auto"><p className="text-sm font-semibold [overflow-wrap:anywhere]">{item.vehicleName}</p><p className="text-xs text-muted-foreground">{item.vehiclePlate || "No plate recorded"}</p></div>
                        <div className="col-start-1 min-w-0 lg:col-auto"><p className="text-sm [overflow-wrap:anywhere]">{item.customerName}</p><p className="font-mono text-xs text-primary">{item.bookingCode}</p></div>
                        <div className="col-start-1 min-w-0 lg:col-auto"><p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{item.location || "Location not recorded"}</p><p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{item.rentalType === "self_drive" ? "Self-drive" : item.driverName ? `Driver: ${item.driverName}` : "Driver not assigned"}</p></div>
                        <ChevronRight className="col-start-2 row-start-1 mt-1 size-4 shrink-0 text-muted-foreground lg:col-auto lg:row-auto" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {(overview.operationsTotal ?? 0) > overview.operations.length && <p className="mt-4 text-xs text-muted-foreground">Showing the first {overview.operations.length} of {overview.operationsTotal} scheduled actions.</p>}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
