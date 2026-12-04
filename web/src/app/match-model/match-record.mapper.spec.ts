import fixture from '../../../../docs/example.json';
import verifiedSource from '../schedule-source/fixtures/paris-2024-verified.json';
import type {
  OfficialMatchCandidate,
  JsonObject,
  OfficialScheduleInventory,
} from '../schedule-source/official-source.models';
import {
  parseOfficialDaySchedule,
  parseOfficialFormations,
  parseOfficialGrid,
  parseOfficialStartList,
} from '../schedule-source/official-source.parsers';
import {
  compareByKickoffAndCode,
  generateMatchRecords,
  validateMatchRecord,
} from './match-record.mapper';

const startList = parseOfficialStartList(verifiedSource.startList);
const daySchedule = parseOfficialDaySchedule(verifiedSource.day);
const sourceMatch = startList.matches.find(
  (match) => match.eventUnitCode === daySchedule.units[0].eventUnitCode,
);
const dayUnit = daySchedule.units[0];

if (!sourceMatch) {
  throw new Error(`Fixture start-list entry is missing: ${dayUnit.eventUnitCode}`);
}

const formationResult = parseOfficialFormations(verifiedSource.result, sourceMatch.teams);
if (formationResult.kind !== 'success') {
  throw new Error(`Fixture result formations are unavailable: ${formationResult.message}`);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function withoutStarterMarkers(result: JsonObject): JsonObject {
  const copy = structuredClone(result);
  const resultData = copy['results'];
  if (!isObject(resultData) || !Array.isArray(resultData['items'])) {
    throw new Error('Fixture result has no team items');
  }
  for (const rawTeam of resultData['items']) {
    if (!isObject(rawTeam) || !Array.isArray(rawTeam['teamAthletes'])) {
      throw new Error('Fixture team has no athlete list');
    }
    for (const rawPlayer of rawTeam['teamAthletes']) {
      if (!isObject(rawPlayer) || !Array.isArray(rawPlayer['eventUnitEntries'])) {
        continue;
      }
      rawPlayer['eventUnitEntries'] = rawPlayer['eventUnitEntries'].filter(
        (entry) => !isObject(entry) || entry['eue_code'] !== 'STARTER',
      );
    }
  }
  return copy;
}

function withoutGoalActions(result: JsonObject): JsonObject {
  const copy = structuredClone(result);
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (!isObject(value)) {
      return;
    }
    if (value['pbpa_Result'] === 'GOAL') {
      delete value['pbpa_Action'];
      return;
    }
    Object.values(value).forEach(visit);
  };
  visit(copy);
  return copy;
}

const candidate: OfficialMatchCandidate = {
  eventUnitCode: sourceMatch.eventUnitCode,
  gender: sourceMatch.gender,
  phase: dayUnit.phase,
  kickoff: sourceMatch.kickoff,
  status: 'FINISHED',
  venue: {
    name: dayUnit.venue,
    city: dayUnit.location,
  },
  teams: sourceMatch.teams,
  result: verifiedSource.result,
  formations: formationResult.formations,
  provenance: {
    grid: verifiedSource.source.gridUrl,
    startList: verifiedSource.source.startListUrl,
    daySchedule: verifiedSource.source.dayUrl,
    result: verifiedSource.source.resultUrl,
    detailPage: new URL(verifiedSource.detailUrl, verifiedSource.source.origin).href,
  },
};

function inventoryFor(
  matches: readonly OfficialMatchCandidate[],
  eligibleEventUnitCodes: readonly string[] = matches.map(({ eventUnitCode }) => eventUnitCode),
): OfficialScheduleInventory {
  return {
    gridFootballRows: parseOfficialGrid(verifiedSource.grid),
    eligibleEventUnitCodes,
    matches,
    excluded: startList.excluded,
  };
}

