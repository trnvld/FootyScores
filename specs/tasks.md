# Implementation Tasks

- **Status:** Approved
- **Last updated:** 2026-12-04

TASK-001 through TASK-004 are framework-independent discovery and contract decisions; they do not require application code. TASK-005 onward covers setup and implementation. Task status and completion evidence are maintained below. Dependencies are explicit, and tasks requiring inaccessible or unresolved source/contract decisions must remain blocked rather than proceed on assumptions.

## Task list

### TASK-001 — Defining the generated output contract

- **Status:** Done
- **Goal:** Record the approved endpoint meaning and serialized output envelope.
- **Scope:** Record the user's decision that each endpoint is one match JSON object matching `docs/example.json`, and that multiple results are exported as a top-level JSON array.
- **Expected files/areas:** Approved contract in `specs/specification.md`; no application files yet.
- **Dependencies:** None.
- **Acceptance criteria:**
  - [x] The user-approved meaning of “endpoint” is recorded as one match JSON object.
  - [x] The JSON export's top-level shape is recorded as an array of match objects.
- **Tests and verification:** Review the recorded contract against `docs/example.json`; confirm no URL/path or unsupported record fields are inferred.
- **Requirement traceability:** FR-005, FR-007, FR-009.

### TASK-002 — Verifying official schedule access and structure

- **Status:** Done
- **Goal:** Establish whether permitted browser/HTTP access can retrieve and inspect official Paris 2024 schedule data before application setup.
- **Scope:** Inspect the specified schedule page, user-authorized same-site football schedule/detail pages, and their natural data requests. Document schedule/result structures, football labels/categories, field coverage, unique event-unit codes, placeholders, and date/time behavior. Do not use another data source.
- **Expected files/areas:** Source investigation in `specs/specification.md` and `specs/technical-plan.md`; no application code or saved fixture.
- **Dependencies:** None.
- **Acceptance criteria:**
  - [x] Headed Playwright Chromium loaded the specified schedule page and user-authorized same-site football/detail pages with their natural data requests; no custom headers or cookies were used. Standard clients/headless Chromium returning 403 are recorded as an access limitation.
  - [x] The grid feed, football-day units, start-list, and one result-detail payload are documented with actual field coverage and no guessed endpoint structure.
  - [x] The 58 finished event units, two empty rescheduled placeholders, repeated grid rows, rendered formation, and remaining output mapping questions are documented. No other source or application code was used; no standalone fixture was saved.
- **Tests and verification:** In headed Playwright Chromium 159 (`headless: false`), the specified page and observed schedule/detail requests returned HTTP 200. The main-grid response contains 3,894 rows and 58 FBL rows (32 Men, 26 Women); 21 are repeated copies. The detailed start list contains 60 unique event-unit codes: 58 `FINISHED` entries (32 Men, 26 Women) and two `VICTMEDAL` placeholders with `RESCHEDULED` status and no teams. The inspected match response exposes schedule, score periods, play-by-play, teams, coaches, and athletes; its official Start List view renders formations. The earlier conclusion that formations were absent from the result JSON missed the nested `results.items[].eventUnitEntries` field. In the later TASK-006 runtime probe, the Angular app fetched the grid, start-list, one day schedule, and one result JSON successfully.
- **Requirement traceability:** FR-003, FR-004, FR-006, FR-011.

### TASK-003 — Defining competition scope, identity, and ordering

- **Status:** Done
- **Goal:** Establish reliable inclusion, deduplication, coverage, and sorting rules from observed official schedule fields.
- **Scope:** Confirm included football competitions/phases; choose a match identity rule grounded in source fields; define timezone handling, primary sort, and a stable tie-breaker.
- **Expected files/areas:** Business rules and acceptance criteria in `specs/specification.md`; domain rules during implementation.
- **Dependencies:** TASK-002.
- **Acceptance criteria:**
  - [x] Both men's and women's football categories are included: 32 men's and 26 women's finished fixtures.
  - [x] Use the unique official event-unit code as fixture identity; 58 finished entries reconcile against the grid by timestamp/category counts across 37 groups.
  - [x] The two `VICTMEDAL` entries marked `RESCHEDULED` with no teams are excluded, leaving 58 finished match records.
  - [x] Sort by the instant represented by the official timestamp, then by event-unit code ascending for equal instants.
  - [x] Define coverage reconciliation by internal event-unit code: every eligible code from the official inventory must appear exactly once, and no ineligible code may appear.
