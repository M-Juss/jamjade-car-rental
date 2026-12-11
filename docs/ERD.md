# JamJade canonical database ERD

> License metadata update (2026-11-30): migration `2026_11_30_000001_add_license_holder_details_to_customer_documents_table` adds nullable encrypted `full_name` and `address` TEXT columns to `customer_documents`. These are submitted document facts, separate from the current customer profile; historical values remain null. See [the active license contract](user-roles-and-access.md#guided-license-submission-and-saved-details--2026-11-30). Historical table/column totals below have not been recounted.

> License code update (2026-12-02): migration `2026_12_02_000001_add_dl_codes_to_customer_documents_table` adds nullable encrypted `dl_codes` to `customer_documents`. See [the current license contract](user-roles-and-access.md#required-dl-codes-and-document-review-layout--2026-12-04).

> Geofence update (2026-10-01): the historical single-boundary audit has been superseded in the current migration-defined reference by multiple default/custom monitoring zones, release-time freezing, and `telematics_geofence_states`. Setup now has six readiness checks and no geofence gate. See [current monitoring architecture](geofence-monitoring.md).

The dated live audit below is the **2026-09-26/28 baseline**: 45 tables, 455 columns, and 59 foreign keys (30 business tables, 6 authorization/audit tables, and 9 Laravel infrastructure tables). It remains historical evidence, not a current live-database claim. The diagrams incorporate the source-reviewed migration delta described next and show persisted relationships, not merely model conveniences or planned capabilities.

## Current source-reviewed reference (2026-12-08)

This reference reconciles repository migrations through 2026-12-08. It is a migration-source review, not a live database query or proof that a hosted database has been migrated. Current full table and column totals have not been recalculated here; the 2026-09 live audit and 2026-10 source-inferred totals below retain their original dates and scope.

The current diagrams include later persisted rental outcomes and document delivery, configurable vehicle catalogs and inspection definitions, RC collection/review/model records, shared Admin and rental-motion records, booking feedback and finalized driving reports, account verification and recovery, operational failures, and document privacy/retention records. Later migrations add `customer_documents.dl_codes`, `vehicles.vehicle_type`, `booking_assignments.on_way_at` and `arrived_at`, `payments.received_by`, `receipt_notes`, `provider_amount`, `provider_environment` and `is_demo`, `rc_model_versions.training_basis`, and rental-trip/coverage metadata on `drive_monitoring_sessions`.

The active rental location collector stores a consented latest GPS point on `telematics_trips`; it does not append rows to `telematics_location_points`. RC originals and model artifacts remain private files. Database rows hold bounded metadata, indexes, state, summaries, annotations, and reports rather than raw high-frequency samples.

## Historical source-reviewed reference (2026-10-14)

The repository contains 40 migration files. If they are applied in timestamp order, the migration-defined shape is **48 tables and 510 columns**: 33 business tables, 6 authorization/audit tables, and 9 Laravel infrastructure tables. This count is inferred from the 2026-09-28 live baseline plus the 2026-10-01 and 2026-10-12 migration deltas; no live schema query or migration run was performed for this update. See the dated audit and its current-delta section for provenance and limits.

- `2026_10_01_000001_convert_geofences_to_monitoring_zones` changes `booking_geofences` from one row per booking to many rows per booking, adds `scope`, per-zone `notify_on_enter`/`notify_on_exit`, and nullable `frozen_at`, and enforces unique `(booking_id, source_geofence_id)`. Active default templates are copied to booking zones at Start Rental; custom zones are editable only before release, and all released rows are frozen. The setup session no longer has `booking_geofence_id`, and the removed `geofence_check` is not a readiness gate. `telematics_geofence_states` stores one state per `(telematics_trip_id, booking_geofence_id)`.
- `2026_10_12_000001_create_delivery_pricing` adds `delivery_pricing_settings` and `delivery_quotes`, plus `bookings.delivery_toll_fee`. A quote is bound to one user and vehicle, may be reviewed by one user, and may be consumed by at most one booking through nullable unique `booking_id`. `delivery_quotes.destination_point` is physically `TEXT`; Laravel encrypts/decrypts its temporary coordinate array, and expiry cleanup clears it.

**Readiness: READY WITH DOCUMENTED ISSUES.** The dated live baseline and source-reviewed migration delta can be diagrammed accurately; the retention and model-alignment issues in the audit should be resolved before a production schema freeze.

Mermaid cardinality follows database constraints: a nullable FK makes the parent optional for that child; a unique single-column FK makes the child zero-or-one per parent. Business-service restrictions that lack a database constraint are explained in prose rather than drawn as one-to-one.

## A. Domain ERD

This overview uses only real business tables. It omits detail rows to keep the rental lifecycle readable.

```mermaid
erDiagram
    users ||--o{ bookings : "user_id"
    vehicles ||--o{ bookings : "vehicle_id"
    users ||--o| customer_profiles : "user_id"
    users ||--o{ customer_documents : "user_id"
    vehicles ||--o{ vehicle_inspections : "vehicle_id"
    bookings o|--o{ vehicle_inspections : "booking_id"
    bookings ||--o{ payments : "booking_id"
    bookings ||--o| booking_assignments : "booking_id"
    users o|--o{ booking_assignments : "driver_id"
    bookings ||--o{ booking_additional_charges : "booking_id"
    vehicles ||--o{ vehicle_maintenance_records : "vehicle_id"
    geofences o|--o{ booking_geofences : "source_geofence_id"
    bookings ||--o{ booking_geofences : "booking_id"
    bookings ||--o| telematics_setup_sessions : "booking_id"
    telematics_setup_sessions ||--o{ telematics_setup_steps : "telematics_setup_session_id"
    bookings ||--o| telematics_trips : "booking_id"
    telematics_trips ||--o{ telematics_location_points : "telematics_trip_id"
    telematics_trips ||--o{ telematics_events : "trip_id"
    telematics_trips ||--o{ telematics_geofence_states : "telematics_trip_id"
    booking_geofences ||--o{ telematics_geofence_states : "booking_geofence_id"
    users ||--o{ delivery_quotes : "user_id"
    users o|--o{ delivery_quotes : "reviewed_by"
    vehicles ||--o{ delivery_quotes : "vehicle_id"
    bookings o|--o| delivery_quotes : "booking_id (unique)"
```

The diagram expresses **database capacity**, not current row counts. An inspection may lack a booking because initial and standalone condition snapshots are vehicle-scoped. A driver assignment may have no driver while assignment is pending. A trip is physically limited to one per booking by a unique FK, even though one Eloquent relationship is named as a collection.

## B. Complete physical ERD by bounded context

Every business and authorization/audit table appears in one primary diagram below. Referenced parent tables repeated in another context are abbreviated to their primary key. Relationship labels are the actual child FK columns. Polymorphic `model_type/model_id` and `subject_type/subject_id` pairs are described separately because MySQL has no FK to a single parent table for them.
### Identity and verification

```mermaid
erDiagram
    users {
        int id PK
        string email
        int is_active
    }
    customer_profiles {
        int id PK
        int user_id FK
        string verification_status
        datetime deleted_at
    }
    emergency_contacts {
        int id PK
        int user_id FK
    }
    customer_documents {
        int id PK
        int user_id FK
        string document_type
        string document_number
        date expires_at
        text full_name "nullable, encrypted"
        text address "nullable, encrypted"
        text dl_codes "nullable, encrypted"
        string status
        int reviewed_by FK
        datetime deleted_at
    }
    customer_document_files {
        int id PK
        int customer_document_id FK
        string role
        string file_path
    }
    notifications {
        int id PK
        int user_id FK
        int booking_id FK
        int customer_document_id FK
        string type
        string category
        string priority
        datetime read_at
    }
    bookings {
        int id PK
    }
    customer_documents ||--o{ customer_document_files : "customer_document_id"
    users o|--o{ customer_documents : "reviewed_by"
    users ||--o{ customer_documents : "user_id"
    users ||--o| customer_profiles : "user_id"
    users ||--o| emergency_contacts : "user_id"
    bookings o|--o{ notifications : "booking_id"
    customer_documents o|--o{ notifications : "customer_document_id"
    users o|--o{ notifications : "user_id"
```

### Fleet and vehicle catalog

```mermaid
erDiagram
    vehicles {
        int id PK
        int current_condition_inspection_id FK
        string name
        string plate_number
        decimal price_per_day
        string fuel_type
        string status
        datetime deleted_at
    }
    vehicle_images {
        int id PK
        int vehicle_id FK
        string image_path
        int is_primary
        int sort_order
    }
    vehicle_features {
        int id PK
        int vehicle_id FK
        string feature_name
    }
    vehicle_inspections {
        int id PK
    }
    vehicles ||--o{ vehicle_features : "vehicle_id"
    vehicles ||--o{ vehicle_images : "vehicle_id"
    vehicle_inspections o|--o{ vehicles : "current_condition_inspection_id"
```

### Booking, payment, and driver

```mermaid
erDiagram
    bookings {
        int id PK
        string booking_code
        int user_id FK
        int vehicle_id FK
        string rental_type
        datetime rental_start_at
        datetime rental_end_at
        string pickup_location_type
        string status
        string payment_status
        decimal remaining_balance
        datetime balance_due_at
        datetime balance_reminder_sent_at
        decimal total_amount
        datetime deleted_at
    }
    booking_events {
        int id PK
        int booking_id FK
        string event_type
        string old_status
        string new_status
        int actor_user_id FK
    }
    booking_assignments {
        int id PK
        int booking_id FK
        int driver_id FK
        datetime assigned_at
    }
    booking_terms {
        int id PK
        int booking_id FK
        text customer_signature
        string terms_version
        datetime accepted_at
    }
    booking_confirmation_emails {
        int id PK
        int booking_id FK
        datetime sent_at
        string status
    }
    payments {
        int id PK
        int booking_id FK
        int user_id FK
        string provider
        string status
        decimal amount
        string provider_order_id
        string provider_transaction_id
        int received_by FK
        text receipt_notes
        json provider_response
    }
    booking_additional_charges {
        int id PK
        int booking_id FK
        string type
        string description
        decimal amount
        string responsibility
        int responsible_user_id FK
        int created_by FK
    }
    payment_charge_allocations {
        int payment_id PK
        int booking_additional_charge_id PK
        decimal amount
    }
    users {
        int id PK
    }
    vehicles {
        int id PK
    }
    bookings ||--o{ booking_additional_charges : "booking_id"
    users o|--o{ booking_additional_charges : "created_by"
    users ||--o{ booking_additional_charges : "responsible_user_id"
    bookings ||--o| booking_assignments : "booking_id"
    users o|--o{ booking_assignments : "driver_id"
    bookings ||--o| booking_confirmation_emails : "booking_id"
    users o|--o{ booking_events : "actor_user_id"
    bookings ||--o{ booking_events : "booking_id"
    bookings ||--o| booking_terms : "booking_id"
    users ||--o{ bookings : "user_id"
    vehicles ||--o{ bookings : "vehicle_id"
    booking_additional_charges ||--o{ payment_charge_allocations : "booking_additional_charge_id"
    payments ||--o{ payment_charge_allocations : "payment_id"
    bookings ||--o{ payments : "booking_id"
    users ||--o{ payments : "user_id"
    users o|--o{ payments : "received_by"
```

### Inspection and condition

```mermaid
erDiagram
    vehicle_inspections {
        int id PK
        int vehicle_id FK
        int booking_id FK
        string type
        string status
        int odometer
        int fuel_level
        int based_on_inspection_id FK
        int created_by FK
    }
    vehicle_inspection_items {
        int id PK
        int inspection_id FK
        string category
        string item_key
        string item_label
        int value
    }
    vehicle_inspection_markers {
        int id PK
        int inspection_id FK
        int sequence_number
        string panel
        decimal x_position
        decimal y_position
        string issue_type
    }
    vehicle_inspection_signatures {
        int id PK
        int inspection_id FK
        string signer_type
        int user_id FK
        string signer_name
        string signature_path
        datetime signed_at
    }
    bookings {
        int id PK
    }
    users {
        int id PK
    }
    vehicles {
        int id PK
    }
    vehicle_inspections ||--o{ vehicle_inspection_items : "inspection_id"
    vehicle_inspections ||--o{ vehicle_inspection_markers : "inspection_id"
    vehicle_inspections ||--o{ vehicle_inspection_signatures : "inspection_id"
    users o|--o{ vehicle_inspection_signatures : "user_id"
    vehicle_inspections o|--o{ vehicle_inspections : "based_on_inspection_id"
    bookings o|--o{ vehicle_inspections : "booking_id"
    users o|--o{ vehicle_inspections : "created_by"
    vehicles ||--o{ vehicle_inspections : "vehicle_id"
```

### Maintenance

```mermaid
erDiagram
    vehicle_maintenance_plans {
        int id PK
        int vehicle_id FK
        string trigger_type
        int interval_km
        int interval_days
        int baseline_odometer
        date baseline_date
        date next_due_date
        int next_due_odometer
        int is_active
        int created_by FK
    }
    vehicle_maintenance_records {
        int id PK
        int vehicle_id FK
        int maintenance_plan_id FK
        string status
        datetime scheduled_start
        datetime scheduled_end
        datetime actual_started_at
        datetime completed_at
        int odometer_at_start
        int odometer_at_completion
        string service_provider
        decimal labor_cost
        decimal parts_cost
        decimal other_cost
        int condition_verification_required
        datetime completion_details_recorded_at
        int created_by FK
        int started_by FK
        int completed_by FK
        int cancelled_by FK
        int resulting_condition_inspection_id FK
    }
    users {
        int id PK
    }
    vehicle_inspections {
        int id PK
    }
    vehicles {
        int id PK
    }
    users o|--o{ vehicle_maintenance_plans : "created_by"
    vehicles ||--o{ vehicle_maintenance_plans : "vehicle_id"
    vehicle_inspections o|--o{ vehicle_maintenance_records : "resulting_condition_inspection_id"
    users o|--o{ vehicle_maintenance_records : "cancelled_by"
    users o|--o{ vehicle_maintenance_records : "completed_by"
    users o|--o{ vehicle_maintenance_records : "created_by"
    vehicle_maintenance_plans o|--o{ vehicle_maintenance_records : "maintenance_plan_id"
    users o|--o{ vehicle_maintenance_records : "started_by"
    vehicles ||--o{ vehicle_maintenance_records : "vehicle_id"
```

### Geofences

```mermaid
erDiagram
    geofences {
        int id PK
        string name
        string geometry_type
        decimal center_latitude
        decimal center_longitude
        decimal radius_meters
        json polygon_coordinates
        boolean notify_on_enter
        boolean notify_on_exit
        int created_by FK
        datetime deleted_at
    }
    booking_geofences {
        int id PK
        int booking_id FK
        int source_geofence_id FK
        string name_snapshot
        string geometry_type
        decimal center_latitude
        decimal center_longitude
        decimal radius_meters
        json polygon_coordinates
        string scope
        boolean notify_on_enter
        boolean notify_on_exit
        int assigned_by FK
        datetime frozen_at
    }
    bookings {
        int id PK
    }
    users {
        int id PK
    }
    users o|--o{ booking_geofences : "assigned_by"
    bookings ||--o{ booking_geofences : "booking_id"
    geofences o|--o{ booking_geofences : "source_geofence_id"
    users o|--o{ geofences : "created_by"
```

### Telematics

```mermaid
erDiagram
    telematics_setup_sessions {
        int id PK
        int booking_id FK
        string status
        datetime started_at
        datetime ready_at
        datetime released_at
    }
    telematics_setup_steps {
        int id PK
        int telematics_setup_session_id FK
        string step_type
        int attempt_number
        string status
        datetime started_at
        datetime completed_at
        text failure_reason
        json evidence
        int actor_user_id FK
    }
    telematics_trips {
        int id PK
        int booking_id FK
        int operator_user_id FK
        string status
        datetime paused_at
        datetime resumed_at
        decimal start_latitude
        decimal start_longitude
        decimal end_latitude
        decimal end_longitude
        decimal current_latitude
        decimal current_longitude
        decimal current_speed
        text latest_location "nullable, encrypted"
    }
    telematics_location_points {
        int id PK
        int telematics_trip_id FK
        decimal latitude
        decimal longitude
        decimal accuracy
        decimal speed
        decimal heading
        datetime captured_at
        datetime received_at
    }
    telematics_events {
        int id PK
        int trip_id FK
        string event_type
        string severity
        decimal latitude
        decimal longitude
        json metadata
        datetime occurred_at
    }
    telematics_geofence_states {
        int id PK
        int telematics_trip_id FK
        int booking_geofence_id FK
        boolean inside
        boolean uncertain
        boolean candidate_inside
        int candidate_count
        datetime candidate_started_at
        datetime last_captured_at
    }
    booking_geofences {
        int id PK
    }
    bookings {
        int id PK
    }
    users {
        int id PK
    }
    telematics_trips ||--o{ telematics_events : "trip_id"
    telematics_trips ||--o{ telematics_location_points : "telematics_trip_id"
    bookings ||--o| telematics_setup_sessions : "booking_id"
    users o|--o{ telematics_setup_steps : "actor_user_id"
    telematics_setup_sessions ||--o{ telematics_setup_steps : "telematics_setup_session_id"
    bookings ||--o| telematics_trips : "booking_id"
    users ||--o{ telematics_trips : "operator_user_id"
    telematics_trips ||--o{ telematics_geofence_states : "telematics_trip_id"
    booking_geofences ||--o{ telematics_geofence_states : "booking_geofence_id"
```

### Delivery pricing and quotes

```mermaid
erDiagram
    delivery_pricing_settings {
        int id PK
        decimal minimum_fee
        decimal included_km
        decimal per_km_rate
        string garage_address
        decimal garage_latitude
        decimal garage_longitude
    }
    delivery_quotes {
        uuid id PK
        int user_id FK
        int vehicle_id FK
        datetime rental_start_at
        datetime rental_end_at
        string owner_driver_coverage
        string destination_address
        string destination_place_id
        text destination_point "Encrypted temporary coordinates"
        datetime point_expires_at
        json pricing_snapshot
        decimal price_per_day
        int duration_days
        decimal subtotal
        decimal owner_driver_fee
        decimal delivery_fee
        decimal delivery_toll_fee
        string route_fingerprint
        string route_label
        string toll_status
        string status
        datetime expires_at
        datetime review_deadline
        int reviewed_by FK
        datetime reviewed_at
        string review_note
        int booking_id FK
    }
    bookings {
        int id PK
        decimal delivery_toll_fee
    }
    users {
        int id PK
    }
    vehicles {
        int id PK
    }
    users ||--o{ delivery_quotes : "user_id"
    vehicles ||--o{ delivery_quotes : "vehicle_id"
    users o|--o{ delivery_quotes : "reviewed_by"
    bookings o|--o| delivery_quotes : "booking_id (unique)"
```

### Authorization and audit

```mermaid
erDiagram
    roles {
        int id PK
        string name
        string guard_name
    }
    permissions {
        int id PK
        string name
        string guard_name
    }
    model_has_roles {
        int role_id PK
        string model_type PK
        int model_id PK
    }
    model_has_permissions {
        int permission_id PK
        string model_type PK
        int model_id PK
    }
    role_has_permissions {
        int permission_id PK
        int role_id PK
    }
    activity_log {
        int id PK
        text description
        string subject_type
        int subject_id
        string event
        string causer_type
        int causer_id
        datetime created_at
    }
    permissions ||--o{ model_has_permissions : "permission_id"
    roles ||--o{ model_has_roles : "role_id"
    permissions ||--o{ role_has_permissions : "permission_id"
    roles ||--o{ role_has_permissions : "role_id"
```

### Current rental outcomes, financial documents, and feedback

These migration-defined tables extend the booking/payment context above. The fields shown are intentionally limited to identity, key links, and workflow state.

~~~mermaid
erDiagram
    bookings {
        int id PK
    }
    users {
        int id PK
    }
    payments {
        int id PK
    }
    booking_additional_charges {
        int id PK
    }
    delivery_quotes {
        uuid id PK
    }
    late_return_pricing_settings {
        int id PK
        decimal small_vehicle_hourly_rate
        decimal large_vehicle_hourly_rate
    }
    booking_returns {
        int id PK
        int booking_id FK
        int received_by FK
        int reviewed_by FK
        int late_charge_id FK
    }
    booking_cancellations {
        int id PK
        int booking_id FK
        string kind
        int recorded_by FK
        int reviewed_by FK
        int refunded_by FK
    }
    booking_payment_documents {
        int id PK
        int booking_id FK
        int payment_id FK
        string delivery_status
    }
    booking_terms_revisions {
        int id PK
        int booking_id FK
        uuid delivery_quote_id FK
        string terms_version
    }
    booking_driver_updates {
        int id PK
        int booking_id FK
        int driver_id FK
        string delivery_status
    }
    booking_feedback {
        int id PK
        int booking_id FK
        int customer_id FK
        int rating
        boolean is_featured
    }
    rental_driving_reports {
        int id PK
        int booking_id FK
        int score
        int confirmed_events
        datetime finalized_at
    }
    booking_charge_emails {
        int id PK
        int booking_id FK
        int recipient_id FK
        int payment_id FK
        string delivery_status
    }
    bookings ||--o| booking_returns : booking_id
    users o|--o{ booking_returns : received_by
    users o|--o{ booking_returns : reviewed_by
    booking_additional_charges o|--o{ booking_returns : late_charge_id
    bookings ||--o| booking_cancellations : booking_id
    users o|--o{ booking_cancellations : recorded_by
    users o|--o{ booking_cancellations : reviewed_by
    users o|--o{ booking_cancellations : refunded_by
    bookings ||--o{ booking_payment_documents : booking_id
    payments ||--o| booking_payment_documents : payment_id
    bookings ||--o{ booking_terms_revisions : booking_id
    delivery_quotes o|--o{ booking_terms_revisions : delivery_quote_id
    bookings ||--o{ booking_driver_updates : booking_id
    users ||--o{ booking_driver_updates : driver_id
    bookings ||--o| booking_feedback : booking_id
    users ||--o{ booking_feedback : customer_id
    users o|--o{ booking_feedback : featured_by
    bookings ||--o| rental_driving_reports : booking_id
    bookings ||--o{ booking_charge_emails : booking_id
    users ||--o{ booking_charge_emails : recipient_id
    payments o|--o{ booking_charge_emails : payment_id
~~~

### Vehicle configuration library

The Owner-managed catalog and checklist library has no per-vehicle foreign keys. Existing vehicle and inspection values are retained as snapshots.

~~~mermaid
erDiagram
    vehicle_configuration_state {
        int id PK
    }
    vehicle_configuration_options {
        int id PK
        string section
        string key
        string name
        boolean is_active
    }
~~~

### RC research collection and review

The v1 session/trial tables remain in the schema. The current collection path uses native recordings with separately saved collection context, observations, processing runs, and annotation revisions.

~~~mermaid
erDiagram
    users {
        int id PK
    }
    rc_research_sessions {
        uuid id PK
        int user_id FK
        datetime consented_at
    }
    rc_research_trials {
        uuid id PK
        uuid session_id FK
        string observed_movement
        string quality
    }
    rc_collection_sessions {
        uuid id PK
        int user_id FK
        int session_number
    }
    rc_mount_versions {
        uuid id PK
        uuid session_id FK
        int mount_number
    }
    rc_native_recordings {
        uuid id PK
        int user_id FK
        string state
        datetime started_at
    }
    rc_native_recording_chunks {
        int id PK
        uuid recording_id FK
        string channel
        int chunk_index
    }
    rc_collection_contexts {
        uuid recording_id PK, FK
        uuid mount_id FK
        int capture_number
    }
    rc_observation_revisions {
        uuid id PK
        uuid recording_id FK
        int user_id FK
        int revision
    }
    rc_processing_runs {
        uuid id PK
        uuid recording_id FK
        string version
        int cutoff_hz
    }
    rc_annotation_revisions {
        uuid id PK
        uuid recording_id FK
        int reviewer_id FK
        int revision
    }
    rc_maneuver_contact_reviews {
        uuid recording_id PK, FK
        uuid observation_revision_id FK
    }
    rc_research_sessions ||--o{ rc_research_trials : session_id
    users ||--o{ rc_research_sessions : user_id
    users ||--o{ rc_collection_sessions : user_id
    rc_collection_sessions ||--o{ rc_mount_versions : session_id
    users ||--o{ rc_native_recordings : user_id
    rc_native_recordings ||--o{ rc_native_recording_chunks : recording_id
    rc_native_recordings ||--o| rc_collection_contexts : recording_id
    rc_mount_versions ||--o{ rc_collection_contexts : mount_id
    rc_native_recordings ||--o{ rc_observation_revisions : recording_id
    users ||--o{ rc_observation_revisions : user_id
    rc_native_recordings ||--o{ rc_processing_runs : recording_id
    rc_native_recordings ||--o{ rc_annotation_revisions : recording_id
    users ||--o{ rc_annotation_revisions : reviewer_id
    rc_native_recordings ||--o| rc_maneuver_contact_reviews : recording_id
    rc_observation_revisions o|--o{ rc_maneuver_contact_reviews : observation_revision_id
~~~

### RC model versions and connected monitoring

~~~mermaid
erDiagram
    users {
        int id PK
    }
    rc_processing_runs {
        uuid id PK
    }
    telematics_trips {
        int id PK
    }
    rc_model_versions {
        uuid id PK
        int user_id FK
        string name
        string state
    }
    rc_model_state {
        int id PK
        uuid active_version_id FK
        int revision
    }
    drive_monitoring_sessions {
        uuid id PK
        int user_id FK
        uuid reference_run_id FK
        int telematics_trip_id FK
        string sensor_platform
        string status
    }
    drive_monitoring_batches {
        uuid id PK
        uuid session_id FK
    }
    drive_monitoring_events {
        uuid id PK
        uuid session_id FK
        string target
        string status
    }
    rental_motion_intervals {
        int id PK
        uuid session_id FK
        int start_ms
        int end_ms
    }
    users ||--o{ rc_model_versions : user_id
    rc_model_versions o|--o{ rc_model_state : active_version_id
    users ||--o{ drive_monitoring_sessions : user_id
    rc_processing_runs o|--o{ drive_monitoring_sessions : reference_run_id
    telematics_trips o|--o{ drive_monitoring_sessions : telematics_trip_id
    drive_monitoring_sessions ||--o{ drive_monitoring_batches : session_id
    drive_monitoring_sessions ||--o{ drive_monitoring_events : session_id
    drive_monitoring_sessions ||--o{ rental_motion_intervals : session_id
~~~

The same drive-monitoring tables hold Admin RC monitoring and separately consented rental motion. The session's nullable trip FK links rental motion to an existing released trip. RC model selections and artifacts are not represented as relational training-sample rows; source snapshots and model files use bounded/private storage.

### Account lifecycle, document privacy, and operations

~~~mermaid
erDiagram
    users {
        int id PK
    }
    bookings {
        int id PK
    }
    customer_documents {
        int id PK
    }
    pending_mobile_registrations {
        uuid id PK
        string email
        datetime expires_at
    }
    mobile_password_resets {
        uuid id PK
        int user_id FK
        datetime expires_at
    }
    admin_invitations {
        int id PK
        string email
        int invited_by FK
        datetime expires_at
    }
    owner_verifications {
        uuid id PK
        int actor_id FK
        int owner_id FK
        string action
        datetime expires_at
    }
    owner_email_changes {
        int user_id PK, FK
        datetime expires_at
    }
    document_privacy_acceptances {
        int id PK
        int user_id FK
        int document_id FK
        string notice_version
    }
    document_retention_file_deletions {
        int id PK
        int user_id
        string file_path
    }
    operational_errors {
        int id PK
        int booking_id FK
        int actor_user_id FK
        int resolved_by FK
        string category
    }
    activity_log_settings {
        int id PK
        int activity_after_id
        int failure_after_id
    }
    management_role_snapshots {
        int id PK
        json permissions
    }
    users o|--o{ mobile_password_resets : user_id
    users ||--o{ admin_invitations : invited_by
    users ||--o{ owner_verifications : actor_id
    users ||--o{ owner_verifications : owner_id
    users ||--o| owner_email_changes : user_id
    users ||--o{ document_privacy_acceptances : user_id
    customer_documents ||--o{ document_privacy_acceptances : document_id
    bookings o|--o{ operational_errors : booking_id
    users o|--o{ operational_errors : actor_user_id
    users o|--o{ operational_errors : resolved_by
~~~

The registration staging, retention deletion, activity boundary, and role snapshot tables intentionally have no SQL foreign key for every stored identifier. Polymorphic Spatie role and permission pivots remain in the authorization diagram above.

## Data dictionary: business tables

| Table | Purpose | Primary owner / parent | Important relationships |
| --- | --- | --- | --- |
| `users` | Authenticated account for renters, personnel, and drivers. | Identity root | No FK parent |
| `customer_profiles` | Customer details and self-drive eligibility projection. | users | `users` via `user_id` |
| `emergency_contacts` | One emergency contact per account. | users | `users` via `user_id` |
| `customer_documents` | Customer document metadata and review decision. | users | `users` via `reviewed_by`, `users` via `user_id` |
| `customer_document_files` | Document file roles and stored paths. | customer_documents | `customer_documents` via `customer_document_id` |
| `vehicles` | Fleet master record and pointer to accepted current condition. | Fleet root | `vehicle_inspections` via `current_condition_inspection_id` |
| `vehicle_images` | Catalog image paths and display order. | vehicles | `vehicles` via `vehicle_id` |
| `vehicle_features` | Named vehicle amenities. | vehicles | `vehicles` via `vehicle_id` |
| `bookings` | Renter, vehicle, rental period, quote, and payment projection. | users + vehicles | `users` via `user_id`, `vehicles` via `vehicle_id` |
| `booking_events` | Booking status and operational milestone history. | bookings | `users` via `actor_user_id`, `bookings` via `booking_id` |
| `booking_assignments` | One current assigned driver per booking. | bookings | `bookings` via `booking_id`, `users` via `driver_id` |
| `booking_terms` | Accepted rental terms and customer signature. | bookings | `bookings` via `booking_id` |
| `booking_confirmation_emails` | Confirmation-email delivery state. | bookings | `bookings` via `booking_id` |
| `payments` | Manual and provider-backed payment/order records. | bookings + users | `bookings` via `booking_id`, `users` via `user_id` |
| `booking_additional_charges` | Post-return charge and responsible account. | bookings | `bookings` via `booking_id`, `users` via `created_by`, `users` via `responsible_user_id` |
| `payment_charge_allocations` | Amount of a payment allocated to a charge. | payments + booking_additional_charges | `booking_additional_charges` via `booking_additional_charge_id`, `payments` via `payment_id` |
| `vehicle_inspections` | Initial, condition-update, outgoing, or incoming condition snapshot. | vehicles; optionally bookings | `vehicle_inspections` via `based_on_inspection_id`, `bookings` via `booking_id`, `users` via `created_by`, `vehicles` via `vehicle_id` |
| `vehicle_inspection_items` | Historical checklist answer and label. | vehicle_inspections | `vehicle_inspections` via `inspection_id` |
| `vehicle_inspection_markers` | Body issue marker and location. | vehicle_inspections | `vehicle_inspections` via `inspection_id` |
| `vehicle_inspection_signatures` | Signer identity, time, and private file reference. | vehicle_inspections | `vehicle_inspections` via `inspection_id`, `users` via `user_id` |
| `vehicle_maintenance_plans` | Editable mileage/date maintenance reminder. | vehicles | `users` via `created_by`, `vehicles` via `vehicle_id` |
| `vehicle_maintenance_records` | Scheduled and completed service work with costs. | vehicles; optionally a plan | `vehicle_inspections` via `resulting_condition_inspection_id`, `users` via `cancelled_by`, `users` via `completed_by`, `users` via `created_by`, `vehicle_maintenance_plans` via `maintenance_plan_id`, `users` via `started_by`, `vehicles` via `vehicle_id` |
| `geofences` | Reusable circle or polygon boundary template. | Template root | `users` via `created_by` |
| `booking_geofences` | Booking-scoped default/custom monitoring-zone snapshots; many may belong to one booking until release freezes them. | bookings; optionally geofences | `users` via `assigned_by`, `bookings` via `booking_id`, `geofences` via `source_geofence_id` |
| `telematics_setup_sessions` | One pre-release handover workflow per self-drive booking, independent of zone configuration. | bookings | `bookings` via `booking_id` |
| `telematics_setup_steps` | Retryable, typed setup check attempts. | telematics_setup_sessions | `users` via `actor_user_id`, `telematics_setup_sessions` via `telematics_setup_session_id` |
| `telematics_trips` | One post-release driving lifecycle per booking. | bookings + operator users | `bookings` via `booking_id`, `users` via `operator_user_id` |
| `telematics_location_points` | Legacy timestamped route-history rows; the current collector writes the latest consented point on the trip. | telematics_trips | `telematics_trips` via `telematics_trip_id` |
| `telematics_events` | Significant active-trip occurrences. | telematics_trips | `telematics_trips` via `trip_id` |
| `telematics_geofence_states` | Per-trip, per-frozen-zone membership/debounce state. | telematics_trips + booking_geofences | `telematics_trips` via `telematics_trip_id`, `booking_geofences` via `booking_geofence_id`; unique pair |
| `notifications` | Recipient-facing in-app messages and optional subject links. | users; optionally bookings/documents | `bookings` via `booking_id`, `customer_documents` via `customer_document_id`, `users` via `user_id` |
| `delivery_pricing_settings` | Singleton-style delivery fee inputs and garage point. | Configuration root | No foreign keys |
| `delivery_quotes` | Expiring delivery route/price snapshot bound to a customer and vehicle. | users + vehicles; optionally booking/reviewer | `users` via `user_id` and `reviewed_by`, `vehicles` via `vehicle_id`, `bookings` via nullable unique `booking_id` |

## Additional migration-defined table dictionary (through 2026-12-08)

| Table | Purpose | Parent / boundary | Important relationships |
| --- | --- | --- | --- |
| late_return_pricing_settings | Configured hourly late-return rates. | Configuration row | No foreign keys |
| booking_returns | Physical vehicle receipt and reviewed late charge. | bookings | Unique booking_id; optional received_by, reviewed_by, and late_charge_id |
| booking_cancellations | Cancellation/no-show decision and external refund record. | bookings | Unique booking_id; optional recorded_by, reviewed_by, and refunded_by |
| booking_payment_documents | Immutable rental-information and receipt pair with delivery state. | bookings + payments | booking_id; unique payment_id |
| booking_terms_revisions | Accepted terms and rental context snapshots. | bookings; optionally delivery_quotes | booking_id; nullable delivery_quote_id |
| booking_driver_updates | Driver pickup/release email outbox and retry state. | bookings + users | booking_id, driver_id |
| booking_feedback | One customer rating/review per completed booking and feature curation. | bookings + users | Unique booking_id; customer_id; nullable featured_by |
| rental_driving_reports | Final driving score, confirmed-event count, and snapshot. | bookings | Unique booking_id |
| booking_charge_emails | Finalized-charge and payment email outbox. | bookings + users; optionally payments | booking_id, recipient_id, nullable payment_id |
| vehicle_configuration_state | Singleton checklist/configuration revision state. | Configuration row | No foreign keys |
| vehicle_configuration_options | Persistent vehicle and inspection choice library. | Configuration root | No vehicle FK; values are retained on vehicles and inspection snapshots |
| rc_research_sessions | Historical v1 research-session metadata. | users | user_id |
| rc_research_trials | Historical v1 labeled trials and bounded summaries. | rc_research_sessions | session_id |
| rc_collection_sessions | Native collection session and group metadata. | users | user_id |
| rc_mount_versions | Remount history within a collection session. | rc_collection_sessions | session_id |
| rc_native_recordings | Encrypted native recording manifest and verification metadata. | users | user_id |
| rc_native_recording_chunks | Encrypted recording chunk index and checksums. | rc_native_recordings | recording_id |
| rc_collection_contexts | One synced collection context per recording. | rc_native_recordings + rc_mount_versions | recording_id, mount_id |
| rc_observation_revisions | Separately saved, revisioned observations. | rc_native_recordings + users | recording_id, user_id |
| rc_processing_runs | Versioned bounded preparation result and private payload reference. | rc_native_recordings | recording_id |
| rc_annotation_revisions | Revisioned labels and review state. | rc_native_recordings + users | recording_id, reviewer_id |
| rc_maneuver_contact_reviews | Saved maneuver-contact review state. | rc_native_recordings; optionally rc_observation_revisions | recording_id, nullable observation_revision_id |
| drive_monitoring_sessions | Admin RC or consented rental motion session. | users; optionally rc_processing_runs and telematics_trips | user_id, nullable reference_run_id, nullable telematics_trip_id |
| drive_monitoring_batches | Encrypted/idempotent monitoring batch receipt and predictions. | drive_monitoring_sessions | session_id |
| drive_monitoring_events | Grouped Admin monitoring event. | drive_monitoring_sessions | session_id |
| rental_motion_intervals | Received motion coverage intervals for a rental session. | drive_monitoring_sessions | session_id |
| rc_model_versions | Admin-owned candidate model metadata and frozen selection. | users | user_id |
| rc_model_state | Singleton active-model pointer and revision. | rc_model_versions | Nullable active_version_id |
| pending_mobile_registrations | Temporary email/code-backed mobile registration state. | Account workflow | No user FK before registration completes |
| mobile_password_resets | Hashed mobile password-reset challenge. | Optionally users | Nullable user_id |
| admin_invitations | Admin invitation state. | users | invited_by |
| owner_verifications | Owner email challenge bound to actor, action, payload, and state. | users | actor_id, owner_id |
| owner_email_changes | Owner email-change challenge. | users | user_id is the primary key and FK |
| document_privacy_acceptances | Versioned privacy acceptance for a customer document. | users + customer_documents | user_id, document_id |
| document_retention_file_deletions | File deletion retry queue. | Retention boundary | user_id is indexed data, not a foreign key |
| operational_errors | Selected operational failures and resolution state. | Optionally bookings and users | Nullable booking_id, actor_user_id, resolved_by |
| activity_log_settings | Singleton start boundary for visible activity/failure entries. | Configuration row | No foreign keys |
| management_role_snapshots | Reversible permission and membership migration snapshot. | Migration snapshot | No foreign keys |

The table list follows migration source through 2026-12-08. It does not assert that a deployed database has applied every migration.

## Historical integrity and physical boundaries

- `booking_geofences` stores many copied circle or polygon monitoring zones per booking. `scope` distinguishes `default` copies from `custom` zones; the nullable source FK is unique with `booking_id`, allowing multiple custom rows while preventing a duplicate default source for one booking. Before release, custom rows can be edited or deleted and active defaults are presented dynamically. At Start Rental, active defaults are copied into the booking, all rows are frozen with `frozen_at`, and the model rejects updates/deletes to released rows. A hard-deleted template would set `source_geofence_id` null but leave the frozen geometry; the `geofences` model uses soft deletes, and a default may be deactivated or soft-deleted even when existing snapshots reference it.
- `vehicles.current_condition_inspection_id` points to the accepted finalized condition. `vehicle_inspections.based_on_inspection_id` records snapshot lineage: current to outgoing to incoming/new current. Initial and standalone condition-update rows have no booking. Finalized inspections and child rows are protected against ordinary model updates/deletes; DB cascades still apply if their parent is physically deleted.
- Inspection checklist rows and marker rows contain snapshot values, and signature rows keep signer identity/time plus a private file path. Vehicle catalog images and document files also use path rows; the image/signature bytes are stored outside MySQL.
- `booking_events` is the persisted booking lifecycle/milestone timeline. `booking_terms` and `booking_confirmation_emails` each have a unique booking FK. `booking_assignments` stores only the current driver assignment; reassignment activity is logged separately, not as multiple assignment rows.
- `payments` contains manual and PayPal transactions/orders. A PayPal checkout is an Eloquent view over rows with `provider = paypal`, not a physical `paypal_checkouts` table. `payment_charge_allocations` gives each payment/charge pair an allocated amount. Booking status and the booking payment-status projection are distinct.
- A supported Self Drive or With Assigned Driver `telematics_setup_session` is pre-release, with multiple append-only `telematics_setup_steps` attempts and no booking-zone FK. The six readiness checks do not include a geofence gate; five calibration summaries use the same attempts table. A post-release `telematics_trip` is separate and has at most one row per booking. Trip current-location fields are a latest-state cache; `telematics_events` stores significant occurrences; `telematics_geofence_states` keeps one debounced membership state per trip and frozen booking zone.
- Current consented rental GPS overwrites the encrypted latest-location value on `telematics_trips`; the current collector does not append `telematics_location_points` rows. The latter remains a legacy route-history table in the migration-defined schema.
- Delivery pricing is split into editable `delivery_pricing_settings` and immutable-in-use `delivery_quotes`. A quote stores a pricing snapshot, route fingerprint, toll review state, and temporary destination coordinates. `destination_point` is a physical `TEXT` column containing Laravel-encrypted data and is cleared after `point_expires_at`; route geometry is not persisted. Nullable unique `delivery_quotes.booking_id` permits at most one booking to consume a quote.
- `activity_log` has polymorphic `subject` and `causer` pairs, without SQL FKs. `model_has_roles`, `model_has_permissions`, and `personal_access_tokens` likewise use polymorphic model references. Those are not drawn as direct user FKs.

## Implemented database architecture

The physical schema and Laravel services support customer verification, vehicles, booking/payment/charge records, driver assignment, condition inspections, maintenance, multiple monitoring zones, release-time zone freezing, pre-release setup attempts, delivery quote snapshots, return and cancellation review, payment documents, customer feedback, and finalized rental driving reports. Telematics has six readiness checks and five bounded calibration exercises, with no geofence release gate. The consented rental GPS collector overwrites the encrypted latest trip location, including explicit background mode; connected RC rental motion uses drive-monitoring sessions linked to that trip. The [central telematics guide](telematics-master-plan.md) distinguishes implemented storage and code from deployment and physical acceptance.

## Current verification and deployment limits

RC collection, bounded preparation, revisioned labels/observations, drive monitoring, model-version records, and final rental reports are represented in the current migrations. Raw sensor samples and model artifacts remain private files rather than ordinary SQL rows. The model worker, hosted migration rollout, and physical device/rental acceptance remain separate checks recorded in the central guide.

The RC feature set and scoring behavior remain experimental and do not establish road-safety or real-car accuracy. Table existence is not proof that hosted migrations, workers, files, or physical workflows are operational. The central guide remains authoritative for those limits and future work.

## Infrastructure outside the business diagrams

The 2026-09-26/28 live audit included `migrations`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs`, `sessions`, `personal_access_tokens`, and `password_reset_tokens`; the migration-defined current reference retains those infrastructure tables. Their schemas and indexes are inventoried in the historical audit document; they are not JamJade rental entities.

## Delivery pricing extension (`2026_10_12_000001_create_delivery_pricing`; reviewed 2026-10-14)

The delivery migration adds `delivery_pricing_settings` (singleton rates and garage point) and `delivery_quotes` (customer/vehicle references, bound schedule and coverage, monetary snapshot, review actor, encrypted temporary destination point, and a unique optional `booking_id`). `bookings.delivery_toll_fee` records the accepted initial delivery toll separately from rental additional charges. A booking has at most one consumed quote. Historical audit table counts above remain tied to their original dates. See [delivery pricing](delivery-pricing.md) for the complete contract and retention boundary.

Cash source update — 2026-12-04: the new migration adds nullable
`payments.received_by -> users.id` (null on deletion) and nullable `receipt_notes`.
They record an authorized cash receipt; payer `user_id` retains its meaning.
This is a migration-source update, not evidence that a hosted database was
migrated. Cash reuses existing payment purposes/statuses and charge allocations;
see [cash lifecycle](booking-rental-lifecycle.md#cash-down-payments-and-settlement--2026-12-04).
