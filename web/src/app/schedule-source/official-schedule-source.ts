import { Injectable } from '@angular/core';
import {
  JsonObject,
  OfficialDayUnit,
  OfficialExcludedUnit,
  OfficialFormationInput,
  OfficialMatchCandidate,
  OfficialScheduleInventory,
  OfficialSourceTeam,
} from './official-source.models';
import {
  assertScheduleReconciliation,
  parseOfficialDaySchedule,
  parseOfficialGrid,
  parseOfficialResult,
  parseOfficialStartList,
} from './official-source.parsers';

const OFFICIAL_ORIGIN = 'https://stacy.olympics.com';
const GRID_URL = `${OFFICIAL_ORIGIN}/OG2024/data/SCH_MainGridUnits~comp=OG2024~lang=ENG.json`;
const START_LIST_URL = `${OFFICIAL_ORIGIN}/OG2024/data/SCH_StartList~comp=OG2024~disc=FBL~lang=ENG.json`;
const COLLECTOR_URL = 'http://127.0.0.1:4318/api/formations';
const REQUEST_BATCH_SIZE = 4;

interface FormationValue {
  code: string;
  name: string;
  formation: string;
}

type FormationOutcome =
  | { kind: 'success'; formations: readonly [FormationValue, FormationValue] }
  | { kind: 'error'; message: string };

