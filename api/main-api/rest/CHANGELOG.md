# Changelog

## 0.0.140 (proposal, pending approval)

Spec only. No repository tag is created by this change until approved. `info.version` stays `0.0.125`. Adds `getBusinessAttendanceHours`, an additive read that returns reportable and pending worked seconds by user and business-local day from one consistent worklog-state snapshot. Existing `getBusinessReports` and its `reviewStatus` semantics are unchanged.

### Added

- `GET /api/v1/businesses/{businessId}/reports/attendance-hours` (`getBusinessAttendanceHours`) with inclusive `from`/`to`, optional `userIds`, and optional `jobRoleId`. Each result includes `clockedSeconds` (CONFIRMED + APPROVED) and `pendingReviewSeconds` (PENDING_RECONCILIATION + PENDING_REVIEW), net of effective closed breaks and attributed by business-local clock-in date.
- The two buckets are mutually exclusive per worklog at one consistent snapshot. Open and REJECTED worklogs count in neither. Job-role attribution and filtering match existing report rules for matched, unmatched, and ambiguous worklogs. Requires `REPORTS_VIEW`; no change to `getBusinessReports`.

## 0.0.139 (proposal, pending approval)

Spec only. No repository tag is created by this change until approved. `info.version` stays `0.0.125`. Documents the MIC scheduled-shift replacement behavior confirmed on `origin/develop` `f10280af` (FLO-132); no backend behavior is changed here.

### Changed

- `replacePlanningScheduledShifts` is documented for both DRAFT and PUBLISHED planning. The complete `scheduledShifts` collection is replaced: DRAFT ignores submitted IDs; for PUBLISHED, `id` updates an assignment, no `id` creates one, and an omitted stored assignment is deleted. Identical assignments, including `segments`, remain unchanged. Version mismatch (`1088`) is checked before writable status; only DRAFT/PUBLISHED are accepted, and other states return `1099`.
- PUBLISHED create/update/delete time restrictions are specified against server time. `SCHEDULE_MANAGE` is the permission (`1020`); unavailable SCHEDULING is `1155`. Published shift updates do not change planning status.
- Segment rules and envelope semantics are aligned: one or two ordered segments, matching parent envelope, minimum one-minute gap, only the last segment may cross midnight, and `breakMinutes` is separate from the unpaid gap. Invalid segment data is `1047`; same-person envelope overlap in the complete resulting planning, including unchanged/past assignments, is `1045`; published ID/action violations are `1100`.
- Codes `1099` and `1100` are added to the catalog. MIC currently reuses numeric `1100` for both `PLANNING_INVALID_SHIFTS` (400) and `BLOCKED_WORKLOG_ACTION` (403); consumers must consider status and detail. The prior `1046` planning-not-found mapping is removed from this operation: source inspection shows a missing or cross-business planning reaches the generic 500 handler (`Something went wrong`), but this path has not been exercised by an integration test. `1096` remains reserved as a legacy code and is no longer listed for this operation.

## 0.0.138 (proposal, pending approval)

Spec only. No repository tag is created by this change until approved. `info.version` stays `0.0.122`, the same as the other unpublished proposals. Optional reason for the management time correction (FLO-79).

### Changed

- `PUT /api/v1/businesses/{businessId}/worklogs/{worklogId}/correction` (`correctBusinessWorklog`) now takes `ManagementWorklogCorrectionRequestDTO`: the same shape as `WorklogCorrectionRequestDTO` with the `reason` OPTIONAL (removal from `required` of a request body, a relaxation, no breaking change). A present `reason` keeps its rules — non-blank, at most 500 characters, stored verbatim — and a blank or overlong present reason stays 400 1068 (`WORKLOG_CORRECTION_REASON_REQUIRED`). An omitted `reason` is stored as no reason: the history change keeps author, `occurredAt` and old/new times with `reason: null` (the DTOs already type `reason` as `[string, 'null']`, so no consumer change), and the incidents this correction closes resolve as CORRECTED without a reason. Reasons of historical corrections stay intact (append-only history, no backfill).

### Unchanged

- The worker's own correction `PUT /api/v1/worklogs/{worklogId}/correction` (`worker-correction`) keeps `WorklogCorrectionRequestDTO` with the mandatory reason: self-corrections without a reason are out of scope and stay forbidden pending product confirmation.
- The rejection (`POST /api/v1/businesses/{businessId}/worklogs/{worklogId}/reject`), the break corrections and voids, and the no-show acknowledgement keep their mandatory reasons.
- Backend requirement (implementation, not this contract): migration V86 relaxes the V57 `worklog_changes_author_check` to admit a CORRECTED change with author and null reason; every other user action keeps requiring the reason. The incident tables need no migration (`attendance_incidents.reason` is already nullable with a length-only check).

## 0.0.137 (proposal, pending approval)

Spec only. No repository tag is created by this change. `info.version` stays `0.0.122`, the same as the other unpublished proposals. Manager comment on a worklog plus neutral per-clock location labels (FLO-77). Coordinate with BFF API 0.0.134 (proposal).

### Added

- `ManagerWorklogCommentDTO` and `ManagerWorklogCommentUpsertDTO`: an independent comment of the responsible on one worklog, stored apart from the worker's `note`. It carries its id, `worklogId`, `businessId`, `author` (`userId` + display `name`, the manager who wrote it, kept on later edits), `createdAt`, `editedAt` (null while never edited) and `text` (1–500, non-blank, trimmed). Writing it never approves the worklog, never resolves attendance incidents, never recalculates hours or reports, and survives later corrections of the worklog times. The worker does not see it.
- `GET /api/v1/businesses/{businessId}/worklogs/{worklogId}/manager-comment`: returns the comment, or 200 with an empty body when there is none. `PUT` on the same path creates or replaces the text (idempotent on the same text; original author and `createdAt` stay, `editedAt` marks the last edition). No DELETE: an edit to a meaningful text is the correction; removal stays out of scope pending approval.
- `ManagerWorklogCommentDTO.version` (required) and an optional `expectedVersion` on `ManagerWorklogCommentUpsertDTO`: optimistic locking on edit. A PUT with an `expectedVersion` that does not match the current `version` fails with 409 1049 and overwrites nothing; without `expectedVersion` the PUT creates or replaces without the lock, for simple clients.
- Per-endpoint backend confirmation (read-only): the stored check of a clock end is unique by `UNIQUE (worklog_id, action)` (migration V61, «Un check por acción. Los reintentos idempotentes no vuelven a comprobar»), so the label has exactly one source per end; no persistence changes are required.
- Optional `clockInLocation` / `clockOutLocation` (`ClockLocationLabelDTO` or `null`) on `WorkLogResponseDTO`: the neutral, short name of the geofence zone the stored check evaluated for that clock end, shown as a pin plus a short name, never a map and never with coordinates (coordinates are never stored anywhere). `zoneId` and `zoneName` are required when the object is present.

### Permissions

- The manager-comment routes admit the OWNER of the business or a manager with `ATTENDANCE_MANAGE` — the permission the attendance detail writes themselves require (accept, correction, reject), so whoever reviews the detail can comment on it; the earlier `CLOCKING_SETTINGS_MANAGE` was replaced after the backend read-only check of the permission closures. A manager without it receives 403 (1020). The worker of the worklog receives 403 as well: the comment is internal to the responsible. Errors reuse codes 1006 / 1017 / 1020 / 1049; blank or overlong text is a plain 400 without a code, like the worker's note today.

### Semantics

- One label per clock end, independent like the origins and the geofence outcomes. Absent or null means «ubicación no disponible»: no stored check for that action (rejected BLOCK, ALLOW without a location), a NO_LOCATION check, an automatic clock, or a check stored before geofence zones existed (`geofenceZoneId`/`geofenceZoneName` are null there). The name is the zone the check evaluated, never an inferred place: for OUTSIDE it is the zone the device was outside of. The INSIDE/OUTSIDE signal stays on the FLO-73 outcome fields; nothing is recomputed by later corrections.

## 0.0.136 (proposal, pending approval)

Spec only. No repository tag is created by this change. `info.version` stays `0.0.122`, the same as the other unpublished proposals. Unexplained-gap exact net slices (FLO-76). Coordinate with BFF API 0.0.133 (proposal).

### Added

- `UnexplainedGapSliceDTO`: one exact, self-placed **net** slice of an UNEXPLAINED_GAP occurrence — `fromWorklogId` / `toWorklogId` (nullable only when that edge is a planned split-shift gap boundary or a historical pair no longer resolvable to stored worklogs), absolute `from` / `to`, and net `durationSeconds`. A planned split-shift gap is **excluded** from the slices: a pair exiting 11:00 and re-entering 11:40 with a planned 11:10–11:30 gap yields exactly the two slices 11:00–11:10 and 11:30–11:40 (the first with `toWorklogId` null, the second with `fromWorklogId` null) — the app places each directly, without reconstruction. `detail.example` in the spec shows the same response.
- `UnexplainedGapDetailDTO`: `slices` (ordered by `from`) and `totalSeconds` (sum of the slices; the same stored figure `evidence.measuredSeconds` carries; null with empty slices).
- Optional `unexplainedGapDetail` (`UnexplainedGapDetailDTO` or `null`) on `AttendanceIncidentDTO`, set only on UNEXPLAINED_GAP occurrences.

### Semantics

- Same source and rule as the incident: the incident still opens only when the sum of the net slices exceeds the exit tolerance; no per-slice threshold — a slice shows even when its own duration does not; the planned split-shift gap stays the only subtraction (never a continuous-shift break).
- **Anchoring rule (single, implementable)**: the demonstrated anchor of a slice set is its own occurrence — the `attendanceMatchId` of the incident and the worklogs this same response covers. A live projection of the gap is never linked to a stored incident by a matching total, and never replaces the stored evidence of a marked or resolved incident. When the occurrence cannot be demonstrated, the contract falls back explicitly: `slices` empty + `totalSeconds` null (historical incidents stored before this detail, a purged match, or a boundary no longer resolvable to stored worklogs); the consumer keeps the existing aggregate notice exactly as before, without reconstructing slices from `measuredSeconds`.
- **Open boundaries**: a slice ending at an open worklog is projected to the response time; it changes when the worklog closes and the incident re-evaluates.
- **Persistence**: routine occurrences need no persistence — the same source that opens the incident yields its slices in the same read. The contract does not require persisting slices; only if the product later demands that stored slices survive source changes the live computation can no longer reproduce would persistence be needed, and even then the explicit fallback (empty slices, keep the aggregate notice) keeps consumers correct without any migration.
- Descriptions and `required` are unchanged elsewhere; nothing is added to `required`, so clients generated from earlier versions keep working.

Spec only. No repository tag is created by this change. `info.version` stays `0.0.122`, the same as the other unpublished proposals. Per-clock origin and geofence outcome on worklogs (FLO-73). Coordinate with BFF API 0.0.131 (proposal).

### Added

- `ClockGeofenceOutcome` (`INSIDE`, `OUTSIDE`, `NO_LOCATION`): the stored outcome of the geofence check of one clock action, exposed per clock end instead of only inside its OUTSIDE_GEOFENCE incident. New values may be added; clients must tolerate unknown values.
- Optional `clockInGeofenceOutcome` and `clockOutGeofenceOutcome` (each `ClockGeofenceOutcome` or `null`) on `WorkLogResponseDTO` (`getShiftAttendance.worklogs` and every other shape embedding it). The backend projects them per worklog from the stored geofence checks in batch (one query per response, no N+1); a check exists for every accepted clock (manual or automatic) after the geofence-check tables, `UNIQUE (worklog_id, action)`; a later correction does not recompute the stored check. `null` means no check stored for that action (e.g. a rejected BLOCK action or an ALLOW clock sent without location) — a different state from `NO_LOCATION`, which is a stored check for a clock without device location. Clients treat both as «no location available» and must never infer the outcome from the origin, the other end, or `null`.
- `WorklogOriginDTO` and the existing `clockInOrigin` / `clockOutOrigin` fields are unchanged and keep the full enum (`MANUAL`, `GEOFENCE`, `QR`, `AUTOMATIC`, `ADMIN`, `UNKNOWN`); `UNKNOWN` exists only on migrated historical rows and is never presented as manual.

Spec only. No repository tag is created by this change. `info.version` stays `0.0.122`, the same as the other unpublished proposals. Push-notification preferences per user and business, owner/manager side (FLO-72). Coordinate with BFF API 0.0.130 (proposal).

### Added

- `getCurrentUserNotificationPreferences` and `updateCurrentUserNotificationPreferences` (`GET`/`PUT /api/v1/businesses/{businessId}/notification-preferences/users/me`). The preferences are personal: one piece of truth per `(user, business, notification type)`; when none is stored, the default of the type applies. Requires an active membership and no additional permission, because a member edits only their own preferences — no `ATTENDANCE_MANAGE`, no business-wide setting, no per-other-user values.
- `ManagerNotificationPreferencesDTO` (owner/manager toggles): `workerClockIn` and `workerClockOut` default `false`, `attendanceIncidents`, `longOpenShifts`, `shiftChangeRequests`, `planningAlerts` and `teamInvitations` default `true`. Clock pushes never reach the user who clocked.
- `ManagerNotificationPreferencesUpdateRequestDTO`. The PUT is all-or-nothing: all seven keys are mandatory, because with defaults-in-domain a partial body is indistinguishable from the default state.
- Errors as in the existing current-user settings reads: `403` `1015` when not a member, `404` `1006` when the business does not exist. No new functional code.
- Changing the preferences emits no realtime signal: the toggles matter when the device is open, and the read happens on settings entry, not continuously.

### Out of scope of this version

