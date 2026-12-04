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

function inventoryFromVerifiedFixture(): OfficialScheduleInventory {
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
    formations: formationResult.formations,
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

    const exportButton = fixture.nativeElement.querySelector(
      '.export-panel .primary-button',
    ) as HTMLButtonElement;
    expect(exportButton.textContent).toContain('Download partial JSON');
    exportButton.click();
    fixture.detectChanges();

    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(click).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:verified-match-export');
    expect(JSON.parse(await blobs[0].text())).toEqual([preview]);
    expect(fixture.nativeElement.querySelector('.export-panel')?.textContent).toContain(
      'Download started: 1 match records.',
    );
  });
});
