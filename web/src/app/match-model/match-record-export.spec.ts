import { afterEach, vi } from 'vitest';
import { generateMatchRecords } from './match-record.mapper';
import {
  createNullFilledMatchExportPlan,
  createMatchRecordExportPlan,
  downloadMatchRecordExport,
  serializeNullFilledMatchExport,
  downloadSingleMatchRecord,
  serializeMatchRecordExport,
} from './match-record-export';
import type { OfficialMatchCandidate } from '../schedule-source/official-source.models';
import fixture from '../schedule-source/fixtures/paris-2024-verified.json';
import {
  parseOfficialDaySchedule,
  parseOfficialFormations,
  parseOfficialGrid,
  parseOfficialStartList,
} from '../schedule-source/official-source.parsers';

const startList = parseOfficialStartList(fixture.startList);
const dayUnit = parseOfficialDaySchedule(fixture.day).units[0];
const sourceMatch = startList.matches.find(
  (match) => match.eventUnitCode === dayUnit.eventUnitCode,
);
if (!sourceMatch) {
  throw new Error(`Fixture start-list entry is missing: ${dayUnit.eventUnitCode}`);
}

const formationResult = parseOfficialFormations(fixture.result, sourceMatch.teams);
if (formationResult.kind !== 'success') {
  throw new Error(`Fixture result formations are unavailable: ${formationResult.message}`);
}

const candidate: OfficialMatchCandidate = {
  eventUnitCode: sourceMatch.eventUnitCode,
  gender: sourceMatch.gender,
  phase: dayUnit.phase,
  kickoff: sourceMatch.kickoff,
  status: 'FINISHED',
  venue: { name: dayUnit.venue, city: dayUnit.location },
  teams: sourceMatch.teams,
  result: fixture.result,
  formations: formationResult.formations,
  provenance: {
    grid: fixture.source.gridUrl,
    startList: fixture.source.startListUrl,
    daySchedule: fixture.source.dayUrl,
    result: fixture.source.resultUrl,
    detailPage: new URL(fixture.detailUrl, fixture.source.origin).href,
  },
};

function generationFor(eligibleEventUnitCodes: readonly string[], includeCompleteCandidate = true) {
  return generateMatchRecords({
    gridFootballRows: parseOfficialGrid(fixture.grid),
    eligibleEventUnitCodes,
    matches: includeCompleteCandidate ? [candidate] : [],
    excluded: startList.excluded,
  });
}

