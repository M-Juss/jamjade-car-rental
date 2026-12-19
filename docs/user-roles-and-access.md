# User roles and access: Staff and Driver

## Hosted demo Customer cleanup — 2026-11-19

An authorized, user-executed Tinker cleanup permanently removed six Customer
accounts and four terminal bookings, including two paid completed bookings and
two unpaid cancelled bookings. It removed their exclusive profiles, documents,
contacts, notices, payment records, booking evidence, two driving reports and
rental motion data. The user approved preserving four inspection snapshots used
by later condition history, all eight signature records/files and related
inspection activity. Account/booking links were cleared while historical signer
names and the inspection chain were retained.

The scoped database rows and readable files were encrypted and read-back
verified under `backend/storage/app/private/maintenance-backups/` before a
successful transactional rollback rehearsal and committed deletion. The first
attempt rolled back when its ownership guard encountered two assigned-Driver
motion sessions. The revised scope checked their exact session identities,
stopped status, trip, booking and Driver assignment before including them.
The Driver account remained outside the deletion scope.

Initial file cleanup removed six exclusive files and reported three failures
and two missing files. A privileged, project-scoped read showed those two private
files were present. Their bytes were encrypted into a separately verified
supplemental backup before the remaining five files were removed. Both file
passes checked current references, project storage boundaries and hashes.
User-supplied final verification reported zero target accounts, bookings and
exclusive files, with verified original/supplemental backups, preserved database
history and all eight shared signature hashes.

Disposable SQLite and Tinker checks covered deletion, assigned-Driver session
scope, changed payments/motion status, new bookings, unexpected dependencies,
shared files, missing files and rehearsal rollback. Follow-up checks covered
newly visible files, supplemental encryption, preserved history, changed bytes,
missing signatures, shared references and retries. Hosted commands were executed
by the user. Relevant existing contracts are `User`, `Booking`,
`DriveMonitoringSession`, `VehicleInspection`, `VehicleInspectionSignature`,
`CustomerDocumentFile` and Laravel's current foreign keys.

## Hosted demo Customer cleanup — 2026-11-17

An authorized, user-executed Tinker cleanup permanently removed one Customer and
two unpaid terminal bookings, one cancelled and one rejected. Both PayPal
attempts were abandoned. The scoped cleanup included the profile, emergency
contact, document and two file records, privacy acceptance, notices, booking
events/terms/cancellation, delivery quote, activity and role membership. The
inspection audit found zero linked snapshots or current-condition dependencies.

The script verified an encrypted backup of scoped raw rows and existing file
bytes under `backend/storage/app/private/maintenance-backups/` before committing.
User-supplied hosted verification reported zero target accounts, bookings and
remaining backed-up database rows, with successful backup decryption. Two files
remained. A follow-up command checks project-local public storage, backup hashes
and other file references before removal; the user confirmed its expected result
of two files deleted and zero remaining. Tinker output paging failed after the
database operation, so subsequent checks use compact JSON output.

The maintenance script passed disposable SQLite checks for success, unexpected
references, shared files, changed payment evidence and missing files, including
execution through Tinker. Hosted commands were run by the user; the agent could
not access Terminal. Relevant existing contracts are `User`, `Booking`,
`CustomerDocumentFile`, `Payment`, `DeliveryQuote` and the current foreign keys.

## Hosted demo Customer cleanup — 2026-11-15

An explicitly authorized, one-time cleanup permanently removed one Customer
account and its two paid terminal bookings (one cancelled, one completed with a
saved driving grade). The cleanup included profile/contact/verification records,
payments and document records, notices, role membership and the linked rental
motion session, batches, events and coverage intervals. All commands ran within
the hosted JamJade project; no other site, system service or global setting changed.
The scoped database rows and existing files were encrypted and read-back verified
under `backend/storage/app/private/maintenance-backups/` before a rollback rehearsal
and committed deletion. Eleven referenced files were already absent; the backup
contains their database references and the two existing files, not reconstructed
copies of missing originals. No external payment-provider operation occurred.

The user specifically approved preserving two inspection snapshots used by later
vehicle-condition history, their checklist/marker rows, four signature records,
and inspection activity. Existing account/booking foreign keys cleared those
links; historical signer names and the two existing signature files remain.
Vehicle condition, other accounts/bookings/grades and the 281-recording/257-run RC
research inventory passed unchanged checks. Fresh verification found zero target
accounts/bookings, foreign-key links, tokens, role/permission memberships, sessions
or email-bound recovery/registration records. Ten graded reports remained afterward.
This is exceptional hosted data maintenance, not a new application account-delete
feature or a change to normal account retention. Relevant source contracts are
`User`, `Booking`, `CustomerDocument`, `RentalDrivingAnalysisService` and the
inspection foreign keys. Operational database/private-storage checks were used;
application source behavior did not change.

## Scope

This guide defines the implemented Staff/Driver separation and Personnel. Owner, Admin and Staff have separate fixed responsibilities. Owner uses `/owner` for business work, technical Admin uses `/admin` for research and monitoring, and Staff uses `/staff`. The three portals reuse the existing management shell with separate route and API namespaces. Owner-only accounts no longer need Admin membership. The current matrix is recorded below; earlier dated access descriptions are historical.

Accounts remain in `users`, with role membership in the existing Spatie tables. Staff and Driver are fixed, separate roles; neither role name nor its module permissions can be edited through Personnel. Customers continue using their existing mobile workflows.

## Separate management portal namespaces — 2026-12-19

Implemented routes now match the effective management role:

| Effective role | Website landing | Backend namespace |
| --- | --- | --- |
| Owner | `/owner` | `/api/management/owner/*` |
| Technical Admin | `/admin/fleet` | `/api/management/admin/*` |
| Staff | `/staff` | `/api/management/staff/*` |

The single `/login` screen uses `POST /api/management/auth/login`,
`GET /api/management/auth/me`, and `POST /api/management/auth/logout`. These retain
Laravel's stateful web session, CSRF, active-account checks and shared account-login
limits. The authenticated roles select the destination and service prefix; the
browser URL does not select API authority. Existing Customer/Driver and mobile
research bearer-token endpoints are unchanged.

`EnsureManagementPortal` requires an exact match with `ManagementAccess::role`
before the existing permission/policy/Form Request checks. Owner takes precedence
over retained Admin/Staff membership; Driver membership still excludes management
access. Wrong-role requests to registered endpoints return 403. Admin business
endpoints and the old `/admin/login`, `/admin/me`, `/admin/logout` are retired
without aliases; absent routes return 404. Owner/Staff research routes are absent.
A browser visit to an existing page in another portal redirects to the account's
own allowed landing; accounts without an allowed module return to sign-in.

`backend/routes/management/{monitoring,business,owner,research}.php` register
shared monitoring for all three roles, business workflows for Owner/Staff,
Owner account management, and Admin research respectively. They reuse the
existing `Web/Admin` controllers and domain services. No duplicate workflow,
new identity table, data migration or record rewrite is required. Permission
ceilings, protected Staff financial writes, research ownership, limited analysis
responses and business validation remain unchanged. Route-dependent validation
and Resource conditions now recognize the owning prefixes. `LoginRequest` and
web `loginSchema` retain their email/password limits and normalization;
`BookingStatusRequest` and `bookingDecisionSchema` retain required trimmed reasons
for rejection. `ReportAnalyticsRequest` preserves its CSV-only `export_scope`
and analytics-only `range` rules under Owner/Staff route names. No form field,
payload mapping, client restriction or request/response DTO was added.

Next.js `src/app/owner/` composes the existing business modules. Shared shell
registry/guard/navigation support all three portals. Domain services use
`src/services/management/portal.ts`, initialized by successful login/session reads
and cleared on rejected session reads/logout. Concurrent page/session refreshes
retain the current prefix until the session resolves. Research remains under
Admin; Owner profile requests use `/owner/owner-profile/*`. Next.js header-sensitive
rewrites preserve page/API collisions, including report downloads, and Laravel
CORS/throttling/audit paths include the new namespaces. Fleet counts and private
channel authorization remain available to each authorized role.

Deploy backend routes/middleware/configuration and the rebuilt website together;
clear deployment route/config caches and rebuild route caches. Existing sessions
can use the neutral session lookup. Old business-page bookmarks must use `/owner`.
Mobile clients do not require a rebuild for this namespace change.

Verification: the full backend suite passed 1,829 tests / 14,432 assertions with
`TEST_TOKEN=jamjade_portal_20261219 COMPOSER_PROCESS_TIMEOUT=0 composer test`.
The token isolates Laravel fake disks from concurrent tests in the shared checkout.
Web lint, TypeScript and the production build passed for the route separation.
All 37 focused web service/navigation/guard checks passed.

Verification follow-up — 2026-12-19: the complete Node suite now passes all
220 tests. The eight AnnotationForm failures came from an outdated renderer
harness: missing table/dialog dependencies and assertions for retired card
markup. `AnnotationForm.test.mjs` now loads the actual table/card primitives and
checks labeled Start/End/Movement cells while preserving field-array timing,
ordering, removal, reset and directional-swerve assertions. Production form logic,
schemas, annotations and requests are unchanged. Web lint and `git diff --check`
pass. Full Pint now passes after whitespace-only formatting of
`2026_11_11_210000_add_owner_and_admin_invitations.php`; PHP lint and a comparison
of non-whitespace PHP tokens confirm no migration behavior changed. The migration
was not reapplied to an existing database.

Signed-in browser checks passed against an isolated local SQLite database and
temporary Owner/Admin/Staff accounts: Owner dashboard and Bookings under `/owner`,
Admin Fleet Monitoring and research navigation under `/admin`, Staff dashboard
and read-only Driver directory under `/staff`, wrong-portal redirects, session
persistence across direct navigation, logout and protected-page rejection after
logout. The test environment used the existing cookie/CSRF flow through Next.js
proxy routes. Temporary accounts, files and servers are removed after checking;
existing development data/accounts are untouched. No real payment, email,
location collection or personnel mutation was performed. Populated business
flows and hosted rollout remain separate acceptance work.

Earlier HTTP checks against the rebuilt production server and refreshed
development server confirmed neutral auth and all three API prefixes reach
Laravel, and retired Admin business/auth routes return 404.
Earlier dated sections retain historical endpoint names; this section defines
the active route contract.

## Technical Admin dashboard removal — 2026-12-18

The technical Admin dashboard is removed. Admin sign-in and access to the shared
`/admin` root now lead to `/admin/fleet` (Fleet Monitoring). If that permission is
unavailable, the existing module registry chooses another authorized module;
accounts with no authorized module return to sign-in rather than looping through
the removed dashboard. Owner precedence remains intact for retained mixed
Owner/Admin membership. Owner and Staff keep their existing dashboards.

The sidebar and route guard both reuse `managementModulesForPortal` with the
current role list, excluding Dashboard for technical Admins even when an older
permission response still contains `view dashboard`. `getDashboardPathForUser`
selects the same role-aware landing route for sign-in and cross-portal redirects.
The `/admin` page composes only the existing business dashboard, which the guard
allows for Owners and denies for technical Admins.

Laravel's `management_permissions.php` ceiling excludes `view dashboard` for Admin.
`ManagementAccess` therefore denies stale role/direct grants and omits the ability
from the effective authenticated-user permissions. The unused
`/admin/technical-dashboard` endpoint, controller, web component and dedicated
service were removed. The retired endpoint returns 404; the business dashboard
endpoint remains Owner/Staff-only. No research records, counts in other modules,
personnel data or ordinary mobile contracts were removed. No database migration,
new dependency or phone rebuild is required; deploy backend configuration/routes
and the rebuilt web application together, clearing the existing deployment caches.

Sources: `backend/config/management_permissions.php`, `backend/routes/web.php`,
`ManagementRoleSeparationTest`, web `module-registry.ts`, `auth.service.ts`,
`ManagementSidebarNav`, `ManagementAccessGuard`, and `src/app/admin/page.tsx`.
The implementation reuses the existing sidebar/module registry, permission-filtered
access guard and landing helper; no new visual or navigation pattern was added.

Verification: the complete backend suite passed 1,816 tests / 14,422 assertions;
22 focused backend tests / 135 assertions and five navigation/auth regression
tests also passed. Web lint completed with one existing unused `FileCheck` warning
in Verification; TypeScript and the production build passed. Scoped PHP formatting
and `git diff --check` passed. Full Pint still flags the pre-existing
`2026_11_11_210000_add_owner_and_admin_invitations.php` style issue. Tests cover
retired endpoint reads, stale role/direct grants, effective permissions, login and
fallback navigation, Owner precedence and preserved Owner/Staff dashboards.
Interactive browser acceptance and hosted deployment have not been performed.

## Owner, technical Admin and Staff separation — 2026-11-23

`config/management_permissions.php` defines fixed role permission ceilings. Owner has business authority; Admin has research and monitoring authority; Staff has rental operations plus explicitly permitted Owner-verified financial edits. `ManagementAccess` runs before the Spatie permission check so stale or direct grants cannot bypass a role boundary. `UserResource.permissions` returns only effective permissions. Existing cookie/CSRF web authentication and Customer/Driver bearer-token contracts remain separate.

