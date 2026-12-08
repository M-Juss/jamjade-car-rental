# Mobile platform scope


RC model-version compatibility — **2026-12-05**: updated Android/iOS native
uploaders support a server-pinned session model hash; legacy clients keep the
baseline. The shared research selector includes configured real-vehicle type
previews while RC remains the only recorder. Native builds, Android unit tests,
Swift pipeline/acknowledgment checks and both JavaScript exports passed locally.
Installing these builds and physically accepting training-version uploads on both
platforms remain pending. See the [central versioning contract](telematics-master-plan.md#rc-model-versions-and-real-vehicle-preparation--2026-12-05).

The shared iOS calibration/monitoring integration now uses the existing frozen
35-feature model through the Customer/Driver workflow. Protocol 5 explicitly
identifies canonical Core Motion; Android protocols remain unchanged. The first
iPhone rental test has initial functional acceptance, while full parity and the
latest completion-cutoff rollout/device acceptance remain pending. See the
[shared integration contract](telematics-master-plan.md#shared-ios-calibration-and-existing-model-integration--2026-12-02).

Current decision — 2026-12-01: preserve Android and implement full feature parity
on compatible iPhones and iPads in the existing Expo SDK 54 / React Native 0.81.5
application. Android remains maintained; iOS standalone launch and catalog browsing
are verified on the first phone, while broader feature acceptance remains pending.
Mobile-browser support remains retired. The
separate Next.js management website and Laravel API remain supported.

The original 2026-10-24 Android-only decision and dated evidence remain below
as history. This filename is retained to preserve existing documentation links.

Telematics and RC pipeline decisions are maintained only in the
[central implementation guide](telematics-master-plan.md). This document records
platform configuration and dated build verification, not an alternate AI roadmap.

## Tab header spacing — 2026-12-07

Customer Browse, Bookings, Telematics, Notifications and Profile now share
`tabHeaderTopSpacing` from `mobile-frontend/constants/layout.ts`, backed by
`constants/layout.json`. iOS removes the extra 10-point screen gap and retains
the header's 4-point internal gap after the actual top safe-area inset.
Android retains its existing 10 + 4-point spacing. Browse's guest header is
unchanged. The shared Driver notifications/services surfaces use the same tab
header spacing so their header and adjacent refresh actions stay aligned.

Every affected scroll view/list still disables automatic content-inset
adjustment and applies the reported top inset once. No negative offset, fixed
status-bar substitute, reduced touch target, navigation change or telemetry
behavior was introduced. Sources are `VehicleCatalogScreen`, `BookingScreen`,
`TelematicsRentalsScreen`, `app/(tabs)/profile.tsx`, `NotificationFeed` and
`DriverServicesScreen`.

Mobile lint, TypeScript and iOS/Android JavaScript exports passed.
`git diff --check` passed. Native visual acceptance remains pending: Xcode/simctl is not
available in the current environment, and this source change has not been
installed on a physical phone. An installed standalone app needs a rebuilt
mobile bundle to display the new spacing.

## Shared Admin research implementation — 2026-12-05

The operator explicitly expanded parity to include Admin research. The iPhone
now selects the existing Collect/Recordings UI through a native-backed adapter:
collection groups, sessions/mounts, bounded stillness checks, reference gating,
original recording/recovery, observations, explicit resumable upload, web review
and the existing model's Admin monitoring path. Core Motion protocol 3 remains
distinct from Android protocol 2. A database migration adds source/version columns
with Android defaults for historical rows. No hosted server changes are applied.
See the [runtime contract](telematics-master-plan.md#shared-admin-research-parity--2026-12-05).

Implementation and automated/native checks do not establish physical parity.
The iPhone originals recorder retains its experimental 10-minute capture limit;
iPad acceptance, longer background/power acceptance and physical Admin research
capture → upload → preparation → monitoring remain required. Customer/Driver
acceptance reported below does not cover this new Admin increment.

### Connected iPhone update — 2026-12-06

The current signed ARM64 Release app was rebuilt and installed over the existing
JamJade installation on the connected iPhone 14 Pro Max, without uninstalling or
clearing app data. The build includes bundled JavaScript and uses the hosted
JamJade API. Strict/deep code-signature verification passed; device installation
and foreground launch succeeded, and a subsequent device process query found
the same app process still running. No debugger or Metro was required.

Mobile lint, TypeScript and 22 focused iOS collection-adapter/research-recorder/
research-capture tests passed. These checks verify installation and launch only;
manual Admin collection, lock-screen continuity, save/reopen, observations,
resumable upload, web preparation and monitoring acceptance remain pending.
No Android update or hosted deployment was performed. The pending model-source
migration and vehicle-type diagram changes are backend/web rollout work and do
not require another mobile build by themselves.

## iOS foundation and full parity target — 2026-12-01

The operator requested every implemented Android Customer, assigned Driver and
Admin research capability on iOS, including standalone installation. The first
reported test device is iPhone 14 Pro Max on iOS 26.5; the target is a supported
device range, not that model alone. The installed React Native helper sets an
iOS 15.1 minimum; dependency/native-build validation owns the final supported
range. iPad layouts and hardware capabilities require separate acceptance.

Implemented source changes:

- `mobile-frontend/app.json` declares Android and iOS, an iOS bundle identifier,
  build number and tablet support. Portrait/full-screen iPad configuration
  matches the current portrait app. Camera, photo selection, receipt saving,
  motion and foreground/background location have explicit iOS purpose strings;
  microphone access is not declared. Configuring a background mode does not start
  a collector or establish background recording reliability.
- `app/_layout.tsx` accepts Android and iOS and still rejects browser runtimes.
  Existing authentication, role guards, consent and native-capability checks
  remain. Missing iOS native recording cannot pass rental calibration.
- `components/bookings/DeliveryPointMap.tsx` and
  `components/telematics/TelematicsMap.tsx` retain Android Google Maps and use
  native Apple Maps on iOS. iOS maps do not depend on an Android SDK key. Pin-only
  delivery, recentering and server-owned delivery quote behavior are preserved.
- `services/payments/paypal-browser.ts` retains Android Custom Tabs and adds an
  iOS native authentication session. Its returned URL must match the Customer or
  Driver callback path and the current order's single token. Closing/interruption
  retains the retry behavior; screen exit dismisses the native session. Sessions
  are serialized so a dismissed sheet finishes before the next opens. Laravel
  remains responsible for payment verification/capture. Node regressions cover
  both platforms; real iOS PayPal behavior is still unverified.
- `package.json` adds local iOS simulator/device/standalone commands and EAS
  iOS commands using the existing development/preview profiles. `eas.json` adds
  an explicitly simulator-only profile. No dependency or backend contract changes
  were made in this foundation increment.

Parity gates and current progress:

1. Compile/sign the native app and install it on the reported iPhone. The initial
   review found macOS 15.2 with Command Line Tools selected. The operator has
   since installed Xcode 16.3 and the iOS 18.4 simulator while explicitly keeping
   Sequoia 15.2. This is a supported host/Xcode combination; using the latest
   iOS SDK is not a prerequisite for attempting this SDK 54 build. Physical
   installation and standalone launch on the reported iOS 26.5 phone passed;
   authenticated and native feature acceptance remain separate.
   Use the selected Xcode through `DEVELOPER_DIR` where Command Line Tools remain
   the system default. Do not upgrade macOS as an assumed setup step.
2. Physically prototype sensor delivery, lock/background behavior, gaps,
   interruptions and power use before promising continuous motion parity. See
   the [bounded native iOS motion check](telematics-master-plan.md#bounded-ios-motion-feasibility-check--2026-12-01)
   prepared for the Admin research screen. No Android background-service assumption may
   be applied to iOS without evidence.
3. Verify all account/onboarding/profile flows, camera/library selection,
   document OCR/uploads, catalog/booking/delivery, payment callbacks, receipts,
   cancellation/feedback, notifications and Driver actions. Keyboard avoidance,
   modal continuation and safe areas still need iOS adaptation/physical review.
4. Implement native iOS calibration, rental motion and RC collection, encrypted
   storage/recovery and explicit resumable transfer. Define the iOS measurement
   source/units/coordinates/time contract together with Laravel validation,
   Resources, mobile schemas/types and web inspection/processing. Preserve
   Android v2 originals and historical calibration semantics. Current native
   manifest validation and Resources explicitly describe Android measurements.
5. Consented iOS foreground/background rental GPS is implemented in source; see
   the [GPS adapter and acceptance limits](telematics-master-plan.md#ios-rental-gps-adapter--2026-12-01).
   Verify it physically and complete native motion, pause/resume and
   interrupted-transfer recovery. Preserve existing
   setup/release/operator rules, the single trip and frozen geofences. Normal
   release cannot be bypassed to demonstrate an incomplete iOS collector.
6. Validate processing against reference fixtures and physical iPhone trials;
   Android classifier accuracy does not establish iOS accuracy. Run both-platform
   regressions and physical failure-path tests, then verify standalone launch
   with Metro stopped. Every remaining gap stays explicit until resolved.

Existing in-app notifications/reports are included. Remote phone push, automatic
realignment and other unimplemented Android targets are not new parity features.

### Operator-reported cross-platform checks — 2026-12-04

The operator reported completing all four requested iPhone check groups with no
issues: PayPal success/cancellation/return; cash confirmation/down-payment and
balance; documents, receipts and Customer/Driver flows; and monitoring on longer
trips, interruptions and app restart. This is an operator report for the available
iPhone, not independently observed evidence for every device, OS version,
network condition, sensor accuracy or battery outcome. Earlier dated checklists
below remain historical and do not override this later report.

Source review confirms Customer/Driver booking, payment and document screens use
shared services and backend contracts; native adapters remain platform-specific
for PayPal, maps, permissions, location and motion. The separate Android Admin
RC research collection workflow remains Android-only; iOS research diagnostics
and local prototype recordings do not implement Android's collection/upload
workflow. As previously requested, no separate iPhone research dataset or model
was added. Latest shortened setup/calibration disclosures still need installation
and physical layout review. On 2026-12-04, 177 focused mobile payment, API and
telematics tests passed, together with mobile lint and TypeScript; no Android
physical device test was performed in this review.

### Customer-flow acceptance follow-up — 2026-12-03

The existing iPhone installation, catalog and Customer login have been exercised.
The operator subsequently reported passing setup/calibration, movement detection
while driving and working geofences; current driving events were also verified
on the website. This is initial acceptance of the existing rental/model path on
one phone, not a claim of every Android flow or classification accuracy. The
[central guide](telematics-master-plan.md#bounded-foreground-iphone-setup-gps-acquisition--2026-12-03)
owns the GPS fix, physical evidence and limits.

The next parity checks cover existing Customer and assigned-Driver functionality:

| Flow | Current evidence | Remaining physical check |
| --- | --- | --- |
| Profile and account | Shared secure authentication, profile and separate email/password services | Open profile, keyboard/form behavior, recovery and account changes |
| Documents | Shared image picker, explicit camera/photo permissions, native crop/compression and Laravel OCR/upload services | Existing document viewing, camera/library, extraction, cancellation and upload errors |
| Booking and delivery | Shared booking services and native Apple Maps adapter | Dates, vehicle selection, delivery pin/quote and booking details |
| PayPal and receipts | iOS authentication-session adapter and existing order-bound callback tests; shared JPEG save service | Return/cancel/interruption, verified payment state and save to Photos |
| Notifications | Shared inbox and report renderer | Pagination, unread state, report detail and links |
| Assigned Driver | Shared guarded workflow service and forms | Assigned service details, pickup/setup/release and Customer visibility |
| Monitoring completion/recovery | Server cutoff and queued-transfer regression checks; platform bundle exports | Updated installed app plus hosted rollout, completed-state stop/cleanup, offline and background recovery |

A source review of these services and the installed iOS picker/filesystem
implementations did not establish another definite platform blocker. Existing
automated checks cover callbacks, receipt permission/failure handling, license
capture cleanup, OCR mapping and Driver action payloads; these cannot certify
physical iOS behavior. No account/document/payment mutation or new phone capture
was performed during this review. The device query could identify an iPhone but
reported its connection unavailable. The next manual check is Customer → Profile
→ Documents: verify saved document pages/images without submitting replacements.
The separate Android Admin RC collection screen remains outside this customer
acceptance pass; its iOS research screen currently provides motion diagnostics.

Camera follow-up: the operator reported “License reading is unavailable” after
taking the license front. This matches Laravel's safe 503 OCR-process failure,
rather than its incomplete-field 422 response; it does not establish an iOS
camera defect. Read-only hosted `php artisan config:show ocr` confirmed binary
`tesseract` and timeout 15. BerryPanel's approved-command console refused
`tesseract --version`, and computer-use access to Terminal was blocked. The
executable/English-data/PHP-worker availability check requires an authorized SSH
session before identifying the host failure or changing application behavior.
The operator then ran the executable checks in the hosting SSH session:
`command -v tesseract` returned no path, and both version/language checks returned
`command not found`. The operator subsequently supplied an installation log
showing five new packages, including Tesseract 5.5.0 and English trained data,
with zero existing upgrades/removals and the listed service restarts deferred.
The operator clarified that this is a friend's server and prohibited further
server modifications. No further host changes are authorized; any host cleanup
belongs to the server owner. PHP-worker availability and a successful real-phone
OCR retry remain unverified. No client validation bypass was introduced.

### Local testing and distribution

After full Xcode setup, sign in with an Apple Account for physical-device signing
and prepare the generated iOS project without deleting existing native files.
With Xcode installed on the Desktop rather than in `/Applications`, select it
for the current terminal without changing system-wide developer tools:

```bash
export DEVELOPER_DIR="$HOME/Desktop/Xcode.app/Contents/Developer"
export LANG=en_US.UTF-8
export LC_ALL=en_US.UTF-8
npx expo prebuild --platform ios --no-install
npm run ios:device
```

Adjust `DEVELOPER_DIR` if Xcode is moved. CocoaPods requires a UTF-8 Ruby process;
the local direct-pod invocation also needed `RUBYOPT=-EUTF-8` to read dependency
package metadata. These are process settings, not changes to installed packages.
For simulator builds, Apple Account/device signing is not required. The iOS 18.4
simulator does not change the physical phone's OS or the Mac's OS.

Local Xcode Personal Team testing is free but limited; Apple provisioning expires
after seven days and requires rebuilding/reinstalling. For a bundled app without
Metro use `npm run ios:standalone`. This still requires valid local signing and
does not make an unsigned IPA shareable. Never uninstall/clear app data as routine
build maintenance while originals must be retained.

EAS internal distribution (`npm run build:ios:preview`) uses paid Apple signing
and an ad hoc profile containing registered tester devices. A newly registered
device requires rebuilding or re-signing. Store publication and Expo Go are not
required for these standalone internal builds. Simulator builds cannot install
on an iPhone. Build/install is not proof of full feature parity.

Sources: [Apple account limits](https://developer.apple.com/help/account/basics/about-your-developer-account),
[Xcode compatibility](https://developer.apple.com/xcode/system-requirements/),
[Xcode 16.3 release notes](https://developer.apple.com/documentation/xcode-release-notes/xcode-16_3-release-notes),
[Expo internal distribution](https://docs.expo.dev/build/internal-distribution/),
[SDK 54 location](https://github.com/expo/expo/blob/sdk-54/docs/pages/versions/v54.0.0/sdk/location.mdx),
[SDK 54 browser](https://github.com/expo/expo/blob/sdk-54/docs/pages/versions/v54.0.0/sdk/webbrowser.mdx),
and [maps 1.20.1 installation](https://github.com/react-native-maps/react-native-maps/blob/v1.20.1/docs/installation.md).

### Initial foundation verification

Using the installed Node 24.22.1 runtime, mobile lint, TypeScript, all 26 focused
browser/checkout lifecycle checks, Expo Doctor (18/18), Expo dependency validation
and Android/iOS JavaScript bundle exports passed. Expo iOS config introspection
verified identity/tablet support, the location background mode, camera/photo/
motion/location purpose strings and the absence of microphone permission.
Exports used temporary directories with dotenv loading disabled; no native
project was regenerated or uploaded. The full Node suite passed 431/432 tests;
the unchanged vehicle-image mapping test expects 7 entries while the catalog
contains 42. No test expectation was weakened. Whitespace verification passed.

Native compilation, simulator/device launch and physical user flows were not
verified in this initial source-only checkpoint. No IPA was produced and no
location/motion was collected. Full feature parity is not complete.

### Native simulator launch and phone readiness — 2026-12-01

Xcode 16.3 (16E140), first-launch setup and the iOS 18.4 simulator were verified
on the existing macOS Sequoia 15.2 host. `DEVELOPER_DIR` selected the installed
full Xcode without changing the system's Command Line Tools selection. No macOS
upgrade was performed.

`npx expo prebuild --platform ios --no-install` refreshed the existing ignored
native project without a clean/delete and preserved the maintained package
scripts. The generated AppDelegate/Podfile no longer contain the retired iOS
Google Maps integration. CocoaPods installed 116 pods successfully using UTF-8
process settings; dependency versions and application contracts were not changed.

The ARM64 Release simulator build passed with the iOS 18.4 SDK, signing disabled
and `ARCHS=arm64 ONLY_ACTIVE_ARCH=YES` for the Apple silicon host. The app installed
and launched in the iPhone 16 Pro Max simulator. Its public welcome screen was
visually verified, including the existing branding, vehicle artwork, copy and
actions. JavaScript/assets are bundled; Metro and Expo Go were not required.
Dotenv loading was disabled for this simulator build, so this checkpoint does
not verify hosted API connectivity, authenticated flows, payments or uploads.

Xcode subsequently recognized the connected iPhone 14 Pro Max on iOS 26.5 as
paired, connected and Developer Mode enabled. The previous Developer Mode warning
was resolved by the operator. Physical app signing/installation still needs the
operator's Apple Account/Personal Team; the phone build is a separate checkpoint.
Simulator launch and device recognition do not validate native sensor delivery,
background monitoring, classification accuracy or full feature parity.

The separate ARM64 Release build for physical iPhone also passed with SDK
`iphoneos18.4`, minimum OS 15.1, app version 1.0.9/build 1 and bundle identifier
`com.anonymous.jamjadecarrental`. The executable and bundled Hermes JavaScript
were verified, including the existing production-mode public API configuration
without printing its values. A bounded unauthenticated public vehicle read from
the Mac returned HTTP 200 with the expected data array; this is not an iPhone
network/authentication check. Build logs masked URLs and device/account identifiers.

At that unsigned-build checkpoint, no signing identity was available and Xcode's
Accounts pane was empty. The sign-in window was prepared for the operator to
complete privately. The signing/install follow-up below supersedes that blocker.

### Free Personal Team signing and phone installation — 2026-12-01

The operator signed into Xcode and the free Personal Team became available.
Xcode automatic signing/provisioning completed the ARM64 Release build using
the existing Xcode 16.3/iOS 18.4 SDK on macOS 15.2. The development signing key
and profile remain in local Apple/Xcode storage; account identifiers, Team IDs,
private keys and profiles are not added to repository source.

Deep/strict code-signature verification passed. The embedded provisioning profile
was checked against the signing team, app identifier, connected phone and expiry.
Version 1.0.9/build 1 installed successfully on the iPhone 14 Pro Max through
Apple's device tooling without uninstalling or clearing app data. The profile
expires at `2026-12-08T12:13:01Z`; renewal/re-signing is required after the free
test provisioning expires. No App Store, TestFlight or paid membership was used.

The first launch was denied by iOS because the new developer profile had not yet
been trusted, matching the operator-reported Untrusted Developer dialog. After
the developer-trust step, the operator confirmed that JamJade opens and that
Browse Available Cars loads the vehicle catalog on the physical iPhone. This
establishes standalone launch and a public API read on that phone. Authenticated
flows, maps, checkout, native GPS/motion and interruption behavior still require
acceptance. No location/motion was collected or booking/payment action performed
during these checks; full parity remains pending.

Further simulator review confirmed public catalog images/details and visible
focused fields with the software keyboard open in the price filter, sign-in and
registration forms. No credentials were entered or forms submitted. A previously
open Customer tab showed its header overlapping the status bar/Dynamic Island;
the public catalog after a cold launch had correct top spacing. The operator
subsequently confirmed that the Browse Cars header sits correctly below the
Dynamic Island on the physical iPhone. No safe-area code change was made for the
simulator observation. Small-screen, larger-text and interruption checks remain
pending.

### GPS adapter and bounded motion-check update — 2026-12-01

The follow-up iOS update adds the consented foreground/background GPS adapter and
an Admin-only, explicitly started 60-second native Core Motion diagnostic. The
[central guide](telematics-master-plan.md#ios-rental-gps-adapter--2026-12-01) owns
their source paths, lifecycle, privacy boundaries and remaining acceptance gates.
The diagnostic exposes counts/timing only, with no GPS, raw-data storage or upload;
it does not implement iOS research originals, calibration or motion inference.

Mobile lint, TypeScript, 18/18 Expo Doctor, 93 focused GPS/consent/modal tests,
eight diagnostic service/UI tests and native Swift statistics checks passed.
The full mobile suite passed 507/508, retaining the unrelated vehicle-image
catalog expectation failure. Native simulator and signed physical ARM64 Release
rebuilds passed, installed over existing apps and launched. The simulator welcome
screen rendered; physical launch returned success. The final Android JavaScript
export also passed after the diagnostic addition. The physical iOS sensor check
remains pending with the central guide. No Android device was connected, and
the agent did not start GPS/motion or perform booking/payment actions.

### Corrected motion timing and GPS comparison — 2026-12-02

The operator's corrected 60-second motion-only check reported 1,547 samples per
channel and approximately 29.2-second delivery gaps. Motion-only locked-screen
continuity is therefore not verified. The subsequent diagnostic v3 retains Motion
only and offers a separately consented GPS + motion check with Always access,
a visible location indicator and bounded count/accuracy results. It saves/uploads
no coordinates or raw motion and does not create rental trips. The
[central guide](telematics-master-plan.md#diagnostic-v3-explicit-gps--motion-comparison--2026-12-02)
owns its implementation and checks. The operator subsequently supplied a completed
60-second result with 3,007–3,008 motion samples per channel, 35 ms maximum motion
gaps, zero motion gaps over 250 ms and 29 background GPS fixes. This passes the
bounded combined-mode delivery check; longer-duration and interruption reliability
remain pending.

Signed physical and simulator ARM64 Release builds passed; both updates installed
and launched. The phone build excludes unrelated in-progress license changes.
The primary generated iOS project and CocoaPods were synchronized after source
integration; mobile lint, TypeScript and Android JavaScript export passed. No
Android device was available for a native smoke test. Full iOS native recording,
calibration and feature acceptance remain pending.

The separately agreed [10-minute GPS + motion diagnostic](telematics-master-plan.md#diagnostic-v4-separately-agreed-10-minute-check--2026-12-02)
was subsequently implemented, signed, installed and checked through two sustained
physical launches. The original 60-second actions remain. The subsequent completed
600-second screenshot result showed about 49.8 motion samples/second, three motion
gaps over 250 ms with the largest about 1.68 seconds, and 441 background GPS fixes
with an 8.063-second largest GPS gap. This demonstrates sustained delivery with
interruptions; gap handling, recovery, battery and broader physical acceptance
remain pending. See the [dated result](telematics-master-plan.md#physical-10-minute-gps--motion-result-interruptions-observed--2026-12-02).

### iOS local recording pilot — 2026-12-02

A separate Admin Recordings mode now implements ten-minute native Core Motion
capture, explicit GPS + motion consent, encrypted owner-bound local files,
interruption markers, saved-file verification/deletion and authenticated-prefix
recovery. It uses a distinct iOS local protocol and cannot satisfy Android upload,
rental calibration or classification gates. See the
[central runtime contract and checks](telematics-master-plan.md#ios-local-recording-pilot-originals-gaps-and-encrypted-recovery--2026-12-02).
Physical recording/recovery acceptance remains pending. The full collection,
transfer, web inspection, calibration and model ports remain separate work.

## Google Play internal test preparation — 2026-11-12

Update — 2026-11-13: the mobile local environment and the `play-internal`
EAS production environment now target the hosted website's Laravel API proxy at
`https://jamjade.capstoneprototype.online/api`, with no configured old-tunnel
fallback. Version 1.0.2 (code 3) was built with the existing EAS signing key and
published to the Google Play internal track; installed testers must update to
switch. The
hosted website and vehicles endpoint returned HTTP 200, the protected `me`
endpoint returned 401, and password-reset validation returned 422. Mobile lint
and TypeScript passed. These checks do not establish authenticated Android flows,
Maps, payment callbacks, or equivalence of local and hosted account data. Existing
tokens from the former backend may be rejected and require users to sign in again.

Update — 2026-11-12: version 1.0.1 (code 2) was built with the existing EAS
upload key and published to the active internal track. It includes the current
mobile checkout and the new Customer email-code password recovery flow; see the
[account guide](user-roles-and-access.md#mobile-registration-email-verification).
The corresponding Laravel migration was applied to the local test database, and
the request-validation endpoint returned 422 locally and through the tunnel when
using public DNS. Real email delivery and the installed Android reset flow have
not yet been verified. The computer's normal DNS failed for the tunnel hostname
while public DNS resolved it; device connectivity still requires testing.

The `play-internal` EAS profile in `mobile-frontend/eas.json` produces an Android
App Bundle for Google Play and uses the EAS `production` environment. That
environment was originally configured with the HTTPS tunnel to the local Laravel
API and the Android Maps key; the November 13 update above replaces that endpoint
for future builds. Changing the API hostname requires a new native build.

The Play app retains `com.anonymous.jamjadecarrental`. EAS has an existing
release upload keystore; its certificate differs from the debug certificate on
the locally installed test APK. Do not uninstall that APK or clear its data to
install a Play build while its encrypted research recordings must be preserved.
Use another Android device for independent testing;
the Play-signed certificate and Android Maps key restriction must also be checked.

The original Play Console app and version 1.0.0 (code 1) internal release were created
and published. At that checkpoint the track had no selected tester list; it has since
been activated with a tester list. Google displayed a warning that no
deobfuscation file was attached. Lint,
TypeScript, Expo Doctor (18/18), and Android JavaScript export passed. The EAS
bundle build completed, and ZIP integrity and upload-signature verification passed.
The mobile Node suite had 302 passes and one failure: the existing vehicle-image
test expects 7 catalog entries while the current uncommitted catalog has 42.
Tester access, Maps, physical customer/driver flows, background location and RC
motion remain to be verified. Existing uncommitted application work was included
in the build input.

## App-only backend DNS fallback — 2026-11-06

The user authorized Google encrypted DNS fallback inside JamJade after declining
phone-wide Private DNS changes and a mobile-data test. The existing ngrok
endpoint and Laravel/Next.js services were healthy, but the Wi-Fi resolver returned
NXDOMAIN for that endpoint on both Mac and Redmi. Public resolvers returned valid
records; an HTTPS check with correct DNS reached Laravel. A direct Redmi-to-Mac
LAN probe timed out even though the devices shared a subnet.

`mobile-frontend/modules/backend-network` uses Expo's application lifecycle hook
to configure React Native's existing OkHttp transport before app requests. The
Android-only config plugin derives an exact hostname allowlist from the existing
configured HTTPS API URLs and writes generated manifest metadata. System DNS is
always tried first. Only a failed lookup for an allowlisted backend uses Google's
DNS-over-HTTPS JSON service, through a separate credential-free client with no
app cookies/interceptors, no redirects, a 2.5-second call limit and a bounded
response. `edns_client_subnet=0.0.0.0/0` avoids forwarding a client subnet to
authoritative DNS. Google still receives the queried hostname and network IP.

The fallback accepts public IPv4 answers only, rejects failed/malformed queries,
private addresses and oversized responses, and caches positive results in memory
up to the shortest answer/CNAME TTL with a five-minute cap. Failed lookups are not
cached. API authorization, request mapping, TLS certificate/hostname checks and
recording storage/upload contracts are unchanged. No phone network settings,
new tunnel, public download link or hardcoded backend IP were introduced. Other
network stacks that do not use React Native's OkHttp provider are not covered by
this implementation; it is not a device-wide DNS replacement.

Verification: mobile lint and TypeScript, 280 Node checks (including plugin
allowlist/idempotence tests), 10 new native DNS regressions, 29 existing native
recorder tests, Expo Doctor 18/18 and the ARM64 standalone release build passed.
The APK signature matched the installed app; update installation and launch
succeeded without uninstalling or clearing data. The read-only vehicle browser
then generated a new mobile vehicle API request through the existing ngrok
inspector with **200 OK** over Wi-Fi. Protected sign-in/research/upload flows are
separate from this unauthenticated connectivity check. RC sensor accuracy and
background reliability were not evaluated by this network change.

The local internal APK is `builds/jamjade-wifi-dns-fallback.apk` in the external
JamJade documents directory, with the normal ignored build output under
`mobile-frontend/android/app/build/outputs/apk/release/`. Rebuild after changing
configured API hostnames; do not edit generated allowlists manually. See the
[mobile networking notes](../mobile-frontend/README.md) and
[Google DoH specification](https://developers.google.com/speed/public-dns/docs/doh/json).

## Standalone Redmi test APK — 2026-11-04

Update — 2026-11-11: rebuilt the ARM64 standalone release with the current
mobile sources and bundled assets, then installed it on the connected Redmi
using `adb install -r`. The new APK certificate matched the installed app.
Installation succeeded without uninstalling or clearing app data. The birthdate
picker in `components/ui/DatePickerInput.tsx` now lays out explicit seven-cell
week rows rather than relying on percentage-width wrapping. The APK remains at
`mobile-frontend/android/app/build/outputs/apk/release/app-release.apk`.
The release build passed; additional automated and visual checks were omitted
at the user's request, so calendar appearance remains for manual review.

A local `:app:assembleRelease -PreactNativeArchitectures=arm64-v8a` build completed
using the existing generated Android project, Node 24.22.1 and Java 17. No native
configuration, permissions, dependencies or sensor algorithms were changed.
The 59.7 MiB APK is at
`mobile-frontend/android/app/build/outputs/apk/release/app-release.apk` (ignored).
It contains the bundled JavaScript/assets and the verified existing HTTPS API
configuration. It is non-debuggable, targets ARM64, and retains package
`com.anonymous.jamjadecarrental`, version code 1 / version 1.0.0. Its existing
local debug certificate is suitable for this internal update, not store release.

The signing certificate matched the installed development APK before installation.
An idle recorder-service check found no active RC service. An aggregate inventory
of 253 encrypted research files was recorded before the update without decrypting
or copying their contents. `adb install -r` completed successfully; no uninstall,
clear-data or recording migration was performed. Old Metro USB port forwarding
was removed before launching `mobilefrontend://rc-research`. The new app process
was running with no fatal startup/uncaught-native-module error markers in the
bounded check. The device disconnected from ADB during the remaining launch wait.
The user subsequently confirmed that the app opens without the QR/development
screen and the old recordings are visible. The temporary pulled development APK
was removed after that confirmation. A new unplugged capture/upload smoke check
remains pending; launch and record visibility do not establish collection accuracy,
successful decryption/export of every original, or background reliability.

The configured API currently uses the existing website HTTPS tunnel and Next.js
`/api` proxy to Laravel, not the separate Metro tunnel. Unauthenticated access
checks returned Laravel's expected 401 through both the local API and that
existing HTTPS route. No new public endpoint was opened. For online research
access/login/uploads, keep Laravel, Next.js and its tunnel running; neither Metro
nor USB is needed by this APK. Originals remain local until an explicit upload.
Changing the embedded API address or mobile code requires a replacement APK;
website/backend-only edits do not. Do not replace this certificate or uninstall
the app while local encrypted originals must be retained.

Mobile lint and TypeScript passed, as did all 22 focused native recorder/upload
adapter regressions. Expo dependency validation used the installed SDK 54 local
map and reported dependencies up to date, with online-version validation unavailable
under the network sandbox. The APK build passed. The build log was sanitized of
configured environment values; no APK/source/recording was uploaded to a new service.
See the [local standalone workflow](../mobile-frontend/README.md#standalone-android-demonstrations).

## Android-only retirement record — 2026-10-24

The implementation/configuration bullets in this historical section describe the
2026-10-24 retirement. The current iOS target and implementation are recorded above.

### Baseline and boundaries

The prior cross-platform checkpoint is commit `f1ef1e4`, tagged
`checkpoint/pre-android-only-2026-10-23`. Dated iOS/browser evidence in older
guides is historical; it is not a requirement to restore those mobile targets.

Customer, assigned Driver and local/testing Admin RC Research flows remain.
Booking/payment rules, request/response contracts, authorization, saved records,
staff release, calibration thresholds and consent versions are unchanged.
Research read types still accept historical `ios` metadata from the shared API.
No database migration or platform-based backend rejection is introduced.

### Maintained implementation at retirement

- Expo explicitly declares `platforms: ["android"]`; the root layout rejects
  unsupported runtimes before session restoration. Build scripts explicitly
  select Android and retain the current package identity and signing setup.
- Only `EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY` is configured by the mobile
  project. Restrict it to the Android package and signing SHA-1. Existing remote
  iOS environment variables or credentials are not deleted by this refactor.
- Native plugins retain Android foreground/background location permissions,
  photo saving, secure storage and development-client support. The iOS-only
  sensor permission plugin is removed, while `expo-sensors` remains installed.
- Keyboard handling uses the resized Android viewport, `keyboardDidShow` /
  `keyboardDidHide`, safe-area insets and the existing scroll spacer. Modal
  continuation keeps the existing Android scheduling, without iOS dismissal
  callbacks. System Back remains supported.
- Calibration and RC Research keep Android gyroscope x/y/z mapped to
  alpha/beta/gamma, native timestamps, delivered sample gaps and existing units.
  Removing the iOS adapter does not validate sensor axes or numerical limits
  physically.
- Authentication and consent use existing SecureStore keys. Native PayPal
  callbacks and Android Expo Go callbacks remain; mobile-browser callbacks,
  browser storage, browser image picking and browser receipt export are removed.
- Receipt saving retains the 1080-pixel JPEG, gallery permissions and private
  cache cleanup. The shared branding script retains website favicon/Apple touch
  icons, and no longer exports a mobile-browser favicon.
- Apple symbols, iOS-only haptics, `html2canvas`, direct `react-dom` and direct
  `react-native-web` dependencies are removed. Third-party packages may retain
  their own platform files or optional dependencies; do not edit vendored code.

## Verification

Run from `mobile-frontend`:

```bash
npm run lint
npx tsc --noEmit
node --test $(rg --files lib services components -g '*.test.mjs')
npx expo-doctor
npx expo export --platform android
```

Native configuration/dependency changes require a new APK. To synchronize an
existing generated Android project, use
`npx expo prebuild --platform android --no-install`; do not clean or uninstall
an existing app as a routine step. Expo SDK 54 prebuild can add launch scripts.
Preserve maintained Android/iOS scripts and platforms; remove only an unintended
browser launch script with `npm pkg delete scripts.web` and review the diff.
Use `npm run build:development` for a
development client or `npm run build:preview` for a standalone internal APK.
An update must use the same signing certificate to preserve installed data.

Physical verification remains an explicit evidence gate. Test small-screen and
large-text forms, keyboards, Back navigation, permission denial and Settings
recovery, document uploads, delivery maps, PayPal return/cancel, receipt saving,
Customer/Driver handover and release, foreground/background sharing, Stop,
sign-out, and RC manual recording. Include cancellation, navigation,
backgrounding, network loss and runtime loss. No location or motion collection
may start without the existing explicit consent and server eligibility.

Background-location verification requires an Android development/installed
build, not Expo Go. Check a recent Android release as well as the older test
phone: Android 11+ background access uses Settings; permission behavior and
battery restrictions vary by OS and vendor. A bundle export or native build
alone does not establish physical GPS, calibration or background reliability.

## Verification record — 2026-10-24

- Mobile lint and TypeScript passed; all 232 Node regressions passed, including
  secure-token persistence, Customer/Driver payment callbacks, recording cleanup,
  and unsupported-runtime collection rejection. The three checkpoint test
  failures were corrected in the test harness/expectations without changing
  production validation.
- Expo Doctor passed 18/18 checks. Android bundle export and native prebuild
  passed. Resolved config/manifest checks verified the Android-only platform,
  preserved package and scheme, a configured native Maps key (value not logged),
  location permissions and `adjustResize`.
- Local `./gradlew :app:assembleDebug --offline` passed for the configured Android
  architectures. The development APK is at
  `mobile-frontend/android/app/build/outputs/apk/debug/app-debug.apk`; it requires
  Metro. No cloud build or application installation was performed.
- The shared branding script passed its syntax check and web lint passed.
  `git diff --check` passed. Laravel and website application code were unchanged.
- No Android device or emulator was connected. Native launch, visual/keyboard
  checks, real payment/upload flows, permissions, sensor axes, moving calibration
  and foreground/background GPS still require the physical checks above.

### Connected iPhone update — 2026-12-08

The latest local main checkout passed mobile lint and TypeScript checking. Its bundled Release iOS build succeeded with existing signing and installed on the connected iPhone 14 Pro Max using Expo run:ios and the Desktop Xcode installation. The build includes neutral light vehicle feature chips and the configured hosted HTTPS API. The app process was observed after installation. Build warnings were duplicate libc++ linking and dependency deployment targets. Customer PayPal approval, the PHP 10 amount and original-payable settlement remain manual hosted acceptance checks. No live payment was captured by this update.

The Customer payment card heading is now `Payment option` for both PayPal and Cash (`app/browse/payment.tsx`). Mobile lint and TypeScript checks passed, and the corrected standalone Release build installed and launched on the connected iPhone on 2026-12-08. Backend configuration owns the PayPal environment.

Customer booking forms, checkout and price breakdowns use `Number of day(s)` with a numeric count. The booking Duration field uses `1 day` / `2 days`. Sources are `forms/booking/BookingForm.tsx`, `app/browse/checkout.tsx`, `components/browse/BrowseComponents.tsx`, `components/bookings/PricingBreakdown.tsx` and `BookingDetailsContent.tsx`. Mobile lint, TypeScript and the iOS Release build passed; the updated app installed and launched on the connected iPhone on 2026-12-08.

Completed-booking actions — 2026-12-08: Book Again uses the default stretched ActionButton width in `screens/bookings/BookingDetailsScreen.tsx`, matching the feedback action. Feedback uses the existing soft yellow warning variant in both this screen and `components/bookings/booking-actions.ts`. Lint, TypeScript and the Release build passed; the update installed and launched on the connected iPhone.
