# Booking Rental Lifecycle

## Hosted demo data cleanup — 2026-11-15

An explicitly authorized, one-time project-scoped cleanup removed six completed,
paid demo bookings with no driving grade and their exclusive related records.
An encrypted, read-back-verified snapshot of affected database rows and 36 private
files was saved under `backend/storage/app/private/maintenance-backups/` before a
rollback rehearsal and the committed transaction. Twelve booking receipt/PDF
files were removed after the database commit; this did not execute provider
refunds or change external payment records.

All twelve related inspection snapshots were required by a vehicle's current
condition or later inspection lineage. The user approved preserving those
snapshots, their checklist/marker records, 24 signatures and inspection activity.
The existing booking foreign key cleared their booking links when the bookings
were removed; current-condition pointers and inspection lineage were preserved.
This exceptional data-maintenance operation adds no application deletion feature
and does not change finalized-inspection or financial-retention rules.

Fresh production verification found no remaining target bookings or booking-ID
links, no missing/changed preserved signatures and none of the removed PDFs.
Driving Analysis retained eleven graded bookings and no ungraded entries in its
completed-trip population. Other bookings, grades and vehicle state passed
unchanged checks; research inventories remained 281 recordings and 257 processing
runs. No other site's data, global service or server-wide configuration changed.
Relevant contracts: `Booking`, `RentalDrivingAnalysisService`,
`BookingPaymentDocument`, `VehicleInspection`, and the inspection/current-condition
foreign keys. No application tests/builds were required because source behavior
did not change; operational verification used the hosted database and private
storage, with foreign-key enforcement retained throughout.

The customer vehicle-details screen refreshes the server-backed profile and booking
status on focus and when returning to the foreground, so completed bookings do not
leave a stale Book Now lock. The action waits for the check; a failed check offers
retry. Laravel remains authoritative when a booking is submitted. The change is in
`mobile-frontend/app/browse/[vehicleId].tsx` and `components/browse/VehicleDetailsContent.tsx`.
Mobile lint and TypeScript checks passed; device acceptance remains to be confirmed.

## State boundaries

### Tentative pickup time — 2026-11-16

Selecting a pickup requires a future time. The mobile picker disables elapsed
options, including the current minute, refreshes while open, and rechecks the
clock on Apply. Changing the rental date clears a time that has already passed
on the new date.

After selection, Booking Details, delivery quote confirmation, and PayPal order
creation accept an elapsed pickup time on the current Manila date. The mobile
Zod schemas match `BookingScheduleRules::selectedStart()` for delivery quotes,
new PayPal orders, and unpaid revisions. An existing full-payment order can
complete after the pickup date if the booked interval is still open and the
other capture checks pass. Return must remain after pickup and the current
time. The checkout preserves both selected timestamps, and delivery quote
expiry and vehicle availability still apply. Direct `POST /api/mobile/bookings`
enforces `after:now` through `BookingScheduleRules::futureStart()`.

Pickup is tentative for operations: preparation and Staff release may begin
earlier on the booked pickup date, never on a preceding date, and may continue
later within the reserved interval. A previous ongoing rental or unavailable
vehicle still blocks release; an early return must complete the normal return
workflow before the vehicle can be released again. The agreed return deadline,
partial-payment deadline, automatic unpaid-balance cancellation, no-show rules,
and remaining release checks are unchanged. Existing production eligibility in
`TelematicsHandoverEligibilityService` and `RentalReadinessService` already
supports this; no release-rule changes were required.

Sources: mobile `lib/browse/pickup-time.ts`,
`components/common/TimePickerWithLabel.tsx`, `forms/booking/BookingForm.tsx`,
`validation/booking/schemas.ts`, and `validation/booking/delivery.ts`;
backend `BookingScheduleRules`, `StoreBookingRequest`, `DeliveryRoutesRequest`
and `CreatePayPalOrderRequest`.

`BookingPickupTimeTest.php` covers Manila midnight, exact-current-time, invalid
inputs and ended intervals. Mocked full PayPal checkout and capture cover the
pickup passing before order creation or during approval, including an approval
completed after midnight. `DeliveryPricingTest.php` verifies same-day delivery
confirmation and rejects an earlier pickup date. `MobileApiTest.php` rejects
direct booking creation with an elapsed pickup.
Mobile `services/api/booking-time.test.mjs` checks scheduling/Zod boundaries and
explicit timestamp mapping; `components/common/TimePickerWithLabel.test.mjs`
checks disabled options, future-date selection, exhausted slots and the Apply
clock recheck. Existing `RentalEarlyStartTest.php` and
`BookingRentalLifecycleTest.php` cover production early release, preceding-date
rejection, readiness requirements and the return deadline.

The Nov 16 follow-up passed all 1,426 Laravel tests (8,996 assertions), 13 mobile
schedule and picker tests, scoped Pint, mobile lint, TypeScript and Android export. The Redmi
Note 8 Pro QA build retained a selected 8:10 PM pickup and reached Review
Booking after that time elapsed. PayPal and delivery-provider tests used
mocked responses. Device verification stopped at review.

Earlier verification for the checkout boundary passed 1,402 backend tests (8,823
assertions), as did the 11 focused mobile schedule/picker tests, mobile lint,
TypeScript and Android export. Scoped Pint passed. Whole-repository Pint still
reports the unrelated existing invitation migration
(`2026_11_11_210000_add_owner_and_admin_invitations.php`). The full mobile suite
passed 338/339; its existing vehicle-image test expects 7 bundled upload mappings
but finds 42. The initial four-file backend run passed 227/228 but could not load
`postCalibration()` in `RentalEarlyStartTest.php`; the complete suite loads that
shared helper and passed. `git diff --check` passed. No live booking/payment was
submitted. Live PayPal sandbox checkout and Android picker acceptance remain
pending; the shared emulator was being controlled by a separate research UI
session.

### Booking and payment states

Booking, payment, vehicle operation, inspection, and telematics are separate state dimensions. The ordinary booking path is:

```text
pending -> confirmed -> ongoing -> returned -> completed
   |          +-> no_show (unreleased, after the reserved period ends)
   |          +-> cancelled
   +-> rejected (management)
   +-> cancelled (Customer unpaid cancellation)
```

`pending` may be rejected by management or cancelled through the guarded Customer unpaid flow. `confirmed` may be cancelled or recorded as no-show after the reserved period ends. Once a rental is `ongoing`, ordinary cancellation is no longer valid. `completed`, `cancelled`, `rejected`, and `no_show` are terminal.

