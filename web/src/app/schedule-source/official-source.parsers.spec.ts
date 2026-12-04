import { vi } from 'vitest';
import fixture from './fixtures/paris-2024-verified.json';
import { assertSameTeamCodes, OfficialScheduleSource } from './official-schedule-source';
import {
  assertScheduleReconciliation,
  parseOfficialDaySchedule,
  parseOfficialFormations,
  parseOfficialGrid,
  parseOfficialResult,
  parseOfficialStartList,
} from './official-source.parsers';

describe('official schedule source parsers', () => {
  it('reconciles team identity by code despite official display-name differences', () => {
    const startListTeams = [
      { code: 'FBLMTEAM11--NZL01', name: 'New Zealand' },
      { code: 'FBLMTEAM11--USA01', name: 'United States of America' },
    ] as const;
    const dayScheduleTeams = [
      { code: 'FBLMTEAM11--NZL01', name: 'New Zealand' },
      { code: 'FBLMTEAM11--USA01', name: 'United States' },
    ] as const;
    const eventUnitCode = 'FBLMTEAM11------------GPA-000400--';

    expect(() =>
      assertSameTeamCodes(startListTeams, dayScheduleTeams, eventUnitCode),
    ).not.toThrow();
    expect(() =>
      assertSameTeamCodes(
        startListTeams,
        [dayScheduleTeams[1], dayScheduleTeams[0]],
        eventUnitCode,
      ),
    ).not.toThrow();
  });

  it('classifies the provenance-backed football grid and start-list inventory', () => {
    const grid = parseOfficialGrid(fixture.grid);
    const startList = parseOfficialStartList(fixture.startList);
    const men = grid.filter((entry) => entry.gender === 'Men');
    const women = grid.filter((entry) => entry.gender === 'Women');

    expect(grid).toHaveLength(58);
    expect(men).toHaveLength(32);
    expect(women).toHaveLength(26);
    expect(startList.matches).toHaveLength(58);
    expect(startList.excluded).toHaveLength(2);
    expect(startList.excluded.map((entry) => entry.eventUnitCode)).toEqual([
      'FBLMTEAM11------------VICTMEDAL---',
      'FBLWTEAM11------------VICTMEDAL---',
    ]);
  });

  it('parses the official day unit and validates the matching result payload', () => {
    const day = parseOfficialDaySchedule(fixture.day);
    const startList = parseOfficialStartList(fixture.startList);
    const code = fixture.day.units[0].id;
    const match = startList.matches.find((entry) => entry.eventUnitCode === code);
    expect(match).toBeDefined();
    if (!match) {
      throw new Error(`Fixture start-list entry is missing: ${code}`);
    }
    expect(day.units).toHaveLength(1);
    expect(day.units[0].eventUnitCode).toBe(code);
    expect(day.units[0].detailUrl).toBe(fixture.detailUrl);

    const result = parseOfficialResult(fixture.result, code, match.teams);
    expect(result['results']).toBeDefined();
    expect(result['positions']).toHaveLength(4);
    expect(parseOfficialFormations(result, match.teams)).toEqual({
      kind: 'success',
      formations: ['4-4-2', '4-2-3-1'],
    });
  });

  it('keeps a match loadable when official result JSON has no formation entry', () => {
    const startList = parseOfficialStartList(fixture.startList);
    const code = fixture.day.units[0].id;
    const match = startList.matches.find((entry) => entry.eventUnitCode === code);
    expect(match).toBeDefined();
    if (!match) {
      throw new Error(`Fixture start-list entry is missing: ${code}`);
    }

    const result = structuredClone(fixture.result);
    result.results.items[0].eventUnitEntries = result.results.items[0].eventUnitEntries.filter(
      (entry) => entry.eue_code !== 'FORMATION',
    );
    const parsedResult = parseOfficialResult(result, code, match.teams);
    expect(parseOfficialFormations(parsedResult, match.teams)).toMatchObject({
      kind: 'unavailable',
      message: expect.stringContaining(match.teams[0].code),
    });
  });

  it('rejects unsupported, ambiguous, and mismatched source records', () => {
    expect(() => parseOfficialGrid({ competition_schedule: [{ discipline: {} }] })).toThrow(
      /discipline\.code/,
    );
    expect(() =>
      parseOfficialResult(
        fixture.result,
        'FBLWTEAM11------------GPC-000100--',
        parseOfficialStartList(fixture.startList).matches[0].teams,
      ),
    ).toThrow(/event-unit mismatch/);

    const unexpected = structuredClone(fixture.startList);
    unexpected.schedules[0].status.code = 'UNKNOWN';
    expect(() => parseOfficialStartList(unexpected)).toThrow(/Unrecognized start-list status/);
  });

  it('reports incomplete official day-schedule coverage', () => {
    const grid = parseOfficialGrid(fixture.grid);
    const startList = parseOfficialStartList(fixture.startList);
    const day = parseOfficialDaySchedule(fixture.day);
    expect(() => assertScheduleReconciliation(grid, startList.matches, day.units)).toThrow(
      /does not reconcile/,
    );
  });

  it('surfaces official-source HTTP failures', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('', { status: 403, statusText: 'Forbidden' })),
    );
    try {
      await expect(new OfficialScheduleSource().load()).rejects.toThrow(
        /Official source returned HTTP 403/,
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
