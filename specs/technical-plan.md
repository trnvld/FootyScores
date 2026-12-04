# Technical Plan

- **Status:** Approved
- **Last updated:** 2026-12-04

## 1. Proposed solution

Build a web application for QA engineers to load official schedule data, review football match records, and export JSON. Keep the upstream retrieval adapter replaceable until the official schedule's actual response and allowed access method can be inspected. Do not generate Olympic match facts from `docs/example.json`; it is a LaLiga schema example only.

The schedule URL returned HTTP 403 during discovery, and the sample does not define an API URL/path. Both are plan gates: validate access to the official source and settle whether “endpoint” means a JSON record or a URL before implementing those contracts.

## 2. Architecture

Proposed browser application with separated responsibilities:

1. **Schedule source adapter** — requests data only from the specified official Olympic source using an access method validated as permitted and reachable.
2. **Parser and classifier** — converts the observed source representation into source-derived match candidates and identifies football entries using verified source fields.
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

The sample has no unique match identifier and no null/omission convention. Do not finalize deduplication keys, partial-record behavior, or export when required source fields are absent until the user resolves the corresponding specification questions.

## 7. API and integration contracts

### Upstream

- Required source: `https://stacy.olympics.com/en/paris-2024/competition-schedule`.
- Discovery request result: HTTP 403 Forbidden.
- No request format, embedded API, DOM structure, pagination, or terms/access behavior has been verified. Do not implement a guessed scraper or attempt to evade access controls.
- First establish whether permitted browser/HTTP access can retrieve official schedule content; after the framework is selected, revalidate the method in the actual application runtime before implementing integration. If the source remains inaccessible, stop and request a decision; do not silently substitute another data source.
- A server-side retrieval adapter is a fallback architecture only if the source is accessible through that permitted route. It does not by itself resolve the observed 403.

### Generated output

- Preserve the nested record structure enumerated in `specs/specification.md` and shown in `docs/example.json`.
- No API URL, route template, match identifier, or top-level export wrapper has been specified.
- The bonus API comparison is deferred until the tested API's URL, authentication, and comparison contract are supplied and the feature is approved.

## 8. State and data flow

Proposed flow:

`idle → loading → parse/classify → validate/map → sort/reconcile → results`

Distinct user-visible outcomes:

- **Loading:** source retrieval and processing are active.
- **Results:** all outputs meet the approved completeness policy.
- **Empty:** a successful, valid load contains no football matches.
- **Error:** retrieval or parsing failed; do not present this as an empty successful result.
- **Incomplete/ambiguous:** candidate entries or fields cannot be safely classified/mapped. Exact export behavior is blocked on the open specification decision.

All transient state is held in memory. The ordering algorithm and stable tie-breaker must be documented and approved before generation is considered complete.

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
- **Classification tests:** use verified official-source entries once accessible; test non-football exclusion and ambiguous classifications.
- **Parser tests:** derive fixtures from an inspected official response with provenance. Do not fabricate Olympic match records.
- **Determinism tests:** identical captured source input yields identical output and ordering.
- **Coverage/deduplication tests:** reconcile against the official schedule after an approved identity rule exists.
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
| Official URL returns 403 in discovery. | No verified data access or parser can be designed; core function may be blocked. | Validate permitted access in the intended runtime before implementing retrieval; stop if blocked. |
| Sample record includes fields not verified in the official schedule (for example lineup, scorers, and half-time score). | Cannot faithfully populate the sample shape without another approved source or missing-field rule. | Inspect official data first; get explicit approval for the handling rule before mapping/export. |
| “Endpoint” may mean a URL rather than a match JSON record. | Output contract and UI may be wrong if semantics are guessed. | Resolve before endpoint generation or export implementation. |
| Example has no match identifier. | Deduplication and exact schedule reconciliation may be ambiguous. | Agree on an identity rule grounded in actual official fields. |
| Browser cross-origin or source access restrictions. | Browser-only retrieval may fail. | Validate first; evaluate a constrained server-side adapter only for permitted access. |
| No application scaffold or dependency metadata exists. | Versions, commands, and architecture conventions are not established. | Approve framework, then scaffold and pin compatible supported versions as a separate task. |

## 15. Decisions requiring approval

1. Confirm the web-application format and whether Angular with TypeScript is an acceptable framework proposal.
2. Define whether “API endpoint” is a JSON record/response or an HTTP URL/path; if a URL, supply the route contract.
3. Define behavior for schedule fields absent from the official source, including whether incomplete records may be exported and how absent values are encoded.
4. Approve an identity/deduplication rule after official schedule fields can be inspected.
5. Confirm whether both men's and women's competitions and all tournament phases are in scope.
6. Confirm whether a constrained server-side adapter is acceptable if browser access is not viable, provided it accesses only the official source through a permitted method.
7. Decide whether the bonus comparison feature is in scope and provide API details if so.
8. Approve deterministic ordering details, including timezone interpretation and tie-breaking, after actual schedule data is available.
