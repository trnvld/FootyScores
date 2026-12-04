# Product Specification

- **Status:** Approved
- **Last updated:** 2026-12-04

## 1. Overview

FootyScores is a QA-facing tool for generating and reviewing reference match records for the Paris 2024 Olympic football competition. Records are to be derived from the official Olympic competition schedule and follow the structure shown in `docs/example.json`. The intended output supports automated validation of the FootyScores API.

The user has confirmed that each generated “API endpoint” is a match JSON object with the structure shown in `docs/example.json`, not a URL or route. The user has also confirmed that exporting multiple matches uses a top-level JSON array.

## 2. Problem and goals

QA engineers need a repeatable way to obtain official Olympic football match data, review the data used for each generated reference, and export the results in JSON for API tests.

Goals:

- Include all and only football matches in the Paris 2024 Olympic Games competition schedule.
- Generate consistent records that match the sample's structure.
- Make generated records easy to inspect and export.
- Keep output reproducible and visibly report missing or unusable source data.

## 3. Target users

- QA engineers validating the FootyScores public API.

## 4. Scope

### In scope

- User-triggered loading and processing of the official Olympic schedule.
- Identification and processing of football matches only.
- Generated match records conforming to the structure in `docs/example.json`.
- Visual review of matches, generated records/endpoints, and source match data.
- JSON export suitable for automated tests.
- Deterministic output and clear loading, empty, and error states.
- Documentation of retrieval/parsing, ordering, and assumptions or source-data limitations.

### Out of scope

- Implementing the FootyScores API itself.
- Automatically comparing results against the tested API; this is a bonus and requires additional API details.
- Using fabricated match data or silently substituting another data source.
- Defining an API URL/path; the approved output is a match JSON object, not a request URL.
- Application implementation during this discovery/specification stage.

## 5. User journeys and workflows

1. A QA engineer opens the tool and initiates loading and generation.
2. The tool retrieves schedule data from the specified official source and processes football matches.
3. The user reviews the generated entries and the source match data used to create each entry.
4. The user exports the generated results as JSON for automated testing.
5. If data cannot be retrieved or processed, the tool clearly reports the state rather than presenting incomplete results as complete.

## 6. Functional requirements

| ID | Requirement | Priority | Acceptance criteria | Source / traceability |
|---|---|---|---|---|
| FR-001 | Provide an interface through which a user can operate the solution. | Must | The application is accessible through its selected user interface. | `docs/project-description.md`, “Acceptance Criteria — Functionality” |
| FR-002 | Allow the user to trigger schedule loading and endpoint/record generation through the interface. | Must | A user action starts loading and generation; the resulting state is visible. | Assignment, task description and acceptance criteria |
| FR-003 | Retrieve match data from the official Paris 2024 Olympic competition schedule. | Must | Data provenance is the specified official source; retrieval failures are surfaced, not silently replaced with another source. | Assignment, “Data Source” |
| FR-004 | Identify and process football (soccer) matches only. | Must | Non-football schedule entries are excluded; football entries are included. | Assignment, “Data Source” |
| FR-005 | Generate one match JSON object per football match using the same structure as `docs/example.json`. | Must | Each object has the sample's root fields and nested structure: `competition` (`name`, `season`, `round`), `venue` (`name`, `city`), `kickoff`, `status`, `teams` (`home`, `away`), `score` (`home`, `away`, `halfTime` with `home` and `away`), `scorers`, and `lineups` (`home` and `away`, each with `team`, `formation`, `coach`, `startingXI`, and `bench`). Nested scorer and player entries follow the object shapes shown in the sample. “Endpoint” means this JSON object, not a URL. | Assignment, “Endpoint Generation”; `docs/example.json`; user decision |
| FR-006 | Represent every scheduled football match exactly once. | Must | Reconciliation against the official football schedule identifies no omitted or duplicated match records. | Assignment, “Endpoint Generation” |
| FR-007 | Display generated matches together with their generated endpoints/records. | Must | A user can review a list of the processed football matches and corresponding generated output. | Assignment, “Functionality” and “User Experience” |
| FR-008 | Let users inspect the match data used to build each output. | Must | For a selected displayed result, its source-derived match data is inspectable. | Assignment, “User Experience” |
| FR-009 | Export generated results as machine-readable JSON. | Must | The user can initiate export and obtain syntactically valid JSON as a top-level array of the generated match objects. | Assignment, “Functionality” and “Submission Requirements”; user decision |
| FR-010 | Show loading, empty, and error states clearly. | Must | Loading, a valid empty result, and retrieval/parsing failure each have distinguishable user-visible states; failures are not represented as a successful complete result. | Assignment, “User Experience” |
| FR-011 | Document the data retrieval/parsing method, output ordering, and assumptions about missing or inconsistent schedule data. | Must | Project documentation answers all three topics and identifies unresolved behavior rather than presenting it as settled. | Assignment, “Submission Requirements” |
| FR-012 | Optionally compare generated JSON with the tested API. | Bonus | Only included if separately approved and API access details are supplied; comparison results and failures must be distinguishable. | Assignment, “Bonus” |

## 7. Non-functional requirements

| ID | Requirement | Acceptance criteria | Source / traceability |
|---|---|---|---|
| NFR-001 | Generation is deterministic. | Repeating generation with identical input produces identical records and ordering. | Assignment, “Deterministic Output” |
| NFR-002 | Output ordering is predictable and documented. | The default ordering rule is documented and repeated runs produce that order. Chronological date/kickoff order is the assignment's example, not yet an approved rule. | Assignment, “Deterministic Output” and “Submission Requirements” |
| NFR-003 | Results are reviewable and output is suitable for automated tests. | The interface exposes the generated result clearly, and export is valid machine-readable JSON. | Assignment, “Functionality”, “User Experience”, and “Submission Requirements” |
| NFR-004 | Source-data limitations are transparent. | Missing, inconsistent, or unparseable information is not silently fabricated or substituted; the user sees relevant limitations or errors. | User instruction; assignment's assumption-documentation and error-state criteria |

