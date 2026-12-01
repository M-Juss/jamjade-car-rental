# Mobile notifications

Charge email follow-up — 2026-11-29: existing charge added/assigned, edited,
removed/reassigned and Driver balance-paid notices are unchanged. Finalized
charge summaries and Driver payment confirmations now also send separate emails
through a durable outbox after commit. Email failures/retries create no extra
in-app notices and do not reset read state. Customer and Driver financial details
remain separated. See [charge email triggers and verification](late-return-workflow.md#finalized-charge-emails--2026-11-29).

Booking Activity — 2026-10-19: [the Telematics drawer](telematics-master-plan.md#existing-released-gps-and-mobile-activity) reuses these notifications with optional `booking_code` filtering and cursor-response `meta.booking_unread_count`. Booking-linked trip notices appear only in the matching rental’s Activity tab. Booking, payment and account notices appear in main Notifications. GPS lifecycle transitions and enabled, server-confirmed zone crossings create in-app records; no phone push delivery or per-point notifications are added. Since 2026-10-19, named zone alerts use category `trip` and `view_telematics_activity`, with the same ownership, booking filter, unread counts and read endpoints. Disabled directions remain website activity only. See [geofence monitoring](geofence-monitoring.md). GPS/release shortcuts open the selected rental's Activity tab, including read-only ended-rental history.

Customer and assigned-Driver Notifications use the same feed and pagination behavior. Entering the tab or refreshing fetches the latest 10 records. If older records exist, **View all notifications** appends five and enables loading five older records when the user scrolls near the bottom. The current cards remain visible during older-page loading or an error; an inline Retry repeats the failed continuation. Reaching the end stops further requests. Refresh resets the preview and scroll position.

## API contract

- `GET /api/mobile/notifications?pagination=cursor&per_page=10` returns the initial preview.
- Subsequent requests pass `pagination=cursor&per_page=5&cursor=...`. Laravel orders by `created_at DESC, id DESC`; changing the page size or receiving a new notification does not shift the continuation. The cursor is validated, and every query remains scoped to the authenticated account.
- Cursor responses retain the established envelope and Notification Resource. Metadata contains `next_cursor` (string or null), `has_more` (boolean), and `unread_count` (integer for the main inbox). Activity requests also return the matching trip notice count as `booking_unread_count`.
- `GET /api/mobile/notifications/unread-count` returns `data.unreadCount` without downloading records. The tab bar uses this endpoint. Listing and counting require the Customer or Driver role.
- Existing read and read-all endpoints additionally return `meta.unread_count`. Read-all covers unloaded notifications in the requested feed. With `booking_code`, it marks only that rental’s trip notices. Reading one item remains ownership-authorized.
- Existing page-number pagination is preserved for installed mobile builds that request it. Updated clients explicitly opt into cursor pagination and do not fetch the full history.

The mobile service owns request and response mapping. The shared hook rejects stale responses after refresh, tab changes, or account changes; prevents overlapping older-page requests; merges by notification ID; and preserves successful read actions. Unread state resets at session transitions. Badge count requests cannot overwrite a newer successful read response. The feed uses a virtualized list and the existing card/detail presentation.

`NotificationService` applies the same feed scope to both pagination modes,
unread counts, and read-all. Existing notification records and request fields
are reused. The full backend suite passed 1,139 tests, and scoped PHP formatting
passed. The feed regression covers disjoint records, unread counts and read-all.

## Verification — 2026-10-16

Backend notification tests cover both mobile roles, account isolation, 10-to-5 continuation, tied timestamps, new arrivals, malformed cursors, empty/short/exactly-10 history, global unread counts, and reading unloaded records. The full backend suite passed with 472 tests and 2,745 assertions using an increased test-process memory limit for the existing PDF tests. PHP formatting passed.

An isolated temporary UI harness with synthetic records verified the initial 10, five-item continuation, final partial batch, retry without discarding cards, overlapping-load prevention, refresh discarding a delayed response, read-all including unloaded records, and empty/exactly-10 states. On the connected physical Android phone, actual scroll gestures verified 10 records before expansion, then 15, 20, and 23 with no further requests after the end. The normal Notifications screen was also checked with its existing records. No real notifications were created or marked read by these tests; temporary harness files were removed. Physical iOS verification remains pending.

Mobile rental Activity now uses a dedicated, paginated timeline that combines
trip notices with recorded maneuvers. Notification read actions and badges
continue to use the notification endpoints. See the [timeline and occurrence
time contract](telematics-master-plan.md#recorded-maneuver-times-in-mobile-activity).

Driving report notifications appear in the main inbox as booking notices. Each
eligible recipient receives the overall grade out of 100 in the preview, with
the deductions and summary in the notification detail. See the
[finalization and recipient rules](telematics-master-plan.md#final-driving-reports--2026-11-12).

Driving remarks — 2026-11-25: new report previews/full text include the one-decimal
grade and its Great/Good/Average/Poor remark. Structured `data.driving_grade`
and `data.report_body` let the shared Android detail sheet place the colored
remark beside the grade while preserving calculation, coverage and incomplete
sync information below it. Null grades have no remark. Historical notices retain
their original full text and are not resent; old app versions can still display
the complete new `fullMessage`. Recipient and unread/pagination rules do not
change. Grade, `Remarks: Great` and Booking are separate preview lines; report
previews allow three lines. The detail sheet places the Remarks label and colored
badge on their own row below the grade. Ungraded notices omit that row. See
[contracts and verification](telematics-master-plan.md#driving-remarks-in-reports-and-notifications--2026-11-25).


## Driver assignment and pickup updates — 2026-11-21

Actual assignment changes and reported `on_way` / `arrived` transitions create Customer category `booking` notifications in the main inbox, rather than trip Activity. Each contains the Driver's saved name, email and contact number in `fullMessage` and structured data, with View Booking opening the current assignment. Old notices remain historical; saving the same Driver or repeating a completed pickup action adds no notice. Previous/new Driver assignment notices remain scoped to their own accounts. Customer booking details independently display current contact data.

`BookingDriverUpdateService` persists a separate `booking_driver_updates` row in the same transaction, with encrypted issuance-time context and delivery status/attempt/retry timestamps. Delivery starts only after commit, uses the Customer's current email and has HTML/plain-text parts with no financial attachments. A cache lock and sent-state check suppress ordinary repeated sends. Failure leaves booking/payment/progress and its in-app notice intact. The scheduled `booking-drivers:retry-emails` command retries at most 50 eligible rows every five minutes, with increasing waits capped at one hour. Superseded assignments, cancelled/terminal bookings and outdated departure/arrival updates are skipped so retries do not send misleading current-state emails. SMTP acceptance followed by a process failure before persisting sent state can still require operational reconciliation; no exactly-once SMTP guarantee is claimed.

Deploy the new migration and keep Laravel's scheduler running. No new provider, package, phone push service, GPS collection or online/on-duty switch is introduced. Notification read state, pagination and account ownership retain their existing contracts.

Sources: `BookingDriverUpdate`, `BookingDriverUpdateService`, `BookingDriverUpdateMail`, `emails/bookings/driver-update*.blade.php`, `routes/console.php`, and `DriverPickupWorkflowTest.php`. Live inbox delivery and physical Android acceptance remain separate checks.

Pickup-order follow-up — 2026-11-25: departure and arrival now require completed
Driver device setup/calibration; the existing notification and email templates,
customer recipient selection, after-commit dispatch, duplicate suppression and
retry/stale-update policies are reused. Focused tests check both action emails
and the two Customer main-inbox notices, with no duplicates on repeated actions;
a departure mail outage/retry preserves the Confirmed booking and single inbox
notice. Local test mail uses the array transport, so real Gmail delivery is not
claimed. See the updated [pickup lifecycle](booking-rental-lifecycle.md#assigned-driver-pickup-and-release--2026-11-21).
