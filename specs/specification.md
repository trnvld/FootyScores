# Product Specification

- **Status:** Approved
- **Last updated:** 2026-12-04

## 1. Overview

FootyScores is a QA-facing tool for generating and reviewing reference match records for the Paris 2024 Olympic football competition. Records are to be derived from the official Olympic competition schedule and follow the structure shown in `docs/example.json`. The intended output supports automated validation of the FootyScores API.

The user has confirmed that each generated “API endpoint” is a match JSON object with the structure shown in `docs/example.json`, not a URL or route. The user has also confirmed that exporting multiple matches uses a top-level JSON array.
For QA review, the interface will also show the official JSON request URLs used to build each match, separately from the generated object; these source URLs are not part of the match schema or export.

## 2. Problem and goals

QA engineers need a repeatable way to obtain official Olympic football match data, review the data used for each generated reference, and export the results in JSON for API tests.

Goals:

- Include all and only football matches in the Paris 2024 Olympic Games competition schedule.
- Generate consistent records that match the sample's structure.
- Make generated records easy to inspect and export.
- Make the official source requests behind each generated record transparent to QA.
- Keep output reproducible and visibly report missing or unusable source data.

## 3. Target users

- QA engineers validating the FootyScores public API.

## 4. Scope

### In scope

- User-triggered loading and processing of the official Olympic schedule.
- Identification and processing of football matches only.
- Generated match records conforming to the structure in `docs/example.json`.
- Visual review of matches, generated records/endpoints, and source match data.
- Display the official JSON request URLs used to construct each match, separately from its generated record.
- Allow users to download each complete match as its own JSON file.
- JSON export suitable for automated tests.
- Deterministic output and clear loading, empty, and error states.
- Documentation of retrieval/parsing, ordering, and assumptions or source-data limitations.

### Out of scope

- Implementing the FootyScores API itself.
- Automatically comparing results against the tested API; this is a bonus and requires additional API details.
- Using fabricated match data or silently substituting another data source.
- Defining the FootyScores API's HTTP method or route; the assignment asks for expected match JSON reference objects and provides no HTTP request contract.
- Application implementation during this discovery/specification stage.

## 5. User journeys and workflows

1. A QA engineer opens the tool and initiates loading and generation.
2. The tool retrieves schedule data from the specified official source and processes football matches.
3. The user reviews each generated entry, its source match data, and the official JSON request URLs used to create it.
4. The user downloads an individual match as a JSON object or exports complete results or all eligible results as a JSON array for automated testing; unavailable fields in the null-filled options are represented as `null`.
5. If data cannot be retrieved or processed, the tool clearly reports the state rather than presenting incomplete results as complete.

## 6. Functional requirements