No separate throughput, availability, supported-browser, or retention targets are stated in the assignment; these are not introduced as requirements here.

## 8. Business rules

- The required schedule source is `https://stacy.olympics.com/en/paris-2024/competition-schedule`.
- Only football (soccer) matches are in the output.
- The output record structure is derived from the literal JSON shape in `docs/example.json`; its LaLiga values are sample data and must not be reused as Olympic match data.
- Each generated endpoint is one match JSON object; the exported collection is a top-level array.
- Output must cover all matches without duplicates or omissions.
- Identical input must produce identical output, including order.
- An unavailable source value must not be invented. How the tool handles a missing field needed by the sample structure remains an open product decision.

## 9. Data requirements

The example's JSON object shape defines each generated endpoint, and the approved export is a top-level array of those objects.

### Source investigation

The specified official schedule URL was requested during discovery. Both the page fetch and a standard HTTP header request returned **403 Forbidden**. No schedule content was available to inspect in this environment, so this specification does not claim to have confirmed the page's actual markup, embedded data, filters, pagination, event labels, or field coverage.

This prevents verification of:

- Whether the schedule is delivered as static HTML, client-rendered content, or a separately exposed data feed.
- How football and men's/women's competition entries are labeled and distinguished.
- Whether all match records and results can be retrieved in one response or require filtering/pagination.
- The schedule's exact date/time format and timezone conventions.
- Which example fields are present in the official schedule.

The observed 403 is an immediate retrieval risk, not evidence that the official source is permanently inaccessible to the eventual application. A deployment-time retrieval method must be tested against the actual source without silently substituting non-official data.

### Record structure derived from `docs/example.json`

The example is one JSON match object, with these fields and nesting:

```text
competition: name, season, round
venue: name, city
kickoff
status
teams: home, away
score: home, away, halfTime: home, away
scorers[]: team, player, minute, assist, type (the second example scorer has no assist)
lineups:
  home, away:
    team, formation, coach, startingXI[], bench[]
    startingXI[] and bench[] entries: name, number, position
```

The sample uses strings for names, labels, and kickoff; numeric values for score, scorer minute, and player number; arrays for scorers and players. It provides no match identifier, endpoint URL, route template, or missing-value convention. It demonstrates that `assist` is not present on every scorer entry, but does not define optionality for other fields or null handling.

The competition, venue, score, scorers, and lineup values in the sample are LaLiga/Real Madrid/Sevilla example content. They are schema examples only and are not Olympic match facts.

## 10. Edge cases and failure states

- Official source returns an access error or is unavailable (403 was observed during discovery).
- Source page structure or embedded representation changes.
- Schedule entries are incomplete, malformed, or missing values needed by the sample structure.
- Classification labels do not clearly identify football, or entries cannot be classified with confidence.
- Same-time or otherwise ambiguous events challenge deterministic ordering or deduplication.
- The schedule contains multiple football competitions/categories; the intended all-match scope must be reconciled against the official schedule.
- JSON export is attempted when no results exist or after a failed/incomplete load.
- Schedule values and `example.json` fields do not align, especially for scores, half-time scores, scorers, venue, and lineups.

## 11. Application-format evaluation

| Format | Fit to acceptance criteria | Constraints and risks |
|---|---|---|
| Web application | Strong fit: naturally provides a visible interface, user-triggered loading, a reviewable results list, inspectable match details, and JSON export. Broadly accessible without a browser-specific installation. | Direct browser retrieval may be blocked by cross-origin policy or the source's access controls; the observed 403 means retrieval architecture cannot yet be validated. |
| Chrome extension | Strong fit for a graphical interface, user-triggered workflows, and export; could be convenient if QA work is already browser-based. | Chrome-only distribution and permissions add scope; a content-script approach depends on the source page and extension permissions. No requirement currently needs browser integration. |
| CLI | Can provide repeatable processing and excellent machine-readable export; a terminal can report progress and errors. | Least direct fit for the explicit visual-review and inspectable-match-data criteria. A terminal UI could meet some interface needs, but would need additional design to make comparison/review clear. |

**Recommendation:** a web application is the best fit for the stated acceptance criteria because the primary workflow emphasizes a user interface, visual review, inspectable source data, and JSON export. This recommendation is conditional on validating a compliant retrieval path for the official schedule; if browser access is not feasible, compare a small server-side retrieval component or revisit the application format during technical planning. This is a recommendation, not an approved stack or implementation decision.

## 12. Open questions

1. How should the tool represent sample fields that the official schedule does not provide: omit them, use `null`, flag the record as incomplete, or block export? The assignment does not define this.
2. What constitutes a unique match for deduplication and reconciliation? The example has no match ID, and no composite-key rule is supplied.
3. Should “every football match” include both men's and women's competitions and every competition phase shown in the official schedule? The broad assignment wording suggests full coverage, but exact schedule categories could not be inspected.
4. If the official site continues to return 403 to the chosen runtime, is a different access method on the same official source acceptable? No alternative source is assumed.
5. Is the bonus API comparison in scope? If so, what API base URL, authentication, comparison contract, and expected mismatch behavior apply?
6. Which timezone interpretation and tie-breaker should define the default ordering when schedule entries have equivalent or ambiguous kickoff values?

## 13. Assumptions

- No behavior is assumed for resolving the open questions above.
- The supplied sample's content is illustrative, not Olympic match data.
- Official schedule content and field availability remain unverified because the required URL returned 403 during discovery.
- The proposed web-application format remains subject to user approval and technical validation.
