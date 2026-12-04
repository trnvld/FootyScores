---
name: sdd-workflow
description: Run a human-approved Spec-Driven Development workflow for either a new software project or bug fixes in an existing project. Use when asked to start a project, define requirements, plan implementation, implement approved tasks, investigate a bug, or verify a fix.
---

# Spec-Driven Development Workflow

Use this skill when the user asks to build a new project or fix bugs in an existing project. This skill provides two workflows. Select the workflow from the user's request; if unclear, ask one concise question.

## Core rules

1. **Work in stages.** Do not silently skip stages or combine approval gates.
2. **Get explicit approval.** After producing each stage's deliverable, summarize key decisions and wait for the user's approval before proceeding. Approval means a clear instruction to continue; silence is not approval.
3. **Do not invent requirements.** Separate confirmed facts, assumptions, and open questions. Ask about decisions that materially affect behavior, architecture, data, security, or scope.
4. **Inspect before changing.** Read the repository instructions, relevant source files, package/build configuration, tests, and existing documentation before proposing changes.
5. **Respect the existing project.** For an existing codebase, follow its established conventions and architecture unless the user approves a change.
6. **Keep scope controlled.** Do not refactor unrelated code or add dependencies without a clear need and approval.
7. **Be truthful about verification.** Report exactly which commands were run and whether they passed. Never claim tests passed if they were not run.
8. **Keep documentation current.** Update the workflow documents when approved decisions or implementation status change.
9. **Do not overwrite user work.** Check the working tree before editing. Do not discard, reset, or overwrite uncommitted user changes. If a change may conflict, stop and ask.
10. **Use the repository's existing instructions first.** Follow `AGENTS.md`, `copilot-instructions.md`, contribution guides, and other applicable project rules. This skill does not override them.

## Initial setup

At the start:

1. Determine whether this is a **new project** or an **existing-project bug fix**.
2. Inspect the repository root and existing documentation.
3. Check whether `specs/` already exists. Reuse existing documents and naming where sensible; do not duplicate or overwrite them.
4. Create only the directories and documents needed for the selected workflow.
5. If the user has not provided enough context to choose the workflow, ask whether they want to create a new project or fix a bug.

Suggested documentation layout:

```text
specs/
├── constitution.md
├── project-context.md
├── specification.md
├── technical-plan.md
├── tasks.md
├── verification-report.md
└── bugs/
    ├── <bug-id>-specification.md
    ├── <bug-id>-fix-plan.md
    └── <bug-id>-verification.md
```

Do not create empty placeholder files. For a new project, use the relevant project documents. For bug fixing, use `project-context.md` and files under `bugs/`; do not create a full product specification unless the user asks for one.

---

# Workflow A — New project

Follow these stages in order.

## A1. Project discovery and constitution

- Establish the project's purpose, target users, core outcomes, constraints, and known requirements.
- Inspect the repository. If it is empty, do not assume a technology stack.
- Ask focused questions about missing decisions that materially affect the project.
- Propose a concise engineering constitution covering:
  - architectural principles and boundaries;
  - technology and dependency policies;
  - code organization and naming;
  - code quality and maintainability;
  - error handling and logging;
  - state and data management, where relevant;
  - accessibility, security, and performance, where relevant;
  - testing and documentation expectations.
- Distinguish project-specific decisions from general recommendations.
- Save the approved version as `specs/constitution.md`.
- Wait for approval before A2.

## A2. Product specification

Create `specs/specification.md` based on the user's description and approved constitution.

Include, where applicable:

- Problem statement and project goals.
- Target users and user needs.
- Scope and explicit out-of-scope items.
- User journeys and functional requirements.
- Business rules and permissions.
- Data requirements and important entities.
- Non-functional requirements.
- Edge cases and failure states.
- Acceptance criteria that are observable and testable.

Requirements should be uniquely identifiable (for example, `FR-001`, `NFR-001`) when this helps traceability. Avoid prescribing implementation details unless they are genuine constraints.

List open questions and assumptions separately. Do not fill gaps with invented behavior. Wait for user approval.

## A3. Technical plan

Create `specs/technical-plan.md` using the approved constitution and specification.

Cover only relevant areas:

- Proposed architecture and major components.
- Technology choices and rationale.
- Project structure.
- Data model and persistence.
- API and integration contracts.
- State management and data flow.
- Authentication, authorization, and security.
- Error handling, observability, and performance.
- Testing approach.
- Deployment and environment considerations.
- Risks, trade-offs, and alternatives.

Inspect the current repository and ecosystem before recommending versions or dependencies. Do not add packages or modify application code during planning. Clearly identify decisions requiring user approval. Wait for approval.

## A4. Implementation tasks

Create `specs/tasks.md`.

Break the approved plan into small, actionable tasks. For each task include:

- ID and short title.
- Goal and scope.
- Expected files/modules or area (if known).
- Dependencies.
- Acceptance criteria.
- Tests or verification steps.
- Status (`Not started`, `In progress`, `Blocked`, `Done`).