- **Tests and verification:** Source reconciliation was checked in headed Playwright: 58 FBL grid rows and 58 finished two-team event units produce the same 37 timestamp/category group counts with no mismatches. The exact-code coverage and sorting rules are now approved; implementation tests must verify those rules against official source data.
- **Requirement traceability:** FR-004, FR-006, NFR-001, NFR-002.

### TASK-004 — Defining field mapping and incomplete-record behavior

- **Status:** Done
- **Goal:** Approve how verified schedule facts map to the sample record and how unavailable facts are handled.
- **Scope:** Map source fields to the nested `docs/example.json` structure; distinguish source facts from unsupported fields; define incomplete-record display and full/partial export behavior. Do not add a secondary data source unless explicitly approved.
- **Expected files/areas:** Data requirements/business rules in `specs/specification.md`; record mapper contract during implementation.
- **Dependencies:** TASK-001, TASK-002.
- **Acceptance criteria:**
  - [x] Every generated field has an approved source mapping or approved missing-value rule.
  - [x] No Olympic match value is copied from the LaLiga sample or otherwise fabricated.
  - [x] The output record's keys, nesting, and permitted optionality are explicitly defined; `scorers[].assist` alone is optional.
  - [x] Incomplete matches remain reviewable; full export requires all 58 records, while partial export is explicit and includes complete records only with coverage diagnostics.
- **Tests and verification:** Field-by-field mapping was reviewed against the captured official data and `docs/example.json`; `git diff --check -- specs` passed. Implementation must add missing-field, partial/full export, and schema tests.
- **Requirement traceability:** FR-005, FR-008, FR-009, FR-011, NFR-004.

### TASK-005 — Selecting the framework and creating the application scaffold

- **Status:** Done
- **Goal:** Confirm the web application and framework direction, then establish a minimal buildable project.
- **Scope:** Confirm or revise Angular with TypeScript; select supported compatible versions; create a minimal scaffold and standard development/test commands. Do not add feature behavior in this setup task.
- **Expected files/areas:** Application manifest, lockfile, framework configuration, and minimal source/test scaffold (paths determined by the approved framework).
- **Dependencies:** TASK-001, TASK-002.
- **Acceptance criteria:**
  - [x] Web application and Angular with TypeScript are explicitly approved.
  - [x] Dependency versions are pinned in `web/package.json` and `web/package-lock.json`.
  - [x] Clean dependency install, production build, and scaffold tests succeed.
  - [x] No unneeded Forms, Router, or parser runtime dependency is included.
- **Tests and verification:** With Node 26.13.1/npm 11.20.0, `npm ci --prefix .\web`, `npm run build --prefix .\web`, and `npm test --prefix .\web -- --watch=false` all passed; 1 test file and 2 tests passed.
- **Requirement traceability:** FR-001, NFR-003.

### TASK-006 — Retrieving, parsing, and classifying schedule entries

- **Status:** Done
- **Goal:** Implement the verified official-source adapter and parse/classify all in-scope football schedule entries.
- **Scope:** Add the permitted browser transport and parser for the official schedule/day, start-list, and match-result JSON resources; classify using verified metadata; preserve event-unit provenance; and extract team formations from the match-result JSON.
- **Expected files/areas:** `schedule-source`, parser tests, and source adapter integration.
- **Dependencies:** TASK-002, TASK-003, TASK-005.
- **Acceptance criteria:**
  - [x] Retrieval uses only the approved official source and fails visibly on access or parse errors.
  - [x] Schedule, start-list, day-schedule, and result JSON retrieval succeeds from the selected Angular runtime without bypassing access controls.
  - [x] Formation values are read from each official result JSON team's `eventUnitEntries` where `eue_code` is `FORMATION`, and are matched by official team code.
  - [x] Missing or ambiguous formation values leave only that match incomplete; no browser, page-opening collector, fallback source, or inferred value is used.
  - [x] Only approved football categories are included; ambiguous/unrecognized entries are not silently discarded.
  - [x] Parser behavior uses the observed schedule, start-list, and result JSON representations, not a guessed DOM/API format.
  - [x] Parsed entries retain enough provenance for review and reconciliation.