Customer mobile can cancel an owned unpaid pending booking with a reason and
confirmation, using server-provided eligibility. PayPal order retirement,
uncertain-payment guards, the distinct `customer_unpaid` record and verification
are documented in [mobile unpaid cancellation](booking-cancellation-policy.md#mobile-unpaid-cancellation--2026-11-15).
Paid/confirmed booking cancellation remains a management action.

`confirmed` reserves dates but does not authorize handover. `returned` means the physical rental and return processing are finished, while customer money may still be outstanding. `completed` requires a zero customer balance and an explicit authorized Jamjade action; it is never automatic.

Successful booking checkout creates one Customer notification combining confirmation, the payment amount, and any remaining balance/deadline. Its details retain the cancellation and non-refundable down-payment warning when a deadline applies. Successful rental-information/receipt delivery updates that payment's notification instead of adding another; retries and resends do not reset its read state. Later balance reminders, charge requests, and Driver assignment notices remain separate events. Existing notification history is preserved.

## Driver assignment

Staff and Driver are separate fixed roles. Staff runs authorized web rental operations; Driver mobile access is limited to assigned services, notifications, and their own charge settlement. Personnel accounts use deactivation to preserve history; active assignments and unpaid Driver charges block deactivation or role conversion. See [user roles and access](user-roles-and-access.md).

With Assigned Driver bookings attempt automatic assignment when confirmed by an initial successful payment (including a down payment), or by an authorized confirmation transition. The first eligible active Driver in ID order is selected under booking/Driver locks before payment-document issuance. Existing assignments are retained. Candidates need a valid contact number and a nonoverlapping confirmed/ongoing schedule; a physically ongoing service also blocks immediate reuse after its reserved end. Driver-responsible debt does not block assignment, inspection or release. Existing debt settlement and personnel-deactivation restrictions remain separate.

No available Driver leaves the paid booking Confirmed and unassigned, without reversing payment. Management lists show **Driver required**, and Prepare Rental resumes at assignment. Staff/Admin may choose or change the Driver until Outgoing Inspection is finalized. After finalization, the UI removes reassignment and Laravel rejects it under the same booking lock used by inspection. Re-saving an unchanged assignment creates no notices or events. Genuine changes preserve activity, notify the previous/new Drivers and the Customer, and reset pickup timestamps.

### Assigned Driver pickup and release — 2026-11-21

The assigned Driver's confirmed service remains in Upcoming through setup and moves to Active after reported departure. Active is a Driver service-tab grouping; the booking remains Confirmed until explicit release:

1. Personnel and Driver finalize Outgoing Inspection at the garage with the existing required signatures.
2. Staff starts handover at the garage, normally through combined Outgoing Inspection/handover. The Driver completes all six device checks and both calibration captures before departure. Standalone Outgoing Inspection still requires the existing Staff handover action. Consent and controlled-area staff supervision remain mandatory.
3. **On my way to pickup** appears only after setup and calibration are complete. Laravel rechecks all setup requirements before saving departure. The service moves to Active after the confirmed response, with no release, trip, GPS collection or rental-time change caused by the pickup action.
4. **Arrived at pickup** appears only after saved departure and complete setup, for both garage and delivery pickups. Laravel enforces the same sequence. Both pickup actions use the solid primary-blue button and a confirmation; Cancel sends no update. Departure and arrival each use the existing Customer email and main-inbox notification flow. Setup may be recovered before release if it is restarted or invalidated.
5. When all checks pass, the current assigned Driver may explicitly **Start rental**. Full payment, arrival, finalized inspection/signatures, server time, vehicle/operator availability and all existing setup/calibration checks remain mandatory. Staff/Admin retains the same release action. Self Drive remains Staff/Admin-released.
6. Successful release moves the service to Active. It uses the existing booking transition, vehicle state, frozen zones and monitoring boundaries; departure, arrival and calibration never create a rental trip. Repeated release requests return the saved state without duplicate release events.

The token-authenticated `POST /api/mobile/driver/services/{booking-id}/workflow` accepts only `action: on_way | arrived | start_rental`. `DriverWorkflowRequest` and BookingPolicy restrict it to the current active assigned Driver. The service repeats authorization and state checks under lock; Customers, other Drivers, stale assignments, cancelled/expired bookings and invalid ordering cannot perform these actions. `BookingResource.driverWorkflow` supplies the permitted actions; presentation components do not infer authorization from labels. Setup attempts are allowed before arrival only within the existing inspected, Staff-started handover and pickup-time gates.

Customer booking details show the current Driver's name, email and phone. Timeline milestones add assignment/change history, finalized Outgoing, departure, arrival and completed setup before Rental Active. Existing historical records are not backfilled with fabricated timestamps. Both Driver service lists/details and customer assigned-driver details refresh server state. Release from a service card/detail selects Services → Active; release inside Telematics refreshes in place so prepared monitoring remains available.

Assignment, replacement, departure and arrival each create one Customer main-inbox notice with driver contact details and an independent email outbox record. Notification/email state is separate from booking status and payment-document delivery. See [mobile notifications](mobile-notifications.md#driver-assignment-and-pickup-updates--2026-11-21).

Sources: `DriverAssignmentService`, `DriverPickupService`, `BookingDriverUpdateService`, `BookingPolicy`, `DriverWorkflowRequest`, `DriverBookingController`, `BookingResource`, `TelematicsHandoverEligibilityService`, `RentalReadinessService`, and the `2026_11_21_000001_add_driver_pickup_progress_and_updates.php` migration. Web uses existing booking workflow/service/type layers. Mobile uses `forms/booking/DriverWorkflowForm.tsx`, `validation/booking/driver-workflow.ts`, `services/api/driver-workflow.service.ts`, Driver Services, booking details and the shared telematics screen.

### Driver workflow verification — 2026-11-21

The continuation confirmed that the modified and new implementation files transferred into the current checkout, reviewed the final diff and completed documentation corrections. No application code was changed during this continuation.

- **Final mobile result collected and rerun:** from `mobile-frontend`, `node --test $(rg --files lib services components forms -g '*.test.mjs')` completed with **366/367 passing**. All six Driver workflow form/service tests passed, covering server-authorized inspection/action eligibility, canonical booking-reference setup navigation, release confirmation and duplicate-submit prevention, recoverable network failures, action validation and authoritative response mapping. The sole failure remains `lib/browse/vehicle-image-source.test.mjs`: its fixture expects 7 upload mappings while the source contains 42. This command's directory scope produces 367 tests; the earlier broader handoff count of 386/387 is a separate recorded run. The continuation used the installed Herd Node 24.22.1 binary because Homebrew Node could not load `libsimdjson.30.dylib`.
- **Checks recorded in the implementation handoff, not rerun here:** the full backend suite passed **1,478 tests / 9,346 assertions**, scoped Pint passed, web/mobile lint and TypeScript passed, and the final Android JavaScript export passed after the navigation changes. PDF regression tests passed for both pickup modes, long addresses/Driver contacts, exactly two pages and overflow rejection.
- **Broader-check limitations recorded in that handoff:** whole-backend Pint reported the unrelated invitation migration `2026_11_11_210000_add_owner_and_admin_invitations.php`. The web Node suite passed **161/169**, with eight existing research `AnnotationForm` harness dependency failures. The web production build was blocked by its Google Fonts/Poppins connection failure.
- **Contract review:** `DriverWorkflowRequest` and mobile `driverWorkflowSchema` accept the same required `action` enum; the service posts it unchanged using the numeric booking ID and maps the returned Booking Resource. `StorePersonnelRequest` / `UpdatePersonnelRequest` and web `createPersonnelAccountSchema` require Staff/Driver phones matching `^09\d{9}$`, while Admin phone rules are unchanged. The existing personnel service maps `phoneNumber` to `phone_number`. Assignment ownership, uniqueness, account eligibility, timing, inspection and release readiness remain server rules.
- **Remaining acceptance:** physical Android workflow/layout checks, responsive browser acceptance and live email inbox delivery were not performed in this continuation. Card/detail release selects Services → Active; Telematics release refreshes in place to retain prepared monitoring. Automated tests and export do not establish physical sensor or monitoring acceptance. No live booking, payment or notification records were changed for testing.

Deployment requires the new migration and a running Laravel scheduler for `booking-drivers:retry-emails` every five minutes. Unbounded charge lists that cannot fit the two-page Rental Information document fail rendering for layout review; they never produce a third page or silently omit charges. Final documentation/content review and `git diff --check` passed; no generated exports or temporary debugging files were introduced into the repository.

## Readiness and release

The backend `RentalReadinessService` is authoritative. Outgoing requires a confirmed booking, permitted payment/readiness state, an operationally eligible vehicle, no incompatible maintenance restriction, and—for Admin's Driver—a valid assigned Driver. Self Drive also preserves the age and approved-document rules.

Outgoing Inspection, handover and Start Rental are available from midnight on the rental start date in Asia/Manila until the return deadline for both rental types. Future start dates and the exact/elapsed return deadline stay blocked. The current timing-only setup uses `RENTAL_EARLY_START_TEST_MODE=true` with broader handover mode off, preserving payment, documents, age, operator, vehicle and setup requirements. Laravel rechecks after locking and before finalization, rolling back the snapshot and removing new signatures if the period ends during submission. Existing finalized inspections remain immutable and readable. Management readiness keeps `outgoingInspectionTimeEligible`; the web uses this server flag to show the form. No inspection request fields or agreed booking timestamps change.

Same-day alignment verification — 2026-10-18: 223 focused tests and the full 742-test backend suite (4,292 assertions), PHP formatting and diff checks passed. Coverage includes both rental types, same Manila date across UTC midnight, future dates, exact/elapsed return deadlines, disabled modes, production/staging behavior, real early inspection through setup/release, and unchanged booked timestamps. A read-only local runtime check confirmed the reported same-day booking is eligible for both inspection and rental timing. No booking was modified; web/mobile runtime code and payloads are unchanged.

Initial clock-gating verification — 2026-10-18 (before the same-day allowance was aligned): all 715 backend tests (4,070 assertions), PHP formatting, web lint, TypeScript and production build passed. Synthetic browser checks reused the existing workflow Requirements panel at desktop and 390 px widths, covering blocked/expired states, automatic opening when server eligibility changes, missing signatures, successful finalization, timing `422` with retained values, and a server failure with one toast. No live booking was changed. `StoreBookingInspectionRequest`/`VehicleConditionRules`, `bookingInspectionSchema`/`vehicleConditionSchema`, and `toConditionRequest` were reviewed; their fields and mapping are unchanged. Timing intentionally remains a server-state rule, rather than a client-clock Zod rule. Mobile handover contracts and native APIs are unchanged.

In standard mode, Start Rental is an authorized Staff/Admin action or a current assigned-Driver action for With Assigned Driver, and requires:

- confirmed booking and full customer payment;
- finalized Outgoing with the required signatures;
- for both rental types, a `ready_for_release` telematics setup session with every required device-readiness and calibration step passed by the current operator;
- eligible vehicle with no incompatible maintenance restriction;
- for Self Drive, an eligible age, approved documents, and a saved emergency contact
- for With Assigned Driver, a valid assigned Driver.

Success moves the booking to `ongoing`, records a `status_changed` event in `booking_events`, marks the vehicle rented, and notifies the Customer. Customer mobile cannot start a booking. The current assigned Driver can start only their own With Assigned Driver booking through the guarded workflow endpoint.

For timing-only development testing, `RENTAL_EARLY_START_TEST_MODE=true` permits early Outgoing Inspection, handover, mobile setup and rental release on the same rental start date in Asia/Manila for both rental types. It preserves every other readiness requirement and all eight setup/calibration results. Future dates and expired bookings stay blocked; production/staging ignore the flag. Keep the broader handover test mode off for this use case. See [the timing-only setup](telematics-master-plan.md#existing-rental-and-handover-boundaries).

Outgoing Inspection and telematics setup may begin from midnight on the pickup date in Asia/Manila until the rental ends, for both rental types. This applies independently of the local-only test mode and still requires the existing inspection, operator and verification checks. Rental release is also available from midnight on the pickup date, provided every other readiness requirement passes. The handover response exposes `setupTimeEligible` separately from `rentalPeriodEligible`, and the existing mobile client continues to use the server-provided setup state. Sources: `TelematicsHandoverEligibilityService`, `RentalReadinessService`, `TelematicsHandoverResource`, and web `booking-workflow.ts`.

Local/testing handover test mode relaxes payment, age, document, emergency
contact, and outgoing-inspection gates for flow testing. It requires a
confirmed self-drive booking, an operational vehicle, booking-conflict checks,
and a real passing phone-mount attempt for telematics release readiness.

Start Rental, staff handover and mobile setup are available for both Self Drive and With Assigned Driver before the scheduled time when the rental start date is today in Asia/Manila. With Assigned Driver retains its normal payment, inspection, age, assigned-Driver, setup and vehicle-readiness requirements; only its timing gate is relaxed. At/after the return deadline all starts are blocked. Neither agreed timestamp is moved.

## Inspections and telematics setup

The immutable snapshot lineage is:

```text
Current -> Outgoing -> Incoming -> new Current
```

Outgoing is copied from Current, belongs to the booking, and never replaces Current. Incoming is copied from finalized Outgoing and becomes the new Current only when finalized. Previous snapshots remain immutable history.

Self Drive signatures are Jamjade Personnel + Customer. Admin's Driver signatures are authorized Jamjade Personnel + Assigned Driver; no Customer signature is used.

Staff selects **Finalize Inspection & Start Handover** for either rental type. Laravel finalizes the immutable Outgoing snapshot and starts handover in one transaction, passing the session through `setup_required` to `in_progress`. The wizard proceeds directly to Setup. An existing finalized inspection can use **Continue to Setup** without signing again; Start Handover also requires the current operator, server time within `[rental_start_at, rental_end_at)`, and required inspection signatures. Self Drive additionally requires approved Customer documents. Pickup may occur later anywhere inside the reserved interval, including a later calendar day. It never reduces the price or moves the agreed return deadline. Only then may retryable required checks be recorded. The six device-readiness checks lead to two explicitly consented foreground calibration captures (stationary and forward reference) supervised by Staff in a controlled area. The owning Customer operates Self Drive setup; the assigned Driver operates With Assigned Driver setup. Reassignment requires the new Driver to complete their own checks. Standard setup reaches `ready_for_release` only after all eight effective checks pass; physical-device calibration validation is separate. See [calibration](telematics-master-plan.md#existing-calibration-and-sensor-conventions). The local/testing handover test mode is a documented Self Drive exception: a real passing phone-mount attempt enables the release readiness projection without inventing other check results or calibration evidence. Start Handover never starts the rental and does not replace the authorized Start Rental action, which atomically marks the session `released`. See the [central handover and release contract](telematics-master-plan.md#existing-rental-and-handover-boundaries).

In Admin and Staff Bookings, Prepare Rental and Rental Progress show Stationary
followed by Forward Reference for both rental types. The web displays Laravel's
saved check results and refreshes while handover is in progress. The mobile
Forward Reference capture ends automatically when it has enough usable readings.
Staff/Admin, or the current assigned Driver for With Assigned Driver, reviews readiness and uses **Start Rental** to confirm release.

## Telematics boundary

Video recording, sending/uploads, auditing, and dashcam offerings are outside project scope. Existing device/location and calibration gates apply to both supported rental types. Native motion recording, AI and scoring are separate target work in the [central guide](telematics-master-plan.md); they do not change booking release requirements.

Telematics applies to Self Drive and With Assigned Driver. The owning Customer operates Self Drive; the current assigned Driver operates With Assigned Driver. Unrelated authenticated users cannot operate setup or a trip. A released booking may create one actual trip. Pause and resume remain in that same trip.

Reusable circle and polygon defaults apply automatically before release, and Admin may add optional custom booking zones while a supported booking is pending or confirmed. The authorized Start Rental transaction copies active defaults, freezes all default/custom zones, and preserves their alert preferences for the released rental. Default templates may still be deactivated or soft-deleted for future rentals; released booking snapshots remain unchanged. Route points are high-volume location history; the trip's latest location fields are intentional fleet-monitoring cache fields. Significant occurrences are stored separately in `telematics_events`. Separate RC Research already stores motion recordings in encrypted private files, not raw-sample MySQL tables. Continuous rental motion and driver-behavior classification are not implemented.

End Trip changes only the telematics trip to `ended`. The booking remains `ongoing`, the vehicle remains rented, and Jamjade must still physically receive the vehicle and finalize Incoming Inspection.

## Late returns and attention

The administrator-only Pricing Settings page manages hourly late-return rates by seat capacity (initially PHP 200 for 5 seats or fewer and PHP 300 for 6 seats or more). New bookings freeze the accepted rate and policy; older bookings require review of their original agreement. Any positive delay costs at least one hour; after the first hour, a remainder rounds up only above 30 minutes. Long delays remain hourly. Physical receipt stops the late clock, and Staff reviews the proposed charge before it becomes payable. See [late returns and booking attention](late-return-workflow.md) for the complete contract, dashboard behavior, missed-start handling, and scheduler requirements.

## Return and additional charges

Authorized Staff must record actual physical receipt before Incoming Inspection. Receipt does not finish processing or make the vehicle available. When late hours exist, the dedicated late-charge review must finish before general return-charge finalization. Generic additional charges cannot bypass this review.

After Incoming is finalized, authorized staff may add zero or more responsibility-aware charges with type, description, decimal amount, creator, payment state, and responsibility.

- Self Drive charges are always Customer responsibility.
- Admin's Driver charges may be Customer or assigned Driver responsibility.
- Responsibility is chosen by staff; inspection or telematics evidence never assigns fault automatically.
- Customer charges increase the customer's final booking total and recompute the booking balance/payment state.
- Driver charges do not change the booking's customer total, balance, or payment status.

Staff confirms **Finalize Charges & Mark Returned** once. Laravel finalizes the review and performs `ongoing -> returned` together under the booking lock and one transaction. Customer payment is not required for `returned`; customer settlement and explicit Completion remain separate. A previously finalized ongoing return can use the same action, and retries preserve its original events and timestamps.

Returning releases only the rental restriction. `VehicleOperationalStatusService` recalculates actual state and preserves in-progress maintenance, scheduled/date restrictions, and manual unavailability. `completed` does not blindly set a vehicle to available.

## Settlement, restrictions, and completion

The management Payment tab groups rental costs and customer return charges
before the billed total, completed customer payments, and saved remaining
balance. Assigned Driver charges appear separately. The booking detail
response supplies `customerPaidAmount` using the same completed customer
payment scope as receipts.

Each completed positive PHP Customer payment issues a matching Rental Information and Payment Receipt pair after commit. Both identify the same receipt and payment totals; the detailed document includes accepted rental facts, itemized agreed pricing and the originally signed terms. Later Customer charges are separately identified. Each pair retains its original references, dates, amounts and bytes. New invoices are not issued, and historical document downloads/resends preserve their original files. Driver payments remain outside Customer documents. See [rental information and payment receipts](booking-financial-documents.md) for financial filtering, snapshots, delivery/retry and deployment details.

Customer and Driver charge payments extend the existing PayPal checkout/capture path. Current unpaid responsible charges for a booking are linked to one checkout, locked during capture, and marked paid idempotently. The mobile settlement summary exposes each charge's description and `outstandingAmount`, calculates the displayed amount in integer cents, and compares the newly created order with that summary before opening PayPal; a mismatch abandons the order and reloads review. Laravel verifies the returned capture is completed PHP for the expected checkout amount, and Driver charge capture also rechecks the locked outstanding charges. Notifications are the action surface; payment and charge records remain the source of truth and notification history is retained.

When a portal/API proxy replaces the incoming Host, set the optional backend `PAYPAL_CALLBACK_ORIGIN` to the public HTTP(S) origin without `/api` or another path. Both checkout return/cancel URLs and Android browser fallback links use it; direct Laravel/LAN requests retain their request origin when it is unset. This does not trust extra forwarded headers. Explicit `PAYPAL_RETURN_URL`/`PAYPAL_CANCEL_URL` overrides still take precedence. New checkouts receive the corrected callback; an existing PayPal order keeps the URL originally sent to PayPal. Update the origin whenever a temporary public tunnel changes.

Callback verification — 2026-10-18: all 724 backend tests (4,120 assertions), PHP formatting and diff checks passed. Mocked checkout/capture tests cover direct and configured public origins; return/cancel tests cover reachable Android fallback URLs and malformed-origin rejection. Read-only HTTP probes through the active public portal verified both callback routes use the public origin instead of loopback. No payment was created, approved or captured during verification. A fresh checkout and physical Android/iOS return remain user-device checks; no mobile runtime code or request payload changed.

PayPal return and cancel callbacks are allowlisted server-side. Android uses an intent URL with a browser fallback; the mobile native-intent handler recognizes customer and Driver return/cancel paths. A warm Android Custom Tabs checkout lets the payment screen confirm and capture the order, while a cold app launch opens the app normally and does not capture automatically. Capture still occurs only after the app confirms the returned order through Laravel.

### Android PayPal checkout retries — 2026-11-15

The initial Customer, remaining-balance, and Driver payment screens now share
`mobile-frontend/services/payments/paypal-browser.ts` and
`mobile-frontend/hooks/use-paypal-browser.ts`. The service calls the installed
Expo SDK 54 `openBrowserAsync` Custom Tabs API, prefers Chrome when discovered,
and uses `createTask: false` to keep checkout in the app's Android task. This
replaces the Android auth-session polyfill, whose browser-close flag can survive
a rejected native launch and block the next attempt. No dependency, native
configuration, Laravel endpoint, or request/response contract changed.

Each attempt owns its URL/AppState listeners and return timer. Success,
interruption, launch rejection, replacement and screen exit release them. A
500 ms return grace period lets an approval deep link arrive after Android's
resume event. Approval and explicit cancellation must match the exact generated
callback path and exactly one matching provider order token; stale, malformed,
missing-token and other-role callbacks do not confirm or cancel another order.
`app/+native-intent.ts` still suppresses navigation to the callback itself.

Returning without approval shows a neutral unfinished-payment message on the
current screen. A failed browser launch also stays on that screen. Continuing
opens a fresh browser attempt for the same uncaptured PayPal order rather than
creating a duplicate payment. Explicit cancellation uses the existing guarded
abandonment endpoint; initial checkout opens a neutral cancellation result and
the existing booking-review path for a new order, while balance/Driver checkout
can create a fresh order from the same screen. Screen exit attempts to abandon
only an order that has not returned approval, including one whose creation
finished after navigation. Laravel still refuses abandonment after capture has
started. An approved result retains its order for confirmation retry; the Driver
screen now retries capture directly instead of creating another order.

The Custom Tabs API cannot programmatically close an existing Android tab or
erase PayPal login cookies. Fresh attempts reset app listeners, not the PayPal
account login. The order is kept only in screen memory; process death, a lost
provider order-creation response, or failed abandonment during network loss can
still require reconciliation. This change adds no provider-status polling or
cold-launch payment recovery, and does not treat unknown captures as failures.
PayPal forbids embedded WebViews; see its [security guidelines](https://developer.paypal.com/api/rest/reference/info-security-guidelines)
and the [SDK 54 WebBrowser documentation source](https://github.com/expo/expo/blob/sdk-54/docs/pages/versions/v54.0.0/sdk/webbrowser.mdx).

Verification: the 26 payment/callback/receipt/lifecycle Node tests passed; mobile
lint, `tsc --noEmit`, Expo Doctor (18/18) and Android bundle export passed using
the installed Node 24.22.1 runtime. The full mobile suite passed 322/323 tests;
the unchanged vehicle-image test expects 7 bundled upload mappings but finds 42
(`lib/browse/vehicle-image-source.test.mjs:25`). `adb devices -l` found no connected
device. Live sandbox approval/cancellation/retry, Chrome task behavior, small/large
screen layout and physical Android callback timing remain unverified. No payment
was created or captured during these checks.

### iOS PayPal browser adapter — 2026-12-01

As part of the reopened iPhone/iPad parity target, the same
`mobile-frontend/services/payments/paypal-browser.ts` service now selects the
SDK 54 native `openAuthSessionAsync` session on iOS while retaining Android
Custom Tabs. The native result is checked against the exact Customer/Driver
callback path and a single current-order token. Invalid/stale results and native
sheet dismissal are interruptions, preserving the existing retry/capture rules.
Screen exit dismisses the iOS session; a serial queue waits for its native close
before opening another. iOS does not use Android browser discovery or the
Android AppState return timer. The existing hook, Laravel callbacks, Form Requests,
capture verification and abandonment contracts are unchanged.

Verification: all 26 focused browser/checkout lifecycle checks passed, including
iOS approval/cancellation, invalid callbacks, launch failure/retry, replacement,
queued cancellation and screen exit. Mobile lint, TypeScript and Android/iOS
JavaScript exports passed; Expo Doctor passed 18/18. Full mobile Node checks
passed 431/432, with the unchanged vehicle-image mapping-count failure. Full
Xcode/native compilation and live iPhone PayPal acceptance remain pending. No
payment was created/captured. See [platform prerequisites and parity gates](android-only-mobile.md#ios-foundation-and-full-parity-target--2026-12-01).

### Remaining balance restrictions

An unresolved Customer-responsible balance blocks only creation of a new booking. The Customer can still authenticate, browse, inspect bookings/notifications, and pay. It does not cancel unrelated future bookings.

An unresolved Driver-responsible charge blocks only a new assignment. The Driver can still authenticate, see Notifications and Services, pay, and finish an already active assignment.

`returned -> completed` requires finalized Incoming/return review, zero customer balance, and an explicit authorized Jamjade action. Driver debt does not block completion. Completion records server time, actor, booking status log, and activity.

## Interfaces and privacy

Completed booking details include Driving Analysis for viewers with booking
management and fleet permissions. It shows received driving events and sync
status, then the saved grade when the report finalizes. If the live Telematics
screen is open at rental end, the customer returns to Browse and the driver
goes to Services → History. See [Final driving reports](telematics-master-plan.md#final-driving-reports--2026-11-12)
for sync and notification behavior.

The Release step in `web-frontend/src/forms/booking/BookingWorkflowDialog.tsx`
uses the existing booking summary card with three columns on wider screens so
Vehicle, Customer, and Rental type are visible in one row. On narrow screens the
fields stack for readability. Web lint and TypeScript checks passed. Browser
verification was unavailable.

The web booking row exposes a read-only View with progress and stage-specific records, Reject for Pending, Cancel for Confirmed, and a state-aware workflow. Confirmed rows also show No-show, disabled until the entire reserved period ends; an eligible decision requires a reason and a second non-refundable confirmation. No-show is a distinct final status in history; see [final booking outcomes](booking-cancellation-policy.md#final-booking-outcomes--2026-11-15). Continue Booking in the details view opens the next saved stage. Prepare Rental connects Driver assignment when needed, combined Outgoing Inspection/handover for supported rentals, Setup, and explicit Start Rental. Handover is no longer a separate wizard step. Process Return connects Incoming Inspection, inline charge entry and the combined Finalize Charges & Mark Returned confirmation, then advances directly to completion requirements. There is no separate Returned step in the workflow progress. Finish Booking resumes customer settlement and explicit Complete. Each successful save reloads the authoritative booking and advances within the dialog. If that reload fails, staff can retry the read without repeating the saved action. Closing and reopening resumes server state; unsaved form input is not persisted.

Setup, release readiness and returned-booking settlement refresh automatically while staff are waiting. Management readiness includes server-derived `rentalPeriodEligible` for both rental types. Start Rental and Confirm Release remain disabled outside the reserved `[rental_start_at, rental_end_at)` interval, with a concise warning below the rental information card. The local/testing same-start-date timing exception applies to both rental types. Release review refreshes every five seconds without a manual refresh button, including while confirmation is open; Laravel rechecks eligibility on submission. After device checks pass, the next self-drive stage is Calibration Pending while the renter performs guided calibration in the mobile app. The website shows server results; Staff/Admin can release either rental type, and the current assigned Driver can release their own eligible With Assigned Driver rental. Outstanding customer payment does not block Mark Returned, and Driver-responsible debt does not block Complete. The customer app displays a sanitized server-derived handover state and release/trip status; it does not receive monitoring-zone records or simulate setup verification. Driver mobile is limited to Notifications, Services, and Logout.

Management-only inspection details, readiness internals, admin notes, customer documents, and signature storage paths are not exposed through customer/Driver resources. All lifecycle mutations are enforced and authorized on Laravel; frontend visibility is only a user-experience aid.

The website workflow uses content-sized dialogs with a fixed header/footer and a scrolling body. Inspections provide section shortcuts; charge entry opens directly on its fields and returns to review after saving. Release, the combined charge-finalization/return action, and completion open a separate confirmation dialog above the unchanged workflow, with Back to Review and an action-specific final button. Opening or cancelling a confirmation preserves the main dialog's dimensions, content and scroll position. Inspection finalization remains a direct signed submission. Read-only booking details separate Overview, Rental and Payment into tabs; document status and monitoring zones are not shown in this dialog. Saved stage views return to the booking overview.

Workflow navigation — 2026-10-17: Previous opens the preceding saved step within Prepare Rental or the return/completion flow; it is disabled at the first step. The header close action remains available. Reviewing saved steps preserves the active form's unsaved input and returns with Back to the active step without repeating a mutation. Driver assignment remains editable only before finalized Outgoing Inspection, and ordinary charges retain their existing open-review/payment locks. Editable saved forms show Save & Continue only after changes; an unchanged driver assignment or charge entry returns without a request. Finalized inspections, received time, late-charge review, finalized charges, release, return and completion remain saved records rather than editable lifecycle transitions. Late-charge review appears as its own progress step when applicable, and Finish Booking retains the earlier return steps for review.

## Booking timezone contract

Mobile booking fields represent Asia/Manila wall time. Checkout and delivery
quote services attach the explicit `+08:00` offset before submitting them to
Laravel; timestamps already carrying an offset or `Z` retain their instant.
Quote matching and pickup validation use the same conversion, independent of
the device timezone. Laravel continues storing UTC and returning UTC ISO
timestamps for eligibility and timers. Booking display labels, delivery time,
payment time and timeline labels are formatted in Asia/Manila without a visible
timezone suffix. Existing issued financial documents remain immutable. Saved
bookings created with the earlier offset-free mobile payload require individual
review before correcting their reserved interval; there is no bulk shift.

The web Booking and History lists show Pickup as `Nov 16, 2026 - 12:15 PM`.
`web-frontend/src/modules/management/bookings/BookingsModule.tsx` applies this
format to table rows and compact cards. Web lint, TypeScript and the production
build passed. A browser fixture verified both layouts with a sample booking.

## Delivery and initial pricing

Self Drive uses free garage pickup and return only. With Driver allows free garage pickup or paid delivery with the same delivery/end trip address. Laravel selects the quickest returned driving estimate and consumes an owned, complete, unexpired delivery quote before booking/PayPal creation. New quotes have zero upfront toll; actual tolls use existing `toll_fee` Additional Charges after Incoming Inspection, with notice before booking. Accepted delivery fees and historical initial tolls stay fixed. Legacy unconsumed quotes require fresh confirmation. Admin-only pricing affects new quotes. See [delivery pricing](delivery-pricing.md).

## Payment, cancellation and no-show policy — 2026-10-16

New down-payment bookings must settle before the beginning of the rental start date in Asia/Manila, not 24 hours before the scheduled clock time. A booking starting 19 October at 2 PM has a cutoff of 19 October at 12 AM. Existing persisted deadlines are retained. The existing two-calendar-day lead requirement for the 50% down-payment option remains unchanged.

Confirmed-booking cancellation can include an Admin/Owner full or positive custom refund decision in one transaction. Reason-only cancellation retains separate refund review. Customers provide a cancellation reason before the interval ends. A cancellation releases reserved dates; Admin (the current owner authority) decides no, partial or full refund against completed Customer payments, records a reason, then separately confirms external return of the approved amount. There is no required transaction reference and no PayPal refund API. Original payments and issued receipts remain historical records. Reports distinguish gross receipts, refunds actually returned, and net receipts. See [cancellation policy](booking-cancellation-policy.md).

There is no pickup grace countdown. Only after the full reserved interval ends without release may authorized staff record a no-show with findings; no-show rental payments are retained in full. Missing a tentative arrival time or unanswered messages alone does not establish a no-show. Staff must choose ordinary cancellation instead when handover failed on Jamjade’s side or an actual cancellation was arranged. The missed-start resolution offers both decisions; neither creates a late charge.

New `2026-10-15-v2` agreements remove the PHP 10,000 advance participation fee and reconcile payment, cancellation, pickup and telematics wording. Historical signed contexts and issued documents are not rewritten.

Self-drive concurrency — 2026-10-16: a Customer cannot create overlapping pending/confirmed/ongoing self-drive reservations on different vehicles. At that point, adjacent dates and With Driver bookings remained allowed. Only one self-drive handover or ongoing rental could be operated at once, including when an older rental was overdue. Existing bookings were preserved for Staff resolution; no automatic cancellation or refund was performed. The current single-booking rule is recorded below.

Single active customer booking — 2026-11-11: Laravel now blocks a customer from creating any new booking while a pending, confirmed, ongoing, or returned booking remains open, including a different vehicle or rental type. The mobile browse flow mirrors this server rule by keeping vehicle discovery available while disabling the booking action with the same concise message. Completion, cancellation, or rejection clears the restriction; no existing booking is changed automatically.

### Unpaid pending booking recovery

Customers can reopen an unpaid pending booking in mobile, choose rental dates, review current pricing and sign the current agreement before starting another PayPal checkout. Vehicle, driver option, pickup location and coverage remain fixed. Laravel checks the customer's ownership and pending/unpaid state, vehicle and customer availability, current late-return policy and reviewed prices. Delivery bookings require a newly confirmed, unexpired quote for the new dates. The earlier signed agreement and delivery quote remain retained as historical records; no previous payment documents are changed.

Only a checkout abandoned before capture or an explicitly declined first capture with no earlier uncertain attempt can be replaced. An approved, capturing, completed, or otherwise uncertain payment blocks changes and another checkout; the existing confirmation retry remains available for an uncertain approved capture. Provider creation errors retain the pending booking and attempt for reconciliation. This prevents a client error from being treated as proof that money was not taken. Checkout cancellation records an abandoned initial order rather than deleting its booking. These flows do not automatically refund or reconcile provider payments.

A pending booking with an approved or capturing initial payment temporarily blocks overlapping vehicle reservations while the provider outcome is unresolved. Capture attempts are serialized by a two-minute lease and retain the original PayPal idempotency key; after a worker interruption a later retry may take over, and stale responses cannot change the newer attempt. Automatic retries stop five hours after the first capture attempt, within PayPal’s documented six-hour idempotency retention window; older uncertain payments require reconciliation. Staff cancellation/rejection and payment-deadline cancellation wait while a capture remains unresolved. Reconciliation is still required if an uncertain payment cannot be confirmed, including after its booking no longer meets capture eligibility. The revision archive migration refuses rollback while it contains agreements, and an approved or capturing PayPal payment also blocks rollback.

PayPal request performance — 2026-11-12: `PayPalClient` caches OAuth tokens in Laravel's configured cache until one minute before provider expiry, keyed by a hash of the configured endpoint and credentials. Cache failures fall back to requesting a fresh token. OAuth, order-creation, and capture connections use a five-second connection timeout; the full request timeout remains 30 seconds. This removes a separate OAuth request from subsequent checkout/capture calls without changing booking or payment state. The token-reuse regression test passed (1 case, 4 assertions); sandbox checkout and remaining-balance flows passed focused feature tests (3 cases, 85 assertions); payment notification tests passed (16 cases, 87 assertions); `Pint --test` passed. The full backend suite reported 1,210/1,243 passing, with 31 failures and 2 errors in other location/geofence, mobile validation, booking availability/timezone, and Fleet Tracker areas. Live PayPal timing was not measured.

## Business authorization update — 2026-11-23

Owner and Staff operate the business rental workflow; technical Admin no longer manages bookings. Staff may initiate the existing permitted refund and charge-correction writes, but the exact write requires a code emailed to the Owner. Owner writes proceed directly. The current arrived assigned Driver still retains the approved release action. Inspection finalization, assignment locks, payment/readiness gates and immutable issued documents are unchanged. Driving Analysis technical reads use a separate nonfinancial projection rather than granting booking access. See [the role matrix and verification flow](user-roles-and-access.md#owner-technical-admin-and-staff-separation--2026-11-23).

### Pickup CTA sequencing and confirmations — 2026-11-25

`DriverWorkflowForm.tsx` now shows only On my way while assigned; Arrived at
pickup appears only after Laravel returns `on_way`. This intentionally applies
the same UI sequence to garage and delivery bookings. Both use the existing
primary ActionButton and the existing native Alert confirmation pattern used by
Start rental. Cancel leaves the service unchanged, confirmation submits the
captured action, and duplicate submissions remain guarded. The shared form covers
service cards, booking details and the telematics release action. Its obsolete
pickup-type presentation prop was removed from all three callers. No Laravel
request/response, garage direct-arrival API rule or release checks changed.

Eight focused mobile form/service checks, mobile lint and TypeScript passed.
On the USB-connected Redmi development build, verified a solid blue full-width
On my way button, no premature Arrived control, and the departure confirmation;
cancelled that dialog without sending a pickup update. Arrival confirmation and
retry/duplicate paths have focused automated coverage; no physical arrival or
rental-release acceptance is claimed by this UI check.
Android JavaScript export and `git diff --check` also passed.

### Setup-first pickup follow-up — 2026-11-25

This supersedes the earlier same-day CTA note's unchanged API behavior: full
setup/calibration now gates pickup in Laravel as well as the mobile form, and
inspected garage pickups also require departure before arrival. Staff-started
setup is available before pickup progress. Departed/arrived services move to the
Driver Active tab while their booking stays Confirmed; Start rental remains the
explicit release action. Shared tab classification also preserves this grouping
after refresh and from booking-detail/telematics action navigation. The existing
Customer email and inbox flow remains in use; local array mail is not Gmail
inbox-delivery evidence.
Verification: full backend suite passed 1,534 tests (9,921 assertions), ten focused
mobile checks passed, and lint, TypeScript, Android export, scoped PHP formatting
and diff checks passed. The Redmi opened setup before departure with both pickup
buttons hidden; completed calibration/departure/arrival remains user-driven.

Remaining-change review — 2026-12-01: rechecked the setup-before-departure
ordering, explicit arrival/release boundary, idempotent notifications and shared
Active-tab mapping. Full `composer test` passed (1,614 tests, 12,329 assertions),
as did ten focused Driver form/service/tab tests, mobile lint/TypeScript,
Android export, changed-file Pint and `git diff --check`. The repository guide
and roadmap now match this setup-first contract. No new device, sensor or live
mail acceptance was performed during this commit review.

## Cash down payments and settlement — 2026-12-04

Cash is an alternative to PayPal for initial full payment or the existing 50%
down payment, remaining Customer rental balances, Customer additional charges,
and Driver-responsible charges. The shared `CreateBookingPaymentRequest` owns the
signed initial booking/pricing contract; `CreatePayPalOrderRequest` adds its
provider callbacks. `BookingService::createAwaitingPayment` and
`reviseAwaitingPayment` preserve the same accepted quote, agreement, eligibility,
and unpaid-revision rules for both methods.

`CashPaymentService` creates `payments` rows with `provider=cash`, the existing
payment purposes and `status=pending`. Creating a request does not count money,
issue receipts, confirm a booking, assign a Driver or reserve vehicle dates.
Initial bookings remain Pending/Unpaid until receipt; current unpaid cancellation
is available. Vehicle availability is rechecked under the vehicle/booking locks
before cash confirms the reservation. The two-calendar-day down-payment selection
rule (normalized to Manila before calendar comparison, including offset-bearing
dates), current 50% rounding and balance deadline remain unchanged. A request does
not extend the deadline: cash must actually be received before it.

Owner/Staff select **Receive cash payment** from a Bookings/History row menu or
the detail Payment tab. `ReceiveCashPaymentDialog` follows the existing booking
decision dialog and shared form controls, with required exact payment amount and
optional notes. Laravel `ReceiveCashPaymentRequest` and web Zod validate precision,
range and note length; Laravel rechecks request state, current amount, responsible
payer, allocation amounts, deadline and availability in one transaction. It saves
server receipt time, `received_by`, `receipt_notes` and the receiving actor's
activity. The nullable receipt columns are added by
`2026_12_04_000001_add_cash_receipt_details_to_payments.php`; existing records are
not backfilled or relabeled.

An initial received payment confirms the booking and attempts the established
Driver assignment before issuing its immutable Customer document pair. A received
50% payment leaves Partial plus the ordinary deadline; received full/balance
payments update Paid and the remaining balance. Notification, email, receipt,
inspection/setup and release behavior otherwise use the existing services.
Driver receipts settle only the responsible Driver's allocations and operational
payment notice/email; they never change Customer totals or issue Customer PDFs.
Driver debt remains payable by cash or PayPal after rental completion. The
provider checkout's previous terminal-booking rejection is now limited to
Customer settlement, matching its existing Driver capture exception. Driver API
responses remain masked even when their payment is outside a current assignment.

Pending cash requests are visible on mobile with **Check payment** and
**Cancel cash request**. Withdrawing an unreceived request allows another method;
received money cannot be withdrawn this way. Unpaid initial revision after
withdrawal still requires review/signature through the existing booking flow.
Confirmed down payments expose **Pay balance** directly in the Customer booking
card and details through the existing settlement screen. Both Cash and PayPal
use `canSettleCustomerBalance` in `lib/payments/settlement-summary.ts`; no second
request action is offered while cash awaits receipt. Customer request/receipt
and Driver charge identities remain separate. Cash
requests expose only the current payer's records outside management. Driver
payments are excluded from Customer received totals and Customer payment lists.

Requesting the same unchanged cash balance is idempotent. Receipt retries retain
the original receiving staff, notes, time, allocations and document pair. Cash/PayPal
requests serialize under the same booking lock: an unresolved online checkout for the same payer
must be resolved before cash, and pending cash must be withdrawn before online
checkout. Ordinary confirmation and the older automatic manual-payment paths
cannot receive pending cash or bypass its staff receipt. Changed amounts or
charge allocations require withdrawal and a fresh request. Terminal booking
transitions retire unreceived Customer cash; Driver debt requests remain payable.
No pending cash allocation counts as a settled charge.

Mobile sources: `app/browse/payment.tsx`, `app/bookings/payment.tsx`,
`app/driver-payment.tsx`, `components/payments/PaymentMethodSelector.tsx`,
`CashPaymentStatus.tsx`, `SettlementPaymentCard.tsx`,
`validation/booking/cash-payment.ts`, `services/api/payment.service.ts`,
`components/bookings/booking-actions.ts`, `BookingCard.tsx` and
`screens/bookings/BookingDetailsScreen.tsx`.
The current Android/iOS app shares these screens; no dependency, permission,
native configuration or separate cash-only navigation was introduced. Web
sources stay in `forms/booking`, `services/booking`, `validations/booking` and the
existing Bookings module. Cash receipt is an operational Owner/Staff action;
technical Admins and mobile users cannot perform it. Existing Owner verification
for prices, charges, corrections and refunds is unchanged.

Rollout: apply the new migration with the backend/client release before using
cash. No hosting/server changes, real payment, live email, or physical-device
cash acceptance were performed. Pending cash follows existing unpaid reservation
semantics; it introduces no new holding period or automatic extension.

Cash verification: full `composer test` passed **1,684 tests / 12,672 assertions**,
including 21 cash scenarios. Coverage includes Pending/Unpaid before receipt,
full/50% receipt, balance settlement, mixed cash/PayPal in both directions,
Customer/Driver allocation separation, stale charges, wrong amount, ownership,
Owner/Staff versus technical Admin authorization, ordinary-confirmation/manual
submission bypass guards, repeat receipt, withdrawal, conflicting online payment,
vehicle conflicts, existing deadlines/offset-normalized calendar eligibility, unpaid cancellation and completed-rental
Driver cash/online settlement with masked Customer data. Forty-eight focused mobile
payment/mapping/callback tests and six web booking service/action tests passed.
Web/mobile lint and TypeScript, Next.js production build, Android/iOS JavaScript
exports, scoped PHP formatting and `git diff --check` passed. Full Pint still
reports only the pre-existing invitation-migration formatting issue.

An isolated local browser rendered the actual cash receipt form/shared primitives
with built CSS and synthetic data, checking normal, validation and busy states at
320px, 390px and 1280px: no horizontal overflow, reachable footer actions and
disabled controls while saving. This used a static fixture and fallback font,
not a live hosted receipt or full management-session acceptance. Android/iPhone
cash flow, live email, concurrency/load acceptance and hosted migration/client
rollout remain pending. No real payment or hosted data was changed.


### Cash UI follow-up queue — 2026-12-04

The requested follow-ups are tracked here rather than in a separate payment plan:

- [x] Ask for explicit confirmation before mobile **Pay with cash** submits an
  initial booking or settlement request. Initial booking copy explains Pending
  until manual receipt; settlement copy describes the payment and balance without
  changing the existing booking status.
- [x] Place **Received** and its receipt time opposite the payer/amount on the web
  cash card. Narrow screens stack the right-aligned metadata safely.
- [x] Place the receipt-dialog amount opposite the payer and payment option.
- [x] Remove redundant **Awaiting cash payment** and **Confirm only after receiving
  the cash** copy. The mobile pending card also omits its repeated explanation.
- [x] Save the no-obvious-reminders/duplicate-labels rule in root `AGENTS.md` for
  every module/platform; preserve field labels, errors, consent, deadlines and
  explicitly requested payment confirmations.
- [x] Count pending bookings in the shared management badge rather than confirmed
  pickups; preserve the Self-Drive Verification badge presentation and permissions.
- [x] Build, sign, install and launch the refreshed standalone iPhone app; the
  installed process remained running after launch.
- [ ] Manually check the native cash confirmation appearance and Cancel on iPhone;
  the automatic confirmation/request-guard checks pass. Android physical
  acceptance remains pending because no Android device was connected.
- [ ] Deploy the updated backend/web client and check the pending count and layouts
  in the hosted portal. This follow-up adds no database migration.

`hooks/use-cash-payment-confirmation.ts` uses the existing Driver workflow's
native React Native Alert pattern. Cancel, Android dismissal and leaving the
screen make no request; an attempt guard prevents stacked dialogs and duplicate
submission while allowing a retry after failure. Initial checkout and the shared
`SettlementPaymentCard` call it before their existing service callbacks. No
provider, payment rules, native configuration or dependency changed.

The cash card continues to use its local Section and shared Button; the receipt
form reuses `FormDialogLayout`, `BookingDialogFooter` and existing labeled fields.
Its unchanged `receiveCashPaymentSchema`, `ReceiveCashPaymentRequest` and
`receiveCashPayment` mapping retain amount precision/range, exact-amount checking,
nullable notes and field/root errors. Removing reminders does not change receipt
authorization or transaction behavior.

Checks: the full backend suite passed **1,684 tests / 12,672 assertions**,
including the five targeted navigation cases (20 assertions). These verify
pending counts across dates, exclusion of other states/legacy tolls, the decrease
on confirmation, document counts, permission-scoped nulls and denied access.
Fifty-six focused mobile payment/confirmation tests and six web booking
service/action tests passed. Web/mobile lint and TypeScript, Android/iOS
JavaScript exports and the standalone iPhone Release build passed. Signing and
fresh bundled confirmation text were verified; installation, launch and a
subsequent running-process check passed on the reconnected iPhone. Browser checks used actual cash
card JSX and receipt form/shared primitives, built CSS and Poppins with synthetic
records, at 320px, 390px and desktop widths, including validation and disabled-saving states; no
live financial receipt was submitted. Physical Android was unavailable. Full
Pint still reports the existing invitation migration; changed PHP files pass.

Operator rollout evidence: the user reported pulling the earlier cash release
and successfully applying its migration; their hosted screenshot shows a received
full cash payment. This does not establish every 50%/mixed-provider/Driver path.
The current UI/badge follow-up remains local until deployed.


### PayPal interruption and iPhone detail-map follow-up — 2026-12-04

Queue items implemented: fix the iPhone **View Details** crash and close eligible
initial unpaid PayPal bookings when checkout is left. The current iPhone crash
report identified `AIRMapManager::mapViewWillStartRenderingMap` on the main thread.
Installed `react-native-maps` 1.20.1 calls `onMapReady` without a null guard;
`DeliveryPointMap` previously forwarded an optional undefined callback on booking
details. It now always supplies a function and forwards an optional consumer
callback, matching the existing TelematicsMap event pattern. No package/native
configuration or location collection changed. Regression tests exercise native
ready events with/without a consumer, iOS Apple Maps and Android configured/
unconfigured behavior.

The [checkout closure contract](booking-cancellation-policy.md#initial-paypal-checkout-closure--2026-12-04)
owns the optional Laravel request, mobile schema/service and cancellation safety
rules. These changes do not cancel historical bookings or mutate hosted data.
Cash confirmation, web payment refinements and the requested license layout
remain in the local pending change set.


Current checks: full `composer test` passed **1,699 tests / 12,732 assertions**.
The 49 targeted cancellation/payment tests passed (243 assertions),
as did 123 focused mobile service/payment/hook/map regressions, mobile lint and
TypeScript, Android/iOS exports, the signed standalone iPhone Release build and
scoped PHP formatting. Installation and launch on the connected iPhone succeeded.
Full Pint retains only the pre-existing invitation
migration formatting failure. The operator confirmed the affected unfinished booking
now stays open in View Details on the updated iPhone. Actual PayPal back/close
after backend deployment remains a separate check; no payment was
approved or captured by the agent.


Follow-up queue:

- [x] Trace the crash to the missing native map-ready callback and add regression checks.
- [x] Implement guarded initial-checkout closure in Laravel/mobile and preserve older clients.
- [x] Pass full backend/focused mobile checks; rebuild, install and launch the iPhone app.
- [x] Operator confirms the affected unfinished booking's View Details stays open.
- [ ] Deploy backend changes and physically verify PayPal back/cancel, successful
  approval and settlement; Android physical acceptance remains pending.


## Booking detail overview and stage views — 2026-12-07

The web `BookingDetailsDialog` now has Overview, Rental and Payment tabs.
The document-status tab and redundant Next step banner were removed.
Monitoring-zone controls/activity were removed from the Rental tab at the
user’s request. This removal was verified in the authenticated localhost
booking view; web lint, TypeScript, production build and diff checks passed. Zone configuration, stored records, permissions and monitoring
behavior are unchanged. Required document review remains in Self-Drive Verification.

Overview groups customer/vehicle details, return timing and late charges with
shared dividers and responsive columns. It omits the Awaiting Settlement
attention badge while preserving the booking/payment statuses and relevant
operational warnings. `LateReturnSummary` keeps its existing attention display
by default in return workflows; only this overview suppresses that redundant
badge. `LateChargeSummary` and return timing both use three equal desktop columns,
even when only two return dates are present; phones retain stacked fields. The three equal tracks were
verified in the authenticated localhost booking view after this follow-up;
web lint (same existing warning), TypeScript, build and diff checks passed.

`modules/management/bookings/booking-rental-progress.ts` derives the same
completion flags from the existing booking read model. Its optional handover,
device and calibration stages still depend on available handover data. The
new `components/BookingRentalProgress.tsx` presents connected circles in one
horizontal row, with checks for completed stages and a ring/accessible current
step. It fits the wide desktop dialog and scrolls within its own track on
narrow screens. Opening the timeline centers the saved current milestone using
horizontal scrolling only; it does not move the overview vertically.

Every circle opens a read-only `BookingStageDialog`. Existing inspection,
handover, device, calibration and charge renderers are reused; confirmation,
release, receipt, return and completion views show only existing booking fields.
Unfinished/missing inspection evidence has an explicit empty state. Clicking a
circle never advances a stage or sends a booking mutation. The existing
Prepare Rental, Process Return and Finish Booking footer actions, settlement
blockers and backend authorization remain unchanged.

Verification: five new progress/state/click regressions and two existing
next-action/calibration tests passed. Web TypeScript and production build passed;
lint completed with the existing unused `FileCheck` import warning and no errors.
Browser checks used the actual dialog and synthetic read responses at desktop
1280px and phone 390px: returned/pending records, all three remaining tabs,
read-only charge/receipt/unfinished milestone navigation, keyboard activation,
missing-inspection evidence and load failure were checked. Phone content did
not overflow horizontally outside the timeline. Hosted record mutations,
payment receipt, setup/calibration collection and finalized inspection-image
rendering were not exercised by this presentation change.

### Mobile Details back-navigation draft — 2026-12-08

Leaving the booking Details form for the vehicle page retains one in-memory draft keyed by Customer, vehicle and optional unpaid-booking revision. Reopening Details restores form entries, garage/delivery choice and a still-ready delivery quote. Current eligibility is reapplied and existing quote, date, availability and submit validation still runs. Quote matching and expiry continue to gate checkout. Drafts are cleared on Customer reset/sign-out and successful PayPal capture or cash booking submission. They are session-only and are lost when the app process ends.

Implementation: `mobile-frontend/lib/browse/booking-details-draft.ts`, `forms/booking/BookingForm.tsx`, `lib/customer/customer-store.ts` and `app/browse/payment.tsx`. Three focused regression checks pass for restoring/copying fields and quote, account/vehicle/revision isolation, and clearing. Mobile lint and TypeScript passed, and the Release app installed and launched on the connected iPhone. Manual Details → vehicle page → Details acceptance remains to be checked on the phone.

Mobile Payment Back — 2026-12-08: the Payment header pops to Review. Checkout accepts the existing flow on refocus and `returnBookingFlowToReview` restores its review stage while clearing the earlier signature, retaining booking values and optional revision reference. This also handles normal native back navigation into Review. A new terms acceptance is required before returning to Payment. Invalid/cleared flows retain their existing restart behavior. Five flow/draft regression checks, lint and TypeScript passed. The corrected standalone iPhone Release build installed and launched; physical Payment → Back → Review remains a manual acceptance check. Sources: `mobile-frontend/app/browse/payment.tsx`, `app/browse/checkout.tsx`, `lib/browse/booking-flow.ts`.


Rental progress connector refinement — 2026-12-08: the two connector halves in
`BookingRentalProgress.tsx` now stop at the 44px milestone circle's outer edge
and align with its vertical center. They no longer run beneath pending, hovered
or current circles. Completion colors, click targets, stage selection and local
horizontal scrolling are unchanged.

Connector verification: five existing progress/state/click tests passed. Web
lint completed with the existing unrelated unused `FileCheck` warning; TypeScript,
production build and diff checks passed. Browser checks of the actual component
with sample data at 1280px and 320px measured 20 connector halves across 11
circles: no circle overlap, correct vertical alignment, no page overflow and
local horizontal scrolling on narrow screens. Pending/current/completed states
and milestone clicks remained functional. No hosted deployment was performed.

### Booking overview attention tag — 2026-12-09

The booking details overview hides the standalone Ready to Complete tag above
return timing, while retaining the booking progress and Finish Booking action.
Other attention indicators and the booking workflow are unchanged. The display
condition is in `web-frontend/src/forms/booking/BookingDetailsDialog.tsx`.
