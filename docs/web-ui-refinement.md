# Web interface refinement

Updated: 2026-11-06. Scope: the Next.js website only, including Admin and Staff
management, login, detail views, shared controls and dialogs. Public landing-page
source, content and layout are excluded at the user’s request for the mock defense.
The approved Personnel preview establishes the direction for this refinement.

## Shared visual rules

- Keep Poppins, the solid JamJade logo, primary blue, dark blue ink and pale page
  background. Public informational headings and rental instructions remain.
- Use readable secondary text, sentence-case labels and headers, and consistent
  text sizes. Small supporting text starts at 12 px; records and controls use
  14 px on desktop, with 16 px editable controls on small screens.
- Group records in bordered surfaces. Keep operational counts in `SummaryList`;
  retain `KpiCard` for dashboard and report metrics. Metric icons are bare, quiet
  symbols rather than colored decorative tiles.
- Keep search and filters with their records where they share one surface.
  Tables wrap variable content, retain pagination and become stacked records on
  phones. Personnel keeps email and contact number in separate desktop columns
  and separate stacked fields on phones.
- Use dividers and spacing for related detail fields instead of nested cards for
  every value. Preserve boundaries for distinct tasks, documents, maps and forms.
- Separate metadata with aligned fields or main/supporting text, rather than
  concatenating values with middle dots. Reuse `MetadataList` for compact labeled
  groups; keep dates, durations, statuses and their explanations distinct. Select
  options can provide a separate description while preserving their original values.
  Use normal sentences for instructions and retain meaningful scientific notation.
- Use `shadow-dialog` for floating dialogs, sheets, menus and chart tooltips.
  Ordinary cards and actions do not have decorative shadows or gradient fills.
- Preserve keyboard focus, visible labels, field errors, loading/empty/error
  feedback and access to all actions. Controls retain appropriate touch sizes.

## Sources of truth

| Concern | Source |
| --- | --- |
| Palette, contrast, calendar and responsive tables | `web-frontend/src/app/globals.css` |
| Cards, actions, inputs, overlays and menus | `web-frontend/src/components/ui/` |
| Operational totals and metric cards | `web-frontend/src/components/common/data-display/` |
| Compact labeled record metadata | `web-frontend/src/components/common/data-display/MetadataList.tsx` |
| Labeled fields and dialog composition | `web-frontend/src/components/common/forms/` |
| Table surfaces, row menus and pagination | `web-frontend/src/components/common/tables/` |
| Page headings and navigation | `web-frontend/src/modules/management/shell/` |

Legitimate page differences remain: Dashboard centers on the rental calendar and
attention queue; Fleet Monitoring uses a map and selectable rental list; research
retains its current inspection tabs, signal selection and experimental processing
controls. These pages are not forced into a generic table layout.

## Landing-page boundary

The original public landing page, fleet carousel, booking steps, driving-insight
copy and download dialog are retained for the mock-defense demo. The customer
testimonials section and its navigation links were removed at the user's request.
The landing page and shared header own the change; web lint, TypeScript and a
production build passed using Node 24. Browser layout verification remains pending.
Do not add demo, unverified, coming-soon or in-development labels to those sections
as part of this refactor. Public content will be revisited after the remaining
work is complete. Login remains in scope for the shared control refinement.

## Functional boundary

This change does not modify Laravel, database records, authentication/session rules,
permissions, service requests, validation schemas, payload mappings, booking action
sequencing, monitoring geometry, inspection snapshots or research calculations.
Existing account and workflow forms, their server-error mapping and outcome toasts
remain authoritative. Date presentation uses the established Asia/Manila convention.

## Verification

Required code checks are web lint, TypeScript, the production build and
`git diff --check`. Review changed mutation callbacks and confirm this refactor does
not change services, schemas or backend behavior. A task explicitly covering both
frontends must also follow the mobile guide. Preserve unrelated mobile/native work
in the shared checkout.

Browser verification must cover desktop and phone widths; long names, labels and
emails; loading, empty and error states; filter/reset/pagination; row menus; and
forms with validation errors and visible footer actions. Code checks alone do not
establish that every responsive screen has been visually verified.

At this pass, local browser access was disabled. The computer-use tool also blocked
access to Work itself, preventing the agent from enabling that setting. Browser
smoke verification remains a separate pending check; user permission alone did not
change the tool setting.

### Code checks for this pass

- Web lint and TypeScript checks passed using the installed Node 24 runtime.
- The production build passed for all public, Admin and Staff route entries;
  `git diff --check` passed. The build used network access for the existing Poppins
  font download and did not change dependencies.
- A TypeScript AST comparison found all 289 existing submit/change/action callbacks
  preserved across 86 modified TSX files. The existing Personnel clear handler is
  reused by its empty state; its reset operations are unchanged.
- Marketing sources, backend files, service modules, validation schemas, booking
  action sequencing and dependency files have no changes from this refactor.
- Secondary text on white is 5.41:1; subtle text is 4.76:1. The input border is
  3.16:1 against the field surface. Existing primary white-on-blue (4.46:1) and
  destructive text on its pale surface (4.42:1) remain below a 4.5:1 normal-text
  target; the specified brand/status values were retained. This is not a claim of
  complete contrast or accessibility conformance.
- Browser smoke checks are pending for the reason above.

### Metadata presentation follow-up, 2026-11-06

The approved metadata refactor covers both frontends. Shared `MetadataList`
components group labeled values, dates and durations use separate positions,
status notes use supporting text, and selects support distinct option descriptions.
Frontend-owned UI text no longer uses middle dots to concatenate metadata.
Stored values, scientific notation, the three mobile Profile cards and the public
web landing-page sources are preserved.

Both frontend lint/type checks, all 261 existing mobile Node checks, the Android
export and the web production build passed. The web build needed network access
for the existing Poppins font. Callback fingerprints across 361 UI files and 591
protected application files matched the starting snapshot. Browser access remains
disabled; browser and Android visual verification are still pending.

## Self-drive verification dialog — 2026-11-11

Self-drive verification dialog follow-up — 2026-11-11: the existing
`FormDialogHeader` now shows the customer's name and reuses its `endContent`
slot for the server-derived review/eligibility badge beside Close. The duplicate
customer-summary card was removed. Both document types use three metadata
columns above their previews at `sm` and wider, stacking on smaller screens;
rejection reasons span the metadata grid. Implemented in
`src/modules/management/verification/VerificationModule.tsx`. Review actions,
document previews and API contracts are unchanged. Visual confirmation is left
for the user's manual review. TypeScript and scoped ESLint checks passed.
The Admin-only Edit verification menu item appears only when at least one
document is approved, in both desktop and mobile web lists. View customer
retains pending-document review actions for Admin and Staff, so customers with
no approved documents can still have their submissions reviewed.

