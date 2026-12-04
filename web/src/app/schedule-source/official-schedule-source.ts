import { Injectable } from '@angular/core';
import {
  JsonObject,
  OfficialDayUnit,
  OfficialExcludedUnit,
  OfficialMatchCandidate,
  OfficialScheduleInventory,
  OfficialSourceTeam,
} from './official-source.models';
import {
  assertScheduleReconciliation,
  parseOfficialDaySchedule,
  parseOfficialFormations,
  parseOfficialGrid,
  parseOfficialResult,
  parseOfficialStartList,
} from './official-source.parsers';

const OFFICIAL_ORIGIN = 'https://stacy.olympics.com';
const GRID_URL = `${OFFICIAL_ORIGIN}/OG2024/data/SCH_MainGridUnits~comp=OG2024~lang=ENG.json`;
const START_LIST_URL = `${OFFICIAL_ORIGIN}/OG2024/data/SCH_StartList~comp=OG2024~disc=FBL~lang=ENG.json`;
const REQUEST_BATCH_SIZE = 4;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function fetchOfficialJson(url: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      credentials: 'omit',
      mode: 'cors',
      redirect: 'error',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Unable to retrieve official source ${url}: ${message}`);
  }

  if (!response.ok) {
    throw new Error(`Official source returned HTTP ${response.status}: ${url}`);
  }
  if (response.url && new URL(response.url).origin !== OFFICIAL_ORIGIN) {
    throw new Error(`Official source redirected outside the approved origin: ${url}`);
  }

  try {
    return await response.json();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid JSON from official source ${url}: ${message}`);
  }
}

function resultUrl(eventUnitCode: string): string {
  return `${OFFICIAL_ORIGIN}/OG2024/data/RES_ByRSC_H2H~comp=OG2024~disc=FBL~rscResult=${encodeURIComponent(eventUnitCode)}~lang=ENG.json`;
}

function dayUrl(date: string): string {
  return `${OFFICIAL_ORIGIN}/srm/data/oly/schedule/day/ENG/${date}.json`;
}

