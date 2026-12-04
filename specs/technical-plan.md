# Technical Plan

- **Status:** Approved
- **Last updated:** 2026-12-04

## 1. Proposed solution

Build a web application for QA engineers to load official schedule data, review football match records and the official JSON requests used to derive each record, and export JSON. The Angular app requests official JSON resources directly. The match-result JSON includes team formations in each team's `eventUnitEntries` under `eue_code: "FORMATION"`; the app maps these values by official team code. No separate browser automation or local collector is required. Do not generate Olympic match facts from `docs/example.json`; it is a LaLiga schema example only.

Headed Playwright Chromium was used during source discovery to observe the official site's natural requests; standard clients and headless Chromium returned 403 for some discovery requests. The Angular runtime was subsequently verified to retrieve the official JSON feeds directly. An earlier inspection missed the nested formation entries in the result payload; the supplied result response and the saved official fixture show `FORMATION` values for both teams. The parser treats absent or ambiguous formation entries as incomplete match data rather than opening a detail page or silently inventing a value. The user has confirmed that each “endpoint” is one match JSON object shaped like `docs/example.json`, and multi-match export is a top-level JSON array; no API URL/path is required by this contract. A separate null-filled export option preserves available values and represents unavailable fields as `null`.

## 2. Architecture

Proposed browser application with separated responsibilities:

1. **Schedule source adapter** — requests the official schedule and its same-site, page-generated football/result JSON resources from the Angular browser runtime.
2. **Parser and classifier** — parses the observed schedule, event-unit, and match-result JSON; reads team formations from each result item's `eventUnitEntries`; identifies football entries using verified source fields and retains the source event-unit code as internal identity.
3. **Validator and mapper** — validates required facts, maps only supported values into the sample's record shape, and reports unresolved/missing values according to the approved policy.
4. **Ordering and coverage checks** — applies a documented stable order and supports reconciliation of processed matches against the official football schedule.
5. **Review UI and JSON exporter** — presents the official source request URLs and source facts separately from each generated record, with explicit state feedback, and supports both individual-record and collection downloads.

Keep the domain transformation independent of browser components and network transport so it can be unit tested and the retrieval strategy can change without rewriting record mapping.

## 3. Technology choices and rationale

| Area               | Proposal                                                                                                                                                   | Rationale / evidence                                                                                                                                                                                                                                                     |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Application format | Web application (approved)                                                                                                                                 | Best match for the approved specification's visible review, inspection, and JSON-export workflow.                                                                                                                                                                        |
| Framework          | Angular with TypeScript (approved)                                                                                                                         | The repository's tracked `.gitignore` already excludes Angular, TypeScript, and Node build artifacts. The repository had no `package.json`, lockfile, `angular.json`, TypeScript config, or application source, so there was no established stack or version to inherit. |
| Dependencies       | Use the framework and platform APIs first; add no parser, state, schema, form, or routing package until an approved feature requires it.                   | Keeps the dependency set small; the initial shell has no form, navigation, or schedule behavior.                                                                                                                                                                         |
| Formation source   | Parse the existing official match-result JSON response in the Angular app.                                                                                 | The supplied official result payload and saved fixture expose each team's `FORMATION` value in `results.items[].eventUnitEntries`; no browser collector or extra endpoint is needed.                                                                                     |
| Versions           | Node 26.13.1 and npm 11.20.0; Angular core 22.3.2, CLI/build/compiler-cli 22.3.0, TypeScript 6.0.3, and Vitest 5.1.2. The lockfile pins resolved versions. | Verified locally; the Angular CLI engine supports Node `>=26.0.0` and npm `>=8.0.0`.                                                                                                                                                                                     |

Angular is an approved project choice, not a pre-existing repository convention.

## 4. Project structure

Proposed logical areas (adapt to the approved scaffold):

- Create the workspace in `web/` to preserve the existing root `README.md` and keep application files separate from `docs/` and `specs/`.
- `schedule-source`: official-source transport and source provenance.
- `schedule-parser`: parsing and football classification for the observed source format.
- `match-model`: typed source-derived and generated-record models, validation, mapping, ordering, and coverage diagnostics.
- `review`: loading/results/empty/error UI, source-data inspection, and per-match official-source request provenance.
- `export`: serialization and download of the approved output container.
- `tests`: unit, integration, and UI tests grouped by responsibility.

Do not create these directories until implementation is approved.

## 5. Components and responsibilities

