# Contract started push

Main sends a visible FCM notification of type `CONTRACT_STARTED` to an EMPLOYEE on the local day that employee's contract starts. The send time is the configured local time `send-at`, evaluated in the business IANA time zone (`zone`). The default `send-at` is `00:00` (pending product confirmation).

The notice travels on the existing notification path (`flowrapp.notification` to FCM). It has a title and a body. FCM `data` values are strings. Main also adds the shared sync keys from [Push data (FCM)](realtime-sync.md#push-data-fcm), because this notice is a signal to refresh permissions. No silent or data-only push is sent.

Documentation only. This file does not change an OpenAPI schema, `info.version`, or a repository tag.

## Schedule

`startDate` is an inclusive calendar date (`YYYY-MM-DD`). Access (permissions) opens at 00:00 on that date in the business `zone`. That is the same rule as `contractStatus` and `contractStartDate` on `GET /api/v1/worker/businesses` (BFF `0.0.124`, spec `v1.0.42`).

Main sends the notice on that local day, at `send-at` in `zone`, to the EMPLOYEE of the contract, on that employee's registered device tokens.

## Copy

The title and body are Spanish. `{negocio}` is the business name.

| Field | Text |
|---|---|
| title | Tu contrato empieza hoy |
| body | Ya puedes acceder a {negocio} y empezar a usar la app. |

## FCM data

All values are strings.

| Key | Example | Notes |
|---|---|---|
| `type` | `"CONTRACT_STARTED"` | does not collide with the sync keys |
| `businessId` | `"12"` | |
| `contractId` | `"34"` | one notice is about this contract |
| `syncBusinessId` | `"12"` | shared key; absent when null |
| `syncTopics` | `"PERMISSIONS"` | shared key; one topic |

`syncBusinessId` and `syncTopics` are the keys already specified in [realtime-sync.md](realtime-sync.md). `syncTopics` is a comma-separated list; this notice sends `PERMISSIONS` only. `PERMISSIONS` is not in the phase-1 topic table. Unknown topic values are forwarded and ignored, and they never fail the signal. The client action for this notice is the refresh below.

Example (illustrative token and business name):

```json
{
  "message": {
    "token": "FCM_DEVICE_TOKEN",
    "notification": {
      "title": "Tu contrato empieza hoy",
      "body": "Ya puedes acceder a Coffee Time y empezar a usar la app."
    },
    "data": {
      "type": "CONTRACT_STARTED",
      "businessId": "12",
      "contractId": "34",
      "syncBusinessId": "12",
      "syncTopics": "PERMISSIONS"
    }
  }
}
```

## No-notice rules (pending product confirmation)

- Main does not send the notice when the contract was created already in force, or when it was created on its start day.
- Main does not send the notice when the employee had a contract in force on the previous local day in the same business.
- A contract deleted before that local day produces no notice.
- At most one notice per contract.
- With no registered device push token, Main sends no notice.

## Client

On receipt, refresh `GET /api/v1/worker/businesses` and read `contractStatus`, `contractStartDate` (BFF `0.0.124`, spec `v1.0.42`) and `permissions`.
