import { TestBed } from '@angular/core/testing';
import verifiedSource from './schedule-source/fixtures/paris-2024-verified.json';
import { OfficialScheduleSource } from './schedule-source/official-schedule-source';
import type {
  OfficialMatchCandidate,
  OfficialScheduleInventory,
} from './schedule-source/official-source.models';
import {
  parseOfficialDaySchedule,
  parseOfficialFormations,
  parseOfficialGrid,
  parseOfficialStartList,
} from './schedule-source/official-source.parsers';
import { App } from './app';

const startList = parseOfficialStartList(verifiedSource.startList);
const daySchedule = parseOfficialDaySchedule(verifiedSource.day);
const dayUnit = daySchedule.units[0];
const sourceMatch = (() => {
  const match = startList.matches.find((entry) => entry.eventUnitCode === dayUnit.eventUnitCode);
  if (!match) {
    throw new Error(`Fixture start-list entry is missing: ${dayUnit.eventUnitCode}`);
  }
  return match;
})();

const resultFormations = parseOfficialFormations(verifiedSource.result, sourceMatch.teams);

function officialInventory(includeFormations = true): OfficialScheduleInventory {
  let formations: readonly [string, string] | null = null;
  if (includeFormations && resultFormations.kind !== 'success') {
    throw new Error(`Fixture result formations are unavailable: ${resultFormations.message}`);
  }
  if (includeFormations && resultFormations.kind === 'success') {
    formations = resultFormations.formations;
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
    formations,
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

async function createApp(load: () => Promise<OfficialScheduleInventory>) {
  await TestBed.configureTestingModule({
    imports: [App],
    providers: [{ provide: OfficialScheduleSource, useValue: { load } }],
  }).compileComponents();
  const fixture = TestBed.createComponent(App);
  fixture.detectChanges();
  return fixture;
}

describe('App', () => {
  it('lets the user start loading and shows a distinct loading and valid empty state', async () => {
    let resolveLoad!: (inventory: OfficialScheduleInventory) => void;
    const pending = new Promise<OfficialScheduleInventory>((resolve) => {
      resolveLoad = resolve;
    });
    const fixture = await createApp(() => pending);
    const button = fixture.nativeElement.querySelector('.primary-button') as HTMLButtonElement;

    expect(button.textContent).toContain('Load schedule and generate records');
    button.click();
    fixture.detectChanges();

    expect(button.disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('[role="status"]')?.textContent).toContain(
      'Retrieving the official schedule',
    );

    resolveLoad({
      gridFootballRows: [],
      eligibleEventUnitCodes: [],
      matches: [],
      excluded: [],
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(button.disabled).toBe(false);
    expect(fixture.nativeElement.querySelector('.summary')?.textContent).toContain(
      '0/0 eligible records complete · 0 incomplete',
    );
    expect(fixture.nativeElement.querySelector('.empty-state')?.textContent).toContain(
      'No eligible football matches',
    );
    expect(fixture.nativeElement.querySelector('.export-panel')?.textContent).toContain(
      'there are no eligible matches',
    );
  });

  it('surfaces retrieval and parsing failures as an accessible error state', async () => {
    const fixture = await createApp(async () => {
      throw new Error('Official source returned HTTP 503');
    });
    const button = fixture.nativeElement.querySelector('.primary-button') as HTMLButtonElement;

    button.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
      'Official source returned HTTP 503',
    );
    expect(fixture.nativeElement.querySelector('.results')).toBeNull();
  });

  it('shows the generated record and inspectable official source for a complete match', async () => {
    const fixture = await createApp(async () => officialInventory());
    const button = fixture.nativeElement.querySelector('.primary-button') as HTMLButtonElement;

    button.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.summary')?.textContent).toContain(
      '1/58 eligible records complete · 0 incomplete',
    );
    const selectedButton = fixture.nativeElement.querySelector(
      '.match-navigation .match-button',
    ) as HTMLButtonElement;
    expect(selectedButton.tagName).toBe('BUTTON');
    expect(selectedButton.tabIndex).toBe(0);
    expect(selectedButton.getAttribute('aria-pressed')).toBe('true');
    expect(selectedButton.textContent).toContain('Argentina');
    expect(fixture.nativeElement.querySelector('#record-heading')).not.toBeNull();
    const downloadButtons = Array.from(
      fixture.nativeElement.querySelectorAll(
        '.detail-header .match-download-button',
      ) as NodeListOf<HTMLButtonElement>,
    );
    expect(downloadButtons).toHaveLength(1);
    expect(downloadButtons.filter((downloadButton) => !downloadButton.disabled)).toHaveLength(1);
    expect(
      fixture.nativeElement.querySelector('.match-navigation .match-download-button'),
    ).toBeNull();
    expect(fixture.nativeElement.querySelector('.match-detail .json-panel')?.textContent).toContain(
      'Paris 2024 Olympics',
    );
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
    expect(
      fixture.nativeElement.querySelector('.source-details .json-panel')?.textContent,
    ).toContain('Geoffroy-Guichard Stadium');
    expect(fixture.nativeElement.querySelector('.export-panel')?.textContent).toContain(
      'Partial export: 1 complete records included; 57 event units excluded',
    );
    expect(fixture.nativeElement.querySelector('.excluded-codes')?.textContent).toContain(
      'FBLMTEAM11',
    );
    expect(fixture.nativeElement.querySelector('.export-panel button')?.textContent).toContain(
      'Download partial JSON',
    );
    expect(fixture.nativeElement.querySelector('.source-details a')?.getAttribute('href')).toBe(
      new URL(verifiedSource.detailUrl, verifiedSource.source.origin).href,
    );
  });

  it('keeps incomplete matches reviewable without displaying them as generated records', async () => {
    const fixture = await createApp(async () => officialInventory(false));
    const button = fixture.nativeElement.querySelector('.primary-button') as HTMLButtonElement;

    button.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.match-status')?.textContent).toContain(
      'Incomplete',
    );
    expect(fixture.nativeElement.querySelector('#incomplete-heading')?.textContent).toContain(
      'Record is incomplete',
    );
    const downloadButton = fixture.nativeElement.querySelector(
      '.detail-header .match-download-button',
    ) as HTMLButtonElement;
    expect(downloadButton.disabled).toBe(false);
    expect(downloadButton.textContent).toContain('null values');
    expect(fixture.nativeElement.querySelector('.source-requests')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.incomplete-panel')?.getAttribute('role')).toBe(
      'status',
    );
    expect(fixture.nativeElement.querySelector('.incomplete-panel')?.textContent).toContain(
      'lineups.home.formation',
    );
    expect(fixture.nativeElement.querySelector('.incomplete-panel')?.textContent).toContain(
      'written as null',
    );
    expect(fixture.nativeElement.querySelector('#record-heading')?.textContent).toContain(
      'Generated record',
    );
    expect(
      fixture.nativeElement
        .querySelector('#record-heading')
        ?.parentElement?.querySelector('.json-panel')?.textContent,
    ).toContain('"formation": null');
    expect(
      fixture.nativeElement.querySelector('.export-panel .null-filled-export-button'),
    ).not.toBeNull();
    expect(
      fixture.nativeElement.querySelector(
        '.export-panel .primary-button:not(.null-filled-export-button)',
      ),
    ).toBeNull();
    expect(fixture.nativeElement.querySelector('.export-panel')?.textContent).toContain(
      'there are no complete records',
    );
    expect(
      fixture.nativeElement.querySelector('.source-details .json-panel')?.textContent,
    ).toContain('The official result did not provide formation values');
  });
});