## Vehicle name and status — 2026-11-16

The Vehicle Management table and the shared Admin and Staff detail header show
the vehicle name followed by its plate in parentheses. On the detail card, the
existing status badge sits directly below the daily price. The detail header
uses “Plate unavailable” when the record has no plate. The layout is owned by
`src/modules/management/vehicles/VehiclesModule.tsx` and
`src/modules/management/vehicles/VehicleDetailsPage.tsx`.

Verification: web lint, TypeScript, production build and whitespace checks
passed. Browser checks with sample records at 1280, 390 and 320 px covered the
table and detail header, badge placement, and a record without a plate.

## Vehicle edit gallery and navigation — 2026-11-16

`src/forms/vehicle/details/EditVehicleForm.tsx` starts its main card with Image
Gallery. The vehicle name appears once in the breadcrumb as the page heading.
Edit Vehicle Condition sits beside that breadcrumb, linking to the existing
condition section. The navigation and action stay on the same row on phones,
with text wrapping inside their available widths. The form reuses its existing
Card, Button and VehicleImageGallery, following the vehicle detail navigation.

Verification: web lint, TypeScript, production build and whitespace checks
passed. Browser checks with sample responses covered Admin at 1280 px and Staff
at 390 and 320 px, including a long vehicle name, empty images, loading/error
states, keyboard focus and both navigation actions. Form checks exercised
client validation, Laravel-style 422 errors, server failure and a successful
save, including pending-state controls and outcome toasts. Reviewed
`VehicleRequest`, `editVehicleFormSchema` and the existing `updateVehicle`
mapping for the affected form.

## Uniform web tabs — 2026-11-11

The vehicle-detail section navigation is the approved visual reference for all
website tabs: a full-width white surface with soft border, rounded strip and
rounded pale-blue selected item, blue selected text, muted inactive text and
consistent semibold typography/padding. `components/ui/tab-styles.ts` owns the
shared list and trigger classes. Radix `TabsList`/`TabsTrigger` and vehicle
route links reuse those classes; feature-level size, fill and grid overrides
were removed so they cannot drift independently.

Applied to Maintenance, Driving Analysis, Reports, Fleet detail tabs, booking
details, native recording review and legacy recording review, plus the vehicle
route navigation itself. Route links retain href/aria-current navigation;
Radix tabs retain controlled values, panel associations, keyboard handling,
disabled states and visible focus. Lists distribute available width equally;
long labels scroll horizontally on narrow screens instead of shrinking text
or overflowing the page. Booking's existing short mobile labels remain.
Backend contracts, route destinations, selected-tab values and mobile app UI
are unchanged. No additional library or APK rebuild is required.

Verification: web lint, TypeScript, production build and diff checks passed.
Signed-in browser checks confirmed the Maintenance tabs have equal desktop
widths and the selected item uses the existing muted fill/primary text tokens.
Maintenance selection and Driving Analysis Rentals/Operators switching worked.
At 390 px, Driving Analysis had no page overflow, the six Reports tabs scrolled
inside their 356 px strip, and the booking dialog's four tabs fit its 322 px
strip. ArrowRight selected Rental and opened its matching booking panel.
The temporary viewport override was reset and Maintenance was left open.
Other consumers inherit the same shared source and compiled successfully;
not every module's individual data state was exercised in the browser.

## Calendar-centered dashboard — 2026-11-11

The dashboard keeps the rental calendar as its main surface: approximately three
quarters of the wide desktop content area, with a 660 px base calendar height and
additional height for busy dates. The secondary rail contains the existing booking
attention queue plus fleet status, pending follow-ups and outstanding customer
balances. Today's pickups/remaining returns and the shared maintenance totals sit
below. Smaller layouts stack the surfaces; the calendar scrolls within its own
container without widening the page.

The existing `KpiCard`, `FilterSelect`, `SummaryList`, content-card, dialog and
booking-link patterns are reused. The top metrics are today's pickups, today's
outstanding returns, active rentals and current-month gross receipts. Confirmed
bookings remain as supporting context. Vehicle/status/rental-type filters apply to
the visible calendar; daily operations and receipts retain their own explicit
periods. Calendar event labels include the plate, and the event dialog links to
the existing booking details/workflow. Pending bookings are labeled awaiting
payment because successful payment automatically confirms them. The booking list
accepts a validated initial `status` query parameter for this shortcut.

`DashboardOverviewService` adds an `overview` read model to the established
`GET /admin/dashboard?start=...&end=...` response. It restricts operation rows and
balances to `manage bookings`, document counts to `review documents`, fleet totals
to `manage vehicles`, and maintenance totals to `manage maintenance`; unavailable
modules return null. Pending documents count the required customer documents,
not files or historical passports. Customer additional charges already contribute
to `remaining_balance`, so they are not added again. Cancelled/rejected/completed
bookings and pending payment attempts are excluded from collectible balances.
Fleet totals describe saved operational status, not a guarantee of availability
for a requested future interval. Maintenance reuses the existing summary contract.

The calendar date range, current-month receipt range, today queries and visible
dates use Asia/Manila. Browser calendar fields are projected into Manila wall-clock
time for the existing date-fns localizer. Scheduled confirmed/ongoing returns are
excluded once physical receipt is recorded. Operation results are chronological,
capped at 20, with the full total supplied separately. Refresh failures retain the
last loaded data and expose retry; a successful refresh clears the error.

Sources: `backend/app/Services/DashboardOverviewService.php`,
`backend/app/Services/ReportService.php`,
`backend/app/Http/Controllers/Web/Admin/DashboardController.php`,
`web-frontend/src/services/report/types.ts`, and
`web-frontend/src/modules/management/dashboard/`. The request contract remains
`DashboardRequest` (`start` and `end`); the new calendar filters are local read
controls and introduce no submission form or Zod contract.

Verification: 36 focused dashboard/report/late-return tests passed (180 assertions).
Web lint, TypeScript and production build passed using the installed Node 24
runtime; the default Node 25 executable has a missing system library. The build
needed network access for the existing Google Poppins font. Browser checks covered
calendar filtering/empty state, month navigation, refresh, calendar-to-booking
navigation and the pending-payment filter shortcut. Desktop and 390 px phone
layouts were inspected; document width remained 390 px while the calendar stayed
inside its horizontal scroll container. The full backend run passed 1,194 of
1,199 tests (7,391 assertions): two date-label expectations in `BookingTimezoneTest`
and three active-booking availability expectations in
`SelfDriveBookingAvailabilityTest` failed outside these dashboard paths. No live
bookings or customer data were changed during verification.

