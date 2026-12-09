# Mobile booking form follow-up

### Calendar, booking lock, and review controls — 2026-11-16

The Android booking form fetches current vehicle availability before opening
either date picker and before Review Booking. `BookingForm.tsx` rejects a
range that crosses a blocked day and shows a retry message if availability
cannot be checked. `DateWithLabel.tsx` retains the existing date display format.
The mobile vehicle resource projects stored booking timestamps to inclusive
Manila date keys. Confirmed bookings and existing payment-in-progress holds
block the displayed days. An ongoing rental blocks its scheduled days and keeps
today blocked when overdue. Mark Returned releases that rental's date range
for other customers, subject to other reservations, maintenance and remaining
pickup times. The calendar skips past days and skips today after its final
pickup time, and the time picker only accepts a future pickup.

The public and authenticated mobile list and detail routes include rented cars.
`Vehicle.php` and `VehicleResource.php` expose blocked days and `canReserve` so
another customer can open the calendar and reserve a later slot. An editable
Rented status without a matching ongoing booking still requires staff to resolve
the vehicle's status before it can be reserved. `VehicleAvailabilityService.php`
checks ongoing rental days as well as exact booking intervals and maintenance at
reservation and PayPal capture. Staff release continues to require return of the
previous rental. Authenticated `/api/mobile/customer/vehicles` returns the
account-scoped `hasOpenCustomerBooking` flag. `use-vehicles.ts` scopes its cache by
account and refreshes Browse on focus. The renter's account stays locked through
Returned until customer settlement and staff completion.

`TermsSignatureModal.tsx` enables Sign when the terms reach the bottom, including
when all terms fit in the viewport. Profile setup step 3 shows its missing-choice
message as a toast. Payment shows Full Payment alone when the existing two-day
down-payment lead rule makes the option unavailable.

Calendar regression checks passed 78 backend tests, including overdue rental
blocking, a mocked PayPal reservation of a later slot, and same-day reopening
after return. Scoped Pint, mobile lint, TypeScript, 12 pickup-time tests and
the Android export passed. A local Android emulator verified that a rented car
appears in Customer Browse, its reserved and past dates are disabled, and a
later date can be selected in the existing display format. The same-day return
case was verified at the API boundary. The 16 focused handover interval cases
passed when run in isolation. The full backend run reported failures in shared
test storage while another backend test command was running. The serial rerun
was interrupted. The full mobile suite passed 375 of 376 tests with the existing
bundled-image count mismatch. Full Pint found an existing invitation-migration
formatting issue.

Physical Android verification used a separate debug APK built from the Android
Studio project on a Redmi Note 8 Pro running Android 11. A test customer saw the
rented vehicle in Browse, found Nov 16–17 blocked, and selected Nov 18. After the
local Laravel fixture was marked Returned, the customer reopened the calendar,
selected Nov 16 and Nov 17, and applied a future same-day pickup time. Nov 15
and elapsed pickup options stayed disabled. An API check confirmed that the
original renter still had a booking lock. The test used local fixture data and
stopped at Booking Details.

Earlier verification passed all 1,424 backend tests, including a two-customer vehicle
catalog regression, scoped Pint, mobile lint and TypeScript, and the Android
bundle export. Android emulator fixtures verified Sign, the missing-choice
toast, both disabled calendar dates and the selected date format. The full
mobile test run passed 353 of 354 tests with the existing bundled vehicle-image
mapping assertion failing. Live two-account Android checkout was not exercised.

Vehicle summary specs — 2026-11-16: `VehicleSummaryContent` in
`mobile-frontend/components/browse/BrowseComponents.tsx` sizes color, seats,
transmission and fuel by their content and distributes any spare width across
the four cells. Values stay on one line and the row scrolls horizontally when
the full values exceed the card width. Booking creation, checkout, payment and
booking details reuse this layout. An Android emulator fixture confirmed that
Black, 6 seater, Automatic and Gas fit in one row in a 292 dp card and that
scrolling reveals longer custom values. Larger system font sizes remain untested.