| Area | Owner | Technical Admin | Staff |
| --- | --- | --- | --- |
| Dashboard | Business and financial overview | Removed; opens Fleet Monitoring | Daily rental operations, without aggregate revenue/balances |
| Bookings / History / document verification | Business management | Denied | Operational actions; established state locks remain |
| Vehicles | Create, edit, delete, catalogs and condition | Denied | Edit existing vehicles/condition; rate changes require Owner code; cannot create/delete/configure |
| Maintenance | Plans, scheduling and work records | Denied | Schedule and update work records; cannot change plan definitions |
| Fleet Monitoring / Driving Analysis | View | View technical records | View |
| Geofence Library | Read/write default/custom zones | Read only | Read only |
| Reports | All sections and exports; feedback curation | Denied | Booking outcomes and telematics only, including their CSV exports |
| Fee Pricing / refunds / charge corrections | Direct authorized writes | Denied | Authorized writes require Owner email verification |
| Personnel | Manage Admin, Staff and Driver accounts | Denied | Driver directory only; no credential/status/photo/lifecycle writes |
| Data Collection / Model Explorer | Denied | Shared web recording review; account-bound mobile collection and owned model versions | Denied |
| Activity Log | Business actions and Owner-verification audit | Own research upload/sign-in records | Denied |

The Drive Monitoring research route retains its existing restricted API and remains hidden from the sidebar. Technical views do not imply service uptime checks, model training, or validated physical sensor behavior. Driving Analysis uses a dedicated limited booking Resource and read endpoint; financial totals, documents, internal notes, inspections, customer email and phone are absent. Fleet Monitoring is the exception: every role with `view fleet tracker`, including technical Admins, sees the operator's email and phone and the booking customer's emergency contacts on the rental detail card so they can reach the renter during a monitoring incident (changed 2026-12-18; source `FleetRentalResource`).

The migration `2026_11_23_000001_separate_management_role_permissions.php` snapshots previous role permission names and Owner+Admin membership rows, synchronizes the three fixed roles, and removes Admin membership from existing Owners. It does not move or delete research recordings or other account data. Historical research remains owned by its original account; it is not automatically shared with another Admin. Rollback restores the captured permissions/memberships. New seeded Owners have Owner membership only. Owner precedence also prevents accidental retained dual membership from exposing research through the web portal.

### Staff verification flow

Staff saves an ordinary operational edit immediately. For a protected rate, fee, refund, ordinary charge correction/deletion or manual/adjusted late-charge action, the same validated write first requests a code emailed to the active Owner. Staff enters that code directly; there is no Admin approval queue or saved pending-change record. The live record is unchanged until the exact write and code consumption commit together. The email identifies the requester and current/proposed values. The Owner's own authorized actions do not need an emailed code.

Reuse `OwnerVerificationService`: hashed single-use six-digit codes, 15-minute expiry, 60-second resend delay, five failed guesses, requester/action/payload/current-state binding, owner-email change invalidation, and existing issuance/verification rate limits. Missing/multiple Owners or email-delivery failure prevent the protected save. Verification cannot bypass finalized inspections, assignment locks, paid charge locks or accepted booking-price snapshots. `owner_verified_change` records requester, Owner, challenge ID, action and target; the code itself is never audited.

Sources: `ManagementAccess`, `ManagementRoleService`, `RoleAndPermissionSeeder`, management web routes and Form Requests, `DrivingAnalysisBookingResource`, `TechnicalActivityService`, technical dashboard controller, web module registry/access guard and existing shared verification dialog. Deploy the migration before serving the updated clients. Verification on 2026-11-23: the full backend suite passed **1,521 tests / 9,793 assertions**, including the role/permission boundaries, standalone Owner login, protected Staff writes and failure paths, account-bound technical reads, existing research token scopes, Driver workflow, and migration up/down restoration. Scoped PHP formatting passed. Web lint, TypeScript, production build and four focused navigation/auth tests passed. The broader Node suite passed 173/181 tests; its eight unchanged AnnotationForm harness failures lack the ManagementTable dependency. Full Pint still reports the existing unrelated `2026_11_11_210000_add_owner_and_admin_invitations.php` formatting issue. `git diff --check` passed. Tests used isolated SQLite and fake email; live Owner-code delivery, physical Android and interactive browser acceptance were not exercised. No runtime/hosted role migration or real email dispatch was performed by these checks.

The existing `ManagementPageHeading`, dashboard `KpiCard`, management sidebar, Personnel table, read-only personnel form and shared Owner-verification dialog are the UI precedents. Existing personnel and pricing schemas remain aligned with their Form Requests; role-dependent permissions remain Laravel authorization rather than client validation. The new Staff fee-pricing route composes the existing form. No new frontend package or native configuration was introduced.

## Access responsibilities

