# Project status and roadmap

**2026-12-17 Froude replacement experiment:** a separate wheelbase-derived
Giorno+ candidate now replaces the local ×86 selection. Prepared acceleration is
unchanged, gyro scales by 0.402924 and time by 2.481859 before 50 Hz resampling.
Original RC data/model and live inputs remain unchanged. Grouped accuracy is
94.62% on synthetic derived RC intervals and 76.49% on original RC intervals;
neither is motorcycle accuracy. Some transformed intervals exceed the unchanged
live windows. Hosted replacement and physical validation remain pending. See the
[central experiment contract](telematics-master-plan.md#froude-derived-rc-replacement-experiment--2026-12-17).

**2026-12-16 matched-scale recalculation:** using ×86 copies for held-out
validation now reproduces the unscaled comparator's 94.05% accuracy / 90.60%
macro F1 and class recalls on the same session folds. This is separately saved
scale-consistency evidence; original models and actual live readings are unchanged.
The unscaled-input mismatch result remains retained. See the
[experiment contract](telematics-master-plan.md#separate-86-training-experiment--2026-12-16).

**2026-12-16 separate ×86 experiment:** a new private candidate scales only the
locked RC development signals; live inputs and the original RC model remain
unchanged. Local Avanza assignment is experimental. On unchanged held-out RC
sessions it predicts every interval as normal (71.95% accuracy, 11.96% macro F1),
versus 94.05% / 90.60% for the unscaled comparator. This does not establish
motorcycle or real-car validity. Hosted assignment is pending. See the
[measured experiment](telematics-master-plan.md#separate-86-training-experiment--2026-12-16).

Independent motorcycle collection — **2026-12-14**: mobile Admin Research now
supports a capability-gated iPhone motorcycle profile through the existing
Collect/Recordings flow. Portrait mounting, separate provenance and raw Mixed
Drive capture preserve RC dataset/model separation; no noise is added. Motorcycle
training/activation and physical capture acceptance remain pending. The rejected
augmentation experiment has a scoped removal command; hosted removal is separate.
See the [collection contract](telematics-master-plan.md#independent-motorcycle-admin-collection--2026-12-14).


Motorcycle demo experiment — **2026-12-13**: a separate RC candidate trained with
original plus ±5% acceleration variants is assigned locally to the selected Avanza
booking vehicle. The operator intends to ride a 125cc motorcycle during these demo
bookings. Session-grouped RC validation accuracy was 94.90%, versus 94.05% for an
unaugmented fit on the same folds; this establishes no motorcycle accuracy claim.
Other vehicle selection retains its default. Hosted rollout and physical phone/
motorcycle acceptance are pending. See the central guide's
[experiment contract](telematics-master-plan.md#vehicle-specific-motorcycle-augmentation-experiment--2026-12-13).


Model-based training-data reuse — **2026-12-05**: the training dialog now selects
a saved model's corpus automatically, with checkboxes only for additions. The
original baseline maps to 144 development recordings / 353 intervals; reserved
evaluation sessions remain excluded. Shared Admin recording visibility is aligned
with Data Collection, while versions and activation remain Admin-owned. The new
training-basis migration and hosted private-export verification are pending rollout.
The full backend suite passed 1,744 tests; web lint/types/build and focused
inheritance/quality checks passed. See the central guide's
[reuse contract](telematics-master-plan.md#reuse-a-models-saved-training-set--2026-12-05).

RC versioning and future vehicle collection — **2026-12-05**: configurable
Sedan/SUV/Van vehicle types and shared Admin research choices are implemented.
Real-car choices remain setup previews; capstone booking monitoring stays RC.
The web Admin can queue a reviewed RC model candidate, inspect session-grouped
validation, activate it or restore the baseline. The project Python worker,
hosted migrations/deployment and updated installed clients are rollout requirements;
no new candidate has been trained on user data or activated in this increment.
See the [central versioning contract](telematics-master-plan.md#rc-model-versions-and-real-vehicle-preparation--2026-12-05).

Admin research parity increment — **2026-12-05**: iPhone now uses the existing
Collect/Recordings workflow with encrypted protocol-3 originals, explicit upload,
source-aware web preparation and the existing model's native monitoring pipeline.
Android originals and the frozen model remain unchanged. Native compilation and
automated checks pass; deployment, physical Admin acceptance and the iPhone
recorder's experimental 10-minute limit remain parity gates. See the
[central runtime contract](telematics-master-plan.md#shared-admin-research-parity--2026-12-05).

The shared iOS calibration/monitoring integration now uses the existing frozen
35-feature model through the Customer/Driver workflow. Protocol 5 explicitly
identifies canonical Core Motion; Android protocols remain unchanged. Backend
rollout and physical acceptance remain pending. See the
[shared integration contract](telematics-master-plan.md#shared-ios-calibration-and-existing-model-integration--2026-12-02).

Last reconciled for telematics: **2026-11-10**. Phase 1 definitions are complete;
**Phase 2 pilot collection is implemented** in native/mobile/Laravel code, with
Collect/Recordings, durable sessions/mount versions, consented bounded setup evidence,
versioned protocols, compact aliases and separately saved/synced observations.
Catalog v5 offers Lane Change and uses the same Normal or Harsh attempt selector
for left/right turns and obstacle-avoidance swerves. Reviewed severity remains an
independent annotation. Catalog v6 adds Mixed Drive for continuous replay
evaluation with separate review labels for each maneuver.
See the [central guide](telematics-master-plan.md#phase-2-pilot-implementation-current-runtime-boundary)
for active DTOs and limitations. Installation/physical acceptance on the Redmi,
validated alignment/check limits, explicit server session closure/reopening,
separate v2 confidence and general web dataset approval/export remain pending. The web review now uses
Check recording → Prepare signals → Label and review, with owner-bound collection/
observation/reference checks and Details for diagnostics. New guided mobile
maneuver captures require a prior local forward reference for the active mount;
this does not certify alignment or data usability.
FSS and normal-LT draft timestamp proposals are available in the website label editor;
operators still select event judgments and explicitly save. No capture is
automatically accepted for training.

The collection phase is closed at the operator's request. The selected capstone
baseline is the frozen 35-feature random forest trained on 353 development
intervals from 144 recordings. Frozen pilot v3 holds 76 evaluation recordings
from S04/S06/S08. Its saved evaluation classified 197/201 manually bounded
intervals correctly (98.01% accuracy, 0.9545 macro F1). Session 10 provides
limited continuous-replay checks and informed experimental alert grouping,
swerve separation and braking ambiguity handling. Those replay results have
a different scope from the isolated-interval evaluation.
See the [central baseline](telematics-master-plan.md#capstone-baseline-collection-close--2026-11-10)
for fixed settings, evidence, limits and integration work.

Current implemented telematics includes native v2 collection,
explicit resumable upload, server verification, protected native signal review
and stationary/forward-reference preparation with automatic interval suggestions,
separate Signals/Prepare data tabs, and saved bounded server processing runs with run-specific
references and experimental reuse for a separate maneuver trial, plus encrypted
revisioned interval labels with explicit source and uncertainty. Reusable accepted
calibration, validated filter settings, general full-recording processing/export,
Admin RC Drive Monitoring now connects native filtered windows to the frozen
forest, encrypted session/batch receipts and grouped website events. Its updated
standalone APK is installed. The first rental RC integration now binds separately
consented motion segments to the existing released trip and shows events in Fleet
Monitoring. Physical rental acceptance and dynamic remount realignment remain
pending; see the central rental motion contract. An offline changing-gravity
experiment reduced resting shifts but changed moving peaks; it has not replaced
the app pipeline. See the central guide for the 035 held-press/release evidence.
Rental-release behavior is unchanged.

Rental calibration checklist update — 2026-11-09: six device checks now lead to
stationary and forward reference only, with profile revisions standard 5 / RC 6.
The shorter checklist still requires Staff Start Rental for release. Retired
braking/turn attempts remain historical; new captures for those rental steps are
rejected. The pre-release capture now uses native Android sensors through
protocol 4 and profile revisions standard 6 / RC 7. Physical verification,
the first connected rental motion/AI integration is implemented with separate
consent; physical rental acceptance remains pending. See the
[native calibration contract](telematics-master-plan.md#native-pre-release-calibration).

## Product direction

Customer feedback — 2026-11-21: completed-rental star ratings and optional comments,
Customer Insights lifetime averages/detail dialog, Admin/Owner curation, and the
restored landing carousel are implemented. Publication requires a starred written
review; customer publication permission is no longer required (2026-11-22).
Public names use the first name and last initial. Automated checks pass apart
from the existing formatting/image-fixture issues. The empty landing carousel
and the earlier mobile submission flow were visually checked; the latest mobile
label/checkbox update and populated carousel still need visual verification.
See [Customer feedback](customer-feedback.md).

Deployment preparation — 2026-11-12: the selected target is BerryPanel using the
existing repository's `main` branch and `jamjadecarrental.tech` with Hostinger DNS.
Hosted RC Research/Model Explorer/motion require the explicit opt-in documented
in the [central guide](telematics-master-plan.md#hosted-rc-demo-deployment--2026-11-12).
The [deployment guide](deployment-berrypanel.md) records setup and pending host
capabilities; this is not a completed public deployment.

JamJade uses Laravel for its authoritative API/domain layer, Next.js for Admin/Staff
management, and an Expo app for Customers and assigned Drivers. Android remains
maintained. Full iPhone/iPad parity was reopened on 2026-12-01; initial iOS
configuration, native map-provider selection and a PayPal browser adapter are
implemented in source. An ARM64 native Release build installed and rendered the
public welcome screen in the iOS 18.4 simulator using Xcode 16.3 on the unchanged
Sequoia 15.2 host. The iPhone 14 Pro Max on iOS 26.5 is recognized with Developer
Mode enabled. The physical-device Release build then passed free Personal Team
signing and installed with the existing public API configuration. After developer
trust, the operator confirmed standalone launch and a loaded vehicle catalog on
the iPhone. Authenticated and other functional acceptance remains pending.
The iOS foreground/background GPS adapter is implemented with 93 focused checks;
physical permission/lifecycle acceptance remains pending. Shared native iOS rental
calibration and model feature transfer are now implemented using protocol 5 and
the existing forest. Hosted contract rollout and physical rental/model acceptance
remain pending. The earlier local-original pilot's standalone UI was removed;
existing encrypted files are preserved. Mobile-browser
support remains retired; the Next.js website
remains supported. See [mobile platform scope](android-only-mobile.md).

The first iPhone motion diagnostic produced operator-reported samples on all
three channels through a 20-second lock interval. Its original awake-time clock
limits that result to availability evidence. Diagnostic v2 corrected elapsed/gap
timing to include system sleep. The operator's completed 60-second repeat reported
1,547 samples per channel and approximately 29.2-second delivery gaps, so
motion-only background continuity is not verified. The separately consented
Diagnostic v3 GPS + motion check subsequently completed 60 seconds with
3,007–3,008 samples per motion channel, 35 ms maximum motion gaps, no motion gaps
over 250 ms and 29 background GPS fixes. This verifies the bounded combined-mode
delivery check on this phone. The subsequent 10-minute run delivered about
49.8 motion samples/second but reported three motion gaps over 250 ms, the largest
about 1.68 seconds; GPS delivered 441 background fixes with an 8.063-second largest
gap. Sustained combined delivery is observed, with interruption handling,
recording and calibration acceptance still pending. See
the [central guide](telematics-master-plan.md#diagnostic-v3-explicit-gps--motion-comparison--2026-12-02).

The capstone's agreed telematics direction is an RC-validated motion-classification
prototype: reliable collection, inspectable raw/processed recordings, supervised
ML maneuver classification, website alerts, and an explainable post-drive score
and mobile report notification. Real-car rental operations remain separate from
RC experimental claims. Offline fitted classifier candidates now exist; live
inference is connected. Completed rentals with motion sessions get a saved RC
grade once sync closes or the upload deadline passes. The web detail and
operator overviews use final grades, and the main mobile inbox receives the
grade, calculation and summary. See [Final driving reports](telematics-master-plan.md#final-driving-reports--2026-11-12).

Admin Model Explorer now explains owner-bound saved development examples from
the pinned frozen split, including prepared signals, feature calculations,
observed class ranges and exact selected-tree traversal. It is local-only and
read-only; it does not retrain or alter the classifier. See the [central guide](telematics-master-plan.md#model-development-navigation--2026-11-11).
Drive Monitoring remains implemented but is temporarily hidden from the Admin
sidebar; see the [navigation note](telematics-master-plan.md#drive-monitoring-sidebar-visibility--2026-11-12).

**The [central telematics guide](telematics-master-plan.md) owns the complete
baseline, agreed requirements, target pipeline, UI, data contracts, implementation
sequence, and verification gates.** Earlier telematics phase narratives are
historical and archived; do not use them as competing plans.

## Driver workflow update — 2026-11-21

With Assigned Driver confirmation now attempts automatic assignment before payment-document issuance; unavailable Drivers leave the paid booking confirmed and visibly unassigned. Finalized garage Outgoing locks reassignment. The setup-first follow-up (2026-11-25) places consented setup and calibration before departure/arrival; arrival remains required for release. The current assigned Driver may explicitly release their eligible rental alongside existing Staff/Admin authority. Customer contact notices/emails, timeline milestones, mandatory Staff/Driver phone numbers and two-page Rental Information are part of this change. Physical Android and live inbox acceptance remain pending. See the [owning lifecycle](booking-rental-lifecycle.md#assigned-driver-pickup-and-release--2026-11-21).

## Current system

The business-domain rows below are retained from the existing roadmap; inspect
their domain guides and source before changing them. Telemetry rows were reconciled
during the current source review. Dated checks in other guides are not rerun here.

| Area | Current state |
| --- | --- |
| Accounts | Admin, Staff, Driver, and Customer are the current roles. Staff and Driver are fixed separate roles; The identified Owner also has Admin access; selected financial and pricing writes require owner email verification. Admin manages Staff and Driver accounts in Personnel. |
| Delivery pricing | Updated 2026-10-17: customer location confirmation returns one automatic driving estimate and ready quote. Customer maps show the fixed pin only; actual tolls are disclosed before booking and charged through the existing return-charge flow. Web Toll Reviews is removed. Accepted historical amounts remain fixed. See [delivery pricing](delivery-pricing.md) for verification and platform limits. |
| Booking and payment | Seat-based configurable late-return pricing, accepted booking policy snapshots, explicit physical receipt/late-charge review, dashboard attention and scheduled return reminders are implemented; see [late returns](late-return-workflow.md). Booking and payment states are separate. In standard mode, Start Rental requires a confirmed booking, full Customer payment, finalized Outgoing Inspection and required signatures, an eligible vehicle/operator, and ready telematics setup for both rental types. Local/testing handover mode relaxes selected Self Drive gates for flow testing while retaining real mount evidence and operational vehicle/conflict checks. Return-charge review and completion are explicit staff actions. |
| Verification | Staff manually review the required Customer documents in a centered Customer Verification dialog. Customer information appears first, and each document's metadata appears above its immediately visible front/back images; wider screens show both sides together, and phones stack them. Booking minimum age is 18. Self Drive requires an approved driver's license, approved proof of address, and an emergency contact with a name, relationship, and phone number. License numbers use uppercase letters/digits (maximum 11, excluding display hyphens), formatted like `N03-12-123456`. License front/back images are required; proof of address requires a main image with an optional back image. Address evidence may be a recent utility bill, billing statement, or official document showing the Customer's name and current residential address. Legacy passport records are preserved but no longer required or offered for upload. |
| Condition and maintenance | Current, Outgoing, and Incoming vehicle inspections are distinct snapshots. Maintenance plans and work records are implemented. Vehicle Management Configure provides an Admin-only shared option library with checklist-version checks and preserved historical labels; see [vehicle configuration](vehicle-configuration.md). |
| Geofences | Website-managed default circle/polygon monitoring zones apply automatically at release for both supported rental types. Admin can add custom booking zones before release; multiple zones are frozen for rental history. Updated 2026-10-19: consent version 3 connects foreground/background latest GPS to backend crossing detection, website activity and named Customer in-app alerts. No route history is collected. Physical crossing verification and phone push remain pending; see [geofences](geofence-monitoring.md). |
| Telematics | Existing rental setup/calibration and latest-GPS sharing are preserved. RC Collect uses native v2 recording, encrypted originals, explicit resumable upload and server verification. The owner-bound Admin inspector supports original signals/timing, experimental bounded processing and encrypted revisioned labels. A local encrypted frozen-pilot interval export is implemented. Labels remain separate from training approval. The first released-rental RC feature/AI connection is implemented with separate consent. Automatic raw-original transfer, general web dataset approval/export, scoring and reports remain targets; broader physical validation remains pending. See the [central guide](telematics-master-plan.md). |
| Fleet Monitoring | Ongoing-rental reads, authorized latest-location map and private Reverb invalidations are implemented. RC-sourced classifier events are connected in rental details; physical rental-flow verification remains a separate gate. See [fleet baseline](telematics-master-plan.md#existing-fleet-monitoring). |
| Database | The migration files in this checkout are the source for the current schema. ERD diagrams and audits are dated documentation snapshots, and their historical table/column counts must not be read as current runtime counts. Retention and production migration-baseline issues remain open. |

See the [documentation index](README.md) for domain ownership. Booking payment,
inspection/signature, document, vehicle, role, and staff-release rules remain in
force. RC research does not require fabricated bookings or relaxed release gates.

## Financial document and payment policy

Cash requests and manual Owner/Staff receipt are implemented locally (2026-12-04)
for initial full/50% payments, Customer settlement and Driver charges. Pending
cash counts no money; mixed cash/PayPal settlement retains existing deadlines
and receipt/release rules. Hosted migration/client rollout and physical cash
acceptance remain pending. See [cash lifecycle](booking-rental-lifecycle.md#cash-down-payments-and-settlement--2026-12-04).

Payment-only issuance now creates an immutable Rental Information and Payment Receipt pair per successful Customer payment; existing historical documents are retained. Cancellation refunds are Admin decisions recorded separately from actual external money return; there is no required reference or PayPal refund integration. Staff-confirmed no-shows require the full unused rental interval to have ended and retain rental payments. New partial-payment deadlines are the beginning of the rental date in Asia/Manila. See [financial documents](booking-financial-documents.md) and [cancellation policy](booking-cancellation-policy.md).

## Telematics delivery sequence

The collection-workflow redesign has its own five-phase delivery breakdown:
**1 contracts (defined), 2 mobile, 3 web review, 4 dataset export, 5 verification**.
This is separate from the broader capstone increments below. Contract schemas
are design artifacts, not active endpoints or physical-validation evidence.

| Increment | Status | Completion boundary |
| --- | --- | --- |
| Native acquisition and recording contract | Native v2 recorder/export APK, fixed preset, durable groups/numbering, phone power and short stationary/locked smoke checks | Physical axes, controlled noise characterization, longer background and interruption checks remain required |
| Recording inspection workflow | Native v2 original-signal inspection and revisioned interval-label editor are implemented; legacy v1 navigation retired | Explicit upload/retry, encrypted originals, bounded native windows and source/uncertainty-aware label revisions implemented; reviewed trial labels, automatic background transfer and remote deletion UI pending |
| Processing and export | Reference preparation plus saved/versioned bounded synchronization → filtering → vehicle axes, experimental reference reuse, encrypted pilot export and 30-feature development interval statistics | Accepted reusable alignment, full-recording/live state, dynamic gravity correction, validated filters and general web dataset approval/export remain pending |
| Dataset and classifier | Frozen v3 data and 35-feature random forest selected, reserved interval evaluation completed, experimental continuous replay checked | Live integration, broader continuous evaluation and automatic-reverse evaluation remain pending |
| Live events, report and score | Agreed target | Server-owned inference events, website alerts, deduplication, late-data finalization and report notification |

The first milestone is a real recording preserved through screen lock/network
loss, uploaded, and inspected on the website. October 31 is the working-prototype
target, not a model-accuracy guarantee. October 26 checking, the November mock,
and December defense are planning checkpoints recorded in the central guide.

## Evidence and update rules

- Distinguish implemented code, agreed direction, experimental settings, historical
  evidence, and pending verification. Do not mark a stage complete from schema or UI alone.
- Update the central guide and source contracts together; keep this roadmap a summary.
- Preserve Customer/assigned-Driver ownership, pre-release versus released-trip
  boundaries, one-trip behavior, frozen zones, and explicit collection consent.
- No current physical RC/model/background-motion validation was established in the
  source review. A limited historical stationary Android smoke result is attributed
  in the [central evidence section](telematics-master-plan.md#verification-and-historical-evidence).
- Video/audio recording and dashcam offerings remain outside scope. AI classifications
  and a project behavior score do not establish fault, accident probability, or charges.
- Automatic remount detection and unattended recalibration are outside the
  capstone scope. A user-initiated Stationary and Forward Reference check is
  planned for resuming scored motion after a remount. See the
  [remount limitation](telematics-master-plan.md#mid-trip-phone-remount).

## Management role separation — 2026-11-23

Owner business access, technical Admin research/monitoring access, and Staff operational access now use distinct fixed permission ceilings. Staff directly enters a code sent to the Owner for permitted sensitive business edits; ordinary operations stay immediate. The existing portal shells are reused, Owner-only login is supported, research ownership is preserved, and business/technical reads use restricted projections. Deploy the permission migration before the new web client. See [the role matrix, migration and checks](user-roles-and-access.md#owner-technical-admin-and-staff-separation--2026-11-23).