export class FormationCollectorError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FormationCollectorError';
  }
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringProperty(value: JsonObject, key: string, path: string): string {
  const property = value[key];
  if (typeof property !== 'string' || property.trim() === '') {
    throw new FormationCollectorError(`Invalid collector response at ${path}.${key}`);
  }
  return property;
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

function reconcileDayUnits(
  units: readonly OfficialDayUnit[],
): Map<string, OfficialDayUnit> {
  const unitByCode = new Map<string, OfficialDayUnit>();
  for (const unit of units) {
    if (unitByCode.has(unit.eventUnitCode)) {
      throw new Error(`Duplicate event-unit across day schedules: ${unit.eventUnitCode}`);
    }
    unitByCode.set(unit.eventUnitCode, unit);
  }
  return unitByCode;
}

function parseFormationResponse(
  payload: unknown,
  expectedEntries: readonly OfficialFormationInput[],
): Map<string, FormationOutcome> {
  if (!isObject(payload) || !Array.isArray(payload['results']) || !Array.isArray(payload['errors'])) {
    throw new FormationCollectorError('Invalid response from the local formation collector');
  }

  const expected = new Map(expectedEntries.map((entry) => [entry.eventUnitCode, entry]));
  const outcomes = new Map<string, FormationOutcome>();
  const addOutcome = (eventUnitCode: string, outcome: FormationOutcome): void => {
    if (!expected.has(eventUnitCode)) {
      throw new FormationCollectorError(`Collector returned an unknown event unit: ${eventUnitCode}`);
    }
    if (outcomes.has(eventUnitCode)) {
      throw new FormationCollectorError(`Collector returned a duplicate event unit: ${eventUnitCode}`);
    }
    outcomes.set(eventUnitCode, outcome);
  };

  payload['results'].forEach((value, index) => {
    if (!isObject(value) || !Array.isArray(value['teams']) || value['teams'].length !== 2) {
      throw new FormationCollectorError(`Invalid formation result at results[${index}]`);
    }
    const eventUnitCode = stringProperty(value, 'eventUnitCode', `results[${index}]`);
    const expectedEntry = expected.get(eventUnitCode);
    if (!expectedEntry) {
      throw new FormationCollectorError(`Collector returned an unknown event unit: ${eventUnitCode}`);
    }
    const formations = value['teams'].map((team, teamIndex) => {
      if (!isObject(team)) {
        throw new FormationCollectorError(`Invalid team formation at results[${index}].teams[${teamIndex}]`);
      }
      return {
        code: stringProperty(team, 'code', `results[${index}].teams[${teamIndex}]`),
        name: stringProperty(team, 'name', `results[${index}].teams[${teamIndex}]`),
        formation: stringProperty(team, 'formation', `results[${index}].teams[${teamIndex}]`),
      };
    });

    if (
      formations[0].code !== expectedEntry.teams[0].code ||
      formations[1].code !== expectedEntry.teams[1].code ||
      formations[0].name !== expectedEntry.teams[0].name ||
      formations[1].name !== expectedEntry.teams[1].name
    ) {
      throw new FormationCollectorError(`Collector team order mismatch for ${eventUnitCode}`);
    }
    addOutcome(eventUnitCode, {
      kind: 'success',
      formations: [formations[0], formations[1]],
    });
  });

  payload['errors'].forEach((value, index) => {
    if (!isObject(value)) {
      throw new FormationCollectorError(`Invalid formation error at errors[${index}]`);
    }
    addOutcome(
      stringProperty(value, 'eventUnitCode', `errors[${index}]`),
      {
        kind: 'error',
        message: stringProperty(value, 'message', `errors[${index}]`),
      },
    );
  });

  for (const entry of expectedEntries) {
    if (!outcomes.has(entry.eventUnitCode)) {
      throw new FormationCollectorError(`Collector omitted event unit ${entry.eventUnitCode}`);
    }
  }
  return outcomes;
}

async function fetchFormations(
  entries: readonly OfficialFormationInput[],
): Promise<Map<string, FormationOutcome>> {
  let response: Response;
  try {
    response = await fetch(COLLECTOR_URL, {
      method: 'POST',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entries }),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new FormationCollectorError(`Local formation collector is unavailable: ${message}`);
  }

  if (!response.ok) {
    throw new FormationCollectorError(
      `Local formation collector returned HTTP ${response.status}`,
    );
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new FormationCollectorError(`Invalid JSON from local formation collector: ${message}`);
  }
  return parseFormationResponse(payload, entries);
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
        throw new Error(`Category mismatch between start list and day schedule for ${match.eventUnitCode}`);
      }
      if (dayUnit.kickoff !== match.kickoff) {
        throw new Error(`Start-time mismatch between sources for ${match.eventUnitCode}`);
      }
      assertSameTeamCodes(match.teams, dayUnit.teams, match.eventUnitCode);
      return { match, dayUnit };
    });
    assertScheduleReconciliation(
      gridFootballRows,
      startList.matches,
      dayUnits,
    );

    const resultPayloads = await fetchInBatches(joined, async ({ match, dayUnit }) => ({
      match,
      dayUnit,
      url: resultUrl(match.eventUnitCode),
      payload: await fetchOfficialJson(resultUrl(match.eventUnitCode)),
    }));
    const sourceMatches: OfficialMatchCandidate[] = resultPayloads.map(
      ({ match, dayUnit, url, payload }) => {
        const result = parseOfficialResult(payload, match.eventUnitCode, match.teams);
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
          formations: null,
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

    const formationInputs: OfficialFormationInput[] = joined.map(({ match, dayUnit }) => ({
      eventUnitCode: match.eventUnitCode,
      detailUrl: dayUnit.detailUrl,
      teams: [
        { code: match.teams[0].code, name: match.teams[0].name },
        { code: match.teams[1].code, name: match.teams[1].name },
      ],
    }));

    let formationOutcomes: Map<string, FormationOutcome>;
    try {
      formationOutcomes = await fetchFormations(formationInputs);
    } catch (error) {
      if (!(error instanceof FormationCollectorError)) {
        throw error;
      }
      formationOutcomes = new Map(
        formationInputs.map((entry) => [
          entry.eventUnitCode,
          { kind: 'error', message: error.message } as const,
        ]),
      );
    }

    const matches = sourceMatches.map((match) => {
      const outcome = formationOutcomes.get(match.eventUnitCode);
      if (!outcome) {
        throw new Error(`Formation result missing for ${match.eventUnitCode}`);
      }
      if (outcome.kind === 'error') {
        return { ...match, formationError: outcome.message };
      }
      return {
        ...match,
        formations: [
          outcome.formations[0].formation,
          outcome.formations[1].formation,
        ] as const,
      };
    });

    return {
      gridFootballRows,
      eligibleEventUnitCodes: startList.matches.map(({ eventUnitCode }) => eventUnitCode),
      matches,
      excluded,
    };
  }
}