| ID     | Requirement                                                                                                               | Priority | Acceptance criteria                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Source / traceability                                                      |
| ------ | ------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| FR-001 | Provide an interface through which a user can operate the solution.                                                       | Must     | The application is accessible through its selected user interface.                                                                                                                                                                                                                                                                                                                                                                                                                            | `docs/project-description.md`, “Acceptance Criteria — Functionality”       |
| FR-002 | Allow the user to trigger schedule loading and endpoint/record generation through the interface.                          | Must     | A user action starts loading and generation; the resulting state is visible.                                                                                                                                                                                                                                                                                                                                                                                                                  | Assignment, task description and acceptance criteria                       |
| FR-003 | Retrieve match data from the official Paris 2024 Olympic competition schedule.                                            | Must     | Data provenance is the specified official source; retrieval failures are surfaced, not silently replaced with another source.                                                                                                                                                                                                                                                                                                                                                                 | Assignment, “Data Source”                                                  |
| FR-004 | Identify and process football (soccer) matches only.                                                                      | Must     | Non-football schedule entries are excluded; football entries are included.                                                                                                                                                                                                                                                                                                                                                                                                                    | Assignment, “Data Source”                                                  |
| FR-005 | Generate one match JSON object per football match using the same structure as `docs/example.json`.                        | Must     | Each object has the sample's root fields and nested structure: `competition` (`name`, `season`, `round`), `venue` (`name`, `city`), `kickoff`, `status`, `teams` (`home`, `away`), `score` (`home`, `away`, `halfTime` with `home` and `away`), `scorers`, and `lineups` (`home` and `away`, each with `team`, `formation`, `coach`, `startingXI`, and `bench`). Nested scorer and player entries follow the object shapes shown in the sample. “Endpoint” means this JSON object, not a URL. | Assignment, “Endpoint Generation”; `docs/example.json`; user decision      |
| FR-006 | Represent every scheduled football match exactly once.                                                                    | Must     | Reconciliation against the official football schedule identifies no omitted or duplicated match records.                                                                                                                                                                                                                                                                                                                                                                                      | Assignment, “Endpoint Generation”                                          |
| FR-007 | Display generated matches together with their generated endpoints/records.                                                | Must     | A user can review a list of the processed football matches and corresponding generated output. Incomplete matches also display their null-filled generated record together with the incompleteness warning.                                                                                                                                                                                                                                                                                   | Assignment, “Functionality” and “User Experience”; user-requested addition |
| FR-008 | Let users inspect the match data used to build each output.                                                               | Must     | For a selected displayed result, its source-derived match data is inspectable.                                                                                                                                                                                                                                                                                                                                                                                                                | Assignment, “User Experience”                                              |
| FR-009 | Export generated results as machine-readable JSON.                                                                        | Must     | The user can initiate export and obtain syntactically valid JSON as a top-level array of the generated match objects.                                                                                                                                                                                                                                                                                                                                                                         | Assignment, “Functionality” and “Submission Requirements”; user decision   |
| FR-010 | Show loading, empty, and error states clearly.                                                                            | Must     | Loading, a valid empty result, and retrieval/parsing failure each have distinguishable user-visible states; failures are not represented as a successful complete result.                                                                                                                                                                                                                                                                                                                     | Assignment, “User Experience”                                              |
| FR-011 | Document the data retrieval/parsing method, output ordering, and assumptions about missing or inconsistent schedule data. | Must     | Project documentation answers all three topics and identifies unresolved behavior rather than presenting it as settled.                                                                                                                                                                                                                                                                                                                                                                       | Assignment, “Submission Requirements”                                      |
| FR-012 | Optionally compare generated JSON with the tested API.                                                                    | Bonus    | Only included if separately approved and API access details are supplied; comparison results and failures must be distinguishable.                                                                                                                                                                                                                                                                                                                                                            | Assignment, “Bonus”                                                        |
| FR-013 | Show the official source JSON request URLs used to build each generated match.                                            | Must     | Above each match JSON, the review UI shows the actual `grid`, `startList`, applicable `daySchedule`, and `result` request URLs separately from the generated match object; these URLs are not added to the object or exported array.                                                                                                                                                                                                                                                          | User-requested addition to TASK-011                                        |
| FR-014 | Download an individual match as a separate JSON file.                                                                     | Must     | The selected match has a header button that saves one JSON object matching `docs/example.json`, with a filename unique to its official event-unit code. Complete records retain their known values; incomplete records show a warning and replace unavailable fields with `null`.                                                                                                                                                                                                             | User-requested addition                                                    |
| FR-015 | Export every eligible match with unavailable values represented as `null`.                                                | Must     | A separate button downloads one top-level array containing exactly one object for each of the 58 eligible fixtures, including incomplete or unavailable candidates. Preserve known values and known-empty arrays; use `null` at unavailable field paths. Keep the existing full/partial complete-record exports unchanged.                                                                                                                                                                    | User-requested addition                                                    |

## 7. Non-functional requirements

