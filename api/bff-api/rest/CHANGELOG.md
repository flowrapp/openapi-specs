# Changelog

## 0.0.137 (proposal, pending approval)

Spec only. Depends on Main API 0.0.140 (proposal). No repository tag is created by this change until approved. `info.version` stays `0.0.119`. `getAttendanceHours` and `getAttendanceMonth` use one Main `getBusinessAttendanceHours` read for both time buckets. The public BFF DTOs and mobile contract do not change; `getBusinessReports` semantics are untouched.

### Changed

- Hours and Month replace two independently filtered `getBusinessReports` calls with one date-range call returning `clockedSeconds` and `pendingReviewSeconds` per user/day from one coherent worklog-state snapshot. Existing filters, business-local clock-in date, job-role attribution, break deduction and status inclusion rules are preserved. Other reads in the BFF composite remain independent, so this is not a cross-resource snapshot guarantee.

## 0.0.136 (proposal, pending approval)

Spec only. Depends on Main API 0.0.139 (proposal). No repository tag is created by this change until approved. `info.version` stays `0.0.119`. Documents the BFF pass-through of scheduled-shift replacement for DRAFT and PUBLISHED planning (FLO-132); no BFF or backend behavior is changed here.

### Changed

- `replaceManagerPlanningScheduledShifts` now mirrors Main's full-collection semantics and PUBLISHED create/update/delete time rules. The request keeps `version` plus `scheduledShifts`; each assignment supports one or two offset-aware `segments`, with `startAt`/`endAt` as the required envelope. The unpaid gap is derived from the segment endpoints, reserved against other shifts of the same person, and is distinct from `breakMinutes`.
- Permission and errors align with Main: `SCHEDULE_MANAGE` (`1020`), feature unavailable (`1155`), version mismatch (`1088`), non-writable status (`1099`), invalid resulting schedule (`1045`), invalid segment (`1047`), and invalid published assignment/action (`1100`). Numeric `1100` is overloaded by MIC across a 400 planning error and a 403 clocking error; callers must consider status and detail.
- A missing or cross-business planning ID currently reaches Main's generic 500 handler rather than 404 `1046`, based on source inspection only; no integration test has exercised this path.

## 0.0.135 (proposal, pending approval)

Spec only. Depends on Main API 0.0.138 (proposal). No repository tag is created by this change until approved. `info.version` stays `0.0.116`, the same as the other unpublished proposals. Optional reason in the manager time correction (FLO-79).

### Changed

- `AttendanceWorklogCorrectionRequestDTO`: the `reason` leaves `required` (stays validated as before when present). The management-correction POSTs of the attendance detail — `POST /api/v1/businesses/{businessId}/attendance/shifts/{scheduledShiftId}/correction` (`correctAttendanceShiftWorklog`) and `POST /api/v1/businesses/{businessId}/attendance/matches/{attendanceMatchId}/correction` (`correctAttendanceMatchWorklog`) — accept a correction without a reason: the BFF forwards the absence to the Main API (no reason is invented, none stored), and the refreshed `AttendanceDetailDTO` shows the change in `clockIns[].changes` with `author`, `occurredAt` and old/new times and `reason: null`.
- A present `reason` must stay non-blank and at most 500 characters: blank or overlong still answers 400 1068 (`WORKLOG_CORRECTION_REASON_REQUIRED`) from the BFF before calling the Main API. Old clients that always send a valid reason are unaffected.
- Unchanged on purpose: the rejections (`rejectAttendanceShiftWorklog`, `rejectAttendanceMatchWorklog`), the break corrections and voids and the no-show acknowledgement keep the mandatory reason; the worker's self-correction is not reachable from the BFF and keeps its mandatory reason in the Main API. The independent manager comment (v1.0.53) is the separate option to add context.

## 0.0.134 (proposal, pending approval)

Spec only. Depends on Main API 0.0.137 (proposal). No repository tag is created by this change. `info.version` stays `0.0.116`, the same as the other unpublished proposals. Manager comment on a worklog plus neutral per-clock location labels (FLO-77).

### Added

- `PUT /api/v1/manager/businesses/{businessId}/worklogs/{worklogId}/manager-comment`, pass-through of the Main API: the only write of the comment, it creates it when the worklog has none and replaces its text otherwise (idempotent on the same text; original author and `createdAt` stay, `editedAt` marks the last edition). `ManagerWorklogCommentDTO` (id, `worklogId`, `businessId`, `author` with `userId`+`name`, `createdAt`, `editedAt` null while never edited, `text` 1–500) and `ManagerWorklogCommentUpsertDTO` mirror the Main API. It never touches the worker's `note`, hours or incidents; later corrections leave it intact. Requires an active membership (403 1015) and, on top of it, OWNER or `ATTENDANCE_MANAGE` (403 1020); the worker of the worklog receives 403 as well. Blank or overlong text is a plain 400. No dedicated GET and no DELETE: the frontend reads the comment inline in the GET of the attendance detail (single call) and corrects by editing the text.
- `AttendanceDetailDTO.clockIns[]` of the existing GETs of the manager attendance detail — `GET /api/v1/businesses/{businessId}/attendance/shifts/{scheduledShiftId}` (`getAttendanceShiftDetail`), `GET /api/v1/businesses/{businessId}/attendance/matches/{attendanceMatchId}` (`getAttendanceMatchDetail`) and the shift operations that return the same `AttendanceDetailDTO` — gain two optional fields per clock, read in the same call with no extra request:
  - Optional inline `managerComment` (`ManagerWorklogCommentDTO` or `null`): the comment next to each clock; `null` when the worklog has none. Only in the manager detail; the worker's views expose nothing about it.
  - Optional `clockInLocation` / `clockOutLocation` (`ClockLocationLabelDTO`, `zoneId`+`zoneName` required when present, or `null`): the neutral, short name of the geofence zone the stored check evaluated for that clock end, shown as a pin plus a short name, never a map and never with coordinates. Absent or null means «ubicación no disponible» (no stored check, NO_LOCATION check, automatic clock, or pre-geofence-zone historical check); the INSIDE/OUTSIDE signal stays on the FLO-73 outcome fields. Not recomputed by later corrections.
- `ManagerWorklogCommentDTO.version` (required) and an optional `expectedVersion` on the PUT body mirror the Main API: a PUT with a stale `expectedVersion` fails with 409 1049 and overwrites nothing.
- Permission note: the write guard is OWNER or `ATTENDANCE_MANAGE` (the same permission the attendance detail writes already require), not `CLOCKING_SETTINGS_MANAGE`.
- The `AttendanceShiftDetail` example shows the new fields on one clock-in.

## 0.0.133 (proposal, pending approval)

Spec only. Depends on Main API 0.0.136 (proposal). No repository tag is created by this change. `info.version` stays `0.0.116`, the same as the other unpublished proposals. Exact net slices of the unexplained gap (FLO-76).

### Added

- Optional `unexplainedGapDetail` (`UnexplainedGapDetailDTO` or `null`) on `AttendanceIncidentDTO` (the incidents of the attendance detail shapes), forwarded from the Main API. `slices` is a list of **net** `UnexplainedGapSliceDTO`, one per piece between consecutive clock ends: a pair exiting 11:00 and re-entering 11:40 with a planned 11:10–11:30 gap yields exactly the two slices 11:00–11:10 and 11:30–11:40, each with absolute `from`/`to`, net `durationSeconds`, and `fromWorklogId`/`toWorklogId` (nullable only on a planned-gap boundary or a historical pair no longer resolvable). The app places each slice directly — no reconstruction from totals, and a planned split-shift gap is never inside a slice. `totalSeconds` is the sum of the slices (the same figure `measuredSeconds` carries; null with empty slices). `detail.example` in the components shows the full response.

### Semantics

- Same source and rule as the incident: no per-slice threshold — a slice shows even when its own duration does not exceed the exit tolerance; the planned split-shift gap stays the only subtraction.
- **Anchoring**: the demonstrated anchor is the incident's own occurrence (`attendanceMatchId` and the worklogs the same response covers). A live projection is never linked by a matching total and never replaces stored evidence. When the occurrence cannot be demonstrated (historical incidents stored before this detail, a purged match, or an unresolvable boundary), the explicit fallback is `slices: []` + `totalSeconds: null`: keep the existing aggregate notice exactly as before, without reconstructing slices from `measuredSeconds`.
- Open boundaries project the slice end to the response time; it changes when the boundary worklog closes and the incident re-evaluates.
- Marked and resolved incidents keep their stored occurrence semantics; the justification stays on the incident, never attributed to one slice.
- **Persistence**: the contract requires none — the same source that opens the incident yields its slices in the same read. If a marked occurrence must keep its stored slices across source changes the live computation can no longer reproduce, that would be a backend-only decision; this contract already degrades correctly (empty slices → aggregate notice) without migration.
- Not in `required`: clients generated from earlier versions keep working.

Spec only. Depends on Main API 0.0.134 (proposal). No repository tag is created by this change. `info.version` stays `0.0.116`, the same as the other unpublished proposals. Push-notification preferences per user and business, owner/manager side (FLO-72).

## 0.0.132 (proposal, pending approval)

Spec only. Depends on Main API 0.0.135 (proposal, no Main change needed). No repository tag is created by this change. `info.version` stays `0.0.116`, the same as the other unpublished proposals. Clock link of temporal attendance incidents (FLO-74).

### Added