- The worker-side toggles (`shiftReminders`, `geofenceAlerts`) and their endpoints are intentionally not part of this change: global worker preferences move to a separate issue so they are not mixed with the per-business manager table.

  # Unexplained gap detail (FLO-76)
  AttendanceIncidentEvidenceDTO (UNEXPLAINED_GAP occurrences):
  - Optional `unexplainedGapDetail` (`UnexplainedGapDetailDTO` or null):
    `slices` (`UnexplainedGapSliceDTO`, ordered by `from`) — each carries
    `fromWorklogId`/`toWorklogId` (nullable: planned boundary or unresolvable
    historical pair), `from`, `to` (response time when the boundary worklog is
    open), `durationSeconds` (gross, before planned-gap subtraction) and
    `plannedBreakSeconds` (planned gap subtracted for the pair; 0 on a
    continuous shift) — and `totalSeconds` (the same stored figure as
    `evidence.measuredSeconds`, null with empty slices).
  - Same source and rule as the incident: no new threshold per slice, a slice
    shows even when its own duration does not exceed the exit tolerance; the
    planned gap of split shifts is the only subtraction.
  - Empty `slices` = not computable for this stored occurrence (historical
    incidents stored before this detail, or a boundary no longer resolvable):
    the consumer keeps the aggregate notice and never reconstructs slices from
    `measuredSeconds`, nor links this incident to a live calculation by a
    matching total. Justification stays on the incident, never on a slice. A
    marked incident keeps its stored evidence even when a later live
    calculation would not open it; a resolved one keeps the slices of its
    occurrence. Optional and additive: absent when the server predates this
    field.

Spec only. No repository tag is created by this change. `info.version` stays `0.0.122`, the same as the other unpublished proposals. Attendance tolerances per direction (FLO-71). Coordinate with BFF API 0.0.128 (proposal).

### Added

- `attendanceEntryToleranceMinutes` and `attendanceExitToleranceMinutes` (integer 0–1440, optional) on `BusinessResponseDTO` (`getUserBusinesses`): the tolerance per direction. Existing businesses keep `attendanceToleranceMinutes` (the value before the split, default 5). The legacy field is not removed: when the two directions differ, it mirrors the entry tolerance (`attendanceEntryToleranceMinutes`), and it is the same value while both are equal.
- `updateAttendanceTolerances` (`PUT /api/v1/businesses/{businessId}/attendance-tolerances`): replaces both values in one request (`AttendanceTolerancesUpdateRequestDTO`, both fields mandatory; no partial update). Permission follows the root table (`ATTENDANCE_MANAGE`; the root wording supersedes the old OWNER-only sentence). Returns `AttendanceTolerancesDTO` with `businessId`, `entryToleranceMinutes` and `exitToleranceMinutes`. Same functional errors as `updateAttendanceTolerance` (1006, 1020, 1077).
- `AttendanceTolerances` and `AttendanceTolerancesUpdateRequest` root schemas.

### Changed

- `updateAttendanceTolerance` (`PUT /api/v1/businesses/{businessId}/attendance-tolerance`) and its schemas are deprecated: they set the same value for both directions and keep working for existing clients. No operation, path, required field or error code is removed.
- Behavior contract, no schema change: changing a tolerance does not re-evaluate past matches — only evaluations made after the change use the new values, and matches keep the `toleranceSeconds` recorded when they were evaluated. A lowered tolerance still reprocesses the no-shows the previous, wider tolerance skipped. The no-show point stays shift start plus the entry tolerance; the unexplained-gap evaluation uses the exit tolerance.

Spec only. No repository tag is created by this change. `info.version` stays `0.0.122`, the same as the other unpublished proposals. Block scope for geofencing (FLO-66): a BLOCK policy can apply only to clock-in, only to clock-out, or to both. Coordinate with BFF API 0.0.127 (proposal).

### Added

- `GeofencingBlockScope` (`CLOCK_IN`, `CLOCK_OUT`, `BOTH`). Business default `BOTH` when none is stored, so every existing business keeps blocking both actions.
- `GeofencingUserBlockScope` (`CLOCK_IN`, `CLOCK_OUT`, `BOTH`, `INHERIT`) for the business-user PATCH request (`GeofencingUserPolicyRequestDTO.blockScope`), so `INHERIT` clears the user's own value without sending `null` (which `openApiNullable=false` and `NON_ABSENT` cannot distinguish from an omitted field).
- `blockScope` on `GeofencingSettingsDTO` (`getBusinessGeofencingSettings`): the business-wide scope.
- `blockScope` (`oneOf` `GeofencingBlockScope` or `null`: `null` means no own value, the business scope applies) and `effectiveBlockScope` on `GeofencingUserSettingDTO`, the business users list of the same GET.
- `effectiveBlockScope` on `CurrentUserGeofencingSettingsDTO` (`getCurrentUserGeofencingSettings`, `/settings/geofencing/users/me`): the own scope when set, otherwise the business scope.
- Optional `blockScope` on the business PATCH body (`GeofencingPolicyRequestDTO`). Omitted keeps the stored value.
- `GeofencingUserPolicyRequestDTO` for `updateBusinessUserGeofencingPolicy`: `policy` plus optional `blockScope` (`GeofencingUserBlockScope`). Omitted keeps the own value, `INHERIT` removes it.

### Changed

- Under the effective policy `BLOCK`, the block scope decides which clock action is rejected with `403 1100`. An action outside the scope is evaluated as `WARN`: the clock is accepted, the check is stored, and an `OUTSIDE_GEOFENCE` review opens when the location is more than 25 m outside the zone or missing. This applies to manual clock-in and clock-out and to the device clock-out. `ALLOW` and `WARN` ignore the scope.
- The effective scope is the user's own `blockScope` when set, otherwise the business `blockScope`. A user's own value overrides the business value.
- Descriptions of the geofencing and auto-clocking settings aligned with the root permission table: `ATTENDANCE_MANAGE` (`403` `1020`, `user lacks permission CLOCKING_SETTINGS_MANAGE in business`) instead of `OWNER`. Clock-in, clock-out, device clock-out and `OUTSIDE_GEOFENCE` descriptions state the scope. No operation, path, required field or error code is added or removed.
- Geofencing policy and scope writes (business and business user) emit the existing `PERMISSIONS` sync signal to the business members, so clients refetch their effective policy and scope. No new topic.

### Deployment

- Order: this contract, then Main with the scope evaluation and the `PERMISSIONS` signal, then the BFF, then the app. No tag in this change.
- Clients that do not send `blockScope` keep working: the stored value and the default `BOTH` keep the current behavior for businesses with `BLOCK`.

### Rollback

- Ignoring the scope in Main returns every `BLOCK` to blocking both actions. The stored values stay unused. The fields stay in the spec, they are additive.

### Compatibility

- `blockScope` and `effectiveBlockScope` are additive and not in `required` on responses. Request `blockScope` is non-nullable on both PATCH bodies (`GeofencingBlockScope` on business, `GeofencingUserBlockScope` with `INHERIT` on business user). Nullable response enum fields use `oneOf: [$ref, type: "null"]`.

## 0.0.131 (proposal, pending approval)

Spec only. No repository tag is created by this change. Coordinate with BFF API 0.0.126 (proposal). `info.version` stays `0.0.122`, the same as the other unpublished proposals. Several geofence zones per business (FLO-5). Main implementation pending approval of this contract.

### Added

- `getBusinessGeofenceZones`, `createBusinessGeofenceZone`, `replaceBusinessGeofenceZone` and `deleteBusinessGeofenceZone` (`/api/v1/businesses/{businessId}/geofence-zones` and `.../{geofenceZoneId}`). The primary and every active secondary, including secondaries assigned to nobody. Create is a secondary only (`201`). Replace writes the name and the circle of any active zone. Delete of a secondary removes its assignments and those members return to the primary (`204`); delete of the primary is `409` `1178`. List requires `BUSINESS_EDIT` or `ATTENDANCE_MANAGE`. Writes require `BUSINESS_EDIT`. Core permissions: no plan feature and no `1155`. `assignedCount` is always present. `assignedUserIds` is present only with `TEAM_VIEW`.
- `getBusinessUserGeofenceZone` and `replaceBusinessUserGeofenceZones` (`/api/v1/businesses/{businessId}/users/{userId}/geofence-zones`). The read requires `TEAM_VIEW` and returns a JSON array of `GeofenceZoneDTO`. This version always contains exactly one element: the member's effective geofence zone (the assigned secondary, or the primary with `primary: true` when there is no assignment). Clients must treat the response as a list. The write is unchanged: it requires `ATTENDANCE_MANAGE`. Body `geofenceZoneIds`: empty returns the member to the primary; one id assigns that secondary; more than one id, or the primary's id, is `400` `1179`. A member with `BUSINESS_EDIT` may be assigned a secondary.
- `GeofenceZoneDTO`, `GeofenceZoneWriteRequestDTO`, `BusinessGeofenceZoneDTO` and `GeofenceZoneAssignmentRequestDTO`. The name is not `zone`: that property remains the IANA time zone.
- Optional `primaryLocation` and `clockingGeofenceZone` on `BusinessResponseDTO` (`getUserBusinesses`). Neither is required. `clockingGeofenceZone` is the zone manual and automatic clocking use.
- Optional `geofenceZoneId`, `geofenceZoneName` and `primary` on `AttendanceGeofenceCheckDTO`. Null on a check stored before geofence zones existed (the primary of that moment, not identified). Not added to `required`.
- Functional codes `1175` `GEOFENCE_ZONE_NAME_INVALID` (400), `1176` `GEOFENCE_ZONE_NAME_ALREADY_EXISTS` (409), `1177` `GEOFENCE_ZONE_NOT_FOUND` (404), `1178` `PRIMARY_GEOFENCE_ZONE_NOT_DELETABLE` (409), `1179` `GEOFENCE_ZONE_ASSIGNMENT_INVALID` (400) and `1180` `GEOFENCE_ZONE_ASSIGNMENT_CONFLICT` (409). `1094` stays the invalid-circle code. `1021` stays the IANA time zone code and is not reused. `1126` is reused when the target is not an active member.

### Changed

- `location` on `getUserBusinesses` stays required and non-null. It is the caller's effective geofence zone, or the primary when the caller has `BUSINESS_EDIT`. A caller with `BUSINESS_EDIT` and a secondary assigned receives the primary. An installed app then uses the primary for manual BLOCK and for automatic clocking until it reads `clockingGeofenceZone`. That gap is accepted. The schema of `LocationDTO` is unchanged.
- `updateBusinessGeofence` still edits only the primary circle, with the same body, `204` and errors `1094`, `1020` and `1006`. It does not rename the primary, does not touch secondaries or assignments, and does not clear geofence presence. `replaceBusinessGeofenceZone` on the primary is the same circle update and also replaces the name; it does not fail because the zone is the primary.
- A geofence check is stored, with the zone that was evaluated, for WARN (inside, outside and missing location), for BLOCK when the clock is accepted (inside the zone, with a location), for ALLOW when the request includes a location, and for an automatic clock-in or clock-out. A rejected BLOCK action stores nothing. ALLOW without a location stores nothing. The automatic check is INSIDE with `distanceMeters` null: the event body still has no coordinates and no geofence zone id. The 25 m margin and `OUTSIDE_GEOFENCE` stay WARN-only. `evidence.geofenceChecks` lists every stored check of that worklog, and stays empty for every other incident type.
- Changing a secondary's center or radius deletes the geofence presence of its assigned members. Changing or clearing an assignment deletes that member's presence. Removing a member deletes the assignment and the presence. The primary circle update does not delete presence. A repeated assignment that changes nothing deletes nothing.
- Those writes emit the existing `PERMISSIONS` sync signal to every member of the business. No new topic.

### Deployment

- Order: this contract, then Main, then the BFF, then the app. No tag in this change. While nobody has a secondary, `location` matches today's primary.
- `location` must stay present and non-null. The current BFF treats it as non-null.

### Rollback

- Revert this spec. No data migration in this repository. A client that already calls the new paths receives 404 from an older Main API. Clients that ignore unknown properties keep working against a server that sends the new fields.

## 0.0.130 (proposal, pending approval)

Spec only. No repository tag is created by this change. Coordinate with BFF API 0.0.125 (proposal). `info.version` stays `0.0.122`, the same as the other unpublished proposals. Partial update of the authenticated user's display name and phone (FLO-20). Main implementation pending approval of this contract.

### Added

- `updateCurrentUserProfile` (`PATCH /api/v1/users/me/profile`, tag Users). Authenticated session only: no business permission. Body `UpdateCurrentUserProfileRequestDTO`: `name` and `phone` are optional, `minProperties` is 1 and `additionalProperties` is false. A property that is absent is left unchanged. `name` is `users.name` (the full name managers see), not the Clerk username, not nullable and not unique. The server trims leading and trailing whitespace, stores the trimmed value, and requires 2 to 80 characters after that trim (`minLength` 2, `maxLength` 80 on the value as sent). `phone` keeps the E.164 pattern `^\+[1-9][0-9]{6,14}$` of `updateCurrentUserPhone`; `phone: null` clears it. The phone is not unique. If any sent field is invalid, nothing is saved. `name` is checked first: 400 1174 (`INVALID_USER_NAME`, `name is invalid`) or 400 1161 (`INVALID_PHONE_NUMBER`). A body with no properties, an unknown property, or a value of the wrong JSON type is 400 with no functional code. The messages do not echo the submitted value. `200` is `CurrentUserResponseDTO` with `Cache-Control: no-store`, the same response as `updateCurrentUserPhone`. 401 as on the other `me` operations. 403 is 1016 when the token mail matches no Flowrapp user, or a plain 403 when the user is not enabled yet. When `phone` changes, the audit records only whether it was cleared, never the number. This operation does not change the Clerk username.
- Functional code `1174` `INVALID_USER_NAME` (400). Not a reused code: 1168 stays retired, 1099 stays reserved for the backend enum, and 1107 and 1108 stay the search-query length codes.

### Changed

- `updateCurrentUserPhone` (`PUT /api/v1/users/me/phone`) is deprecated. The path, body and responses stay for installed apps. Callers use `PATCH /api/v1/users/me/profile`.

### Deployment

- This Main API version before the BFF route. The deprecated PUT stays until installed apps no longer call it.

### Rollback

- Revert this spec. No data migration. A client that already calls the PATCH receives 404 from an older Main API. The PUT remains available on the previous spec.

## 0.0.129 (proposal, pending approval)

