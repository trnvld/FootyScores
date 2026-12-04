import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseTeamFormations } from '../src/formation-parser.js';
import { validateFormationRequest } from '../src/request-validation.js';

const fixtureUrl = new URL(
  '../../web/src/app/schedule-source/fixtures/paris-2024-verified.json',
  import.meta.url,
);
const fixture = JSON.parse(readFileSync(fixtureUrl, 'utf8'));
const eventUnit = fixture.day.units[0];
const requestEntry = {
  eventUnitCode: eventUnit.id,
  detailUrl: eventUnit.extraData.detailUrl,
  teams: eventUnit.competitors.map(({ code, name }) => ({ code, name })),
};

test('parses formations in the official Start List team order', () => {
  const teams = parseTeamFormations(
    fixture.teams.map(({ name }) => name),
    fixture.startListPage.text,
    fixture.startListPage.formations,
  );

  assert.deepEqual(teams, [
    { name: 'Argentina', formation: '4-4-2' },
    { name: 'Morocco', formation: '4-2-3-1' },
  ]);
});

test('rejects missing, malformed, or ambiguous formation data', () => {
  assert.throws(
    () => parseTeamFormations(['Argentina', 'Morocco'], 'Argentina Morocco', []),
    /Expected two formation labels/,
  );
  assert.throws(
    () =>
      parseTeamFormations(
        ['Argentina', 'Morocco'],
        'Argentina Formation 4-4-2 Morocco Formation 4-2-3-1',
        ['Formation 4-4-2', 'Formation unknown'],
      ),
    /Unrecognized formation label/,
  );
  assert.throws(
    () =>
      parseTeamFormations(
        ['Argentina', 'Morocco'],
        'Morocco Formation 4-4-2 Argentina Formation 4-2-3-1',
        ['Formation 4-4-2', 'Formation 4-2-3-1'],
      ),
    /do not align/,
  );
});

test('assigns identical formation labels by their position after each team', () => {
  const teams = parseTeamFormations(
    ['Team One', 'Team Two'],
    'Team One lineup Formation 4-4-2 Team Two lineup Formation 4-4-2',
    ['Formation 4-4-2', 'Formation 4-4-2'],
  );
  assert.deepEqual(teams, [
    { name: 'Team One', formation: '4-4-2' },
    { name: 'Team Two', formation: '4-4-2' },
  ]);
});

test('accepts a source-derived official detail route and rejects other hosts', () => {
  const [entry] = validateFormationRequest({ entries: [requestEntry] });
  assert.equal(entry.eventUnitCode, eventUnit.id);
  assert.equal(new URL(entry.detailUrl).origin, 'https://stacy.olympics.com');

  assert.throws(
    () =>
      validateFormationRequest({
        entries: [{ ...requestEntry, detailUrl: 'https://example.com/anything' }],
      }),
    /must be relative/,
  );
});

test('rejects non-football routes, malformed identities, and duplicate units', () => {
  assert.throws(
    () =>
      validateFormationRequest({
        entries: [{ ...requestEntry, detailUrl: '/en/paris-2024/results/athletics/men/final' }],
      }),
    /outside the approved/,
  );
  assert.throws(
    () => validateFormationRequest({ entries: [{ ...requestEntry, eventUnitCode: 'not-a-match' }] }),
    /Invalid official football event-unit code/,
  );
  assert.throws(
    () => validateFormationRequest({ entries: [requestEntry, requestEntry] }),
    /Duplicate event-unit code/,
  );
});