`DashboardSnapshot.tsx` shows the four Maintenance counts on separate rows with
right-aligned values. Fleet status uses tighter legend spacing and wraps whole
entries on narrow cards so labels stay on one line. Web lint and TypeScript
passed. Browser verification was unavailable because local browser use is disabled.

Calendar heading follow-up — 2026-11-15: `DashboardModule.tsx` now places the
selected period beside Rental calendar, reusing its existing section typography
and wrapping header layout. The navigation row keeps Previous/Today/Next; the
period continues to update for month, week and day views. Web lint, TypeScript,
production build and `git diff --check` passed using Node 24. Responsive browser
verification remains pending; no form or API contract changed.

## Reports and Analytics — 2026-11-11

Reports and Analytics appears in the management navigation for Admin and Staff
with `view reports`. The heading shows the selected date range. The toolbar
starts with search, followed by the date picker and period. Search matches
booking codes, customer names, and vehicle details and
applies to charts, tables, and CSV. Maintenance records match vehicle details.
Month is the default. The API converts the selected Manila calendar interval
to UTC and uses an exclusive end. Charts group by hour for Day, day for Week
and Month, and month for Year. Weeks begin on Monday. Current-period charts
show elapsed time through the current interval. Detail tables use the shared
10-record page size.

`ReportAnalyticsService` reads completed PHP receipts by payment completion
time and returned refunds by the recorded refund time. Historical receipts
without a completion time use the existing creation-time fallback. Booking
activity uses booking creation and status event timestamps. No-shows come from
cancellation records. Fleet hours use the overlap of actual release and
physical return with the period. Late returns compare physical return with the
scheduled rental end. Maintenance completions use the vehicle filter and appear
when all rental types are selected. Customer classification uses each customer's
first completed rental across their history. Telematics uses started monitoring
trips and recorded geofence exits and interruptions. The Driving Analysis link
uses the same permissions as the destination.

The CSV endpoint streams the selected tab's full filtered result using the same
data sources as the report. Overview exports interval totals. Dates in CSV use
Manila ISO timestamps and money is represented as numeric PHP values. The
report view uses the existing JamJade tabs, cards, filters, charts and responsive
tables. The report request is a set of read filters with server-side validation.

Sources include `backend/app/Support/ReportPeriod.php`,
`backend/app/Services/ReportAnalyticsService.php`,
`backend/app/Http/Requests/Admin/Report/ReportAnalyticsRequest.php`, and
`web-frontend/src/modules/management/reports/ReportsModule.tsx`.

Verification covered all six report queries against local MySQL in a read-only
transaction. The local database has payment, booking lifecycle, physical return,
maintenance and monitoring start records. Its geofence exit and interruption
log was empty. All 14 focused report and dashboard tests passed. PHP formatting,
web lint, TypeScript and the production build passed. Browser checks used a
synthetic database and covered the sidebar entry, desktop and 390 px layouts,
filters, ten-row pages, the complete CSV download and retry after a failed
request. The full backend suite reproduced five existing failures in booking
time formatting and overlap handling.

### Reports Overview refinement — 2026-11-21

Overview now provides four summary cards: Net receipts, Rentals completed,
Customers served and Cancellations. Gross receipts and Refunds paid remain in
Revenue, while booking-creation counts remain in Bookings. This removes the
three competing financial headline amounts and the comparison between created
and completed bookings, which may belong to different booking cohorts.

The Overview charts are Receipts over time (net cash by receipt/refund date)
and Most booked vehicles (up to five vehicles ranked by completed rental count).
The ranking includes the vehicle name and plate; ties sort by label and vehicle
ID. Both reuse the existing report chart card and solid primary color. An empty
Overview ranking keeps its card with “No data for this period.” rather than
showing a zero-valued or fabricated vehicle. Revenue's subsequent refinement is
described below.

`ReportAnalyticsService::overview()` reuses `finalBookings()` to count each
completed/cancelled booking once within the selected final-status date period.
Customers served counts distinct Customer IDs from those completed rentals,
not registered accounts or assigned Drivers. Repeat rentals by one Customer
increase the completed count but do not increase Customers served. Cancellations
exclude Rejected and No-show, including the legacy cancelled/no-show mapping.
Search and the retained API vehicle/rental-type filters apply before aggregation.
The receipts calculation is unchanged and remains independent of rental
completion dates; no per-rental revenue or conversion ratio is inferred from it.

Overview CSV retains gross/refund/net receipt columns for reconciliation, and
now exports completed totals split into Self Drive and Assigned Driver,
Customers served and Cancellations for each interval. Customers served is
distinct within each CSV interval; adding intervals may count a repeat Customer
more than once, while the headline counts them once across the selected period.
Bookings created was removed from Overview CSV. No request, permission,
storage, Revenue-tab calculation or mobile contract changed. The generic
`ReportData` metrics/charts and existing service mapping carry the revised data.

Sources: `backend/app/Services/ReportAnalyticsService.php`,
`backend/tests/Feature/Web/Admin/ReportPeriodsTest.php`, and
`web-frontend/src/modules/management/reports/ReportsModule.tsx`. Existing
`KpiCard`, `ReportChartCard`, line/horizontal Recharts renderers and semantic
theme tokens remain the UI foundation.

Verification: all 13 focused report tests passed (194 assertions), including
distinct Customers, duplicate terminal events, excluded open/deleted/out-of-period
bookings, refunds, legacy no-shows, ranking limits/ties, search, retained API
filters, zero data and interval CSV values. The full `composer test` run passed
all 1,486 backend tests (9,481 assertions). Web lint, TypeScript, production
build, scoped Pint and `git diff --check` passed. Whole-backend Pint still
reports only the existing invitation migration. Browser access was unavailable
in this chat, so updated chart appearance, responsive layout and hover/focus
behavior remain unverified. Temporary preview source was removed; no live
booking, payment, refund or notification data was changed.

### Revenue analytics refinement — 2026-11-21

A read-only aggregate check of the local application database found six completed
positive PHP receipts across five bookings, all via PayPal, with no paid refunds.
The November report total was PHP 26,521: PHP 26,321 in full payments and PHP 200
in balance payments. These are local-database findings, not a claim that every
deployment has the same records. No personal records or credentials were
printed, and the verification transaction was rolled back without writes.