- **Tests and verification:** Initial implementation used the approved headed collector; the user later supplied the nested result-JSON formation field, prompting this correction. `npm test --prefix .\web -- --watch=false` passed (4 files, 22 tests); `npm run build --prefix .\web` passed; targeted `npx prettier --check` and `git diff --check` passed. Tests verify direct extraction of `4-4-2` and `4-2-3-1` by official team code and keep a match incomplete when a formation is missing. The result-JSON shape is verified against the supplied Argentina–Morocco payload and saved official fixture; coverage across all 58 result payloads has not yet been revalidated, so missing values remain explicitly incomplete. Cross-feed team reconciliation uses distinct team codes, not display names or source order, so official name aliases do not block loading; Start List names and order remain canonical for generated records. The regression test covers the NZL–USA event-unit whose USA name differs between feeds.
- **Requirement traceability:** FR-003, FR-004, FR-006, FR-010.

### TASK-007 — Mapping records and enforcing completeness and determinism

- **Status:** Done
- **Goal:** Produce the approved record structure from source-derived facts and verify stable ordering and coverage.
- **Scope:** Implement typed validation and record mapping, approved missing-value behavior, identity/deduplication, deterministic sorting, and reconciliation diagnostics.
- **Expected files/areas:** `match-model`, mapper/validator/order logic, and domain tests.
- **Dependencies:** TASK-003, TASK-004, TASK-006.
- **Acceptance criteria:**
  - [x] Generated records exactly follow the approved example-derived schema and output contract.
  - [x] No record contains invented, silently substituted, or untraceable match facts.
  - [x] Identical input produces identical records and order.
  - [x] Coverage diagnostics identify duplicates and omissions against the official schedule inventory.
  - [x] Incomplete records follow the approved policy and cannot appear complete by mistake.
- **Tests and verification:** `npm test --prefix .\web -- --watch=false` passed (3 files, 14 tests); `npm run build --prefix .\web` passed; `npx prettier --check .\web\src\app\match-model\match-record.models.ts .\web\src\app\match-model\match-record.mapper.ts .\web\src\app\match-model\match-record.mapper.spec.ts` passed; `git diff --check` passed. Tests map the provenance-backed Argentina–Morocco official fixture to the exact `docs/example.json` shape, exercise missing formation/starter/goal-action data, and verify ordering and reconciliation using the official 58-code start-list inventory. Only one fully detailed result fixture is available, so these checks do not claim that all 58 result payloads produce complete records; full-source end-to-end coverage remains part of TASK-010.
- **Requirement traceability:** FR-005, FR-006, NFR-001, NFR-002, NFR-004.

### TASK-008 — Building the match review interface and states

- **Status:** Done
- **Goal:** Provide the user-triggered workflow and clear, accessible result review.
- **Scope:** Add load/generate controls, list and detail inspection of source facts and generated records, and distinct loading, empty, error, and incomplete states.
- **Expected files/areas:** `review` feature/components, application state owner, and UI tests.
- **Dependencies:** TASK-005, TASK-006, TASK-007.
- **Acceptance criteria:**
  - [x] The user can trigger loading and generation.
  - [x] Each match and its generated output are easy to review, and source facts used for mapping are inspectable.
  - [x] Loading, valid empty, retrieval/parsing error, and incomplete/ambiguous states are distinguishable.
  - [x] The UI is keyboard operable and exposes state changes accessibly.