Spec only. No new paths and no required field change. No repository tag is created by this change (planned tag: `v1.0.41`, together with BFF 0.0.123). Main implementation pending approval of this contract.

### Added

- `TeamScheduleDayDTO.source` (`getBusinessTeamSchedule`, optional, not required): `EXCEPTION`, `RECURRING_SCHEDULE` or `NONE`, the same meaning as `PlanningGenerationInputDayDTO.source`. It lets the BFF tell a configured closed date from a date with no configuration. Only the configuration source is exposed: no personal data. Absent in versions before this one. `open` keeps its current value for every date, including `NONE`: `source` is additive and does not change `open`.
- Main implementation must carry `source` from the effective-day resolution into the team schedule projection, for every day of the returned week, including dates resolved for past periods. An unpublished week returns no days (404 `1046`), so there is no `source` to read.
- Deployment: Main implementation (sends `source`) must be live before the BFF uses it. A BFF that reads `source` against an older Main would hide closed dates.

## 0.0.128 (proposal, pending approval)

Spec only. No repository tag is created by this change (planned tag: `v1.0.40`). Main implementation pending approval of this contract.

### Added

- `deleteDraftPlanning` (`DELETE /api/v1/businesses/{businessId}/plannings/{planningId}/draft`, tag Planning): permanently deletes a DRAFT planning and its draft shifts; `204` without body. Requires `SCHEDULE_MANAGE` in the business (403 `1020`) and the SCHEDULING feature. `404` `1046` for an unknown planning, an already deleted one and one of another business (not distinguishable); `409` `1173` for any status other than DRAFT. The status is checked when the delete runs, under the planning lock shared with `publishPlanning`. Afterwards the week can be created or generated again. Worklogs (fichajes) and the other plannings are untouched. A published planning is never deleted; publish and delete that run at the same time are serialized. Repeating a successful delete answers `404` `1046` (the response changes, the effect stays the same).
- Functional code `1173` `PLANNING_NOT_DELETABLE` (409). Not a reused code: 1168 stays retired and 1099 stays reserved for the backend enum.
- The path carries the `draft` segment because `/plannings/{planningId}` and `/plannings/{weekStart}` would be identical templated paths.

### Unchanged

- `publishPlanning`, `createDraftPlanning`, `requestPlanningGeneration` and every other operation keep their behaviour; the visible effects on them are that a week without a planning (after a delete) is accepted again, and that `getPlanningGeneration.weeks[]` has no entry for a deleted week (`PlanningGenerationDTO.weeks` description updated; the schema is unchanged).

## 0.0.127 (proposal, pending approval)

Spec only. No repository tag is created by this change (planned tag: `v1.0.39`). Reuses `applyContractAmendmentV2` (same path, request and response shapes) with a new rule; version 1 stays withdrawn.

### Changed

- Rule of `applyContractAmendmentV2` for a job role change: from `effectiveDate`, the person's shifts change job role in the DRAFT planning of the current local week and in every later week, DRAFT or PUBLISHED; a PUBLISHED current week is conserved and no planning changes status. Before 0.0.127 only DRAFT plannings were written and PUBLISHED never. Hours only: no planning is written. No notification, fichajes untouched.
- Rule marker in `expectedState.plannings`: exactly one entry with `planningId` 0 whose `version` is the epoch day of the Monday of the current local week at preview time. The operation removes it before the strict comparison and rejects with 1167, writing nothing, a state without it, with more than one, or from another local week, so a preview of the previous rule (or taken in another week) is never confirmed with this rule. Same request and response shapes, no new field (no schema change).
- Open shift-change requests: only one that references a shift whose job role changed is invalidated, and it cannot become valid again if the role later returns to its previous value (A to B to A); a concurrent approval cannot succeed on it; a request already obsolete is not reopened; requests for other shifts, also of the same week, stay valid and approvable; every other write keeps invalidating the requests of its planning, and the planning `version` and the fields the app consumes keep their meaning. Required behavior; the implementation is a proposal (see Deployment conditions).

### Deployment conditions

