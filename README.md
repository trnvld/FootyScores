# FootyScores

FootyScores is a QA review tool for generating reference JSON objects for the 58 finished men's and women's football fixtures at the Paris 2024 Olympic Games. It reads official Olympic schedule data and produces records shaped like [`docs/example.json`](docs/example.json). The expected “API endpoint” is the JSON object itself; this project does not define an HTTP method or API route.

## Run locally

Use the Node.js and npm versions recorded in [`specs/technical-plan.md`](specs/technical-plan.md). From the repository root:

```sh
cd web
npm ci
npm start
```

Open `http://localhost:4200/`, then choose **Load schedule and generate records**. The app fetches the official sources from the browser. Run the tests and production build from `web/`:

```sh
npm test -- --watch=false
npm run build
```

## Review and export

Select a match in **Matches** to review its generated record, the source facts, and the official JSON request URLs used for that match. The source URLs are provenance only; they are not added to the generated record or exports.

- A complete match can be downloaded from its detail header as one JSON object.
- An incomplete match displays a warning and its **Generated record** with unavailable values set to `null`; it can also be downloaded as one JSON object.
- **Download JSON** is available when every eligible match is complete. If some matches are incomplete, **Download partial JSON** contains complete records only and reports excluded event-unit codes.
- **Download all matches** exports one object for each of the 58 eligible event units. It preserves available values and known-empty arrays, writes unavailable fields or arrays as `null`, and uses an all-null-shaped object when an eligible event unit has no unique source candidate. Ineligible event units are excluded.
- The internal event-unit code is used for reconciliation and filenames, not inserted into match objects. Source request URLs are not included in downloaded JSON.

The null-filled collection preserves generation order for source-backed candidates: valid kickoff instants first, ascending with event-unit code as a tie-breaker; candidates without a valid kickoff follow in event-unit-code order. Placeholders without a source candidate are appended in lexical event-unit-code order.

## How data is retrieved and parsed

The application reads data from the [official Paris 2024 competition schedule](https://stacy.olympics.com/en/paris-2024/competition-schedule) using browser-side requests to the Olympic site's JSON resources. Requests omit credentials, use CORS, and reject redirects; no proxy, custom headers, or cookies are used.

### Retrieval sequence

1. Fetch the official main schedule grid and football start list in parallel.
2. Read the grid's `competition_schedule` entries and retain only rows with the official `FBL` discipline code. Read the start list's `schedules` entries and retain finished football fixtures, identified by their unique event-unit codes.
3. Fetch one official day-schedule JSON for each distinct match date. Join its units to the start-list matches by event-unit code, and check that kickoff times, categories, and team codes agree.
4. Fetch each joined fixture's official match-result JSON. Requests are made in batches; each response is checked against the expected event-unit code and kickoff before mapping.

The start list contains 60 football entries: 58 finished fixtures and two rescheduled medal placeholders without teams. The app expects the 58 finished fixtures and two placeholders; unexpected counts, duplicate codes, unmatched schedule units, or source mismatches are reported as errors rather than silently accepted. Official request URLs used for each match are shown in the UI as provenance, separate from generated records.

### Parsing and mapping

- The start list supplies the fixture code, gender/category, kickoff timestamp, and the two ordered teams. The day schedule supplies the phase, venue/location, and matching team entries.
- For each result, the mapper reads final and half-time scores from the official periods; coaches, athletes, jersey numbers, positions, and starter markers from the team entries; and scorer/assist facts from play-by-play events.
- Team formations are read from `results.items[].eventUnitEntries`, selecting `eue_code: "FORMATION"` and matching each value to the corresponding official `teamCode`.
- The first ordered official team maps to `teams.home` and its lineup; the second maps to `teams.away`. This is a schema mapping, not a claim of home advantage.
- The mapped fields follow the exact nested JSON shape in [`docs/example.json`](docs/example.json). Official timestamps are retained with their explicit UTC offset. Stoppage notation is converted to elapsed minutes; penalty actions map to `penalty`, other goals to generic `goal`, and unsupported distinctions such as `header` are not inferred. The optional `assist` property is omitted when no assist is present.

## Ordering and missing-data assumptions

Matches with valid kickoff timestamps are ordered by the represented instant, ascending, with event-unit code as the lexical tie-breaker. Candidates with invalid or missing kickoff timestamps follow in event-unit-code order. In the null-filled collection, eligible placeholders with no unique source candidate follow all source-backed candidates in lexical event-unit-code order.

The parser does not infer unavailable facts. Missing or ambiguous required values mark a match incomplete, keep its available facts reviewable, and appear as `null` in the incomplete match's generated record and null-filled downloads. A known-empty array remains `[]`. An eligible event unit with no unique source candidate gets an all-null-shaped record; it is still included in the all-match export. The regular full and partial exports remain complete-record-only.

If a source request fails or its structure is unsupported, the app surfaces the error rather than substituting another source. Other sports are excluded using official discipline metadata. The browser's local display timezone is not used for sorting.

## Limitations

- Access to the official JSON feeds may depend on the browser environment. The app surfaces access failures and does not bypass access controls or fall back to another data source.
- The parser validates the observed official response structures. Formation extraction is fixture-tested but has not been live-validated against all 58 result responses.
- The optional API comparison bonus is not implemented because no tested API URL, authentication, or comparison contract was supplied.
- No production deployment target is specified. Loaded source and generated records remain in browser memory; there is no persistence.

See [`specs/specification.md`](specs/specification.md) for the approved requirements and [`specs/technical-plan.md`](specs/technical-plan.md) for architecture, source research, and risks. The assignment and [`docs/example.json`](docs/example.json) are preserved as supplied.