Revenue now emphasizes Net receipts, Payments received, Bookings with payments
and Average payment. The Net receipts card shows only its label and total; the
Gross receipts and Refunds paid text beneath it was removed in the subsequent
copy refinement. Average payment is gross receipts divided by
successful payment count, rounded to two decimals; it excludes refund rows and
remains null/displayed as a dash when there are no payments. Bookings with
payments counts distinct booking IDs with a successful receipt in the period;
it does not imply full settlement or rental completion. Split/down payments
increase payment count without increasing that distinct booking count.

Receipts by payment purpose replaces the dated receipts/refunds chart already
summarized by Overview's cash trend. Purpose comes from the recorded payment:
full payment, down payment, balance payment, Customer charges, Driver charges or
manual booking payment. Null/unrecognized historical purposes stay in Other
payments rather than being inferred. This is a receipt-purpose breakdown, not
an allocation of the rental fee, delivery and every additional-charge category.
The table and full CSV now include a Purpose column using the same labels;
refund rows have no payment purpose.

Net receipts by vehicle replaces the rental-type comparison. Vehicle identity
is grouped by ID and labeled with name and plate. The five highest net receipt
amounts appear individually; any remainder is summed into Other vehicles so
the chart always reconciles to the net total. Paid refunds reduce that vehicle's
amount, including refund-only negative values. Ties sort by label and ID.
Both Revenue chart cards remain visible with the existing empty-state message
when their respective dataset is empty.

`ReportAnalyticsService::revenue()` streams the same filtered cash-entry source
as its table/CSV. It retains completed positive PHP receipts by payment date,
the historical creation-date fallback for missing payment dates, paid refunds
by actual refund date, historical soft-deleted booking receipts and the current
inclusion of recorded Driver payments. Pending, failed, non-PHP and nonpositive
payment rows are excluded. No financial totals, money movement, refund rules,
payment status or historical documents were changed. These are cash receipts,
not profit or revenue recognized on completion; no missing expense/fee data is
invented.

Sources: `backend/app/Services/ReportAnalyticsService.php`,
`backend/tests/Feature/Web/Admin/ReportPeriodsTest.php`,
`web-frontend/src/services/report/types.ts`, and
`web-frontend/src/modules/management/reports/ReportsModule.tsx`.
The additive optional `ReportData.metrics[].details` list retains numeric values,
labels and existing formats in the response; report cards no longer render it.
The generic chart/table contract, query mapping and `ReportAnalyticsRequest`
remain unchanged. No new package, migration or mobile contract was added.

Verification: all 16 focused report tests passed (235 assertions). Coverage
includes partial/split and Driver payments, unknown purposes, receipt count
versus distinct bookings, averages, actual/unpaid refunds, refund-only negative
cash, legacy timestamps, deleted bookings, filters, pagination independence,
chart reconciliation, Other vehicles, CSV and empty data. The full `composer test`
run passed all 1,489 backend tests (9,522 assertions). Web lint, TypeScript,
production build, scoped Pint and `git diff --check` passed. Whole-backend Pint
still reports only the existing invitation migration. A read-only run of the
new service against the local database confirmed the six payments/five bookings,
PHP 4,420.17 average, purpose sums and vehicle totals. Browser visual acceptance
remains pending because local browser access is unavailable in this chat. No
live payment, refund, booking or notification was changed.

Revenue card copy follow-up — 2026-11-21: removed the Gross receipts and Refunds
paid lines beneath Net receipts by omitting the shared card description in
`ReportsModule.tsx`. Web lint, TypeScript, production build and `git diff --check`
passed. Browser visual verification remains unavailable; calculations and API
data were not changed.

### Operators needing attention — 2026-11-22