| ID      | Requirement                                                        | Acceptance criteria                                                                                                                                                                                                                                                                                                                                                                                       | Source / traceability                                                            |
| ------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| NFR-001 | Generation is deterministic.                                       | Repeating generation with identical input produces identical records and ordering.                                                                                                                                                                                                                                                                                                                        | Assignment, “Deterministic Output”                                               |
| NFR-002 | Output ordering is predictable and documented.                     | Source-backed candidates with valid kickoff times are sorted by the represented instant (including its explicit offset), ascending, with event-unit code as the lexical tie-breaker. Candidates with invalid/missing kickoff times follow, ordered by event-unit code; null-filled placeholders with no unique candidate are appended in lexical event-unit-code order. Repeated runs produce that order. | Assignment, “Deterministic Output” and “Submission Requirements”; user decision  |
| NFR-003 | Results are reviewable and output is suitable for automated tests. | The interface exposes the generated result clearly, and export is valid machine-readable JSON.                                                                                                                                                                                                                                                                                                            | Assignment, “Functionality”, “User Experience”, and “Submission Requirements”    |
| NFR-004 | Source-data limitations are transparent.                           | Missing, inconsistent, or unparseable information is not silently fabricated or substituted; the user sees relevant limitations or errors. The null-filled export option is clearly identified and reports unavailable source values as `null`.                                                                                                                                                           | User instruction; assignment's assumption-documentation and error-state criteria |

No separate throughput, availability, supported-browser, or retention targets are stated in the assignment; these are not introduced as requirements here.

## 8. Business rules

- The required schedule source is `https://stacy.olympics.com/en/paris-2024/competition-schedule`.
- Only football (soccer) matches are in the output.
- Both men's and women's football competitions are in scope; the official inventory contains 32 finished men's and 26 finished women's fixtures.
- Only finished fixtures with teams are match records; exclude the two `VICTMEDAL` entries marked `RESCHEDULED` that have no teams.
- Identify each fixture by its unique official event-unit code, not by kickoff timestamp; distinct fixtures can share a start slot.
- For the neutral-site Olympic matches, map the official source's first ordered team item to `teams.home` (and its lineup) and the second to `teams.away` (and its lineup); this is a schema mapping, not a claim of home advantage.
- Store scorer minutes as numeric elapsed minutes; for example, official stoppage notation `45' +2` maps to `47`.
- Map scorer type to `penalty` when the official action identifies a penalty, and to generic `goal` for other goals; do not infer `open_play` or `header` from the inspected source.
- Obtain each team's formation from its official match-result JSON item at `results.items[].eventUnitEntries`, using the `eue_code: "FORMATION"` entry and matching by `teamCode`. If a value is missing or ambiguous, mark the match incomplete; do not open a detail page or infer a value.
- Map `competition.name` to the official page title (`Paris 2024 Olympics`), `competition.season` to `2024`, and `competition.round` to the official phase/round label for that match.
- Map the official `FINISHED` status to `FT` in the generated record, matching the sample's status convention.
- Map `venue.name` and `venue.city` from the official match's venue name and location label, preserving the source values.
- Keep all eligible matches and available source facts reviewable, even when some match records are incomplete.
- Show only official JSON requests actually used to retrieve source data; do not present an unrequested page link such as `detailPage` as a fetched request.
- Individual downloads contain one expected match object. Incomplete records remain downloadable with an explicit warning; only unavailable values are set to `null`.
- Preserve the existing full export (all records complete) and partial export (complete records only), with their current coverage reporting and no null substitution.
- Provide a separate null-filled aggregate export containing one object for each eligible event-unit code. Preserve source-backed values and known-empty arrays, set unavailable fields or arrays to `null`, and create an all-null-shaped record for an eligible event unit with no unique source candidate. Do not include ineligible event units.
- The output record structure is derived from the literal JSON shape in `docs/example.json`; its LaLiga values are sample data and must not be reused as Olympic match data.
- Each generated endpoint is one match JSON object; the exported collection is a top-level array.
- Compare generated internal event-unit codes against the eligible official inventory: every eligible code must appear exactly once, with no ineligible codes.
- Sort fixtures by the instant represented by the official kickoff timestamp (respecting its explicit offset), ascending; break equal-time ties by event-unit code in ascending lexical order. Do not use browser-local display time for ordering.
- In the all-match null-filled export, keep source-backed candidate order from generation (valid kickoff instants first, then invalid/missing kickoff candidates, with event-unit code as tie-breaker). For eligible codes with no candidate, append the all-null-shaped placeholders in lexical event-unit-code order.
- Identical input must produce identical output, including order.
- An unavailable source value must not be invented. Mark records missing required source data as incomplete and apply the approved full/partial policy for the existing exports; the explicitly labelled null-filled exports represent unavailable values with `null`.