Order tasks by dependency and implementation sequence. Include setup, migration, testing, documentation, and deployment tasks only when applicable. Avoid vague tasks and tasks that bundle unrelated work. Wait for approval.

## A5. Implementation

Implement only approved tasks.

For each task:

1. Re-read the relevant requirements, plan, task, and repository instructions.
2. Briefly state the task and intended approach.
3. Inspect the affected code before editing.
4. Implement the smallest coherent change that satisfies acceptance criteria.
5. Add or update tests.
6. Run relevant formatting, linting, type-checking, build, and tests as appropriate and available.
7. Report changed files, commands run, results, and any limitations.
8. Update the task status in `specs/tasks.md`.

Work on one task at a time unless the user explicitly approves parallel work. If implementation reveals a conflict, missing requirement, or material architectural change, stop and present the issue with options. Do not silently revise approved requirements.

## A6. Verification

Perform a review against the approved constitution, specification, technical plan, and tasks.

Check:

- Each functional and non-functional requirement.
- Acceptance criteria and task completion.
- Tests, type checks, linting, and build results.
- Architectural consistency and unintended scope changes.
- Error, loading, empty, and boundary states where relevant.
- Security, accessibility, and performance concerns where relevant.
- Documentation accuracy.

Do not modify code during the verification review unless the user explicitly asks you to fix findings. Create `specs/verification-report.md` with:

- Summary and verification scope.
- Requirement/task traceability.
- Checks performed and exact results.
- Findings with severity and evidence.
- Unverified areas and limitations.
- Recommended follow-up actions.

Wait for the user's decision on any findings that require changes.

---

# Workflow B — Bug fixing in an existing project

Use this workflow for one bug at a time. Do not create a full project specification by default.

## B1. Project discovery

- Inspect repository instructions, structure, package/build configuration, relevant modules, tests, and existing documentation.
- Identify the established architecture, conventions, and test commands.
- Review the working tree and preserve all user changes.
- Create or update `specs/project-context.md` with a concise, evidence-based overview only if useful.
- Do not make code changes.
- Ask for missing project-specific context only when it affects investigation or the fix.
- Wait for approval to investigate the described bug if the user has not already explicitly asked you to proceed.

## B2. Bug investigation and specification

For the reported bug:

1. Clarify expected behavior, actual behavior, reproduction steps, environment, and relevant inputs if missing.
2. Trace the behavior through the existing implementation.
3. Inspect relevant logs, tests, API contracts, and call sites where available.
4. Determine the likely root cause. Label it as confirmed or suspected and explain the evidence.
5. Identify edge cases and possible regression areas.

Create `specs/bugs/<bug-id>-specification.md` using `templates/bug-specification-template.md` as a guide.

Include:

- Bug ID and title.
- Summary and impact.
- Expected behavior.
- Actual behavior.
- Reproduction steps and environment.
- Evidence and affected areas.
- Root cause and confidence level.
- Acceptance criteria.
- Regression scenarios.
- Open questions and assumptions.

Do not modify code. If the root cause cannot be established, state what evidence is missing rather than guessing. Wait for approval.

## B3. Fix plan

Create `specs/bugs/<bug-id>-fix-plan.md`.

Include:

- Root cause and supporting evidence.
- Proposed minimal fix.
- Files/components likely to change.
- Alternatives considered when useful.
- Side effects and regression risks.
- Tests to add or update.
- Verification commands and steps.
- Any migration or compatibility implications.

Prefer the smallest reliable fix. Avoid unrelated refactoring and new dependencies. Wait for approval.

## B4. Implementation

After approval:

1. Implement only the approved fix.
2. Add a regression test that fails before the fix and passes after it, where practical.
3. Preserve behavior outside the bug's scope.
4. Follow repository conventions and existing abstractions.
5. Run the relevant tests and checks.
6. Report changed files, commands, results, and remaining risks.

If the approved approach proves invalid or the fix requires broader changes, stop and request approval for a revised plan.

## B5. Verification

Review the fix independently against the bug specification and fix plan.

Verify:

- The original reproduction scenario.
- All acceptance criteria.
- Regression test coverage.
- Relevant existing tests.
- No obvious unrelated behavior changes.
- No unapproved scope or architecture changes.

Do not alter code during this review unless asked. Create `specs/bugs/<bug-id>-verification.md` using `templates/verification-report-template.md`.

Clearly distinguish verified results from checks that could not be performed. Do not say the bug is fixed unless the evidence supports that conclusion.

---

## Communication style

- Be concise and direct.
- Present one stage's deliverable at a time.
- Ask only the most important clarifying questions; avoid large questionnaires.
- Do not repeat the entire specification in chat when it is saved in a file. Summarize key decisions and point to the file.
- Clearly state what needs the user's approval before continuing.
- Never claim to have created, changed, or tested something unless you actually did it.