- **Tests and verification:** `npm test --prefix .\web -- --watch=false` passed (3 files, 16 tests); `npm run build --prefix .\web` passed without budget warnings; `npx prettier --check .\web\src\app\app.ts .\web\src\app\app.html .\web\src\app\app.css .\web\src\app\app.spec.ts .\web\src\styles.css` passed; `git diff --check` passed. UI tests cover user-triggered loading, the empty state, retrieval failure, complete and incomplete fixture-backed match review, source/provenance inspection, native keyboard-operable controls, and announced state regions. The tests mock the source adapter; live retrieval was not repeated for this UI task.
- **Requirement traceability:** FR-001, FR-002, FR-007, FR-008, FR-010, NFR-003.

### TASK-009 — Exporting approved JSON

- **Status:** Done
- **Goal:** Let users export the generated records in the approved machine-readable shape.
- **Scope:** Serialize and download only results allowed by the approved completeness policy; use the approved top-level container and record schema.
- **Expected files/areas:** `export` feature and serialization tests.
- **Dependencies:** TASK-001, TASK-004, TASK-007.
- **Acceptance criteria:**
  - [x] User-initiated export produces syntactically valid JSON in the approved output shape.
  - [x] Exported records retain the approved schema and deterministic order.
  - [x] Empty, failed, or incomplete results follow the approved export policy and are not represented as a successful complete export.
- **Tests and verification:** `npm test --prefix .\web -- --watch=false` passed (4 files, 21 tests); `npm run build --prefix .\web` passed without budget warnings; targeted Prettier checks and `git diff --check` passed. Tests parse full and partial exports as top-level arrays, verify included/excluded counts and codes, ensure empty and no-complete-record results are not exportable, and exercise the Blob download with the deterministic filename.
- **Requirement traceability:** FR-009, NFR-001, NFR-003, NFR-004.

### TASK-010 — Verifying the end-to-end workflow

- **Status:** Done
- **Goal:** Verify the implemented flow against the approved acceptance criteria.
- **Scope:** Exercise source retrieval through review and export, including failures, empty results, completeness, and accessibility; fix only implementation defects within approved scope.
- **Expected files/areas:** Integration/end-to-end tests, test configuration, and verification records.
- **Dependencies:** TASK-006, TASK-007, TASK-008, TASK-009.
- **Acceptance criteria:**
  - [x] Acceptance criteria FR-001 through FR-011 and NFR-001 through NFR-004 have traceable verification evidence in the matrix below.
  - [x] Official schedule coverage reconciles to 58 finished event units across 13 day schedules, with no unexplained omissions or duplicates (live Angular-runtime evidence recorded under TASK-006).
  - [x] Loading, empty, error, incomplete, and export behavior are exercised by UI and fixture-to-export integration tests.
  - [x] Build and tests pass; existing semantic accessibility checks are documented, along with the limitation that no dedicated screen-reader or automated axe audit is configured.
- **Requirement verification evidence:**

  | Requirements                                    | Evidence                                                                                                                     |
  | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
  | FR-001, FR-002, FR-007, FR-008, FR-010, NFR-003 | `web/src/app/app.spec.ts`; `web/src/app/footyscores-flow.integration.spec.ts`                                                |
  | FR-003, FR-004                                  | `web/src/app/schedule-source/official-source.parsers.spec.ts`; live Angular-runtime source retrieval evidence under TASK-006 |
  | FR-005, FR-006, NFR-001, NFR-002                | `web/src/app/match-model/match-record.mapper.spec.ts`; schedule reconciliation tests in `official-source.parsers.spec.ts`    |
  | FR-009                                          | `web/src/app/match-model/match-record-export.spec.ts`; fixture-to-export integration test                                    |
  | FR-011, NFR-004                                 | `specs/specification.md`, `specs/technical-plan.md`, and missing-source-data parser/UI tests                                 |

- **Tests and verification:** `npm test --prefix .\web -- --watch=false` passed (5 files, 23 tests); `npm run build --prefix .\web` passed; targeted `npx prettier --check` passed; `git diff --check` passed. The new fixture-to-export integration test parses official source data, generates and reviews the record in the UI, and verifies the downloaded top-level JSON array. The official fixture and user-supplied payload confirm both formation values for Argentina–Morocco. Formation coverage across all 58 result payloads has not been revalidated after switching to direct JSON parsing; missing or ambiguous values remain explicitly incomplete. A direct external fetch of the known result URL returned HTTP 403, so no live request workaround or browser-based run was attempted. Existing semantic UI tests cover native buttons and status/error announcements; no separate screen-reader or automated axe audit is configured.
- **Requirement traceability:** All approved functional and non-functional requirements.