describe('official match record mapping', () => {
  it('maps verified Olympic source facts to the exact example-derived record shape', () => {
    const generation = generateMatchRecords(inventoryFor([candidate]));
    expect(generation.records).toHaveLength(1);
    const [record] = generation.records;

    expect(Object.keys(record).sort()).toEqual(Object.keys(fixture).sort());
    expect(Object.keys(record.competition).sort()).toEqual(Object.keys(fixture.competition).sort());
    expect(Object.keys(record.score).sort()).toEqual(Object.keys(fixture.score).sort());
    expect(Object.keys(record.lineups.home).sort()).toEqual(
      Object.keys(fixture.lineups.home).sort(),
    );
    expect(Object.keys(record.lineups.home.startingXI[0]).sort()).toEqual(
      Object.keys(fixture.lineups.home.startingXI[0]).sort(),
    );
    expect(validateMatchRecord(record)).toEqual([]);
    expect(record).toMatchObject({
      competition: {
        name: 'Paris 2024 Olympics',
        season: '2024',
        round: "Men's Group B",
      },
      venue: {
        name: 'Geoffroy-Guichard Stadium',
        city: 'Geoffroy-Guichard Stadium, Saint-Etienne',
      },
      kickoff: '2024-07-24T15:00:00+02:00',
      status: 'FT',
      teams: {
        home: 'Argentina',
        away: 'Morocco',
      },
      score: {
        home: 1,
        away: 2,
        halfTime: {
          home: 0,
          away: 1,
        },
      },
      scorers: [
        {
          team: 'Morocco',
          player: 'RAHIMI Soufiane',
          minute: 47,
          assist: 'EL KHANNOUSS Bilal',
          type: 'goal',
        },
        {
          team: 'Morocco',
          player: 'RAHIMI Soufiane',
          minute: 49,
          type: 'penalty',
        },
        {
          team: 'Argentina',
          player: 'SIMEONE Giuliano',
          minute: 68,
          assist: 'SOLER Julio',
          type: 'goal',
        },
      ],
      lineups: {
        home: {
          team: 'Argentina',
          formation: '4-4-2',
          coach: 'MASCHERANO Javier',
          startingXI: expect.arrayContaining([
            { name: 'RULLI Geronimo', number: 1, position: 'Goalkeeper' },
          ]),
        },
        away: {
          team: 'Morocco',
          formation: '4-2-3-1',
          coach: 'SEKTIOUI Tarik',
        },
      },
    });
    expect(record.lineups.home.startingXI).toHaveLength(11);
    expect(record.lineups.home.bench).toHaveLength(7);
    expect(record.lineups.away.startingXI).toHaveLength(11);
    expect(record.lineups.away.bench).toHaveLength(7);
    expect(Object.hasOwn(record.scorers[1], 'assist')).toBe(false);
    expect(Object.hasOwn(record, 'eventUnitCode')).toBe(false);
  });

  it('keeps records with unavailable formations incomplete and excludes them from generated records', () => {
    const incompleteCandidate: OfficialMatchCandidate = {
      ...candidate,
      formations: null,
      formationError: 'The official result did not provide formation values',
    };
    const generation = generateMatchRecords(inventoryFor([incompleteCandidate]));
    const evaluation = generation.evaluations[0];

    expect(generation.records).toEqual([]);
    expect(evaluation.status).toBe('incomplete');
    if (evaluation.status !== 'incomplete') {
      throw new Error('Expected the match to be incomplete');
    }
    expect(evaluation.missingFields).toContain('lineups.home.formation');
    expect(evaluation.missingFields).toContain('lineups.away.formation');
    expect(evaluation.downloadRecord.competition.name).toBe('Paris 2024 Olympics');
    expect(evaluation.downloadRecord.teams.home).toBe('Argentina');
    expect(evaluation.downloadRecord.lineups.home.formation).toBeNull();
    expect(evaluation.downloadRecord.lineups.away.formation).toBeNull();
    expect(evaluation.downloadRecord.lineups.home.startingXI).toHaveLength(11);
    expect(evaluation.downloadRecord.lineups.away.bench).toHaveLength(7);
    expect('record' in evaluation).toBe(false);
    expect(generation.coverage.omittedRecordEventUnitCodes).toEqual([candidate.eventUnitCode]);
  });

  it('does not treat missing starter markers as a confirmed empty starting XI', () => {
    const incompleteCandidate: OfficialMatchCandidate = {
      ...candidate,
      result: withoutStarterMarkers(candidate.result),
    };
    const generation = generateMatchRecords(inventoryFor([incompleteCandidate]));
    const evaluation = generation.evaluations[0];

    expect(generation.records).toEqual([]);
    expect(evaluation.status).toBe('incomplete');
    if (evaluation.status !== 'incomplete') {
      throw new Error('Expected the match to be incomplete');
    }
    expect(evaluation.missingFields).toContain('lineups.home.startingXI');
    expect(evaluation.missingFields).toContain('lineups.away.startingXI');
    expect(evaluation.downloadRecord.lineups.home.startingXI).toBeNull();
    expect(evaluation.downloadRecord.lineups.home.bench).toBeNull();
  });

  it('keeps a goal with an unrecognized action incomplete instead of omitting its scorer', () => {
    const incompleteCandidate: OfficialMatchCandidate = {
      ...candidate,
      result: withoutGoalActions(candidate.result),
    };
    const generation = generateMatchRecords(inventoryFor([incompleteCandidate]));
    const evaluation = generation.evaluations[0];

    expect(generation.records).toEqual([]);
    expect(evaluation.status).toBe('incomplete');
    if (evaluation.status !== 'incomplete') {
      throw new Error('Expected the match to be incomplete');
    }
    expect(evaluation.missingFields).toContain('scorers[0].type');
  });

  it('reports absent, unexpected, duplicate, incomplete, and omitted event units', () => {
    const officialCodes = startList.matches.map(({ eventUnitCode }) => eventUnitCode);
    const partial = generateMatchRecords(inventoryFor([candidate], officialCodes));
    const missingCodes = officialCodes.filter((code) => code !== candidate.eventUnitCode);
    expect(partial.coverage.eligibleMatchCount).toBe(58);
    expect(partial.coverage.candidateMatchCount).toBe(1);
    expect(partial.coverage.missingCandidateEventUnitCodes).toEqual(missingCodes.sort());
    expect(partial.coverage.omittedRecordEventUnitCodes).toEqual(missingCodes.sort());

    const duplicate = generateMatchRecords(
      inventoryFor([candidate, candidate], [candidate.eventUnitCode]),
    );
    expect(duplicate.records).toEqual([]);
    expect(duplicate.coverage.duplicateEventUnitCodes).toEqual([candidate.eventUnitCode]);
    expect(duplicate.coverage.incompleteEventUnitCodes).toEqual([candidate.eventUnitCode]);
    expect(duplicate.coverage.omittedRecordEventUnitCodes).toEqual([candidate.eventUnitCode]);

    const unexpected = generateMatchRecords(inventoryFor([candidate], []));
    expect(unexpected.records).toEqual([]);
    expect(unexpected.coverage.unexpectedEventUnitCodes).toEqual([candidate.eventUnitCode]);
  });

  it('produces deterministic records and applies the official kickoff and code order', () => {
    const inventory = inventoryFor([candidate]);
    expect(generateMatchRecords(inventory)).toEqual(generateMatchRecords(inventory));

    const expected = [...startList.matches].sort((left, right) => {
      const timeDifference = Date.parse(left.kickoff) - Date.parse(right.kickoff);
      if (timeDifference !== 0) {
        return timeDifference;
      }
      return left.eventUnitCode < right.eventUnitCode
        ? -1
        : left.eventUnitCode > right.eventUnitCode
          ? 1
          : 0;
    });
    const actual = [...startList.matches].reverse().sort(compareByKickoffAndCode);
    expect(actual.map(({ eventUnitCode }) => eventUnitCode)).toEqual(
      expected.map(({ eventUnitCode }) => eventUnitCode),
    );
  });

  it('rejects generated records with keys outside the approved example schema', () => {
    const [record] = generateMatchRecords(inventoryFor([candidate])).records;
    expect(
      validateMatchRecord({
        ...record,
        eventUnitCode: candidate.eventUnitCode,
      }),
    ).toContain('record.keys');
  });
});
