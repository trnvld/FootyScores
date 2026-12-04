# Project Constitution

- **Status:** Approved
- **Last updated:** 2026-12-04

## Project principles

- Build a dependable QA reference-data tool for Paris 2024 Olympic football matches.
- Treat the official Olympic competition schedule as the source of match facts and `docs/example.json` as the source of truth for the required record structure.
- Do not fabricate unavailable values or silently normalize conflicting or incomplete source data; make limitations visible and traceable.
- Preserve the supplied assignment and example files as source material.

## Architecture principles

- Keep retrieving schedule data, parsing/classifying matches, mapping records, and presenting/exporting results as separable responsibilities.
- Keep data transformation deterministic and make ordering explicit.
- Select the application format only after evaluating the approved acceptance criteria and user workflows.
- Do not introduce application code during specification or technical planning.

## Technology and dependency policy

- Do not assume a technology stack or add dependencies before the technical plan is reviewed.
- Prefer established, maintainable technologies and the smallest dependency set that meets approved requirements.
- Any required network or browser access must be assessed for compatibility with the chosen application format and the official source.

## Code organization and naming

- Organize implementation around clear domain responsibilities and use descriptive, consistent names.
- Keep source retrieval, domain data, and user-interface concerns distinguishable.

## Code quality and maintainability

- Prefer explicit, typed data contracts and validation at external-data boundaries.
- Keep transformations small, testable, and reproducible; avoid hidden fallbacks and implicit data loss.

## Error handling and logging

- Communicate loading, empty, parsing, and retrieval failures distinctly to the user.
- Report actionable errors without presenting partial or invalid data as complete.
- Avoid logging sensitive information; diagnostic output should be useful and proportionate.

## Data and state management

- Preserve source facts and provenance needed to review how a record was derived.
- Make missing, inconsistent, or unsupported values explicit; do not infer match values without an approved rule.
- Generated output must be deterministic for the same source input, with a documented ordering rule.

## Security and privacy

- Minimize permissions and data collection, especially if a browser extension is selected.
- Treat schedule content as untrusted external input and validate it before use.
- Do not transmit user data or schedule-derived data to unrelated services.

## Accessibility and performance

- The selected interface must be usable with keyboard navigation and assistive technologies.
- Clearly expose status, empty, error, and result states.
- Avoid unnecessary requests and keep retrieval/parsing responsive for the full competition schedule.

## Testing standards

- Test parsing, football-match classification, mapping to the example record shape, deterministic ordering, and export behavior.
- Include cases for missing, malformed, and inconsistent schedule data.
- Verify observable user-facing loading, empty, and error states.

## Documentation standards

- Document data retrieval and parsing, endpoint/record generation, ordering, assumptions, and limitations.
- Trace requirements and acceptance criteria to their source and describe unresolved questions separately.
- Preserve the original assignment and example JSON unchanged.

## Constraints and explicit exceptions

- Paris 2024 Olympic football matches are the requested dataset; the official Olympic Games competition schedule is the required source.
- `docs/example.json` is the structural reference for generated match output.
- Each generated endpoint is a match JSON object with the `example.json` structure; an export of multiple matches is a top-level JSON array.
- A web application is the recommended format; final format/framework selection remains subject to explicit approval.
- This workflow is planning and specification only unless implementation is explicitly approved later.

## Decisions requiring review

- Resolve how fields absent from the official schedule but present in the example structure should be represented.
- Confirm a permitted access method for the official schedule.