### TASK-011 — Showing official source requests per match

- **Status:** Done
- **Goal:** Let QA inspect the official JSON requests used to build each match separately from the expected API JSON object.
- **Scope:** Show the actual official JSON request URLs (`grid`, `startList`, applicable `daySchedule`, and `result`) above each generated match JSON in the review UI. Keep this provenance separate from the generated object and export. The expected API endpoint is the match JSON object defined by `docs/example.json`; do not invent an HTTP method or route.
- **Expected files/areas:** Source provenance presentation, review UI, and tests.
- **Dependencies:** TASK-006, TASK-008, TASK-009, and TASK-010.
- **Acceptance criteria:**
  - [x] Each selected match displays the exact official JSON source requests used to build it above its generated record.
  - [x] Source requests are shown for both complete and incomplete matches.
  - [x] Source request provenance is not inserted into the generated match object or exported JSON array.
  - [x] Tests verify the four displayed URLs against the verified source fixture and confirm the generated/exported match object is unchanged.
- **Tests and verification:** `npm test --prefix .\web -- --watch=false` passed (5 files, 23 tests); `npm run build --prefix .\web` passed without CSS budget warnings; targeted Prettier checks passed; `git diff --check` passed. The UI displays the four actual source URLs above the output; the integration test verifies provenance is absent from the output and export.
- **Requirement traceability:** FR-013, with FR-005 and FR-007 covering generation and review of the expected match JSON.

### TASK-012 — Downloading individual complete-match JSON

- **Status:** Done
- **Goal:** Let QA download a separate expected JSON object for any complete match.
- **Scope:** Add the individual-download button to the detail header of the selected match. Download exactly one complete match object matching `docs/example.json`, with a deterministic filename that includes the official event-unit code. Keep the existing collection export as a top-level JSON array.
- **Expected files/areas:** Match-list UI, match-record export helper, and UI/export tests.
- **Dependencies:** TASK-008, TASK-009, and TASK-011.
- **Acceptance criteria:**
  - [x] The selected match's header has a button; complete records download only that match.
  - [x] The downloaded file is one JSON object matching the expected match schema, not a one-object array.
  - [x] The filename contains the official event-unit code and rejects unsafe filename values.
  - [x] The individual download does not alter the existing aggregate JSON-array export.
  - [x] Tests verify the UI action, serialized shape, filename, and complete-record behavior.
- **Tests and verification:** At completion, `npm test --prefix .\web -- --watch=false` passed (5 files, 25 tests); `npm run build --prefix .\web` passed without CSS budget warnings; targeted Prettier checks passed; `git diff --check` passed. Unit and integration tests verified individual-object serialization, the per-match filename, and preservation of the bulk JSON array. TASK-013 supersedes the earlier incomplete-match restriction.
- **Requirement traceability:** FR-014, while preserving FR-005's per-match schema and FR-009's collection export contract.

### TASK-013 — Adding null-filled incomplete-match exports

- **Status:** Done
- **Goal:** Make incomplete eligible matches downloadable without fabricating source data.
- **Scope:** Show the null-filled generated record for incomplete matches; enable individual incomplete-match downloads with a visible warning and `null` at unavailable fields; add a separate array export containing every eligible event unit with unavailable fields set to `null`. Preserve known values and known-empty arrays, use an all-null-shaped record for an eligible event unit with no unique source candidate, and keep the existing complete-only full/partial exports unchanged.
- **Expected files/areas:** Match-record models and mapper, export helper, match detail/export UI, and unit/integration tests.
- **Dependencies:** TASK-008, TASK-009, TASK-011, and TASK-012.
- **Acceptance criteria:**
  - [x] An incomplete selected match remains downloadable as one JSON object; the UI warns that unavailable fields are `null`.
  - [x] The incomplete match detail view displays its generated null-filled record.
  - [x] A separate button downloads an array with exactly one expected-shape object for every eligible event unit, including missing-source placeholders.
  - [x] Available source values and known-empty arrays are preserved; unavailable fields and arrays are `null`.
  - [x] Existing full/partial exports continue to contain complete records only and retain their prior behavior.
  - [x] Tests cover incomplete individual downloads, null-filled aggregate shape/count, missing candidates, and unchanged existing exports.