- **Load action/state owner:** starts and reports the user-triggered retrieval/generation flow.
- **Official source adapter:** requests only the approved official JSON resources; does not accept arbitrary user-supplied URLs.
- **Parser adapter:** handles only source representations confirmed by captured official data; extracts formations by team code and marks missing or ambiguous values as incomplete.
- **Football classifier:** relies on verified schedule metadata, not guesses based on team names.
- **Record mapper:** preserves the sample's keys and nesting; does not add a match ID or URL field unless the contract is changed and approved.
- **Completeness/coverage reporter:** distinguishes fully mapped records from incomplete or unclassified entries; apply the approved incomplete-record and export policy.
- **Results view:** shows the exact official JSON request URLs used for each match above its generated output, labels them as source requests, and supports inspecting the source facts. Show the null-filled generated record for incomplete matches alongside the warning and missing-field details. Do not mix source URLs into the output object or export.
- **JSON exporter:** keeps existing complete-only full/partial exports, allows an individual incomplete record to be downloaded with unavailable fields set to `null`, and provides a separate array containing all 58 eligible matches with unavailable fields set to `null`.

## 6. Data model and persistence

Keep three conceptual forms separate:

- **Source entry:** raw or parsed facts as supplied by the official schedule, with enough provenance to trace a result to its source entry.
- **Normalized match candidate:** typed facts used for classification, ordering, and mapping. No unavailable fact is inferred.
- **Request provenance:** the exact official JSON request URLs used for each match (`grid`, `startList`, applicable `daySchedule`, and `result`), retained for UI review only.
- **Generated record:** exactly the approved `docs/example.json` field structure; no invented endpoint path or extra identity property.

No persistent storage or database is proposed. Keep fetched and derived data in application memory for the active session; export remains user-initiated.

The output sample has no match-identifier field or null/omission convention. Use the unique official event-unit code only as an internal identity and coverage key; do not add it to the generated record. The approved output field mapping and optionality are specified in `specs/specification.md`. All fields are required except `scorers[].assist`. Keep incomplete matches reviewable; enable full export only when all 58 are complete, otherwise allow explicitly labelled partial export of complete records with coverage diagnostics. For the distinct null-filled export only, preserve known values and known-empty arrays, use `null` for unavailable fields or arrays, and create an all-null-shaped record for an eligible event unit with no unique source candidate. Never substitute empty strings or guessed values.

## 7. API and integration contracts

### Upstream

- Required source: `https://stacy.olympics.com/en/paris-2024/competition-schedule`.
- Headed Playwright Chromium (`headless: false`, no custom headers or cookies) loaded the schedule page with HTTP 200. Its normal initial page load requested `https://stacy.olympics.com/OG2024/data/SCH_MainGridUnits~comp=OG2024~lang=ENG.json`; this returned HTTP 200, `application/json`, and 875,630 bytes. Standard HTTP clients and headless Chromium had returned 403 for the page/resource.
- The grid response shape is `{ "competition_schedule": [...] }` with 3,894 rows. A row is composed of `discipline.code`, `medalEventCount`, `liveEventCount`, `dateTime`, and `event` (`description`, `longDescription`, `order`, `code`). The page's `GLO_Disciplines` resource maps `FBL` to `Football`. The feed contains 58 FBL rows (32 Men, 26 Women), spanning July 24 through August 10, 2024, with ISO timestamps carrying `+02:00`.
- The 58 FBL grid rows contain only 37 distinct row objects; 21 are repeated copies. The separate football schedule page naturally requests `/srm/data/oly/schedule/day/ENG/<date>.json`, whose `units` include match `id`, event/phase, timestamp, status, venue/location, competitors, and official `extraData.detailUrl` values.
- `SCH_StartList~comp=OG2024~disc=FBL~lang=ENG.json` contains 60 unique event-unit codes: 58 `FINISHED` entries (32 Men, 26 Women) and two `VICTMEDAL` placeholders with `RESCHEDULED` status and no teams.
- Runtime revalidation from the Angular app at `http://127.0.0.1:4200/` succeeded without custom headers or cookies: the main grid, football start-list JSON, a day-schedule JSON, and a match-result JSON each returned HTTP 200 with `application/json`. Their observed roots are `competition_schedule`, `schedules`, `units`/`groups`, and `positions`/`results`, respectively. Formation extraction is fixture-tested against the official result structure but has not been live-validated across all 58 matches.
- The 58 grid entries reconcile with the 58 finished event units by timestamp and gender across 37 start-slot groups, with no count differences. Repeated grid rows therefore must not be deduplicated as matches; use the detailed event-unit code as the internal match identity.
- The approved match inventory comprises the 58 finished fixtures: 32 men's and 26 women's. Exclude the two `VICTMEDAL` event units marked `RESCHEDULED` that have no teams.
- An official match-detail route referenced by the schedule data naturally requests `RES_ByRSC_H2H~comp=OG2024~disc=FBL~rscResult=<event-unit-code>~lang=ENG.json`. The inspected payload includes the event-unit identity, schedule/status/location, periods, play-by-play, and two team items with results, coaches, and athletes. Athlete records expose names, shirt numbers, position entries, and a `STARTER` flag; goal actions expose scorer/assist roles. Each team item can include `eventUnitEntries` with `eue_code: "FORMATION"` and its value in `eue_value`; the saved Argentina–Morocco fixture contains `4-4-2` and `4-2-3-1`. The adapter matches these entries to official `teamCode` values and marks a missing or ambiguous value incomplete.
- The competition configuration includes code `OG2024`, timezone `Europe/Paris`, and path `paris-2024`, but no explicit `competition.name` or `season` properties. The page title identifies Paris 2024 Olympics; the user-approved output mapping uses that title and its year.
- The parser must not assume every result response has a valid formation entry. Missing or duplicate `FORMATION` entries are represented as an incomplete source fact; the remaining match data stays reviewable.
- The user has authorized the official site's football schedule/detail pages and their requests. No non-Olympics source was used. Do not implement a guessed parser or bypass access controls.
- The page's displayed match time changed with the browser timezone while the raw ISO timestamp remained fixed. Use raw source timestamps for generated output; do not parse localized time labels.
- The source-to-record mapping and incomplete-record/export policy are approved in `specs/specification.md`.