Document submission — 2026-11-16: `ProfileDocumentVerificationForm.tsx` in
`mobile-frontend/forms/profile/` removes the introductory paragraph and review
notice card. The header badge shows review status, rejected submissions display
the reviewer's reason inline when available, and editable Proof of Address
shows its requirements under the front image field. The Android emulator
fixture confirmed the pending badge, both image preview actions and the locked
form. Mobile lint, TypeScript, Android bundle export and `git diff --check`
passed for both changes. Emulator checks used sample data and no live submission.

Booking details action width — 2026-11-15: `screens/bookings/BookingDetailsScreen.tsx`
places Edit dates and pay in a full-width row with a flexing button so the action
fills the available content width while retaining screen gutters and tablet
width limits. Eligibility and navigation are unchanged. Mobile lint, TypeScript
and `git diff --check` passed; physical layout verification remains pending
because no Android device is connected.

Authentication header follow-up — 2026-11-11: shared `AuthScreenFrame.tsx`
places the back arrow, logo and JamJade name on one aligned row for login,
registration and email verification. A follow-up restores a thin divider
below that row. Existing
screen headings, descriptions and forms remain below it.

## Review corrections — 2026-11-11

The booking tab now uses two equal-width compact buttons on one row, following
the user's follow-up. Buttons retain a 44 px minimum touch height and shared
control styles. The status action source removes
unimplemented Contact Admin and Leave Feedback actions. Booking details,
eligible telematics, a payable balance and Book Again remain contextual.
`components/bookings/BookingCard.tsx` and `booking-actions.ts` own these changes.

`VehicleSummaryContent` in `components/browse/BrowseComponents.tsx` is shared
by booking creation and `BookingDetailsContent.tsx`, so image sizing, specs,
title and daily price no longer use separate designs. Profile card header
content uses a shared 32 px minimum row, 8 px below the heading and 4 px above
the body, removing accumulated header spacing. Plain 16 px action icons use
32 px controls with 6 px hit slop to retain 44 px effective touch targets.
Document-row icons follow the other plain profile-row icons. The Full details
telematics header allows complete rental dates to wrap beside the car image.

`components/common/DateWithLabel.tsx` now uses explicit seven-cell week rows,
matching the corrected birthdate picker. The booking-form active-booking guard
now routes to Bookings rather than the age-restriction screen.
No extra test suite was run, following the user's manual-review preference.
The ARM64 standalone release build passed and `adb install -r` installed it
successfully on the connected Redmi with app data retained.
Actual photo-background removal for every gallery photo and an explicit
document view/edit mode are not established by these presentation corrections.

