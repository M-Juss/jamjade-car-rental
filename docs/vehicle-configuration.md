# Vehicle configuration

Vehicle Management → Configure is an Owner-only shared option library. Its eight cards are Vehicle Types, Brands, Features, Transmissions, Fuel Types, Exterior Checklist, Interior Checklist, and Equipment / Tools. Each card opens its own option list directly. Checklist items stay within the three fixed inspection groups. Status values, body panels, issue types, fuel-level scale, and individual vehicle fields remain outside this library.

## Management contract

All endpoints use the existing management session and CSRF flow.

- GET /admin/vehicle-options: active catalog names, current checklist definitions, and checklist_version; available to Owner or authorized vehicle, booking, or maintenance personnel.
- GET /admin/vehicle-configuration: option records, active state, and whether an option has been used; Owner only.
- POST /admin/vehicle-configuration: section, trimmed name, and is_active; Owner only.
- PUT /admin/vehicle-configuration/{option}: name and is_active; Owner only. Section and stable key cannot be changed.
- DELETE /admin/vehicle-configuration/{option}: delete an unused option or deactivate a used option; Owner only.

Names are unique within a section without regard to case. Brand names allow 80 characters, transmission/fuel names 40, and features/checklist items 120. Dashcam remains excluded. At least one active option must remain in each section. Each option shows an Active or Inactive badge beside its row menu. The menu offers Deactivate for active options and Activate for inactive ones, using the existing PUT contract. Unused options also have a separate Delete action; Edit still supports changing the name and active state.

The additive migration seeds existing defaults and imports distinct existing fleet values, including values on soft-deleted vehicles. It does not rewrite vehicles, features, or inspections. Shared selection replaces the former form-local feature add/remove controls.

## Existing vehicle values

Vehicles and public/mobile resources retain their established string fields and feature arrays. Renaming a library option changes future choices, not already saved vehicles. Previous catalog names are retained internally only to identify usage and prevent another option from claiming the same historical value.

An existing vehicle may retain its own retired vehicle type, brand, transmission, fuel type, or features while editing. A new vehicle or another vehicle cannot newly select those retired values. Laravel validates these rules again inside the vehicle transaction. Mobile catalog display and filters continue reading the saved vehicle values; management configuration and private inspection information are not exposed through mobile resources.

## Inspection templates and history

VehicleInspectionDefinition::checklist() reads active database definitions. Each checklist item has a stable key, while finalized inspection items retain their own key, label, category, and response. Configuration changes do not modify finalized snapshots.

Every initial, standalone, outgoing, incoming, or maintenance-completion inspection submission carries checklist_version, a SHA-256 fingerprint of the active definitions. Laravel rejects stale versions, missing/extra items, and unanswered values. Services repeat the version and response checks under the configuration lock before persistence. Configuration writes and relevant vehicle/inspection writes share this lock.

New initial inspections start with the current checklist. When a later inspection is prepared from a baseline, existing answers are carried forward for matching active keys and unchanged labels. Newly introduced or renamed items require an explicit Yes or No. Removed items stay in the old snapshot and are omitted from the new template. Reloading a changed checklist preserves other form fields and matching answers, introduces new unanswered items, and clears the personnel signature for review.

The web form keeps the definition it loaded alongside its answers so labels do not change underneath an open inspection. This local definition is not submitted as authoritative metadata. The service layer sends only the version and typed condition data; Laravel owns the accepted keys and snapshot labels.

## Verification

Regression tests cover Admin/Staff boundaries, all eight option sections, duplicate/length validation, excluded features, rename/deactivation history, retained vehicle values, direct service validation, the last-active-option rule, stale/missing/unanswered checklist responses, and immutable labels. Existing inspection and rental lifecycle tests remain applicable. Browser checks use temporary options and do not create or finalize real vehicle inspections.

## Vehicle types — 2026-12-05

Migration `2026_12_05_000002_add_vehicle_types.php` adds nullable
`vehicles.vehicle_type` and seeds Sedan, SUV and Van in the existing option
library. New vehicles require an active configured type; existing vehicles remain
unclassified until edited. No migration guesses their type from name, seats or
model. Owner Configure can add/rename/deactivate types using the existing stable
keys and saved-name preservation rules. Saving a vehicle keeps historical values
under the same rules as brand/transmission; other vehicles cannot newly select a
retired value. Type changes do not affect rental pricing, eligibility or seats. As of 2026-12-06, Sedan/SUV select the car inspection SVGs and Van selects the van SVGs. Legacy null and custom types retain the seat-based fallback; saved inspection history is unchanged. See [vehicle condition diagrams](vehicle-condition-architecture.md#car-and-van-diagrams--2026-12-01).

Laravel `VehicleRequest`, `VehicleConfigurationService`, `VehicleService` and
`VehicleResource` own validation/storage and the response `vehicleType`.
The web vehicle schemas, service mapping and Create/Edit forms use
`vehicle_type` on writes. Mobile vehicle types preserve nullable legacy values.
Admin research reads only active type keys/names from
`GET /api/mobile/rc-research/vehicle-types`; it receives no fleet or customer
information. RC stays the only recording choice. Real vehicle types are setup
previews; see the [central research contract](telematics-master-plan.md#rc-model-versions-and-real-vehicle-preparation--2026-12-05).

Focused vehicle/configuration checks passed, including all eight sections,
required new-vehicle types, legacy null values and retired-type preservation.
Web/mobile lint and TypeScript and the Next.js production build passed in this
increment. Hosted migration and physical mobile acceptance remain separate.

## Vehicle management layout — 2026-12-06

Configure Vehicles uses the same card treatment for all eight sections: two equal
columns from the existing desktop/tablet breakpoint, including Equipment / Tools,
and one column on phones. Add and Edit Vehicle place Vehicle type under Basic
Information beside Price / Day; the six short basic fields occupy two desktop
columns while Description spans the row. Phone fields stack in one column.
Vehicle type remains available in Configure and Add/Edit forms, but is omitted
from the read-only vehicle details view. Its stored value still selects the
inspection SVG; hiding the field does not change that behavior.

Sources: `VehicleConfigurationDialog.tsx`, `CreateVehicleDialog.tsx` and
`EditVehicleForm.tsx` in the web vehicle feature/forms. Only layout/field placement
changed; option loading, retained values, validation, services, permissions and
the existing diagram-change confirmation remain unchanged.

Verification: web lint, TypeScript and production build passed. The actual React
components were checked with synthetic services at 1440 px and 390 px: equal
configuration card widths, Equipment / Tools navigation, Basic Information field
placement, stacked phone layouts without horizontal overflow, and required-field
validation. Configuration loading, error and zero-option states were also checked.
No hosted records were edited; authenticated production acceptance remains separate.