### Generated output

- Preserve the nested record structure enumerated in `specs/specification.md` and shown in `docs/example.json`.
- Export the collection as a top-level JSON array of those match objects.
- An individual complete-match download contains one match object, not a one-element array, and uses the official event-unit code in its filename to keep it unique.
- An incomplete individual match remains downloadable as one object. Show a warning and replace unavailable fields with `null`; preserve available source-backed fields and known-empty arrays.
- Preserve existing full and partial collection exports unchanged; both contain complete records only and continue to report coverage.
- Add a separate null-filled collection export containing one object for each eligible event-unit code. If a candidate is incomplete, replace unavailable fields or unavailable arrays with `null`; if a code has no unique candidate, emit an object with the expected nested structure and all values `null`. Keep known-empty arrays as `[]`, omit the internal event-unit code, and do not include ineligible event units.
- Require every sample field except optional `scorers[].assist`; emit no extra identity, status, or completeness properties.
- Keep incomplete source-derived candidates reviewable with a warning that their individual null-filled download uses `null` for unavailable values. Full export requires all 58 eligible records to be complete; partial export contains complete records only, clearly reports coverage, and does not add metadata to the JSON array. The separate all-match null-filled export contains 58 eligible objects and reports how many include nulls.
- The event-unit code is for internal identity/coverage only; the sample record has no match-identifier field. No API URL or route template has been specified.
- Display source-request provenance separately from the generated object and exported array; do not infer a FootyScores API request URL or method from the response example.
- Sort by the instant represented by the official kickoff timestamp, respecting its explicit offset, ascending; break ties by event-unit code in ascending lexical order. Do not use browser-local display time.
- For null-filled export candidates with invalid/missing kickoff times, follow valid timestamps and order by event-unit code; append eligible codes with no candidate in lexical code order.
- The bonus API comparison is deferred until the tested API's URL, authentication, and comparison contract are supplied and the feature is approved.

## 8. State and data flow

Proposed flow:

`idle → loading → parse/classify → validate/map → sort/reconcile → results`

Distinct user-visible outcomes:

- **Loading:** source retrieval and processing are active.
- **Results:** all outputs meet the approved completeness policy.
- **Empty:** a successful, valid load contains no football matches.
- **Error:** retrieval or parsing failed; do not present this as an empty successful result.
- **Incomplete/ambiguous:** show the match, its available source facts, and missing/ambiguous required fields. Allow individual download with a warning and `null` for unavailable values. Keep the existing full/partial exports complete-only and offer a separate export containing all 58 eligible records with null substitution; never use empty strings or invented values.
- **Source provenance:** show the official JSON request URLs used for each match above its output in the review UI, separate from the output object and JSON export.

All transient state is held in memory. The ordering algorithm and stable tie-breaker are approved as documented above.

## 9. Security and permissions

