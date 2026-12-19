"use client";

import { RcModelVersions, type RcModelVersionsStatus } from "./components/RcModelVersions";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCallback, useState } from "react";
import { Plus, RefreshCcw, TrafficCone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ManagementPageHeading } from "@/modules/management/shell/components/ManagementPageHeading";
import { ManagementPageActions } from "@/modules/management/shell/components/ManagementPageActions";
import type { Maneuver } from "@/services/research/maneuver-comparison.service";
import { ManeuverComparisonPanel } from "./components/ManeuverComparisonPanel";

const courseVideos: Partial<Record<Maneuver, Record<string, string>>> = {
  cornering: { left: "left-turn.mp4", right: "right-turn.mp4" },
  swerving: { left: "swerving-left.mp4", right: "swerving-right.mp4" },
  acceleration: { forward: "forward.mp4", reverse: "reverse.mp4" },
  braking: { forward: "braking.mp4", reverse: "braking.mp4" },
};

export function ModelExplorerModule() {
  const [view, setView] = useState("baseline");
  const [maneuver, setManeuver] = useState<Maneuver>("cornering");
  const [direction, setDirection] = useState("left");
  const video = courseVideos[maneuver]?.[direction];
  const [modelsRefreshKey, setModelsRefreshKey] = useState(0);
  const [trainOpen, setTrainOpen] = useState(false);
  const [modelsStatus, setModelsStatus] = useState<RcModelVersionsStatus>({ loading: true, pending: false, trainingAvailable: false });
  const handleModelsStatus = useCallback((status: RcModelVersionsStatus) => setModelsStatus(status), []);

  return <section className="space-y-5 p-4 sm:p-6 lg:p-8">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <ManagementPageHeading title="Model Explorer" description="Review RC model versions and measured driving results." />
      {view === "baseline" && <Dialog>
        <DialogTrigger asChild>
          <Button type="button" className="self-start"><TrafficCone aria-hidden="true" />Driving course</Button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-2xl" aria-describedby={undefined}>
          <DialogHeader><DialogTitle>Driving course</DialogTitle></DialogHeader>
          {video ? <video key={video} className="max-h-[65dvh] w-full rounded-lg" autoPlay loop muted playsInline controls aria-label="Selected driving course">
            <source src={`/research/driving-courses/${video}`} type="video/mp4" />
            Your browser does not support video playback.
          </video> : <p className="text-muted-foreground">No course video available for this selection.</p>}
        </DialogContent>
      </Dialog>}
      {view === "models" && <ManagementPageActions label="Model actions" actions={[
        { label: "Refresh", icon: <RefreshCcw />, variant: "outline", onClick: () => setModelsRefreshKey(key => key + 1), disabled: modelsStatus.loading },
        { label: "Train new version", icon: <Plus />, onClick: () => setTrainOpen(true), disabled: modelsStatus.loading || modelsStatus.pending || !modelsStatus.trainingAvailable },
      ]} />}
    </div>
    <Tabs value={view} onValueChange={setView}><TabsList aria-label="Model sections"><TabsTrigger value="baseline">Baseline comparison</TabsTrigger><TabsTrigger value="models">Models</TabsTrigger></TabsList></Tabs>
    {view === "models" ? <RcModelVersions refreshKey={modelsRefreshKey} trainOpen={trainOpen} onTrainOpenChange={setTrainOpen} onStatusChange={handleModelsStatus} /> : <ManeuverComparisonPanel maneuver={maneuver} direction={direction} onManeuverChange={value => {
      setManeuver(value);
      setDirection(value === "cornering" || value === "swerving" ? "left" : "forward");
    }} onDirectionChange={setDirection} />}
  </section>;
}