async function fetchInBatches<T, R>(
  values: readonly T[],
  load: (value: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  for (let index = 0; index < values.length; index += REQUEST_BATCH_SIZE) {
    const batch = values.slice(index, index + REQUEST_BATCH_SIZE);
    results.push(...(await Promise.all(batch.map(load))));
  }
  return results;
}

export function assertSameTeamCodes(
  left: readonly [Pick<OfficialSourceTeam, 'code'>, Pick<OfficialSourceTeam, 'code'>],
  right: readonly [Pick<OfficialSourceTeam, 'code'>, Pick<OfficialSourceTeam, 'code'>],
  eventUnitCode: string,
): void {
  const startListCodes = left.map(({ code }) => code).sort();
  const dayScheduleCodes = right.map(({ code }) => code).sort();
  if (
    new Set(startListCodes).size !== 2 ||
    new Set(dayScheduleCodes).size !== 2 ||
    startListCodes.some((code, index) => code !== dayScheduleCodes[index])
  ) {
    throw new Error(`Day-schedule team codes do not match the start list for ${eventUnitCode}`);
  }
}

function reconcileDayUnits(units: readonly OfficialDayUnit[]): Map<string, OfficialDayUnit> {
  const unitByCode = new Map<string, OfficialDayUnit>();
  for (const unit of units) {
    if (unitByCode.has(unit.eventUnitCode)) {
      throw new Error(`Duplicate event-unit across day schedules: ${unit.eventUnitCode}`);
    }
    unitByCode.set(unit.eventUnitCode, unit);
  }
  return unitByCode;
}

function placeholderUnion(
  startList: readonly OfficialExcludedUnit[],
  dayExclusions: readonly OfficialExcludedUnit[],
): readonly OfficialExcludedUnit[] {
  const known = new Map(startList.map((entry) => [entry.eventUnitCode, entry]));
  for (const entry of dayExclusions) {
    if (!known.has(entry.eventUnitCode)) {
      throw new Error(`Unknown rescheduled football event unit: ${entry.eventUnitCode}`);
    }
  }
  return [...known.values()];
}

@Injectable({ providedIn: 'root' })
export class OfficialScheduleSource {
  async load(): Promise<OfficialScheduleInventory> {
    const [gridPayload, startListPayload] = await Promise.all([
      fetchOfficialJson(GRID_URL),
      fetchOfficialJson(START_LIST_URL),
    ]);
    const gridFootballRows = parseOfficialGrid(gridPayload);
    const startList = parseOfficialStartList(startListPayload);

    if (gridFootballRows.length !== 58 || startList.matches.length !== 58) {
      throw new Error(
        `Official football inventory changed: grid=${gridFootballRows.length}, finished=${startList.matches.length}, expected=58`,
      );
    }
    if (startList.excluded.length !== 2) {
      throw new Error(`Unexpected rescheduled-placeholder count: ${startList.excluded.length}`);
    }

    const dates = [...new Set(startList.matches.map((match) => match.kickoff.slice(0, 10)))];
    const dayResponses = await fetchInBatches(dates, async (date) => ({
      url: dayUrl(date),
      payload: await fetchOfficialJson(dayUrl(date)),
    }));
    const parsedDays = dayResponses.map(({ url, payload }) => ({
      url,
      parsed: parseOfficialDaySchedule(payload),
    }));
    const dayUnits = parsedDays.flatMap(({ parsed }) => parsed.units);
    const dayExclusions = parsedDays.flatMap(({ parsed }) => parsed.excluded);
    const unitByCode = reconcileDayUnits(dayUnits);
    const knownStartCodes = new Set([
      ...startList.matches.map((match) => match.eventUnitCode),
      ...startList.excluded.map((entry) => entry.eventUnitCode),
    ]);

    for (const unit of dayUnits) {
      if (!knownStartCodes.has(unit.eventUnitCode)) {
        throw new Error(`Unrecognized football day-schedule entry: ${unit.eventUnitCode}`);
      }
    }

    const excluded = placeholderUnion(startList.excluded, dayExclusions);
    const dayScheduleUrlByCode = new Map<string, string>();
    for (const { url, parsed } of parsedDays) {
      for (const unit of parsed.units) {
        dayScheduleUrlByCode.set(unit.eventUnitCode, url);
      }
    }
    const joined = startList.matches.map((match) => {
      const dayUnit = unitByCode.get(match.eventUnitCode);
      if (!dayUnit) {
        throw new Error(`Finished event unit missing from day schedule: ${match.eventUnitCode}`);
      }
      if (dayUnit.gender !== match.gender) {
        throw new Error(
          `Category mismatch between start list and day schedule for ${match.eventUnitCode}`,
        );
      }
      if (dayUnit.kickoff !== match.kickoff) {
        throw new Error(`Start-time mismatch between sources for ${match.eventUnitCode}`);
      }
      assertSameTeamCodes(match.teams, dayUnit.teams, match.eventUnitCode);
      return { match, dayUnit };
    });
    assertScheduleReconciliation(gridFootballRows, startList.matches, dayUnits);

    const resultPayloads = await fetchInBatches(joined, async ({ match, dayUnit }) => ({
      match,
      dayUnit,
      url: resultUrl(match.eventUnitCode),
      payload: await fetchOfficialJson(resultUrl(match.eventUnitCode)),
    }));
    const matches: OfficialMatchCandidate[] = resultPayloads.map(
      ({ match, dayUnit, url, payload }) => {
        const result = parseOfficialResult(payload, match.eventUnitCode, match.teams);
        const formationResult = parseOfficialFormations(result, match.teams);
        const resultData = result['results'];
        const resultSchedule = isObject(resultData) ? resultData['schedule'] : undefined;
        if (!isObject(resultSchedule) || resultSchedule['startDate'] !== dayUnit.kickoff) {
          throw new Error(`Result start-time mismatch for ${match.eventUnitCode}`);
        }
        const dayScheduleUrl = dayScheduleUrlByCode.get(match.eventUnitCode);
        if (!dayScheduleUrl) {
          throw new Error(`Day-schedule provenance missing for ${match.eventUnitCode}`);
        }
        return {
          eventUnitCode: match.eventUnitCode,
          gender: dayUnit.gender,
          phase: dayUnit.phase,
          kickoff: dayUnit.kickoff,
          status: 'FINISHED',
          venue: {
            name: dayUnit.venue,
            city: dayUnit.location,
          },
          teams: match.teams,
          result,
          formations: formationResult.kind === 'success' ? formationResult.formations : null,
          ...(formationResult.kind === 'unavailable'
            ? { formationError: formationResult.message }
            : {}),
          provenance: {
            grid: GRID_URL,
            startList: START_LIST_URL,
            daySchedule: dayScheduleUrl,
            result: url,
            detailPage: new URL(dayUnit.detailUrl, OFFICIAL_ORIGIN).href,
          },
        };
      },
    );

    return {
      gridFootballRows,
      eligibleEventUnitCodes: startList.matches.map(({ eventUnitCode }) => eventUnitCode),
      matches,
      excluded,
    };
  }
}