- **Tests and verification:** `npm test --prefix .\web -- --watch=false` passed (5 files, 27 tests); `npm run build --prefix .\web` passed without CSS budget warnings; targeted Prettier checks passed; `git diff --check` passed.
- **Requirement traceability:** FR-014, FR-015, FR-005, and FR-009.

### TASK-014 — Documenting retrieval, ordering, assumptions, and limitations

- **Status:** Done
- **Goal:** Provide final QA-facing documentation for reproducibility and safe use after the review workflow is established.
- **Scope:** Document the actual official-source access and parsing method, football classification, field mapping, output contract, ordering, missing/inconsistent data handling, source-request display, complete-only and null-filled individual/collection exports, and known limitations. Clarify that the expected API endpoint is the match JSON object; the assignment does not define an HTTP method or route.
- **Expected files/areas:** Project documentation and approved workflow documents.
- **Dependencies:** TASK-002, TASK-003, TASK-004, TASK-006, TASK-007, TASK-009, TASK-011, TASK-012, and TASK-013.
- **Acceptance criteria:**
  - [x] Retrieval/parsing, source provenance, and the TASK-011 source-request display are documented accurately.
  - [x] Individual and collection download behavior from TASK-012 and TASK-013 is documented accurately.
  - [x] Ordering, mapping, output contract, and missing/inconsistent-data behavior match the implementation.
  - [x] Assumptions, access limitations, unsupported fields, and the absence of an assigned HTTP method/route are explicit; no route is invented.
  - [x] `docs/project-description.md` and `docs/example.json` remain unchanged.
- **Tests and verification:** Reviewed the project README against the source adapter, mapper, exporters, approved specification, and UI. `npx prettier --check .\README.md .\web\README.md .\specs\specification.md .\specs\technical-plan.md .\specs\tasks.md` and `git diff --check` passed. No automated documentation tests are configured.
- **Requirement traceability:** FR-011, FR-013, FR-014, and FR-015, alongside the expected match JSON contract in FR-005/FR-007/FR-009.

## Milestones

1. **Contract and source-discovery gate:** TASK-001 and TASK-002 complete; JSON access is verified in the Angular runtime. Team formations are parsed from the result JSON.
2. **Approved data rules:** TASK-003 and TASK-004 complete.
3. **Application and core generation:** TASK-005 through TASK-007 complete.
4. **Review and export:** TASK-008 and TASK-009 complete.
5. **Documented handoff:** TASK-011 source-request display, TASK-012 complete-match downloads, TASK-013 null-filled exports, and TASK-014 documentation are complete.

## Blockers and decisions

- The Angular runtime successfully fetched the official grid, start-list, one day schedule, and result JSON; some standard clients/headless Chromium returned 403 during discovery. The app now uses the existing result JSON response for formations and does not launch a local browser collector; the deployment target remains unspecified.
- Approved scope is 58 finished fixtures across both categories (32 men's, 26 women's); exclude the two rescheduled medal placeholders with no teams. Reconcile and identify fixtures by unique official event-unit code because the grid feed repeats rows.
- The supplied result JSON and saved fixture expose formations in each team's nested `eventUnitEntries`. Extraction is matched by official team code. The exact formation-field coverage across all 58 result payloads remains to be verified; missing values are shown as incomplete rather than fetched from rendered pages.
- Angular with TypeScript and the web application format are approved. The deployment target remains unspecified.
- The required expected match JSON is generated and reviewable under FR-005/FR-007; `docs/example.json` defines its response shape, not an HTTP route or method. The assignment does not require inventing a FootyScores route. Source requests shown by TASK-011 are the official Olympic JSON requests used to build the expected match records.
- The bonus API comparison is excluded unless separately approved and API details are supplied.