describe('match record export', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates a full export only when every eligible record is complete', () => {
    const generation = generationFor([candidate.eventUnitCode]);
    const plan = createMatchRecordExportPlan(generation);

    expect(plan.kind).toBe('full');
    if (plan.kind !== 'full') {
      throw new Error('Expected a full export plan');
    }
    expect(plan.includedCount).toBe(1);
    expect(plan.eligibleCount).toBe(1);
    expect(plan.excludedEventUnitCodes).toEqual([]);
    expect(plan.fileName).toBe('paris-2024-football-matches.json');

    const serialized = serializeMatchRecordExport(plan);
    expect(Array.isArray(JSON.parse(serialized))).toBe(true);
    expect(JSON.parse(serialized)).toEqual(generation.records);
  });

  it('creates a labelled partial export with all omitted event-unit codes', () => {
    const generation = generationFor(startList.matches.map(({ eventUnitCode }) => eventUnitCode));
    const plan = createMatchRecordExportPlan(generation);

    expect(plan.kind).toBe('partial');
    if (plan.kind !== 'partial') {
      throw new Error('Expected a partial export plan');
    }
    expect(plan.includedCount).toBe(1);
    expect(plan.eligibleCount).toBe(58);
    expect(plan.excludedEventUnitCodes).toHaveLength(57);
    expect(plan.excludedEventUnitCodes).not.toContain(candidate.eventUnitCode);
    expect(plan.fileName).toBe('paris-2024-football-matches-partial.json');
    expect(JSON.parse(serializeMatchRecordExport(plan))).toEqual(generation.records);
  });

  it('creates an all-eligible array with missing values and absent candidates set to null', () => {
    const generation = generateMatchRecords({
      gridFootballRows: parseOfficialGrid(fixture.grid),
      eligibleEventUnitCodes: startList.matches.map(({ eventUnitCode }) => eventUnitCode),
      matches: [{ ...candidate, formations: null }],
      excluded: startList.excluded,
    });
    const plan = createNullFilledMatchExportPlan(generation);

    expect(plan.kind).toBe('available');
    if (plan.kind !== 'available') {
      throw new Error('Expected the null-filled export plan');
    }
    expect(plan.fileName).toBe('paris-2024-football-matches-null-filled.json');
    expect(plan.includedCount).toBe(58);
    expect(plan.nullFilledCount).toBe(58);

    const records = JSON.parse(serializeNullFilledMatchExport(plan));
    expect(records).toHaveLength(58);
    expect(records[0].teams.home).toBe('Argentina');
    expect(records[0].lineups.home.formation).toBeNull();
    expect(records[1].competition.name).toBeNull();
    expect(records[1].scorers).toBeNull();
    expect(records[1].lineups.home.startingXI).toBeNull();
    expect(records[1]).not.toHaveProperty('eventUnitCode');
  });

  it('does not make empty or incomplete generations exportable', () => {
    expect(createMatchRecordExportPlan(generationFor([], false))).toEqual({
      kind: 'unavailable',
      reason: 'no-eligible-matches',
    });

    const incompleteGeneration = generateMatchRecords({
      gridFootballRows: parseOfficialGrid(fixture.grid),
      eligibleEventUnitCodes: [candidate.eventUnitCode],
      matches: [{ ...candidate, formations: null }],
      excluded: startList.excluded,
    });
    expect(createMatchRecordExportPlan(incompleteGeneration)).toEqual({
      kind: 'unavailable',
      reason: 'no-complete-records',
    });
    expect(createNullFilledMatchExportPlan(generationFor([], false))).toEqual({
      kind: 'unavailable',
      reason: 'no-eligible-matches',
    });
  });

  it('downloads the approved JSON array with the plan filename', async () => {
    const plan = createMatchRecordExportPlan(generationFor([candidate.eventUnitCode]));
    if (plan.kind !== 'full') {
      throw new Error('Expected a full export plan');
    }

    const blobs: Blob[] = [];
    const createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob);
      return 'blob:match-records';
    });
    const revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const appendChild = vi.spyOn(document.body, 'appendChild');

    downloadMatchRecordExport(plan, document, { createObjectURL, revokeObjectURL });

    expect(createObjectURL).toHaveBeenCalledOnce();
    const [downloadedBlob] = blobs;
    if (!downloadedBlob) {
      throw new Error('Expected the export blob');
    }
    expect(downloadedBlob.type).toBe('application/json');
    expect(JSON.parse(await downloadedBlob.text())).toEqual(plan.records);
    expect(appendChild).toHaveBeenCalledOnce();
    const anchor = appendChild.mock.calls[0][0] as HTMLAnchorElement;
    expect(anchor.href).toBe('blob:match-records');
    expect(anchor.download).toBe(plan.fileName);
    expect(click).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:match-records');
  });

  it('downloads one complete match as a JSON object with an event-unit-specific filename', async () => {
    const expectedRecord = generationFor([candidate.eventUnitCode]).records[0];
    if (!expectedRecord) {
      throw new Error('Expected the generated match record');
    }

    const blobs: Blob[] = [];
    const createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob);
      return 'blob:single-match';
    });
    const revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const appendChild = vi.spyOn(document.body, 'appendChild');

    const fileName = downloadSingleMatchRecord(expectedRecord, candidate.eventUnitCode, document, {
      createObjectURL,
      revokeObjectURL,
    });

    expect(fileName).toBe(`paris-2024-football-${candidate.eventUnitCode}.json`);
    expect(createObjectURL).toHaveBeenCalledOnce();
    const [downloadedBlob] = blobs;
    if (!downloadedBlob) {
      throw new Error('Expected the single-match export blob');
    }
    expect(downloadedBlob.type).toBe('application/json');
    const downloadedRecord = JSON.parse(await downloadedBlob.text());
    expect(Array.isArray(downloadedRecord)).toBe(false);
    expect(downloadedRecord).toEqual(expectedRecord);
    expect(appendChild).toHaveBeenCalledOnce();
    const anchor = appendChild.mock.calls[0][0] as HTMLAnchorElement;
    expect(anchor.download).toBe(fileName);
    expect(click).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:single-match');
  });

  it('rejects unsafe event-unit codes before creating a download', () => {
    const expectedRecord = generationFor([candidate.eventUnitCode]).records[0];
    if (!expectedRecord) {
      throw new Error('Expected the generated match record');
    }

    const createObjectURL = vi.fn();
    const revokeObjectURL = vi.fn();

    expect(() =>
      downloadSingleMatchRecord(expectedRecord, '../match', document, {
        createObjectURL,
        revokeObjectURL,
      }),
    ).toThrow('Cannot create a safe filename');
    expect(createObjectURL).not.toHaveBeenCalled();
  });
});
