# Technical Plan

- **Status:** Approved
- **Last updated:** 2026-12-04

## 1. Proposed solution

Build a web application for QA engineers to load official schedule data, review football match records, and export JSON. Keep the upstream retrieval adapter replaceable until the observed access method works in the selected application runtime. Do not generate Olympic match facts from `docs/example.json`; it is a LaLiga schema example only.

Headed Playwright Chromium loaded the specified schedule page, the linked official football schedule, and a match-detail page with their natural data requests; standard clients and headless Chromium returned 403. The grid feed alone is insufficient, but the official detail page provides most required match facts. Formation is rendered in its Start List view and was not a field in the inspected result JSON. The user has confirmed that each “endpoint” is one match JSON object shaped like `docs/example.json`, and multi-match export is a top-level JSON array; no API URL/path is required by this contract.

## 2. Architecture

Proposed browser application with separated responsibilities:

1. **Schedule source adapter** — requests the official schedule and its same-site, page-generated football/result resources using an access method validated as permitted and reachable.
2. **Parser and classifier** — combines the observed schedule, event-unit, and match-result representations; identifies football entries using verified source fields and retains the source event-unit code as internal identity.
3. **Validator and mapper** — validates required facts, maps only supported values into the sample's record shape, and reports unresolved/missing values according to an approved policy.
4. **Ordering and coverage checks** — applies a documented stable order and supports reconciliation of processed matches against the official football schedule.
5. **Review UI and JSON exporter** — presents the source facts and generated record, with explicit state feedback, and downloads the approved JSON export shape.

Keep the domain transformation independent of browser components and network transport so it can be unit tested and the retrieval strategy can change without rewriting record mapping.

## 3. Technology choices and rationale

| Area | Proposal | Rationale / evidence |
|---|---|---|
| Application format | Web application | Best match for the approved specification's visible review, inspection, and JSON-export workflow. |
| Framework | Angular with TypeScript (candidate for approval) | The repository's tracked `.gitignore` already excludes Angular, TypeScript, and Node build artifacts. However, the repository contains no `package.json`, lockfile, `angular.json`, TypeScript config, or application source, so no established stack or version can be confirmed. |
| Dependencies | Use the framework and platform APIs first; add no parser, state, or schema package until the actual source format demonstrates a need. | Keeps the dependency set small and avoids choosing tools for an unobserved schedule representation. |
| Versions | Select and pin currently supported compatible versions only after the framework choice is approved and the project is scaffolded. | No dependency manifest or lockfile exists from which to inherit versions. |

Angular is a proposal, not an existing project convention or an approved implementation decision. If the `.gitignore` entries were not intended to signal Angular, framework selection should be revisited before implementation.

## 4. Project structure

Proposed logical areas (adapt to the approved scaffold):

- `schedule-source`: official-source transport and source provenance.
- `schedule-parser`: parsing and football classification for the observed source format.
- `match-model`: typed source-derived and generated-record models, validation, mapping, ordering, and coverage diagnostics.
- `review`: loading/results/empty/error UI and source-data inspection.
- `export`: serialization and download of the approved output container.
- `tests`: unit, integration, and UI tests grouped by responsibility.

Do not create these directories until implementation is approved.

## 5. Components and responsibilities

- **Load action/state owner:** starts and reports the user-triggered retrieval/generation flow.
- **Official source adapter:** requests only the approved official source; does not accept arbitrary user-supplied URLs.
- **Parser adapter:** handles only a source representation confirmed by captured official data; rejects unknown shapes with an explicit error.
- **Football classifier:** relies on verified schedule metadata, not guesses based on team names.
- **Record mapper:** preserves the sample's keys and nesting; does not add a match ID or URL field unless the contract is changed and approved.
- **Completeness/coverage reporter:** distinguishes fully mapped records from incomplete or unclassified entries until the handling policy is approved.
- **Results view:** shows match data alongside generated output and supports inspecting the source facts.
- **JSON exporter:** serializes only according to the agreed top-level output shape and missing-field policy.

## 6. Data model and persistence

Keep three conceptual forms separate:

- **Source entry:** raw or parsed facts as supplied by the official schedule, with enough provenance to trace a result to its source entry.
- **Normalized match candidate:** typed facts used for classification, ordering, and mapping. No unavailable fact is inferred.
- **Generated record:** exactly the approved `docs/example.json` field structure; no invented endpoint path or extra identity property.

No persistent storage is proposed. Keep fetched and derived data in application memory for the active session; export is user-initiated. This avoids adding a backend/database before the workflow requires one.