## 9. Data requirements

The example's JSON object shape defines each generated endpoint, and the approved export is a top-level array of those objects.

### Source-request provenance in the review UI

For each displayed match, show the actual official JSON request URLs used to retrieve its source data (`grid`, `startList`, the applicable `daySchedule`, and `result`) above the generated JSON. Clearly label these as official-source requests, not requests to the FootyScores API. Keep the provenance display outside the generated match object and exported JSON array so the `docs/example.json` response shape remains unchanged.

### Source investigation

The specified schedule page was opened in headed Playwright Chromium (`headless: false`) without custom headers or cookies. The page returned HTTP 200 and made its normal same-origin data requests, including `SCH_MainGridUnits~comp=OG2024~lang=ENG.json`, which returned HTTP 200, `application/json`, and 875,630 bytes. Standard HTTP clients and headless Chromium had returned 403 for the page/resource. The successful headed-browser observation establishes a workable discovery method, but does not yet prove retrieval from the eventual application's runtime.

The page's initial load also requested these official resources:

- `/OG2024/locales/eng/labels.json`
- `/OG2024/data/GLO_Languages.json`
- `/OG2024/assets/configuration/competitions.json`
- `/OG2024/assets/routes/eng/routes.json`
- `/OG2024/assets/urls_OG2024/SRM_URL_EN.json`
- `/OG2024/data/CIS_H1~comp=OG2024.json`
- `/OG2024/data/GLO_Disciplines~comp=OG2024~lang=ENG.json`
- `/OG2024/data/GLO_SportCodes~comp=OG2024~lang=ENG.json`
- `/OG2024/data/MIS_NOCS~comp=OG2024~lang=ENG.json`
- `/OG2024/data/MIS_ParticipantNames~comp=OG2024~lang=ENG.json`
- `/OG2024/data/SCH_MainGridUnits~comp=OG2024~lang=ENG.json`

The `GLO_Disciplines` metadata maps `FBL` to `Football`. The schedule resource has root key `competition_schedule`, an array of 3,894 rows. A football row has `discipline.code`, `medalEventCount`, `liveEventCount`, `dateTime`, and `event`; `event` has `description`, `longDescription`, `order`, and `code`. Filtering on the verified discipline code `FBL` yields 58 rows: 32 described as `Men` and 26 as `Women`. Their event codes are `FBLMTEAM11------------` and `FBLWTEAM11------------`. The timestamps are ISO 8601 strings with `+02:00` offsets, spanning `2024-07-24T15:00:00+02:00` through `2024-08-10T17:00:00+02:00`.

The 58 grid rows contain only 37 distinct row objects; 21 are repeated copies. They have no match identifier or team/result details, so this grid alone cannot establish unique fixtures. After the user authorized inspection of football-specific links and their requests on the same official site, the football schedule page and a match-detail page were opened. The page's natural requests exposed richer schedule/result data:

- The football page requests `/srm/data/oly/schedule/day/ENG/<date>.json`. Its `units` entries include a unique `id`, discipline/gender/event/phase metadata, start/end timestamps, status, venue/location, competitors, and an `extraData.detailUrl` for the official match page.
- `SCH_StartList~comp=OG2024~disc=FBL~lang=ENG.json` contains 60 unique event-unit codes: 33 Men and 27 Women. Fifty-eight have status `FINISHED` and two `VICTMEDAL` entries have status `RESCHEDULED` and no teams. The 58 finished entries split into 32 Men and 26 Women; the two empty entries are medal placeholders, not identified fixtures.
- The 58 grid rows reconcile exactly with the 58 finished start-list entries when grouped by start timestamp and Men/Women category: both sources have 37 groups and no count differences. Thus repeated grid rows represent multiple distinct event units sharing a start slot; use each detailed event-unit `code` as the per-match identity rather than deduplicating on timestamp.
- An official match-detail page naturally requests `RES_ByRSC_H2H~comp=OG2024~disc=FBL~rscResult=<event-unit-code>~lang=ENG.json`. The observed `results` object includes status, event unit/phase, schedule (start time, venue, location), periods, play-by-play, and two team items. Team items contain the team and result, coaches, athletes, and `eventUnitEntries`; athlete records include names, shirt numbers, position entries, and a `STARTER` flag.
- In the inspected match, `periods` exposed half-time and total scores, while play-by-play goal actions exposed `pbpa_Result`, `pbpa_When`, team/player references, and scorer/assist roles. The official result JSON includes each team's formation as an `eventUnitEntries` entry with `eue_code: "FORMATION"` and the value in `eue_value`. The supplied result payload and saved Argentina–Morocco fixture confirm `4-4-2` and `4-2-3-1`; coverage across all 58 result payloads is not yet verified.
- The competition configuration includes code `OG2024`, `Europe/Paris`, and path `paris-2024`, but not explicit `competition.name` or `season` properties. The page title identifies Paris 2024 Olympics.

The Angular application runtime was later verified to retrieve the main grid, start list, a day schedule, and a result JSON without custom headers or cookies. A direct external fetch of a known result URL returned HTTP 403; no access-control workaround is used. The rendered match time changed with the browser's configured timezone while the raw schedule timestamp remained fixed; generated `kickoff` should use the source ISO timestamp, not localized display text.

The official source identifies 58 finished fixtures and the inventory reconciles with the grid by start-slot/category counts, but only one match-detail response has been inspected in depth; all-fixture field consistency still requires validation. The approved scope includes both men's and women's fixtures and excludes the two empty medal placeholders. Mapping decisions for team order, stoppage-time minutes, scorer types, formations, competition labels, and missing values are documented below. Do not infer or fabricate unavailable values.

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

The sample uses strings for names, labels, and kickoff; numeric values for score, scorer minute, and player number; arrays for scorers and players. It provides no match identifier, endpoint URL, route template, or missing-value convention. By approved rule, `scorers[].assist` is the only optional key; every other field in the sample structure is required. An empty array is valid only when the official source confirms there are no entries; missing required data is not represented as an empty value, `null`, or an empty string.

The competition, venue, score, scorers, and lineup values in the sample are LaLiga/Real Madrid/Sevilla example content. They are schema examples only and are not Olympic match facts.

### Approved source-to-record mapping

| Output path                                  | Official source and mapping rule                                                                                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `competition.name`                           | Use the official page title, `Paris 2024 Olympics`.                                                                                                                |
| `competition.season`                         | Use `2024`, the year in the official competition title.                                                                                                            |
| `competition.round`                          | Use the official phase/round label for the match.                                                                                                                  |
| `venue.name`, `venue.city`                   | Use the official venue name and location label verbatim.                                                                                                           |
| `kickoff`                                    | Use the official ISO start timestamp verbatim, including its offset.                                                                                               |
| `status`                                     | Map official `FINISHED` to `FT`.                                                                                                                                   |
| `teams.home`, `teams.away`                   | Map the first and second ordered official team items, respectively; this does not assert home advantage. Use the same order for `lineups.home` and `lineups.away`. |
| `score.home`, `score.away`                   | Use the full-time result for the corresponding ordered team.                                                                                                       |
| `score.halfTime.home`, `score.halfTime.away` | Use the first-half period result for the corresponding ordered team.                                                                                               |
| `scorers[]`                                  | Include one entry per official goal action, with source-linked team and player names. Map an official assist when present; omit `assist` when the source has none. |
| `scorers[].minute`                           | Store numeric elapsed minutes; e.g., `45' +2` becomes `47`.                                                                                                        |
| `scorers[].type`                             | Use `penalty` when identified as a penalty by the official action; use generic `goal` for other goals. Do not infer `open_play` or `header`.                       |
| `lineups.<side>.team`                        | Use the corresponding ordered team name.                                                                                                                           |
| `lineups.<side>.formation`                   | Read the matching team's official `FORMATION` event-unit entry from the result JSON.                                                                               |
| `lineups.<side>.coach`                       | Use the official coach value for that team.                                                                                                                        |
| `lineups.<side>.startingXI[]`                | Use official roster athletes marked `STARTER`.                                                                                                                     |
| `lineups.<side>.bench[]`                     | Use the other athletes listed in the official match roster.                                                                                                        |
| `startingXI[]` / `bench[]` player fields     | Use official player name, shirt number, and displayed position; preserve source labels.                                                                            |

