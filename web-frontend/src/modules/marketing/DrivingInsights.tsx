import { Activity, Car, Route, ShieldCheck, Smartphone } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

const insightFeatures = [
  {
    title: "Driving-event insights",
    description: "AI classification helps make sense of vehicle movement.",
    icon: Activity,
    phoneLabel: "Driving events",
    phoneDetail: "Acceleration, braking, and turns",
  },
  {
    title: "Journey context",
    description: "Understand significant events alongside the rental journey.",
    icon: Route,
    phoneLabel: "Journey context",
    phoneDetail: "Location and geofence updates",
  },
  {
    title: "Clear consent",
    description: "Understand what is collected before monitoring begins.",
    icon: ShieldCheck,
    phoneLabel: "Consent & setup",
    phoneDetail: "Permissions and phone calibration",
  },
];

const insightSteps = [
  {
    title: "Prepare your phone",
    description:
      "Review what information is collected and give your consent. Our staff guide you through phone checks, mounting, and calibration before vehicle release.",
  },
  {
    title: "Start your journey",
    description:
      "After staff release the vehicle, location and movement data provide context for your self-drive rental journey.",
  },
  {
    title: "Understand driving events",
    description:
      "AI driving-event classification helps our team review significant events with journey context.",
  },
];

export default function DrivingInsights() {
  return (
    <div className="mx-auto w-full">
      <div className="grid items-center gap-8 md:grid-cols-2 lg:gap-12">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold leading-7 text-foreground">
            How it works
          </h3>
          <ol className="mt-5 space-y-6 border-l border-border pl-5">
            {insightSteps.map((step, index) => (
              <li key={step.title}>
                <h4 className="text-sm font-semibold text-foreground">
                  {index + 1}. {step.title}
                </h4>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  {step.description}
                </p>
              </li>
            ))}
          </ol>
        </div>

        <div
          role="img"
          aria-label="JamJade phone illustration connecting vehicle movement with driving events, journey context, and consent"
          className="flex min-w-0 items-center justify-center md:justify-end"
        >
          <div className="w-full max-w-72 rounded-[2rem] border-4 border-foreground bg-surface px-5 pb-3 pt-3 shadow-sm">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-foreground" />
            <p className="text-xs font-semibold text-primary">JamJade</p>
            <p className="mt-1 text-xl font-semibold leading-tight text-foreground">
              Driving insights
            </p>
            <div className="my-4 flex items-center gap-3 rounded-xl bg-muted px-4 py-3 text-primary" aria-hidden="true">
              <Car className="size-5 shrink-0" />
              <span className="h-px flex-1 bg-border" />
              <Smartphone className="size-5 shrink-0" />
              <span className="h-px flex-1 bg-border" />
              <Activity className="size-5 shrink-0" />
            </div>
            <div className="divide-y divide-border">
              {insightFeatures.map(({ phoneLabel, phoneDetail, icon: Icon }) => (
                <div key={phoneLabel} className="flex items-center gap-3 py-3">
                  <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-foreground">{phoneLabel}</p>
                    <p className="text-xs leading-5 text-muted-foreground">{phoneDetail}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mx-auto mt-2 h-1 w-14 rounded-full bg-border" />
          </div>
        </div>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {insightFeatures.map((feature) => (
          <Card key={feature.title} className="gap-0 rounded-2xl border border-border bg-surface py-0 shadow-sm ring-0">
            <CardContent className="px-5 py-5 lg:px-6 lg:py-6">
              <h3 className="mb-2 text-lg font-semibold leading-7 text-foreground">
                {feature.title}
              </h3>
              <p className="text-sm leading-6 text-muted-foreground">
                {feature.description}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
