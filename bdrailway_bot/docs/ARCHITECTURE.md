# Architectural Overview

## System Diagram

```text
[ User Config ] ---> [ Config Manager ]
                            |
                            v
[ Automation Workflow ] <---> [ Train Selector ]
       |            |
       |            +-------> [ Database Repository ] -> [ SQLite ]
       v
[ Provider Interface (Client) ]
       |
       +---> [ Mock Railway Client ]
       |
       +---> [ RailwayApiClient ] (not implemented: every call raises LiveApiUnavailableError)
```

## Provider Pattern

`RailwayProvider` (in `railway/client.py`) is the interface to the railway system. `MockRailwayClient` simulates it. `RailwayApiClient` is where the live implementation belongs; until the site's API is documented it raises instead of returning guessed results. The dashboard always uses the mock.

## State Machine

The `BookingWorkflow` operates as a state machine:
`start` -> `authenticating` -> `searching` -> `train_found` -> `selecting` -> `passenger_details` -> `payment` -> `confirming` -> `success` (or `failed` on error).

`run()` stops in `payment` with a `PENDING` result if payment is not confirmed. `complete_payment()` finishes it. A booking is saved only there.

## Modules
- `automation`: Workflow, selection, and retry logic.
- `config`: Settings and validation models.
- `database`: SQLite models and repository.
- `railway`: API clients, models (trains, stations, booking).
- `security`: Redaction and secrets management.
- `utils`: Time and common utilities.

## Data Flow
Configuration is validated using Pydantic. It drives the workflow, which issues commands to the client. The search request decides the route, date and class; the config supplies preferences. Confirmed results are saved to SQLite via SQLModel.

## Security Architecture
- The railway password is kept in the OS credential store, never in a file.
- Passenger NIDs and phone numbers are encrypted in `config/preferences.yaml`.
- Logging passes through redaction filters to mask PII (NIDs, phones).

## Database Schema
- **journeys**: Records the intended travel.
- **booking_attempts**: Logs each workflow run.
- **bookings**: Confirmed tickets and PNRs.
