# JamJade Mobile Agent Guide

This guide applies to `mobile-frontend/` together with the repository-root
`AGENTS.md`. The app is an Expo SDK 54 customer application with a small
assigned-Driver surface that talks to the Laravel API. Read the exact
[Expo SDK 54 documentation](https://docs.expo.dev/versions/v54.0.0/) before
writing any code. For Expo configuration or native-facing APIs, consult the
same exact versioned documentation before making the change.
For telematics and RC research, read `../docs/telematics-master-plan.md` before
writing code. It is the single active domain guide; archived documents are
historical evidence, not coding instructions.

Android is maintained. The full iPhone/iPad parity target was reopened on 2026-12-01; standalone launch and public catalog browsing are confirmed on the first iPhone. Maps, checkout and the iOS rental GPS adapter still require physical acceptance. Shared native iOS calibration and existing-model feature transfer are implemented with pending backend rollout and physical acceptance; do not bypass their release/resume prerequisites. Mobile-browser support remains retired. Keep the separate Next.js website and shared Laravel contracts intact. Do not remove historical platform values from API read types or stored research records. See `../docs/android-only-mobile.md` for scope, source paths and verification gates.

Expo SDK 54 native generation can recreate an iOS launch script even with
`--platform android`. Preserve the maintained Android and iOS scripts and
`platforms: ["android", "ios"]`; remove only an unintended browser script
with `npm pkg delete scripts.web`. Review package changes after generation.

## Architecture And Ownership

- `app/` contains Expo Router entries and route groups. Keep route files small;
  substantial screen modules belong in `screens/<domain>/`; reusable
  presentation belongs in `components/`, form behavior in `forms/`, and
  domain/network behavior in hooks or services.
- `components/common/` owns reusable fields, screen frames, and shared layout;
  `components/ui/` owns reusable controls; domain presentation belongs in the
  nearest `components/<domain>/` folder.
- Customer and Driver navigation reuse the floating tab bar and header contract:
  `components/navigation/FloatingBottomTabBar.tsx`,
  `components/navigation/CustomerBottomTabBar.tsx`,
  `components/customer/CustomerTabScreen.tsx`,
  `components/customer/CustomerTabHeader.tsx`, and
  `components/auth/LogoutHeaderButton.tsx`. Keep route-group layouts as tab
  configuration and role gates rather than duplicating these shells.
- `forms/<domain>/` owns data-submitting forms. Their Zod schemas live in
  `validation/<domain>/`; use React Hook Form with `zodResolver` and map
  Laravel `422` errors back to fields.
- `services/http/` owns API base-URL selection, request/response handling,
  API errors, bearer-token injection, and SecureStore-backed token persistence.
  `services/api/` owns domain endpoints, request mapping, and response types.
  Screens and visual components must not call `fetch` or construct backend URLs.
- `modules/backend-network` owns the Android app-only encrypted DNS fallback.
  Its config plugin allowlists exact configured HTTPS backend hosts; normal DNS
  remains first. Preserve the credential-free Google lookup, bounded TTL/cache,
  default TLS checks and ordinary network failure handling. Never widen it to
  unrelated domains, hardcode backend IPs or change phone-wide DNS settings.
- `providers/AuthProvider.tsx` owns session restoration, current-user state,
  sign-in, sign-out, and account credential transitions. Customer API routes use
  Sanctum bearer tokens; never move the token to general-purpose storage.
- `lib/` owns domain helpers and local state adapters. Keep booking totals,
  payment callback parsing, profile/document mapping, and telematics setup
  ordering there rather than in route components.

The backend remains authoritative for authorization, document state, booking
availability, delivery quotes, telematics eligibility, and all persisted data.
Mobile validation improves feedback but does not replace Laravel Form Requests.
Read `../docs/project-status-and-roadmap.md` and the domain documents linked in
the root guide before changing a cross-application contract.

## Authentication, Account Forms, And Callbacks

- Public mobile auth is `POST /mobile/register` and `POST /mobile/login`;
  authenticated requests use `auth:sanctum`, `active_user`, and the mobile API
  throttle. Keep mapping in `services/api/auth.service.ts` and forms in
  `forms/auth/`.
- Account credentials are separate from personal profile/onboarding saves.
  `forms/account/ChangeEmailForm.tsx` uses
  `validation/account/schemas.ts` and `services/api/account.service.ts` for
  `PUT /mobile/account/email` (new email plus current password). The password
  form uses the same layers for `PUT /mobile/account/password` (current
  password, new password, and confirmation). A successful password change
  revokes mobile tokens, clears the local session, and routes the customer to
  sign in again. Preserve server error mapping and the existing sign-out flow.
- PayPal return and cancellation URLs are built in
  `lib/payments/paypal-callbacks.ts`. `app/+native-intent.ts` consumes the
  `mobilefrontend://paypal/...` callbacks so the shared Custom Tabs handler at
  `services/payments/paypal-browser.ts` can resume the payment screen without
  navigating to a callback route. `hooks/use-paypal-browser.ts` owns screen
  cleanup; retain interrupted balance/Driver orders for retry and never abandon a
  capture whose result is uncertain. Initial booking checkout opts into guarded
  unpaid-booking cancellation on browser close/cancel or payment-screen exit.
  Keep the callback paths and the scheme in `app.json` synchronized; never put
  authentication credentials or Sanctum tokens in a public URL. Provider order
  references may appear in the allowlisted callback URL because the payment
  screen validates the pending checkout with Laravel before capture.

## Telematics And RC Research

The shared iOS rental/calibration selector uses `JamJadeIosMotionRuntime` with
protocol 5 and `ios_core_motion_canonical_v1`; Android protocols 4/2 are unchanged.
Reuse the existing pinned 35-feature model and Customer/Driver screens. Use the shared
Collect/Recordings workflow for the explicitly authorized iOS Admin research parity
target (2026-12-05). Do not create a second iPhone UI or request new training collection.
The old native local-original files remain preserved. Backend rollout, physical
axis/mount accuracy and runtime acceptance remain gates in the central guide.

The central guide owns exact current boundaries and the agreed target pipeline.
Keep the native abstraction behind `services/telematics/` and platform-specific
local module adapters; presentation components must not own sensors or network calls.
The bounded iOS motion/GPS check is diagnostic only: never use its counts/timing
as calibration evidence, recording originals, accepted alignment or classifier input.
Its GPS mode requires separate explicit agreement and Always access, stores no
coordinates and stops with the check; do not start it from status polling or setup reads.

- The earlier iOS local recording pilot retains encrypted local Core Motion
  protocol-3 originals with explicit GPS + motion consent. Keep its source/units,
  separate clocks, segment/gap flags, owner lease/Keychain boundary, no-auto-resume
  recovery and confirmed deletion intact. The shared adapter now exports newly bound
  recordings through the explicit protocol-3 upload contract; old unbound originals remain unchanged. Never disguise iOS files as Android protocol 2.
  Accepted calibration remains separate; see the central guide for current processing/monitoring gates.
- Current Self Drive and With Assigned Driver setup remains server-gated through
  the handover read model. Preserve the six readiness checks, two consented
  foreground calibration captures (stationary then forward reference), attempt history, operator/assignment checks,
  server-time gates, and authorized rental release. Staff/Admin retains release; the current arrived assigned Driver can also explicitly start their own eligible With Assigned Driver rental. Research trials do not
  require customer bookings or rental-release exceptions.
- Current calibration submits bounded summaries only. Current post-release GPS
  uses a separately consented app-wide foreground or explicit background collector;
  the readiness task stays inert. Prepared one-use startup and local Stationary
  resume checks do not imply cold start or automatic recovery after Stop/runtime loss.
  A separate consented native RC rental motion collector now attaches feature
  segments to the existing released trip. Its physical rental acceptance and
  dynamic remount realignment remain pending; use the central rental motion contract.
- Current Admin Collect uses the local Kotlin v2 recorder with encrypted durable
  checkpoints, unlabeled saves, recovery and metadata review. Adapter 1.2.0 adds
  verified bounded exports, explicit resumable upload and encrypted transfer receipts.
  The web inspector reads v2 original channel windows and historical v1. Adapter 1.3.0 adds Collect/Recordings, encrypted session/mount/context/observation sidecars and bounded consented foreground setup evidence. Main mobile v1 Data is retired; historical APIs/data remain. Setup results remain pilot/inconclusive, not accepted alignment. Automatic background upload, preprocessing/dataset export,
  AI, reports and scores remain pending. Short Redmi smoke checks do not establish
  long-duration or interruption reliability.
- Implement native collection/storage/processing independently of screen JS when
  adding lock-screen recording. Preserve explicit consent, visible recording state,
  stop/recovery, account cleanup, and protocol/source/unit provenance. Do not
  reinterpret existing Expo readings as direct Android measurements.
- Automatic direction handling is required in operation. Observer direction and
  maneuver annotations are for training/evaluation only. Do not require a live
  Forward/Reverse selector or label uncertain data normal to hide failures.
- Guided maneuver capture requires a prior stopped/sealed nonempty local forward
  reference for the current session and mount. Preserve the native actor check
  and reference-first UI; local capture order is not accepted alignment. Historical
  originals remain inspectable and the legacy unbound protocol stays supported.
- Preserve current Customer/Driver bearer-token and restricted Admin research-token
  scopes. Raw data stays out of setup evidence, ordinary logs and public storage.
  Update Laravel contracts and matching Zod/types/services together.
- Consult the central guide's verification section and exact SDK 54 docs before
  native changes. A build/export or synthetic sensor test is not physical RC,
  background reliability or model-accuracy evidence.

## Native Configuration And Builds

- `app.json` owns the Expo Router, image picker, splash, SecureStore, location,
  media-library and development-client plugins, along with Android edge-to-edge and
  permission declarations. `app.config.ts` injects the Android Google Maps SDK
  key from `EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY`. This is public client
  configuration; restrict it to the Android package and signing SHA-1. iOS map
  views use the installed library's native Apple Maps provider and need no
  Google Maps iOS key. The `expo-sensors` plugin declares the iOS motion purpose
  string; this does not implement an iOS native recorder or prove background support.
- `.env.example` documents the supported public variables: optional
  `EXPO_PUBLIC_BACKEND_API`, `EXPO_PUBLIC_BACKEND_TUNNEL_API`, fallback timeout,
  and the Android Maps SDK key. Never commit `.env.local`, tokens, or unrestricted
  provider keys. LAN development derives the backend host from Expo; tunnel and
  installed builds need a reachable API URL ending in `/api`.
- The `development` EAS profile uses a development client and internal
  distribution for native debugging and live Metro updates. The `preview`
  profile creates an internal Android APK with JavaScript/assets bundled and no
  development client. Use the profile that matches the task; native plugin,
  permission, Maps-key, splash, icon, and bundled-asset changes need a new
  native build.

- iOS local builds use Xcode: `npm run ios:device` for development and
  `npm run ios:standalone` for a bundled Release build. A free Personal Team
  supports limited local device testing; EAS internal device builds use paid
  Apple signing and registered devices. The `ios-simulator` profile builds only
  for the simulator. See the platform guide before generating or installing.

## Typography, Layout, And Safe Areas

Apply the root guide's **Interface And User-Facing Copy** rules to every future
screen and scoped UI change within the current JamJade identity. Preserve the
established screen frames, typography, card shapes, icons, and interactions.
The refinement targets gradients and unnecessary copy; do not replace the
visual identity with a generic minimal design. Existing gradient assets and
verbose introductions are not patterns to extend.
Use solid `themeColors.primary` or the NativeWind `primary` token for blue
branding and primary actions. Shared logo, splash, and icon updates must use
the existing branding sync workflow and the native-build verification above.

Use one clear screen title, direct action labels, and descriptions only when
they explain a necessary rule or next step. Keep field guidance, record status,
and action consequences beside the relevant content. Preserve consent,
permission explanations, payment consequences, validation, and recovery steps.
Public welcome, sign-in, and registration screens retain their existing headings
and informational descriptions unless the user explicitly requests copy changes.
The solid-branding and timezone display rules still apply to those screens.
Do not add reminders, explanation panels, extra labels, or tooltips merely
because a feature is new. Show brief guidance only where and when it is needed
for the current task. Preserve established card and icon treatments; remove
redundant text and extra containers introduced by the change before reducing
text or touch-target sizes. Keep navigation and actions predictable without
forcing desktop layouts onto phone screens.

Constrain variable text beside controls with native flex sizing and allow rows
to grow vertically. Show complete values in detail views; cap preview lines only
when the full value can be opened or expanded. Keep field errors in normal flow.

RC research uses `components/research/ResearchControls.tsx` for its shared icon buttons
and centered disclosure dialogs. Reuse these within the feature; preserve its
opened-view Back behavior, contextual consent and 10-item counted pagination.
Research forms/cards opt into `density="compact"` on shared ActionButton and
SectionCard. The app-wide UI refinement also uses the shared layout tokens for
default cards and controls. Preserve the compact research variants. Header icons have
plain touch targets rather than decorative circular frames. Do not duplicate new
variants across individual research screens.

Urbanist is bundled under `assets/fonts/urbanist/` and loaded by
`expo-font` in `app/_layout.tsx`. The static faces and aliases in
`constants/font-families.json` and `constants/fonts.ts` back the `font-sans`
and existing NativeWind weight utilities. Do not add runtime font downloads or
component-local font families. Keep the license and font asset README beside
the files.

Shared spacing, control heights, radii, and text sizes live in
`constants/layout.json`, are exposed through `constants/layout.ts`, and feed
`tailwind.config.js`. Reuse `px-screen`, `p-card`, `rounded-card`,
`rounded-field`, and the existing `text-title`, `text-section`, `text-body`,
`text-caption`, and `text-button` roles where they fit. Keep validation text in
normal layout flow, use scrollable content, and apply safe-area insets at screen
or navigation/footer boundaries. Do not replace insets with fixed top or bottom
padding, and account for Android edge-to-edge behavior on sheets, keyboards, and
bottom actions.

Use the compact mobile baseline: 16 px screen gutters and section gaps, 14 px
card padding/corners, 10 px field/button corners, and 18 px sheet corners.
Controls retain a 48 px minimum height (44 px for compact/icon actions) and grow
with text. Prefer plain section icons, inline record metadata, and one surface
per group over nested pills, repeated icon backgrounds, and separate statistic
cards. Keep Urbanist, the semantic palette, readable text, and meaningful status
badges; circles remain appropriate for avatars, progress and selection indicators.

Separate metadata through aligned fields or main/supporting text instead of
middle-dot strings. Reuse `components/common/MetadataList.tsx` for compact labeled
groups and keep recording dates, durations, statuses and cached-status notes
distinct. Select options may show a separate description without changing their
values. Use ordinary sentences for instructions; retain scientific notation and
stored labels. Customer Profile keeps three separate Bookings, Spent and Joined
cards, with inline header icons and a numeric MM/DD/YYYY joined date.

## Verification

From `mobile-frontend/`, use the installed scripts and Expo tooling:

```bash
npm run lint
npx tsc --noEmit
npx expo-doctor
node --test $(rg --files lib services components forms -g '*.test.mjs')
npx expo export --platform android
npm start
```

Run the focused flow on Android when a change touches native
permissions, maps, callbacks, safe areas, or edge-to-edge behavior. The mobile
test foundation is not configured yet; establish it in a dedicated task before
adding Jest or React Native Testing Library tests. Do not run dependency or
native-schema mutation commands as part of documentation-only work.