Document-page follow-up: Self-drive document rows no longer show chevrons.
Document image cards offer a larger view even when review locks editing.
The document page has back navigation, document title and status on one row,
with no centered Document Verification title. Verified pages omit the large
heading, upload description, approval notice and disabled submit footer.
Pending documents retain their backend replacement lock. Verified documents now
offer Edit & resubmit with fresh images and return to pending review on submission;
see [customer document editing](user-roles-and-access.md#customer-account-information).
Document URLs are normalized through the active backend origin in the service
mapping, matching profile photos. Unedited forms rehydrate after profile reads;
dirty forms retain user edits. Previews contain the whole image and show a retry
action on failure. Local document references all existed (14/14), and a sampled
image returned HTTP 200/image/jpeg through both local backend and web proxy.
A live configured-tunnel probe was blocked by automatic approval review because
it would send a stored document path to that endpoint; remote image loading is
therefore not verified by those local results.
The ARM64 release rebuild passed and the update installed successfully on the
Redmi without clearing app data.

Requested on 2026-10-16. Fix and verify the delivery-map crash first; retain the following UI and behavior instructions for the subsequent refactor.

## Requested changes

- Compact the Rental Schedule card. Render field errors in normal layout flow only when an error exists; do not reserve blank height for a possible error.
- Scan all mobile forms for the same reserved-error-space behavior and apply the same pattern, including the Custom location address field. Keep useful field guidance and accessible touch targets.
- Remove the introductory description beneath Delivery & Trip Details.
- In the JamJade Garage location card, add a link opening the actual JamJade garage in Google Maps, following the existing delivery-point link interaction. Resolve the confirmed garage address/point from authoritative configuration; do not invent or hardcode a different location.
- When a previous delivery request expires, clear the active quote, stale location/route selection, and related validation errors so the customer can begin a fresh request. Preserve server quote validity, route confirmation, ownership, availability, and payment rules.
- Check interrupted searches, address resolution, pin confirmation, route previews, route selection, approval refresh, and expiry. Show useful errors and allow retry without retaining stale responses.

## Inspection notes

- `mobile-frontend/components/common/DateWithLabel.tsx` and `TimePickerWithLabel.tsx` use conditional bottom margins and absolutely positioned messages. Replace these with conditional message rows in normal flow.
- `mobile-frontend/components/common/LocationSearchWithLabel.tsx` has a bottom margin and an always-rendered helper wrapper; review these alongside the parent card gap. Guard against stale search/resolve results.
- Both emergency-contact forms also position relationship guidance/errors absolutely; include these in the shared spacing review.
- Updated 2026-10-17: `DeliveryRouteForm` keeps the current pin and Note when a price expires and offers Reconfirm Location. Address/schedule changes and stale-response handling remain scoped to the current form.
- Updated 2026-10-17: saved delivery requests and quote restoration have been removed. The booking form ignores old quote-restoration parameters; historical delivery notifications open a fresh form.

## Delivery crash investigation

On the connected Android phone, Places autocomplete succeeded. Selecting the public destination then mounted the Google Maps view and produced `IllegalStateException: API key not found`.

The current local Expo configuration and generated Android manifest contain the configured SDK key. The installed development client predates that native configuration. A local Android debug build completed with Maps metadata, but Android rejected its installation because its signing certificate differs from the installed app. Do not uninstall the user's app or clear its data to work around that mismatch without explicit authorization. Prefer an update signed by the existing Expo project certificate.

JavaScript reloads cannot add missing native Maps metadata. Physical iOS map behavior requires a separate check.

## Crash fix and verification — 2026-10-16

The existing restricted Android/iOS SDK keys were configured as Sensitive values in the project's EAS development environment. `mobile-frontend/eas.json` now selects that environment explicitly, and the mobile README explains native Maps setup and certificate-preserving updates.

A development APK built successfully through EAS using the existing project certificate. Before installation, its Android Maps key was verified against the configured key without displaying the value, and its certificate was verified against the installed app. The signed update installed successfully on the connected Redmi Note 8 Pro without uninstalling or clearing app data.

Physical Android checks passed for Places autocomplete, address resolution, Google map tiles and marker, point confirmation, route preview, toll-free route selection, and navigation to Review Booking. The public Tanza Municipal Hall test returned a 4.94 km / approximately 13 minute route with PHP 249 delivery and zero toll. The test stopped at Review Booking: no rental booking, signature, payment, or staff toll-review request was submitted. A short-lived delivery quote was issued by the normal route-selection flow.

Mobile lint, TypeScript, Expo dependency compatibility, all 18 Expo Doctor checks, and `git diff --check` passed. The local Android build also passed; its different debug certificate was the reason to use EAS for the phone update. iOS was not physically tested. The UI and expiry refactor checklist above remains pending as requested.

### Browse tab refresh spacing — 2026-12-09

The customer catalog automatically refreshes on focus. Its pull-to-refresh
indicator now uses a separate state activated only by a pull gesture, preventing
background refresh from programmatically revealing the iOS refresh control and
shifting content. Safe-area padding and positive scroll positions are preserved.
See `mobile-frontend/screens/browse/VehicleCatalogScreen.tsx`. Mobile lint and
TypeScript passed; physical tab switching and manual refresh remain to be checked.
