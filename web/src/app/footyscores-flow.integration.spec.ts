import { TestBed } from '@angular/core/testing';
import { afterEach, vi } from 'vitest';
import verifiedSource from './schedule-source/fixtures/paris-2024-verified.json';
import { App } from './app';
import type {
  OfficialMatchCandidate,
  OfficialScheduleInventory,
} from './schedule-source/official-source.models';
import { OfficialScheduleSource } from './schedule-source/official-schedule-source';
import {
  parseOfficialDaySchedule,
  parseOfficialFormations,
  parseOfficialGrid,
  parseOfficialResult,
  parseOfficialStartList,
} from './schedule-source/official-source.parsers';

function inventoryFromVerifiedFixture(includeFormations = true): OfficialScheduleInventory {
  const startList = parseOfficialStartList(verifiedSource.startList);
  const day = parseOfficialDaySchedule(verifiedSource.day);
  const dayUnit = day.units[0];
  const sourceMatch = startList.matches.find(
    (match) => match.eventUnitCode === dayUnit.eventUnitCode,
  );
  if (!sourceMatch) {
    throw new Error(`Fixture start-list entry is missing: ${dayUnit.eventUnitCode}`);
  }

  const result = parseOfficialResult(
    verifiedSource.result,
    sourceMatch.eventUnitCode,
    sourceMatch.teams,
  );
  const formationResult = parseOfficialFormations(result, sourceMatch.teams);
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
    result,
    formations: includeFormations ? formationResult.formations : null,
    ...(!includeFormations
      ? { formationError: 'The official result did not provide formation values' }
      : {}),
    provenance: {
      grid: verifiedSource.source.gridUrl,
      startList: verifiedSource.source.startListUrl,
      daySchedule: verifiedSource.source.dayUrl,
      result: verifiedSource.source.resultUrl,
      detailPage: new URL(verifiedSource.detailUrl, verifiedSource.source.origin).href,
    },
  };

  return {
    gridFootballRows: parseOfficialGrid(verifiedSource.grid),
    eligibleEventUnitCodes: startList.matches.map(({ eventUnitCode }) => eventUnitCode),
    matches: [candidate],
    excluded: startList.excluded,
  };
}

describe('FootyScores verified fixture-to-export flow', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('loads, reviews, and exports a source-derived match through the UI', async () => {
    const inventory = inventoryFromVerifiedFixture();
    const load = vi.fn().mockResolvedValue(inventory);
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [{ provide: OfficialScheduleSource, useValue: { load } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const loadButton = fixture.nativeElement.querySelector(
      '.load-panel .primary-button',
    ) as HTMLButtonElement;
    loadButton.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(load).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.querySelector('.summary')?.textContent).toContain(
      '1/58 eligible records complete · 0 incomplete',
    );
    const preview = JSON.parse(
      fixture.nativeElement.querySelector('.match-detail .json-panel')?.textContent ?? 'null',
    );
    expect(preview.lineups.home.formation).toBe('4-4-2');
    expect(preview.lineups.away.formation).toBe('4-2-3-1');
    expect(preview).not.toHaveProperty('provenance');
    expect(
      Array.from(
        fixture.nativeElement.querySelectorAll(
          '.source-request-list dd',
        ) as NodeListOf<HTMLElement>,
      ).map((element) => element.textContent?.trim()),
    ).toEqual([
      verifiedSource.source.gridUrl,
      verifiedSource.source.startListUrl,
      verifiedSource.source.dayUrl,
      verifiedSource.source.resultUrl,
    ]);

    const blobs: Blob[] = [];
    const createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob);
      return 'blob:verified-match-export';
    });
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const individualDownloadButton = fixture.nativeElement.querySelector(
      '.match-download-button:not(:disabled)',
    ) as HTMLButtonElement;
    individualDownloadButton.click();
    fixture.detectChanges();

    expect(blobs).toHaveLength(1);
    const [singleMatchBlob] = blobs;
    if (!singleMatchBlob) {
      throw new Error('Expected the individual match export blob');
    }
    const singleMatchRecord = JSON.parse(await singleMatchBlob.text());
    expect(Array.isArray(singleMatchRecord)).toBe(false);
    expect(singleMatchRecord).toEqual(preview);
    expect(fixture.nativeElement.querySelector('.match-download-feedback')?.textContent).toContain(
      'Download started: paris-2024-football-',
    );

    const exportButton = fixture.nativeElement.querySelector(
      '.export-panel .primary-button',
    ) as HTMLButtonElement;
    expect(exportButton.textContent).toContain('Download partial JSON');
    exportButton.click();
    fixture.detectChanges();

    expect(createObjectURL).toHaveBeenCalledTimes(2);
    expect(click).toHaveBeenCalledTimes(2);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:verified-match-export');
    expect(JSON.parse(await blobs[1].text())).toEqual([preview]);
    expect(fixture.nativeElement.querySelector('.export-panel')?.textContent).toContain(
      'Download started: 1 match records.',
    );

    const nullFilledExportButton = fixture.nativeElement.querySelector(
      '.null-filled-export-button',
    ) as HTMLButtonElement;
    nullFilledExportButton.click();
    fixture.detectChanges();

    expect(createObjectURL).toHaveBeenCalledTimes(3);
    const allMatches = JSON.parse(await blobs[2].text());
    expect(allMatches).toHaveLength(58);
    expect(allMatches[0]).toEqual(preview);
    expect(
      allMatches
        .slice(1)
        .every(
          (record: { competition: { name: string | null }; status: string | null }) =>
            record.competition.name === null && record.status === null,
        ),
    ).toBe(true);
    expect(allMatches[1].competition.name).toBeNull();
    expect(fixture.nativeElement.querySelector('.export-panel')?.textContent).toContain(
      '58 eligible match records; 57 include unavailable values as null',
    );
  });

  it('downloads an incomplete individual match with missing formation values set to null', async () => {
    const inventory = inventoryFromVerifiedFixture(false);
    const load = vi.fn().mockResolvedValue(inventory);
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [{ provide: OfficialScheduleSource, useValue: { load } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const loadButton = fixture.nativeElement.querySelector(
      '.load-panel .primary-button',
    ) as HTMLButtonElement;
    loadButton.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const downloadButton = fixture.nativeElement.querySelector(
      '.detail-header .match-download-button',
    ) as HTMLButtonElement;
    expect(downloadButton.disabled).toBe(false);
    expect(fixture.nativeElement.querySelector('.incomplete-panel')?.textContent).toContain(
      'written as null',
    );
    expect(
      fixture.nativeElement
        .querySelector('#record-heading')
        ?.parentElement?.querySelector('.json-panel')?.textContent,
    ).toContain('"formation": null');

    const blobs: Blob[] = [];
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn((blob: Blob) => {
        blobs.push(blob);
        return 'blob:incomplete-match';
      }),
      revokeObjectURL: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    downloadButton.click();
    fixture.detectChanges();

    const [downloadBlob] = blobs;
    if (!downloadBlob) {
      throw new Error('Expected the null-filled individual export blob');
    }
    const record = JSON.parse(await downloadBlob.text());
    expect(record.teams.home).toBe('Argentina');
    expect(record.lineups.home.formation).toBeNull();
    expect(record.lineups.away.formation).toBeNull();
    expect(record.lineups.home.startingXI).toHaveLength(11);
    expect(fixture.nativeElement.querySelector('.match-download-feedback')?.textContent).toContain(
      'Missing values were written as null',
    );
  });
});
