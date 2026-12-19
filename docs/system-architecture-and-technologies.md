# System architecture and technologies

Source review: **2026-11-12**. This is the programmer's overview of the current
architecture, technologies used, and agreed future additions. It describes the
inspected checkout, not a verified production deployment. Versions below are
resolved versions in the repository lockfiles, not measurements of a running server
or installed phone build.

The [roadmap](project-status-and-roadmap.md) owns project status. The
[central telematics guide](telematics-master-plan.md) owns detailed RC workflows,
processing methods, contracts, experiments, evidence, and the AI delivery plan.

2026-12-18 retirement and model-library presentation: the Froude candidate and
Avanza override are retired locally and on the hosted demo; all ten vehicles in
each environment resolve to the original RC baseline. The Models table now includes
a shared baseline descriptor and derives its Activated state from the registry,
without a separate active-model card. The descriptor reads bounded frozen metadata,
not sensor samples or forest weights; experimental versions are excluded from the
shared activation list. See the [table contract](telematics-master-plan.md#original-rc-baseline-in-the-models-table--2026-12-18).

The 2026-12-16 backend-only `motion-scale-86-v1` experiment was removed on
2026-12-19; see the [removal note](telematics-master-plan.md#86-scale-experiment-removed--2026-12-19).

2026-12-17 Froude experiment: `RcFroudeTrainingService` derives time-stretched,
linearly resampled 50 Hz prepared signals from the locked RC development source.
The existing registry stores a separate 35-feature forest with original-input and
derived-input grouped metrics. `TrainFroudeExperiment` assigns it to the
vehicle after candidate readiness, retaining historical artifacts. The app/native feature pipeline and original RC model remain unchanged.
See the [central Froude contract](telematics-master-plan.md#froude-derived-rc-replacement-experiment--2026-12-17).

## RC model versioning — 2026-12-05

2026-12-13 experimental extension: Laravel now supports an audited model
assignment per booked vehicle ID for the operator's motorcycle demo using an
existing Avanza record. A project-local Artisan command trains a separate ±5%
acceleration augmentation candidate through the existing Python/private-forest
pipeline. Only development folds receive synthetic variants; monitoring segments
pin the assigned model hash through existing mobile contracts. The local candidate
is trained and assigned; hosted rollout and physical motorcycle validation remain
pending. See the [experiment contract](telematics-master-plan.md#vehicle-specific-motorcycle-augmentation-experiment--2026-12-13).

Laravel now owns a versioned RC model registry and immutable training selections.
An explicit web Admin action queues a candidate; the project-local
`rc:models:work` Artisan worker uses pinned `backend/ml/.venv` Python/scikit-learn,
exports an encrypted private JSON forest, and checks PHP prediction parity.
The web source chooser can inherit the baseline's checksum-bound frozen
training export or a ready owned version's immutable evidence selections, then
append new reviewed recordings. Encrypted training-basis metadata records that
lineage; evaluation recordings/sessions remain excluded. Shared Admin web reads
preserve original mobile ownership. Session-grouped validation precedes separate activation/rollback. Active-session
model hashes remain fixed. Updated Kotlin/Swift uploaders accept that pinned hash;
older clients retain baseline behavior. No model weights move into either frontend.
This adds no global server service or external training provider. Real-car vehicle
types are configurable metadata/setup previews; booked vehicles continue using the
RC demo. See the [central contract](telematics-master-plan.md#rc-model-versions-and-real-vehicle-preparation--2026-12-05).

## Application architecture

JamJade has three independently managed applications in one repository. Both
frontends use Laravel as the shared API and business-rule authority. Each
application has its own dependencies and commands.

```mermaid
flowchart TD
    W[Next.js website: Owner, Admin and Staff] -->|HTTP services; session cookies and CSRF| B[Laravel API and domain services]
    M[Expo / React Native: Android maintained; iOS foundation experimental] -->|HTTP services; Sanctum bearer token| B
    R[Android Kotlin RC recorder] -->|Local Expo module interface| M
    B --> D[Relational database through Eloquent]
    B --> F[Private research files and derived artifacts]
    B --> V[Laravel Reverb private fleet updates]
    V -->|Change notification followed by authorized API reread| W
```

RC research uses owner-bound mobile collection and shared Admin web review. Its native
module and development/standalone Android builds extend the mobile codebase;
recording a research trial does not require a rental booking.

iPhone/iPad parity was reopened on 2026-12-01. The existing mobile codebase now
declares iOS builds, native permission purpose strings and tablet support. Its
app shell accepts iOS, maps select native Apple Maps, and PayPal selects an iOS
native authentication session with order-bound callback verification. Android
keeps Google Maps and Custom Tabs. No packages were added. Rental GPS now uses
the existing Expo location/task APIs on both platforms, with iOS Always access,
system location visibility and explicit consent/session cleanup; physical iOS
acceptance is recorded in the platform guide. The current Admin research parity
implementation shares Collect/Recordings across Android and iOS. Core Motion
originals retain protocol 3 and native units; Laravel validates, encrypts and verifies
their explicit chunk uploads alongside unchanged Android protocol 2. Web inspection
retains source provenance; explicit canonical preparation feeds the existing model.
The bounded summary-only diagnostic remains a separate engineering capability.
See the [Admin research contract](telematics-master-plan.md#shared-admin-research-parity--2026-12-05).
The first ARM64 native simulator
Release build passed and rendered the public welcome screen in the
iOS 18.4 simulator with bundled JavaScript/assets, Xcode 16.3 and macOS 15.2;
the operator's iOS 26.5 phone is recognized with Developer Mode enabled. This
does not validate authenticated flows or sensor/background behavior. The ARM64
physical-device Release build also passed free Personal Team signing and installed
with the existing public API configuration. After developer trust, the operator
confirmed standalone launch and a loaded vehicle catalog on the iPhone.
Authenticated flows and other physical acceptance remain pending. See
[platform status, source paths and gates](android-only-mobile.md#ios-foundation-and-full-parity-target--2026-12-01).
The Android Admin collection UI also provides local setup previews for 4-seater,
7-seater and 12+ seater vehicles. Only RC Pilot reaches the current native
recording contract; the preview adds no real-vehicle backend/native profile.
See the [vehicle-first UI boundary](telematics-master-plan.md#android-admin-vehicle-first-collection-ui--2026-11-15).

The shared iOS rental adapter now uses Swift Core Motion behind the existing
Customer/Driver calibration and monitoring services. Explicit protocol-5 source
conversion feeds the same ordered 35 features and pinned Laravel forest; private
CryptoKit/Keychain feature queues and ephemeral URLSession handle transfer. Android
protocols remain unchanged. Backend rollout and physical acceptance remain pending;
see the [shared iOS contract](telematics-master-plan.md#shared-ios-calibration-and-existing-model-integration--2026-12-02).
Admin research now uses the same screens and service interface on both platforms.
`ios-collection-recorder.ts` adapts the shared UI to encrypted Swift storage,
preflight checks, session/mount bindings, explicit originals transfer and native
feature queues. Core Motion originals remain separate from their canonical
processing representation. Physical research acceptance and the iPhone recorder's
experimental duration limit remain; see the central contract linked above.

Rental setup is a separate server-owned flow: six device checks followed by
stationary and forward reference captures, then explicit authorized release. Owner/Staff can release both rental types; the current assigned Driver can also release an arrived, eligible With Assigned Driver rental. The captures
use the same native Android sensor source as RC collection and submit bounded
summaries to Laravel. See the
[native calibration contract](telematics-master-plan.md#native-pre-release-calibration).

Released rental GPS and RC motion have independent collectors behind the shared
Start/Resume and Pause controls. Either collector can start the rental's single
trip through its authorized Laravel endpoint. A motion start needs no GPS fix;
GPS records consent and location only when its own validated update arrives.
See [independent rental collectors](telematics-master-plan.md#independent-rental-collectors--2026-11-16)
for runtime behavior, source paths and verification limits.

| Layer | Responsibility and implementation pattern | Source |
| --- | --- | --- |
| Laravel backend | Routes/middleware and authorization control entry; Form Requests validate input; services own domain workflows; Eloquent handles persistence; API Resources shape model responses. | [Routes](../backend/routes), [requests](../backend/app/Http/Requests), [services](../backend/app/Services), [resources](../backend/app/Http/Resources) |
| Web frontend | Next.js App Router composes management modules. Forms and Zod schemas provide client feedback; domain services use the shared HTTP client for Laravel requests. | [App routes](../web-frontend/src/app), [modules](../web-frontend/src/modules), [forms](../web-frontend/src/forms), [services](../web-frontend/src/services) |
| Management dashboard | Owner/Staff-only calendar-centered Next.js module reads the shared Laravel dashboard response. Technical Admins land on Fleet Monitoring; their dashboard page/API is retired. `ReportService` owns calendar/receipt metrics; `DashboardOverviewService` supplies permission-scoped daily operations, balances and fleet/maintenance summaries. | [Dashboard implementation and checks](web-ui-refinement.md#calendar-centered-dashboard--2026-11-11) |
| Management report exports | `ReportAnalyticsService` owns scoped aggregates and record queries. `ReportCsvExportService` streams one sectioned CSV for all permitted report tabs, with summaries, chart data and all matching records. Next.js requests the selected period/filters through its report service. | [Combined CSV](web-ui-refinement.md#combined-report-csv--2026-11-25) |
| Shared website date controls | `DatePicker` composes the shared Calendar, Popover and form controls. It preserves date-only/Manila datetime values and passes validation and request handling to the existing forms/services. | [Implementation and verification](web-ui-refinement.md#shared-date-pickers--2026-12-07) |
| Mobile frontend | Expo Router composes shared screens; Android is maintained and iOS foundation code is experimental. Domain services isolate API calls/device behavior; the secure-storage abstraction persists authentication tokens. | [Routes](../mobile-frontend/app), [services](../mobile-frontend/services), [token storage](../mobile-frontend/services/http/auth-storage.ts) |
| Native RC recorder | A local Expo module bridges TypeScript to Kotlin. An Android foreground service and SensorManager collect original streams into encrypted local files. Explicit upload transfers them to Laravel. | [TypeScript adapter](../mobile-frontend/services/telematics/native-recorder.ts), [Kotlin implementation](../mobile-frontend/modules/rc-recorder/android/src/main/java/com/jamjade/rcrecorder) |
| iOS Admin research | Shared collection UI backed by Swift/Core Motion protocol-3 originals, encrypted metadata/recovery, explicit chunk upload, source-aware Laravel/web processing and the existing feature/model pipeline. Physical acceptance remains pending. | [Native implementation](../mobile-frontend/modules/rc-recorder/ios), [shared adapter](../mobile-frontend/modules/rc-recorder/ios-collection-recorder.ts) |

Android PayPal checkout uses the installed `expo-web-browser` Custom Tabs API
through [`paypal-browser.ts`](../mobile-frontend/services/payments/paypal-browser.ts),
with screen lifetime managed by [`use-paypal-browser.ts`](../mobile-frontend/hooks/use-paypal-browser.ts).
The shared handler owns deep-link and app-state cleanup; Laravel remains the
capture/abandonment boundary. See [checkout retries](booking-rental-lifecycle.md#android-paypal-checkout-retries--2026-11-15).

Laravel also owns the distinct terminal `no_show` booking status, elapsed-period
eligibility and required acknowledgement. Web management uses Reject for Pending
and separate Cancel/No-show decisions for Confirmed; No-show uses a reason form
and a second confirmation. Both frontend read contracts include No-show in final
history, while payment/refund guards remain server-owned. Historical
Cancelled/no-show records are retained without a data rewrite. See
[final booking outcomes](booking-cancellation-policy.md#final-booking-outcomes--2026-11-15).

Customer mobile also submits owned unpaid-pending cancellation to Laravel at
`POST /api/mobile/bookings/{booking}/cancel`. The booking policy, locked transition
and payment evidence own eligibility; mobile renders the server's action flag.
Paid/confirmed cancellation and refunds keep their management boundaries. See
[mobile unpaid cancellation](booking-cancellation-policy.md#mobile-unpaid-cancellation--2026-11-15).

Vehicle image delivery — 2026-11-12: the public vehicle showcase, management
gallery, and 64 px management detail thumbnail use Next.js image optimization for
responsive, cached variants; uploaded originals remain intact. When the website is
opened through its public tunnel, the web client uses same-origin API/storage paths
and Next.js rewrites `/storage` to Laravel, so image URLs do not point at the
visitor's own loopback address. See [`CarShowcase`](../web-frontend/src/modules/marketing/CarShowcase.tsx),
[`VehicleImageGallery`](../web-frontend/src/modules/management/vehicles/components/VehicleImageGallery.tsx),
[`VehicleDetailsPage`](../web-frontend/src/modules/management/vehicles/VehicleDetailsPage.tsx),
[web URL resolution](../web-frontend/src/services/http/config.ts), and
[Next.js rewrites](../web-frontend/next.config.ts). Lint passed and Next.js
compiled the optimized build; the production build did not finish type-checking
because of existing errors in `FleetTrackerModule.tsx`. Browser/network timing
was not measured.

Vehicle condition diagrams — updated 2026-12-06: initial inspections use car SVGs
for Sedan/SUV and van SVGs for Van, independent of seats. Legacy null and custom
types retain the previous seat-based fallback. Laravel stores the
diagram on each inspection. Standalone reinspections use current vehicle type and fallback seats and
require fresh damage review when the body changes; booking inspections inherit
their baseline diagram. Historical markers and signatures remain intact. The web reuses its inline SVG,
silhouette, marker and zoom renderer. No mobile catalog contract or package
dependency changes are required. See [vehicle condition diagrams](vehicle-condition-architecture.md#car-and-van-diagrams--2026-12-01).

Backend validation and authorization remain authoritative even when a frontend
validates or hides a control. Web authentication uses Laravel's stateful
session/cookie/CSRF flow; mobile authentication uses Sanctum bearer tokens through
the existing secure storage abstraction. See the
[web HTTP client](../web-frontend/src/services/http/client.ts),
[mobile HTTP client](../mobile-frontend/services/http/client.ts), and
[backend middleware configuration](../backend/bootstrap/app.php).

Account security limits are enforced centrally by Laravel's cache-backed named
limiters. Web/mobile login share the normalized identifier failure budget;
code-request and verification budgets remain separate. Both HTTP clients expose
`Retry-After` through `ApiError.retryAfter`, and form-owned countdown hooks use
absolute deadlines without automatically replaying throttled writes. Existing
cache configuration is reused; no package or native configuration was added.
See [account security limits](user-roles-and-access.md#account-security-cta-limits--2026-11-18)
for exact limits, source paths and verification boundaries.

New mobile Customer registration uses a separate pending-registration record and
Laravel's configured Gmail SMTP transport. A six-digit code expires after 15
minutes; only successful verification creates the Customer/profile and issues a
Sanctum token. Mobile retains pending metadata in memory and persists the verified
session through the existing secure-storage boundary. No new runtime dependency
or native configuration is introduced. Existing login and account-email changes
remain separate. See [registration contracts](user-roles-and-access.md#mobile-registration-email-verification).

Customer mobile password recovery uses a distinct Laravel-managed email-code
challenge and one-use reset token; it does not modify the registration challenge
or web sign-in. The mobile auth service owns these requests, and successful reset
revokes mobile sessions. See the [account guide](user-roles-and-access.md#mobile-registration-email-verification).

## Technologies currently used

Completed-rental feedback uses Laravel's `booking_feedback` table and
`BookingFeedbackService`, Form Requests, policies and API Resources. Customer
mobile submissions use the existing bearer-token API; management lifetime review
and curation use the stateful web session. The public paginated testimonial API
exposes only Admin/Owner-starred written reviews with first-name/last-initial
display names; customer publication permission is not required. Next.js reuses
the Reports table/dialog and former marketing carousel; Expo reuses its booking
sheet and shared form controls. No dependencies or native configuration were
added. See [Customer feedback](customer-feedback.md) for contracts and verification.

Hosted-demo preparation — 2026-11-12: BerryPanel is the selected deployment
target, with `main` as source and `jamjadecarrental.tech` managed in Hostinger DNS.
The current Composer production lock requires PHP 8.4 despite the manifest's
broader PHP 8.3 constraint. Production RC access is now an explicit opt-in through
`TELEMATICS_HOSTED_RC_DEMO` plus the `rc_demo` profile. No additional server runtime
was introduced. See [deployment setup](deployment-berrypanel.md) and the
[central RC boundary](telematics-master-plan.md#hosted-rc-demo-deployment--2026-11-12).
Public deployment and Android acceptance remain pending.

| Area | Technologies and role | Version/source evidence |
| --- | --- | --- |
| Backend | PHP and Laravel; Eloquent ORM; Sanctum authentication; Reverb broadcasting. | PHP requirement `^8.3` in [composer.json](../backend/composer.json); Laravel **13.9.0**, Sanctum **4.3.2**, Reverb **1.12.0** in [composer.lock](../backend/composer.lock) |
| Database | Laravel database configuration and migrations. The example environment selects MySQL; the configuration fallback is SQLite. The deployed database engine/version is not established by this source review. | [Example configuration](../backend/.env.example), [database configuration](../backend/config/database.php), [migrations](../backend/database/migrations), [ERD](ERD.md) |
| Web application | Next.js **16.2.4**, React **19.2.4**, TypeScript **5.9.3**. | [Manifest](../web-frontend/package.json), [lockfile](../web-frontend/package-lock.json) |
| Web interface and forms | Tailwind CSS **4.3.0**, shadcn/ui primitives with Radix UI, React Hook Form **7.76.0**, Zod **4.4.3**, Recharts **3.8.1** for charts; React DayPicker **9.14.0** for the shared date/date-time input calendar, composed with existing Radix Popover and Select controls. | [Web dependencies](../web-frontend/package.json), [resolved versions](../web-frontend/package-lock.json), [UI primitives](../web-frontend/src/components/ui) |
| Web maps and fleet updates | Shared Google Maps JavaScript loader; Laravel Echo and the Pusher-compatible client connect to Reverb. Fleet updates invalidate data and trigger authorized rereads. Selected-rental addresses use Laravel-authorized Geoapify reverse geocoding with a private server key, one-minute per-rental request limiting and a single encrypted temporary result bounded by GPS retention. The website keeps the dated last resolved address while waiting for changed-point updates. See the [central address contract](telematics-master-plan.md#geoapify-fleet-addresses-and-one-minute-updates--2026-12-08). | [Map loader](../web-frontend/src/lib/google-maps.ts), [fleet subscription](../web-frontend/src/services/fleet/fleet-realtime.ts) |
| Android application | Expo SDK **54.0.37**, React Native **0.81.5**, Expo Router **6.0.24**, TypeScript **5.9.3**, NativeWind **4.2.4**; React Hook Form and Zod for forms. | [Manifest](../mobile-frontend/package.json), [lockfile](../mobile-frontend/package-lock.json) |
| Device services | Expo SecureStore **15.0.8** for persisted auth tokens and versioned per-customer document-agreement choices on the same installation; Expo Location **19.0.8** and TaskManager for location flows; Expo Sensors **15.0.8** for existing sensor-related flows. Original RC v2 recording uses the custom Kotlin module. | [Mobile dependencies](../mobile-frontend/package.json), [document agreement](../mobile-frontend/lib/customer/document-privacy-agreement.ts), [telematics services](../mobile-frontend/services/telematics), [native recorder](../mobile-frontend/modules/rc-recorder) |
| Native recording protection | Android Keystore-backed AES-GCM encryption for local research storage. | [RecorderStore.kt](../mobile-frontend/modules/rc-recorder/android/src/main/java/com/jamjade/rcrecorder/RecorderStore.kt), [EncryptedFrames.kt](../mobile-frontend/modules/rc-recorder/android/src/main/java/com/jamjade/rcrecorder/EncryptedFrames.kt) |
| Current research processing | PHP services perform bounded server synchronization, filtering, and fixed vehicle-frame projection; TypeScript provides inspection/preview behavior. These are experimental signal-processing implementations. | [RcMotionProcessing.php](../backend/app/Services/RcMotionProcessing.php), [RcProcessingRunService.php](../backend/app/Services/RcProcessingRunService.php), [web research module](../web-frontend/src/modules/management/research) |
| Offline pilot preparation | Local Laravel commands create encrypted frozen interval exports and versioned development-only statistics (30 numeric features per selected interval). No Python dependency or trained model is added by this step. | [RcPilotDatasetExportService.php](../backend/app/Services/RcPilotDatasetExportService.php), [RcPilotFeatureService.php](../backend/app/Services/RcPilotFeatureService.php), [feature contract](telematics-master-plan.md#development-interval-features--2026-11-08) |
| Offline development training | A local Laravel command passes verified development features through memory to isolated Python **3.14.3** / scikit-learn **1.9.1**, NumPy **2.5.4** and SciPy **1.18.1**. Fixed majority/logistic/forest comparisons use whole-session validation; reports/candidates remain encrypted in Laravel private storage. | [Pinned dependencies](../backend/ml/requirements.txt), [trainer](../backend/ml/train_pilot.py), [Laravel orchestration](../backend/app/Services/RcPilotTrainingService.php), [model comparison contract/results](telematics-master-plan.md#first-development-model-comparison--2026-11-08) |
| Admin RC monitoring | Native synchronized/filter/vehicle-frame windows feed the unchanged forest through Laravel. The private PHP tree export preserves scikit-learn float32 splits and leaf voting, removing Python startup from each request. Encrypted queues retain delivery intent; the Admin view polls grouped events every two seconds. | [Native pipeline](../mobile-frontend/modules/rc-recorder/android/src/main/java/com/jamjade/rcrecorder/DriveMotionPipeline.kt), [runtime](../backend/app/Services/RcRuntimeForestService.php), [connected runtime contract/checks](telematics-master-plan.md#connected-admin-rc-monitoring--2026-11-10) |
| Admin Model Explorer | Local-only, owner-bound Admin view for comparing reviewed maneuvers using saved prepared signals. Saved contact review timing is stored separately from annotations and training data. | [Comparison service](../backend/app/Services/RcManeuverComparisonService.php), [implementation boundary](telematics-master-plan.md#reviewed-maneuver-comparison--2026-11-11) |
| Rental RC monitoring | Separate consented Customer/current-Driver native foreground collector reuses the tested feature pipeline and private forest. Feature segments belong to the existing released rental trip; Fleet details show trip-scoped events. The booked vehicle and RC sensor source remain distinct. | [Rental motion contract](telematics-master-plan.md#connected-rental-rc-motion-monitoring--2026-11-10) and [final driving reports](telematics-master-plan.md#final-driving-reports--2026-11-12). Physical rental acceptance and remount realignment remain pending. |
| Verification tools | Pest **4.7.0** and Pint for backend checks; ESLint and TypeScript for frontends; focused `.test.mjs` checks exist for selected frontend contracts/domain behavior. General frontend component-test foundations remain pending. | [Backend tooling](../backend/composer.json), [web scripts](../web-frontend/package.json), [mobile scripts](../mobile-frontend/package.json), root [verification rules](../AGENTS.md#testing-and-verification) |

## How the research implementation currently works

1. An authorized operator uses Collect to organize recording sessions and mount
   versions, complete the applicable bounded setup steps, and explicitly start/stop
   the native Android recorder.
2. Kotlin records original sensor streams locally with their timestamps. Encrypted
   originals and recovery metadata are retained on the device.
3. The operator explicitly uploads resumable chunks. Laravel validates ownership,
   the recording contract, and file integrity before marking a recording verified.
4. The web review follows **Check recording → Prepare signals → Label and review**.
   Bounded processing runs and revisioned interval annotations preserve their
   source/version information. Human review remains necessary.
5. Researcher-operated local commands freeze selected interval measurements into
   an encrypted package, then compute development-only interval statistics. Source
   hashes, session splits and metadata remain separate from numeric model inputs.
6. A local training command compares three fixed classifiers with one development
   research session held out at a time, then encrypts fitted candidates and the
   comparison report. It does not serve predictions to the website or phone.

This flow is implemented in code with experimental processing and limited physical
evidence. It does not establish approved training data or classifier accuracy. See
the central guide's [runtime boundary](telematics-master-plan.md#phase-2-pilot-implementation-current-runtime-boundary)
and [current baseline](telematics-master-plan.md#current-implementation-baseline)
for exact capabilities and outstanding checks.

## Agreed future additions

These are roadmap targets. A specific library, version, deployment layout, or model
is recorded as selected only when the implementation decision has actually been made.

| Planned addition | Intended approach | Current boundary and owning reference |
| --- | --- | --- |
| Reproducible training dataset | Reviewed annotations, explicit inclusion decisions and versioned processing/feature provenance. Local frozen-pilot export and development statistics are implemented. | General web dataset approval/export, validated preprocessing and live window parity remain pending; [dataset boundaries](telematics-master-plan.md#processing-dataset-inclusion-and-model-use-boundaries) |
| Offline model training and evaluation | Pinned local Python/scikit-learn whole-session comparison selects a 35-feature random forest. Reserved isolated-interval evaluation and experimental continuous replay are implemented. | Admin RC and first rental RC inference are connected; broader continuous validation remains pending; [comparison/results](telematics-master-plan.md#first-development-model-comparison--2026-11-08) |
| Private backend inference | Native 35-feature windows pass through Laravel to a private PHP export of the frozen forest. Owner-bound sessions retain encrypted, idempotent receipts and grouped events. | Rental motion is connected. Physical rental acceptance and dynamic realignment remain pending. See the [inference plan](telematics-master-plan.md#live-inference-reporting-and-scoring). |
| Driving-event alerts and reports | Authorized Reverb channels update Fleet Monitoring. Completing the rental closes monitoring/uploads and finalizes the grade, measured coverage and deductions from server-received readings, with a main-inbox report notice. The scheduled command catches up completed rentals without a report. | [Completion cutoff](telematics-master-plan.md#completed-rental-monitoring-cutoff--2026-12-03). |

## Keeping the implementation record useful

For each completed change, update the owning domain guide with the purpose,
implemented behavior and data flow, technology/method and version where relevant,
source files/contracts, checks actually completed, and remaining limitations.
Update this overview when a technology or application responsibility changes;
update the roadmap when a phase changes status.

Keep experimental results dated and traceable. Promote planned work to implemented
only after checking the source, and record physical verification separately from
builds or automated tests. This documentation is the persistent project record for
programming, maintenance, and explaining the system during the capstone defense.

### Management portal route ownership — 2026-12-19

Owner business pages and API requests use `/owner`, technical Admin uses `/admin`,
and Staff uses `/staff`. The single sign-in screen uses neutral session endpoints
under `/api/management/auth/{login,me,logout}`. Laravel retains cookie/session/CSRF
authentication and enforces active management membership, an exact effective-role
namespace match, then the existing permission/policy and validation checks.
Mobile Sanctum tokens and native/research contracts are unchanged.

`routes/web.php` composes focused route files under `routes/management/` and reuses
existing controllers/services. Next.js Owner page entries reuse management modules
and the existing shell; its role registry and access guard select authorized pages.
`src/services/management/portal.ts` resolves service paths from the authenticated
account, with shared auth establishing/clearing that browser state. Next.js
header-sensitive proxy rules and Laravel CORS include all three namespaces.
Route-name-dependent validation/response fields, exports, navigation counts,
Fleet private-channel authorization, rate limits and business-failure audit matching
move with the endpoints. No database migration or application dependency is added.

Backend and website must deploy together. Retired Admin business/auth routes have
no aliases. See the [active namespace contract and verification](user-roles-and-access.md#separate-management-portal-namespaces--2026-12-19).

### Owner verification for management writes

Laravel issues and consumes one-time owner email codes at protected web write endpoints. `OwnerVerificationService` binds the actor, action, validated data and locked state, and commits consumption with the mutation. The web HTTP service opens a shared confirmation/code dialog when the server requires verification. Fee pricing uses one combined transaction; legacy pricing writes remain protected. See [roles and access](user-roles-and-access.md#owner-verification).

The shared Personnel form uses `/owner/personnel` for Owner management and `/staff/personnel` for the Staff Driver directory. Only Owner manages Admin, Staff and Driver accounts; technical Admin has no Personnel access and Staff has no personnel writes. Invitation issuance and acceptance are disabled. See [roles and access](user-roles-and-access.md#owner-and-admin-accounts).

Mobile profile address selection uses the server-side PSGC directory and a bounded
PHLPost postal-code snapshot; see [Roles and access: mobile profile address directory](user-roles-and-access.md#mobile-profile-address-directory--2026-11-13)
for source, validation, and coverage limits.

The Admin-only Activity Log combines allowlisted business activity records and selected
operational failures into a paginated, read-only Success/Failed view with actor,
module, action and search filters. Technical/address-directory issues, telematics and research are excluded. See [Activity Log](user-roles-and-access.md#activity-log).

Personnel photo updates use Laravel-authorized web endpoints and public storage. The Owner web profile uses Laravel session authentication, a database-backed emailed verification challenge for email changes, and the shared password rules. See `user-roles-and-access.md` for permissions and current verification limits.


### Driver assignment and pickup workflow — 2026-11-21

Laravel owns automatic assignment at booking confirmation, assignment locking at finalized Outgoing Inspection, reported pickup progress and Driver-authorized rental release. `DriverPickupService` publishes action eligibility through Booking/Handover Resources and handles the current Driver's token-authenticated workflow mutations under booking locks. Staff-started device setup and calibration happen before departure; departure and arrival require complete setup. Mobile groups departed/arrived Confirmed services in its Active tab through `lib/bookings/driver-service-tabs.ts`, while explicit Start rental remains the release transition. The service reuses `BookingService` and `RentalReadinessService` for release, leaving device evidence and monitoring in their existing domains. `booking_assignments.on_way_at/arrived_at` are reported pickup timestamps, not sensor evidence or location history.

`booking_driver_updates` is an encrypted operational email outbox separate from immutable payment documents. Existing Laravel mail/cache/database facilities and the scheduler provide after-commit dispatch, retry and stale-update suppression; no dependency or native configuration is added. Mobile form/schema/API modules own pickup and release actions; Next.js reuses Prepare Rental and personnel forms. Customer Driver details cross the Resource/DTO/mapping boundary explicitly. Staff/Driver phone validation is required at the Laravel and web form boundaries. See the [lifecycle](booking-rental-lifecycle.md#assigned-driver-pickup-and-release--2026-11-21), [notifications](mobile-notifications.md#driver-assignment-and-pickup-updates--2026-11-21), and [PDF contract](booking-financial-documents.md#driver-contacts-and-two-page-rental-information--2026-11-21).

Charge emails — 2026-11-29: Laravel's `BookingChargeEmailService` owns the new
encrypted `booking_charge_emails` outbox for recipient-separated finalized-charge
summaries and Driver PayPal payment confirmations. Existing database transactions,
cache locks, mail and scheduler provide after-commit delivery and bounded retries;
Customer payment-document issuance and both frontend contracts remain unchanged.
See [charge email implementation, migration and checks](late-return-workflow.md#finalized-charge-emails--2026-11-29).

## Management access separation — 2026-11-23

Owner handles business operations, technical Admin handles research/monitoring, and Staff handles daily rental work with Owner email verification for permitted sensitive writes. Separate `/owner`, `/admin` and `/staff` routes compose shared modules; Owner does not require Admin membership. Laravel fixed permission ceilings, the reversible permission snapshot migration, Form Requests and restricted Resources enforce access independently of the sidebar. Staff report sections omit financial analytics; technical Driving Analysis uses a separate nonfinancial booking projection. No new package, identity table, native permission, approval queue or external provider was added. See [roles, sources and verification](user-roles-and-access.md#owner-technical-admin-and-staff-separation--2026-11-23).

Verification: the management-access change passed the full backend suite (1,521 tests / 9,793 assertions), scoped PHP formatting, web lint, TypeScript and production build. See the role guide for the existing broader-check failures and pending browser/live-mail acceptance.


## License OCR assistance — 2026-11-26

Laravel now has a Customer-only license extraction endpoint backed by
the host Tesseract CLI through Laravel's installed Process support. The mobile
license form previews and explicitly applies suggested license number/expiration
date values, with additional name/address previews that do not change the profile through the existing API service and Zod boundary. Final document
submission, manual review and self-drive eligibility remain authoritative in
Laravel. OCR itself adds no web upload flow, queue or Composer wrapper. The separate
guided capture feature below adds mobile native camera/image-processing dependencies. Local Homebrew Tesseract 5.5.4/English data and a synthetic Laravel service
check are verified; production-host installation and physical accuracy acceptance
remain pending. See [license OCR contract, setup and verification](user-roles-and-access.md#drivers-license-ocr-assistance--2026-11-26).


### Guided mobile license capture — 2026-11-26

Driver's license cards now offer an Expo Camera 17 capture modal with guide,
torch and confirmation. Expo Image Manipulator 14 crops/compresses the explicit
capture; a dedicated document service owns processing and temporary cleanup.
Both are Expo SDK 54 native dependencies requiring a rebuilt Android binary;
previous APKs keep the gallery fallback. Permission/configuration, coordinate
mapping, tests and physical acceptance limits are recorded in the
[guided camera contract](user-roles-and-access.md#guided-license-camera--2026-11-26).


### Mandatory OCR completeness — 2026-11-29

Both gallery selection and camera confirmation now check all four license-front
fields before accepting the image. Laravel repeats OCR on final upload before
storing files or changing document state. Missing fields return 422; OCR downtime
returns 503 and blocks submission. Manual corrections remain available after a
complete scan; missing OCR fields cannot be supplied manually to bypass the gate.
Back images, proof of address and Staff approval are unchanged. See the
[mandatory completeness contract and checks](user-roles-and-access.md#mandatory-license-front-completeness--2026-11-29).

Failed selected-image rechecks and final-upload front-image rejections invalidate
mobile acceptance until a successful retry. Navigation and consent changes cancel
pending scans; interrupted camera captures retain temporary-file ownership and
cleanup. See [rejection/retry behavior and verification](user-roles-and-access.md#license-rejection-and-retry-follow-up--2026-11-29).

### Guided document submission — 2026-11-30

The mobile license route composes a read-only submitted-document screen and a
separate Front → Back → Review form. Its profile hook owns RHF/API behavior and a
domain reducer guards capture transitions; existing camera, image-processing,
form, footer and preview treatments are reused. Scanning is automatic and the
four confirmed fields are submitted together. The customer store retains the
submitted license separately from draft form values, and Pending stays read-only.

Laravel now stores corrected license name/address in nullable encrypted TEXT
columns on `customer_documents`, alongside the existing number/date. Profile
identity is unchanged. The Resource and both clients carry the added fields;
Staff review displays them within its existing document metadata section.
Apply `2026_11_30_000001_add_license_holder_details_to_customer_documents_table`
before deploying the updated application code. See the
[guided flow, source ownership, checks and physical limits](user-roles-and-access.md#guided-license-submission-and-saved-details--2026-11-30).

### License OCR column recognition — 2026-12-01

`LicenseOcrService` retains its plain-text fast path and retries incomplete reads
once with Tesseract's TSV word boxes and confidence values. Both subprocesses
share the existing 15-second budget. `LicenseOcrLayoutParser` associates printed
headings with nearby value rows using relative geometry; bounded heading typo
tolerance never changes customer values. Conflicting readings remain incomplete.
The same service runs during initial extraction and final upload, preserving the
four-field gate, request cleanup, response contract and mobile review flow.
No dependency, schema or client change is required. See
[implementation, verification and accuracy limits](user-roles-and-access.md#license-ocr-column-recognition--2026-12-01).

### License DL Codes — 2026-12-02

License extraction returns `dl_codes`. Since 2026-12-04 all five front-side facts,
including DL Codes, are required for scanning and new submissions. A final,
bounded automatic-layout pass can read the smaller codes area after the other
four fields are complete; all OCR processes share the existing timeout. Mobile Review adds
one editable field and the submitted viewer shows its saved value. Laravel
validates the corrected value and stores nullable encrypted `dl_codes` on the
license document; the Resource exposes `dlCodes` to mobile and the existing web
Self-Drive Verification details. Historical records retain null. Apply
`2026_12_02_000001_add_dl_codes_to_customer_documents_table` before deployment.
See [current contract and verification](user-roles-and-access.md#required-dl-codes-and-document-review-layout--2026-12-04).

Self-Drive Verification shows registered identity in its own card above Emergency
contact. Its detail-only customer Resource exposes registered name, age,
birthdate and address from the loaded profile even without a submitted license.
Submitted license facts remain separate; age remains a Laravel profile
calculation. Staff compares the two sources manually. See
[current review layout and checks](user-roles-and-access.md#required-dl-codes-and-document-review-layout--2026-12-04).

### Cash payment boundary — 2026-12-04

`CashPaymentService` owns cash requests and authorized receipt alongside
`PayPalCheckoutService`; both reuse generic unpaid creation/revision in
`BookingService` and the signed `CreateBookingPaymentRequest` contract. Cash uses
the existing `payments` and `payment_charge_allocations` tables. Pending rows do
not update paid projections; receipt atomically confirms initial bookings,
settles the responsible balance, records staff/time/notes and queues the existing
payment document/notification services. A nullable staff FK and receipt notes are
added by the December 4 migration; no external payment provider or new package is
needed. `CashPaymentResource` carries payer-scoped request state to both clients.

The shared mobile method selector and settlement card offer PayPal/Cash in the
existing booking, balance and Driver payment screens. Web receipt forms remain
under `src/forms/booking/`, with services and Zod in their booking domains; the
Bookings menu/detail payment tab provide the action, including Driver debt on
completed rentals. Server locks prevent simultaneous unresolved cash and online
settlement of the same payer's balance. See the [cash lifecycle](booking-rental-lifecycle.md#cash-down-payments-and-settlement--2026-12-04)
for contracts, validation, checks and physical/deployment limits.

PayPal mock-defense settlement stores original payables separately from snapshotted provider charge amounts in Laravel payments. The shared checkout service verifies the provider amount before settling original balances and allocations. See [the financial document guide](booking-financial-documents.md#mock-defense-paypal-settlement--2026-12-08).

Driver rental release now hands a one-use operator/booking-scoped foreground start instruction to the shared mobile monitoring controls. Existing consent, permissions and independent collection services own startup. See [the Driver release handoff](telematics-master-plan.md#driver-start-rental-monitoring-handoff--2026-12-08).


### Independent rental monitoring controls — 2026-12-13

The shared mobile Telematics action hook now owns GPS-only, motion-only and joint
pause/resume intent. Laravel accepts an optional GPS-only pause scope while
preserving the existing default motion cutoff for released clients. The native
collectors, authorization and calibration owners are unchanged; no dependency or
migration is added. See the [central control contract](telematics-master-plan.md#independent-gps-and-motion-pause-controls--2026-12-13)
for source paths, iOS background-support behavior and verification.


### Experimental model removal — 2026-12-13

RC model versions now use Laravel soft deletion. The vehicle experiment command
removes only the requested owned augmentation version and its assignments;
registry artifact reads retain deleted versions for pinned historical sessions.
Normal list/training/activation selection excludes them. This adds one timestamp
migration and no package or mobile contract. See the [central removal contract](telematics-master-plan.md#removal-of-the-motorcycle-augmentation-experiment--2026-12-13)
for rollout, verification and the separate requested motorcycle-training preparation.


### Independent iPhone motorcycle collection — 2026-12-14

The existing Admin research UI and encrypted native iOS protocol-3 recorder now
support a separate motorcycle group/session/mount preset and maneuver catalog.
Native capability gating excludes unsupported binaries/Android from that path;
Laravel binds motorcycle context to the original portrait iPhone manifest. The
website inspector displays motorcycle provenance. Mixed Drive stores originals
without RC inference, and the existing RC training freezer rejects this preset.
No noise injection, new sensor library or motorcycle trainer is introduced.
See the [central contract](telematics-master-plan.md#independent-motorcycle-admin-collection--2026-12-14)
for lifecycle, rollout, verification and physical-acceptance limits.


## Source cleanup audit — 2026-12-18

A conservative repository-wide audit checked tracked frontend imports, platform
variants, route/config/script/test entry points, backend class references and asset
references before deleting anything. No additional unreachable application files
were confirmed. A mobile research fixture remains because contract tests use it;
inspection SVGs with generated filenames and saved thesis diagrams also remain.
Framework-discovered migrations, native project/generated directories, Laravel
runtime placeholders, uploads/private storage and historical model readers/artifacts
were retained. No runtime feature, dependency, API contract or stored data changed.

The cleanup removed 17 empty source folders left by previews, old video-auditing
paths and unused form/store placeholders; guarded `rmdir` calls skipped symlinks
or nonempty directories. Empty folders are not Git entries, so these changes clean
the current workspace without adding placeholder files. The unused `FileCheck`
import in `VerificationModule.tsx` and the stock
`backend/tests/Unit/ExampleTest.php` tautology were removed. The backend root HTTP
smoke test and all meaningful feature/unit tests remain. Existing in-progress
changes were preserved. The local cleanup audit artifact contains the exact path
manifest and reference-scan outputs; static reachability is not proof that every
export or dynamic path is used, so ambiguous files were retained.

Verification: the full backend suite passed 1,817 tests / 14,433 assertions (one
fewer test solely from removing the tautology). Web and mobile lint and TypeScript
passed; the web unused-import warning is resolved. The Next.js production build,
cleanup-manifest checks and `git diff --check` passed. No new tests, dependencies,
phone build or server deployment were needed for these nonfunctional removals.