Risk & Telematics now adds an Operators
needing attention section using the shared ManagementTable, TablePagination,
Button and existing OperatorBookingsDialog. It shows Customer/Driver type,
average/latest final grade, graded-rental count, harsh events and incomplete-sync
context. The average-below-70 rule, filters, authorization and checks are owned
by [the central telematics guide](telematics-master-plan.md#report-operators-needing-attention--2026-11-22).
The existing KPI cards, event log, CSV and report toolbar retain their layouts.

### Customer Insights table and terminology — 2026-11-21

The Customer Insights table now shows Customer, Self Drive, Assigned Driver,
Total spent, Most booked vehicle and Last completed rental. The first-completed
date and combined completed-count columns were removed. The redundant Renters
card heading was removed; all report tables now omit their visible card titles
as described below, while this table retains its accessible Customers name. Summary cards show
Customers, Self Drive completed, Assigned Driver completed and Total spent.
The existing first-time/returning chart still uses the first completion in the
Customer's history, but its title now says customers.

All row values, summaries, pagination and CSV use the same selected report
period and search; the API also supports vehicle and rental-type filters.
Last completed rental is the
latest completion within that filtered period. Most booked vehicle counts those
completed rentals, with ties resolved by the most recent completion and then
the lowest vehicle ID; its label includes the saved vehicle name and plate.
Total spent sums successful positive PHP payments made by that booking's
Customer, including earlier down payments, less refunds actually paid before
the report cutoff. Payments after the cutoff, failed/pending/foreign-currency
payments, other payers and `driver_outstanding` payments are excluded. This is
spending on rentals completed in the period, not the Revenue tab's cash-flow
measure by payment date. No amount is inferred from the booking's price or paid
flag. Aggregated payment/refund joins keep one row per completion, so multiple
payments do not multiply rental counts.

Date display follow-up — 2026-11-22: the Last completed rental table cell uses
the existing report formatter with a date-only option in `ReportsModule.tsx`,
displaying e.g. `Nov 12, 2026` in Asia/Manila. API timestamps and CSV exports retain
their full precision. The Additional Charges and Late Return Charge responsibility
options were also checked and already use `Customer`.
Web lint, TypeScript, production build and `git diff --check` passed for this
follow-up. Browser visual verification was not performed.

Visible Renter and Customer / Renter wording was standardized to Customer in
web charge/inspection/setup controls, mobile booking terms, confirmation email
fallbacks and newly rendered PDF terms/acknowledgement. Stored inspection signer
codes (`renter`), accepted agreement snapshots and already-issued PDF bytes are
preserved. No request contract, permission, migration, native API or rental rule
changed. `ReportAnalyticsRequest`, web `ReportSelection` and the existing report
service query mapping remain unchanged; the generic report column contract carries the new
fields and money/count/date formats.

Implementation: `backend/app/Services/ReportAnalyticsService.php`,
`web-frontend/src/modules/management/reports/ReportsModule.tsx`, the existing
booking forms/workflow copy, `mobile-frontend/components/browse/TermsSignatureModal.tsx`,
and the confirmation email/PDF view sources. Regression coverage is in
`backend/tests/Feature/Web/Admin/ReportPeriodsTest.php` and the existing financial
document tests. The table reuses `ReportTable`, `ManagementTable`, labeled mobile
cells and `TablePagination`; it adds no competing visual pattern.

Verification: all 50 focused report/PDF/payment-document tests passed (377
assertions), followed by `composer test` with 1,482 tests / 9,412 assertions.
Web/mobile lint and TypeScript, web production build, Android JavaScript export, scoped Pint and
`git diff --check` passed. Whole-backend Pint still reports only the existing
invitation migration `2026_11_11_210000_add_owner_and_admin_invitations.php`.
A synthetic browser preview rendered the actual table component with production
styles at desktop and 390 px widths, including populated and empty states; the
phone layout had no horizontal overflow. Synthetic PDF page images confirmed
the updated Customer wording and exactly two pages. Authenticated report
navigation, live inbox rendering and physical Android acceptance were not
exercised. No live booking, payment, refund or notification records were changed.

### Reports toolbar filter removal — 2026-11-21

Removed the All vehicles and All rental types dropdowns from Reports and
Analytics. `ReportsModule.tsx` now exposes search, date navigation and period
selection. The unused vehicle
options variable and rental-type options constant were removed. The page starts
with all vehicles and rental types, and CSV uses the same selection. Laravel's
existing optional API filters and read contracts remain available.

Web lint, TypeScript, production build, source review and `git diff --check`
passed. Browser visual checks were not rerun for this control removal. No backend
or mobile code changed.

Reports toolbar sizing follow-up — 2026-11-21: the desktop toolbar uses a
3:1 grid when space permits, with search on the left and grouped date navigation/
period controls on the right. The right-hand group has a 22 rem minimum width
and does not wrap on desktop. Search gives up width when needed to keep all
controls on one line instead of forcing the period selector onto another row.
Below the desktop breakpoint, search spans the width and the controls follow
below it. Existing SearchInput, Input, Button and FilterSelect components,
labels, date boundaries and query/export behavior are unchanged.
Web lint, TypeScript, production build and `git diff --check` passed. A synthetic
server-rendered preview of the actual component with production styles confirmed
search, date and period controls have matching top/bottom positions at 1280 px
and remain on one row at 1024 px. The 390 px fallback also had no page overflow.
The preview did not hydrate the controls or exercise authenticated report reads.

Booking outcome colors — 2026-11-21: `ReportsModule.tsx` binds Cancelled to
destructive red, Rejected to warning gold and No-show to muted foreground.
Completed remains primary blue. Bars and
legend markers share the same series configuration; other report series retain
their existing colors. No totals, query, CSV or backend behavior changed.
Web lint, TypeScript, production build and `git diff --check` passed. Color
bindings were reviewed in source; browser chart verification was not rerun.

### Final booking statuses and report table titles — 2026-11-21

The Bookings table and its full CSV export now show one row per booking with a
current terminal status: Completed, Cancelled, Rejected or No-show, matching the
History status boundary. Created, Pending, Confirmed, Ongoing and Returned rows
are excluded. The selected period applies to the latest recorded event for that
booking's current final status, not its creation date. Duplicate final-status
events do not create duplicate table rows. Legacy cancelled/no-show records keep
their No-show label. Deleted bookings and final bookings without a recorded
final-status date are omitted; no date is inferred from creation time.

`ReportAnalyticsService::finalBookings()` groups terminal events by booking and
status, matches the current booking status, then applies the existing period and
search/vehicle/rental-type filters before pagination. The displayed column is
Status; its existing response key remains `outcome`. Bookings-created metrics
and the charts retain their existing event-based calculations. The API request
contract and the generic web report table/CSV formats are unchanged.

The shared `ReportTable` in `ReportsModule.tsx` no longer renders a card title
for any report section. Booking activity, Transactions, Vehicles, Customers and
Event log titles therefore no longer appear above their tables. Accessible table
names, column headings, chart titles, report tabs and the page heading remain.
The previous Customer-only `showTitle` option was removed rather than retaining
a separate display rule for each tab. Overview has no on-screen detail table.

Sources: `backend/app/Services/ReportAnalyticsService.php`,
`backend/tests/Feature/Web/Admin/ReportPeriodsTest.php`, and
`web-frontend/src/modules/management/reports/ReportsModule.tsx`.
All 11 focused report tests passed (157 assertions), covering final statuses,
latest-event deduplication, period boundaries, search, retained API filters,
pagination, CSV parity, excluded records and preserved creation metrics.
The completed `composer test` run passed all 1,484 backend tests (9,444 assertions).
Web lint, TypeScript, production build, scoped Pint and `git diff --check`
passed. Whole-backend Pint still reports only the existing invitation migration.
A synthetic browser preview of the actual shared table verified the title-free
layout, Status column and responsive rows at desktop and 390 px widths without
page overflow. Authenticated live report navigation was not exercised; no live
records or mobile code changed.

## Fleet rental details layout — 2026-11-12

Fleet Monitoring's rental detail sheet places Booking information across the top,
with Driving events on the left and Geofencing Log on the right at large widths.
On smaller screens the cards stack in that order. The existing card components,
refresh actions, pagination and data flows are unchanged; the layout is in
`web-frontend/src/modules/management/fleet-tracker/FleetTrackerModule.tsx`.
Browser verification was unavailable because local browser use was disabled in
Work settings; visual checks at phone and desktop widths remain pending.

## Dashboard calendar controls cleanup — 2026-11-24

Removed the vehicle/status/rental-type filter row and the empty-period message from the large Owner/Staff rental calendar at the user's request. `DashboardModule.tsx` now maps every returned event for the selected period directly into the established calendar. Removed the unused filter state, option derivation and `FilterSelect` import. Period navigation, month/week/day views, loading/error feedback and booking-event interactions retain their existing contracts. No API or submission-form change was needed.

Verification: web lint, TypeScript, production build and `git diff --check` passed. Source review confirmed the filter controls, filter state and empty-period message are absent. Interactive browser acceptance was not exercised. No terminal command or database migration is required for this UI change.

### Reports pagination audit — 2026-11-25

Revenue, Bookings, Fleet Performance and Customer Insights use the shared
`ReportTable`, `ManagementTable`, `TableCard` and `TablePagination`. Overview has
no records table. Risk & Telematics uses KPI cards and the independently paginated
Operators needing attention table. Customer-feedback and operator-rental dialogs
reuse the same table/pagination primitives within their dialog card footers.

All web management requests use `TABLE_PAGE_SIZE` (10); customer feedback now
imports it rather than repeating a literal. The main report backend validates a
maximum of ten and operator attention paginates ten records. Page totals come
from Laravel, main/operator page state is independent, and report scope/search
changes reset both to page one. Empty results hide pagination through the shared
component; first/last-page arrows retain shared disabled states. Dialogs have
separate page state and suppress pagination while loading or showing an error.
The audit did not change public testimonial pagination or CSV exports.

Sources: `services/report/report.service.ts`, `services/feedback/feedback.service.ts`,
`services/booking/booking.service.ts`, `modules/management/reports/ReportsModule.tsx`,
its feedback/attention components, and
`modules/management/driving-analysis/components/OperatorBookingsDialog.tsx`.

Verification: eight focused web service/component checks and 33 backend
report/attention/feedback tests (436 assertions) passed. The stale attention
component test now checks the current approved heading. No backend contracts
or table presentation styles changed during this audit.
Web lint, TypeScript, production build and `git diff --check` also passed.

### Combined report CSV — 2026-11-25

Download CSV now exports every report tab available to the current viewer in one
sectioned file, using the selected period, date, search, vehicle and rental type.
The web service sends fixed `export_scope=all` and omits the active tab and both
page parameters. `ReportAnalyticsRequest` accepts this flag only on the CSV route.
Laravel independently selects all six sections for financial-report viewers;
other report viewers receive Bookings and Risk & Telematics. Operator-attention
records still require manage-bookings and fleet-tracker permissions.

`ReportCsvExportService` streams a report title, scope and currency, then a named
section for each tab with labeled Metric/Value/Unit rows, chart source data and
full record tables. Blank lines separate sections and each record retains its own
columns and CSV row. Empty tables are explicit. Overview includes interval totals;
Customer Insights exports the displayed lifetime average without the removed
last-completed column. Lifetime averages retain their existing all-time semantics
for the customers in the selected report scope. Nested lifetime-review dialogs
are not a period-filtered report dataset and are not added to the CSV.

Database record cursors and bounded operator pages include all matches rather
than only the displayed ten. Dates render in Manila without a visible timezone
suffix; money has two decimals and the file declares PHP. UTF-8 BOM, CRLF record
endings, standard quoting and formula-safe text preserve comma/quote/newline
content in cells; negative financial amounts remain numeric. The file is a CSV
with variable-width labeled sections, not a styled workbook. Spreadsheet software
must import it using comma as delimiter if its locale does not detect CSV.

Existing single-section CSV requests remain supported. No new package, database
migration, mobile endpoint or financial permission was introduced. Sources:
`ReportAnalyticsService::exportSection`, `ReportCsvExportService`,
`ReportController::csv`, `ReportAnalyticsRequest`,
`web-frontend/src/services/report/report.service.ts` and their focused tests.

Focused checks: 29 backend report/export tests passed (390 assertions), including
all sections, scope filters, more than ten records/operators, text quoting,
negative amounts and restricted viewers. Two web report-service checks, web lint,
TypeScript and production build passed. A real authenticated HTTP request to the
isolated local test backend saved a 5,237-byte CSV with all six sections and 235
parsed CSV records. This verifies the backend file; browser/OS save-dialog and
spreadsheet locale behavior remain separate from the HTTP check.

Final verification: full `composer test` passed 1,527 tests (9,870 assertions).
The additional archived-vehicle regression passed in the focused combined-export
suite (five tests, 58 assertions). Scoped PHP formatting passes; full Pint still
flags the pre-existing `2026_11_11_210000_add_owner_and_admin_invitations.php`
formatting issue. `git diff --check` passes. Hosted deployment remains separate.

Combined CSV filename refinement — 2026-11-25: downloads use
`JamJade-Reports-and-Analytics-<mode>-<timeframe>.csv`. Day uses `Day-Nov-25-2026`,
week uses both calendar boundaries (`Week-Nov-23-2026-to-Nov-29-2026`), month uses
`Month-Nov-2026`, and year uses `Year-2026`. The name follows the selected calendar
range even when the current period is incomplete. Laravel owns the filename in
`ReportCsvExportService::filename`; the browser retains that Content-Disposition
filename. No customer/search text or private identifiers appear in filenames.
Filename checks: ten combined-export tests passed (68 assertions), including day,
week boundaries across years, leap-year month and year selections. The full
backend suite passed 1,532 tests (9,883 assertions); two web service checks, lint,
TypeScript and `git diff --check` passed. Scoped Pint passes; full Pint retains
the previously documented unrelated migration formatting failure.


## Dashboard operations and attention columns — 2026-12-04

Today's pickups and returns now appears above Needs attention. Both cards retain
the existing Card, Badge and clickable booking links, with labeled columns on
wide screens and stacked records on phones. Pickup rows keep time, action,
vehicle/plate, customer/booking code, location and rental/Driver details.
Attention rows keep booking, vehicle, customer, attention status, overdue
duration and upcoming-pickup warning. Empty states, totals, View All, View
bookings and existing permissions/data contracts remain unchanged.

Web lint, TypeScript and production build passed. Actual dashboard components
were previewed with five synthetic records at desktop and phone widths; the
390px preview did not overflow horizontally. Live authenticated interaction and
production deployment remain separate checks.


## Sidebar groups — 2026-12-04

Management and Model Development start closed in the shared sidebar navigation.
Their existing expand/collapse controls, active-route highlighting, permissions,
and compact-sidebar expansion behavior remain. Web lint, TypeScript, production
build and `git diff --check` passed; authenticated browser testing remains pending.


## Shared date pickers — 2026-12-07

All website date inputs now use `DatePicker` / `DatePickerWithLabel` in
`web-frontend/src/components/common/forms/DatePicker.tsx`, composed from the
existing Button, Popover, Label and Select controls. The reusable calendar lives
in `src/components/ui/calendar.tsx` and uses pinned `react-day-picker` 9.14.0 for
keyboard date navigation and date selection. It uses the existing Poppins font,
solid primary selection, muted unavailable dates, soft border and dialog shadow;
no native date popup or separate picker theme remains.

Maintenance scheduling/rescheduling, the Reports date filter, vehicle receipt
and return follow-up share the control. Date-only fields commit on selection;
date-time fields keep an uncommitted draft until Apply. Closing the popup
without Apply discards that draft. Clear, Today, month/year selection, disabled
fields and inline validation use the same controls and semantic tokens.
Time controls have visible Hour/Minute/Second labels where seconds are required.
The selected value and error are included in the trigger's accessible description.
The popup is viewport-bounded and scrolls when vertical space is limited.

`src/lib/date-picker.ts` owns strict calendar parsing, inclusive bounds and
Manila-based formatting. Date-only values remain `YYYY-MM-DD`; return fields
remain `YYYY-MM-DDTHH:mm:ss` before the existing service converts them to UTC.
The calendar uses an explicit Manila timezone rather than the browser's local
zone. Existing Zod, backend validation, service requests and authorization are
unchanged. The dashboard's rental schedule calendar is a separate existing
component and keeps its established styling.

Verification: four focused date-helper tests and two report-service tests passed;
web TypeScript and the production build passed. Web lint completed with one
existing unused `FileCheck` import warning in `VerificationModule.tsx` and no
errors. Browser checks used actual components with synthetic data at 1280px and
320px: keyboard selection/focus return, date bounds, seconds-preserving Apply,
field error/disabled states and popup scrolling were checked. A maintenance
schedule submitted a same-day range through its real form into a local mock
service. Hosted backend acceptance and authenticated return/report submissions
were not exercised by this presentation change. Install the updated web lockfile
and rebuild the website when deploying.


## Booking detail timeline — 2026-12-07

View Booking retains the existing FormDialog, Tabs, Button and semantic tokens.
Its overview uses aligned return/late-charge metadata and a connected blue
circle timeline, replacing the vertical progress list and separate View buttons.
The current stage is marked with an outer ring; completed circles use the
primary Button variant and checks, while pending circles retain their numbers.
The timeline fits the wide dialog on desktop and scrolls locally on phones.
All circles open stage information without executing workflow actions.
Documents, the Next step banner and the Rental monitoring-zone section are
removed from View Booking. See the [owning lifecycle section](booking-rental-lifecycle.md#booking-detail-overview-and-stage-views--2026-12-07)
for sources, preserved workflow boundaries, checks and remaining limitations.


## Personnel contact columns — 2026-12-07

`PersonnelModule.tsx` separates Email and Contact number into individual table
headers and cells, retaining existing values, unavailable-number text, row
actions, filters and pagination. Its CSS module assigns separate full-width
email/phone rows on small screens, then places Last login after both fields.
Only presentation changed; account, role, authorization and API contracts remain
unchanged. Verified in the authenticated localhost table: seven aligned desktop
columns, separate email/contact cells, and separate rows at 390px with Last login
after both and no horizontal overflow. Web lint completed with the existing
unused FileCheck warning; TypeScript, production build and diff checks passed.

The landing page phone in `web-frontend/src/modules/marketing/DrivingInsights.tsx` pairs driving events, journey context and consent with short examples inside a slimmer frame. The illustration was checked on the local landing page.

Public vehicle showcase cards place the compact name/price band below the image in normal flow. A two-column specifications grid keeps all four values visible. Source: `web-frontend/src/modules/marketing/CarShowcase.tsx`.

## Driver's License submitted placement — 2026-12-09

The verification detail card reuses its existing responsive definition-list grid.
The second desktop row is now Address, DL Codes, Submitted, with one column per
field. Submitted no longer occupies a separate row above the license fields;
other document types and review metadata keep their existing presentation. Small
screens retain one stacked column and long addresses wrap within their column.
The change is display-only in
`web-frontend/src/modules/management/verification/VerificationModule.tsx`; there
are no form, validation, service or Laravel contract changes.

Verification: lint completed with its existing unused `FileCheck` warning;
TypeScript, production build and `git diff --check` passed. Browser checks of
the exact rendered field grid with sample data confirmed aligned three-column
rows at 1280 and 768 px, a single column at 390 px, and no horizontal overflow.
The full authenticated page redirected to sign-in, so its complete dialog was
not visually checked in this session. No customer data was used in the sample.

## Drive Away heading — 2026-12-09

At the user's request, the fifth public booking-guide card now supplies
`["Drive Away"]` through its existing `titleLines` renderer in
`web-frontend/src/lib/site-content.ts`, removing the explicit two-line split.
The other card headings and descriptions are unchanged. Browser checks of the
actual landing page confirmed one text line without heading overflow at 390 px
and 1280 px. Web TypeScript and production build passed; lint completed with its
existing unused `FileCheck` warning. No form or API contract changed.

## Mobile hero action row — 2026-12-09

The public landing hero's existing Rent Now and View Fleet controls now share
one equal-width two-column row below `sm`, matching their existing side-by-side
desktop treatment. `LandingPage.tsx` reuses the marketing section's grid pattern
and the existing Button/RentNowButton styles, spacing, 48 px minimum height,
focus states and actions. Browser checks of the actual page passed at 320,
390 and 1280 px with both buttons on the same row and no horizontal overflow;
Rent Now still opens its app-download dialog and View Fleet targets `#showcase`.
Web TypeScript, production build and diff checks passed; lint completed with the
existing unused `FileCheck` warning. No forms, schemas or API contracts changed.

## Mobile menu collapse handle — 2026-12-09

`SiteHeader.tsx` now places a centered 40 × 4 px solid handle below Login in the
expanded mobile navigation, reusing the rounded line treatment in the marketing
phone illustration and semantic colors. Its 44 px button target collapses the
menu on tap or keyboard activation and returns focus to the menu toggle. The
existing links and top close button remain available; no swipe gesture is claimed.
Browser checks confirmed placement, no horizontal overflow and usable collapse
at 320/390 px, keyboard focus restoration, and no handle on desktop. Web lint
completed with the existing unused `FileCheck` warning; TypeScript, production
build and diff checks passed. This is a navigation-only change with no forms or
API contracts affected.

## Management heading actions — 2026-12-09

The shared `ManagementPageHeading` now owns a title/action row followed by a
full-width justified description. Dashboard, Fleet Monitoring, Personnel,
Geofence Library, Reports and Analytics, Vehicles and Maintenance pass their
existing page actions through this slot, rather than placing buttons after a
combined title/description block. Pages without header actions inherit only
the description alignment. Embedded Vehicle Maintenance reuses the compact
heading size. Data, loading/error content, authorization and callbacks remain
with their existing modules; no Laravel, Zod, form or service contract changed.

The current phone pattern puts every authorized header action in one compact
three-dot menu through `ManagementPageActions`. Its visible 28 × 28 px outline
trigger fits within the 32 px main title or 28 px compact title; an expanded
44 px hit area preserves touch access without reserving extra layout space.
The justified description retains its 4 px gap beneath the title. Existing
labeled buttons remain visible from `sm` upward. The component reuses existing
Button and Radix/shadcn dropdown primitives, including disabled menu items.

Browser checks of the actual shared components in a temporary sample-only page
confirmed no additional header height at 320/390 px, matching no-action baselines,
and no horizontal overflow at 320, 390, 768 and 1280 px. Sample Refresh callbacks,
pointer/keyboard dialog opening and disabled items were checked. Desktop exposes
the original labeled actions. A source comparison verified all seven modules'
callbacks and disabled conditions were preserved. The fixture was removed before
production build. Authenticated module pages required sign-in, so full data-backed
module flows remain a manual check; no real record was created or changed.

Verification: web TypeScript, production build and `git diff --check` passed.
Lint completed with the pre-existing unused `FileCheck` warning; the unused
Vehicle Button import introduced by the header migration was removed.

## Phone table search and filter rows — 2026-12-09

`src/components/common/tables/TableToolbar.tsx` now provides the shared layout
for table searches and filters. Below `sm`, search takes the complete first row;
filter/status controls and optional Clear actions share one fitted row below it.
The revised phone layout divides available width equally, removes horizontal
scrolling and wraps complete selected labels; controls grow vertically as needed.
Single filters fill their row. From `sm` upward, slot wrappers use `contents` to
retain the existing inline/wrapping control widths. Fleet keeps its bounded
search-plus-two-filter card arrangement; Reports fits date and period alongside
each other, with previous/next controls beneath the date on phones.

The shared source is used by Bookings/Booking History, Vehicles, Personnel,
AdminsPanel, Self-Drive Verification, Maintenance's three tabs, Activity Log,
Geofence Library, Driving Analysis, Research recordings, Fleet Monitoring and
Reports. The existing search-only Admin table remains full-width. The web agent
guide records the new shared toolbar pattern. SearchInput, FilterSelect, table
records, authorization, paging, services and request validation are unchanged;
this change does not introduce any Laravel/Zod or form contract differences.

Verification: an AST comparison across the 12 affected modules confirmed all
35 SearchInput/FilterSelect/DatePicker value, callback, options, disabled and
other non-layout attributes are unchanged. Browser checks of actual shared
components with sample data passed at 320, 390, 768 and 1280 px: full-width phone
searches, filters below search on one row, readable default values, no page
horizontal overflow, and retained desktop alignment. Filter selection, search,
Clear and disabled controls worked, including keyboard activation of Clear.
The fitted revision keeps all filters visible and its dropdowns within the viewport. A focused Reports check confirmed
the phone date text fits. Temporary preview routes were removed before the final
production build. Authenticated data-backed module pages still require manual
review; no actual account, booking or research data was changed.

Web TypeScript, production build and `git diff --check` passed. Lint completed
with the existing unused `FileCheck` warning.

## Balanced KPI rows — 2026-12-09

All 12 modules rendering `KpiCard` now use the shared
`src/components/common/data-display/KpiGrid.tsx`. The grid counts rendered cards,
including conditional Dashboard revenue cards and data-driven Reports metrics.
On phones, even totals use two columns, three cards occupy one three-column row,
and five cards occupy a three-card first row plus two equal cards filling the
second row. Below `xl`, the five-card arrangement uses six grid tracks with
2-track/3-track spans, avoiding a lone final card. Larger standard groups use
one row of 2/3/4/5 columns as applicable; Reports retains its existing wide-screen
auto-fit layout. Existing labels, values, icons, order and permission rules are
unchanged.

The scan found Booking History's five-card 2+2+1 pattern; Verification and
Geofence Library's three-card 2+1 pattern; the permission-dependent three-card
Dashboard state; Technical Dashboard's single phone column; Research native
recording review's single phone column; and Reports' count-independent layouts
(including five-card Booking Activity and two/three-card Fleet metrics). Personnel,
Maintenance, Driving Analysis, rental maneuver metrics and legacy recording
review now share the same rule for their existing four-card groups. The web
agent guide records KpiGrid as the canonical group renderer.

Three-across groups below `sm` use the existing card surface, fonts and colors
with 12 px content padding and the existing icon above the text. Even groups
retain their existing content treatment. Grid rows use equal heights, and long
values/labels wrap rather than being removed or truncated. No Laravel, service,
validation, form, data aggregation or authorization contract changed.

Verification: browser checks of the actual shared components with sample data
at 320 and 390 px confirmed row counts of 2; 3; 2+2; 3+2; and 2+2+2 for totals
2/3/4/5/6, with no clipped text or page overflow. The five-card second row fills
the row with equal-width cards. Checks at 768 and 1280 px confirmed responsive
spans, standard desktop icon placement and no page overflow. An AST comparison
of all 12 card renderers confirmed their data props are unchanged. Temporary
preview routes were removed before production build. Full authenticated module
flows remain a manual check; no actual account or rental data was changed.

Web TypeScript, production build and `git diff --check` passed. Lint completed
with the existing unused `FileCheck` warning.


## Fitted mobile filters without scrolling — 2026-12-09

The operator requested that every table filter remain visible together. The
shared TableToolbar now distributes phone filter controls equally across the
available row, with no overflow scrolling or minimum intrinsic filter widths.
Its scoped `TableToolbar.module.css` wraps complete labels, allows controls to
grow vertically, uses the existing 14 px control text size and preserves a 44 px
minimum height. Clear stays in the same row. Fleet's Tracking/Type prefixes are
marked by FilterSelect and placed above their selected values within each fitted
control. Larger-screen controls retain their existing appearance and layout.

Reports fits its date and period controls side by side and places previous/next
period buttons below the date on phones; its desktop arrangement is retained.
Search remains full-width above the filter row. The shared source applies to
all 12 migrated table modules, including Bookings and History. Form controls
outside TableToolbar are unaffected by the fitted-label styling. The active web
agent guide now requires fitted rows rather than horizontal scrolling.

Verification: browser checks of actual shared controls with sample data at 320
and 390 px confirmed all filters remain within their row, aligned horizontally,
without internal or page horizontal overflow and without clipped selected text.
Long selections, prefixed filters, Clear, disabled states and Reports controls
were included. Dropdown selection and keyboard Clear worked, and the options
popup remained within the viewport at a readable width. Checks at 768/1280 px
confirmed no page overflow and standard larger-screen control styling. The 35
search/filter/date control contracts remain unchanged in an AST comparison.
The temporary preview was removed before production build; authenticated module
flows remain a manual check. No real customer or rental data was changed.

Web TypeScript, production build and `git diff --check` passed. Lint completed
with the existing unused `FileCheck` warning.