- Optional `clockLink` on `AttendanceIncidentDTO` (the incidents of the attendance detail shapes): `null` or absent when the incident carries no clock anchor, otherwise an object with both fields required — `worklogId` (the worklog the incident was evaluated against, resolved by the BFF from the incident's attendance match: `AttendanceDetail.worklogOf(incident)`, never inferred from the type, the order or the duration) and `affectedEnd` (`CLOCK_IN` or `CLOCK_OUT`, the backend domain rule: entry for `EARLY_ENTRY`/`LATE_ENTRY`, exit for `EARLY_EXIT`/`LATE_EXIT`).
- Present only for the four temporal entry/exit incidents, per the FLO-74 scope. Every other type and an incident whose match-to-worklog resolution is unavailable (e.g. a purged match) carry no link: the front shows it without a clock anchor and must not pick a worklog by type, order or duration. The incidents list itself is unchanged: same members, same order, same fields — the link is optional extra data.
- Historical and unresolvable rows degrade to no link. No Main API, MIC or error-code change; no breaking change.

Spec only. Depends on Main API 0.0.134 (proposal). No repository tag is created by this change. `info.version` stays `0.0.116`, the same as the other unpublished proposals. Push-notification preferences per user and business, owner/manager side (FLO-72).

## 0.0.131 (proposal, pending approval)

Spec only. Depends on Main API 0.0.135 (proposal). No repository tag is created by this change. `info.version` stays `0.0.116`, the same as the other unpublished proposals. Origin and geofence location per clock end on the attendance detail (FLO-73).

### Added

- Optional `clockInOrigin` and `clockOutOrigin` (`WorklogOriginDTO` or `null`) on `AttendanceClockInDTO` (`getAttendanceShiftDetail`, `getAttendanceBadge` and every shape embedding it), forwarded unchanged from Main `WorkLogResponseDTO`: how each clock end was recorded. `UNKNOWN` is migrated historical data only and is never presented as manual; `clockOutOrigin` is null without a clock-out.
- Optional `clockInGeofenceOutcome` and `clockOutGeofenceOutcome` (`ClockGeofenceOutcome`: `INSIDE`, `OUTSIDE` or `NO_LOCATION`, or `null`) on `AttendanceClockInDTO`, forwarding the stored geofence-check outcome per end from Main `ShiftAttendance.worklogs`, projected per worklog in batch (no N+1). The app labels INSIDE «Dentro del área» and OUTSIDE «Fuera del área» (highlighted amber); null and NO_LOCATION both show «Ubicación no disponible» while the origin stays visible — they are different stored states (no check saved, or a saved check without device location), and the contract forbids inferring the outcome from the origin, the other end or null. A later correction never recomputes the stored check. Not added to `required`, so clients generated from earlier versions keep working.
- `ClockGeofenceOutcome` root schema.

Spec only. Depends on Main API 0.0.134 (proposal). No repository tag is created by this change. `info.version` stays `0.0.116`, the same as the other unpublished proposals. Push-notification preferences per user and business, owner/manager side (FLO-72).

### Added

- `getManagerNotificationPreferences` / `updateManagerNotificationPreferences` (`GET`/`PUT /api/v1/manager/businesses/{businessId}/settings/notification-preferences`): the owner/manager toggles `workerClockIn` and `workerClockOut` (default `false`, never sent to the user who clocked) and `attendanceIncidents`, `longOpenShifts`, `shiftChangeRequests`, `planningAlerts`, `teamInvitations` (default `true`). PUT is all-or-nothing (all seven keys mandatory). Each member edits only their own preferences: `ATTENDANCE_MANAGE` is NOT required, an active membership is enough.
- `ManagerNotificationPreferencesDTO` and `ManagerNotificationPreferencesUpdateRequestDTO`. Pass-through of the Main API current-user notification-preferences endpoint; one piece of truth per `(user, business, notification type)` with server-side defaults when nothing is stored.
- Errors mirror the existing settings reads: `403` `1015` (not a member), `404` `1006` (business not found). No new functional code, no realtime signal.

### Out of scope of this version

- The worker-side toggles (`shiftReminders`, `geofenceAlerts`) and the worker endpoint are intentionally not part of this change: global worker preferences move to a separate issue.

Spec only. Depends on Main API 0.0.133 (proposal). No repository tag is created by this change. `info.version` stays `0.0.116`, the same as the other unpublished proposals. Attendance tolerances per direction (FLO-71).

### Added

- `getManagerBusinessAttendanceTolerances` and `updateManagerBusinessAttendanceTolerances` (`GET`/`PUT /api/v1/manager/businesses/{businessId}/settings/attendance-tolerances`): the business attendance tolerances per direction, `entryToleranceMinutes` (entry deviations, and the no-show point at shift start plus this value) and `exitToleranceMinutes` (exit deviations and the unexplained-gap evaluation), both 0–1440. Requires `ATTENDANCE_MANAGE`. Pass-through of the Main API `updateAttendanceTolerances` shape and functional errors (`1077` invalid value, `403` `1020`, `404` `1006`). The PUT body is all-or-nothing: both fields mandatory, no partial update.
- `ManagerAttendanceTolerancesDTO` and `ManagerAttendanceTolerancesRequestDTO` root schemas.
- Optional `attendanceEntryToleranceMinutes` and `attendanceExitToleranceMinutes` (integer 0–1440) on `WorkerBusinessResponseDTO` (`getWorkerBusinesses`), forwarded unchanged from Main. Both are read-only; editing is the manager operation above. Absent when the server predates them. The existing `attendanceToleranceMinutes` stays required and unchanged for old clients; when the two directions differ, it mirrors the entry tolerance, per the Main API decision.
- Changing a tolerance does not re-evaluate past matches: only evaluations made after the change use the new values, and matches keep the `toleranceSeconds` recorded when they were evaluated. No schema change; the PUT description documents it.

Spec only. Depends on Main API 0.0.132 (proposal). No repository tag is created by this change. `info.version` stays `0.0.116`, the same as the other unpublished proposals. Block scope for geofencing (FLO-66).

## 0.0.128 (proposal, pending approval)

Spec only. No dependency on a Main API proposal. No repository tag is created by this change. `info.version` stays `0.0.116`, the same as the other unpublished proposals. Public app-version endpoint (FLO-70).

### Added

- `getAppVersion` (`GET /api/v1/app-version`), public and unauthenticated (`security: []`, like `ping`), tag `System`. Returns `AppVersionDTO` with `ios` and `android` (`PlatformAppVersionDTO`), each carrying `latest` and `min` as nullable semver strings.
- The values are the versions actually published (the BFF owns them; the store is not the source of truth). A new minor or major triggers the dismissible update notice, a patch never does; an installed version below `min` is blocked for any delta.
- When a platform has no configured value, its fields are `null` instead of failing: the client treats nulls exactly as a failed request (no notice, no block). The endpoint cannot fail over missing configuration; the only error response is 500, without a functional code (these values belong to the BFF; the Main API holds no app-version state and is never called).

Spec only. Depends on Main API 0.0.132 (proposal). No repository tag is created by this change. `info.version` stays `0.0.116`, the same as the other unpublished proposals. Block scope for geofencing (FLO-66).

### Added

- `GeofencingBlockScope` (`CLOCK_IN`, `CLOCK_OUT`, `BOTH`) and `GeofencingUserBlockScope` (`CLOCK_IN`, `CLOCK_OUT`, `BOTH`, `INHERIT`), mirrored from Main.
- `blockScope` on `ManagerGeofencingSettingsDTO` and `effectiveBlockScope` on `CurrentUserGeofencingSettingsDTO`, forwarded from Main. Per-user `blockScope` (`oneOf` `GeofencingBlockScope` or `null`) and `effectiveBlockScope` on `ManagerGeofencingUserSettingDTO`.
- `ManagerGeofencingUserPolicyRequestDTO` for `updateManagerBusinessUserGeofencingPolicy`: `policy` plus optional `blockScope` (`GeofencingUserBlockScope`). `INHERIT` removes the member's own value without sending `null`.
- Optional `businessBlockScope`, `memberBlockScope` (`oneOf` `GeofencingBlockScope` or `null`) and `effectiveBlockScope` on `MemberGeofencingRuleDTO` (`getBusinessMemberProfile`, `clockInRules.geofencing`). Not added to `required`. `memberBlockScope` null is «Como el negocio», and `source` is `MEMBER` when `effectivePolicy` is `BLOCK` and `memberBlockScope` is set.

### Changed

- `blockScope` on the manager business PATCH body (`ManagerGeofencingPolicyRequestDTO`). Omitted keeps the stored value.
- Manager geofencing and auto-clocking settings descriptions aligned with `ATTENDANCE_MANAGE`, and `PERMISSIONS` sync signal documented on `updateManagerBusinessUserGeofencingPolicy` and `streamBusinessEvents`.
- Under effective policy `BLOCK`, the scope decides which clock action is rejected (`403 1100`); the other action is evaluated as `WARN`. Device clock-out description updated. The clock paths are pass-through; the request bodies do not change.

### Deployment

- Main API 0.0.132 before this BFF. Clients that do not send `blockScope` keep working.

### Rollback

- Ignoring the scope in Main returns every `BLOCK` to blocking both actions. The BFF fields are additive and can stay.

Spec only. Depends on Main API 0.0.131 (proposal). No repository tag is created by this change. `info.version` stays `0.0.116`, the same as the other unpublished proposals. Several geofence zones per business (FLO-5).

### Added

- `getManagerBusinessGeofenceZones`, `createManagerBusinessGeofenceZone`, `replaceManagerBusinessGeofenceZone` and `deleteManagerBusinessGeofenceZone` (`/api/v1/manager/businesses/{businessId}/geofence-zones` and `.../{geofenceZoneId}`). Pass-through of the Main API geofence-zone operations, including `assignedCount` always and `assignedUserIds` only with `TEAM_VIEW`.
- `getBusinessMemberGeofenceZone` and `replaceBusinessMemberGeofenceZones` (`/api/v1/businesses/{businessId}/members/{userId}/geofence-zones`). Pass-through of Main `getBusinessUserGeofenceZone` and `replaceBusinessUserGeofenceZones`. The read returns a JSON array of `GeofenceZoneDTO`. This version always contains exactly one element: the member's effective geofence zone (the assigned secondary, or the primary with `primary: true` when there is no assignment). Clients must treat the response as a list. The write body, permission and functional errors are unchanged.
- Optional `primaryLocation` and `clockingGeofenceZone` on `WorkerBusinessResponseDTO` (`getWorkerBusinesses`), forwarded from Main `getUserBusinesses`. Neither is required. `location` stays required and non-null.
- Optional `geofenceZone` on `MemberGeofencingRuleDTO` (`id`, `name`, `primary`). Not added to `required`. It stays a single object: the only element of `getBusinessUserGeofenceZone`.

### Changed

- `location` on `getWorkerBusinesses` stays present and non-null and keeps the Main API meaning: the caller's effective geofence zone, or the primary when the caller has `BUSINESS_EDIT`. The BFF does not null it. The accepted installed-app gap (manual BLOCK and automatic clocking) is unchanged.
- `updateManagerBusinessGeofence` still edits only the primary circle. Same body, `204` and errors.
- `MemberGeofencingRuleDTO.radiusMeters` is the radius of the member's effective geofence zone (`area` of the single element of `getBusinessUserGeofenceZone`), not the caller's `location.area`. `getBusinessMemberProfile` adds that Main API read and keeps `geofenceZone` as one object taken from that element. A failure fails the whole profile.
- `PERMISSIONS` on the business event stream also covers geofence-zone creates, replacements (including the primary `PUT`), deletes and assignment changes. Clients refetch businesses. No new topic.
- Worker clock-in, clock-out and geofence events stay pass-through. Main stores the geofence check, with the zone used, for WARN, accepted BLOCK, ALLOW with a location, and automatic clocking. The request bodies do not change.

### Deployment

- Main API 0.0.131 before this BFF. `location` stays non-null so the current mapper keeps working. The new profile read must not be called against an older Main API.

### Rollback

- Revert this spec. No data migration. A client that already calls the new paths receives 404 from an older BFF. Clients that ignore unknown properties keep working.

## 0.0.125 (proposal, pending approval)

Spec only. Depends on Main API 0.0.130 (proposal). No repository tag is created by this change. `info.version` stays `0.0.116`, the same as the other unpublished proposals. Partial update of the authenticated user's display name and phone (FLO-20).

### Added

- `updateCurrentUserProfile` (`PATCH /api/v1/me/profile`, tag User). Pass-through of Main `updateCurrentUserProfile`. Authenticated session only: no business permission. Body `UpdateCurrentUserProfileRequestDTO`: `name` and `phone` are optional, `minProperties` is 1 and `additionalProperties` is false. A property that is absent is left unchanged. `name` is `users.name` (the full name managers see), not the Clerk username, not nullable and not unique. The server trims leading and trailing whitespace and requires 2 to 80 characters after that trim (`minLength` 2, `maxLength` 80 on the value as sent). `phone` keeps the E.164 pattern `^\+[1-9][0-9]{6,14}$`; `phone: null` clears it. If any sent field is invalid, nothing is saved. `name` is checked first: 400 1174 (`INVALID_USER_NAME`, `name is invalid`) or 400 1161 (`INVALID_PHONE_NUMBER`). A body with no properties, an unknown property, or a value of the wrong JSON type is 400 with no functional code. `200` is `UserProfileResponseDTO` with `Cache-Control: no-store`, the same response as `updateCurrentUserPhone`. 401 as on the other `me` operations. This operation does not change the Clerk username.

### Changed

- `updateCurrentUserPhone` (`PUT /api/v1/me/phone`) is deprecated. The path, body and responses stay for installed apps. Callers use `PATCH /api/v1/me/profile`.

### Deployment

- Main API 0.0.130 before this BFF route. The deprecated PUT stays until installed apps no longer call it.

### Rollback

- Revert this spec. No data migration. A client that already calls the PATCH receives 404 from an older BFF. The PUT remains available on the previous spec.

## 0.0.124 (proposal, pending approval)

Spec only. No Main API change. No repository tag is created by this change. Optional additive fields on `getWorkerBusinesses`; backward compatible with installed apps.

### Added

- Optional `contractStatus` and `contractStartDate` on `WorkerBusinessResponseDTO`, returned by `getWorkerBusinesses` (`GET /api/v1/worker/businesses`). Neither field is in `required`. A response that omits them stays valid, and installed apps that ignore unknown properties keep working.
- `contractStatus`: nullable enum `ACTIVE`, `UPCOMING`, `NONE` (null is a separate type, same nullable-enum convention as the rest of the spec). Populated only for `EMPLOYEE` memberships; null for `OWNER`, or when contract data could not be loaded. `ACTIVE`: a contract is in force today. `UPCOMING`: no contract in force, but one starts in the future. `NONE`: no current or future contract (only past, or none).
- `contractStartDate`: `type: [string, "null"]`, `format: date`. `ACTIVE`: `startDate` of the contract in force. `UPCOMING`: the earliest future `startDate`. `NONE` or `OWNER`: null.
- Today is the current date in the business IANA time zone (`zone`). `startDate` and `endDate` are inclusive: access (permissions) opens at 00:00 on the `startDate` day in the business zone and continues through the `endDate` day. An `EMPLOYEE` with `contractStatus` `UPCOMING` or `NONE` receives `permissions` `[]`. The Main API responds `403` with code `1104` `EMPLOYEE_WITHOUT_ACTIVE_CONTRACT` on business endpoints.

### Deployment

- Spec only. No Main API change and no BFF implementation in this change. The fields are additive and optional, so the change is backward compatible: current app builds do not need a release, and an older BFF that omits the fields remains valid against this contract.
- The BFF may start sending the fields when it can load contract data. Clients that do not read them need no change.

### Rollback

- Revert this spec. No data migration. A BFF that already sends the two fields stays compatible with clients that ignore unknown properties.

## 0.0.123 (proposal, pending approval)

Spec only. No new paths. Depends on Main API 0.0.129 (proposal). No repository tag is created by this change (planned tag: `v1.0.41`). Corrects the closed-day rule: a date without configuration is no longer reported as closed, in Asistencia and in the worker's own views.

### Changed

- `closed` on `AttendanceHoursDayDTO` (`days[]` of `getAttendanceHours`), `AttendanceDayDTO` (`getAttendanceDay`) and `AttendanceWeekDayDTO` (`days[]` of `getAttendanceWeek`) keeps type `boolean` and name. `true` only for a configured closed date (date exception, otherwise recurring schedule, with no opening intervals). `false` means "not identified as closed": the date has opening intervals, or no configuration covers it (Main `getPlanningGenerationInput` `source: NONE`). It does not mean open.
- `closed` on `WorkerTeamScheduleDayDTO` (`getWorkerTeamSchedule`), `WorkerWeekDayDTO` (week) and `WorkerDayHistoryResponseDTO` (day history) follows the same rule, using Main `TeamScheduleDayDTO.source` (Main 0.0.129). Type and name unchanged.
- Consumers: no type change, so clients that read `closed === true` keep working and no client must accept `null`. The only behavior change is that dates with no configuration stop showing as closed. Hours, clock-ins and worklogs are not affected: `closed` is a flag only.

### Deployment

- Order: contract merged and tagged; then Main implementation (sends `source`); then BFF (uses `source`). The app needs no change. `open` is unchanged for every day.
- Rollback: reverting the BFF restores the previous closed rule for dates with no configuration.

## 0.0.122 (proposal, pending approval)

Spec only. Depends on Main API 0.0.128 (proposal). No repository tag is created by this change (planned tag: `v1.0.40`).

### Added

- `deleteManagerDraftPlanning` (`DELETE /api/v1/manager/businesses/{businessId}/schedule/{planningId}`, tag Manager): forwards to Main `deleteDraftPlanning`; `204` without body, `401`, `403` `1020`, `404` `1046`, `409` `1173`. Same rules as the Main API operation; a deleted week has no entry in the `weeks[]` of `requestPlanGeneration`'s job (forwarded unchanged). The app shows the action only for a DRAFT and to who has `SCHEDULE_MANAGE`, with an irreversible confirmation; the API enforces the status and the permission.

## 0.0.121 (proposal, pending approval)

Spec only. Depends on Main API 0.0.127 (proposal). No repository tag is created by this change (planned tag: `v1.0.39`). Reuses the version 2 preview and confirmation paths with the new rule; version 1 stays withdrawn.

### Changed

- `previewManagerWorkerContractAmendmentV2` marks `JOB_ROLE_CHANGES` in the DRAFT planning of the current week and in every later week, DRAFT or PUBLISHED, and `PRESERVED` for a PUBLISHED current week; the preview always adds the rule marker (a `plannings` entry with `planningId` 0 and the epoch day of the current local Monday) to `expectedState`. `applyManagerWorkerContractAmendmentV2` sends the state back unchanged; a state without it or from another local week is rejected with 1167 and no effects. No new field. Open shift-change requests are invalidated only when they reference a shift whose job role changed.
- Deployment: same order and rollback conditions as Main API 0.0.127.

## 0.0.120 (proposal, pending approval)

Spec only. Depends on Main API 0.0.126 (proposal). No repository tag is created by this change (planned tag: `v1.0.38`).

### Added

- `previewManagerWorkerContractAmendmentV2` (`POST /api/v2/manager/businesses/{businessId}/workers/{userId}/contracts/{contractId}/amendment-preview`) and `applyManagerWorkerContractAmendmentV2` (`POST /api/v2/manager/businesses/{businessId}/workers/{userId}/contracts/{contractId}/amendments`): the preview and confirmation of the rule of `v1.0.37` (every DRAFT planning from the effective date). The apply forwards to Main `applyContractAmendmentV2` with no fallback. A BFF that predates these paths answers 404 and writes nothing.

### Changed

- `previewManagerWorkerContractAmendment` is deprecated (rule of `v1.0.36`, current week only) and its result cannot be confirmed. `applyManagerWorkerContractAmendment` is deprecated and withdrawn: it writes nothing and always rejects with 410 and 1172 (not 1167, which a client can resolve by recalculating); its 2xx is historic and never returned. Shapes unchanged.

### Deployment conditions

- Same order and rollback as Main API 0.0.126. Do not roll the BFF below the first build that withdraws the v1 apply: older builds forward to Main `.../amendments`. A client must never fall back to v1 when a v2 path answers 404. Availability of confirmations in v1 clients ends with the withdrawal; a v1 client must be updated to v2 to continue.

## 0.0.119 (proposal, pending approval)

Spec only. Depends on Main API 0.0.125 (proposal). No repository tag is created by this change (planned tag: `v1.0.37`). Revises the scope released in `v1.0.36`.

### Changed

- Semantics only, no schema change: `previewManagerWorkerContractAmendment` marks `JOB_ROLE_CHANGES` for this worker's shifts from the effective date in every DRAFT planning (current and later weeks), also when the current week is published, and `PRESERVED` for every PUBLISHED shift. Apply updates the same set. The preview already reads all plannings from the effective date, so no new read or permission is needed (still CONTRACTS_MANAGE and SCHEDULE_VIEW).
- `newTermsPlanningFrom` is unchanged and documented: it only informs when the new terms count when planning (the later of the effective date and the start of the week after the current one when the current week is published with affected shifts, otherwise the effective date); it does not change the contract effective date nor the date used to select DRAFT shifts. The preview marks the compared subset vs the written subset (`JOB_ROLE_CHANGES`) explicitly.

## 0.0.118 (proposal, pending approval)

Spec only. Depends on Main API 0.0.124 (proposal). This change does not create a repository tag. It revises the proposal of `v1.0.35`, which was never implemented or integrated.

### Added

- `previewManagerWorkerContractAmendment` (`POST /api/v1/manager/businesses/{businessId}/workers/{userId}/contracts/{contractId}/amendment-preview`): read-only preview composed from existing Main API reads. It applies the same effective-date and no-change checks as the apply operation (1169, 1170, 1171). Returns the current contract, the proposed terms, the plannings and shifts of the worker from the effective date with `impact` (`JOB_ROLE_CHANGES` for the DRAFT current week, `PRESERVED` for every published shift, current or later weeks), `hoursSummary` (planned hours per week against the new contract hours, never trimmed), `correctsFromFirstDay`, `newTermsPlanningFrom` and `expectedState`. `CONTRACTS_MANAGE` and `SCHEDULE_VIEW` in the same active business; if either is missing the preview is denied with 403 and 1020. Apply only needs `CONTRACTS_MANAGE`.
- `applyManagerWorkerContractAmendment` (`POST /api/v1/manager/businesses/{businessId}/workers/{userId}/contracts/{contractId}/amendments`): forwards to Main `applyContractAmendment`. 1167 with no effects if the expected state changed since the preview. Result: `closedContract` (nullable), `newContract`, `updatedShiftCount`.
- No per-shift decisions: `shiftDecisions`, `KEEP_AND_NOTIFY`, `UNASSIGN`, `decisionRequired`, `allowedActions`, `appliedShiftCount` and code 1168 are gone from the BFF contract. 1057 is no longer returned by these operations.

## 0.0.117

Spec only. No BFF implementation in this change. Depends on Main API 0.0.123. This change does not create a repository tag.

### Added

- Optional `scope` query parameter on `searchBusinessMembers` (`GET /api/v1/businesses/{businessId}/members/search`), forwarded unchanged to Main `getBusinessUsersV2` as `scope`. Enum `TEAM`; omitted keeps the current behaviour. Only Equipo sends it.

## 0.0.116

Spec only. No BFF implementation in this change. Depends on Main 0.0.122. Next repository tag: `v1.0.33` (after `v1.0.32`); this change does not create it.

### Added

- Device-credential clock-out and break commands, forwarded to Main without bearer authentication. Clock-out applies BLOCK/WARN; breaks have no geofence check.
- Bearer-authenticated iOS Live Activity push-to-start and per-worklog update token replacement/deletion and device-wide logout cleanup, forwarded to Main. Android reuses existing FCM token registration.
- `LiveClockState` and platform push envelopes, with net worked seconds and epoch-second instants; see `docs/live-clock-push.md`.

### Changed

- The geofence device credential also authorizes the three own-worklog device commands; the BFF must never log the credential or its value.

## 0.0.115

Spec only. No BFF implementation in this change. Depends on Main API 0.0.121. Next repository tag: `v1.0.32` (after `v1.0.31`). This change does not create the tag.

Owner reports: custom date range export, entry B (a button in the header) of the Frontend Architect's sketch (Sergio cards t143s683 and t144s692, 2026-11-14).

### Added

- `getManagerHoursRange` (`GET /api/v1/manager/businesses/{businessId}/hours/range?from&to&userIds`). Forwards Main `getBusinessWorkedHoursRange` and adds `report` `{pdfAvailable (days <= 366), csvAvailable (days <= 1461)}`. `REPORTS_EXPORT`. Rate limit shared with `getManagerHoursMonths` and `getManagerHoursPeople` (20/min, 200/h per user and business). Errors 1006, 1020, 1025, 1101, 1104, 1111, 1165, 1166 and 429.

### Changed

- `exportManagerWorkedHoursReportPdf`: used with `periodType=RANGE` by the custom range export; forwards 1164, 1165 and 1166 from the Main API. The BFF waits up to 60 seconds (read timeout) for the Main API file on this operation only. People who joined after the period are left out of the whole-business file. The rate limit is unchanged (6/min, 30/h, PDF and CSV together).
- CSV: new last column `Baja` (see `WorkedHoursReportTypeDTO`).
- Order: Main API 0.0.121 before the BFF; BFF before the app. The app must not call `hours/range` against an older BFF.

## 0.0.114

Spec only. No BFF implementation in this change. Depends on Main API 0.0.120. `info.version` stays 0.0.114 because that version is not published. Next repository tag: `v1.0.31` (after `v1.0.30`). This change does not create the tag. The published solver contract is unchanged.

Worker profile for the mobile app (Sergio S1–S7 and the Frontend Architect, 2026-11-13). `personalData` is a nested block. `PUT /me/phone` uses E.164. `avatarUrl` is on every DTO that shows a person, including the people of `getWorkerTeamSchedule`. `getAttendanceMonth` has no `avatarUrl`. There is no realtime topic.

### Added

- `updateCurrentUserPhone` (`PUT /api/v1/me/phone`). Pass-through of Main `updateCurrentUserPhone`. Body `{phone}` required and nullable, pattern `^\+[1-9][0-9]{6,14}$`. Null clears the phone. 400 1161. `200` is `UserProfileResponseDTO` with `Cache-Control: no-store`.
- `getWorkerProfile` (`GET /api/v1/worker/businesses/{businessId}/profile`). Active membership only. No contract check and no 403 1104. `jobRole` is null only when there is no contract in force. `WorkerProfileDTO`: `userId`, `name`, `email`, nullable `phone` (stored value, no E.164 pattern), nullable `avatarUrl`, `businessId`, `businessName`, nullable `jobRole` `{id, name}`, nullable `identityDocument`. The number is complete; the app masks it. Own data, so `PERSONAL_DATA_VIEW` is not required. Composed from `getCurrentUser` (name, email, avatarUrl), `getCurrentUserPersonalData` (phone and identity document) and the contract in force in Main `getCurrentUserContracts` (`jobRole.id` is `jobRoleId`, `jobRole.name` is `jobRoleName`). The worker uploads or removes their own photo with the Clerk SDK (`user.setProfileImage`), not through the BFF. `avatarUrl` changes asynchronously when the webhook arrives. There is no operation to force that refresh. `Cache-Control: no-store`.
- `replaceManagerWorkerIdentityDocument` and `deleteManagerWorkerIdentityDocument` (`PUT` and `DELETE /api/v1/manager/businesses/{businessId}/workers/{userId}/identity-document`). OWNER only. Pass-through of the Main identity-document operations. `PUT` returns `MemberPersonalDataDTO` with `Cache-Control: no-store`. Errors 400 1158 and 1159, 409 1160, 403 1020 and 1015, 404 1006 and 1126. `DELETE` is 204.
- `deleteManagerWorkerPhoto` (`DELETE /api/v1/manager/businesses/{businessId}/workers/{userId}/photo`). OWNER only. Pass-through of Main `deleteBusinessUserAvatar`. The photo is deleted in Clerk for every business of that user. After the 204, the next read returns `avatarUrl: null`. 502 1162 forwards `Retry-After` when Main sends it. The BFF does not hold `CLERK_SECRET_KEY`. The worker's own photo uses the Clerk SDK (`user.setProfileImage`), not this operation, and there is no operation to force the webhook refresh.
- `receiveClerkWebhook` (`POST /api/v1/webhooks/clerk`, `x-internal: true`). The mobile app does not call it. Only Clerk does. Public (`security: []`). Forwards the raw body and `svix-id`, `svix-timestamp` and `svix-signature` to Main and returns that status. A body larger than 256 KiB is 413 and is not forwarded. Invalid signature is 401 1163. The BFF does not verify the signature and has no Clerk secret.
- `PERSONAL_DATA_VIEW` in the BFF `BusinessPermission` enum, with the same implication (`TEAM_VIEW`) as Main. It is not added to existing access roles.
- `MemberProfileDTO.personalData` (`MemberPersonalDataDTO` or null, required). Null when the caller is not the OWNER, does not have `PERSONAL_DATA_VIEW` and is not the subject. Inside the object, `phone` and `identityDocument` are nullable. Email stays on `email`. `actions.canEditIdentityDocument` is true for the OWNER. `actions.canRemovePhoto` is true for the OWNER when `avatarUrl` is not null. The BFF calls `getCurrentUserPersonalData` for the subject and `getBusinessUserPersonalData` otherwise, and skips both when `personalData` is null. `Cache-Control: no-store`.
- `avatarUrl` (required, nullable) on `MemberSearchItemDTO`, `ManagerWorkerDTO`, `MemberProfileDTO`, `UserProfileResponseDTO`, `ManagerAttendanceTodayWorkerDTO`, `ManagerWorkingNowWorkerDTO`, `ManagerHomeAttentionRowDTO`, `AttendanceWorkerDTO`, `AttendanceHoursPersonDTO`, `AttendanceHoursRowDTO`, the people items of `AttendanceHoursDayDTO` and `AttendanceFilterOptionsDTO`, `AttendanceWeekPersonDTO`, `ManagerDayWorkerDTO`, `ManagerWeekDayWorkerDTO`, `ManagerHoursPersonDTO`, `ManagerWorkerPlanningDTO`, `WorkerTeamScheduleWorkerDTO`, `WeekCoverageMemberDTO`, `ShiftChangePersonDTO`, `ManagerAutoClockingUserSettingDTO` and `ManagerGeofencingUserSettingDTO`.
- Optional `identityDocument` on manager `InvitationRequestDTO`. The response does not include the document. `InvitationResponseDTO.hasIdentityDocument` is required and nullable: `true` or `false` only when the caller is the OWNER, and `null` for everyone else. A non-owner who sends a document receives 403 1020. The document is deleted as soon as the invitation expires.
- `registerUserFromInvitation` `phone` stays required: registration is when it is collected. It must be E.164 (400 1161). `maxLength` is 16. Existing stored phones are not rewritten here. Prefixing them with `+34` (Sergio S5) is a data migration and still needs an explicit order. Response phones do not enforce the E.164 pattern.

### Changed

- `getCurrentUserProfile`: required nullable `phone` (stored value, no E.164 pattern) and `avatarUrl`. `Cache-Control: no-store`. The worker changes their own photo with the Clerk SDK (`user.setProfileImage`). `avatarUrl` stays null until a Clerk webhook syncs it, asynchronously. There is no operation to force that refresh and no initial backfill.
- `getBusinessMemberProfile` requires `TEAM_VIEW`. The previous operation text that said owner-only is aligned with the permission table. `personalData` is the only new restriction.
- `managerCreateInvitation` requires `TEAM_INVITE`, and OWNER when `identityDocument` is present. Errors add 1158, 1159 and 1160.
- `removeBusinessMember` keeps the identity document. It stops counting for uniqueness.
- `getWorkerProfile`: `jobRole` comes from the contract in force in Main `getCurrentUserContracts` (`id` is `jobRoleId`, `name` is `jobRoleName`). It is null only when that business has no contract in force. Depends on Main `jobRoleName` in this same unpublished version.
- `getBusinessMemberProfile`: the caller's id for `isSelf` comes from Main `getCurrentUser.id`. The Clerk session `sub` is not a numeric Flowrapp user id and is not used. The operation no longer returns 401 1003. Stage 0 includes `getCurrentUser` (12 Main API calls). `1003` stays in the enum and must not be reused.

### Unchanged

- `getAttendanceMonth` and the `AttendanceMonth*` schemas. They do not show people and do not gain `avatarUrl`.
- Phone and the identity document are not added to search, attendance, the schedule, the home lists or reports. `avatarUrl` on those person DTOs is the photo only.
- Worked-hours PDF and CSV do not gain a document column. That is phase 2 and, when added, requires only `REPORTS_EXPORT`. Removed members keep the document.
- No `SyncTopic` is added. The app refreshes photos and personal data on the next read.

### Deployment

- Main API 0.0.120 before the BFF routes that read or write the phone, the document or the photo. `avatarUrl` may be null until each user is touched by a Clerk webhook. `getWorkerProfile` reads `jobRoleName` from Main `getCurrentUserContracts`, so that field must be in the same Main version.
- Current app builds drop `PERSONAL_DATA_VIEW` when an access role is edited. The app version that keeps that permission must be published before the permission is granted.
- Registration with a phone that has no prefix now returns 400 1161. The app build that normalizes the phone to `+34` must ship before, or together with, Main API 0.0.120.

## 0.0.113

Spec only. No BFF implementation in this change. Depends on Main API 0.0.119 (`getBusinessAttendanceIncidentDailyCounts`). Planned seconds of the owner attendance charts move to Main `getBusinessTeamSchedule` (the v1.0.28 semantics). Next repository tag: `v1.0.29` (after `v1.0.28`). This change does not create the tag. The published solver contract is unchanged.

Owner attendance charts (Sergio and the Frontend Architect, 2026-11-13). Requires `ATTENDANCE_VIEW` only (403 1020). Not `REPORTS_VIEW` or `TEAM_VIEW`. There is no legacy form: the product is not in production.

### Added

- `AttendanceHoursDTO.people` (`AttendanceHoursPersonDTO`), every field required: `userId`, `name` (roster, removed members included, the same source as `legend`), `jobRole` (current contract, or null, the same rule as `AttendanceHoursRowDTO.jobRole`), `removed`, `clockedSeconds` (CONFIRMED + APPROVED of the week, the same rule as `totals.clockedSeconds`), `pendingReviewSeconds` (PENDING_RECONCILIATION + PENDING_REVIEW, apart), `plannedSeconds` (nullable; null = the week is not published, 0 = published and this person has no shift), `unjustifiedIncidentCount` (int32, minimum 0, not nullable) and `needsReview` (`pendingReviewSeconds > 0` or `unjustifiedIncidentCount > 0`). Who is listed: every person of the filtered audience (`userIds`, `jobRoleId`) with confirmed or pending seconds in the week, a published shift, or an unjustified incident. Order: `needsReview` true first, then name, then userId. Name order is case- and accent-insensitive Spanish locale collation (`es`); ties break by `userId` ascending (`irene` before `Lucía`). There is no people list for the month.
- `unjustifiedIncidentCount` (int32, minimum 0, required, not nullable) on `AttendanceHoursDayDTO` (sum of that day for the filtered audience) and on `totals` (sum of the week). Same inbox anchor as Main: shift start for SHIFT or a MATCHED match, otherwise the business-local clock-in, in the business time zone. OPEN with justification null. A missing date is 0. Not nullable because ATTENDANCE implies SCHEDULING and `ATTENDANCE_VIEW` is only held when ATTENDANCE is available.
- `getAttendanceMonth` (`GET /api/v1/businesses/{businessId}/attendance/month?month=YYYY-MM`, optional `userIds`, optional `jobRoleId`). Same permission as the other attendance reads. `month` defaults to the current month in the business time zone; a value that is not `YYYY-MM` (month 01–12) is 400 1115 and the message stays `attendance week or date is invalid`. Omit `userIds` for the whole team. `200` is `AttendanceMonthDTO`: `month`, `from`, `to`, `today`, `totals` (`clockedSeconds`, `pendingReviewSeconds`, `plannedSeconds` nullable, `unjustifiedIncidentCount`, `unpublishedDayCount`), one `AttendanceMonthDayDTO` per date (no `closed`) and `weeks` for the ISO weeks that touch the month, clipped to it (`published`, seconds, nullable `plannedSeconds`). The BFF sums. `totals.plannedSeconds` sums the dates that are not null, and is null when no date of the month is published. An ISO week that crosses the month affects only its own dates. Errors: 400 1115 / 1111, 401, 403 1015 / 1020 / 1155, 404 1006, 429. `x-functional-errors`: `[1006, 1015, 1020, 1111, 1115]`.
- 429 on the attendance GET reads (`getAttendanceHours`, `getAttendanceDay`, `getAttendanceWeek`, `getAttendanceMonth`, `getAttendanceBadge`, `getAttendanceShiftDetail`, `getAttendanceMatchDetail`). No functional code. Body: `{"title":"Too Many Requests","status":429,"detail":"Too many requests. Retry later."}`. Limit: 120 per minute and 1200 per hour per authenticated user and business, one shared bucket for those reads. The limiter (bucket4j-spring-boot-starter, problem+json, response headers not hidden) sets `X-Rate-Limit-Retry-After-Seconds` (integer seconds) on 429 and `X-Rate-Limit-Remaining` on an allowed response. It does not set `Retry-After`. `Retry-After` stays only where Main sends it (429 1119, 503 1149). The BFF implementation PR must verify both limiter headers with an integration test. POST actions are unchanged, including the clock-in notice 429 1119.
- Required `plannedSeconds` (int64, nullable; null = unpublished week, 0 = published and no shift for that person that day) and `unjustifiedIncidentCount` (int32, minimum 0, not nullable) on `selectedDay.rows` (`AttendanceHoursRowDTO`) and on `days[].people`. `days[].people[].pendingReviewSeconds` is now required (int64, minimum 0).

### Changed

- Every `plannedSeconds` on the attendance GET reads comes from `getBusinessTeamSchedule` with the v1.0.28 semantics: sum of segments minus the break; a night shift counts entirely on its start day; PUBLISHED, or ARCHIVED that was previously published, counts as published. Null means that ISO week is not published (404 1046 after membership is known). 0 means published and there is no shift. The client must not interpolate nulls. The same shift has the same figure on Hours (totals, days, `days[].people`, `people`, `selectedDay.rows`), Today (`planned.plannedSeconds`) and Month. It is not `getDailyAttendance` `metrics.plannedSeconds` and not an overlap slice. On Hours the seven days and the total are still either all null or all numbers. Any other failure of team-schedules fails Hours and Month; the BFF does not substitute 0. On Today, 404 1046 does not fail the request and does not fall back to daily metrics. Up to 0.0.112 Hours read planned seconds from `getDailyAttendance` `metrics.plannedSeconds` and used `getPlannings` to tell null from 0. This is a semantic change with no legacy form.
- Hours Main API calls are stage 0 plus 9 (two reports, one `getDailyAttendance` of the selected day only, one `getBusinessTeamSchedule`, one `getBusinessAttendanceIncidentDailyCounts`, `getPlanningGenerationInput`, the roster, two job-role reads), at most 8 in flight. Today is stage 0 plus 6: the five calls already documented (daily view, planning input, roster, two job-role reads) plus one `getBusinessTeamSchedule` for planned seconds. No previous Today call is removed; `getDailyAttendance` still supplies the rows. Week has no `plannedSeconds` field, so it does not gain `getBusinessTeamSchedule`. Week stays stage 0 plus 10 (seven daily views, planning input, roster, active job roles).
- Attendance `userIds`: 1 to 50 distinct ids (`uniqueItems`, `minItems: 1`). Omit the parameter for the whole filtered audience. An empty value (`userIds=`), duplicates, or more than 50 return 400 1111, the same as Main. Setting `minItems` on the shared parameter is an accepted break in `.oasdiff-err-ignore.md` (the 1111 message already said between 1 and 50; the product is not in production).
- Attendance GET descriptions that said «OWNER only» / «not the OWNER (1020)» now say «requires ATTENDANCE_VIEW (1020)». The 1020 example is `user lacks permission ATTENDANCE_VIEW in business`. POST review actions are not reworded: they require `ATTENDANCE_MANAGE`, and the permission table stays authoritative.

### Unchanged

- `getManagerMonthHistory` and the other manager history reads (`WORKLOGS_VIEW`). Worker week and month history from BFF 0.0.112, including nullable `plannedSeconds` and `unjustifiedIncidentCount` when a feature is off. Those screens null a 403 1155; these owner charts do not.

### Deployment

- Main 0.0.119 before the BFF that fills `people`, the incident counts and the month screen. A 404 1046 from team-schedules nulls planned seconds for that ISO week. Any other failure of the documented Main calls fails the request.

## 0.0.112

Spec only. No BFF implementation in this change. Depends on Main API 0.0.118 (`getCurrentUserAttendanceIncidentDailyCounts`). Planned seconds use the existing Main `getBusinessTeamSchedule`; Main does not change them. Next repository tag: `v1.0.28` (after `v1.0.27`). This change does not create the tag. The published solver contract is unchanged.

Month tab of the worker history: an accumulated line of confirmed hours against accumulated planned hours, one bar per day, and an incident warning. The same day fields are on the week history. No legacy form: the new fields are required and are not optional or absent.

### Added

- Required, nullable `plannedSeconds` (`integer` `int64`) and `unjustifiedIncidentCount` (`integer` `int32`, minimum 0) on `WorkerMonthDayDTO` (`getWorkerMonthHistory`) and `WorkerWeekDayDTO` (`getWorkerWeekHistory`).
- `plannedSeconds`: seconds planned for the caller that business-local date from the PUBLISHED planning of that date's ISO week (team-schedules, caller only). A shift is the sum of its segments minus the break; the unpaid gap of a split shift is not included; a night shift counts entirely on its start day. `null` means no data (no published planning for that ISO week, or the business has no SCHEDULING feature). `0` means the week is published and that date has no shift. The client must not interpolate nulls. An ISO week that crosses the month affects only its own dates. PUBLISHED, or ARCHIVED that was previously published (what team-schedules returns), counts as published.
- `unjustifiedIncidentCount`: the caller's attendance incidents anchored on that business-local date that are still OPEN with no justification. Same definition as the worker inbox. Justified-but-still-OPEN and resolved incidents are not counted. `null` when the business has no ATTENDANCE feature; `0` when the feature is on and the date is absent from Main `getCurrentUserAttendanceIncidentDailyCounts`.

### Changed

- Descriptions of day `totalSeconds` and `pendingSeconds`: the semantics are unchanged (confirmed seconds, and pending review seconds shown apart). Pending seconds are not added to `plannedSeconds`.

### Deployment

- Main 0.0.118 before the BFF that fills these fields. A 403 1155 from team-schedules nulls `plannedSeconds`; a 403 1155 from daily-counts nulls `unjustifiedIncidentCount`. The history request still returns 200. Any other failure of those calls fails the history request; the BFF does not substitute 0.

## 0.0.111

Spec only. No BFF implementation in this change. Depends on Main API 0.0.117. Next repository tag: `v1.0.27` (after `v1.0.26`). This change does not create the tag. The published solver contract is unchanged.

Legacy in-house authentication is removed from the contract. `bearerAuth` describes Clerk session JWTs only.

### Removed

- `login`, `logout`, `refreshToken`, `forgotPassword`, `resetPassword`, `oauthGithub` and `oauthGoogle` (`POST /api/v1/auth/login`, `/logout`, `/token-refresh`, `/forgot-password`, `/reset-password`, `/oauth/github`, `/oauth/google`).
- `changeCurrentUserPassword` (`PUT /api/v1/me/password`).
- Schemas used only by those operations: `LoginRequestDTO`, `LogoutRequestDTO`, `TokenResponseDTO` (the login `200` body), `RefreshRequestDTO`, `ForgotPasswordRequestDTO`, `ResetPasswordRequestDTO`, `OAuthCredentialRequestDTO` and `PasswordChangeRequestDTO`.
- `password` on `RegisterUserFromInvitationRequestDTO`.

### Changed

- `registerUserFromInvitation` (`POST /api/v1/invitations/register`) keeps its path and operationId. Its tag is `Invitations`; the `Authentication` tag had no other operation.
- `bearerAuth` no longer accepts legacy Flowrapp-issued tokens.
- `deletePushToken` no longer points at `POST /api/v1/auth/logout`. It still only removes the push registration.

### Unchanged

- `registerUserFromInvitation` request, responses and errors, aside from the removed `password` property. `GET /api/v1/me`, geofence operations and `basicAuth` (Main only) are unchanged.

## 0.0.110

Spec only. No BFF implementation in this change. Depends on Main API 0.0.116. This is a draft increment of `info.version`, not a repository tag or release. The published solver contract is unchanged.

Decisions by Sergio on 2026-11-12 (t43s1), after the owner reports screen (0.0.109).

### Deprecated

- `requestBusinessWorkedHoursReport` (`POST /api/v1/businesses/{businessId}/reports/worked-hours`, email): `deprecated: true`. The owner reports screen uses the direct export instead (`getManagerHoursMonths` + `exportManagerWorkedHoursReportPdf`, PDF or CSV in the response body). Behaviour, rate limit and errors are unchanged; removal in a later version.

### Changed

- `getWorkerWorkedHoursReportPdf` («Mis horas»): the provisional PDF of the current month is named `registro-jornada-YYYY-MM-hasta-YYYY-MM-DD.pdf` (forwarded from Main `exportCurrentUserWorkedHoursReportPdf`), aligned with the manager export. A closed month keeps `registro-jornada-YYYY-MM.pdf`. Only the `Content-Disposition` filename changes.

## 0.0.109

Spec only. No BFF implementation in this change. Depends on Main API 0.0.115 (`getBusinessWorkedHoursMonths`, `getBusinessWorkedHoursPeople`, `type=CSV`). This is a draft increment of `info.version`, not a repository tag or release. The published solver contract is unchanged.

Owner reports screen, phase 1 without storage (Sergio t40s1, t31u, t42u). Every operation below requires `REPORTS_EXPORT` (`403` `1020`; `403` `1104` for an EMPLOYEE without a contract in force).

### Added

- `getManagerHoursMonths` (`GET /api/v1/manager/businesses/{businessId}/hours/months?userIds=…&before=YYYY-MM&limit=1..12`): forwards Main `getBusinessWorkedHoursMonths` and adds `report {available, provisional, effectiveTo}` per month, like `getWorkerHoursMonths`. Whole business without `userIds`; with `userIds` (repeatable, at most 50, current or former members) the sum over those people. `peopleCount` per month, `oldestMonth` (window of at most 48 months), `nextBefore` null at the end. Option B. Optional `archive`, reserved and not returned.
- `getManagerHoursPeople` (`GET /api/v1/manager/businesses/{businessId}/hours/people`): the selector roster with current and former members (`removedAt`), forwarded from Main `getBusinessWorkedHoursPeople`. No email. Needs `REPORTS_EXPORT`, not `TEAM_VIEW`.
- `type=CSV` on `exportManagerWorkedHoursReportPdf` (see `WorkedHoursReportTypeDTO`).
- 429 documented, one bucket per authenticated user and business each, no functional code (implementation in the BFF):
  - download `exportManagerWorkedHoursReportPdf` (PDF and CSV): 6 per minute, 30 per hour;
  - list `getManagerHoursMonths` + `getManagerHoursPeople`: 20 per minute, 200 per hour;
  - email `requestBusinessWorkedHoursReport`: 2 per minute, 10 per hour (the current `manager-export` values, no longer shared with the download).

### Changed

- `exportManagerWorkedHoursReportPdf`: `type` is `PDF` or `CSV`; `EXCEL` removed (never implemented; the app only sends `PDF`). Filename forwarded from Main: `registro-jornada-<period>-<scope>.<pdf|csv>` (`-hasta-YYYY-MM-DD` when provisional; `todo-el-negocio`, the person's slug or `<N>-personas`). `userIds` capped at 50 (`400` `1111`).
- `exportManagerWorkedHoursReportPdf` and `requestBusinessWorkedHoursReport`: «Only the business OWNER» removed from the descriptions; the permission table (`REPORTS_EXPORT`) rules.
- `requestBusinessWorkedHoursReport`: `type` is `PDF` only; the owner reports screen stops using it; the operation stays.

### Deployment

- Main 0.0.115 before the BFF; BFF before the app. The app must not call `hours/months`, `hours/people` or `type=CSV` against an older BFF.

## 0.0.108

Spec only. No BFF implementation in this change. No Main API change: Main `WorkLogResponseDTO.reviewStatus` is already required, and the BFF already maps it into `WorklogSession.reviewStatus`. This is a draft increment of `info.version`, not a repository tag or release. The published solver contract is unchanged. Depends on 0.0.107 (#79).

### Added

- Optional `reviewStatus` on `SessionDTO`, reusing `AttendanceReviewStatusDTO` (`CONFIRMED`, `PENDING_RECONCILIATION`, `PENDING_REVIEW`, `APPROVED`, `REJECTED`). It appears in every response with sessions:
  - manager day history;
  - worker clock view, worker day and week history;
  - clock-in, clock-out and `managerUpdateWorklog`.
- The app shows «Pendiente de revisar» for `PENDING_*` and «Rechazada» for `REJECTED`. Closed non-REJECTED sessions add up to `totalSeconds + pendingSeconds`.
- Open session: its current status (normally `CONFIRMED`); it counts in no total.
- Absent: older BFF or unknown value; the app shows no chip.

### Deployment

- BFF before the app. An app on an older BFF only shows no chips.

## 0.0.107

Spec only. No BFF implementation in this change. No Main API change: day totals come from the review status of the worklogs the BFF already reads. Week and month pending come from `getBusinessReports` with `reviewStatus`, which already exists. This is a draft increment of `info.version`, not a repository tag or release. The published solver contract is unchanged.

Option B (Sergio, t19s1) in the manager history: the three history views follow one rule. The total is CONFIRMED + APPROVED, pending is shown apart («+X h pendientes») and REJECTED counts in neither.

### Changed

- `history/day` (`getManagerDayHistory`): `totalSeconds` of the day and of each worker counts only closed CONFIRMED + APPROVED worklogs. Up to 0.0.106 it summed every closed session, pending and REJECTED included.
  - No schema change: only the value and the descriptions.
  - `workers`, `totalWorkers` and the sessions are unchanged.

### Added

- Optional `pendingSeconds`, closed PENDING_REVIEW + PENDING_RECONCILIATION worklogs net of effective breaks, outside `totalSeconds`, on:
  - `ManagerDayHistoryResponseDTO` and `ManagerDayWorkerDTO`;
  - `ManagerWeekHistoryResponseDTO`, `ManagerWeekDayDTO` and `ManagerWeekDayWorkerDTO`;
  - `ManagerMonthHistoryResponseDTO` and `ManagerMonthDayDTO`.
- Absent `pendingSeconds` means the pending read failed or an older BFF; the app shows nothing.
- Week `days[].workers` and month `days` also list workers and days with only pending time, with `totalSeconds: 0`.

### Unchanged

- Week and month `totalSeconds`: they were already CONFIRMED + APPROVED (Main `getBusinessReports` without `reviewStatus` reads the materialized reports).

### Deployment

- BFF before the app: an app that shows «+X h pendientes» next to a 0.0.106 day total would count pending time twice.

## 0.0.106

Spec only. No BFF implementation in this change. No Main API change: the BFF already reads `getBusinessReports` once without `reviewStatus` (CONFIRMED + APPROVED) and once with the pending statuses. This is a draft increment of `info.version`, not a repository tag or release. The published solver contract is unchanged.

Decision of Sergio, 2026-11-11 (t19s1): option B also applies to the owner views, the member profile and Attendance. They show the confirmed total (CONFIRMED + APPROVED only) and «+X h pendientes de revisar» apart.

### Changed

- Member profile `week.workedSeconds` (`MemberWeekHoursDTO`) counts only CONFIRMED + APPROVED. `remainingPlannedSeconds` keeps its value: it also subtracts the pending time.
- Attendance «Horas» (`getAttendanceHours`): every `clockedSeconds` (`totals`, `days[]`, `days[].people[]`, `selectedDay`, `selectedDay.rows[]`) counts only CONFIRMED + APPROVED. `pendingReviewSeconds` keeps its value but is no longer included. `averageSecondsPerPerson` follows `clockedSeconds`. `totals.reportableSeconds` is now equal to `totals.clockedSeconds`.
  - The legend and `days[].people[]` also list people with only pending time.
- Manager Home `teamHours.clockedSeconds` follows `totals.clockedSeconds` of attendance/hours, so it is confirmed only.
- No schema change in these fields: only the value and the descriptions.

### Added

- Optional `pendingSeconds` on `MemberWeekHoursDTO`. Absent means the pending read failed or an older BFF; the app shows nothing.
- Optional `pendingReviewSeconds` on each `days[].people[]` item of attendance/hours.
- Optional `teamHours.pendingReviewSeconds` on the Manager Home (OWNER).

### Unchanged

- Attendance rows and sessions: each attendance's `clocked.workedSeconds`, review status, chips, incidents and the detail actions (accept, correct, reject). Attendance Day and Week have no aggregated hour total, only counters.
- Manager history (`history/day`, `history/week`, `history/month`), legacy `teamHours.totalSeconds` and `teamHours.days`, and `workingNow.workers[].totalSeconds`. They are out of this decision (see the PR).

### Deployment

- BFF before the app. An app that shows «+X h pendientes de revisar» next to a 0.0.105 total would count pending time twice. An older app on BFF 0.0.106 only sees the clocked figures and bars drop by the pending time; Attendance already shows pending as a separate figure. The app copy changes in its own PR.

## 0.0.105

Spec only. No BFF implementation in this change. No Main API change: it uses `getUserReports` with `reviewStatus`, available since Main API 0.0.113. This is a draft increment of `info.version`, not a repository tag or release. The published solver contract is unchanged.

Decision of Sergio, 2026-11-11 23:41 (option B): every worker total counts only `CONFIRMED` and `APPROVED`, like the worked-hours PDF and «Mis horas»; pending worklogs are shown apart («+X h pendientes de revisar»). This partly reverts 0.0.103 (BFF #66).

### Changed

- `totalSeconds` of day history, week history (total and each day) and month history (total and each day), and clock-view `totalSecondsWeek` and `totalSecondsMonth`, count only closed `CONFIRMED`/`APPROVED` worklogs. No schema change: only the value and the descriptions.
- `pendingSeconds` (day, week total, week days, month total) keeps its value but is no longer included in the total. `0` means nothing pending; absent still means the pending read failed or an older BFF, and the app shows nothing.

### Added

- Optional `pendingSeconds` on each month-history day (`WorkerMonthDayDTO`).
- Optional `pendingSecondsWeek` and `pendingSecondsMonth` on the clock view, same meaning and absence rule.

### Deployment

- BFF before the app: an app that shows «+X h» next to a 0.0.103/0.0.104 total would add pending time twice.

## 0.0.104

Spec only. No BFF implementation in this change. Requires Main API contract 0.0.114. This is a draft increment of `info.version`, not a repository tag or release. The published solver contract is unchanged.

### Added

- «Mis horas» (worker), approved by Sergio on 2026-11-11. Always the caller's own data (no user parameter). Current or past membership of the business, no contract check, no `REPORTS_EXPORT`, no business feature (every plan); never a member `403` `1015`. The BFF forwards the Main API check and does not pre-check with `getWorkerBusinesses`.
  - `getWorkerHoursMonths` (`GET /api/v1/worker/businesses/{businessId}/hours/months?before=YYYY-MM&limit=1..12`, default 12). Forwards Main `getCurrentUserWorkedHoursMonths` (12 most recent months, current first) and adds `report {available, provisional, effectiveTo}` to each month. `confirmedSeconds` (`CONFIRMED`/`APPROVED`) equals the month total of the PDF; `pendingSeconds` (`PENDING_REVIEW`/`PENDING_RECONCILIATION`) is apart, required, and the request fails instead of omitting it.
  - `getWorkerWorkedHoursReportPdf` (`GET /api/v1/worker/businesses/{businessId}/worked-hours-report?month=YYYY-MM`). Forwards Main `exportCurrentUserWorkedHoursReportPdf`: synchronous `application/pdf`, `Content-Disposition: attachment; filename="registro-jornada-YYYY-MM.pdf"`, `Content-Length`. Month outside the 12-month window or in the future: `400` `1025`. Rate limit 6 per minute and 30 per hour per authenticated worker, all businesses together: `429` (no functional code).
- Manager preview of a member's monthly PDF keeps using `exportManagerWorkedHoursReportPdf` (`periodType=MONTH`, `userIds`, `REPORTS_EXPORT`).

### Unchanged

- Worker history (`history/day`, `history/week`, `history/month`) and clock-view totals keep the 0.0.103 meaning in this version; changing them is a separate contract.

## 0.0.103

Spec only. No BFF implementation in this change. Requires Main API contract 0.0.113. This is a draft increment of `info.version`, not a repository tag or release. The published solver contract is unchanged.

### Added

- Optional `pendingSeconds` (`integer`, `int64`, minimum 0, not required) on the worker day-history total, the week-history total, each week-history day, and the month-history total. It is the seconds of closed worklogs in `PENDING_RECONCILIATION` or `PENDING_REVIEW`, already included in `totalSeconds`. Absent means the client shows nothing.

### Changed

- Descriptions of worker `totalSeconds` on day history, week history (total and each day) and month history (total and each day), and of clock-view `totalSecondsWeek` and `totalSecondsMonth`. They count closed worklogs in `CONFIRMED`, `APPROVED`, `PENDING_RECONCILIATION` and `PENDING_REVIEW`, and exclude `REJECTED` worklogs and open sessions. The clock view does not add `pendingSeconds`.

## 0.0.102

Spec only. No BFF implementation in this change. Requires Main API contract 0.0.112. This is a draft increment of `info.version`, not a repository tag or release. The published solver contract is unchanged.

### Fixed

- Removed `minItems` from the manager request `segments` arrays that match the Main API fix in 0.0.112. `maxItems` stays 2. Omit the property, or send an empty array, for a normal shift; one or two elements is a split shift. The domain validates 1–2 segments only when the list is not empty.
  - `ManagerDailyShiftRequestDTO.segments`, used by `replaceManagerRecurringSchedule` (`PUT /api/v1/manager/businesses/{businessId}/schedule/recurring/{scheduleId}`) and by schedule exceptions (`ManagerScheduleExceptionRequestDTO`).
  - `ManagerScheduledShiftRequestDTO.segments`, used by `replaceManagerPlanningScheduledShifts`.
  - `ShiftChangeProposalWindowDTO.segments`, used by `CreateScheduleChangeRequestDTO.before` and `after`.
- Catalog `ManagerShiftCreateRequestDTO.defaultSegments` and `ManagerShiftUpdateRequestDTO.defaultSegments` are unchanged. On create, `[]` stays rejected. On update, omit keeps the stored value and `[]` clears the split default.

## 0.0.101

Spec only. No BFF implementation in this change. Requires Main API contract 0.0.111. This is a draft increment of `info.version`, not a repository tag or release. The published solver contract is unchanged.

### Added

- Catalog Shift `defaultSegments`, forwarded from Main API 0.0.111, on `ManagerShiftCreateRequestDTO` (optional; 1–2 `ShiftSegmentDTO`; omit for a normal shift), `ManagerShiftUpdateRequestDTO` (optional; `minItems: 0`; omit keeps the stored value; `[]` clears the split default; `null` is not allowed) and `ManagerShiftResponseDTO` (omitted for a normal shift, same presence rule as planning `segments`; present for a split default). `defaultStartAt` and `defaultEndAt` stay the envelope. Segments reuse the BFF `ShiftSegmentDTO` (`HH:mm`). The envelope keeps its existing pattern (optional seconds); the match is at minute precision. Same validation as Main: ordered, non-overlapping, gap of at least one minute, planning midnight rule, `defaultBreakMinutes` strictly less than the net duration, otherwise Main `400` `1060` `INVALID_SHIFT`. Client preload only: the server does not copy `defaultSegments` when an occurrence, recurring template or requirement is created from a `shiftId` without `segments`, and catalog edits do not propagate to existing occurrences, templates, requirements or assignments.

### Changed

- Descriptions that said the shift catalog has no default segments (`ShiftSegmentDTO`, `ManagerShiftCreateRequestDTO`, `ManagerShiftUpdateRequestDTO`, `ManagerShiftResponseDTO`).

## Unreleased

### Fixed

- Examples only; no schema change and no version bump. `getAttendanceDay` shows `Partido` as a split shift (`09:00–14:00` and `17:00–21:00`, envelope `09:00–21:00`, `plannedSeconds`/`durationSeconds`/`netSeconds` 30600). The worker team-schedule `Night service` example includes `durationSeconds` and `netSeconds` (12600).

## 0.0.100

Spec only. No BFF implementation in this change. Requires Main API contract 0.0.110. Next repository tag: `v1.0.15` (after `v1.0.14`). This change does not create the tag.

### Added

- Split shift, forwarded from the Main API. Optional `segments` (1–2) on recurring template shifts, planning requirements, coverage shifts, planning assignments, draft replace requests, the worker team schedule, attendance planned and detail, the member «Hoy» row, candidate shifts, and shift-change snapshots and proposal windows. `ShiftSegmentDTO` is local `HH:mm`; `ScheduledShiftSegmentDTO` is offset-aware instants. Envelope `startTime`/`endTime` or `startAt`/`endAt` stays required. The shift catalog has no default segments. Omit `segments` for a normal shift.
- Read-only `durationSeconds` and `netSeconds` on `WorkerTeamScheduleShiftDTO`, `AttendancePlannedDTO`, the attendance detail `planned` object, `ManagerPlanningAssignmentDTO` (`netSeconds` next to the existing `durationSeconds`), `WeekCoverageShiftDTO` (`durationSeconds` next to the existing `netSeconds`) and `MemberTodayRowDTO`. They equal the Main API net: sum of segment durations minus `breakMinutes`. The unpaid gap is not included.
- `notifyAttendanceShiftClockIn` accepts optional `{ segmentIndex }` and returns `segmentIndex` and `segmentStartAt` on the notice and on `clockInNotice`. The reminder is per segment. Home keeps one attention row per shift; the segment to remind is `clockInNotice.segmentIndex`.

### Changed

- `scheduledNow` is true only while `asOf` falls inside a planned segment. During the gap the shift is not scheduled now. `upcoming` counts the shift once, including while the later segment has not started. Attendance day and home keep one row and one count per shift.
- `durationSeconds`, `netSeconds` and `plannedSeconds` use the segment sum. Coverage `requiredSeconds` uses the same net. Draft replace rejects another shift of the same person inside the reserved gap (`400` `1047`). Shift-change `SHIFT_OVERLAP` uses the envelope.
- `AttendanceClockedDTO.segments`, attendance detail `timeline.segments` and `AttendanceSegmentDTO` stay clocked worklogs. Planned intervals are `planned.segments`.
- Automatic clock-in matches a dwell to a segment (a dwell in the gap does not clock in). This version does not auto-close a worklog when a segment ends.

## 0.0.99

Spec only. No BFF implementation in this change. Requires Main API contract 0.0.109. This is a draft increment of `info.version`, not a repository tag.

### Added

- `failureCode` and `failedAt` (both nullable, not required) on `PlanningGenerationDTO`, `PlanningGenerationWeekDTO` and `ManagerPlanningResponseDTO`, forwarded from the Main API. `failureCode` is an open string (`PlanningFailureCodeDTO`, `x-extensible-enum`, not a closed `enum`) with known values `SOLVER_REJECTED`, `SOLVER_UNAVAILABLE`, `SOLVER_FAILED` and `INTERNAL`; clients must tolerate unknown values. It is only meaningful when status is `FAILED`. `failedAt` uses the same `date-time` format as `createdAt`.
- `WeekCoveragePlanningDTO.failureCode` only (nullable, not required). Coverage does not include `failureReason` or `failedAt`.

### Changed

- `failureReason` `maxLength` increased from 500 to 1000 on the generation job, its weeks, and the manager planning detail. Diagnostic use only: not for display in the owner UI (the app shows copy from `failureCode`).

## 0.0.92 (local spec draft; not a release or repository tag)

Description-only update for backend change `correction-accepts-remaining`: management corrections synchronously reconcile incidents, and refreshed attendance detail reflects the result. No paths, schemas, enums or operationIds changed.

## 0.0.91 (local spec draft; not a release or repository tag)

### Added

- `GET /api/v1/businesses/{businessId}/events` (`streamBusinessEvents`, tag `Realtime`): authenticated
  business members can receive `ready` and `sync` server-sent events to invalidate mobile data. Added
  `SyncReadyEvent`, `SyncEvent` and the forward-compatible `SyncTopic` schemas, plus the shared AMQP,
  delivery and FCM sync contract in `docs/realtime-sync.md`. The Main API spec is unchanged.

## 0.0.86 (local spec draft; not a release or repository tag)

Spec only. No BFF implementation is included. Requires Main API contract 0.0.97. Java/codegen was omitted by Sergio's direct decision (t37u: «No hace falta que valides nada con Java») and is not a phase-1 delivery gate. Runtime/concurrency/database and application/UI behavior remains unverified; persistence activation and release remain gated on compatible writer-lock adoption and an approved retention policy, as described in `docs/attendance-incident-groups.md`.

### Added

- Worker `GET /api/v1/worker/businesses/{businessId}/attendance-incident-groups`, `GET .../{groupId}` and `PUT .../{groupId}/justification`, mirroring the caller-scoped Main group contract and forwarding group filters, revision conflicts, lock timeout and `Retry-After: 1`. Any active membership role may access only their own attendance data.
- Retained the approved legacy `getWorkerAttendanceIncidents` list from source commit `92f0504`, limited to that operation and necessary DTOs/refs. The list preserves OPEN + justification IS NULL, default limit 20/range 1..50 and updatedAt DESC/id DESC. Source `92f0504` also had a standalone badge; it is not carried over, and its two counts are exposed only as group-page `summary`. No confirmation collection or response endpoint is included.
- New functional codes 1144–1149 are shared with Main; 1150 is a future history-writer protection requirement, not emitted by these endpoints.
- Bumped local OpenAPI version to 0.0.86. This is a draft increment, not a release or tag.
- Worker group-list pages now require `totalGroupsMatchingFilters` forwarded from Main and `WorkerAttendanceInboxSummaryDTO` as the global caller/business `summary`. The BFF forwards the single Main response without a separate count call or per-item count composition; Main's one-response transaction and failure semantics are documented, and pages remain independent live snapshots.
- Group-list examples include required counts and an empty filtered result with nonzero global summary; acceptance/runtime gates are updated in `docs/attendance-incident-groups.md`.

## 0.0.84

Spec only. No BFF implementation and no repository tag in this change. Main API unchanged (0.0.95): `getPlanningGenerationInput` already returns `openingIntervals` per date.

### Changed

- `getWeekCoverage` (`GET /api/v1/businesses/{businessId}/schedule/coverage`): whether a date is open now depends on its opening intervals, not on its shifts, as decided by Sergio (bug «No puedo abrir un día ya cerrado»). Same response shape; `open` is still a boolean and no field is added.
  - `days[].open`: true when the effective day has at least one opening interval (`openingIntervals` of Main `getPlanningGenerationInput`), with or without shifts; false = closed («Cerrado»). Before: true when the day had at least one shift.
  - `openDays`: dates with at least one opening interval. Before: dates with at least one shift.
  - `WeekCoverageDayReasonDTO` `CLOSED`: the effective day has no opening interval. Before: no shifts.
  - `WeekCoverageDayReasonDTO` `NO_DEMAND`: the day is open (has opening intervals) but no target above 0, which now includes an open day without shifts as well as an open day whose shifts have no target above 0.

## 0.0.83

Spec only. No BFF implementation and no repository tag in this change. Requires the Main API 0.0.95 contract.

### Added

- `POST /api/v1/manager/businesses/{businessId}/invitations/{invitationId}/resend` (`managerResendInvitation`, tag Manager, OWNER only): pass-through to Main API `resendBusinessInvitation`. Resends and reactivates an existing invitation whose stored status is `PENDING` (expired by date or not) or `EXPIRED`, without creating one: the Main API sets it back to `PENDING` and renews `expiresAt` to the resend moment plus seven days, preserving `id`, token, invitee, role, contract, `createdAt` and the remaining data (the token is not regenerated). The email is sent asynchronously: the Main API publishes again the existing invitation creation event through the outbox. No request body. `200` returns `InvitationResponseDTO` with status `PENDING` (same mapping as `managerCreateInvitation`). Functional errors forwarded unchanged: `404` `1006`, `404` `1005`, `403` `1020`, `403` `1013` (terminal status `ACCEPTED` or `DECLINED`), `429` `1141`. Each invitation can be resent at most once every 10 minutes (per invitation, recorded by the Main API; the creation email does not count, so the first resend is always accepted; exactly 10 minutes later a resend is accepted; of several simultaneous resends of the same invitation only one is accepted). A resend too soon returns `429` `1141` (`invitation was resent too recently`) with the `Retry-After` header forwarded unchanged; it does not change the invitation or publish the email. No new response fields.

## 0.0.82

Spec only. No BFF implementation and no repository tag in this change. Requires the Main API 0.0.94 contract. The BFF does not apply the partial unique index; that constraint is documented on the Main API and is not claimed as an applied migration.

### Added

- Pass-through of Main API 0.0.94 shift exchanges and schedule changes, on the same paths: `/api/v1/businesses/{businessId}/shift-exchange-requests` and `/api/v1/businesses/{businessId}/schedule-change-requests`, including detail, acceptance, approval, rejection and cancellation. The BFF forwards the status, the body and the functional errors unchanged. It does not compose a dashboard, does not filter in memory and does not decide transitions. Visibility, the open-request reservation, snapshots and the OWNER override stay rules of the Main API.
- Pass-through of the Solicitudes filters on those two lists: `direction=RECEIVED|SENT` for the worker tabs and `lifecycle=OPEN|TERMINAL` for the OWNER tabs. The BFF does not merge them and does not add a vacation type. Participant responses have no warnings. GET detail discriminates on `viewerRole`. A rejected row includes `rejection`. OWNER detail adds non-overridable `blockers`.

## Unreleased (documentation only)

- Clarified `ManagerHomeNextWeekDTO.gapCount`: it counts people still missing (sum per cell of
  `max(max(minimum, target) - assigned, 0)`), as decided by Sergio on 2026-11-06. It is not the
  Horario H5 `publishCoverageGaps` unit (one gap per under-covered cell). Documentation only:
  no schema, version or behavior change; the merged Home BFF implementation already counts people.
- Corrected the `clockInNotice` reference in the Home attention-row documentation to
  `AttendanceClockInNoticeStateDTO` (`lastNotice` + `blocker`). No contract change.

## 0.0.81

Next repository tag: `v0.0.104` (BFF API 0.0.81), after `v0.0.103`. Spec only; no BFF implementation in this change.

### Added

- Home admin v3.2 additive optional fields on `ManagerBusinessHomeDTO` (`GET /api/v1/manager/businesses?businessId=`, `getManagerBusinessDashboard`). Main API unchanged (0.0.93). Composition of existing Main reads only, bounded concurrency (`parZip`, `Semaphore(8)`), no team sweeps / N+1, no in-memory filters over complete team collections. OWNER vs MANAGER: blocks that need attendance/day, attendance/hours or planning/coverage are filled only for OWNER; for MANAGER omitted or null; never 403 for composing; no attendance data for MANAGER. Checklist remains front-only.
  - `workingNow.byJobRole[]`: `{jobRole: {id,name,color}|null, working, scheduledNow}` — fichados (`clocked.open`) vs planificados ahora (`planned.startAt <= asOf < planned.endAt`) grouped by `row.jobRole` from `getDailyAttendance(today)`; `jobRole: null` for without puesto. Not plantilla / contracts / P4a `memberCount`.
  - `attendanceToday.missing` (CRITICAL rows with chips `NO_SHOW` / `MISSING_CLOCK_IN`) and `attendanceToday.upcoming` (`counts.upcoming`).
  - `teamHours.clockedSeconds` and `teamHours.plannedSeconds` from the same BFF `getAttendanceHours` totals. Home «Horas semana» must use that pair; legacy `teamHours.totalSeconds` stays for compatibility and must not be mixed with `plannedSeconds`. `plannedSeconds` null = no published plan; `clockedSeconds` still present for OWNER.
  - `attention` (`incidentCount` = `counts.incidents`, `rows` ≤3 first INCIDENTS): flat row with ids, name, jobRole, `chipType` (`AttendanceChipTypeDTO`), `severity`, `plannedStartAt`, `clockInNotice` (`AttendanceClockInNoticeStateDTO`). Recordar = existing `notifyAttendanceShiftClockIn`; Revisar = attendance detail.
  - `nextWeek` (`week` YYYY-Www, `status` planning enum or `NONE`, `gapCount`): people still missing, sum per cell of `max(max(minimum, target) - assigned, 0)`; not Horario H5 cell count and not `shortfallSeconds`. Without planning → `NONE` + `gapCount` null. CTA PlanWeek.

## 0.0.80

Next repository tag: `v0.0.103` (Main API 0.0.93 and BFF API 0.0.80), after `v0.0.102` (P4a: Main 0.0.92 / BFF 0.0.79). Spec only; no BFF implementation in this change.

### Added

- Catalog Shift field `defaultBreakMinutes` (int32 ≥ 0) on `ManagerShiftCreateRequestDTO` (optional; omitted → 0), `ManagerShiftUpdateRequestDTO` (optional; omitted keeps stored value), and `ManagerShiftResponseDTO` (required; always populated; also on the Shift embedded in recurring schedule / schedule-exception responses that reuse this schema). Same semantics as Main 0.0.93: suggested only when creating a NEW daily occurrence; never rewrites existing occurrences; not a clocked break; validated with 400 `1060`; no server propagation. Daily occurrence `breakMinutes` unchanged and still required.

## 0.0.79

Proposed for repository tag after `v0.0.101` (coordinate with Main 0.0.92). Spec only; no BFF implementation in this change.

### Added

- `GET /api/v1/manager/businesses/{businessId}/job-roles` (`getManagerJobRoles`): each `content` item is now `ManagerJobRoleListItemDTO` (same fields as `ManagerJobRoleResponseDTO` plus required `memberCount` ≥ 0 forwarded from Main `getBusinessJobRoles`; the BFF does not compose counts; any Main error fails the whole list). POST/PUT keep `ManagerJobRoleResponseDTO` and do not compute `memberCount`. Order, filters, and pagination unchanged.
- `GET /api/v1/businesses/{businessId}/members/search` (`searchBusinessMembers`): optional `jobRoleId` forwarded to Main `getBusinessUsersV2`, combinable with `q`/`cursor`/`limit`. Preview of who holds a role uses a small `limit` (for example 3). 404 `1034` when the job role is not of the business. No `total` field.

### Changed

- `createManagerRecurringSchedule`, `replaceManagerRecurringSchedule`, `createManagerScheduleException`, `replaceManagerScheduleException`: document keep-existing / reject-new semantics for archived Shift references and inactive job-role demands (same as Main P4a F6). Description only.

## 0.0.78

Next repository tag: `v0.0.101` (Main API 0.0.91 and BFF API 0.0.78), not tagged yet.

### Fixed

- Documentation only, no schema or behaviour change: `409` errors of the Main API that the BFF already passes through unchanged (status and ProblemDetail) are now listed.
  - `requestPlanGeneration`: `1049` `CONCURRENT_MODIFICATION` (a week planning changed while the generation saved it, for example an edit of a draft that `replaceDrafts` regenerates). Added to `x-functional-errors`, the `409` description and a `409` example.
  - `createManagerRecurringSchedule` (with `1051`) and `replaceManagerRecurringSchedule` (with `1049` and `1051`): `1055` `SCHEDULE_EXCEPTION_OVERLAPS` in the `409` description and examples.
  - `createManagerScheduleException`: `1055` next to `1054` in the `409` description and examples.
  - `deleteManagerScheduleException`: new `409` response for `1055` (deleting the exception would make an opening interval that crosses midnight collide with the adjacent day once the recurring schedule applies again).
  - `replaceManagerScheduleException` already documented `1055`; no change.

## 0.0.77

Release: repository tag `v0.0.100` (Main API 0.0.90 and BFF API 0.0.77).

### Added

- `GET /api/v1/businesses/{businessId}/schedule/coverage?week=YYYY-Www` (`getWeekCoverage`, tag Planning, OWNER, `WeekCoverageDTO`): weekly coverage «¿Llegas con tu equipo?» for «Planificar semana». Per job role: N (`requiredSeconds`, net shift seconds × `targetEmployees` over the week, special days included, closed days add nothing), E (`contractedSeconds`, prorated exactly like the solver: Σ floor(totalWeekHours × 3600 × coveredDays / 7) per contract, active members only, pending invitations do not count), `shortfallSeconds`, `surplusSeconds`, `minimumSeconds`, `status` (SHORT when E < N, TIGHT when N ≤ E < 1.10·N, else COVERED), `belowMinimum` (E below the minimum demand; a warning only, it never changes `status`), `memberCount` and `members`. Week totals with `coveragePercent` = Σmin(N,E)/ΣN (null without demand, also for a week without any recurring schedule: `200` with its dates `source: NONE`), worst `status`, `openDays`, `shiftOccurrences`, `memberCount`. Per date: `dayOfWeek`, `source`, `scheduleExceptionId`, `open`, `status`, `reason` (CLOSED, NO_DEMAND, BELOW_MINIMUM_AT_ONCE, SHORT_AT_ONCE, TIGHT_AT_ONCE), `reasonJobRoleId`, per-role totals and the shifts with their role demands and the people of each role on that date. `planning` (existing planning id and status, or null) and `generation` (`allowed`, `blocker`, `replacesDraft`), a hint of what «Generar» would do. Main API calls, in parallel (at most 5): `getPlanningGenerationInput` (Main API 0.0.90), `getBusinessJobRoles`, `getPlanning`, `getBusinessUsers`, `getUserBusinesses`. Invalid `week`: `400` `1045`.
- `PlanningGenerationRequestDTO.replaceDrafts` (boolean, optional, default false) in `requestPlanGeneration`, forwarded to the Main API 0.0.90: regenerates a DRAFT week only, replacing its shifts (manual edits are lost). The app warns the OWNER first (`generation.replacesDraft`).

## 0.0.76

### Added

- `MemberSearchItemDTO` (`GET /api/v1/businesses/{businessId}/members/search`, `searchBusinessMembers`), for the redesigned «Equipo» list (one call, no threshold in the app). Three additive required response properties:
  - `totalWeekHours` (number, double, > 0, or null): `contract.totalWeekHours` of the current contract, from the current-contract batch the endpoint already calls (`getCurrentContractsForUsers`). Null when the member has no current contract.
  - `currentContractEndDate` (date or null): `contract.endDate` of the same batch, inclusive and business-local. Null for an open-ended contract and when there is no current contract (`currentContractId` tells them apart).
  - `contractEndingSoon` (boolean, always present): computed by the BFF, true when `currentContractEndDate` is not null and `today <= currentContractEndDate <= today + 30 days`, with `today` the business-local date. False for an open-ended contract or no current contract.
- One more Main API call for a non-empty page, `getUserBusinesses`, only to read the business `zone` for the business-local today (UTC when the business has none). It runs together with the contract and open-worklog batches (at most three in flight, four Main API calls in total). Still no per-user call.
- Main API unchanged: the current-contract batch already returns `totalWeekHours` and `endDate`.

## 0.0.75

### Added

- `ClockViewResponseDTO.autoClocking` (`getWorkerClockView`, required): the worker's effective automatic clock-in for the business, `CurrentUserAutoClockingSettingsDTO` (`effectiveEnabled`), the same object and value as `getWorkerAutoClockingSettings` (business-wide switch AND the worker's preference, Main API setting `AUTO_CLOCKING_BY_GEOFENCE`, both default true). It lets the employee home show «Fichaje automático activo» without another call; the app still ANDs it with its own device state (geofence registered, location permission «Always»). One more Main API call, `getCurrentUserAutoClockingSettings`, in parallel with the existing ones; its errors are propagated. Main API unchanged. Additive required response property.

## 0.0.74

### Added

- Attendance chip and incident type `OUTSIDE_GEOFENCE` in `AttendanceChipTypeDTO` (Main API 0.0.89, WARN geofence mark: a clock-in or clock-out more than 25 m outside the business area, or without a location, under the WARN policy). Passed through unchanged like the other Main API incident types; severity WARNING in the `AttendanceSeverityDTO` table (the hours are real and it is a normal review). It never blocks «Aceptar» (`actions.accept`), and accepting, correcting or rejecting resolves it as for a temporal incident. Additive value in a response enum: clients must tolerate unknown values (an older BFF already maps an unknown type to WARNING).
- No other schema change: the geofence evidence of the Main API (`evidence.geofenceChecks`: distance and area radius per clock action) is not exposed by the BFF yet; it will be a separate, additive change of the attendance detail.

## 0.0.73

### Added

- Worker breaks («Pausa»), on top of the Main API breaks of 0.0.94 (`worklog_breaks`; Main API untouched). There is a single kind of break, without types, and every break is deducted from the worked time.
  - `POST /api/v1/worker/businesses/{businessId}/worklogs/{worklogId}/breaks` (`startWorkerBreak`, tag `Worker`): starts a break on the worker's open worklog. Body `WorkerBreakStartRequestDTO` (`idempotencyId` required, optional `startedAt`); `200` with `WorkerBreakDTO`. One Main API call, `startWorklogBreak`.
  - `PUT /api/v1/worker/businesses/{businessId}/worklogs/{worklogId}/breaks/{breakId}/end` (`endWorkerBreak`, tag `Worker`): ends the open break. Body `WorkerBreakEndRequestDTO` (`idempotencyId` required, optional `endedAt`); `200` with `WorkerBreakDTO`. One Main API call, `endWorklogBreak`.
  - Both are idempotent by `idempotencyId`, take no location and do not go through the geofence policy (the Main API break commands take neither). Main API functional errors are propagated unchanged: `400` `1073` (interval not valid), `403` `1018` (worklog closed, so no open worklog) / `1019`, `404` `1017` / `1065` / `1069` (end), `409` `1070` (a break is already open, start), `1071` (no open break, end), `1072` (idempotency conflict), `1049` (concurrent change). The Main API has no separate break-overlap code: with at most one open break, explicit start/end cannot overlap, and an invalid interval is `1073`.
- `ClockViewResponseDTO` (`getWorkerClockView`): `activeBreak` (`WorkerBreakDTO` or null: the open break of `activeWorklog`, so the app shows «Reanudar») and `breaks` (required array: the EFFECTIVE breaks of `activeWorklog` and `sessions`, open one included, sorted by `startedAt`; VOIDED breaks are not listed). No extra Main API call: they come in the `breaks` of the `getUserWorklogs` worklogs the view already reads.

### Changed

- `SessionDTO.durationSeconds` (clock view, clock-out, day/week/month history, manager worker sessions) is net of breaks: `clockOut - clockIn` minus the EFFECTIVE closed breaks of the worklog, never negative. This is the Main API `reportableSeconds` rule, already used by the reports-based week and month totals, so a day's sessions add up consistently with them. Before, it was the gross interval. No schema change; the value is lower only for worklogs with breaks.
- `workerClockOut`: a break still open is ended by the Main API at the clock-out instant (documented; Main API behaviour).

## 0.0.72

### Added

- `getWorkerBusinesses` (`GET /api/v1/worker/businesses`): `WorkerBusinessResponseDTO.attendanceToleranceMinutes` (integer 0–1440, required), the business's attendance tolerance, read-only, for the front's Business tab. It is the Main API `getUserBusinesses` value (required there, `NOT NULL DEFAULT 5` in the database), forwarded unchanged: no extra Main API call and no N+1. Every role already receives it from the Main API, so the BFF does not gate it. Additive; no other change.

## 0.0.71

### Changed

- Attendance `filterOptions.people` (`getAttendanceHours`, `getAttendanceDay`, `getAttendanceWeek`): documented guarantee that it never depends on `userIds`, `jobRoleId`, the period or the rows. Every filtered person who is or was a member of the business (removed members included, `removed: true`) is always listed with their name, even without shifts, worklogs or hours in the period, so the member profile's shortcut to Attendance filtered by person can label its filter chip. A requested id that was never a member is not added. Documentation of the current behaviour (the list is the full `getBusinessUsers?includeRemoved=true` roster); no schema change.

### Fixed

- Correction to the 0.0.69 `getBusinessMemberProfile` description: the BFF does not call the Main API `getUser` (`POST /api/v1/users`). The caller's id for `isSelf` is the JWT `sub`, the same source as BFF `GET /api/v1/me` (which never called `getUser` either). Stage 0 is 2 calls (`getUserBusinesses` and `getBusinessUsers`), 11 Main API calls in total with one page each of contracts and job roles, at most 8 in flight. A `sub` that is not a numeric user id returns 401 1003 before any Main API call (1003 added to the operation's `x-functional-errors`). Documentation only; no schema change.
- `getAttendanceWeek` examples: `state: "OFF"` is quoted in the three week-cell examples, so YAML 1.1 parsers no longer read it as `false`. Examples only; no contract change and no version bump.
- Settings `businessUserId` (geofencing and auto-clocking lists and the two member PATCH path parameters) is described as the user id (`userId`), as the Main API fills it, not the membership row id. Mirrors the Main API doc fix; documentation only, no contract change and no version bump.

## 0.0.70

### Fixed

- `MemberLiveStatusStateDTO` (`getBusinessMemberProfile` `liveStatus.state`): the enum value `OFF` is now quoted, so YAML 1.1 parsers (such as the one OpenAPI Generator 7.24 uses; Redocly and oasdiff already read YAML 1.2) read it as the string `OFF` instead of the boolean `false`. The generated enum had a `false` constant and the response would have said `"state": "false"`. The endpoint was not implemented yet (BFF answered 501), so no client depends on the old value.

## 0.0.69

### Added

- `GET /api/v1/businesses/{businessId}/members/{userId}/profile` (`getBusinessMemberProfile`, tag `Members`): the «ficha de persona» (design A) in one response ready to paint, OWNER only.
  - Header: `userId`, `businessUserId` (the id the geofencing and auto-clocking PATCHes take), `name`, `email`, `role`, `isSelf` and `liveStatus` (`WORKING`, `ON_BREAK`, `NOT_CLOCKED_IN`, `NOT_STARTED`, `FINISHED`, `NO_SHOW`, `OFF`, first match wins, so the gap of a split shift is `NOT_STARTED`; `since`, `lateSeconds`).
  - Resumen: `week` (`from`, `to`, `workedSeconds` including pending worklogs as Attendance «Horas», `openElapsedSeconds`, `plannedSeconds` or null without a published planning, `remainingPlannedSeconds`; every worklog counts by the business-local day of its clock-in), `today` rows (`kind` `SHIFT`/`UNMATCHED`, so clock-ins without a shift show with the `UNSCHEDULED_WORK` chip; the chips are the only source of «Tarde»), `clockInRules` summary (`customRuleCount`, `followsBusiness`) and `employment` (`hireDate` = first contract start, `seniority`).
  - Contratos: `contracts` (`current`, the only source of the current job role, weekly hours and end date; `upcoming`, `previous`; `state`, `canDelete` = UPCOMING). Fichaje: `clockInRules.geofencing` and `autoClocking` (business, member and effective values, `source` `BUSINESS`/`MEMBER`, `selectablePolicies`, `radiusMeters`; «Como el negocio» is `ALLOW` / `enabled: true`). Ajustes: `actions` (`canEndContract`, `canRemove`, `removeBlockedReason` `SELF`/`TARGET_IS_OWNER`).
  - Only existing Main API reads, 12 calls in two `parZip` stages (3, then 9 with at most 8 in flight): `getUserBusinesses`, `getBusinessUsers`, `getUser`, `getUserContracts`, `getBusinessJobRoles`, `getWorklogs`, 2 × `getBusinessReports` (reportable and pending), `getBusinessTeamSchedule`, `getDailyAttendance`, `getBusinessGeofencingSettings`, `getBusinessAutoClockingSettings`. Time zones are converted in Kotlin with the business `ZoneId`.
  - Errors: a user who is not an active member returns `404` `1126`; a non-owner `403` `1020`, a non-member `403` `1015`. Any other Main API failure fails the whole request (no partial response), except `404` `1046` of `getBusinessTeamSchedule`, which gives `week.plannedSeconds: null`.

## 0.0.68

### Added

- `POST /api/v1/businesses/{businessId}/attendance/shifts/{scheduledShiftId}/clock-in-notices` (`notifyAttendanceShiftClockIn`, tag `Attendance`): «Avisar para fichar». OWNER only (`getUserBusinesses`, then Main API `notifyShiftClockIn`, Main API 0.0.88). `202` with `AttendanceClockInNoticeDTO`; the push is asynchronous. Main API errors are propagated unchanged: `404` `1006`/`1076`, `409` `1116` (outside the window from 15 minutes before the start until the end), `1117` (already clocked in, clocked in and out included), `1118` (not an active member with a contract in force), `429` `1119` with `Retry-After` (one notice per shift every 10 minutes), `403` `1015`/`1020`.
- `clockInNotice` (`AttendanceClockInNoticeStateDTO`: `lastNotice` and `blocker`) in `AttendanceDayRowDTO` and `AttendanceDetailDTO`, from Main API `ShiftAttendanceDTO.clockInNotice`; null for UNMATCHED. The action is enabled when `blocker` is null. Not listed as required.
- New tag `Planning`, OWNER only: `POST /api/v1/businesses/{businessId}/planning-generations` (`requestPlanGeneration`) and `GET /api/v1/businesses/{businessId}/planning-generations/{generationId}` (`getPlanGeneration`), pass-through to Main API `requestPlanningGeneration` and `getPlanningGeneration`. `202` with the job and `Location`; the result is one DRAFT plan per week. The period may start at the Monday of the current business-local week, so the current week can be generated; only earlier weeks return `400` `1098`. Errors propagated unchanged: `400` `1098`/`1120`, `409` `1121`/`1122`, `422` `1123`/`1124`, `404` `1006`/`1125`, `403` `1015`/`1020`.

### Fixed

- `AttendanceWeekCellStateDTO`: `OFF` is quoted, so YAML no longer parses it as `false`. Same change as tag `v0.0.90` (290ebc4), which is not on `main`; without it the next tag cut from `main` would bring the bug back.

## 0.0.67

### Changed

- Attendance `jobRoleId` (`getAttendanceHours`, `getAttendanceDay`, `getAttendanceWeek`): the BFF forwards it unchanged to the Main API (`getBusinessReports`, `getDailyAttendance`, Main API 0.0.87), which filters it server-side with `userIds` (AND), instead of resolving it to `userIds` from the roster. The job role is the one stored on each scheduled shift; worklogs without a shift use the member's contract in force that day (Main API semantics). The parameter itself does not change.
- Attendance match routes (`getAttendanceMatchDetail` and the six `…/matches/{attendanceMatchId}/…` actions) read the match with the Main API owner read `getBusinessAttendanceMatch`. The `date` and `userId` query parameters are now optional and deprecated: they are ignored and stay optional and deprecated until the front stops sending them. Non-breaking for existing clients.
- Badge (`getAttendanceBadge`): the front shows `openIncidentCount` (open incidents only), as Sergio decided; `attentionCount` stays in the response. Documentation only.
- Match resolution (`DECLARE_UNPLANNED`) and match correction re-read the match by its id (`getBusinessAttendanceMatch`), no longer by date.

## 0.0.66

### Added

- New `Attendance` tag, OWNER only, with one endpoint per screen of the owner's attendance area under `/api/v1/businesses/{businessId}/attendance/…`. Responses are ready to paint, so the front never calls the Main API: `hours` (`getAttendanceHours`), `day` (`getAttendanceDay`), `week` (`getAttendanceWeek`), `shifts/{scheduledShiftId}` (`getAttendanceShiftDetail`), `matches/{attendanceMatchId}?date&userId` (`getAttendanceMatchDetail`) and `badge` (`getAttendanceBadge`, no parameters: always today). Each operation lists the Main API calls it aggregates (Main API 0.0.87). Independent calls run with Arrow `parZip`, with at most 8 Main API calls in flight per request, and every filter is a Main API parameter.
- Attendance actions, each on its own resource and each returning the refreshed `AttendanceDetailDTO`:
  - on a shift: `…/shifts/{scheduledShiftId}/accept`, `/no-show/acknowledge`, `/correction`, `/rejection`, `/breaks/{breakId}/correction` and `/breaks/{breakId}/void`;
  - on a match: `…/matches/{attendanceMatchId}/accept`, `/resolution` (`ASSIGN_SHIFT` or `DECLARE_UNPLANNED`), `/correction`, `/rejection`, `/breaks/{breakId}/correction` and `/breaks/{breakId}/void`.
- An `AUTOMATIC_CLOSE` incident is resolved only by correction or rejection, and a correction of a worklog with `provisionalClockOut` must send `clockOut`. Evidence is in seconds, and `measuredSeconds` is nullable.
- `revision` is an opaque string: always a non-empty string when `kind` is `SHIFT` (enforced with `if`/`then`), null only for `UNMATCHED`.
- Attendance severity follows a fixed mapping (`AttendanceSeverityDTO`):
  - `CRITICAL`: `NO_SHOW`, `AUTOMATIC_CLOSE`, and the alerts `MISSING_CLOCK_IN` and `LONG_OPEN`;
  - `WARNING`: every other incident type, plus any unknown value.
- Week cells (`AttendanceWeekCellStateDTO`): REJECTED worklogs are ignored; `UPCOMING` only with at least one shift, all of them `UPCOMING`, and no worklog; a mix is decided by the non-`UPCOMING` shifts; a day with only REJECTED worklogs is `OFF`; unplanned work follows the `UNMATCHED` rules; an acknowledged `NO_SHOW` is `WARNING`.
- Hours: `plannedSeconds` is null when the week has no published plan (one extra `getPlannings` call) and 0 for a plan with 0 h; job-role names come from all job roles, inactive included.
- Detail: `clocked.workedSeconds` counts closed worklogs only, as Hours does; the new `clocked.openElapsedSeconds` shows the elapsed time of open worklogs.
- Badge: `attentionCount` (today's rows with severity other than OK, alerts included) is the number the front shows; `openIncidentCount` is kept. Pending Sergio's open question 4.
- All attendance enums are open, so clients must tolerate unknown values.
- Every attendance action is OWNER only, and a non-owner gets `403` `1020`. Main API functional errors are propagated unchanged and documented per operation (`1006`, `1015`, `1017`, `1022`, `1025`, `1049`, `1067`–`1069`, `1073`–`1076`, `1078`–`1085` and `1111`). `acceptAttendanceShift` documents the Main API's `400` (`Approval request is invalid`, no functional code). Corrections without `clockIn` and `clockOut`, or without `clockOut` on a provisional clock-out, return `400` `1025` (`WORKLOG_NOT_VALID`). An invalid `week` or `date`, or a `date` outside `week` in Hours, returns `400` with the new code `1115` (`INVALID_ATTENDANCE_PERIOD`).
- Owner-only `DELETE /api/v1/businesses/{businessId}/members/{userId}` under the new `Members` tag forwards membership removal to the Main API and returns `204` without a response body. Historical data is preserved.
- Removing an OWNER returns `403` with functional code `1106` (`CANNOT_REMOVE_OWNER_FROM_BUSINESS`).
- `GET /api/v1/businesses/{businessId}/members/search` (`searchBusinessMembers`), under the `Members` tag, returns a keyset page for the hub. It calls `GET /api/v2/businesses/{businessId}/users` once, then, for the whole page, `GET /api/v1/businesses/{businessId}/contracts/current?userIds=` and `GET /api/v1/businesses/{businessId}/worklogs/open?userIds=`. Each item has `userId`, `name`, `role`, `jobRole` or null, `currentContractId` or null, and `workingNow`. Access is OWNER or MANAGER (`403` `1020`, `404` `1006`). There is no per-user call and no email.
- Optional `periodType` (`MONTH`, `YEAR`, `RANGE`; default `RANGE`) in the body of `POST /api/v1/businesses/{businessId}/reports/worked-hours` and as a query parameter of `GET /api/v1/manager/businesses/{businessId}/export/worked-hours-report`, defined as `WorkedHoursReportPeriodTypeDTO` and forwarded to the Main API (0.0.84). Omitting it behaves exactly as before (`RANGE`). A mismatch propagates `400` `1114` (`REPORT_PERIOD_TYPE_MISMATCH`).
- Main API 0.0.84 adds the attendance incident type `AUTOMATIC_CLOSE` (worklog closed automatically after 24 hours without a clock-out). No BFF schema exposes attendance incident types today, so the BFF contract does not change. A future BFF schema that exposes them must include this value and tolerate unknown values.

### Changed

- `GET /api/v1/businesses/{businessId}/members/search`: `q` is now optional. Omitted, empty, or blank lists every active member (ordered by normalized name, then userId) instead of returning `400`. A non-blank `q` that normalizes to fewer than 2 characters still returns `400` `1107`.
- `searchBusinessMembers` documents `403` `1020` as `user is not an owner or manager of the business`. The code stays `USER_NOT_OWNER_OF_BUSINESS`, which is already in the catalog. A MANAGER is allowed; the previous example said the caller was not the owner.
- Future worker contract deletion propagates functional code `1102` instead of `1098` for planning-state conflicts, matching the Main API. Already-started contracts continue to return `1097`; both conflicts use HTTP `409`.
- Member removal propagates `403` `1106` instead of `409` `1103`. `1103` remains `INVALID_REPORT_TYPE` (`only PDF worked-hours reports are supported`).
- Worked-hours reports are owner-only. `GET /api/v1/manager/businesses/{businessId}/export/worked-hours-report` no longer documents MANAGER access: like `POST /api/v1/businesses/{businessId}/reports/worked-hours`, only the business OWNER may call it, and anyone else receives `403` `1020`, propagated from the Main API.
- Worked-hours reports (`POST /api/v1/businesses/{businessId}/reports/worked-hours` and `GET /api/v1/manager/businesses/{businessId}/export/worked-hours-report`) accept a period that ends after today; the Main API truncates the effective end to today in the business time zone. A period whose `from` is after today returns `400`.
- `PUT /api/v1/manager/businesses/{businessId}/worklogs/{worklogId}` (`managerUpdateWorklog`) is documented as OWNER-only (M7, Main API 0.0.85): a MANAGER receives `403`. The schema does not change.

### Tooling

- `scripts/validate-error-codes.js` now also checks the `x-functional-errors` of `api/bff-api/rest/v1/services`, not only the Main API.

## 0.0.65

### Added

- Owner-only `DELETE /api/v1/manager/businesses/{businessId}/workers/{userId}/contracts/{contractId}` forwards future contract deletion to the Main API and returns `204` without a response body.
- Preserves the Main API's business-local date restriction (`startDate` must be strictly after today) and planning-state protection (`SOLVING`, `DRAFT`, `PUBLISHED`, `ARCHIVED`). Functional codes `1097` and `1098` identify these conflicts; `CREATED` and `FAILED` do not block deletion.

## 0.0.64

### Added

- Owner-only manager endpoints to create a worker contract and read its paginated history at `/api/v1/manager/businesses/{businessId}/workers/{userId}/contracts`.
- `PUT /api/v1/manager/businesses/{businessId}/workers/{userId}/contracts/{contractId}` updates only the nullable `endDate`, preserving the Main API's non-overlap and planning-state restrictions. Changes to weekly hours, job role, or start date require a new contract.

## 0.0.63

### Compatibility

- Restores compatibility with clients predating 0.0.62: `deviceId` is optional for password and Google/GitHub OAuth login. It is required only when `push` is supplied.
- Login without `deviceId`, existing unbound access/refresh tokens, and independent push registration retain their previous behavior; no forced reauthentication is required.
- Device/session checks for push registration apply only to device-bound tokens. Missing or revoked bound sessions must never fall back to legacy validation.
- The new logout endpoint still requires `deviceId` and a device-bound session. Legacy tokens return `403` on this endpoint only; clients can opt into device-bound logout by authenticating with `deviceId`.

## 0.0.62

### Added

- Login and Google/GitHub OAuth forward optional `push` details (`token`, `platform`) in the same call as authentication. Independent push registration remains available for delayed tokens and rotation.
- `POST /api/v1/auth/logout` forwards `deviceId` and the bearer token in a single call to the Main API for atomic session revocation and push cleanup. All session access/refresh tokens stop working immediately; other sessions and reassigned push registrations are preserved.

### Breaking changes

- `deviceId` is required for password and Google/GitHub OAuth login. Clients must supply a stable app-installation identifier.
- Bearer authentication now requires an active server-side user/device session. Refresh preserves that binding and cannot reactivate a revoked session. Existing unbound tokens require reauthentication.
- Push registration must target the authenticated session's device; a mismatch returns `403`.

### Client behavior

- Logout requires a valid access token; refresh an expired token before calling it. Already revoked sessions return `401`. Local credential deletion alone does not confirm server-side logout if the request fails or the device is offline.

## 0.0.61

### Added

- `GET /api/v1/me/settings/geofencing?businessId=101` exposes the authenticated user's effective geofencing policy for the selected business to all membership roles, for client-side clock-in and clock-out validation.

## 0.0.60

### Added

- Worker endpoints expose the authenticated business member's effective settings via `GET /api/v1/worker/businesses/{businessId}/settings/auto-clocking` and `GET /api/v1/worker/businesses/{businessId}/settings/geofencing`, available to all membership roles.

## 0.0.59

### Added

- Owner-only manager endpoints for reading and updating business-wide and per-business-user geofencing policies (`ALLOW`, `WARN`, `BLOCK`) for clock-in and clock-out. Missing settings default to `ALLOW`; the more restrictive policy applies.

## 0.0.58

### Added

- Owner-only manager endpoints for reading and updating business-wide and per-business-user auto-clocking settings.

## 0.0.57

### Added

- `GET /api/v1/manager/businesses` accepts an optional `businessId` and, for a managed business, includes `home` with sorted working-now and today's attendance rows, seven daily team-hour totals in seconds, and a business-local hourly presence series.

## 0.0.56

### Added

- Manager invitations accept an optional proposed `contract` (job role, weekly hours, and start/end dates) and include it in invitation responses. When omitted, acceptance creates the default 40-hour GENERAL contract.

## 0.0.55

### Added

- `POST /api/v1/manager/businesses/{businessId}/schedule` creates an empty manual DRAFT planning for a Monday `weekStart`.
- `PUT /api/v1/manager/businesses/{businessId}/schedule/{planningId}/scheduled-shifts` atomically replaces all assignments in a DRAFT planning using its `version`; an empty array clears them.
- Manager planning responses include `version` for optimistic concurrency and support manual drafts without solver requirements.

## 0.0.53

### Breaking changes

- `idempotencyId` is now required on worker clock-in and clock-out requests.

## 0.0.52

### Added

- Optional client-generated `idempotencyId` on worker clock-in and clock-out requests so mobile retries reuse the same command identifier.

## 0.0.50

### Breaking changes

- Manager planning status vocabulary is now `CREATED`, `SOLVING`, `DRAFT`, `PUBLISHED`, `ARCHIVED`, and `FAILED`.
- The semantic mapping is old `DRAFT` (created and awaiting solver submission) to `CREATED`, and old `READY` (solved and awaiting publication) to `DRAFT`.
- `DRAFT` is solved and reviewable but unpublished; `ARCHIVED` is previously published, read-only history.

## 0.0.47

### Added

- Optional trimmed, case-insensitive literal substring search across worker name, username, or email, combinable with the role filter.
- Worker ordering follows the Main API's name-then-user-ID ordering, and `totalWorkers` counts the returned memberships.

## 0.0.44

### Added

- Optional trimmed, case-insensitive partial `name` filtering for manager job-role slices, preserving main API ordering and slice metadata.
- Distinct duplicate normalized-name (`1059`) and duplicate-code (`1035`) conflict examples for manager job-role writes.

## 0.0.42

### Breaking changes

- The manager job-role collection no longer accepts `includeInactive`; use the optional `active` filter instead (`true` for active roles, `false` for inactive roles, or omit it for both states).
- The manager job-role collection response changed from a bare array to a slice with `content`, zero-based `page`, requested `size`, and `hasNext`.

### Added

- Optional `page` and `size` query parameters default to `0` and `20`; `page` must be non-negative and `size` must be between `1` and `100`.
- Manager job-role slices preserve MIG ordering: active state descending, name ascending, and ID ascending, including ID tie-breaking for equal names.
- Examples document active-only, inactive-only, and unfiltered requests and the slice metadata.

## 0.0.38

### Added

- `ARCHIVED` is now a supported read-only manager planning state.
- Manager planning contracts document local wall-clock required seconds, offset-aware scheduled seconds, full-precision contract proration, and the contract/assignment worker union.
- Planning examples cover overnight requirements, consecutive partial-week contracts, unassigned contracted workers, and assignments carrying inactive job-role metadata.

### Dependency migration

- The Main API contract update is now end-date-only. To change contractual hours, job role, or start date, create a new consecutive non-overlapping contract.

## 0.0.37

- Initial manager scheduling contract release.