- Guarantee: the Main API saves exactly what the preview showed or rejects without writing and asks for a new preview. The marker is part of the compared state, not a new field. Tested on the exact old revisions (fictitious data): MIC 72c3fff rejects a state that carries the marker (409 1167, nothing written) and accepts the same state without it; MIC 72c3fff and BFF d7d416d ignore an unknown extra field (so a field would not protect); BFF d7d416d forwards the marker entry unchanged. Design only, not executed (the new rule is not implemented): a new Main API rejects a state without the marker, with several, or from another local week (a preview of the previous rule, a BFF of the previous rule, a preview taken in another week); a NEW preview forwarded by an OLD BFF keeps the marker, so the new Main API saves exactly what was shown if the state is still current and rejects it otherwise; a NEW BFF over an OLD Main API is rejected by the old Main API (tested at the Main API side). Not verifiable: other clients of the v2 paths (only the app draft #129 is known) and the real deployment platform.
- Dependency for the requests behavior (proposal, not verified): the preferred design is local to the amendment transaction: under the planning locks, requests that reference a changed shift are closed as superseded, and the captured planning version of the still-valid requests of the written plannings (those whose captured version equals the version before the write) is moved to the new version; already obsolete requests are left as they are and the meaning of `planningVersion` does not change. Lock order with approvals (request, then shifts, then planning version) must be validated. Alternative (a second counter and a trigger) was set aside: it changes what the app-visible request version means and cannot stop A to B to A from reviving a request by itself.

## 0.0.126 (proposal, pending approval)

Spec only. No repository tag is created by this change (planned tag: `v1.0.38`). Makes the write fail closed across separately deployed versions.

### Added

- `applyContractAmendmentV2` (`POST /api/v2/businesses/{businessId}/users/{userId}/contracts/{contractId}/amendments`): the amendment that writes, with the rule of `v1.0.37` (every DRAFT planning from `effectiveDate`, independent of the day). Same request and response shapes. A Main API that predates it answers 404 and writes nothing; callers must not fall back.

### Changed

- `applyContractAmendment` (`.../amendments`) is deprecated and withdrawn: it writes nothing and always rejects with 410 and the new code 1172 `CONTRACT_AMENDMENT_VERSION_WITHDRAWN` (not 1167, which a client can resolve by recalculating). Its 2xx response is historic and never returned. Shapes unchanged.

### Deployment conditions

- Order: Main first, then BFF, then the app. Rollback: app, then BFF, then Main.
- Do not roll Main below the first build that withdraws `.../amendments`: older builds write with the v1.0.36 rule, which depends on the day (a preview on Sunday with effective date Monday is confirmed on Monday and rewrites that draft). If a rollback below that build cannot be avoided, `POST .../amendments` must be blocked at the edge for the duration; that cannot be guaranteed from this repository.
- A client must never fall back to a withdrawn path when v2 is absent (404): it must fail and ask to retry.
- Evidence of consumers of the v1 operations (read-only): none in the default branches of flowrapp_frontend, flowrapp_backend (only its controller), wsc_flowrapp (only its implementation), flow-time-designer, dummy_landing_page, timefold_scheduling_solver and hotel_presentation; the app only in draft PRs #128 and #129. Whether the v1 build is deployed and whether other clients exist is not verified.
- Owner statement (Sergio), recorded as such and not as a technical verification: "nada se desplegó, no pasa nada" about the v1 save on the server. No platform or telemetry check was possible. Any intermediate FLO-3 build that enabled the v1 write must stay excluded from deployment and from rollback targets.
- Product confirmation (Sergio): nobody uses, and the app never integrated, the first mobile confirmation screen of FLO-3, so no migration of users of that screen is assumed. It does not cover internal backend merges (MIC #257, BFF #82 on develop) nor API consumers other than the app.

## 0.0.125 (proposal, pending approval)

Spec only. Main implementation pending approval. No repository tag is created by this change (planned tag: `v1.0.37`). Revises the scope of `applyContractAmendment` released in `v1.0.36`.

### Changed

- Semantics only, no schema change: when the job role changes, the job role of this person's shifts from `effectiveDate` is updated in every DRAFT planning of the business, the current week and later weeks, also when the current week is PUBLISHED. Before, only the DRAFT of the current week was written and later drafts were left to the planner.
- Unchanged: PUBLISHED plannings are never written; shifts before `effectiveDate`, shifts of other people, hours, assignment, schedule, break and fichajes are never touched; an hours-only amendment writes no planning. `expectedState` already covers this person's shifts of all plannings from `effectiveDate`, so the 1167 check covers future weeks without schema or permission changes.
- `updatedShiftCount` now counts the shifts changed across all DRAFT plannings.

## 0.0.124 (proposal, pending approval)

Spec only. Main implementation pending approval of this contract. No repository tag is created by this change. It revises the proposal of `v1.0.35`, which was never implemented or integrated: `v1.0.35` required `KEEP_AND_NOTIFY` / `UNASSIGN` per published shift and did not adjust drafts.

### Added

- `applyContractAmendment` (`POST /api/v1/businesses/{businessId}/users/{userId}/contracts/{contractId}/amendments`): applies an amendment in one transaction. The request carries `expectedState` (contract `updatedAt`, `version` of each affected planning, and the data of each of this person's scheduled shifts from `effectiveDate`: id, planning, job role, catalog shift, start, end, break, `updatedAt`), taken from the preview. Any difference is rejected with 1167 and nothing is written. Implementation requirement: bump the planning `version` on every shift write.
- Effective date: today or later in the business time zone (1169, also when it is the first day of the contract) and within the contract validity, start to end inclusive (1170). Single-day contracts are valid: `effectiveDate` start + 1 leaves a one-day previous contract and `effectiveDate` equal to the end leaves a one-day new contract. At least one of hours or job role must change (1171). On the start date the existing contract is corrected in place (same id, same start date), no earlier segment is created and `closedContract` is null. The previous hours and job role are recorded in the audit trail in the same transaction (internal; not exposed by the API or the app). The new contract keeps the previous `endDate`. The operation description lists examples.
- Shifts: no shift is deleted, unassigned, shortened or reassigned, no shift without a person is created, and planned hours are never trimmed. Only when the job role changes and the planning of the week that contains today (business time zone) is a DRAFT is the job role of this person's shifts of that planning from `effectiveDate` changed. DRAFT plannings of later weeks are left to the planner. PUBLISHED plannings (current and later weeks) are not written. A published current week with or without affected shifts writes only the contract. No automatic notification to the employee. Fichajes are never touched. `CONTRACTS_MANAGE`.
- Result: 201 with `closedContract` (nullable), `newContract` and `updatedShiftCount`.
- Functional codes 1169 `CONTRACT_AMENDMENT_DATE_IN_PAST`, 1170 `CONTRACT_AMENDMENT_DATE_OUT_OF_RANGE` and 1171 `CONTRACT_AMENDMENT_NO_CHANGES` (all 400). 1057 is no longer returned by this operation.
- Functional code 1167 `CONTRACT_AMENDMENT_EXPECTED_STATE_CHANGED` (409).

### Removed from the v1.0.35 proposal

- `shiftDecisions`, `ContractAmendmentShiftDecisionDTO` (`KEEP_AND_NOTIFY`, `UNASSIGN`) and `appliedShiftCount` (replaced by `updatedShiftCount`). Code 1168 stays in the catalog as retired and is not emitted; its number is not reused.

The preview is not a Main API operation. It is composed by the BFF from existing reads (see BFF 0.0.118).

### Unchanged

- `updateUserContract` (end date only) keeps its behaviour, including 1058 for planning state.

## 0.0.123

Spec only. No Main API implementation in this change. Coordinate with BFF API 0.0.117. This change does not create a repository tag.

### Added

- Optional `scope` query parameter on `getBusinessUsersV2` (`GET /api/v2/businesses/{businessId}/users`). Enum `TEAM`. Omitted: unchanged behaviour. `TEAM`: an OWNER caller sees the other owners but not themselves; any other caller sees no owner. Evaluated per business and combined with `search`, `jobRoleId`, and `accessRoleId` (AND) before the page limit. `getBusinessUsers` (v1) is unchanged.

## 0.0.122

Spec only. No Main implementation in this change. Coordinate with BFF 0.0.116. Next repository tag: `v1.0.33` (after `v1.0.32`); this change does not create it.

### Added

- Device-credential worklog clock-out and break start/end operations, preserving worker command semantics and errors. Clock-out applies BLOCK/WARN; breaks have no geofence check.
- Bearer-authenticated iOS Live Activity push-to-start and per-worklog update token replacement and deletion, plus device-wide logout cleanup. Reuses existing FCM registration for both platforms.
- `LiveClockState` and platform push envelopes, with net worked seconds and epoch-second instants; see `docs/live-clock-push.md`.

### Changed

- The geofence device credential also authorizes the three own-worklog device commands; its header and value remain secret and must never be logged.

## 0.0.121

Spec only. No Main API implementation in this change. Coordinate with BFF API 0.0.115. Next repository tag: `v1.0.32` (after `v1.0.31`). This change does not create the tag.

Owner reports: custom date range export (Sergio t141u and cards t143s683 and t144s692, 2026-11-14): CSV up to 4 years, PDF up to 1 year, a range summary endpoint, a «Baja» column in the CSV, the calendar ends today, people who joined after the period are left out, no asynchronous generation.

### Added

- `getBusinessWorkedHoursRange` (`GET /api/v1/businesses/{businessId}/reports/worked-hours/range?from&to&userIds`). `REPORTS_EXPORT`. Same people as the RANGE export with the same from, to and userIds. Response `BusinessWorkedHoursRangeResponseDTO`: `zone`, `today`, `from`, `to`, `effectiveTo` (equals `to`), `days`, `provisional` (`to` is today), `confirmedSeconds` (equals the RANGE PDF/CSV total), `pendingSeconds`, `pendingCount`, `hasWorklogs`, `peopleCount` and `months[]` oldest first, clipped to the range (`month`, `from`, `to`, `inProgress` and the same figures). Errors 1006, 1020, 1025, 1101, 1104, 1111, 1165, 1166. No 1164: nothing is generated.
- Functional codes 1164 `REPORT_RANGE_TOO_LONG`, 1165 `REPORT_RANGE_OUT_OF_WINDOW` and 1166 `REPORT_RANGE_IN_FUTURE` (400).

### Changed

- `exportBusinessWorkedHoursReportPdf`: the owner reports screen uses RANGE for the custom range export ("uses MONTH only" removed). New date rules, checked after 1025 and 1114 and before loading worklogs: a RANGE whose `to` is after today is 400 1166 (a RANGE is never truncated; MONTH and YEAR still are); `from` before the first day of the 48-month window is 400 1165 for every period type; more inclusive days than PDF 366 or CSV 1461 is 400 1164. Without `userIds`, people who joined after the last day of the period are no longer listed (no empty sections). The `-hasta-` filename suffix applies to MONTH and YEAR only.
- CSV (`WorkedHoursReportTypeDTO`): new last column `Baja`, the business-local removal date (`dd/MM/yyyy`) of a removed member, empty for a current member. The previous columns keep their position.
- `WorkedHoursReportPeriodTypeDTO`: the RANGE, window and cap rules above. The deprecated `requestBusinessWorkedHoursReport` keeps its previous validation.

## 0.0.120

Spec only. No Main API implementation in this change. Coordinate with BFF API 0.0.114. `info.version` stays 0.0.120 because that version is not published. Next repository tag: `v1.0.31` (after `v1.0.30`). This change does not create the tag. The published solver contract (`api/scheduling_solver/openapi.json`) is unchanged; it is generated by the solver and is not edited here.

Worker profile: photo, phone and identity document (Sergio S1–S7 and the Frontend Architect, 2026-11-13). There is no initial load of photos. `avatarUrl` and the Clerk user id stay empty until a webhook matches the user. Removing a photo deletes it in Clerk for every business of that user. The identity document of an invitation is deleted as soon as the invitation expires. `PERSONAL_DATA_VIEW` protects the phone and the document only. The document is not added to worked-hours reports in this version.

### Added

- `PERSONAL_DATA_VIEW` in `BusinessPermission`. It is core (no feature, no 403 1155), implies `TEAM_VIEW`, and is not added to existing access roles. The OWNER already holds it through every permission. It lets the caller read another member's phone and identity document. Email stays with `TEAM_VIEW`.
- `updateCurrentUserPhone` (`PUT /api/v1/users/me/phone`). Body `UpdateCurrentUserPhoneRequestDTO` `{phone}` required and nullable. `phone` null clears it. E.164 `^\+[1-9][0-9]{6,14}$`, or 400 1161. The phone is not unique. `200` is `CurrentUserResponseDTO` with `Cache-Control: no-store`. The audit records only whether the phone was cleared.
- `getCurrentUserPersonalData` (`GET /api/v1/businesses/{businessId}/users/me/personal-data`). Active membership only. No contract check and no 403 1104. `200` is `MemberPersonalDataDTO` `{phone, identityDocument}`, both nullable, with `Cache-Control: no-store`. `phone` is the stored value and may not be E.164 until the data normalization runs. Not audited. Does not require `PERSONAL_DATA_VIEW`.
- `getBusinessUserPersonalData` (`GET /api/v1/businesses/{businessId}/users/{userId}/personal-data`). OWNER, `PERSONAL_DATA_VIEW`, or the subject. Otherwise 403 1020 (`user lacks permission PERSONAL_DATA_VIEW in business`). An EMPLOYEE without a contract in force receives 403 1104. A target who is not an active member is 404 1126. A read by someone other than the subject is audited without the number or the phone. `Cache-Control: no-store`.
- `replaceBusinessUserIdentityDocument` and `deleteBusinessUserIdentityDocument` (`PUT` and `DELETE /api/v1/businesses/{businessId}/users/{userId}/identity-document`). OWNER only (403 1020, `user is not the owner of business`). `PUT` body is `IdentityDocumentRequestDTO` (`DNI`, `NIE` or `PASSPORT`). The server normalizes (trim, uppercase, strip spaces, hyphens and dots) and returns the normalized document inside `MemberPersonalDataDTO`. Format or a missing part is 400 1158, before a DNI or NIE check letter 400 1159. A document already used by an active member or a pending invitation of this business is 409 1160. The message never includes the number. `DELETE` is an idempotent 204. A removed member keeps the stored document and is not editable here (404 1126). Removed members do not occupy the unique slot.
- `deleteBusinessUserAvatar` (`DELETE /api/v1/businesses/{businessId}/users/{userId}/avatar`). OWNER only. Calls Clerk to delete the profile image. The effect is global for every business of that user. Idempotent 204 when there is no Clerk id or no photo, and when Clerk responds 404. After the 204, the next read returns `avatarUrl: null`. A Clerk 5xx, timeout or 429 is 502 1162, the stored URL is unchanged, and `Retry-After` is forwarded when Clerk sent it. Main uses `CLERK_SECRET_KEY`. No realtime signal.
- `receiveClerkWebhook` (`POST /api/v1/webhooks/clerk`, `x-internal: true`). The mobile app does not call it. Only Clerk does. No bearer token. Verifies the Svix signature with `CLERK_WEBHOOK_SIGNING_SECRET` over the raw body and `svix-id`, `svix-timestamp`, `svix-signature` (tolerance five minutes). Invalid signature is 401 1163. Unreadable JSON is 400 with no functional code. `user.created`, `user.updated` and `user.deleted` set `avatarUrl` (https only, null when Clerk has no uploaded image). Unknown users and other event types return 204 and are ignored. Out-of-order events are ignored. There is no backfill. `clerk_user_id` is stored and is not returned by any operation. A database failure is 5xx so the sender can retry.
- `avatarUrl` (required, nullable URI) on `CurrentUserResponseDTO`, `BusinessUserResponseDTO`, `BusinessUserMembershipDTO`, `AttendanceWorkerDTO`, `TeamScheduleWorkerDTO`, `ShiftChangePersonDTO`, `BusinessWorkedHoursPersonDTO`, `AutoClockingUserSettingDTO`, `GeofencingUserSettingDTO` and `UserHoursDTO`.
- Optional `identityDocument` on `InvitationRequestDTO`. `InvitationResponseDTO` does not return the document. It adds required nullable `hasIdentityDocument`: `true` or `false` only when the caller is the OWNER of the business, and `null` for everyone else. On accept the document is copied to the membership in the same transaction and then cleared. On decline it is cleared. On revoke the row, and the document, are deleted. It is deleted as soon as the invitation expires. A resend after expiry has no document. A resend before expiry keeps it. If acceptance races with another active membership that already has the same document, acceptance still succeeds and the membership is stored without the document.
- Catalog codes 1158 `INVALID_IDENTITY_DOCUMENT_FORMAT` (400), 1159 `INVALID_IDENTITY_DOCUMENT_CHECK_LETTER` (400), 1160 `IDENTITY_DOCUMENT_ALREADY_IN_USE` (409), 1161 `INVALID_PHONE_NUMBER` (400), 1162 `IDENTITY_PROVIDER_UNAVAILABLE` (502) and 1163 `INVALID_WEBHOOK_SIGNATURE` (401).
- `registerUserFromInvitation` applies the same E.164 rule to `phone` (400 1161). `phone` stays required: registration is when it is collected. `maxLength` is 16. Existing stored phones are not rewritten by this contract. Prefixing them with `+34` (Sergio S5) is a data migration and still needs an explicit order. Until that runs, a stored value that is not E.164 does not match a request, and response phones do not enforce the E.164 pattern.
- `getCurrentUserContracts` (`GET /api/v1/contracts`) returns `CurrentUserContractSliceResponseDTO` of `CurrentUserContractResponseDTO`. Required nullable `jobRoleName` is the display name of `jobRoleId`, and is null only when the role has no stored name. The caller does not need `TEAM_VIEW`. The job-role catalog still requires `TEAM_VIEW`, so an employee without that permission can still read their own role name here. `ContractResponseDTO` is unchanged: `createUserContract`, `updateUserContract`, `getUserContracts` and `getCurrentUserContract` do not return the name.

### Changed

- `getCurrentUser`: `phone` is required and nullable, without an E.164 pattern, and `avatarUrl` is required and nullable. `Cache-Control: no-store`. A stored phone may not be E.164 until the data normalization runs. The E.164 pattern stays on `PUT /api/v1/users/me/phone` and on registration.
- `createBusinessInvitation` documents `TEAM_INVITE`, and OWNER when `identityDocument` is present. New errors 1158, 1159 and 1160.
- Code 1126 is also returned by the personal-data and avatar operations when the target is not an active member. It is no longer BFF-only.
- `removeBusinessUser` keeps the identity document of a removed member.
- Catalog note for `1003` (`INVALID_CREDENTIALS`): no operation returns it. `getBusinessMemberProfile` takes the caller's id from `getCurrentUser`, because the Clerk session `sub` is not a numeric Flowrapp user id. The code stays in the enum and must not be reused.

### Removed

- `getUser` (`POST /api/v1/users`) and `UserRequestDTO` / `UserResponseDTO`, including the legacy global `dni`. The operation was not implemented.

### Unchanged

- Worked-hours PDF and CSV. The identity document is not added to reports in this version (phase 2). When it is added, `REPORTS_EXPORT` is enough; removed members keep their document.
- No realtime topic. Lists refresh on the next read.
- `getAttendanceMonth` has no person object and does not gain `avatarUrl`.

## 0.0.119

Spec only. No Main API implementation in this change. Coordinate with BFF API 0.0.113. Next repository tag: `v1.0.29` (after `v1.0.28`). This change does not create the tag. The published solver contract (`api/scheduling_solver/openapi.json`) is unchanged; it is generated by the solver and is not edited here.

Owner attendance charts (Sergio and the Frontend Architect, 2026-11-13). The BFF month and week charts need unjustified incidents per worker and day for a filtered audience. Planned seconds stay on `getBusinessTeamSchedule`; this API does not change them.

### Added

- `getBusinessAttendanceIncidentDailyCounts` (`GET /api/v1/businesses/{businessId}/attendance/incident-daily-counts?from=YYYY-MM-DD&to=YYYY-MM-DD`, optional `userIds`, optional `jobRoleId`). Requires an active membership, the ATTENDANCE feature (403 `1155`, not repeated in `x-functional-errors`) and `ATTENDANCE_VIEW` (403 `1020`). An EMPLOYEE without `ATTENDANCE_VIEW` receives 1020 even for their own incidents; own counts stay on `getCurrentUserAttendanceIncidentDailyCounts`. Inclusive range, at most 42 dates (400 `1157`, the existing `INVALID_ATTENDANCE_INCIDENT_DATE_RANGE`). A missing or non-date `from` or `to` is a plain 400. `userIds` omitted means the whole business; when present, 1 to 50 distinct ids (400 `1111`). `jobRoleId` uses the `getDailyAttendance` rule (the role stored on the shift; a match without a shift uses the contract in force that business-local day) and combines with `userIds` by AND. A role of another business, or with no match, returns `[]`. `200` is a list of `BusinessAttendanceIncidentDailyCountDTO` `{userId, date, unjustifiedCount}` containing only rows with count > 0, ordered by date ascending then userId ascending. Unjustified means OPEN with justification null, anchored like the inbox (shift start for SHIFT or a MATCHED match, otherwise the business-local clock-in) in the business time zone. Errors: 400 `1157` / `1111`, 401, 403 `1015` / `1020` / `1155`, 404 `1006`. `x-functional-errors`: `[1006, 1015, 1020, 1111, 1157]`.

### Changed

- Catalog description of `1115` `INVALID_ATTENDANCE_PERIOD`: it now also covers an invalid `month` on the BFF attendance month screen, together with `week` and `date`. The message stays `attendance week or date is invalid`. No new code. No Main API operation returns 1115.

### Unchanged

- `getCurrentUserAttendanceIncidentDailyCounts`, `getBusinessTeamSchedule` and every planned-seconds field. Worker history is unchanged. The BFF follow-up in 0.0.113 (rate-limit headers, per-person day fields, Spanish name order, `userIds` 1111, Today planned seconds read from team-schedules) does not change this API.

## 0.0.118

Spec only. No Main API implementation in this change. Coordinate with BFF API 0.0.112. Next repository tag: `v1.0.28` (after `v1.0.27`). This change does not create the tag. The published solver contract (`api/scheduling_solver/openapi.json`) is unchanged; it is generated by the solver and is not edited here.

The worker month history needs the caller's unjustified attendance incidents per day. Planned seconds stay on the existing team schedule; this API does not add a planned-seconds field.

### Added

- `getCurrentUserAttendanceIncidentDailyCounts` (`GET /api/v1/businesses/{businessId}/attendance-incidents/daily-counts?from=YYYY-MM-DD&to=YYYY-MM-DD`). Caller-scoped, any active membership, ATTENDANCE feature required. Nested under `attendance-incidents` because it aggregates that same collection by date; groups stay on `attendance-incident-groups` (`S-` / `M-`), and this path does not collide with `POST /api/v1/attendance-incidents/{incidentId}/justification`. Inclusive range, at most 42 dates. `200` is a list of `CurrentUserAttendanceIncidentDailyCountDTO` `{date, unjustifiedCount}` containing only dates with count > 0, date ascending. Unjustified means OPEN with no justification (the worker inbox rule): OPEN-but-justified and resolved incidents are excluded. Anchor date is the inbox anchor in the business time zone. Errors match the sibling inbox reads: `403` `1015`, `404` `1006`, plus `403` `1155` when ATTENDANCE is unavailable (not repeated in `x-functional-errors`). `from` after `to`, or more than 42 inclusive dates: `400` `1157`. A missing or non-date parameter is a plain 400.
- Catalog `1157` `INVALID_ATTENDANCE_INCIDENT_DATE_RANGE` (400, `attendance incident date range is invalid`).

### Unchanged

- `getBusinessTeamSchedule` and every planned-seconds field. The BFF reads published planning from team-schedules.

## 0.0.117

Spec only. No Main API implementation in this change. Coordinate with BFF API 0.0.111. Next repository tag: `v1.0.27` (after `v1.0.26`). This change does not create the tag. The published solver contract (`api/scheduling_solver/openapi.json`) is unchanged; it is generated by the solver and is not edited here.

Legacy in-house authentication is removed from the contract. `bearerAuth` describes Clerk session JWTs only. `basicAuth` is unchanged.

### Removed

- `login`, `logout`, `refreshToken`, `forgotPassword`, `resetPassword`, `oauthGithub` and `oauthGoogle` (`POST /api/v1/auth/login`, `/logout`, `/token-refresh`, `/forgot-password`, `/reset-password`, `/oauth/github`, `/oauth/google`).
- `changePassword` (`PUT /api/v1/users/password`).
- Schemas used only by those operations: `LoginRequestDTO`, `LogoutRequestDTO`, `TokenResponseDTO` (the login `200` body), `RefreshRequestDTO`, `ForgotPasswordRequestDTO`, `ResetPasswordRequestDTO`, `OAuthCredentialRequestDTO` and `PasswordChangeRequestDTO`.
- `password` on `RegisterUserFromInvitationRequestDTO`.
- Catalog codes `1004`, `1023`, `1024`, `1026`, `1027` and `1086`. They are not free and must not be reused. `1003` stays because the BFF member profile still returns it.

### Changed

- `bearerAuth` no longer accepts legacy Flowrapp-issued tokens.
- `deletePushToken` no longer points at `POST /api/v1/auth/logout`. It still only removes the push registration.
- The `Authentication` tag is removed. No operation used it after the deletions.

### Unchanged

- `registerUserFromInvitation` (`POST /api/v1/invitations/register`), `getCurrentUser` (`GET /api/v1/users/me`), `registerUser` (`POST /api/v1/admin/register`), geofence operations and `basicAuth`.

## 0.0.116

Spec only. No Main API implementation in this change. Coordinate with BFF API 0.0.110. This is a draft increment of `info.version`, not a repository tag or release. The published solver contract (`api/scheduling_solver/openapi.json`) is unchanged; it is generated by the solver and is not edited here.

Decisions by Sergio on 2026-11-12 (t43s1), after the owner reports screen (0.0.115).

### Deprecated

- `requestBusinessWorkedHoursReport` (`POST /api/v1/businesses/{businessId}/reports/worked-hours`, email): `deprecated: true`. The owner reports screen uses the direct export instead (`getBusinessWorkedHoursMonths` + `exportBusinessWorkedHoursReportPdf`, PDF or CSV in the response body). Behaviour, request, responses and errors are unchanged; removal in a later version.

### Changed

- `exportCurrentUserWorkedHoursReportPdf` («Mis horas»): the provisional PDF of the current month is named `registro-jornada-YYYY-MM-hasta-YYYY-MM-DD.pdf` (today in the business time zone), aligned with the `-hasta-` convention of `exportBusinessWorkedHoursReportPdf`. A closed month keeps `registro-jornada-YYYY-MM.pdf`. Up to 0.0.115 the current month was also `registro-jornada-YYYY-MM.pdf`. Only the `Content-Disposition` filename changes; content and rules are unchanged.

## 0.0.115

Spec only. No Main API implementation in this change. Coordinate with BFF API 0.0.109. This is a draft increment of `info.version`, not a repository tag or release. The published solver contract (`api/scheduling_solver/openapi.json`) is unchanged; it is generated by the solver and is not edited here.

Owner reports screen, phase 1 without storage, approved by Sergio on 2026-11-12 (t40s1; CSV reactivated by t31u; several people by t42u). Same shape as «Mis horas»: a paginated list of months and, per month, the PDF and the CSV generated on demand. Every operation below requires `REPORTS_EXPORT` (`403` `1020`; an EMPLOYEE without a contract in force `403` `1104`); every plan.

### Added

- `getBusinessWorkedHoursMonths` (`GET /api/v1/businesses/{businessId}/reports/worked-hours/months?userIds=…&before=YYYY-MM&limit=1..12`, default 12): newest first, current month first even when empty, consecutive months. Same fields and option B rule as `getCurrentUserWorkedHoursMonths` (`confirmedSeconds` = closed `CONFIRMED`/`APPROVED`, equal to the PDF total; `pendingSeconds` apart; `REJECTED` and open in neither), plus `peopleCount` per month and top-level `oldestMonth`. Scope: the whole business without `userIds`; with `userIds` (repeatable, at most 50, current or former members), the sum over those people. Window: at most 48 months (current + 47), never before the first month of the scope (earliest worklog of the business; with `userIds`, the earliest join date or first worklog of those people). `before` after the current month `400` `1025`; on or before `oldestMonth`, an empty page and `nextBefore` null.
- `getBusinessWorkedHoursPeople` (`GET /api/v1/businesses/{businessId}/reports/worked-hours/people`): the selector roster, current and former members (removals inside the 48-month window) with `userId`, `name`, `jobRoleName`, `joinedAt`, `removedAt`. No email. Needs `REPORTS_EXPORT`, not `TEAM_VIEW`.
- `type=CSV` on `exportBusinessWorkedHoursReportPdf` (`text/csv; charset=utf-8`), described in `WorkedHoursReportTypeDTO`: UTF-8 with BOM, `;`, CRLF, decimal comma, Spanish header, one row per closed worklog (`CONFIRMED`, `APPROVED`, `PENDING_REVIEW`, `PENDING_RECONCILIATION`), column «Cuenta en el total» `Sí`/`No`, formula protection; `REJECTED` and open worklogs are not listed.
- `WorkedHoursMonthArchiveDTO` (`archive`, optional on each month): reserved for the 4-year retention, not returned in this version.
- Catalog: `1101` `INVALID_REPORT_USER_IDS` and `1104` `EMPLOYEE_WITHOUT_ACTIVE_CONTRACT`, already raised by the backend, are now documented.

### Changed

- `exportBusinessWorkedHoursReportPdf`: `type` is `WorkedHoursReportTypeDTO` (`PDF`, `CSV`); `EXCEL` is removed (documented as .xlsx but never implemented: the PDF was always returned). The filename is `registro-jornada-<period>-<scope>.<pdf|csv>`: `YYYY-MM` (or `YYYY`, or `<from>-<to>`), `-hasta-YYYY-MM-DD` when truncated to today, and `todo-el-negocio`, the person's name slug or `<N>-personas`. Up to 0.0.114 it was `worked-hours-report-<from>-<to>.pdf`. `userIds` accepts former members explicitly and is capped at 50 (`400` `1111`).
- `exportBusinessWorkedHoursReportPdf` and `requestBusinessWorkedHoursReport`: the descriptions no longer say «Only the business OWNER»; the permission table (`REPORTS_EXPORT`) was already authoritative. Errors list `1025`, `1101`, `1103`, `1104`, `1111` and `1114`.
- `requestBusinessWorkedHoursReport`: `type` is `PDF` only (`EXCEL` removed; CSV is download-only); `userIds` capped at 50. The owner reports screen stops using it; the operation stays.
- `1103` `INVALID_REPORT_TYPE`: message «worked-hours report type is not supported».

### Unchanged

- `getCurrentUserWorkedHoursMonths` and `exportCurrentUserWorkedHoursReportPdf` («Mis horas»), including the filename `registro-jornada-YYYY-MM.pdf`.

## 0.0.114

Spec only. No Main API implementation in this change. Coordinate with BFF API 0.0.104. This is a draft increment of `info.version`, not a repository tag or release. The published solver contract (`api/scheduling_solver/openapi.json`) is unchanged; it is generated by the solver and is not edited here.

### Added

- «Mis horas», approved by Sergio on 2026-11-11. Both operations return only the authenticated user's data (no user parameter). Authorization: the caller is or was a member of the business (a membership row, active or removed); contracts are not checked; no `REPORTS_EXPORT`, no business feature (every plan). A user that never was a member gets `403` `1015`; unknown business `404` `1006`.
- `getCurrentUserWorkedHoursMonths` (`GET /api/v1/businesses/{businessId}/reports/worked-hours/users/me/months?before=YYYY-MM&limit=1..12`, default 12): newest first, current month first even when empty, consecutive months inside the 12 most recent months (current + 11) and not before the caller's first month in the business. Top-level `zone`, `today`, `nextBefore`. Per month: `month`, `inProgress`, `effectiveTo`, `confirmedSeconds` (closed `CONFIRMED`/`APPROVED`, net of effective breaks, same queries and rule as the worked-hours PDF; the materialized reports table is not read), `pendingSeconds` (closed `PENDING_REVIEW`/`PENDING_RECONCILIATION`, not included in `confirmedSeconds`, always present), `pendingCount`, `hasWorklogs`. `REJECTED` and open worklogs count in neither. `before` after the current month: `400` `1025`.
- `exportCurrentUserWorkedHoursReportPdf` (`GET /api/v1/businesses/{businessId}/reports/worked-hours/users/me?month=YYYY-MM`): the caller's own monthly PDF, synchronous, in the response body (`application/pdf`, `Content-Disposition: attachment; filename="registro-jornada-YYYY-MM.pdf"`, `Content-Length`), no email, no server cache. Same layout and counting rules as `exportBusinessWorkedHoursReportPdf` with `periodType=MONTH` and `userIds` = caller; its month total equals `confirmedSeconds`. The month must be inside the 12-month window: a future month or an older one is `400` `1025`. The current month is truncated to today. If the p95 measured in develop exceeds about 5 s, generation moves to a queue with stored PDFs in a later version.

### Unchanged

- `getUserReports` and every worker history total.

## 0.0.113

Spec only. No Main API implementation in this change. Coordinate with BFF API 0.0.103. This is a draft increment of `info.version`, not a repository tag or release. The published solver contract (`api/scheduling_solver/openapi.json`) is unchanged; it is generated by the solver and is not edited here.

### Added

- Optional repeated query parameter `reviewStatus` on `getUserReports`, same schema (`WorklogReviewStatusDTO`), style and description as on `getBusinessReports`. When omitted, the operation still reads the materialized reports table and counts only `CONFIRMED` and `APPROVED`. When present, closed worklogs in the requested states are aggregated on the fly by user and business-local day. `REJECTED` may be requested; the worker history totals do not request it. `WorkLogResponseDTO.reviewStatus` is already required on `getUserWorklogs`, so the BFF can exclude `REJECTED` from a day's sessions without a new field.

## 0.0.112

Spec only. No Main API implementation in this change. Coordinate with BFF API 0.0.102. This is a draft increment of `info.version`, not a repository tag or release. The published solver contract (`api/scheduling_solver/openapi.json`) is unchanged; it is generated by the solver and is not edited here.

### Fixed

- Removed `minItems` from optional request `segments` arrays that a normal shift omits. `maxItems` stays 2. Omit the property, or send an empty array, for a normal shift; one or two elements is a split shift. The domain validates 1–2 segments only when the list is not empty. OpenAPI Generator 7.26 with `openApiNullable=false` emits `@Size(min=1,max=2) List segments = new ArrayList<>()`, so an omitted field arrives as `[]` and Bean Validation returns 400 before the domain runs.
  - `DailyShiftRequestDTO.segments`, nested by `replaceRecurringSchedule` and by schedule exceptions (`ScheduleExceptionRequestDTO` → `DailyConfigurationRequestDTO`).
  - `ScheduledShiftRequestDTO.segments`, used by `replacePlanningScheduledShifts`.
  - `ShiftChangeProposalWindowDTO.segments`, used by `CreateScheduleChangeRequestDTO.before` and `after`.
- Catalog `CreateBusinessShiftRequestDTO.defaultSegments` and `UpdateBusinessShiftRequestDTO.defaultSegments` are unchanged. On create, `[]` stays rejected (`minItems: 1`). On update, omit keeps the stored value and `[]` clears the split default (`minItems: 0`); Main already distinguishes those cases.

## 0.0.111

Spec only. No Main API implementation in this change. Coordinate with BFF API 0.0.101. This is a draft increment of `info.version`, not a repository tag or release. The published solver contract (`api/scheduling_solver/openapi.json`) is unchanged; it is generated by the solver and is not edited here.

### Added

- Catalog Shift `defaultSegments` on `CreateBusinessShiftRequestDTO` (optional; 1–2 `ShiftSegmentDTO`; omit for a normal shift; `[]` rejected), `UpdateBusinessShiftRequestDTO` (optional; `minItems: 0`; omit keeps the stored value; `[]` clears the split default; `null` is not allowed) and `BusinessShiftResponseDTO` (omitted for a normal shift, same presence rule as planning `segments`; present with both segments for a split default). `defaultStartAt` and `defaultEndAt` stay the envelope. Segments reuse planning `ShiftSegmentDTO` (`HH:mm` / `LocalMinuteTimeDTO`). The envelope keeps its existing pattern, which allows optional seconds (`09:00:00`); the match is at minute precision, and a non-zero second or fraction is `400` `1060`. Segments are ordered, non-overlapping, with a gap of at least one minute, and use the same midnight rule as planning (only the last segment of a split shift may cross midnight). `defaultBreakMinutes` must be strictly less than the net duration: the sum of the segment durations when a split default is stored (the unpaid gap is not included), otherwise the envelope (start equal to end = 24h). Otherwise `400` `1060` `INVALID_SHIFT`. No new error code. Client preload only, same as `defaultBreakMinutes`: the server does not copy `defaultSegments` when an occurrence, recurring template or requirement is created from a `shiftId` without `segments`, and catalog edits do not propagate to existing occurrences, templates, requirements or assignments. A single segment equal to the envelope is stored as a normal shift.

### Changed

- Descriptions that said the catalog `BusinessShift` has no default segments (`ShiftSegmentDTO`, `CreateBusinessShiftRequestDTO`, `UpdateBusinessShiftRequestDTO`, `BusinessShiftResponseDTO`).

## Unreleased

### Fixed

- Examples only; no schema change and no version bump. The team-schedule `Night service` example includes `plannedSeconds`, `durationSeconds` and `netSeconds` (12600). `replaceScheduleException` shows a split shift in local time: segments `10:00–14:00` and `18:00–23:00`, envelope `10:00–23:00`.

## 0.0.110

Spec only. No Main API implementation in this change. Coordinate with BFF API 0.0.100. Next repository tag: `v1.0.15` (after `v1.0.14`). This change does not create the tag. The published solver contract (`api/scheduling_solver/openapi.json`) is unchanged; it is generated by the solver and is not edited here.

### Added

- Split shift: one shift with an optional `segments` array of 1–2 intervals. `ShiftSegmentDTO` (`startTime`/`endTime`) on recurring templates, schedule exceptions, planning requirements and generation input. `ScheduledShiftSegmentDTO` (`startAt`/`endAt`) on scheduled-shift reads and writes, the team schedule and shift-change snapshots and proposal windows. Envelope `startTime`/`endTime` or `startAt`/`endAt` stays required (first segment start, last segment end). Omit `segments`, or send one segment equal to the envelope, for a normal shift. The catalog `BusinessShift` has no default segments.
- Read-only net time on `ScheduledShiftResponseDTO` and `TeamScheduleShiftDTO`: `durationSeconds` and `netSeconds`, same value as `plannedSeconds`. Net time is the sum of the segment durations minus `breakMinutes`. The unpaid gap is not a break and is not included.
- Clock-in notices identify the segment. `notifyShiftClockIn` accepts an optional body `{ segmentIndex }` (0-based, default 0). `ClockInNoticeDTO` and `ShiftClockInNoticeDTO` return `segmentIndex` and `segmentStartAt`. The window, the already-clocked check and the 10-minute cooldown are per segment. An index past the shift's segments is `400` `1047`.

### Changed

- Segments are ordered, non-overlapping, with a gap of at least one minute, on the same logical day. Only the last segment may cross midnight. Each segment must lie inside the day's opening intervals; the gap is not covered by `breakMinutes`. An envelope that does not match the segments is `400` `1050` or `400` `1053` on templates and `400` `1047` on assignments.
- The gap is reserved. Overlap for the same person uses the envelope (end exclusive, so back-to-back is allowed). A shift placed inside the gap is `400` `1047` on a draft replace and a `SHIFT_OVERLAP` warning on a shift-change proposal. A split shift is exchanged or corrected whole, and the shift-change fingerprint includes `segments`.
- Attendance is per segment. Several worklogs may reference the same `scheduledShiftId`. Late, early and a missed segment are per segment. Shift `NO_SHOW` only when every segment is missed. There is no automatic close at the end of a segment in this version. `plannedSeconds` excludes the gap; time worked in the gap is outside the schedule and the planned gap is not an unexplained gap. `IN_PROGRESS` is only inside a segment; during the gap a later segment keeps the shift upcoming. Home and attendance stay one row and one count per shift.
- `AttendanceClocked` / timeline `segments` remain clocked worklogs. Planned intervals use the new shift `segments` field.

## 0.0.109

Spec only. No Main API implementation in this change. Coordinate with BFF API 0.0.99. This is a draft increment of `info.version`, not a repository tag.

### Added

- `failureCode` and `failedAt` (both nullable, not required) on `PlanningResponseDTO`, `PlanningGenerationDTO` and `PlanningGenerationWeekDTO`. `failureCode` is an open string (`PlanningFailureCodeDTO`, `x-extensible-enum`, not a closed `enum`) with known values `SOLVER_REJECTED`, `SOLVER_UNAVAILABLE`, `SOLVER_FAILED` and `INTERNAL`; clients must tolerate unknown values. It is only meaningful when `status` (or `planningStatus`) is `FAILED`. `failedAt` uses the same `date-time` format as `createdAt`.

### Changed

- `failureReason` `maxLength` increased from 500 to 1000 on the same three schemas. The field remains a sanitized diagnostic for operators and support, not for display in the owner UI (the app shows copy from `failureCode`).

## 0.0.102 (local spec draft; not a release or repository tag)

Description-only update for backend change `correction-accepts-remaining`: management worklog and break corrections reconcile attendance incidents synchronously, accepting remaining temporal deviations and leaving structural incidents open. No paths, schemas, enums or operationIds changed.

## 0.0.97 (local spec draft; not a release or repository tag)

Spec only. No Main API implementation is included. Requires coordinated BFF 0.0.86. Java/codegen was omitted by Sergio's direct decision (t37u: «No hace falta que valides nada con Java») and is not a phase-1 delivery gate. Runtime/concurrency/database behavior remains unverified; persistence activation and release remain gated on compatible writer-lock adoption and an approved retention policy, as described in `docs/attendance-incident-groups.md`.

### Added

- Caller-scoped `GET /api/v1/businesses/{businessId}/attendance-incident-groups`, `GET .../{groupId}` and `POST .../{groupId}/justification`. Any active membership role may read or justify only their own data. Groups are canonical `S-{scheduledShiftId}` SHIFT groups or `M-{attendanceMatchId}` UNMATCHED groups; OPEN incident aggregation, business-zone date filtering, JUSTIFIED/UNJUSTIFIED filtering, live keyset pagination, full-member response snapshots and revision-safe atomic common justification are specified in the new design note.
- Legacy `getCurrentUserAttendanceIncidents` listing from approved source commit `92f0504`, restricted to that operation and its necessary DTOs/refs. Legacy list retains OPEN + justification IS NULL, `limit` 1..50/default 20 and updatedAt DESC/id DESC. Source `92f0504` also had a standalone badge; it is not carried over, and its two counts are exposed only as group-page `summary`. No confirmation endpoint is added. Code 1142 remains the legacy list cursor error.
- New functional codes 1144–1149 for grouped request validation, scoped cursor, group not found, revision/canonicalization conflict, no-open group and lock timeout. Code 1150 is catalogued as a future-writer history-protection requirement only; these GET/POST routes do not emit it.
- Bumped local OpenAPI version to 0.0.97. This is a draft increment, not a release or tag.
- Group-list pages now require `totalGroupsMatchingFilters` (complete matching OPEN groups after filters, before cursor/limit) and `AttendanceInboxSummaryDTO` as global caller/business `summary`. The list, exact total, global summary and complete members are specified to share one `REPEATABLE READ READ ONLY` transaction per response; count failure fails the response, while later pages remain independent live snapshots.
- Group-list examples include required counts and an empty filtered result with nonzero global summary; acceptance/runtime gates are updated in `docs/attendance-incident-groups.md`.

## 0.0.95

Spec only. No backend implementation and no repository tag in this change. Coordinate with BFF API 0.0.83.

### Added

- `POST /api/v1/businesses/{businessId}/invitations/{invitationId}/resend` (`resendBusinessInvitation`, tag Invitations, OWNER only): resends and reactivates an existing invitation whose stored status is `PENDING` (expired by date or not) or `EXPIRED`. It does not create an invitation: the same invitation goes back to `PENDING` and `expiresAt` becomes the resend moment plus seven days; `id`, token, invitee, role, contract, `createdAt` and the remaining data are preserved (the token is not regenerated). The email is sent asynchronously: the existing event that `createBusinessInvitation` publishes is published again through the outbox. No request body. `200` returns `InvitationResponseDTO` with status `PENDING` (same mapping as `createBusinessInvitation`). Functional errors: `404` `1006` (business), `404` `1005` (invitation missing or of another business), `403` `1020` (not the OWNER), `403` `1013` (terminal status `ACCEPTED` or `DECLINED`). Each invitation can be resent at most once every 10 minutes: after those checks, a resend of the same invitation less than 10 minutes after its previous resend returns `429` `1141` with a `Retry-After` header (whole seconds, rounded up, at least 1). The cooldown is per invitation and recorded by the server; the creation email does not count, so the first resend is always accepted; exactly 10 minutes later a resend is accepted; of several simultaneous resends of the same invitation only one is accepted and the others get `429`. A `429` does not change the invitation and does not publish the email. New functional error `1141` `INVITATION_RESENT_TOO_SOON` (429, `invitation was resent too recently`). No new response fields and no global rate limit.

## 0.0.94

Spec only. No backend implementation and no repository tag in this change. The partial unique index described on open shift-change requests is the intended constraint, not an applied migration.

### Added

- Shift exchange requests under `/api/v1/businesses/{businessId}/shift-exchange-requests`: reciprocal swap of two concrete published assignments (`scheduled_shifts.id`), including across planning weeks. `PENDING_PEER` → `PENDING_OWNER` → `APPLIED`, plus terminal `REJECTED`, `CANCELLED`, `EXPIRED` and `SUPERSEDED`. The counterpart accepts. Only an OWNER approves and applies. A MANAGER has no new permission.
- Schedule change requests under `/api/v1/businesses/{businessId}/schedule-change-requests`: an OWNER proposes `before` and `after` for one future assignment. A holder-only change is accepted by the incoming person and the outgoing person is notified. A holder-and-schedule change is accepted by the incoming person and the current holder. With no planning warnings the last acceptance applies it. With warnings the status stops at `PENDING_OWNER` until the OWNER approves with `warningsFingerprint` and `override.accepted: true`.
- At most one open request per (`scheduled_shift_id`, `original_user_id`). An exchange reserves both assignments in one transaction. Detail returns full before/after snapshots. Owner detail adds typed warnings. Participants do not receive those fields. List pages are cursor pages (`content`, `hasNext`, `nextCursor`); an empty page is `content: []` and `nextCursor: null`.
- List filters for the independent Solicitudes screen, which Horario only links to. Worker `direction=RECEIVED` (the caller must answer and did not create the request) or `direction=SENT` (`createdBy`). OWNER `lifecycle=OPEN` is every non-terminal status, including those not yet waiting on the OWNER, and `lifecycle=TERMINAL` is Historial. The two collections stay separate. No vacation type and no combined endpoint. Empty tabs are `content: []` and `nextCursor: null`.
- A different puesto does not reject an exchange or a reassignment. It is a `JOB_ROLE_MISMATCH` warning on the OWNER detail (`ShiftExchangeRequestOwnerDTO` / `ScheduleChangeRequestOwnerDTO`). Participant and list schemas have no warning fields. Rejection `reason` is required for the worker and the OWNER.
- GET detail adds `viewerRole` (`PARTICIPANT` or `OWNER`) as the discriminator. A rejected request includes `rejection` (actor from the JWT, reason, `rejectedAt`) on GET and on the list row. The OWNER detail adds `blockers`, which an override cannot clear. Historial's explicit status list is the five terminal statuses.
- Functional errors `1127`–`1140`. A request the caller must not see is `404` `1134` or `1135`, the same body as a missing id.

## Unreleased

### Added

- Functional error catalog: `1115` `INVALID_ATTENDANCE_PERIOD` (400, `attendance week or date is invalid`). It is raised by the BFF attendance screens (BFF 0.0.66: invalid `week` or `date`, or a `date` outside `week` in Hours); no Main API operation returns it, so the Main API contract and version do not change.
- Functional error catalog: `1126` `BUSINESS_MEMBER_NOT_FOUND` (404, `user is not an active member of the business`). It is raised by the BFF member profile (BFF 0.0.69, `getBusinessMemberProfile`); no Main API operation returns it, so the Main API contract and version do not change.

## 0.0.92

Proposed for repository tag after `v0.0.101` (coordinate with BFF 0.0.79). Spec only; no backend implementation in this change.

### Added

- `GET /api/v1/businesses/{businessId}/job-roles` (`getBusinessJobRoles`): each `content` item is now `BusinessJobRoleListItemDTO` (same fields as `BusinessJobRoleResponseDTO` plus required `memberCount` ≥ 0): distinct active non-ADMIN members with a current contract on that role for the business-local today (`LocalDate.now(business.zone)`; current = `startDate <= today` and (`endDate` null or `>= today`), same rule as `getCurrentContractsForUsers`). Computed with one grouped query for the page ids, zeros and archived roles included; no N+1. POST/PUT keep `BusinessJobRoleResponseDTO` without `memberCount`. REST design chosen by Sergio (t580u): no aggregate subroute.
- `GET /api/v2/businesses/{businessId}/users` (`getBusinessUsersV2`): optional `jobRoleId` (int64, min 1). Filters to members with a current contract on that role today (same rule as `getCurrentContractsForUsers`), AND with `search`, before the page limit. Job role must belong to the business (active or archived); else 404 `1034`. Cursor is also bound to `jobRoleId`; incompatible reuse → 400 `1110`. Old cursors without `jobRoleId` stay valid when the filter is omitted. Order, `limit`, and response unchanged.

### Changed

- `createRecurringSchedule`, `replaceRecurringSchedule`, `createScheduleException`, `replaceScheduleException`: document that existing daily-shift references to an archived Shift may be kept (new inactive Shift refs → 404 `1061`) and that existing role demands for an inactive job role of the business may be kept (new inactive job-role demands → 404 `1034`), aligning archived job-role demand semantics with archived shifts (P4a F6). Description only; no new error codes.

### Fixed

- Documentation only, no contract or behaviour change and no version bump: `createBusinessInvitation`, `getBusinessInvitations` and `deleteBusinessInvitation` document `403` `1020` (`user is not the owner of business`), which is what the backend returns (`BusinessRoleService`), instead of `1011`. `1011` stays in the catalog.
- Documentation only: `businessUserId` in the geofencing and auto-clocking settings (`GeofencingUserSettingDTO`, `AutoClockingUserSettingDTO` and the path parameter of the two individual PATCH operations) is described as the user id, which is what the backend reads and returns (mapper source `businessUser.user.id`; `findByUserAndBusinessId(userId, …)`), not as the id of the membership row.

## 0.0.93

Next repository tag: `v0.0.103` (with BFF API 0.0.80), after `v0.0.102` (P4a: Main 0.0.92 / BFF 0.0.79). Spec only; no backend implementation in this change.

### Added

- Catalog Shift field `defaultBreakMinutes` (int32 ≥ 0) on `CreateBusinessShiftRequestDTO` (optional; omitted → 0), `UpdateBusinessShiftRequestDTO` (optional; omitted keeps stored value; not added to `required`), and `BusinessShiftResponseDTO` (required; always populated; 0 = no default break). Suggested unpaid planned break when a NEW daily occurrence is created by the client; never changes existing occurrences, schedule exceptions or plannings; not a clocked break. Validated `<` duration of `defaultStartAt`→`defaultEndAt` (start equal to end = 24h); otherwise 400 `1060` `INVALID_SHIFT`. No new error codes; no server-side propagation. `DailyShiftRequestDTO.breakMinutes` stays required and unchanged. Snapshot rule reinforced (Sergio t585u): the planning snapshot and each `scheduled_shift` keep the occurrence's effective `breakMinutes` and never read the catalog `defaultBreakMinutes` back, so editing the default cannot alter existing plannings, their net planned seconds or their assigned shifts.

## 0.0.91

Next repository tag: `v0.0.101` (Main API 0.0.91 and BFF API 0.0.78), not tagged yet.

### Fixed

- Documentation only, no schema or behaviour change: `409` errors the backend already returns are now listed.
  - `requestPlanningGeneration`: `1049` `CONCURRENT_MODIFICATION` (a week planning changed while the generation saved it, for example an OWNER edit of a draft that `replaceDrafts` regenerates; read it again and retry). Added to `x-functional-errors`, the `409` description and a `409` example.
  - `createRecurringSchedule` and `replaceRecurringSchedule`: `1055` `SCHEDULE_EXCEPTION_OVERLAPS` (with the schedule exceptions next to its validity, an opening interval that crosses midnight would collide with the opening of the following day). Added to `x-functional-errors` and to a new operation description, which also lists `1051` and, for the replace, `1049`. `deleteRecurringSchedule` does not run that check, so it does not get `1055`.
  - `createScheduleException`, `replaceScheduleException` and `deleteScheduleException` already listed `1055`; no change.

## 0.0.90

Release: repository tag `v0.0.100` (Main API 0.0.90 and BFF API 0.0.77).

### Added

- `GET /api/v1/businesses/{businessId}/planning-generations/input?weekStart=` (`getPlanningGenerationInput`, tag Planning, OWNER, `PlanningGenerationInputDTO`): read-only view of what a generation of that week would send to the solver, for the BFF weekly coverage («¿Llegas con tu equipo?»). The 7 dates with the effective day of each (the schedule exception of the date, else the recurring schedule with the latest `validFrom` effective on it, else an empty day), its `source` (`EXCEPTION`, `RECURRING_SCHEDULE`, `NONE`), `scheduleExceptionId`, opening intervals and shifts with their demands (`minimumEmployees`, `targetEmployees`, `maximumEmployees` per job role); and the contracts of the solver set (active members, intersecting the week), as `BusinessContractResponseDTO`. No proration in the Main API: the consumer applies the solver one. Past weeks allowed. `weekStart` not a Monday: `400` `1045`. Not the owner: `403` `1020`; unknown business: `404` `1006`. Nothing is written or locked. No migration. A week without any recurring schedule is not an error: its dates come with `source: NONE` and no shifts.
- `PlanningGenerationRequestDTO.replaceDrafts` (boolean, optional, default false) in `requestPlanningGeneration`. With true, a week of the period whose planning is DRAFT is regenerated on the same planning (like a FAILED one: back to CREATED, its scheduled shifts are replaced by the new result, new snapshot and job), so manual edits of that draft are lost: clients must warn first. Only DRAFT weeks are replaced. PUBLISHED and ARCHIVED keep `409` `1121`, CREATED and SOLVING keep `409` `1122`. Without the property nothing changes.

## 0.0.89

### Added

- Attendance incident type `OUTSIDE_GEOFENCE` in `AttendanceIncidentTypeDTO` (WARN geofence mark). Under the WARN geofencing policy a clock-in or clock-out more than 25 m (GPS margin) outside the business area (`distanceMeters > areaMeters + 25`), or without a device location, is let through and flagged for review: the worklog's match gets one open `OUTSIDE_GEOFENCE` incident (scope `MATCH`, at most one open per worklog, covering both actions), so the worklog is `PENDING_REVIEW` and counts as pending until it is reviewed. Only for a worklog whose match is `MATCHED`, `UNSCHEDULED` or `AMBIGUOUS` (the ones attendance shows); with a `NOT_APPLICABLE` match (no published planning that day) the check is recorded but no incident is opened, until the worklog is rematched to a planning. It is opened at clock-in when the clock-in is flagged, and by reconciliation after the clock-out when only the clock-out is. It is a normal review, not structural: it does not block `approveShiftAttendance` nor `approveBusinessWorklog`, both of which accept it; a correction (`CORRECTED`) or a rejection (`WORKLOG_REJECTED`) of the worklog also resolves it, and once a person resolves it it is not reopened. ALLOW never flags, and BLOCK keeps rejecting the action with `403` `1100`, so neither opens it. No push notification. This is an additive value in a response enum: clients must tolerate unknown values.
- `AttendanceIncidentEvidenceDTO.geofenceChecks` (array of `AttendanceGeofenceCheckDTO`: `action` `CLOCK_IN`/`CLOCK_OUT`, `outcome` `INSIDE`/`OUTSIDE`/`NO_LOCATION`, `distanceMeters` (null for `NO_LOCATION`), `areaMeters` (radius in force at the time) and `checkedAt`). For `OUTSIDE_GEOFENCE` it lists every WARN check of the worklog, the inside one included; empty for every other type. Always returned, not listed as required. The checks are append-only evidence; device coordinates are never stored or returned.

### Changed

- `clockIn`, `clockOut` and `GeofencingPolicy` describe the WARN flag above. Request bodies unchanged: the location stays optional.

## 0.0.88

### Added

- `POST /api/v1/businesses/{businessId}/scheduled-shifts/{scheduledShiftId}/clock-in-notices` (`notifyShiftClockIn`): the OWNER asks the worker of one scheduled shift to clock in. Per shift, only for a shift of a published planning (`404` `1076` otherwise), only from 15 minutes before `startAt` until `endAt` in the business time zone (`409` `1116`), only while the worker has not clocked in for the shift, clocked in and out included, and has no open worklog (`409` `1117`), only for an active member with a contract in force that day (`409` `1118`), and at most one notice per shift every 10 minutes (`429` `1119` with `Retry-After`). The notice is recorded with who and when in its own table and the push goes out asynchronously (outbox and RabbitMQ), so the response is `202` with `ClockInNoticeDTO`. OWNER only: `403` `1020`.
- `ShiftAttendanceDTO.clockInNotice` (`ShiftClockInNoticeDTO`: `lastNotice` and `blocker`, typed by `ClockInNoticeBlockerDTO`) in `getDailyAttendance` and `getShiftAttendance`, so the client can show «avisado hace X min» and enable the action without another call. Always returned, not listed as required.
- `POST /api/v1/businesses/{businessId}/planning-generations` (`requestPlanningGeneration`) and `GET /api/v1/businesses/{businessId}/planning-generations/{generationId}` (`getPlanningGeneration`): the OWNER requests the automatic generation (the existing Timefold flow) of an explicit period of whole weeks (`from` Monday, `to` Sunday, at most 4 weeks, starting at the current business-local week or later; only earlier weeks return `400` `1098`). The result is one DRAFT planning per week, never published automatically. `202` with `PlanningGenerationDTO` (status `PENDING`, `RUNNING`, `COMPLETED`, `FAILED`, and one entry per week) and a `Location` header. Errors: `400` `1120` or `1098`, `409` `1121` (a planning already exists in the period) or `1122` (a generation is in progress, double click included), `422` `1123` (no active member with a contract in the period) or `1124` (a week without a shift with staffing demand), `404` `1125`. OWNER only: `403` `1020`.
- Functional error catalog: `1116`–`1125`.

### Changed

- `createDraftPlanning`: the description points to `requestPlanningGeneration` for automatic generation. Behaviour unchanged.

## 0.0.87

### Added

- `GET /api/v1/businesses/{businessId}/reports` (`getBusinessReports`) and `GET /api/v1/businesses/{businessId}/attendance` (`getDailyAttendance`) accept an optional `jobRoleId` (int64) query parameter, filtered server-side and combined with `userId`/`userIds` using AND (M8). The job role is the one stored on the scheduled shift when it was created (`scheduled_shifts.job_role_id`), so a past day keeps the job role in force that day; worklogs count under the job role of their matched shift, and worklogs without a shift (unscheduled or ambiguous) under the job role of the member's contract in force that day.
- `GET /api/v1/businesses/{businessId}/attendance-matches/{attendanceMatchId}` (`getBusinessAttendanceMatch`): OWNER read of one attendance match of the business, returning `UnmatchedAttendance` (match, worklog and incidents), the same shape as an entry of `getDailyAttendance.unmatchedAttendances`. A match already assigned to a shift is still returned with `200`. Errors: `403` `1020` for anyone but the OWNER, `404` `1006` or `1074`.
- `GET /api/v1/businesses/{businessId}/team-schedules/{weekStart}` (`getBusinessTeamSchedule`) accepts optional repeated `userIds` and an optional `jobRoleId` (same job-role semantics, from `scheduled_shifts.job_role_id`), filtered server-side and combined using AND.

## 0.0.86

### Changed

- `GET /api/v1/worklogs/{worklogId}/history` (`getWorklogHistory`) returns the worklog change history read from the append-only `worklog_changes` table: a plain array of `WorklogChangeDTO` ordered by `occurredAt` ascending (then `id`). Each change has `id`, `worklogId`, `userId`, `businessId`, `action` (`WorklogChangeActionDTO`: `CORRECTED`, `REJECTED`, `BREAK_CORRECTED`, `BREAK_VOIDED`, `AUTO_CLOSED`, `MEMBER_REMOVED_CLOSE`), old and new clock-in and clock-out, a nullable `breakChange` (`WorklogBreakChangeDTO`), a nullable `authorId` (null for system actions), `reason` and `occurredAt`. Access: the worker of the worklog and the OWNER of its business; anyone else, MANAGER included, receives `403` `1020`. `404` `1017` when the worklog does not exist. This is a breaking change accepted in `.oasdiff-err-ignore.md`: the operation was never implemented.

### Removed

- `WorklogAuditEntryDTO`, `WorklogAuditSnapshotDTO`, `WorklogBreakAuditSnapshotDTO` and `WorklogAuditActorTypeDTO`, used only by the old `getWorklogHistory` response.

## 0.0.85

Released after 0.0.84 (PR #40, `periodType` on worked-hours reports).

### Added

- `GET /api/v1/businesses/{businessId}/reports` (`getBusinessReports`) accepts optional repeated `userIds` and `reviewStatus`. Each closed worklog is attributed to the business-local date of its clock-in, with seconds net of effective breaks. Without `reviewStatus`, only `CONFIRMED` and `APPROVED` count, as before.
- `GET /api/v1/businesses/{businessId}/attendance` (`getDailyAttendance`) accepts optional repeated `userIds`, restricting shifts, unmatched worklogs and the summary to those users.
- `ShiftAttendanceDTO.worklogs` lists the current worklogs of the shift with their `breaks`. `ShiftAttendanceDTO.approvalBlocker` is the nullable first reason `approveShiftAttendance` would refuse the shift, typed by the new `ShiftAttendanceApprovalBlockerDTO` (`SHIFT_NOT_FINISHED`, `RECONCILIATION_PENDING`, `OPEN_WORKLOGS`, `STRUCTURAL_INCIDENTS`).
- `GET /api/v1/businesses/{businessId}/scheduled-shifts/{scheduledShiftId}/attendance` (`getShiftAttendance`) returns the read-only `ShiftAttendance` of one shift. Errors: `403` `1020`, `404` `1006` or `1076`.
- `TeamScheduleShiftDTO.plannedSeconds` is the optional planned net seconds of the shift.

### Changed

- `getBusinessReports` documents OWNER or MANAGER access, matching the backend: anyone else receives `403` `1020` with the message `user is not an owner or manager of the business`, as the error catalog prescribes for OWNER-or-MANAGER operations. `getShiftAttendance` uses the same message.
- `AUTOMATIC_CLOSE` descriptions say the owner (not a manager) corrects or rejects the worklog, in line with the OWNER-only review below.
- `DailyAttendanceSummaryDTO.recordedWorkedSeconds` and `reportableWorkedSeconds` are documented as net of breaks.
- Review operations are OWNER-only across the app (M7): `approveShiftAttendance`, `acceptUnplannedAttendance`, `resolveAttendanceMatch`, `acknowledgeNoShow`, `approveWorklog`, `rejectWorklog`, `correctBusinessWorklog`, `correctBusinessWorklogBreak` and `voidBusinessWorklogBreak` now document that only the OWNER may call them; a MANAGER receives `403` `1020` (`user is not the owner of business`). Previously the descriptions allowed an OWNER or MANAGER. The schema does not change, so oasdiff does not report it, but it narrows who may call these operations: the backend must enforce it. `rejectWorklog` is included because rejecting is part of the same review.

## 0.0.84

### Added

- Optional `periodType` (`MONTH`, `YEAR`, `RANGE`; default `RANGE`) on `GET /api/v1/businesses/{businessId}/reports/worked-hours.pdf` (query) and `POST /api/v1/businesses/{businessId}/reports/worked-hours` (request body), defined once as `WorkedHoursReportPeriodTypeDTO`. `MONTH` requires `from`/`to` to cover exactly one calendar month, `YEAR` exactly one calendar year (January 1 to December 31; no fiscal years), and `RANGE` accepts any valid range as before. A mismatch returns `400` with the new functional code `1114` (`REPORT_PERIOD_TYPE_MISMATCH`, `from and to do not match periodType`). Omitting it behaves exactly as before (`RANGE`); nothing is inferred from the dates. A multi-employee PDF, including YEAR, is one single PDF, not a ZIP.
- Attendance incident type `AUTOMATIC_CLOSE` in `AttendanceIncidentTypeDTO`. The system opens it when it closes a worklog automatically after 24 hours without a clock-out. The clock-out time is a placeholder and not valid: the worklog does not count in totals or reports until a manager corrects the clock-out or rejects the worklog, and `POST /api/v1/businesses/{businessId}/worklogs/{worklogId}/approve` returns `409` `1067` while the incident is open. This is an additive value in a response enum: clients must tolerate unknown values.

### Changed

- Worked-hours reports are owner-only. `GET /api/v1/businesses/{businessId}/reports/worked-hours.pdf` no longer allows a MANAGER: like `POST /api/v1/businesses/{businessId}/reports/worked-hours`, only the business OWNER may call it, and anyone else receives `403` `1020` (`user is not the owner of business`).
- Worked-hours reports accept a period that ends after today for every `periodType` (for example the current month or year sent in full); the server truncates the effective end to today in the business time zone. A period whose `from` is after today returns `400`.

## 0.0.83

### Added

- `POST /api/v1/attendance-incidents/{incidentId}/justification` (`justifyAttendanceIncident`) lets the employee who owns the worklog or the shift write or replace the justification of an open incident. The incident stays OPEN. Blank or over-long text returns `400` `1113`. A resolved incident returns `409` `1112`. A missing incident, or one the caller does not own, returns `404` `1085`.
- `AttendanceIncidentDTO.justification` is an optional nullable object `{ text, justifiedBy, justifiedAt }`. `text` is at most 500 characters.
- `AttendanceMatchDTO.incidents` is an optional list of the match incidents, returned only to the owner of the worklog.
- Worklog review status `PENDING_RECONCILIATION`. Closing a worklog enters this state. Worklog listings still return it. Worked-hours reports count only `CONFIRMED` and `APPROVED`, so this state does not count until attendance reconciliation moves the worklog to `CONFIRMED` or `PENDING_REVIEW`.

### Changed

- `GET /api/v1/businesses/{businessId}/attendance` accepts an EMPLOYEE and returns the same daily schema restricted to that employee's shifts and worklogs. A caller who is not a member receives `403` `1015`.
- `attendanceMatchId` on clock-in stays required. The backend fills it with the match created for the worklog, including `NOT_APPLICABLE`.
- Attendance tolerance stays one field of the business. It is not a per-member setting and not a business-settings key. Only the OWNER may change it.
- `CORRECTED` and `WORKLOG_REJECTED` are not new incident actions. They come from `PUT /api/v1/businesses/{businessId}/worklogs/{worklogId}/correction` and `POST /api/v1/businesses/{businessId}/worklogs/{worklogId}/reject`.
- `GET /api/v2/businesses/{businessId}/users` documents `403` `1020` as `user is not an owner or manager of the business`. The code is the existing `USER_NOT_OWNER_OF_BUSINESS`. Owner-only operations keep the message `user is not the owner of business`.

### Breaking changes

- Removed the unimplemented weekly attendance period routes and schemas: `GET /api/v1/businesses/{businessId}/attendance-periods/{weekStart}`, and `POST` `bulk-approve`, `close`, and `reopen`. Functional codes `1089`–`1092` are removed with them.
- Functional codes `1086`, `1087`, and `1088` now match the backend enum: `401` `SESSION_EXPIRED` (`session expired`), `409` `PLANNING_ALREADY_EXISTS` (`a planning already exists for this business and week`), and `409` `PLANNING_VERSION_MISMATCH` (`planning version does not match`). Code `1095` is still `PLANNING_ALREADY_EXISTS` and is unchanged. This renumbering lives in the error catalog; oasdiff does not see it as a schema break.
- Adding `PENDING_RECONCILIATION` to `WorklogReviewStatusDTO` is a response enum addition. Clients that only accept the previous four values must accept this one. oasdiff reports it, and `.oasdiff-err-ignore.md` records that report together with the removed period routes.

## Unreleased

### Added

- Owner-only `DELETE /api/v1/businesses/{businessId}/users/{userId}` ends a user's membership in the business and returns `204` without a response body. Historical data (worklogs, contracts, reports) is preserved.
- Removing an OWNER returns `403` with functional code `1106` (`CANNOT_REMOVE_OWNER_FROM_BUSINESS`).
- `GET /api/v1/businesses/{businessId}/users` accepts optional `includeRemoved` (default `false`). When true, removed members are also returned with a non-null `removedAt` and a null `currentContract`, so historical plannings and reports can resolve their names. `BusinessUserResponseDTO` gains the optional nullable `removedAt`.

### Changed

- `GET /api/v2/businesses/{businessId}/users`: an empty or blank `search` now lists every active membership, same as omitting it. The `minLength: 2` constraint is removed from the schema. A non-blank value that normalizes to fewer than 2 characters still returns `400` `1107`.
- Contract deletion blocked by planning now returns functional code `1102` instead of `1098`, avoiding a collision with the backend's existing `PLANNING_CREATE_ON_PAST` error. Contracts starting today or earlier continue to return `1097`; both deletion conflicts use HTTP `409`.

## 0.0.69

### Added

- `GET /api/v2/businesses/{businessId}/users` (`getBusinessUsersV2`) returns a keyset page of active memberships (`content`, `hasNext`, `nextCursor`). Each item is the user and the membership role only: `userId`, `username`, `name`, and `role`. Email, the current contract, the job role, and presence are not included. Optional `search` matches the name only and must be 2 to 64 characters after trim and normalization. `limit` defaults to 20 and cannot exceed 50. The opaque cursor is bound to the business and the normalized search. `GET /api/v1/businesses/{businessId}/users` is unchanged.
- `GET /api/v1/businesses/{businessId}/contracts/current?userIds=` returns the current contract, including its job role, for up to 50 users in one call. Users without a current contract are omitted.
- `GET /api/v1/businesses/{businessId}/worklogs/open?userIds=` returns the user ids, among up to 50, that have an open worklog. It does not return the worklog.

### Changed

- Functional code `1103` is `INVALID_REPORT_TYPE` (HTTP 400), message `only PDF worked-hours reports are supported`, matching the backend.
- Membership removal no longer documents functional code `1103` or a `409` for the last owner. The backend has no `LAST_OWNER_CANNOT_BE_REMOVED`. Removing an OWNER is `403` `1106`. `1105` (`CANNOT_REMOVE_SELF_FROM_BUSINESS`) is catalogued because the backend defines it; the removal operation does not document self-removal, so it does not reference `1105`.
- Name-search failures use `1107` `SEARCH_QUERY_TOO_SHORT`, `1108` `SEARCH_QUERY_TOO_LONG`, `1109` `INVALID_SEARCH_LIMIT`, and `1110` `INVALID_SEARCH_CURSOR`. A `userIds` list outside 1..50 uses `1111` `INVALID_USER_IDS`.

## 0.0.68

### Changed

- `GET /api/v1/businesses/{businessId}/users` is restricted to an OWNER or MANAGER of that business. Previously any authenticated user could list another business's members. Callers who are not an owner or manager receive `403` with functional code `1020`. A missing business returns `404` with functional code `1006`.

## 0.0.67

### Added

- Owner-only `DELETE /api/v1/businesses/{businessId}/users/{userId}/contracts/{contractId}` removes a contract belonging to the specified user and business and returns `204` without a response body.
- Deletion requires `startDate` strictly after the business-local current date. Contracts starting today or earlier return `409` with functional code `1097`.
- Deletion is blocked when the inclusive contract period intersects a planning in `SOLVING`, `DRAFT`, `PUBLISHED`, or `ARCHIVED` (`409`, code `1098`); `CREATED` and `FAILED` do not block deletion. Eligibility checks and deletion must be atomic.

## 0.0.66

### Compatibility

- Restores compatibility with clients predating 0.0.65: `deviceId` is optional for password and Google/GitHub OAuth login. It is required only when `push` is supplied.
- Login without `deviceId`, existing unbound access/refresh tokens, and independent push registration retain their previous behavior; no forced reauthentication is required.
- Device/session checks for push registration apply only to device-bound tokens. Missing or revoked bound sessions must never fall back to legacy validation.
- The new logout endpoint still requires `deviceId` and a device-bound session. Legacy tokens return `403` on this endpoint only; clients can opt into device-bound logout by authenticating with `deviceId`.

## 0.0.65

### Added

- Login and Google/GitHub OAuth accept optional `push` details (`token`, `platform`) to register notifications in the same transaction as session creation. Independent push registration remains available for delayed tokens and rotation.
- `POST /api/v1/auth/logout` accepts `deviceId`, revokes the authenticated session and all its access/refresh tokens immediately, and removes its push registration atomically. Other sessions and reassigned push registrations are preserved.

### Breaking changes

- `deviceId` is required for password and Google/GitHub OAuth login. Clients must supply a stable app-installation identifier.
- Bearer authentication now requires an active server-side user/device session. Refresh preserves that binding and cannot reactivate a revoked session. Existing unbound tokens require reauthentication.
- Bearer-authenticated push registration must target the session's device; a mismatch returns `403`.

### Client behavior

- Logout requires a valid access token; refresh an expired token before calling it. Already revoked sessions return `401`. Local credential deletion alone does not confirm server-side logout if the request fails or the device is offline.

## 0.0.64

### Added

- Authenticated business members can retrieve their own effective auto-clocking and geofencing settings via `GET /api/v1/businesses/{businessId}/settings/auto-clocking/users/me` and `GET /api/v1/businesses/{businessId}/settings/geofencing/users/me`.

## 0.0.63

### Added

- Owner-only geofencing settings with business-wide and per-business-user policies (`ALLOW`, `WARN`, `BLOCK`) for clock-in and clock-out. Missing settings default to `ALLOW`; the more restrictive policy applies.

## 0.0.62

### Added

- Owner-only auto-clocking settings with business-wide and per-business-user controls.

## 0.0.60

### Added

- `GET /api/v1/scheduled-shifts` now supports optional `businessId`, `jobRoleId`, `shiftId`, and `planningId` filters, combined with the required time range.

## 0.0.59

### Added

- `POST /api/v1/businesses/{businessId}/plannings` creates an empty manual `DRAFT` planning for a requested week.
- `PUT /api/v1/businesses/{businessId}/plannings/{planningId}/scheduled-shifts` atomically replaces all assignments in a `DRAFT` planning with optimistic version control.

### Breaking changes

- Removed `PUT /api/v1/businesses/{businessId}/plannings/{weekStart}`. Automatic planning generation is no longer a public Main API operation.

## 0.0.54

### Added

- Explicit worklog break start, end, correction, void, operational-state, and audit-history representations.
- Required idempotency identifiers for worker break start and end commands.

### Breaking changes

- Worklog reporting now represents net worked time after effective completed breaks are deducted.

## 0.0.53

### Breaking changes

- `idempotencyId` is now required on clock-in and clock-out requests.

## 0.0.52

### Compatibility

- The Main API contract is unchanged from v0.0.51; the tag also carries the BFF worker retry field.

## 0.0.51

### Added

- Optional client-generated `idempotencyId` and current worklog notes on clock-in and clock-out requests.
- Worklog punch origins, review states, optimistic version, business identity, and server timestamps in responses.
- Worker correction and confirmation, management correction/approval/rejection, review-state filtering, audit history, and owner worklog settings operations.
- Worklog audit snapshot and actor representations.

### Compatibility

- `idempotencyId` remains optional for this compatibility release; the following contract release will require it for clock-in and clock-out.

## 0.0.50

### Breaking changes

- Planning status vocabulary is now `CREATED`, `SOLVING`, `DRAFT`, `PUBLISHED`, `ARCHIVED`, and `FAILED`.
- The semantic mapping is old `DRAFT` (created and awaiting solver submission) to `CREATED`, and old `READY` (solved and awaiting publication) to `DRAFT`.
- Planning publication now accepts the solved, reviewable `DRAFT` state; published history is automatically represented as `ARCHIVED` after its business-local week ends.

## 0.0.47

### Added

- Optional trimmed, case-insensitive literal substring search across business-user name, username, or email, combinable with the role filter.
- Business-user results are ordered by name without regard to case, then user ID ascending.

## 0.0.44

### Added

- Optional trimmed, case-insensitive partial `name` filtering for business job-role slices, combined with `active` and pagination before deterministic ordering.
- Normalized job-role name uniqueness errors are documented separately from duplicate code conflicts (`1059`).

## 0.0.42

### Breaking changes

- The business job-role collection no longer accepts `includeInactive`; use the optional `active` filter instead (`true` for active roles, `false` for inactive roles, or omit it for both states).
- The business job-role collection response changed from a bare array to a slice with `content`, zero-based `page`, requested `size`, and `hasNext`.

### Added

- Optional `page` and `size` query parameters default to `0` and `20`; `page` must be non-negative and `size` must be between `1` and `100`.
- Job-role slices are ordered by active state descending, name ascending, and ID ascending, including ID tie-breaking for equal names.
- Examples document active-only, inactive-only, and unfiltered requests and the slice metadata.

## 0.0.38

### Breaking changes

- Contract updates now accept only the nullable `endDate`; `jobRoleId`, `totalWeekHours`, and `startDate` are immutable after creation.
- To change contractual hours, job role, or start date, create a new consecutive non-overlapping contract instead of replacing the existing contract.

### Added

- Owner-only business contract range queries over an inclusive maximum-31-day period, including the contracted `userId`.
- Owner-only effective recurring-schedule lookup and idempotent logical job-role deactivation.
- Planning-state conflicts prevent end-date updates affecting `SOLVING`, `READY`, `PUBLISHED`, or `ARCHIVED` weeks; `DRAFT` and `FAILED` remain editable.
- Active state is included in job-role metadata embedded in business-user current contracts.

## 0.0.37

### Breaking changes

- The business-user projection now also returns `name`, `email`, and a nullable singular `currentContract` with job-role display metadata.
- The current-contract operation returns one `ContractResponseDTO` or `204`; overlapping contract periods are rejected across all job roles for the same user and business.
- Local scheduling times are now constrained as 24-hour `HH:mm` strings instead of the previous `time` format.
- Job-role create, update, and response schemas require hexadecimal `color` and catalog-slug `icon` values.
- Recurring-schedule and schedule-exception shifts require a hexadecimal `color`.

### Added

- Immutable planning requirement projections, scheduled-shift presentation metadata, and the terminal `FAILED` planning state with a sanitized `failureReason`.
- Atomic schedule-exception configuration replacement while keeping the stored exception date immutable.
- Owner-facing BFF scheduling resources for recurring schedules, exceptions, job roles, workers, weekly planning, and idempotent publication.
