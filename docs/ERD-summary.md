# JamJade presentation ERD

This presentation view follows the Laravel migration source through **2026-12-08**. It is not a live database audit: the checked 2026-09-28 live counts and the 2026-10-14 source-inferred counts are historical snapshots, not current totals. The diagrams add the main rental, fleet, monitoring, and RC research records introduced since that snapshot. Each box keeps only its ID, key links, and a few useful state fields.

The four diagrams group tables by workflow and repeat shared roots such as users, bookings, vehicles, and trips where that makes a relationship easier to read. Connectors represent database foreign keys. Role assignment is polymorphic and is detailed in the [canonical ERD](ERD.md). The canonical ERD is the full physical reference; this view shows the role/permission core and groups out lower-level invitation, verification, audit, and Laravel framework tables.

## Rental, payment, and customer records

~~~mermaid
erDiagram
    users {
        bigint id PK
        string name
        string email
        boolean is_active
    }
    customer_profiles {
        bigint id PK
        bigint user_id FK
        boolean can_self_drive
        string verification_status
    }
    emergency_contacts {
        bigint id PK
        bigint user_id FK
    }
    customer_documents {
        bigint id PK
        bigint user_id FK
        string document_type
        string status
    }
    customer_document_files {
        bigint id PK
        bigint customer_document_id FK
        string role
    }
    vehicles {
        bigint id PK
        string plate_number
        string status
        decimal price_per_day
    }
    bookings {
        bigint id PK
        bigint user_id FK
        bigint vehicle_id FK
        string rental_type
        string status
        decimal total_amount
    }
    booking_assignments {
        bigint id PK
        bigint booking_id FK
        bigint driver_id FK
    }
    booking_terms {
        bigint id PK
        bigint booking_id FK
        string terms_version
        datetime accepted_at
    }
    booking_terms_revisions {
        bigint id PK
        bigint booking_id FK
        uuid delivery_quote_id FK
        string terms_version
        datetime accepted_at
    }
    booking_cancellations {
        bigint id PK
        bigint booking_id FK
        string kind
        decimal refund_amount
    }
    booking_returns {
        bigint id PK
        bigint booking_id FK
        bigint received_by FK
        decimal approved_late_charge
    }
    payments {
        bigint id PK
        bigint booking_id FK
        bigint user_id FK
        string purpose
        string status
        decimal amount
    }
    booking_payment_documents {
        bigint id PK
        bigint booking_id FK
        bigint payment_id FK
        string delivery_status
    }
    booking_additional_charges {
        bigint id PK
        bigint booking_id FK
        bigint responsible_user_id FK
        decimal amount
    }
    payment_charge_allocations {
        bigint payment_id PK
        bigint booking_additional_charge_id PK
        decimal amount
    }
    booking_feedback {
        bigint id PK
        bigint booking_id FK
        bigint customer_id FK
        int rating
        boolean is_featured
    }
    rental_driving_reports {
        bigint id PK
        bigint booking_id FK
        int score
        int confirmed_events
    }
    delivery_quotes {
        uuid id PK
        bigint user_id FK
        bigint vehicle_id FK
        bigint booking_id FK
        decimal delivery_fee
        string status
    }
    notifications {
        bigint id PK
        bigint user_id FK
        bigint booking_id FK
        bigint customer_document_id FK
        string type
        datetime read_at
    }

    users ||--o| customer_profiles : user_id
    users ||--o| emergency_contacts : user_id
    users ||--o{ customer_documents : user_id
    customer_documents ||--o{ customer_document_files : customer_document_id
    users ||--o{ bookings : user_id
    vehicles ||--o{ bookings : vehicle_id
    bookings ||--o| booking_assignments : booking_id
    users o|--o{ booking_assignments : driver_id
    bookings ||--o| booking_terms : booking_id
    bookings ||--o{ booking_terms_revisions : booking_id
    delivery_quotes o|--o{ booking_terms_revisions : delivery_quote_id
    bookings ||--o| booking_cancellations : booking_id
    bookings ||--o| booking_returns : booking_id
    users o|--o{ booking_returns : received_by
    booking_additional_charges o|--o{ booking_returns : late_charge_id
    bookings ||--o{ payments : booking_id
    users ||--o{ payments : user_id
    bookings ||--o{ booking_payment_documents : booking_id
    payments ||--o| booking_payment_documents : payment_id
    bookings ||--o{ booking_additional_charges : booking_id
    payments ||--o{ payment_charge_allocations : payment_id
    booking_additional_charges ||--o{ payment_charge_allocations : booking_additional_charge_id
    bookings ||--o| booking_feedback : booking_id
    users ||--o{ booking_feedback : customer_id
    bookings ||--o| rental_driving_reports : booking_id
    users ||--o{ delivery_quotes : user_id
    vehicles ||--o{ delivery_quotes : vehicle_id
    bookings o|--o| delivery_quotes : booking_id
    users o|--o{ notifications : user_id
    bookings o|--o{ notifications : booking_id
    customer_documents o|--o{ notifications : customer_document_id
~~~

## Roles and permissions

~~~mermaid
erDiagram
    roles {
        bigint id PK
        string name
    }
    permissions {
        bigint id PK
        string name
    }
    model_has_roles {
        bigint role_id PK, FK
        string model_type PK
        bigint model_id PK
    }
    model_has_permissions {
        bigint permission_id PK, FK
        string model_type PK
        bigint model_id PK
    }
    role_has_permissions {
        bigint permission_id PK, FK
        bigint role_id PK, FK
    }

    roles ||--o{ model_has_roles : role_id
    permissions ||--o{ model_has_permissions : permission_id
    roles ||--o{ role_has_permissions : role_id
    permissions ||--o{ role_has_permissions : permission_id
~~~

Role and direct-permission assignments use polymorphic model_type/model_id columns, so there is no SQL foreign key from those pivots to users.

## Fleet, condition, and rental monitoring

~~~mermaid
erDiagram
    users {
        bigint id PK
    }
    vehicles {
        bigint id PK
        string plate_number
        string vehicle_type
        string status
    }
    bookings {
        bigint id PK
        bigint vehicle_id FK
        string rental_type
        string status
    }
    vehicle_configuration_options {
        bigint id PK
        string section
        string name
        boolean is_active
    }
    vehicle_configuration_state {
        int id PK
    }
    vehicle_inspections {
        bigint id PK
        bigint vehicle_id FK
        bigint booking_id FK
        string type
        string status
        datetime finalized_at
    }
    vehicle_inspection_items {
        bigint id PK
        bigint inspection_id FK
        string item_key
        int value
    }
    vehicle_inspection_markers {
        bigint id PK
        bigint inspection_id FK
        string panel
        string issue_type
    }
    vehicle_inspection_signatures {
        bigint id PK
        bigint inspection_id FK
        bigint user_id FK
        datetime signed_at
    }
    vehicle_maintenance_plans {
        bigint id PK
        bigint vehicle_id FK
        string trigger_type
        boolean is_active
    }
    vehicle_maintenance_records {
        bigint id PK
        bigint vehicle_id FK
        bigint maintenance_plan_id FK
        string status
    }
    geofences {
        bigint id PK
        string name
        string geometry_type
        boolean is_active
        bigint created_by FK
    }
    booking_geofences {
        bigint id PK
        bigint booking_id FK
        bigint source_geofence_id FK
        string scope
        datetime frozen_at
    }
    telematics_setup_sessions {
        bigint id PK
        bigint booking_id FK
        string status
    }
    telematics_setup_steps {
        bigint id PK
        bigint telematics_setup_session_id FK
        string step_type
        string status
    }
    telematics_trips {
        bigint id PK
        bigint booking_id FK
        bigint operator_user_id FK
        string status
        text latest_location
    }
    telematics_events {
        bigint id PK
        bigint trip_id FK
        string event_type
        string severity
    }
    telematics_geofence_states {
        bigint id PK
        bigint telematics_trip_id FK
        bigint booking_geofence_id FK
        boolean inside
        boolean uncertain
    }

    vehicles ||--o{ bookings : vehicle_id
    vehicles ||--o{ vehicle_inspections : vehicle_id
    bookings o|--o{ vehicle_inspections : booking_id
    vehicle_inspections ||--o{ vehicle_inspection_items : inspection_id
    vehicle_inspections ||--o{ vehicle_inspection_markers : inspection_id
    vehicle_inspections ||--o{ vehicle_inspection_signatures : inspection_id
    users o|--o{ vehicle_inspection_signatures : user_id
    vehicles ||--o{ vehicle_maintenance_plans : vehicle_id
    vehicles ||--o{ vehicle_maintenance_records : vehicle_id
    vehicle_maintenance_plans o|--o{ vehicle_maintenance_records : maintenance_plan_id
    users o|--o{ geofences : created_by
    bookings ||--o{ booking_geofences : booking_id
    geofences o|--o{ booking_geofences : source_geofence_id
    bookings ||--o| telematics_setup_sessions : booking_id
    telematics_setup_sessions ||--o{ telematics_setup_steps : telematics_setup_session_id
    users o|--o{ telematics_setup_steps : actor_user_id
    bookings ||--o| telematics_trips : booking_id
    users ||--o{ telematics_trips : operator_user_id
    telematics_trips ||--o{ telematics_events : trip_id
    telematics_trips ||--o{ telematics_geofence_states : telematics_trip_id
    booking_geofences ||--o{ telematics_geofence_states : booking_geofence_id
~~~

The vehicle configuration tables are a shared option library, not per-vehicle foreign-key records. A trip holds the current encrypted GPS location; the separate telematics_location_points table remains in the schema but is not written by the current location collector. Setup checks and zone membership are separate: a zone does not gate rental release, and Start Rental freezes the booking's zone rows.

## RC research, processing, and model records

~~~mermaid
erDiagram
    users {
        bigint id PK
    }
    rc_collection_sessions {
        uuid id PK
        bigint user_id FK
        int session_number
    }
    rc_mount_versions {
        uuid id PK
        uuid session_id FK
        int mount_number
    }
    rc_native_recordings {
        uuid id PK
        bigint user_id FK
        string state
        datetime started_at
    }
    rc_native_recording_chunks {
        bigint id PK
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
        bigint user_id FK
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
        bigint reviewer_id FK
        int revision
    }
    rc_maneuver_contact_reviews {
        uuid recording_id PK, FK
        uuid observation_revision_id FK
    }
    drive_monitoring_sessions {
        uuid id PK
        bigint user_id FK
        uuid reference_run_id FK
        bigint telematics_trip_id FK
        string sensor_platform
        string status
    }
    drive_monitoring_batches {
        uuid id PK
        uuid session_id FK
        string content_sha256
    }
    drive_monitoring_events {
        uuid id PK
        uuid session_id FK
        string target
        string status
    }
    rental_motion_intervals {
        bigint id PK
        uuid session_id FK
        int start_ms
        int end_ms
    }
    rc_model_versions {
        uuid id PK
        bigint user_id FK
        string name
        string state
    }
    rc_model_state {
        int id PK
        uuid active_version_id FK
        int revision
    }
    telematics_trips {
        bigint id PK
        string status
    }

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
    users ||--o{ rc_model_versions : user_id
    rc_model_versions o|--o{ rc_model_state : active_version_id
    users ||--o{ drive_monitoring_sessions : user_id
    rc_processing_runs o|--o{ drive_monitoring_sessions : reference_run_id
    telematics_trips o|--o{ drive_monitoring_sessions : telematics_trip_id
    drive_monitoring_sessions ||--o{ drive_monitoring_batches : session_id
    drive_monitoring_sessions ||--o{ drive_monitoring_events : session_id
    drive_monitoring_sessions ||--o{ rental_motion_intervals : session_id
~~~

The Admin and rental motion rows share the drive-monitoring tables. RC evidence, model artifacts, and raw sensor streams are protected files; these tables store bounded metadata and summaries, not one SQL row per sensor sample. The older rc_research_sessions and rc_research_trials tables remain as legacy v1 storage and are documented in the canonical ERD.

## Details grouped out

The canonical ERD lists the remaining persisted tables and their exact foreign keys. The presentation diagrams also group out:

- Booking timeline and message delivery records such as booking_events, booking_confirmation_emails, booking_driver_updates, and booking_charge_emails.
- Fee configuration and account/privacy records such as delivery_pricing_settings, late_return_pricing_settings, document_privacy_acceptances, and document_retention_file_deletions.
- Vehicle catalog details such as images and features.
- Invitation, account-verification, operational-error, and Laravel infrastructure tables; roles and permissions are shown separately above.
- Legacy v1 research-session/trial tables and details stored in encrypted private files.

Video, dashcam, and uploaded driving footage are outside the current scope and are not part of this ERD.