The output sample has no match-identifier field or null/omission convention. Use the unique official event-unit code only as an internal identity and coverage key; do not add it to the generated record. The approved output field mapping and optionality are specified in `specs/specification.md`. All fields are required except `scorers[].assist`. Keep incomplete matches reviewable; enable full export only when all 58 are complete, otherwise allow explicitly labelled partial export of complete records with coverage diagnostics. Never fill unavailable values with `null`, empty strings, or guesses.

## 7. API and integration contracts

### Upstream

- Required source: `https://stacy.olympics.com/en/paris-2024/competition-schedule`.
- Headed Playwright Chromium (`headless: false`, no custom headers or cookies) loaded the schedule page with HTTP 200. Its normal initial page load requested `https://stacy.olympics.com/OG2024/data/SCH_MainGridUnits~comp=OG2024~lang=ENG.json`; this returned HTTP 200, `application/json`, and 875,630 bytes. Standard HTTP clients and headless Chromium had returned 403 for the page/resource.
- The grid response shape is `{ "competition_schedule": [...] }` with 3,894 rows. A row is composed of `discipline.code`, `medalEventCount`, `liveEventCount`, `dateTime`, and `event` (`description`, `longDescription`, `order`, `code`). The page's `GLO_Disciplines` resource maps `FBL` to `Football`. The feed contains 58 FBL rows (32 Men, 26 Women), spanning July 24 through August 10, 2024, with ISO timestamps carrying `+02:00`.
- The 58 FBL grid rows contain only 37 distinct row objects; 21 are repeated copies. The separate football schedule page naturally requests `/srm/data/oly/schedule/day/ENG/<date>.json`, whose `units` include match `id`, event/phase, timestamp, status, venue/location, competitors, and official `extraData.detailUrl` values.
- `SCH_StartList~comp=OG2024~disc=FBL~lang=ENG.json` contains 60 unique event-unit codes: 58 `FINISHED` entries (32 Men, 26 Women) and two `VICTMEDAL` placeholders with `RESCHEDULED` status and no teams.
- The 58 grid entries reconcile with the 58 finished event units by timestamp and gender across 37 start-slot groups, with no count differences. Repeated grid rows therefore must not be deduplicated as matches; use the detailed event-unit code as the internal match identity.
- The approved match inventory comprises the 58 finished fixtures: 32 men's and 26 women's. Exclude the two `VICTMEDAL` event units marked `RESCHEDULED` that have no teams.
- An official match-detail route referenced by the schedule data naturally requests `RES_ByRSC_H2H~comp=OG2024~disc=FBL~rscResult=<event-unit-code>~lang=ENG.json`. The inspected payload includes the event-unit identity, schedule/status/location, periods, play-by-play, and two team items with results, coaches, and athletes. Athlete records expose names, shirt numbers, position entries, and a `STARTER` flag; goal actions expose scorer/assist roles. The result JSON did not contain a formation key, but the official Start List view rendered a formation for each team without making another JSON request.
- The competition configuration includes code `OG2024`, timezone `Europe/Paris`, and path `paris-2024`, but no explicit `competition.name` or `season` properties. The page title identifies Paris 2024 Olympics; the user-approved output mapping uses that title and its year.
- The successful response included `Access-Control-Allow-Origin: *`, but it was requested by the schedule page in a same-origin browser context. Access from the selected application runtime remains unverified. Revalidate it after framework selection and before integration; do not treat the header alone as proof that the app can load the resource.
- The user has authorized the official site's football schedule/detail pages and their requests. No non-Olympics source was used. Do not implement a guessed parser or bypass access controls.
- The page's displayed match time changed with the browser timezone while the raw ISO timestamp remained fixed. Use raw source timestamps for generated output; do not parse localized time labels.
- The source-to-record mapping and incomplete-record/export policy are approved in `specs/specification.md`. A server-side adapter is a possible architecture only if it accesses the approved source through a permitted method; it does not change those rules.

### Generated output

- Preserve the nested record structure enumerated in `specs/specification.md` and shown in `docs/example.json`.
- Export the collection as a top-level JSON array of those match objects.
- Require every sample field except optional `scorers[].assist`; emit no extra identity, status, or completeness properties.
- Keep incomplete source-derived candidates reviewable. Full export requires all 58 eligible records to be complete; partial export contains complete records only, clearly reports coverage in the interface, and does not add metadata to the JSON array.
- The event-unit code is for internal identity/coverage only; the sample record has no match-identifier field. No API URL or route template has been specified.
- Sort by the instant represented by the official kickoff timestamp, respecting its explicit offset, ascending; break ties by event-unit code in ascending lexical order. Do not use browser-local display time.
- The bonus API comparison is deferred until the tested API's URL, authentication, and comparison contract are supplied and the feature is approved.