- A web app requires no browser-extension permissions and no user account for the specified workflow.
- Treat retrieved schedule content as untrusted; validate structure, expected primitive types, event-unit identity, and formation-to-team association before rendering or export.
- Do not render source content as trusted HTML.
- Limit network access to the official source; do not add a proxy, custom headers, or cookies to bypass access controls.
- Do not persist or send schedule-derived data to unrelated services.
- Reassess the source's terms and permitted access method before implementation; the 403 must not be bypassed.

## 10. Error handling and observability

- Surface retrieval status, source-format errors, classification uncertainty, and incomplete records distinctly.
- Never convert a retrieval failure into a successful empty result.
- Do not silently drop entries during parsing or mapping; report counts and blockers where the source permits reconciliation.
- Keep diagnostics useful to QA while avoiding unnecessary raw-page or personal data logging.
- Preserve enough source provenance for a QA engineer to inspect how a generated record was derived.

## 11. Performance and accessibility

- No quantified performance target is specified; avoid repeated schedule requests and process the competition dataset without blocking the interface unnecessarily.
- Use semantic controls, keyboard-operable result inspection/export, visible focus, and accessible announcements for loading and errors.
- Confirm accessibility and responsiveness with the selected framework's supported test/browser setup during implementation.

## 12. Testing strategy

- **Mapping/schema tests:** verify exact output keys, nesting, and primitive types against `docs/example.json`; do not treat its LaLiga facts as Olympic fixtures.
- **Classification tests:** use verified official-source entries; test non-football exclusion and ambiguous classifications.
- **Parser tests:** derive fixtures from inspected official responses with provenance. Do not fabricate Olympic match records. Test formation extraction from the result JSON, including missing and ambiguous entries.
- **Determinism tests:** identical captured source input yields identical output and ordering.
- **Coverage/deduplication tests:** compare the set of generated internal event-unit codes against the eligible official inventory; assert every eligible code occurs exactly once and no ineligible code is emitted.
- **Error tests:** retrieval failure, malformed source, empty results, missing fields, and unsupported source shape.
- **UI/export tests:** trigger load, inspect source requests, source facts, and generated record; verify loading/empty/error states; assert source URLs do not alter exported JSON; verify complete and null-filled individual downloads, the incomplete warning, the all-eligible null-filled array, and unchanged complete-only full/partial exports.
- **API-comparison tests:** only if the bonus is approved and the API contract is available.

The Angular workspace provides `npm start`, `npm run build`, and `npm test` scripts in `web/package.json`. Verified from the repository root with `npm ci --prefix .\web`, `npm run build --prefix .\web`, and `npm test --prefix .\web -- --watch=false`; all completed successfully.

## 13. Deployment and environments

- The schedule and result JSON flow is reachable from the Angular browser runtime. No local Node/Playwright service is needed.
- No production deployment target is specified. The app retrieves the official JSON data directly from the browser runtime.
- If the app cannot access the required source, implementation is blocked pending user direction; do not fall back to a non-official data source.
- No hosting provider, environment variables, CI workflow, or production target is specified.

## 14. Risks and trade-offs

| Risk                                                                                                                                                    | Impact                                                                                 | Mitigation / gate                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Some standard clients returned 403 during source discovery.                                                                                             | Direct requests may be denied in environments other than the verified Angular runtime. | Keep requests in the app's normal runtime; surface access failures and do not bypass source controls.                    |
| Formation entries may be missing or ambiguous in some result responses.                                                                                 | Such matches cannot produce complete records.                                          | Mark only the affected matches incomplete and retain their available source data; do not open pages or infer formations. |
| The 60-row start list includes 58 finished matches and two empty rescheduled medal placeholders.                                                        | Including placeholders as matches would create records without teams or results.       | The approved rule excludes the two placeholders; reconcile output against the 58 eligible event-unit codes.              |
| The sample's home/away sides, scorer type, and numeric minute do not exactly match the source's team ordering, action codes, and stoppage-time strings. | A mapper could silently transform or misrepresent source facts.                        | Implement the approved mappings from `specs/specification.md` and test that unsupported distinctions are not inferred.   |
| The 58 grid rows contain 21 repeated copies, while the detailed event-unit codes are unique.                                                            | Grid rows alone are unsuitable for unique-match coverage checks.                       | Use the official event-unit code internally for identity and reconcile against the detailed schedule inventory.          |

## 15. Decisions requiring approval

1. Validate direct result-JSON formation coverage across all 58 eligible matches before claiming complete formation coverage; absent values remain incomplete.
2. Decide whether the bonus comparison feature is in scope and provide API details if so.