Keep the event-unit code as internal identity and coverage data; do not add it or other fields to the generated record. Every sample field is required except `scorers[].assist`. Missing required source data marks that match incomplete. Keep all matches and their available facts reviewable; enable full export only when all 58 are complete. When some are incomplete, allow a clearly labelled partial export containing complete records only, and report included/excluded counts and excluded event-unit codes in the interface. Do not add a completeness flag or diagnostics to the JSON object or array.

## 10. Edge cases and failure states

- Official source access differs by runtime: standard clients and headless Chromium returned 403, while the headed browser pages and their natural data requests returned 200.
- Source page structure or embedded representation changes.
- Schedule entries are incomplete, malformed, or missing values needed by the sample structure.
- Classification labels do not clearly identify football, or entries cannot be classified with confidence.
- Repeated identical grid rows contrast with 60 unique detailed event-unit codes; the two empty medal placeholders are excluded from match output.
- Some result JSON payloads may omit, duplicate, or change the `FORMATION` entry; affected matches must remain incomplete and reviewable.
- Browser-local time rendering, stoppage-time notation, and the sample's home/away and scorer-type fields have approved mapping rules; tests must ensure they are applied without altering source facts.
- JSON export is attempted when no results exist or after a failed/incomplete load.
- The source and sample differ in field semantics: stoppage time is textual while the sample minute is numeric, and source goal types are less specific than some sample examples. The approved mappings preserve only source-supported distinctions.

## 11. Application-format evaluation

| Format           | Fit to acceptance criteria                                                                                                                                                                                     | Constraints and risks                                                                                                                                                                                                                |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Web application  | Strong fit: naturally provides a visible interface, user-triggered loading, a reviewable results list, inspectable match details, and JSON export. Broadly accessible without a browser-specific installation. | The Angular runtime has retrieved official schedule and result JSON. Some standard/headless discovery requests returned 403; source access and formation-field coverage can change and must fail visibly rather than use a fallback. |
| Chrome extension | Strong fit for a graphical interface, user-triggered workflows, and export; could be convenient if QA work is already browser-based.                                                                           | Chrome-only distribution and permissions add scope; a content-script approach depends on the source page and extension permissions. No requirement currently needs browser integration.                                              |
| CLI              | Can provide repeatable processing and excellent machine-readable export; a terminal can report progress and errors.                                                                                            | Least direct fit for the explicit visual-review and inspectable-match-data criteria. A terminal UI could meet some interface needs, but would need additional design to make comparison/review clear.                                |

**Recommendation:** a web application is the best fit for the stated acceptance criteria because the primary workflow emphasizes a user interface, visual review, inspectable source data, and JSON export. The web format and Angular with TypeScript were approved for the scaffold in TASK-005, and the Angular runtime has retrieved the required official JSON resources.

## 12. Open questions

1. Is the bonus API comparison in scope? If so, what API base URL, authentication, comparison contract, and expected mismatch behavior apply?

## 13. Assumptions

- No behavior is assumed for resolving the open questions above.
- The supplied sample's content is illustrative, not Olympic match data.
- Official schedule/result JSON access from the Angular runtime is verified. Formation extraction is confirmed for the supplied Argentina–Morocco result, but field consistency across all 58 result payloads remains unverified.
- The web-application format and Angular with TypeScript are approved.