Admin RC Research: an existing active Admin uses normal mobile sign-in when
Laravel's `rc_demo` profile is enabled in local/testing or an explicitly opted-in hosted demo. The implemented destination
has Data / Collect / Logout and explicit local native v2 recording. Its
eight-hour research-only bearer token cannot access ordinary mobile features;
web session authentication remains separate. Hosted access additionally requires
`TELEMATICS_HOSTED_RC_DEMO=true`; see the [hosted RC boundary](telematics-master-plan.md#hosted-rc-demo-deployment--2026-11-12).
The Admin website now has separate read-only, owner-scoped
recording list/sample endpoints under `/admin/rc-research/trials`, using its normal
web session and the same active RC-mode restriction. These do not authorize web
cookies on mobile research routes or mobile tokens on web routes. See
[the central access contract](telematics-master-plan.md#existing-rc-research-v1).

| Function | Staff | Driver |
| --- | --- | --- |
| Main interface | Web Staff portal | Mobile Driver section |
| Booking access | Operational bookings | Assigned services only |
| Customer verification | Authorized document review | No access |
| Driver assignment | Assign eligible Drivers | Receive assignments |
| Inspections | Record/finalize authorized outgoing and incoming inspections | Participate/sign when required on the personnel device |
| Rental release and completion | Authorized operational workflow | Current arrived assigned Driver can explicitly start their eligible rental; cannot cancel, return, or complete |
| Additional charges | Authorized creation and responsibility decisions | View/pay their own obligations |
| Personnel | Read Driver directory | No access |
| Custom roles/module access editing | Unavailable | Unavailable |

Staff's fixed modules are Dashboard, Bookings/History, Vehicles, Self-Drive Verification, Fleet Monitoring, Geofence Library, Maintenance, operational Reports, Driver directory and Fee Pricing. The new `management_permissions` configuration is authoritative; `staff_modules` retains historical module metadata only. Staff cannot mutate accounts, catalogs, monitoring zones or maintenance-plan definitions. Sensitive pricing/refund/charge actions use the verification flow above.

Driver mobile remains Services, Notifications, and Logout, with settlement through the existing Driver charge-payment flow. Driver-facing service endpoints require the Driver role and constrain records to the authenticated account's assignment. Customer booking/document/payment-creation routes require the Customer role. Driver access to shared notifications and payment capture remains governed by ownership and existing payment authorization.

Web booking rejection, confirmed-booking cancellation and no-show recording are Admin/Staff actions requiring `manage bookings`. Pending management bookings use Reject. No-show requires an unreleased Confirmed booking after the full reserved period ends, a reason and explicit confirmation; it is a separate final status with no refundable amount. Active Customers may cancel only their own unpaid pending bookings through the mobile reason/confirmation form. Laravel rechecks status and payment evidence under lock; creating or uncertain capture attempts block cancellation. Paid/confirmed bookings, refunds and Driver services remain outside this Customer action. Customers can view saved cancellation and refund outcomes. Automatic payment-deadline cancellation is unchanged. See [mobile unpaid cancellation](booking-cancellation-policy.md#mobile-unpaid-cancellation--2026-11-15).

## Management navigation counts

`GET /{portal}/navigation-counts` is a stateful management read under the authenticated Owner, Admin or Staff namespace. It returns only aggregate counts, with `null` for modules the user cannot access. Booking requires `manage bookings`; Self-Drive Verification requires `review documents`; Fleet requires `view fleet tracker` and counts ongoing rentals. Accounts without any of these permissions, inactive accounts, and non-management roles cannot read the endpoint.

Updated 2026-12-04: the Bookings sidebar badge counts records whose booking status is `pending`, including pending cash requests, across rental dates. Confirmed pickups, ongoing/returned/terminal bookings and legacy toll requests are excluded. `ManagementNavigationService` owns the authorized count; the sidebar and mobile web header reuse `PendingCountBadge`, just like Self-Drive Verification. Zero hides the badge; loading, unavailable and `99+` states retain the shared behavior. Counts refresh on visible-page polling, focus/navigation and existing booking mutations. Users without `manage bookings` receive no booking count; document-review counts and permissions are unchanged.

Self-Drive Verification counts individual pending driver's license and proof-of-address documents owned by Customers. Front/back files do not increment the count separately; approved, rejected, deleted, and legacy document types do not count. The web customer review label is Pending for `pending_review`. For `documents_required`, it is No documents when every required document is missing and Incomplete when some have been submitted. Existing correction and age statuses retain their priority; eligibility and API status keys are unchanged.

Both sidebar items use the shared yellow circular corner counter, hidden at zero and capped visually at 99+ while accessible text retains the full number. Expanded, collapsed, and mobile navigation share the same counts. Counts refresh every 30 seconds while visible, on focus/visibility return and navigation, and after relevant successful booking, document, and toll-review actions. Loading and failed reads show indicators rather than a fabricated zero.

## Customer account information

Driver mobile UI alignment — 2026-11-11: Services reuses Customer booking cards,
status badges, compact actions, loading surfaces and the shared header. It has
search, Upcoming/Active/History filters, pull-to-refresh and focused 15-second
refreshes for web assignment/status changes. The service API adapter traverses
all returned pages. Notifications open the selected assigned service, Driver
payment, or telematics Activity. The new protected `driver-services/[bookingId]`
route reuses the booking detail screen with the Driver-owned endpoint.
Driver details show vehicle, customer contact, schedule, pickup/return,
navigation, own charges and timeline, hiding Customer pricing/payment/receipts.
Driver delivery navigation does not call the Customer-only estimate endpoint.
The charge screen uses the same compact header typography and plain back icon.
No backend role, API contract or Staff release authority changed.

Verified document editing — 2026-11-11: Customers can select **Edit & resubmit**
on their approved driver's license or proof of address. The mobile editor keeps
existing license details but requires fresh images using the existing upload
contract; Cancel leaves the approved record and eligibility unchanged. A
successful upload replaces only that customer's same-type document, changes it
to pending, clears the prior reviewer/review time/rejection reason and recomputes
self-drive eligibility. Eligibility returns once all required documents are
approved again and the customer meets the other self-drive requirements.
Pending submissions remain locked; rejected submissions
retain their correction flow. Upload rechecks the current row under locks inside
its transaction. No request/Resource field, role or review permission changes.

Sources: `backend/app/Services/DocumentVerificationService.php`,
`mobile-frontend/forms/profile/ProfileDocumentVerificationForm.tsx` and the
existing upload Form Request, document service and Zod schema. Verification:
31 focused mobile-document/Admin-review tests passed (188 assertions). Scoped
PHP formatting, mobile TypeScript and the ARM64 release build passed. The release
sourcemap matches the current document form and shared vehicle summary sources.
The update installed successfully on the Redmi using `adb install -r`, preserving
app data. Customer submission and subsequent staff reapproval remain manual
device checks; no live customer's document was replaced during verification.

### Emergency contact for self-drive

Self-drive requires a customer aged 18 or older, an approved driver's license
and proof of address, and a saved emergency contact with a name, relationship,
and phone number. Authorized Owner/Staff reviewers can approve documents while the contact is missing.
Once age and document requirements are met, Self-Drive Verification shows
**Emergency contact required** until the customer saves the contact in Profile.
Customers can skip this step during onboarding and book with an assigned driver.

`SelfDriveVerificationService` checks the saved contact for the management list,
its eligibility filters, and mobile profile eligibility. `BookingService`
checks it before creating a self-drive booking through either payment path.
`RentalReadinessService` checks it again before standard vehicle release.
The mobile `selfDriveReviewStatus` explains the eligibility result independently
of the document approval status.

Verification on 2026-11-11 covered management filters and details, mobile
eligibility before and after saving a contact, assigned-driver booking, and
self-drive release. The 229 focused backend tests, scoped PHP formatting,
web and mobile lint and type checks, and web production build passed.
The full backend suite reproduced
five existing failures in booking time formatting and overlap tests against
the prior code. Live browser and Android checks are pending.

### Customer and emergency phone validation — 2026-11-21

Customer and emergency contact phone numbers must differ when either number is
submitted. This prevents a Customer from saving their own number as the emergency
contact, including changing their personal number to the saved emergency number.
The rule applies to onboarding and both Profile editors. Matching numbers show a
field error: “Emergency contact number must be different from your phone number.”
The personal-number field instead says “Your phone number must be different from
your emergency contact number.” Validation runs on Continue or Save and the normal
form revalidation flow; failed submissions keep the entered values for correction.

Laravel's `EmergencyContactRequest` compares the submitted number with the
authenticated Customer's stored number. `UpdateProfileRequest` and
`CompleteProfileRequest` compare a submitted personal number with that Customer's
saved emergency contact. Comparisons strip non-digit formatting from both sides;
the existing 11-digit `09` format contract remains. Rejections return `422` with
`errors.phone_number`, which all four mobile forms map to `contactNumber`.
The mobile `createBasicInfoSchema` and `createEmergencyContactSchema` receive the
other saved number and prevent a matching submission before the API call.

Sources: `backend/app/Http/Requests/Profile/{EmergencyContactRequest,UpdateProfileRequest,CompleteProfileRequest}.php`,
`mobile-frontend/validation/profile/schemas.ts`, and
`mobile-frontend/forms/profile/{BasicInfoForm,EmergencyContactForm,ProfilePersonalInformationForm,ProfileEmergencyContactForm}.tsx`.
Payloads, response fields, role access and service mappings are unchanged. The
comparison is scoped to the Customer's own contact, not other accounts. No stored
records are rewritten and existing eligibility checks are unchanged. Historical
matching values must be corrected when a number is next submitted; unrelated
partial API updates that omit the number remain supported.

Verification: 15 focused Pest cases / 57 assertions and five mobile schema tests
passed. They cover create/edit, normalized comparisons in both directions, each
profile write endpoint, unchanged data after rejection, distinct numbers, missing
contacts and existing required/phone-format rules. Full `composer test` passed
all 1,457 tests / 9,224 assertions. Mobile lint, TypeScript and
Android export passed; scoped Pint passed. The broader mobile run passed 384 of
385 tests; the unchanged vehicle-image test expects seven mappings while the
current source has 42. Full Pint still reports the existing formatting issue in
`database/migrations/2026_11_11_210000_add_owner_and_admin_invitations.php`.
Interactive Android verification remains pending.

### Self-drive review queue — 2026-11-16

The Admin and Staff queue offers All statuses, Eligible, No documents, Pending,
and Incomplete. No documents means neither required document is active.
Incomplete means a required document is approved and another is missing.
Pending matches the Pending badge. Customers with any other review status can
still be found under All statuses.

`GET /admin/self-drive-verification/customers` applies search and the existing
`eligibility` query parameter before pagination. The endpoint now also accepts
`no_documents`, `pending_review`, and `incomplete`. All statuses omits the
parameter. `SelfDriveVerificationService` puts pending-review customers first
so they appear from page one, with newest-first ordering within each group.
Legacy and archived documents are excluded from these filters. The list Form
Request validates the values, and `VerificationModule.tsx` uses the shared
`FilterSelect` and the existing verification service to send them.

Verification: 15 focused Pest tests and all 1,428 backend tests passed. Scoped
Pint, web lint, TypeScript, the production build and whitespace checks passed.
Full Pint reported a formatting issue in the existing Owner/Admin invitations
migration. Browser checks used synthetic responses in Admin at 1280 px and
Staff at 390 px to verify option order, pagination reset, search, loading,
empty results, keyboard focus and retry.

### Mobile sign-in credentials

The mobile Customer Profile separates personal details from sign-in credentials. Customer-only, authenticated `PUT /api/mobile/account/email` and `PUT /api/mobile/account/password` endpoints require the current password and share a five-attempt-per-minute limit per account. Personal profile update endpoints prohibit email changes; onboarding and personal editors submit no email field.

Email changes are immediate after format, uniqueness, and current-password validation. They clear any prior `email_verified_at`; the registration OTP below does not extend to account email changes. Password changes require a different replacement with confirmation, at least eight characters including an uppercase letter and a special character, and no more than 72 UTF-8 bytes. Laravel and the mobile account form both validate these rules. Successful changes revoke mobile tokens and rotate the remember token; the current phone returns to sign-in. These actions do not require profile completion and do not modify roles or account activation.

## Mobile registration email verification

### Account security CTA limits — 2026-11-18

Laravel now separates login traffic from registration/code-request traffic so
one exhausted allowance does not prevent another account-recovery action.
The existing HTTP clients carry an optional `ApiError.retryAfter` parsed from
the `Retry-After` header. The affected forms reuse their existing buttons,
fields, validation and toast feedback, disable submission while pending, and
show the server's remaining wait after a `429`. Synchronous submission guards
prevent rapid repeated taps from issuing concurrent requests. No role,
password, successful-authentication payload, cookie/CSRF or bearer-token
contract changed.

| Action | Implemented Laravel rule |
| --- | --- |
| Web and mobile login | Five failed (`401`/`422`) requests per minute per trimmed/lowercased login identifier, shared across both entry points and IPs; thirty total login requests per minute per IP. Successful logins do not consume the identifier's failure allowance. Limits expire from the first counted request; there is no permanent account lock. |
| Registration and code issuance | Existing five attempts/hour per normalized email and twenty/hour per IP remain. Registration initial sends and resends share their hourly allowance; password recovery has its own allowance. Each public request endpoint also has twenty requests/minute per IP. |
| Registration and password-reset resend | Existing sixty-second server cooldown remains, with an accurate remaining `Retry-After` on early requests and an hourly retry interval when exhausted. Existing hourly counters include unsuccessful issuance requests. |
| Registration and password-reset verification | Ten requests/minute per IP for each verification endpoint separately, in addition to the existing five incorrect guesses per challenge. Resending registration codes preserves failed guesses. |
| Owner Profile email-change code | One request/minute and five/hour per Owner, including attempts targeting different new email addresses. Existing five-guess challenge validation and profile authorization remain. |

Login identifier and IP limiter keys are hashed; credentials and codes are never
cache keys. JSON throttling responses on the scoped authentication/profile paths
retain `429`, the established failure envelope and limiter headers. Existing
protected-management Owner approval-code limits are unchanged. The web Owner
Profile starts its sixty-second countdown after a successful send and uses
`Retry-After` for rejections; the mobile resend forms use returned
`resendAvailableAt` timestamps. Both clients use absolute deadlines so suspended
timers do not extend the wait; Android stops countdown timers in the background
and refreshes immediately when active again.

Sources: `backend/app/Providers/AppServiceProvider.php`, `backend/routes/api.php`,
`backend/routes/web.php`, `backend/bootstrap/app.php`, `AuthService`,
`MobilePasswordResetService`, both `services/http/{client,errors}.ts`, both
`forms/shared/useRetryCooldown.ts`, web `forms/auth/LoginForm.tsx` and
`forms/owner-profile/OwnerProfileForms.tsx`, and mobile `forms/auth/`.
Frontend paths are relative to their application roots (`src/` on web).

Verification: all 1,442 backend tests passed (9,167 assertions), including nine
new rate-limit tests for cross-client failures, per-IP spraying, successful
logins, separate request budgets, code cooldowns and Owner issuance limits.
The existing focused registration/reset/Owner profile suite also passed
(35 tests, 213 assertions). Frontend transport and controlled-clock hook checks
cover retry timing, independent verification/resend waits, validation failures,
and timer cleanup (9 web and 18 mobile checks passed). Web and mobile lint and
TypeScript passed. Android export passed. Scoped Pint passed; repository-wide
Pint reports pre-existing formatting in
`2026_11_11_210000_add_owner_and_admin_invitations.php`, which this change does
not edit. The web production build was attempted but could not download the
existing Poppins Google Font in this environment. Live email delivery,
browser/Android flow acceptance and hosted client-IP recognition remain
separate checks. The current trusted-proxy setup
accepts forwarded protocol only; verify the actual hosting proxy and client-IP
headers before changing trusted proxies or interpreting an IP budget as one
individual visitor. Account identifiers and hourly email limits remain separate
from that infrastructure concern.

Mobile Customer password recovery — 2026-11-12: the sign-in screen offers an
email-code recovery flow. `POST /api/mobile/password-reset` accepts an email and
always returns a generic eligibility response. Eligible active Customer accounts
receive a six-digit code using the registration email's visual style; codes expire
after 15 minutes. Issuance is limited by email and IP, resend has a 60-second
cooldown, and each challenge permits five incorrect guesses. The verify endpoint
exchanges the code once for a short-lived, in-memory reset token; the complete
endpoint validates a confirmed password with `AccountPasswordRules`, consumes
the challenge and revokes mobile tokens. Email or password changes invalidate an
earlier challenge. Codes and reset tokens are stored only as hashes; expired
challenges are removed by the hourly scheduler. Delivery failures are logged
without recipient or code and do not disclose account existence to the client.
These routes do not alter registration or web sign-in. Sources:
`MobilePasswordResetService`, the Auth Form Requests and controller,
`MobilePasswordResetMail`, and mobile `ForgotPasswordForm` and auth service.
The Customer profile Change password sheet also links to the same recovery screen; cancelling returns to the profile, and completing a reset clears the local session before sign-in. The existing Customer-only eligibility and recovery contracts remain unchanged. Sources include `forms/account/ChangePasswordForm.tsx` and `forms/auth/ForgotPasswordForm.tsx`. Real SMTP delivery and full Android recovery from both entry points still require device checks.

New Customer registration requires a six-digit email code before creating an
account. This prevents an unverified registration from obtaining a mobile token
or reserving a permanent account. Existing Customers, Drivers, and the restricted
Admin research login keep their existing sign-in behavior; a null
`email_verified_at` alone is not a login restriction.

The public contracts are:

- `POST /api/mobile/register` validates the existing email/password/confirmation
  payload and optional phone/device fields, sends a code through Laravel's
  configured mail transport, and returns `202` with `registrationId`, `email`,
  `expiresAt`, and `resendAvailableAt`. It returns no User or bearer token.
- `POST /api/mobile/register/verify` accepts `registration_id` and a string `code`
  containing exactly six ASCII digits. Successful verification returns `201` with
  the established `tokenType`, `token`, and User Resource response. Customer,
  profile, verified-email timestamp, and token are created atomically.
- `POST /api/mobile/register/resend` accepts `registration_id` and returns `200`
  with refreshed pending-registration metadata after successful delivery.

Codes expire after 15 minutes. Resending requires 60 seconds, replaces the old
code, and starts a fresh 15-minute code lifetime within a maximum 24-hour pending
registration lifetime. Resend requires at least 15 minutes remaining in that
lifetime; otherwise registration must restart. Five incorrect guesses exhaust a
registration; resending does not reset that count. Restarting after the cooldown
replaces the old registration ID and code. Shared issuance limits apply across
restarts: five attempts per hour per normalized email and twenty per hour per IP,
including unsuccessful issuance requests. Verification permits ten requests per
minute per IP. Laravel rechecks email/phone uniqueness
before creating the account. SMTP failure returns a safe failure response rather
than reporting that a code was sent.

Registration passwords retain the eight-character minimum and are limited to 72
UTF-8 bytes, matching bcrypt's input limit; Laravel and the mobile schema enforce
the same rule before code delivery. Pending registration stores password and code
hashes separately from `users`.
The opaque registration ID is submitted in request bodies, never navigation URLs.
The mobile flow keeps pending metadata only in memory, clears password fields
after initiation, displays six code boxes, and stores an auth token through the
existing secure-storage abstraction only after successful verification. Leaving
or restarting the app can require starting registration again. The registration
email uses a solid JamJade blue backdrop and a white card, with HTML and plain-text
parts and explicit 15-minute expiry copy. The hourly
`mobile-registration:purge` scheduler task removes pending records after their
absolute expiry; deployment must keep Laravel's scheduler running.

The OTP screen renders six display boxes over one focusable native input. The
native input's drawing is hidden with opacity, preventing Android text rendering
from duplicating the code over the boxes. The visible expiry countdown and its
local button lock are removed; Laravel retains the 15-minute expiry and returns
expired-code validation errors. The resend cooldown remains separate.

The OTP display correction passed TypeScript, changed-file ESLint,
`npm run lint`, and `git diff --check` on 2026-11-11. The local ARM64 release APK
built successfully. Its embedded bundle omits the expiry-countdown text while
retaining resend cooldown text; its signing certificate matches the installed
app. The update installed successfully with `adb install -r`, preserving app
data. The overlapping native drawing was identified from the supplied screenshot;
the corrected visual state and keyboard interaction still need confirmation on
the phone.

Registration start and resend wait up to 60 seconds for the synchronous SMTP
response. The normal four-second mobile backend-fallback deadline can abort a
request after the email has already been sent, preventing the pending metadata
from reaching the OTP screen. These two email requests use a longer response
deadline and do not replay the POST against another backend after that deadline
expires. Immediate transport failures retain the existing backend failover.
The scoped response deadline is owned by `services/http/client.ts` and
`services/http/types.ts`; `services/api/auth.service.ts` opts registration and
resend into it. A deadline failure uses client status `408`, with delivery-delay
copy in the registration forms instead of an internet-connectivity message.

The timeout regression checks passed on 2026-11-11: 14 focused transport/service
checks, TypeScript, changed-file ESLint, `npm run lint`, and
`git diff --check`. The delayed-response test honors AbortSignal and confirms that
a mail response beyond the short fallback deadline still returns pending metadata
once. Other cases cover explicit timeout without replay, ordinary GET fallback,
immediate transport-error fallback, and the registration/resend-only timeout
configuration. These simulated checks do not establish live Gmail delivery time.

The connected phone had a standalone release build, so Metro reload was
insufficient. A local ARM64 release build completed successfully with Java 17
and the existing offline Gradle dependencies. Its signing certificate matched the
installed APK, and its embedded bundle contained the response-timeout option and
delivery-delay copy. `adb install -r` completed successfully, preserving app data.
The actual registration/OTP interaction still requires a fresh attempt on the
phone; no email was sent by the verification tools.

Implementation sources include `backend/app/Services/AuthService.php`, the auth
Form Requests and mobile AuthController, `PendingMobileRegistration`,
`VerifyMobileRegistrationMail`, and
`2026_11_11_050000_create_pending_mobile_registrations_table.php`. Mobile uses
`forms/auth/RegisterForm.tsx`, `RegistrationVerificationForm.tsx`,
`validation/auth/schemas.ts`, `services/api/auth.service.ts`, and
`providers/AuthProvider.tsx`.

Verification on 2026-11-11: all 23 focused OTP tests passed (155 assertions),
including mail failure rollback, code expiry/replay, leading zeros, resend and
restart behavior, guess and issuance limits, uniqueness rechecks, optional
phone/device preservation, password byte limits, and expiry pruning. All 312
mobile Node checks passed, along with the six focused auth/schema checks,
TypeScript, changed-file ESLint, `npm run lint`, and Android Expo export. The
installed Expo lint command covers its default app/component inputs; a separate
whole-project ESLint run still reports the existing hooks-rule error in
`services/http/config.ts:73`. PHP formatting and `git diff --check` passed. Only
the new pending-registration migration was applied locally.

The final sequential `composer test` run completed with 1,183 passing tests out
of 1,184 (7,295 assertions). The sole failure is outside registration:
`ModelExplorerTest` compares the exact order of equivalent `Cache-Control`
directives (`private, no-store` versus `no-store, private`). OTP, account,
onboarding, email, and payment checks passed in that run. This final run supersedes
an earlier run that overlapped other checks using shared temporary storage.

The local mail configuration was checked without exposing credentials and uses
Gmail SMTP. No live email was sent. No Android device was connected, so keyboard,
paste, screen-reader, large-text, and edge-to-edge behavior remain to be checked
on a phone. Synthetic HTML rendered successfully; browser visual preview was
blocked by the local-file URL policy. These checks do not establish Gmail inbox
delivery or mail-client appearance.

## Personnel

Owner controls `/owner/personnel` and its cookie/CSRF-protected management endpoints. Staff has a read-only Driver directory at `/staff/personnel`; technical Admin has no Personnel access:

- `GET /owner/personnel`: paginated Admin/Staff/Driver account list, summary, and fixed role choices.
- `GET /staff/personnel`: Driver contacts and availability only.
- `POST /owner/personnel/users`: create an Admin, Staff or Driver account.
- `PUT /owner/personnel/users/{user}`: edit account details, credentials, role, or active status.
- `DELETE /owner/personnel/users/{user}`: soft-delete an eligible Admin, Staff or Driver account.

Personnel uses one table with an All Personnel, Staff, or Driver filter (plus Admin for the Owner) in the search card and a shared account form. All Personnel is the default view; each row shows its role. The backend response supplies the authoritative `category`, `personnelId`, and role. `PER-` identifiers are display values derived from the existing user ID, not a new identity table or persisted identifier.

Names, email, required Staff/Driver phone, role, password, and account status are validated by `StorePersonnelRequest` / `UpdatePersonnelRequest`. The web form uses the corresponding `createPersonnelAccountSchema`. Camel-case form values are mapped to snake-case payload fields in the personnel service. Modules and permissions cannot be supplied as account fields.

Owner can delete an eligible Admin, Staff or Driver from the Personnel row menu after confirmation.
Deletion sets `users.deleted_at`, disables the account, revokes mobile tokens and
rotates the remember token. Deleted personnel are excluded from the table,
summary counts, login, editing and new assignment candidates. The user row,
role membership, email/phone uniqueness, and linked records remain intact.
There is no restore or permanent-delete endpoint, and no custom-role mutation
endpoint. Owner, Customer and mixed-role accounts cannot be deleted here.

Historical personnel relationships keep resolving deleted users so bookings,
payments, charges, inspection signatures, maintenance, document reviews and
activity attribution retain their identities. Personnel creation, updates and
deletion record the acting Owner, target account, event and server timestamp in
the existing activity log, within the same transaction. Update metadata records
changed field names and a password-change flag, never password values, tokens,
email addresses or contact values. Existing activity records remain readable;
actions that were not previously logged are not reconstructed.

## Account status and role changes

- Ordinary contact updates remain available during an assigned service.
- A pending, confirmed, or ongoing Driver assignment blocks deactivation and Staff/Driver conversion. Reassign pre-release services or finish ongoing services first.
- An outstanding Driver-responsible charge blocks deactivation and conversion until settled. Debt alone does not disable login, notifications, settlement, or an existing service.
- Those same assignment and unpaid-charge safeguards block deletion, including deletion of an already inactive account.
- An unassigned account with no outstanding Driver obligations may change between Staff and Driver.
- Customers and mixed-role accounts cannot be edited through Personnel. Only the Owner can manage personnel accounts; Staff can read Driver contacts and availability. Admin role transitions are prohibited.
- Deactivation, role conversion, and password changes revoke mobile tokens and rotate the remember token. Inactive accounts are denied on authenticated mobile and management web requests. Driver roles are denied on management web requests, including stale sessions and direct permission grants.
- Role conversion removes direct permission grants so the destination role cannot inherit previous custom privileges.

## Migration

`2026_09_29_000002_fix_personnel_roles` removes legacy Driver role/direct permissions, retires unused custom web roles, and renames the existing personnel-administration permission to `manage personnel`. It preserves account and rental records and existing Staff grants.

Assigned custom roles or mixed Driver roles cause the migration to stop with an explicit mapping requirement. It does not silently convert their accounts. Owner is excluded from custom-role retirement. Retired permissions cannot be reconstructed by rollback; use a pre-migration backup if restoration is necessary.

## Vehicle configuration

Vehicle Management → Configure and its mutation endpoints are Owner-only. Staff with vehicle, booking, or maintenance permissions may read active options for their operational forms. The vehicle-management permission does not grant shared configuration management. See [vehicle configuration](vehicle-configuration.md).

## Geofence management

Owner manages default monitoring zones and custom booking zones on the website. Staff can read the library and booking zone/activity information, but Laravel denies all default-zone and custom-zone mutations to Staff, including direct calls with existing permissions. Geofence management remains separate from authorized Staff Start Handover and Start Rental. Owner uses the Owner role and namespace without needing Admin membership.

## Telematics boundary and future work

Self Drive telematics is operated by the owning Customer; With Assigned Driver telematics is operated by the current assigned Driver. Driver Services provides entry to the assigned rental's setup and activity screens, while Laravel checks assignment and setup eligibility on every read and mutation. Staff retains inspection authority and can release rentals. The current assigned Driver can also explicitly start their own eligible With Assigned Driver rental after reported arrival, finalized Outgoing Inspection, full payment and completed setup/calibration. Customers cannot release rentals. Video recording, sending, auditing, and dashcam offerings remain outside scope.

Fleet Monitoring reads ongoing rentals and authorized latest locations for active
Owner/Admin/Staff accounts with `view fleet tracker`. The latest-point map and private
Reverb updates are implemented; route history and driving scores are not part of
that resource. Module access does not establish physical tracking or AI accuracy.
Customer Self Drive and current assigned-Driver setup, consent, and collection
remain separately authorized. See the [central telematics guide](telematics-master-plan.md),
[booking lifecycle](booking-rental-lifecycle.md), and [vehicle condition](vehicle-condition-architecture.md).

## Verification

Navigation count update verified on 2026-10-16: all 424 backend tests passed with a 512 MB PHP memory limit, PHP formatting passed, and web lint, TypeScript and the production build passed. Isolated browser fixtures exercised expanded/collapsed desktop and 390 px mobile navigation, zero/99+/unavailable states, the three verification labels, and immediate counter refresh after simulated start/cancel, document approval/rejection and toll review. The preview and scoped worker were removed. These checks did not alter live bookings, documents, or toll requests.

Backend regression coverage includes fixed-role validation, Admin-only account administration, removal of custom-role endpoints, Driver web denial, assigned-service scoping, customer-route denial, active-assignment and charge safeguards, token revocation, and migration preservation/explicit mapping requirements. Personnel deletion coverage includes retained identity/history, audit actors and subjects, protected roles, repeat requests, reserved account identifiers, and transaction rollback when audit recording fails. Web and mobile authentication mechanisms remain cookie/CSRF and Sanctum bearer tokens respectively.

## Owner and Admin accounts

Owner-only accounts are supported. The Owner sees Admins in the shared Personnel table and may create, edit, deactivate, or soft-delete single-role Admin accounts. Owner accounts and other mixed-role accounts are excluded and protected. Technical Admin has no Personnel access; Staff can read the Driver directory only. Every account is excluded from its own personnel list, and Laravel also rejects self-edit and self-delete through Personnel. Laravel enforces these limits and prevents role transitions to or from Admin. The shared form uses the existing account and password rules. Deactivation, password changes, and deletion invalidate tokens as in the existing Personnel lifecycle.

Admin invitation issuance and acceptance are disabled. Existing invitation records remain in storage. No invitation email is sent when an Admin is created.

## Owner verification

The initial Owner account uses `ofcl.jamjadecarrental@gmail.com` for sign-in and approval codes. Migration `2026_11_12_130000_update_seeded_owner_email.php` updates the previous seeded Owner address only, preserving the account and stopping if the new address is already assigned. Existing Owners using another address are unchanged. The seeded-account and Owner verification feature tests pass; delivery to the inbox still requires a working mail transport and an end-to-end check.

Protected management writes initiated by Staff require a code sent to the single active account with the Owner role. When that Owner initiates the action, the write proceeds without an emailed code. Existing Owner and Staff permissions and state locks still apply. The requester confirms the action, asks the Owner for the emailed code, and enters it to complete the same write. Refund decisions and recording refunds, adjusted or manual late charges, ordinary charge edits and deletions, existing vehicle daily-price changes, and fee-pricing saves are protected. Creating a vehicle and reviewing an unadjusted late charge do not require this code.

Laravel binds a hashed, single-use code to the requester, action, validated payload and locked state. Codes expire after 15 minutes; resends wait 60 seconds and preserve the five-attempt limit. The write and consumption share a transaction. The system fails closed if there is no single active Owner or email delivery is unavailable. The migration `2026_11_11_220000_create_owner_verifications_table.php` adds challenge storage. Mail delivery must use a configured delivery transport; the log transport is rejected for these codes. The web uses the existing HTTP service, a shared verification dialog and the combined `PUT /admin/fee-pricing` endpoint.

Reopening an unchanged action during the resend delay restores its existing code entry without emailing another code. If the action changed, or an issuance limit applies, the server returns a retry interval for the dialog to display. A new challenge replaces an outstanding one when the Owner or their email changes; the old code remains invalid. The implementation is in `OwnerVerificationService` and the web owner-verification dialog. Targeted feature tests cover reopening, changed actions, retry timing and Owner email changes; live email and browser validation remain separate.

The feature tests use faked email and cover code issuance, protected actions, wrong/expired/replayed codes, changed state and transactional rollback. Live email delivery and browser checks are separate.


## Hosted initial owner seed — 2026-11-12

On nonlocal environments, `DatabaseSeeder` requires `INITIAL_OWNER_PASSWORD`
(at least 12 characters), configured through `config/auth.php`. It validates
this before creating accounts and preserves an existing owner's password on a
later hosted seed. Local/testing seed credentials and the existing owner/role
mapping remain unchanged. Use the full seeder only on initial setup: its legacy
account reconciliation still exists. Existing-database transfers preserve their
accounts rather than rerunning the seed. See [deployment setup](deployment-berrypanel.md).
Regression coverage is in `tests/Feature/DatabaseSeederTest.php`; the scoped
seed/access suite passed before the final whole-suite check.

### Mobile profile address directory — 2026-11-13

Basic Information and Personal Information use the Laravel address directory,
which reads 10-digit PSGC locations from the [PSGC API](https://psgc.billyjamesramos.com/docs).
Laravel caches directory responses, includes independent cities under their geographic
province, and verifies the selected region, province, city and barangay before saving.
Directory failures can be retried in the mobile form. Existing stored address codes
and editable four-digit postal codes are retained; changing the province or city clears
the previous postal code. A city selection fills a postal code when the bundled
conservative lookup contains a match; otherwise the customer enters it.
The shared mobile address form labels its first location selector Province and sorts
its displayed options alphabetically, retaining Metro Manila as an option and preserving
the stored PSGC codes. Verified in the Android Studio emulator on 2026-11-14.

The lookup in `backend/config/philippine-postal-codes.json` is a 2026-11-13
snapshot. It intersects the [PHLPost ZIP Code Locator](https://phlpost.gov.ph/zip-code-locator/)
with [ph-postal](https://github.com/kon2raya24/ph-postal)'s community dataset,
which maps postal entries to PSGC correspondence codes. Postal data: © GeoNames,
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); the dataset also includes
community corrections. The generated snapshot includes only matches where the
municipality and province name match PHLPost, both sources show the same single
code, and no differently coded PHLPost place contains the municipality name.
Known multi-code cities and municipalities are excluded; this snapshot contains 734 matches. The community source notes
that some multi-code cities are incomplete, and PHLPost does not consistently
link every postal area to a municipality; therefore this conservative comparison
still cannot guarantee uniqueness. The field is editable and the snapshot requires
periodic source review. Cities with multiple, missing, or unmatched codes require
manual entry. No postal-code membership validation was added to the profile API.

Sources: `backend/app/Services/PhilippineAddressDirectoryService.php`,
`backend/config/services.php`, `mobile-frontend/components/profile/ProfileAddressFields.tsx`,
and `backend/tests/Feature/Api/Mobile/ProfileAddressTest.php`. Eight focused address tests (32 assertions), mobile lint and TypeScript, scoped PHP formatting, a live
provider lookup and Android export passed on 2026-11-13. Physical Android flow
acceptance remains pending. The provider is external and availability depends on
the deployment's network and configuration.

## Activity Log

The Admin portal's Activity Log follows Model Development and uses a clipboard
list icon. `ManagementSidebarNav.tsx` and `module-registry.ts` define its placement
and icon. A browser fixture verified the desktop sidebar and narrow-screen menu.
Active Admins, including
Owners with Admin membership, can read it; Staff and other roles are denied by
Laravel. It displays Date performed, Performed by, a short Action message, and
Success/Failed. Search matches the actor or safe message; Module, Action and
Status filters apply on the server with ten records per page. Open/Resolved and
the resolve endpoint are retired. Historical resolution fields remain stored;
those entries still represent failures internally. The user subsequently restored full business-history visibility. Migration `2026_11_14_000004_include_existing_activity_log_entries.php` sets both saved boundaries to zero; old and new supported business entries are shown without copying or deleting records.

`AuditLogService` merges an explicit allowlist of existing business activity
records with operational failures. Modules cover bookings, payments, vehicles,
maintenance, personnel, documents and settings.
Technical/address-directory issues, telematics, GPS, geofencing and research activity are excluded. Address-directory outages still return the existing safe retry response, but no longer create Activity Log entries; historical address failures remain stored and are excluded by the reader's allowlist. Raw activity
properties, free-text descriptions, provider messages and submitted payloads are
never returned. Only existing instrumented actions can appear retrospectively;
this does not invent missing historical successes or failures.

Failure recording is best effort and stores each attempt's actor and action.
Background work is identified as System. Historical failures without attribution
show Not recorded. `RecordBusinessFailure` captures unexpected server failures on
allowlisted business write routes, excluding field validation, permission errors,
reads and telemetry paths. A request already captured by a domain service is not
captured again by middleware. Successful activities inside rolled-back database
transactions do not appear. Activity retention still follows the existing Spatie
configuration; this screen does not add a purge or delete control.

Sources: `backend/app/Services/AuditLogService.php`,
`backend/app/Services/OperationalErrorService.php`,
`backend/app/Http/Middleware/RecordBusinessFailure.php`,
`backend/app/Http/Controllers/Web/Admin/OperationalErrorController.php`,
`backend/app/Http/Resources/OperationalErrorResource.php`,
`backend/database/migrations/2026_11_14_000002_add_actor_to_operational_errors.php`
and `web-frontend/src/modules/management/errors/ErrorsModule.tsx`.
The combined reader counts each source directly and applies filters before the
UNION read, avoiding the materialized filtered-UNION query that crashed local
MySQL 8.0.33. Historical pricing log names, document-reviewed status properties
and permanent personnel deletion events are mapped without rewriting stored data.
Properties are used only to classify the historical document decision and are
never returned. The UI name is Activity Log; existing `/admin/errors` URLs remain
unchanged.

Apply the actor migration and `2026_11_14_000003_create_activity_log_start_boundary.php` before deploying the reader. The latter stores existing maximum IDs once, so refreshing or restarting never moves the start point. Apply the follow-up `2026_11_14_000004_include_existing_activity_log_entries.php` as well to restore all supported history.
Authenticated browser layout acceptance remains pending when browser access is
unavailable. This change does not alter the Android UI or its request contracts.

Verification on 2026-11-14: all 1,312 backend tests passed (8,174 assertions),
including audit permissions, combined pagination/filtering, safe response fields,
actor attribution, retired resolution, rollback behavior and telemetry exclusion.
Web lint, TypeScript, production build, scoped Pint and `git diff --check` passed.
The actor migration was applied locally and the combined query was checked against
the local MySQL database; hosted deployment remains separate.

### Verification document retention

The scheduled `documents:archive-expired` job soft-deletes document records after twelve months from the latest verification decision or completed rental, whichever is later; pending documents use their submission date. It delays archiving while a self-drive booking is pending, confirmed, ongoing or returned, and when a completed booking lacks its completion event. Archival, eligibility recalculation and a durable file-removal queue commit together. Afterward, the job removes images from the public disk and retries failures on subsequent runs; it preserves files referenced by an active document. An interrupted deletion cannot leave a partially removed document approved and active. Images can remain accessible by direct link until removal; backups require their own retention policy. Deployments must run the file-deletion queue migration and the scheduled job. Source: `DocumentRetentionService`, `document_retention_file_deletions` migration and `routes/console.php`. Mobile Documents links to the versioned document privacy notice; its shared agreement is required before submission, and Laravel records the accepted notice version per uploaded document. The current active Owner contact is resolved by the authenticated notice endpoint. Mobile UI validation and Android device verification remain necessary after installation.

Mobile notice presentation (2026-11-14): `DocumentPrivacyNotice` groups the existing policy into six numbered sections without changing its version or retention rules. Documents and document submission use one bottom agreement row; the inline “document privacy notice” link opens the existing `ProfileFormSheet`. The separate Terms link and duplicate checkbox inside the popup are removed. `BottomActionFooter`, extracted from the existing button footer, preserves its border, spacing and Android safe-area handling for both screen types. Contact metadata loads through the document service; unavailable or mismatched notices cannot establish a new agreement. In-flight responses are ignored after unmount/account changes. The bottom placement and inline-link popup were verified in Android Studio; no agreement was accepted or document submitted during this check. Mobile lint, TypeScript, Android export and `git diff --check` passed.

The Documents list also requires the current in-app agreement before opening either document and uses the shared warning toast when it is missing. The detail route redirects to Documents if opened directly without that agreement. This applies equally to verified, pending, rejected and unsubmitted documents; existing approvals do not pre-check consent. It does not change booking eligibility, revoke approval or manufacture historical acceptance. The gate now restores a per-customer, versioned SecureStore choice on this Android installation (updated 2026-11-30). Persisted per-document acceptance is still recorded only on upload, so existing customers are not marked as having agreed in the database by viewing this screen.

When an agreed customer with submitted documents unchecks the box, the existing profile-sheet pattern asks for confirmation and explains that submission/resubmission requires agreement again. Keep agreement cancels; Uncheck clears the remembered choice for this customer on this Android installation (updated 2026-11-30). `DocumentVerificationService` continues to append the notice version and acceptance timestamp in the submission transaction, leaving earlier records intact. No acceptance is written by checkbox changes, and earlier submissions are not retroactively marked agreed. Regression verification: 22 document-contract tests / 107 assertions and scoped Pint passed, including rejection of an unconsented resubmission, preservation of its prior approval/acceptance, and a separate acceptance for a later consented resubmission. Both document-tap warning paths were verified on an existing verified account in Android Studio without accepting the notice.

### Personnel photos and Owner account profile

Authorized managers may add, replace or remove an existing personnel account's optional JPEG, PNG or WebP photo (up to 5 MB) through Personnel. The server applies the same Owner/Admin/Staff management hierarchy, prevents self-editing, stores the image on the public disk and returns its URL in the personnel resource. The Owner can use the sidebar Profile page to request a sign-in email change using the current password; a hashed, single-use six-digit code is emailed to the new address and expires after 15 minutes or five incorrect attempts. Email remains unchanged until successful confirmation. Password changes reuse the account password rules and sign out the current web session. Sources: `PersonnelService`, `PersonnelController`, `OwnerProfileController`, web Personnel and Owner Profile modules. Apply the two new migrations before using these features. Web device-level visual verification and deployed email delivery remain pending.

The Owner Profile page follows management-page spacing and displays the email and password forms side by side on wider screens, stacking them on smaller screens; form behavior is unchanged. Source: `web-frontend/src/modules/management/owner-profile/OwnerProfilePage.tsx`.

The Profile module composes `forms/owner-profile/OwnerProfileForms.tsx`, using shared Card/InputWithLabel controls and account toasts. Verification-code controls reset when the proposed address changes, and submitting controls show pending states. Personnel photo upload uses the existing Button/Avatar pattern, previews photos in View and Edit, and prevents closing or saving during an upload. `UserResource.photoUrl` also supplies the signed-in Staff/Admin sidebar avatar. Customer mobile account forms retain their existing shared field and password-schema flow; the document notice reads through `services/api/document.service.ts` and names its agreement checkbox for accessibility. Verification on 2026-11-14: 44 related backend tests and scoped Pint passed; web/mobile static checks and device limitations are recorded in the implementation handoff. Physical Android checks and deployed email delivery remain separate.

Activity Log filter fix verification (2026-11-14): all 162 filter combinations and filtered page two succeeded on local MySQL 8.0.33 after replacing the materialized query. The full backend suite passed 1,314 tests / 8,507 assertions before the subsequently added start-boundary regression. Web lint, TypeScript, production build and scoped Pint passed. The local start-boundary migration was applied; older records remain stored and the initial visible result count is zero.

Activity Log visibility update (2026-11-14): the user requested full history again. The follow-up migration was applied locally and the reader returned 347 supported entries; telematics/research exclusions and filters remain in force.

Activity Log category cleanup (2026-11-14): Technical was removed from the web filter, request enum and failure allowlist. `AddressDirectoryController` no longer records directory outages in this log. The historical address rows remain stored. The focused 20 tests / 375 assertions and full backend suite (1,325 tests / 8,529 assertions), scoped Pint, web lint, TypeScript and production build passed.

Mobile UI consistency review (2026-11-14): document submission retains the shared `OnboardingScreenFrame`, upload controls, `BottomActionButton` and `ProfileFormSheet`. The privacy notice now uses the existing body text role, paragraph spacing, checkbox treatment, minimum control height and shared Retry button; literal backslash-newline text was removed. Address Retry uses the same minimum touch height, and secondary footer buttons expose their own disabled state visually and to accessibility services. No new layout system or native API was introduced. Mobile lint, TypeScript and Android bundle export passed. The existing Node suite passed 324/325 tests; its unchanged vehicle-image fixture expects seven entries while the bundled map contains 42. No Android device was connected, so physical layout acceptance remains pending.


### Staff/Driver contact numbers and guarded Driver release — 2026-11-21

Personnel create/edit requires a valid 11-digit `09` phone for Staff and Driver roles in Laravel and the matching web Zod form. Admin phone requirements are unchanged. The shared `users.phone_number` column remains nullable for Customer onboarding and historical records; no invented numbers or bulk rewrite is performed. Existing Drivers missing a phone must have it corrected before a new assignment or release. Driver debt still restricts personnel deactivation/conversion where previously required, but it does not prevent assignment, Outgoing Inspection or rental release.

Driver role permissions remain limited; no `manage bookings` permission is granted. The new token workflow authorizes the current assigned Driver through BookingPolicy and rechecks ownership under the booking lock. Driver release reuses the authoritative booking transition/readiness checks. Staff/Admin retains web actions; Customer and unrelated Driver requests remain denied. Assignment becomes immutable at finalized Outgoing, and report-only pickup progress is separate from sensor consent and post-release trips. See [the rental lifecycle](booking-rental-lifecycle.md#assigned-driver-pickup-and-release--2026-11-21) for sequencing and contracts.

### Local permission migration applied — 2026-11-24

The local MySQL database still had the new management migration pending and an empty Owner-role permission set. Applied only `2026_11_23_000001_separate_management_role_permissions.php` (batch 40) and ran `php artisan permission:cache-reset`. A fresh `UserResource` projection for the one active local Owner confirmed Fee Pricing, Personnel read/write and financial-report permissions, with Owner-only membership. No account identity, booking, payment or research data was rewritten, and no email was sent. Existing permission/membership snapshots are retained by the migration. The web session provider reads permissions when mounted, so an open browser must reload to display the updated navigation. This verifies local database/API projection state; interactive browser and deployed-host acceptance remain separate.


## Driver's license OCR assistance — 2026-11-26

The [guided submission flow added on 2026-11-30](#guided-license-submission-and-saved-details--2026-11-30)
supersedes the earlier Read/Apply actions and temporary name/address previews
described in the dated implementation history below.

The mobile license editor offers **Read license details** and **Use number and
date** actions. The mandatory completeness policy added on 2026-11-29 below
supersedes the original optional/manual-fallback behavior. This reduces manual typing while preserving customer
confirmation and Staff document review. Reading never submits documents, edits
profile identity fields, changes document status, or grants self-drive eligibility.
Both images, the confirmed license number/date, and the existing privacy agreement
remain required. New license submissions also require a complete server OCR check.

### Implemented contract

`POST /api/mobile/documents/license-extraction` uses the existing active Customer
Sanctum authentication boundary and a five-requests-per-minute throttle. It accepts
`document` (JPEG/PNG image, at most 5120 KiB and 6000 pixels per dimension),
`privacy_notice_version=document-privacy-v1`, and `ocr_consent=1`. The existing
privacy agreement must be checked in mobile; copy above the image chooser
discloses automatic text checking for camera and gallery images. Extraction consent is request-scoped;
only final submissions append the existing saved document privacy acceptance.

The ordinary API envelope contains `data.fields.document_number` and
`data.fields.expires_at`, `data.fields.full_name` and `data.fields.address`, all
nonempty on success. No full OCR text is returned. Any missing or ambiguous
candidate rejects the image with 422 and a field-specific replacement message.
Unauthorized access retains 401/403, throttle is 429, and unavailable or failed
OCR is a safe 503 with retry guidance. Successful/503 extraction responses are
private/no-store.

Laravel's installed Process component invokes the host Tesseract executable with
an argument array, English data, PSM 6, a 15-second timeout and one OpenMP thread.
It reads PHP's private request-upload temporary file. Extraction previews remove
that input in `finally`. Final submission preserves the temporary source until
normal document storage can use it; PHP request cleanup owns remaining upload
temporaries. Failed scans create no persistent/public copy or OCR records. Process diagnostics,
paths and extracted text are not logged or included in failure responses.
The initial parser recognizes one unambiguous canonical letter/two-digit,
two-digit, six-digit license number and explicitly labelled valid year-first
expiration dates (`YYYY-MM-DD` or `YYYY/MM/DD`). This extraction pattern is narrower than editable metadata validation. Under the
mandatory completeness rule, unsupported layouts, ambiguous dates and uncertain
characters require a replacement/retake rather than manual-only acceptance. PSM/layout and preprocessing improvements require real-image
accuracy testing before adoption.

The mobile service uses existing bearer injection and FormData handling, a
25-second response timeout, and no automatic fallback retry for this POST. The
editor previews suggestions before applying them; fields remain editable after
application. Image changes, consent withdrawal and unmount cancel/discard pending
results. Reading disables competing edits/submission. Offline/server failures
block acceptance until checking succeeds; successfully detected values remain
editable. Existing gallery selection remains available alongside the guided license camera
described below. Automated quality thresholds, OCR preprocessing and web
comparison UI remain future work, not implemented features.

### Server setup and acceptance

Install Tesseract and English trained data on the Laravel host/container. For
Debian/Ubuntu: `apt-get install tesseract-ocr tesseract-ocr-eng`; for a macOS dev
host: `brew install tesseract`. Provision through the host's normal deployment
process. `TESSERACT_BINARY` in `backend/.env.example` defaults to `tesseract`; use
an absolute executable path if PHP's PATH differs from the interactive shell.
Verify `tesseract --version` and `tesseract --list-langs` as the PHP worker user,
then refresh Laravel configuration normally. No new Composer dependency or queue
worker is needed for this bounded synchronous version. Confirm host execution,
request/upload limits and timeouts, and restrict host capacity before public use.

At initial implementation, the inspected development host had no Tesseract executable;
see the subsequent local installation check below. Automated service
checks fake process output; they do not establish OCR accuracy. Physical Android
capture/upload, real Philippine license layouts, dark/glare/blur images, slow
networks, cancellation and customer correction still need acceptance testing.
Existing final-upload public storage remains unchanged; extraction uses only
private temporary input. Public document-link protection is a separate unresolved
storage concern, described in the current privacy notice.

Sources: `backend/app/Http/Requests/Document/ExtractLicenseRequest.php`,
`backend/app/Http/Controllers/Api/Mobile/LicenseOcrController.php`,
`backend/app/Services/LicenseOcrService.php`, `backend/config/ocr.php`,
`backend/routes/api.php`,
`mobile-frontend/forms/profile/ProfileDocumentVerificationForm.tsx`,
`mobile-frontend/services/api/document.service.ts`, and
`mobile-frontend/validation/profile/license-ocr.ts`.

Verification: targeted extraction/parser/existing document-contract Pest checks
passed (41 tests, 155 assertions); mobile service/schema/profile checks passed
(9 tests), mobile TypeScript, lint and Android Expo export passed using available Node 24. System Node
25 cannot start because its simdjson dynamic library is missing. Global Pint has
an existing failure in `database/migrations/2026_11_11_210000_add_owner_and_admin_invitations.php`;
the scoped OCR PHP formatting check passed. Full `composer test` passed (1570 tests, 12106 assertions). `git diff --check`
passed. Android UI and real Tesseract checks remain pending.

### Name and address suggestions — 2026-11-26

The extraction response and mobile preview now include nullable `full_name` and
`address`. The parser recognizes explicit Name/Full Name and combined Last Name,
First Name, Middle Name/Initial headings, preserving printed name order rather
than guessing which words belong in profile fields. Address capture accepts up
to three nonempty lines and stops at recognized subsequent license-field labels.
Conflicting candidates, unlabelled text and oversized values remain null.
The preview shows these fields for customer review only; Use number and date
applies only those existing document fields. Profile identity/address and Staff
approval are unchanged. No extracted name/address is persisted or sent in final
document submission. This avoids replacing the structured current profile address
with a possibly older printed license address. These bounded parsing heuristics
still require real license accuracy acceptance; they cannot authenticate a card.


Name/address verification: focused OCR parser/API checks passed (21 tests, 58
assertions); mobile OCR service/schema checks passed (4 tests), together with
TypeScript, lint, scoped PHP formatting and Android Expo export. Device UI and
real-image Tesseract accuracy remain unverified. Full `composer test` passed
(1572 tests, 12116 assertions), and `git diff --check` passed.


Manual correction follow-up — 2026-11-26: Name on license and Address on license
are now editable preview controls, including when extraction returns empty fields.
Applying number/date suggestions leaves these corrections visible. Number and
expiration date retain their existing editable validated submission controls;
failed extraction never blocks manual document submission. Name/address preview
corrections remain temporary and are not saved to the profile or document record.

Manual correction checks: mobile TypeScript, lint, four OCR service/schema tests
and `git diff --check` passed. Physical Android UI verification remains pending.


### Local Tesseract installation check — 2026-11-26

The developer installed Homebrew Tesseract 5.5.4. Direct executable/version and
language checks passed (`eng`, `osd`), and bootstrapped Laravel CLI invoked the
real configured executable through `LicenseOcrService` without configuration
changes. A clean synthetic Arial image returned all four expected fields in
approximately 0.30 seconds and the request image was removed. An earlier bitmap
font synthetic image returned the correct name, address and expiration date but
no license-number candidate; no uncertain character was silently corrected.
These are local synthetic service checks, not representative license accuracy,
HTTP-worker deployment, Android integration or production-host acceptance.
Real consented Philippine license photos and physical Android checks remain next.


### Guided license camera — 2026-11-26

The front/back upload cards now offer **Take photo** alongside the existing
gallery picker. Each opens an Android camera modal with JamJade colors, a
license-shaped 1.586:1 guide, shaded surroundings, explicit capture, torch toggle
(default off), and Retake/Use photo preview. The selected side is in the title
and placement prompt. It does not automatically submit or invoke OCR; the
existing Read license details action and editable confirmation flow remain.

`expo-camera` ~17.0.10 and `expo-image-manipulator` ~14.0.8 are the Expo SDK 54
bundled dependency versions. `app.json` adds the camera plugin, explicitly enables
Android CAMERA, removes the earlier image-picker camera block, and disables
camera audio recording. Generated Android permissions confirm CAMERA is enabled
and RECORD_AUDIO stays blocked. Android remains the only mobile platform.
Expo prebuild can recreate an iOS script; it was removed after Android generation.
A fresh native build is required for installed development/preview APKs. Older
binaries without the native modules retain gallery uploads and show Update the
app when camera capture is selected; camera imports are lazy and capability-gated.

Camera access is requested only after the customer chooses camera capture and
presses Allow camera. Denied access offers retry; permanently denied access offers
Open settings. App foreground return refreshes permission state. The camera
unmounts while previewing a photo, backgrounded, closed or leaving the form;
the torch resets when backgrounded. Capture is guarded against duplicate taps,
unready cameras and closed-screen results. Mount/capture failures have retry or
gallery recovery. Insets are applied at the modal boundary for Android system UI.

The preview uses a bounded portrait 3:4 camera viewport and Android 4:3 aspect-fit
camera ratio. `getLicenseCrop` maps the visible guide through the corresponding
centered aspect-fit transform to upright image coordinates. An incompatible
capture whose visible guide would exceed the photo is rejected rather than
silently substituting a whole-image crop. This is guided framing, not card-edge
detection or perspective correction. Physical alignment across rear cameras
still needs verification. Images are orientation-processed, cropped, downscaled
to at most 1600 pixels wide, JPEG-compressed at 0.85 and checked against 5 MiB.
The full-size original is removed in `finally`. Rejected/retaken/closed previews
are deleted; Use photo transfers the cropped URI to the existing form/draft
flow. Captures stay in app cache, are not saved to the public photo library and
are not uploaded until the existing explicit OCR/submission action. Cache OS
eviction is the cleanup fallback when temporary deletion fails.

Sources: `mobile-frontend/components/profile/LicenseCamera.tsx`,
`components/onboarding/UploadDocumentCard.tsx`,
`forms/profile/ProfileDocumentVerificationForm.tsx`,
`lib/customer/license-camera.ts`, `services/documents/license-camera.ts`,
`app.json`, `package.json`, and the lockfile (paths relative to mobile frontend).

Checks: geometry/crop, native-resource/file cleanup failure paths and OCR
service/schema checks passed (9 tests). Mobile TypeScript, lint, Android prebuild,
Android bundle export and Expo Doctor (18/18) passed. Offline Expo dependency
comparison also passed with its offline reliability warning. No Android device
was connected (`adb devices` empty). Native Gradle assembly could not start
because this session cannot create the wrapper lock under the user's Gradle
cache. A fresh APK build, installation and physical front/back capture, crop
alignment, low-light/torch, denial/settings, retake/cancel/background, small-phone
and tablet acceptance remain pending. Brightness/glare/blur/readability gates
and automatic card detection are not part of this change.


Guided camera device launch — 2026-11-29: the developer built an isolated debug
APK using `scripts/android-camera-preview.init.gradle` (mobile-relative path).
Its package is `com.anonymous.jamjadecarrental.camerapreview`; it installs alongside
the differently signed existing app. After the user approved MIUI USB installation,
ADB installation succeeded and the development app loaded its welcome screen on
the Redmi Note 8 Pro. Metro runs on local port 8091 in CI mode (file watching off
because of the Mac watcher limit), and the local Laravel API on port 8000 is
forwarded over USB. Preview manifest and public vehicles API both returned 200.
Expo Go 58 was incompatible with SDK 54, so this check uses the native development
build. Original-app data was not cleared or uninstalled. Customer sign-in and
front/back camera/permission/crop/retake/OCR acceptance are left for the user's
interactive test; successful installation/launch does not verify those flows.


### Mandatory license-front completeness — 2026-11-29

The user requires both gallery and captured license fronts to be rejected unless
OCR returns name, address, license number and expiration date. This supersedes
the earlier optional OCR/manual-entry fallback. `LicenseOcrService::assertComplete`
now supplies one shared completeness rule. The extraction endpoint rejects any
missing field as `422 errors.document`; the final upload workflow re-runs OCR on
the actual `front_file` bytes and rejects incomplete reads as `422 errors.front_file`
before writing files or updating records. Client flags, typed metadata and prior
preview results cannot bypass this recheck. A failed replacement preserves the
previous document/approval/files and adds no submission privacy acceptance.
`LicenseOcrUnavailableException` yields a safe 503 rather than allowing a manual
bypass or returning raw process diagnostics.

New license uploads require `ocr_consent=1` and front JPEG/PNG image data, at most
5120 KiB and 6000 pixels per dimension, matching extraction input. Back uploads
and proof-of-address contracts are unchanged; these files do not contain the same
four front-side fields and are not subject to this completeness gate. Staff still
review the documents. The check establishes that the parser found fields, not
identity authenticity or guaranteed OCR correctness. The conservative supported
layout/date parser can reject readable documents it does not recognize; actual
license-format/lighting acceptance remains necessary.

`UploadDocumentCard` runs the same asynchronous validator before accepting gallery
selection and passes it to the camera confirmation. An incomplete gallery image
does not replace the selected image. Camera Use photo keeps the preview open with
the rejection message so the customer can Retake. Native preview ownership is
transferred only after a successful check; cancel/unmount aborts pending checks,
and interrupted/unaccepted captures remain under temporary cleanup. A successful
check is tied to the exact selected URI in the form, separate from the editable
suggestion state. Changing/removing the image or withdrawing consent invalidates
that check; restored drafts must be checked again. Submission is disabled and
explicitly guarded until the current front has passed. Name/address remain
editable preview values; number/date remain editable submission fields. Manually
filling missing values cannot make an incomplete OCR response pass. The existing
Read license details action can recheck a restored image. Save later retains only
the ordinary draft, never a trusted OCR-passed flag.

Both extraction and final upload use the existing authenticated mobile service,
FormData, 25-second response timeout and disabled automatic write retries. No
migration, web review contract, role change or new native build is required for
this update. Older license-upload clients must update to send the new explicit
OCR consent and satisfy the server scan; accepted historical documents are not
retroactively rescanned.

Checks: 102 focused backend tests/734 assertions passed; full `composer test`
passed (1580 tests, 12148 assertions). Mobile TypeScript, lint, nine focused
camera/OCR tests and Android bundle export passed. Real local Tesseract accepted
a complete synthetic four-field image and rejected an otherwise readable image
missing its address; both submission-mode checks preserved the input until normal
request cleanup/storage. The rebuilt development preview was cold-reloaded on
the connected Redmi. Physical gallery/camera rejection and real license accuracy
remain for interactive acceptance. `git diff --check` and scoped PHP formatting passed.

Additional sources: `backend/app/Exceptions/LicenseOcrUnavailableException.php`,
`backend/app/Services/DocumentVerificationService.php`,
`backend/app/Http/Requests/Document/UploadDocumentRequest.php`,
`backend/app/Http/Controllers/Api/Mobile/DocumentController.php`,
`mobile-frontend/validation/profile/license-ocr.ts`, and the previously listed
camera/form/service sources. Tests cover each missing field, incomplete direct
uploads despite manually populated fields, consent/image-only input, unavailable
OCR and preservation of approved replacements.

### License rejection and retry follow-up — 2026-11-29

The customer must retry when the front scan cannot read all four required fields.
Gallery rejection leaves the image unselected (or retains a previously accepted
image); camera rejection keeps the captured preview open with the error and
**Retake** available. A failed recheck of the selected image or a final-upload
`front_file` rejection now clears its previous acceptance and disables submission
until another scan succeeds. Final-upload service failures show Laravel's safe
retry message instead of hiding it behind a generic upload failure.

The form reads current consent, document lock and navigation focus before
starting extraction, so a delayed gallery callback cannot use earlier permission.
Leaving the screen aborts extraction and closes camera/image previews. Camera
backgrounding cancels pending confirmation and discards late raw/cropped captures;
an interrupted scan never transfers photo ownership to the form. These changes
use the existing modules and request contracts; no native rebuild is required
for an APK that already includes the guided camera dependencies.

Sources: `mobile-frontend/forms/profile/ProfileDocumentVerificationForm.tsx`,
`mobile-frontend/components/onboarding/UploadDocumentCard.tsx`,
`mobile-frontend/components/profile/LicenseCamera.tsx`, and the new adjacent
form/camera `*.test.mjs` regression checks.

Checks: mobile lint (no warnings), TypeScript, 35 focused form/camera/OCR/profile
checks, Expo Doctor (18/18), Android bundle export, and 51 focused backend
OCR/document tests (197 assertions) passed. Full `composer test` passed (1592
tests, 12215 assertions), as did scoped OCR/document PHP formatting and
`git diff --check`. Global Pint still reports the existing formatting issue in
`backend/database/migrations/2026_11_11_210000_add_owner_and_admin_invitations.php`.
The broader mobile run passed 425/426 checks; the unrelated vehicle-image fixture
still expects seven images where the repository now has 42. Real license readability, camera framing and physical
Android gallery/capture/upload acceptance remain pending; mocked event-handler
and process tests do not establish those outcomes.

### Remembered document agreement and USB test API — 2026-11-30

Explicitly checking the document privacy notice now saves its current version in
Expo SecureStore under an account-specific key. Reopening Documents, restarting
the app and signing back into the same account on the same Android installation
restore that choice. Other accounts and older notice versions remain unchecked.
The existing Uncheck confirmation removes the saved choice; app uninstall/data
clearing also removes it. A temporary notice/contact fetch failure no longer
forgets an already saved choice, while an unsupported returned notice version
invalidates it. This is a device preference, not a new server acceptance record;
Laravel still records the version and timestamp for each successful submission.

Document navigation waits for secure restoration/saving before deciding whether
to open or redirect. The checkbox is disabled during storage operations, and
storage failures display retry guidance without silently accepting the notice.
No new package, native configuration or backend contract was added.

Sources: `mobile-frontend/lib/customer/document-privacy-agreement.ts` and its
adjacent regression tests, `components/profile/DocumentPrivacyNotice.tsx`,
`screens/profile/DocumentVerificationListScreen.tsx` and
`app/profile/documents/[documentId].tsx` (remaining paths mobile-relative).

The connected Redmi's camera-preview app uses USB forwards for Metro 8091 and
Laravel 8000. The installed Expo development environment merges `.env` modules
over shell values in its virtual client environment, so a shell-only API override
left the phone reaching an older server without `license-extraction`. The local,
gitignored `.env.development.local` now selects the USB loopback API; the existing
production environment is unchanged. Verify the served development bundle after
Metro cache reset, rather than relying on its startup environment log. The local
extraction route is registered and rejects unauthenticated requests with 401
(not 404); authenticated physical extraction still requires customer testing.

Checks: mobile lint, TypeScript, 28 focused agreement/form/camera/OCR tests,
Android bundle export and `git diff --check` passed. Agreement tests cover new
runtimes, account isolation, explicit unchecking, old versions, concurrent reads,
late account-specific reads, storage failure/retry and invalid-notice blocking. Phone checkbox persistence
and actual license-image acceptance/rejection remain interactive checks.

### Guided license submission and saved details — 2026-11-30

The Customer license route now separates viewing the submitted document from
editing it. Submitted licenses show four saved fields, front/back image viewers
and one status badge. Verified/rejected documents offer **Edit & resubmit** at the
bottom; Pending remains read-only until Staff reviews it. Historical documents
without saved name/address show empty-value markers rather than copying profile
identity. The submitted snapshot is kept separately from the editing draft.

New submissions and Edit & resubmit open **License front**, followed by
**License back**, then **Review license**. Camera capture and Choose image share
the same automatic front OCR check. All four fields must be read before advancing
to the back; back acceptance uses the existing image selection/capture file checks,
not a fabricated rear-side OCR result. Capture/selection immediately checks and
advances on success. A rejected candidate stays on its step with one Android
dialog offering Retake, Choose image or Retry. The capture header and Android Back
return from back to front; review also offers Change front/back. Reusing unchanged
accepted images preserves manual corrections. Replacing the front scans again
and fills a fresh set of details. There are no Read license details, Use number
and date, duplicate field summaries or upload controls in the submitted viewer.

Review contains editable Name, Address, License number and Expiration date, plus
front/back previews and Submit/Cancel. Corrected name/address are document facts,
not edits to account/profile identity. Laravel `UploadDocumentRequest` now requires
`full_name` (trimmed string, maximum 200 characters) and `address` (trimmed string,
maximum 500) for new license uploads; non-license uploads exclude these fields.
The mobile `getCustomerDocumentSchema('driver-license')` mirrors both fields,
existing number/future-date validation, and required image presence. Picker/camera
limits remain in their existing native helpers; Laravel validates actual file
bytes and repeats the mandatory front scan before persistence.

`2026_11_30_000001_add_license_holder_details_to_customer_documents_table` adds
nullable TEXT columns `full_name` and `address` to `customer_documents`, using
Laravel encrypted casts. Nullable columns preserve historical records; no data
backfill or inferred identity is performed. `DocumentResource` exposes `fullName`
and `address` separately from its nested customer/profile facts. Mobile services,
types, the customer store and Staff verification mapping/readout consume the
updated response. Staff can compare submitted license identity with the existing
profile and images within the same verification dialog.

Only a successful final upload replaces the stored document and changes it to
Pending. Cancel, capture failure or failed final scan preserves the previous
submission, approval and privacy-acceptance records. A server front-image failure
returns to front and invalidates the scan; a rear-file failure returns to back.
Review field errors appear on their inputs once; other action failures use a
single dialog. Duplicate submission is guarded. Closing/leaving cancels scans;
captured temporary ownership is transferred only on acceptance and cleaned when
the form ends. Gallery originals are never deleted. A late upload response is
account-scoped before updating the shared customer store.

Ownership: `screens/profile/LicenseDocumentScreen.tsx` composes submitted viewing
and `forms/profile/LicenseDocumentForm.tsx`; `hooks/profile/use-license-document-form.ts`
owns requests/RHF behavior, `lib/customer/license-document-flow.ts` owns guarded
stage transitions, and `components/profile/LicenseCamera.tsx` owns native capture
and chooser interaction. `DocumentImagePreview` and `DocumentScreenHeader` reuse
the existing document card, modal, typography and navigation treatments. The
existing generic upload card/form continues to serve Proof of Address.

Checks: full backend suite passed (1603 tests, 12277 assertions), including 11 new
submission-detail tests; scoped PHP formatting passed. Mobile lint, TypeScript,
38 focused flow/camera/viewer/service/profile tests and Android export passed.
The broad mobile run passed 449/450 checks; the existing vehicle-image fixture
still expects seven assets where the source map has 42. Web lint, TypeScript,
the verification mapping regression and production build passed. The targeted
migration was applied to the local development database. No new native package
or APK rebuild is required. The phone disconnected before the refreshed flow
could be checked; real-license OCR, camera framing and interactive Android
front/back/review/submit acceptance remain pending.

Global Pint continues to report the pre-existing formatting issue in
`backend/database/migrations/2026_11_11_210000_add_owner_and_admin_invitations.php`;
the changed PHP files pass their scoped check.

Later device check (2026-11-30): the Redmi reconnected and the camera-preview app
was cold-launched with the updated development bundle over USB. The served
bundle includes Review license/Change front and excludes Read license details.
The customer subsequently reported an unreadable scan; no exact missing-field
message or consented image was supplied for diagnosis. Real-license layout and
OCR accuracy acceptance remain pending. The current strict parser can reject
clear images when Tesseract's text layout does not match its field patterns;
no parser accuracy improvement is claimed by the UI change.

### License OCR column recognition — 2026-12-01

A consented local image reproduced the reported rejection: the existing plain-text
parser found the number but could not associate the name, address and expiration
date with their printed headings. Security-pattern artifacts damaged headings
and mixed unrelated column text into Tesseract's line output.

`backend/app/Services/LicenseOcrService.php` now retains the existing plain-text
fast path and makes one TSV fallback pass only when a required field is missing
or ambiguous. Both host processes use English/PSM 6 and share the existing
15-second timeout budget; a complete first pass launches no retry. Engine failures
still return the safe 503 response. Successful but incomplete/ambiguous reads
still return 422 and require another front image.

`backend/app/Support/LicenseOcrLayoutParser.php` reads bounded, page-one TSV word
boxes in memory. Ordered name-part headings, Address and the expiration heading
anchor nearby value rows. Relative positions, subsequent field headings,
word-size limits and separated text clusters exclude neighboring columns and
portrait/security artifacts. Small spelling errors are tolerated only in known
printed headings. Selected value words require minimum confidence 35 and mean
confidence 60; the major heading anchors require 60. These are conservative
heuristics, not calibrated accuracy scores. Numbers retain the exact existing
format, dates must be calendar-valid and year-first, and no character substitution
is performed in customer values. Different candidates within or between passes
remain ambiguous rather than choosing one.

The extraction API and final-upload recheck use the same service. All four fields
remain mandatory before advancing, corrections remain available at Review, and
only a successful final submission becomes Pending. Existing consent, throttling,
temporary-image cleanup, private response headers and persistence behavior are
unchanged. No new dependency, environment variable, migration, mobile API contract
or APK rebuild is required. Raw text/geometry remain private and transient; the
supplied image and its identity values were not added to source or fixtures.

Verification uses entirely synthetic TSV in
`backend/tests/Support/LicenseOcrLayoutFixture.php`, with parser regressions in
`backend/tests/Unit/LicenseOcrLayoutParserTest.php` and API/submission cases in
`backend/tests/Feature/Api/Mobile/LicenseOcrTest.php` and
`LicenseSubmissionDetailsTest.php`. The focused run passed 61 tests / 211
assertions, covering damaged headings, multiline addresses, neighboring columns,
relative scaling, low-confidence values, invalid dates, conflicting readings,
malformed output, fallback failure, request cleanup and final Pending submission.
The real local Tesseract 5.5.4 check read all four fields from the supplied image
in approximately one second, preserving the original and creating no document
record. The connected Android phone, development API and Metro were reachable.
The completed backend suite passed 1,635 tests / 12,388 assertions. Scoped Pint
and `git diff --check` passed; global Pint still reports only the pre-existing
formatting issue in
`backend/database/migrations/2026_11_11_210000_add_owner_and_admin_invitations.php`.

This validates one supplied front image and synthetic failure cases. Other card
layouts, glare, rotation and device capture conditions still need physical
acceptance; readable suggestions may need manual correction at Review. Interactive
front/back/review/submit testing of this fix on Android remains pending.

### License DL Codes — 2026-12-02

The optional-code behavior in this dated section is superseded by the required
DL Codes rule below (2026-12-04). Historical records remain nullable/readable.

DL Codes is an optional license document fact. Initial extraction attempts to
transcribe the explicitly labelled codes from plain text or the existing word-box
fallback. When the four required fields are complete but codes remain unreadable,
one optional PSM 3 automatic-layout pass reads only code candidates. It shares the
existing 15-second deadline, preserves conflicting candidates as uncertain and
does not turn an otherwise complete scan into an error when unavailable. Printed
codes are not repaired with guessed letters/digits. This transcribes the document;
it does not implement a vehicle-category eligibility policy.

The existing Front → Back → Review form adds **DL Codes (optional)** using the
existing `FormInput`. OCR fills it when available; customers can correct or enter
it manually. Unchanged accepted front images preserve corrections, while a new
front resets the draft from its scan. The four required OCR fields remain name,
address, number and expiration. Missing codes alone never block scanning or final
submission. The submitted mobile viewer and web Self-Drive Verification document
details display the saved codes, using an empty marker for historical/missing data.

`UploadDocumentRequest` accepts license-only `dl_codes` as an optional nullable
string, trims it and limits it to 100 Unicode characters. Other document types
exclude the field. Mobile `documentVerificationSchema` and
`getCustomerDocumentSchema('driver-license')` mirror those client-verifiable rules;
the document service maps `driverLicenseDlCodes` to `dl_codes`, and server field
errors map back to that input. No allowed-code enum or extra manual-entry format
restriction is imposed. The final front-image recheck still requires the original
four fields before persistence.

`2026_12_02_000001_add_dl_codes_to_customer_documents_table` adds nullable TEXT;
`CustomerDocument` encrypts it like name/address and `DocumentVerificationService`
saves the corrected submitted value, normalizing blanks to null. `DocumentResource`
returns `dlCodes`. Mobile API types/customer-store hydration and the web verification
types/service carry it to their existing details layouts. Existing rows are not
backfilled. No package, native permission or APK rebuild is added.

Verification: the full backend suite passed 1,653 tests / 12,439 assertions.
The 79 focused backend tests / 262 assertions passed, covering labelled
code extraction, low confidence, conflicts, optional-pass failure/timeout,
corrected encrypted persistence, nullable historical records, validation and
exclusion from other document types. The 28 focused mobile checks cover mapping,
manual corrections, unchanged-image reuse, field errors, optional values and
Unicode length limits; the web verification mapping regression passed. Both
frontends passed lint and TypeScript; the web production build and Android export
passed. Changed PHP files passed scoped Pint; global Pint still reports only the
pre-existing invitation-migration formatting issue noted above. The targeted
migration was applied to the local development database.

A private local Tesseract check on the supplied image read all five fields,
including four DL Codes, in approximately 1.6 seconds. Only presence/count/timing
were reported; no identity text or image fixture was saved and the original file
was unchanged. This is one-image acceptance, not a general accuracy measurement.
Interactive Android form/verification acceptance remains pending: the Android
phone was disconnected and the earlier development servers were no longer
running at the final device check. Native/iOS parity is not established by these
JavaScript and export checks.

### Registered identity comparison — 2026-12-02

The Self-Drive Verification license section now places **Registered details**
beside **License details** using the existing responsive metadata layout. The
registered group shows the account name, current age, registered birthdate and
profile address. The license group shows the submitted name, address, number,
expiration and DL Codes, followed by the existing front/back viewers. Small
screens stack the groups; missing facts show an empty marker. Registered age is
calculated from the profile birthdate by Laravel; license birthdate/age OCR is
not added by this change, and Staff can compare the displayed birthdate with the
license image. Comparison is manual and does not change approval or eligibility.

`SelfDriveVerificationController::show` now attaches the already-loaded customer
and profile to each document's `user` relation before serialization. Previously,
the existing `DocumentResource.customer` shape could be null on this route because
the inverse relation was not hydrated. Reusing the loaded parent supplies its
name, age, birthdate and address without another query per document. No request,
schema, response-key or mobile contract changes are required. Registered facts
remain separate from the editable, encrypted submitted license facts.

Sources: `backend/app/Http/Controllers/Web/Admin/SelfDriveVerificationController.php`,
`backend/app/Http/Resources/DocumentResource.php`, and
`web-frontend/src/modules/management/verification/VerificationModule.tsx`.
The completed backend suite passed 1,655 tests / 12,453 assertions.
The backend review regressions verify Staff access, correct registered age and
address, distinct submitted identity, nullable profile facts and unchanged
document state. The web service regression verifies independent profile/license
mapping, including age and birthdate. The focused backend run passed 17 tests /
156 assertions; scoped Pint and `git diff --check` passed. Web lint, TypeScript,
the service regression and production build passed. Synthetic component renders
confirmed the populated and missing-profile groups keep registered and license
values separate; these are not live browser or responsive-layout acceptance.
Global Pint still reports the same unrelated invitation-migration formatting
issue. Live browser comparison and physical document review remain pending.

### Required DL Codes and document review layout — 2026-12-04

The operator now requires DL Codes, superseding the December 2 optional rule.
`LicenseOcrService::assertComplete` requires all five fields: name, address,
license number, expiration date and DL Codes. The extraction endpoint rejects
missing/uncertain codes as `422 errors.document`; the final submitted front is
rechecked and rejects them as `422 errors.front_file`, even if codes were typed
manually. The existing bounded automatic-layout codes read remains within the
same processing deadline; an unavailable codes read cannot produce a complete
scan. Base OCR execution failures remain a safe 503. No guessed codes or new
vehicle-category eligibility rule is introduced.

`UploadDocumentRequest` requires a trimmed, nonempty license-only `dl_codes`
string with at most 100 Unicode characters. Mobile `documentVerificationSchema`,
`getCustomerDocumentSchema('driver-license')` and `completeLicenseOcrFieldsSchema`
mirror the new requirement. The existing Review field is labeled DL Codes, and
Laravel field errors still map to that input. Other document types exclude it.
Historical null values remain viewable; no data backfill, approval invalidation,
database migration or server/runtime installation change is included.

Self-Drive Verification now places Registered details in its own bordered section
above Emergency contact, using the existing section spacing/typography. The
authorized detail-only `SelfDriveCustomerResource.registeredDetails` response
contains name, age, birthdate and address directly from the registered account/
profile, even without a submitted license. It is omitted from lists. The web
service/types preserve it separately from license facts, which stay in the
license section. Missing historical profile facts show an empty marker.

Submitted-image dialogs fit the image aspect ratio within the viewport. The web
viewer removes the fixed image-dialog height, preserves the complete image and
keeps the existing bounded PDF viewer. Mobile `DocumentImagePreview` uses loaded
image dimensions, safe-area bounds and the measured header height through
`lib/customer/document-preview.ts`; the frame grows with the fitted image rather
than filling the screen. Loading/error/retry, close controls and backdrop close
remain available. Existing preview, dialog and bordered-detail components are the
visual precedents; no dependency or native permission was added.

Verification: full `composer test` passed 1,663 tests / 12,526 assertions; 109
focused OCR/upload/review checks passed. Twenty-five focused mobile checks and
the web verification service check passed. Web/mobile lint and TypeScript,
Next.js production build, Android/iOS JavaScript exports, scoped Pint and
`git diff --check` passed. The broader mobile source/validation selection passed
571/572 tests, with the existing vehicle-image count mismatch (42 versus 7).
Full Pint still reports only the existing invitation-migration formatting issue.
An isolated local browser rendered the actual review sections and image-dialog
JSX/shared primitives with built CSS and synthetic portrait/landscape documents:
registered details precede emergency contact, the frame follows the image at
390px/1280px without overflow, and images remain uncropped. This is layout
verification; real-photo recognition, updated native viewer/permissions and
hosted acceptance remain pending. No hosting configuration or services changed.

### License capture recovery actions — 2026-12-04

`mobile-frontend/components/profile/LicenseCamera.tsx` now offers Retake and
Choose image from gallery after a rejected scan or failed capture. The rejected
preview hides Continue so it cannot resubmit the same failed image. Retake
discards an owned temporary photo and remounts the camera; choosing a new image
runs the existing automatic check and preserves the gallery original. Camera
mount recovery uses Retake, and gallery picker recovery uses the explicit gallery
label. The non-camera fallback in `forms/profile/LicenseDocumentForm.tsx` uses
the same gallery label. Permission Settings actions and cancellation remain.
Submitted-document image loading recovery is unchanged.

Verification: 26 focused camera, crop and license-form checks passed, including
failed-scan gallery replacement and a new capture after Retake. Mobile lint,
TypeScript, Android/iOS JavaScript exports and `git diff --check` passed. Physical
camera/gallery acceptance of the updated app remains pending; no native settings,
backend contracts or hosting services changed.

### Cash receipt authorization — 2026-12-04

Owner/Staff with `manage bookings` can receive an existing pending cash request
through the Bookings/History Payment tab and menu. This records an exact payment,
not a pricing adjustment: it requires no new Owner email-code flow. Laravel's
Form Request, route role/permission guards and `CashPaymentService` enforce the
same boundary. Technical Admins, Customers and Drivers cannot mark cash received.
Customers/Drivers may request and withdraw only their own unreceived cash; those
requests count no money. Receipt audit retains the receiving staff and server
time, with optional notes. Existing pricing, refund and correction verification
requirements remain intact. See the [cash lifecycle](booking-rental-lifecycle.md#cash-down-payments-and-settlement--2026-12-04)
for the shared payment contract and verification.


### License review field layout — 2026-12-04

Completed queue item: remove the redundant **License details** subheading and
organize the submitted-license facts in three columns within the existing
Driver's License section. `VerificationModule.tsx` reuses the adjacent document
metadata grid's spacing, typography and responsive breakpoint: Name, License
number and Expiration date occupy the first row; Address spans two columns and
DL Codes occupies the third below. Below the `sm` breakpoint every field stacks.
`min-w-0` and wrapped values retain long names/addresses without horizontal
scrolling. Existing empty markers, document status, submission/review metadata,
images and approval/rejection controls retain their behavior. This is a web
presentation change with no submission schema, API, permission or mobile change.

Verification: web lint, TypeScript, production build, the existing verification
service test and `git diff --check` passed. An isolated browser rendered the
actual document-section JSX with shared Badge/Button/status components, built
CSS/Poppins and synthetic records. Desktop/768px showed three columns; 390px
and 320px stacked without overflow, including long values and missing facts.
The missing-document state stayed readable. Image previews were omitted in this
fixture; no live document or approval/rejection action was exercised.

## Self-drive rejected review filter — 2026-12-07

Self-Drive Verification now displays **Rejected** wherever the shared customer
review badge previously displayed Needs correction. The existing document status
`rejected` is reused; no persisted status, migration, eligibility rule or
approval/rejection workflow is added. The existing response summary key
`needs_correction` remains unchanged for current consumers.

The status dropdown adds Rejected, mapped by the existing verification service
to `eligibility=rejected`. `ListSelfDriveCustomersRequest` accepts that filter;
`SelfDriveVerificationService::filterCustomers` selects customers with a rejected
required Driver's License or Proof of Address. Historical passports and deleted
documents do not match. A customer appears only once even when both required
documents are rejected. Existing Pending filtering still excludes customers with
a rejected required document, matching the badge precedence. Resubmission removes
the customer from Rejected once no required document remains rejected.

Sources: `backend/app/Http/Requests/Admin/Document/ListSelfDriveCustomersRequest.php`,
`backend/app/Services/SelfDriveVerificationService.php`, and the web
`VerificationModule.tsx`, verification service filter types and mapping.

Verification: 19 focused backend document/queue tests (185 assertions) and both
web verification service tests passed. The complete backend suite passed 1,755
tests (13,299 assertions). Web lint, TypeScript and production build passed;
changed PHP files passed Pint. The actual React module with synthetic
services was checked in desktop and 390 px layouts for the Rejected badge,
dropdown selection, filtered rows, combined search, empty results and absence of
the old visible label or horizontal overflow. No live documents were reviewed
or changed. Backend and web deployment are required together; no mobile build
or database migration is needed.

### Proof of Address upload validation — 2026-12-09

Proof of Address accepts a front file without OCR consent or a back file; OCR
consent remains required for driver's license submissions. The Laravel upload
request excludes the OCR field for other document types, and the mobile form
shows the server's specific validation message when a submission fails. The
front-only regression and license OCR tests passed (54 tests); the hosted server
must receive the backend fix before affected uploads can succeed.