## 8. State and data flow

Proposed flow:

`idle → loading → parse/classify → validate/map → sort/reconcile → results`

Distinct user-visible outcomes:

- **Loading:** source retrieval and processing are active.
- **Results:** all outputs meet the approved completeness policy.
- **Empty:** a successful, valid load contains no football matches.
- **Error:** retrieval or parsing failed; do not present this as an empty successful result.
- **Incomplete/ambiguous:** show the match, its available source facts, and missing/ambiguous required fields. Full export is available only when all 58 eligible matches are complete; otherwise, allow an explicitly labelled partial export of complete records with included/excluded counts and event-unit codes. Do not insert `null`, empty-string, or invented field values.

All transient state is held in memory. The ordering algorithm and stable tie-breaker are approved as documented above.

## 9. Security and permissions

- A web app requires no browser-extension permissions and no user account for the specified workflow.
- Treat retrieved schedule content as untrusted input; validate structure, lengths, and expected primitive types before rendering or export.
- Do not render source content as trusted HTML.
- Limit network access to the official source. If a server-side adapter becomes necessary, allowlist the official host and avoid an open proxy.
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
- **Parser tests:** derive fixtures from inspected official responses with provenance. Do not fabricate Olympic match records. If formation is extracted from the rendered page, test it separately from the result JSON parser.
- **Determinism tests:** identical captured source input yields identical output and ordering.
- **Coverage/deduplication tests:** compare the set of generated internal event-unit codes against the eligible official inventory; assert every eligible code occurs exactly once and no ineligible code is emitted.
- **Error tests:** retrieval failure, malformed source, empty results, missing fields, and unsupported source shape.
- **UI/export tests:** trigger load, inspect source and generated record, verify loading/empty/error states, and validate exported JSON against the approved contract.
- **API-comparison tests:** only if the bonus is approved and the API contract is available.

No test/build command can currently be confirmed because the repository has no application manifest or test configuration.

## 13. Deployment and environments

- Prefer a static web deployment only if the official source can be retrieved from the browser runtime under its actual access and cross-origin behavior.
- If direct browser access is not feasible but a permitted server-side request is, evaluate a narrowly scoped serverless/backend adapter and its operational cost before adding it.
- If neither method can access the required source, implementation is blocked pending user direction; do not fall back to a non-official data source.
- No hosting provider, environment variables, CI workflow, or production target is specified.

## 14. Risks and trade-offs

| Risk | Impact | Mitigation / gate |
|---|---|---|
| Standard/headless requests returned 403, while headed Chromium succeeded. | Retrieval behavior may differ in the eventual application runtime. | Revalidate in the selected runtime before source integration; do not bypass access controls. |
| Formation is rendered on the official Start List view but was not present as a key in the inspected result JSON. | A JSON-only adapter cannot populate the sample's formation field without deriving or omitting it. | Extract formation from the official Start List DOM as approved; if it is absent there, apply the approved incomplete-record policy. |
| The 60-row start list includes 58 finished matches and two empty rescheduled medal placeholders. | Including placeholders as matches would create records without teams or results. | The approved rule excludes the two placeholders; reconcile output against the 58 eligible event-unit codes. |
| The sample's home/away sides, scorer type, and numeric minute do not exactly match the source's team ordering, action codes, and stoppage-time strings. | A mapper could silently transform or misrepresent source facts. | Implement the approved mappings from `specs/specification.md` and test that unsupported distinctions are not inferred. |
| The 58 grid rows contain 21 repeated copies, while the detailed event-unit codes are unique. | Grid rows alone are unsuitable for unique-match coverage checks. | Use the official event-unit code internally for identity and reconcile against the detailed schedule inventory. |
| Browser cross-origin or source access restrictions. | Browser-only retrieval may fail despite the observed same-origin page request. | Validate first; evaluate a constrained server-side adapter only for a permitted route. |
| No application scaffold or dependency metadata exists. | Versions, commands, and architecture conventions are not established. | Approve framework, then scaffold and pin compatible supported versions as a separate task. |

## 15. Decisions requiring approval

1. Confirm the web-application format and whether Angular with TypeScript is an acceptable framework proposal.
2. Confirm whether a constrained server-side adapter is acceptable if browser access is not viable, provided it accesses only the official source through a permitted method.
3. Decide whether the bonus comparison feature is in scope and provide API details if so.
