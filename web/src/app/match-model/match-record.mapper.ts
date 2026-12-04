import type {
  OfficialMatchCandidate,
  OfficialScheduleInventory,
  OfficialSourceTeam,
} from '../schedule-source/official-source.models';
import type {
  IncompleteMatchEvaluation,
  MatchRecord,
  MatchRecordEvaluation,
  MatchRecordGeneration,
  MatchRecordLineup,
  MatchRecordPlayer,
  MatchRecordScorer,
  NullFilledMatchLineup,
  NullFilledMatchPlayer,
  NullFilledMatchScorer,
  NullFilledMatchRecord,
} from './match-record.models';
import { toNullFilledMatchRecord } from './match-record.models';

type SourceObject = Record<string, unknown>;

interface ParsedLineup {
  lineup?: MatchRecordLineup;
  nullFilledLineup: NullFilledMatchLineup;
  athletesByCode: ReadonlyMap<string, string>;
}

interface ParsedGoal {
  scorer: MatchRecordScorer;
  sourceIndex: number;
}

interface ParsedNullFilledGoal {
  scorer: NullFilledMatchScorer;
  sourceIndex: number;
}

interface ParsedNullFilledPlayer {
  order: number | undefined;
  starter: boolean | null;
  sourceIndex: number;
  player: NullFilledMatchPlayer;
}

interface ParsedScorers {
  complete?: readonly MatchRecordScorer[];
  nullFilled: readonly NullFilledMatchScorer[] | null;
}
const MATCH_RECORD_KEYS = [
  'competition',
  'venue',
  'kickoff',
  'status',
  'teams',
  'score',
  'scorers',
  'lineups',
] as const;
const COMPETITION_KEYS = ['name', 'season', 'round'] as const;
const VENUE_KEYS = ['name', 'city'] as const;
const TEAMS_KEYS = ['home', 'away'] as const;
const SCORE_KEYS = ['home', 'away', 'halfTime'] as const;
const HALF_TIME_KEYS = ['home', 'away'] as const;
const LINEUPS_KEYS = ['home', 'away'] as const;
const LINEUP_KEYS = ['team', 'formation', 'coach', 'startingXI', 'bench'] as const;
const PLAYER_KEYS = ['name', 'number', 'position'] as const;
const SCORER_KEYS = ['team', 'player', 'minute', 'type'] as const;

function isObject(value: unknown): value is SourceObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function compareText(left: string, right: string): number {
  if (left < right) {
    return -1;
  }
  if (left > right) {
    return 1;
  }
  return 0;
}

function readText(value: unknown, path: string, missing: Set<string>): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') {
    missing.add(path);
    return undefined;
  }
  return value;
}

function readInteger(value: unknown, path: string, missing: Set<string>): number | undefined {
  const parsed =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && /^\d+$/.test(value.trim())
        ? Number(value)
        : Number.NaN;
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    missing.add(path);
    return undefined;
  }
  return parsed;
}

function readTimestamp(value: unknown, path: string, missing: Set<string>): string | undefined {
  if (
    typeof value !== 'string' ||
    !/(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ||
    Number.isNaN(Date.parse(value))
  ) {
    missing.add(path);
    return undefined;
  }
  return value;
}

function sourceObject(value: unknown): SourceObject | undefined {
  return isObject(value) ? value : undefined;
}

function sourceArray(value: unknown): readonly unknown[] | undefined {
  return Array.isArray(value) ? value : undefined;
}

function uniqueBy<T>(values: readonly T[], matches: (value: T) => boolean): T | undefined {
  const found = values.filter(matches);
  return found.length === 1 ? found[0] : undefined;
}

function getScore(
  period: SourceObject | undefined,
  side: 'home' | 'away',
  path: string,
  missing: Set<string>,
): number | undefined {
  const teamScore = sourceObject(period?.[side]);
  return readInteger(teamScore?.['score'], path, missing);
}

function positionDescriptions(value: unknown): ReadonlyMap<string, string> {
  const descriptions = new Map<string, string>();
  const ambiguousCodes = new Set<string>();
  if (!Array.isArray(value)) {
    return descriptions;
  }
  for (const entry of value) {
    if (!isObject(entry)) {
      continue;
    }
    const code = entry['code'];
    const description = entry['description'];
    if (typeof code === 'string' && typeof description === 'string' && description.trim() !== '') {
      if (ambiguousCodes.has(code)) {
        continue;
      }
      if (descriptions.has(code)) {
        descriptions.delete(code);
        ambiguousCodes.add(code);
        continue;
      }
      descriptions.set(code, description);
    }
  }
  return descriptions;
}

function mapLineup(
  side: 'home' | 'away',
  team: OfficialSourceTeam | undefined,
  teamName: string | undefined,
  teamItem: SourceObject | undefined,
  formation: string | undefined,
  descriptions: ReadonlyMap<string, string>,
  missing: Set<string>,
  issues: string[],
): ParsedLineup {
  const athletesByCode = new Map<string, string>();
  const prefix = `lineups.${side}`;
  const teamAthletes = sourceArray(teamItem?.['teamAthletes']);
  if (!teamAthletes || teamAthletes.length === 0) {
    missing.add(`${prefix}.startingXI`);
    missing.add(`${prefix}.bench`);
  }

  const coachEntries = sourceArray(teamItem?.['teamCoaches']);
  const headCoach = coachEntries
    ? uniqueBy(coachEntries, (entry) => {
        const source = sourceObject(entry);
        const role = sourceObject(source?.['function']);
        return role?.['functionCode'] === 'COACH';
      })
    : undefined;
  const coachObject = sourceObject(sourceObject(headCoach)?.['coach']);
  const coach = readText(coachObject?.['name'], `${prefix}.coach`, missing);

  const players: Array<{ order: number; starter: boolean; player: MatchRecordPlayer }> = [];
  const nullFilledPlayers: ParsedNullFilledPlayer[] = [];
  const orders = new Set<number>();
  for (const [index, rawPlayer] of (teamAthletes ?? []).entries()) {
    const playerPath = `${prefix}.roster[${index}]`;
    const playerObject = sourceObject(rawPlayer);
    const athlete = sourceObject(playerObject?.['athlete']);
    const athleteCode = readText(athlete?.['code'], `${playerPath}.code`, missing);
    const playerName = readText(athlete?.['name'], `${playerPath}.name`, missing);
    if (athleteCode && playerName) {
      if (athletesByCode.has(athleteCode)) {
        issues.push(`${prefix}.roster contains duplicate athlete code ${athleteCode}`);
      } else {
        athletesByCode.set(athleteCode, playerName);
      }
    }

    const order = readInteger(playerObject?.['order'], `${playerPath}.order`, missing);
    const number = readInteger(playerObject?.['bib'], `${playerPath}.number`, missing);
    const eventEntries = sourceArray(playerObject?.['eventUnitEntries']);
    if (!eventEntries) {
      missing.add(`${playerPath}.status`);
    }
    const starter = eventEntries
      ? eventEntries.some((entry) => {
          const eventEntry = sourceObject(entry);
          return eventEntry?.['eue_code'] === 'STARTER' && eventEntry['eue_value'] === 'Y';
        })
      : null;
    const positionEntries =
      eventEntries?.filter((entry) => {
        const eventEntry = sourceObject(entry);
        return eventEntry?.['eue_code'] === 'POSITION' && eventEntry['eue_pos'] === '1';
      }) ?? [];
    const positionEntry =
      positionEntries.length === 1 ? sourceObject(positionEntries[0]) : undefined;
    const positionCode = readText(positionEntry?.['eue_value'], `${playerPath}.position`, missing);
    const position = positionCode
      ? readText(descriptions.get(positionCode), `${playerPath}.position`, missing)
      : undefined;
    const name = playerName;

    if (order !== undefined) {
      if (orders.has(order)) {
        issues.push(`${prefix}.roster contains duplicate order ${order}`);
      }
      orders.add(order);
    }
    if (
      order !== undefined &&
      number !== undefined &&
      name !== undefined &&
      position !== undefined &&
      starter !== null
    ) {
      players.push({
        order,
        starter,
        player: { name, number, position },
      });
    }
    nullFilledPlayers.push({
      order,
      starter,
      sourceIndex: index,
      player: {
        name: name ?? null,
        number: number ?? null,
        position: position ?? null,
      },
    });
  }

  players.sort((left, right) => left.order - right.order);
  const startingXI = players.filter(({ starter }) => starter).map(({ player }) => player);
  const bench = players.filter(({ starter }) => !starter).map(({ player }) => player);
  nullFilledPlayers.sort(
    (left, right) =>
      (left.order ?? Number.POSITIVE_INFINITY) - (right.order ?? Number.POSITIVE_INFINITY) ||
      left.sourceIndex - right.sourceIndex,
  );
  const startingXIIsComplete =
    nullFilledPlayers.length === 0 ||
    nullFilledPlayers.filter(({ starter }) => starter === true).length === 11;
  const nullFilledStartingXI =
    !teamAthletes ||
    nullFilledPlayers.some(({ starter }) => starter === null) ||
    !startingXIIsComplete
      ? null
      : nullFilledPlayers.filter(({ starter }) => starter).map(({ player }) => player);
  const nullFilledBench =
    !teamAthletes ||
    nullFilledPlayers.some(({ starter }) => starter === null) ||
    !startingXIIsComplete
      ? null
      : nullFilledPlayers.filter(({ starter }) => !starter).map(({ player }) => player);
  if (players.length === 0) {
    missing.add(`${prefix}.startingXI`);
    missing.add(`${prefix}.bench`);
  }
  if (startingXI.length !== 11) {
    missing.add(`${prefix}.startingXI`);
  }

  const beforeSide = `${prefix}.team`;
  const mappedTeam = readText(teamName, beforeSide, missing);
  const mappedFormation = readText(formation, `${prefix}.formation`, missing);
  if (!team) {
    missing.add(`${prefix}.team`);
  }
  const nullFilledLineup: NullFilledMatchLineup = {
    team: mappedTeam ?? null,
    formation: mappedFormation ?? null,
    coach: coach ?? null,
    startingXI: nullFilledStartingXI,
    bench: nullFilledBench,
  };

  if (
    mappedTeam === undefined ||
    mappedFormation === undefined ||
    coach === undefined ||
    !teamItem ||
    !teamAthletes ||
    teamAthletes.length === 0 ||
    players.length !== teamAthletes.length
  ) {
    return { athletesByCode, nullFilledLineup };
  }

  return {
    athletesByCode,
    nullFilledLineup,
    lineup: {
      team: mappedTeam,
      formation: mappedFormation,
      coach,
      startingXI,
      bench,
    },
  };
}

function parseMinute(value: unknown): number | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const match = /^(\d+)'\s*(?:\+\s*(\d+))?$/.exec(value.trim());
  if (!match) {
    return undefined;
  }
  const minute = Number(match[1]) + Number(match[2] ?? 0);
  return Number.isSafeInteger(minute) ? minute : undefined;
}

function collectPlayByPlayEvents(value: unknown, events: SourceObject[]): void {
  if (Array.isArray(value)) {
    value.forEach((entry) => collectPlayByPlayEvents(entry, events));
    return;
  }
  if (!isObject(value)) {
    return;
  }
  if (typeof value['pbpa_Action'] === 'string' || value['pbpa_Result'] === 'GOAL') {
    events.push(value);
    return;
  }
  Object.values(value).forEach((entry) => collectPlayByPlayEvents(entry, events));
}

function mapScorers(
  playByPlay: unknown,
  teams: readonly [OfficialSourceTeam | undefined, OfficialSourceTeam | undefined],
  rosters: readonly [ReadonlyMap<string, string>, ReadonlyMap<string, string>],
  missing: Set<string>,
): ParsedScorers {
  if (!Array.isArray(playByPlay)) {
    missing.add('scorers');
    return { nullFilled: null };
  }
  const events: SourceObject[] = [];
  collectPlayByPlayEvents(playByPlay, events);
  const goalEvents: Array<{ event: SourceObject; sourceIndex: number }> = [];
  let scorerListIsAmbiguous = false;

  events.forEach((event, sourceIndex) => {
    const result = event['pbpa_Result'];
    const action = event['pbpa_Action'];
    if (result === 'GOAL') {
      goalEvents.push({ event, sourceIndex });
    } else if (
      (action === 'SHOT' || action === 'PEN') &&
      (typeof result !== 'string' || result.trim() === '')
    ) {
      missing.add('scorers');
      scorerListIsAmbiguous = true;
    }
  });

  const parsed: ParsedGoal[] = [];
  const parsedNullFilled: ParsedNullFilledGoal[] = [];
  goalEvents.forEach(({ event, sourceIndex }, goalIndex) => {
    const path = `scorers[${goalIndex}]`;
    const minute = parseMinute(event['pbpa_When']);
    if (minute === undefined) {
      missing.add(`${path}.minute`);
    }
    const action = readText(event['pbpa_Action'], `${path}.type`, missing);
    const competitors = sourceArray(event['competitors']);
    const competitor = competitors?.length === 1 ? sourceObject(competitors[0]) : undefined;
    const teamCode = readText(competitor?.['pbpc_code'], `${path}.team`, missing);
    const teamIndex = teams.findIndex((team) => team?.code === teamCode);
    const team = teamIndex >= 0 ? teams[teamIndex] : undefined;
    if (teamCode && !team) {
      missing.add(`${path}.team`);
    }
    const athleteEntries = sourceArray(competitor?.['athletes']);
    const scorerEntries =
      athleteEntries?.filter((entry) => sourceObject(entry)?.['pbpat_role'] === 'SCR') ?? [];
    const assistEntries =
      athleteEntries?.filter((entry) => sourceObject(entry)?.['pbpat_role'] === 'ASSIST') ?? [];

    const getAthleteName = (entries: readonly unknown[], fieldPath: string): string | undefined => {
      if (entries.length !== 1 || teamIndex < 0) {
        missing.add(fieldPath);
        return undefined;
      }
      const entry = sourceObject(entries[0]);
      const athleteCode = readText(entry?.['pbpat_code'], fieldPath, missing);
      if (!athleteCode) {
        return undefined;
      }
      return readText(rosters[teamIndex].get(athleteCode), fieldPath, missing);
    };

    const player = getAthleteName(scorerEntries, `${path}.player`);
    let assist: string | undefined;
    let nullFilledAssist: string | null | undefined;
    if (assistEntries.length > 1) {
      missing.add(`${path}.assist`);
      nullFilledAssist = null;
    } else if (assistEntries.length === 1) {
      assist = getAthleteName(assistEntries, `${path}.assist`);
      nullFilledAssist = assist ?? null;
    }
    const teamName = readText(team?.name, `${path}.team`, missing);

    parsedNullFilled.push({
      sourceIndex,
      scorer: {
        team: teamName ?? null,
        player: player ?? null,
        minute: minute ?? null,
        ...(nullFilledAssist === undefined ? {} : { assist: nullFilledAssist }),
        type: action === undefined ? null : action === 'PEN' ? 'penalty' : 'goal',
      },
    });

    if (minute !== undefined && action !== undefined && player && teamName) {
      parsed.push({
        sourceIndex,
        scorer: {
          team: teamName,
          player,
          minute,
          ...(assist === undefined ? {} : { assist }),
          type: action === 'PEN' ? 'penalty' : 'goal',
        },
      });
    }
  });

  parsed.sort(
    (left, right) =>
      left.scorer.minute - right.scorer.minute || left.sourceIndex - right.sourceIndex,
  );
  parsedNullFilled.sort(
    (left, right) =>
      (left.scorer.minute ?? Number.POSITIVE_INFINITY) -
        (right.scorer.minute ?? Number.POSITIVE_INFINITY) || left.sourceIndex - right.sourceIndex,
  );
  return {
    complete: parsed.map(({ scorer }) => scorer),
    nullFilled: scorerListIsAmbiguous ? null : parsedNullFilled.map(({ scorer }) => scorer),
  };
}

function evaluateCandidate(candidate: OfficialMatchCandidate): MatchRecordEvaluation {
  const missing = new Set<string>();
  const issues: string[] = [];
  const eventUnitCode = candidate.eventUnitCode;
  readText(eventUnitCode, 'eventUnitCode', missing);
  const homeSource = candidate.teams?.[0];
  const awaySource = candidate.teams?.[1];
  const homeCode = readText(homeSource?.code, 'teams.home', missing);
  const awayCode = readText(awaySource?.code, 'teams.away', missing);
  const homeName = readText(homeSource?.name, 'teams.home', missing);
  const awayName = readText(awaySource?.name, 'teams.away', missing);
  if (homeCode && homeCode === awayCode) {
    issues.push(`Duplicate team code for ${eventUnitCode}`);
  }

  const phase = readText(candidate.phase, 'competition.round', missing);
  const kickoff = readTimestamp(candidate.kickoff, 'kickoff', missing);
  const venueName = readText(candidate.venue?.name, 'venue.name', missing);
  const venueCity = readText(candidate.venue?.city, 'venue.city', missing);
  if (candidate.status !== 'FINISHED') {
    missing.add('status');
  }
  if (candidate.formationError) {
    issues.push(candidate.formationError);
  }

  const rawResult = sourceObject(candidate.result);
  const resultData = sourceObject(rawResult?.['results']);
  const resultCode = readText(resultData?.['eventUnitCode'], 'eventUnitCode', missing);
  if (resultCode && resultCode !== eventUnitCode) {
    issues.push(`Result event-unit mismatch for ${eventUnitCode}`);
  }
  const resultSchedule = sourceObject(resultData?.['schedule']);
  const resultKickoff = readText(resultSchedule?.['startDate'], 'kickoff', missing);
  if (kickoff && resultKickoff && kickoff !== resultKickoff) {
    issues.push(`Result start-time mismatch for ${eventUnitCode}`);
  }

  const periods = sourceArray(resultData?.['periods']);
  const halfTimePeriod = periods
    ? uniqueBy(periods, (entry) => sourceObject(entry)?.['p_code'] === 'H1')
    : undefined;
  const totalPeriod = periods
    ? uniqueBy(periods, (entry) => sourceObject(entry)?.['p_code'] === 'TOT')
    : undefined;
  const homeScore = getScore(sourceObject(totalPeriod), 'home', 'score.home', missing);
  const awayScore = getScore(sourceObject(totalPeriod), 'away', 'score.away', missing);
  const halfTimeHome = getScore(
    sourceObject(halfTimePeriod),
    'home',
    'score.halfTime.home',
    missing,
  );
  const halfTimeAway = getScore(
    sourceObject(halfTimePeriod),
    'away',
    'score.halfTime.away',
    missing,
  );

  const resultItems = sourceArray(resultData?.['items']);
  if (!resultItems || resultItems.length !== 2) {
    issues.push(`Result must contain exactly two teams for ${eventUnitCode}`);
  }
  const findTeamItem = (teamCode: string | undefined): SourceObject | undefined => {
    if (!resultItems || !teamCode) {
      return undefined;
    }
    const matches = resultItems.filter((entry) => sourceObject(entry)?.['teamCode'] === teamCode);
    return matches.length === 1 ? sourceObject(matches[0]) : undefined;
  };
  const homeItem = findTeamItem(homeCode);
  const awayItem = findTeamItem(awayCode);
  if (!homeItem) {
    missing.add('lineups.home');
  }
  if (!awayItem) {
    missing.add('lineups.away');
  }

  const rawFormations = candidate.formations;
  const formations = Array.isArray(rawFormations) ? rawFormations : [];
  const formationHome = readText(formations[0], 'lineups.home.formation', missing);
  const formationAway = readText(formations[1], 'lineups.away.formation', missing);
  const descriptions = positionDescriptions(rawResult?.['positions']);
  const homeLineup = mapLineup(
    'home',
    homeSource,
    homeName,
    homeItem,
    formationHome,
    descriptions,
    missing,
    issues,
  );
  const awayLineup = mapLineup(
    'away',
    awaySource,
    awayName,
    awayItem,
    formationAway,
    descriptions,
    missing,
    issues,
  );

  const teams: readonly [OfficialSourceTeam | undefined, OfficialSourceTeam | undefined] = [
    homeSource,
    awaySource,
  ];
  const rosters: readonly [ReadonlyMap<string, string>, ReadonlyMap<string, string>] = [
    homeLineup.athletesByCode,
    awayLineup.athletesByCode,
  ];
  const scorerResults = mapScorers(resultData?.['playByPlay'], teams, rosters, missing);
  const nullFilledRecord: NullFilledMatchRecord = {
    competition: {
      name: 'Paris 2024 Olympics',
      season: '2024',
      round: phase ?? null,
    },
    venue: {
      name: venueName ?? null,
      city: venueCity ?? null,
    },
    kickoff: kickoff ?? null,
    status: candidate.status === 'FINISHED' ? 'FT' : null,
    teams: {
      home: homeName ?? null,
      away: awayName ?? null,
    },
    score: {
      home: homeScore ?? null,
      away: awayScore ?? null,
      halfTime: {
        home: halfTimeHome ?? null,
        away: halfTimeAway ?? null,
      },
    },
    scorers: scorerResults.nullFilled,
    lineups: {
      home: homeLineup.nullFilledLineup,
      away: awayLineup.nullFilledLineup,
    },
  };

  if (
    missing.size > 0 ||
    issues.length > 0 ||
    !phase ||
    !kickoff ||
    !venueName ||
    !venueCity ||
    !homeName ||
    !awayName ||
    homeScore === undefined ||
    awayScore === undefined ||
    halfTimeHome === undefined ||
    halfTimeAway === undefined ||
    !homeLineup.lineup ||
    !awayLineup.lineup ||
    !scorerResults.complete
  ) {
    return {
      status: 'incomplete',
      eventUnitCode,
      source: candidate,
      downloadRecord: nullFilledRecord,
      missingFields: [...missing].sort(compareText),
      issues: [...issues].sort(compareText),
    };
  }

  const record: MatchRecord = {
    competition: {
      name: 'Paris 2024 Olympics',
      season: '2024',
      round: phase,
    },
    venue: {
      name: venueName,
      city: venueCity,
    },
    kickoff,
    status: 'FT',
    teams: {
      home: homeName,
      away: awayName,
    },
    score: {
      home: homeScore,
      away: awayScore,
      halfTime: {
        home: halfTimeHome,
        away: halfTimeAway,
      },
    },
    scorers: scorerResults.complete,
    lineups: {
      home: homeLineup.lineup,
      away: awayLineup.lineup,
    },
  };

  const schemaIssues = validateMatchRecord(record);
  if (schemaIssues.length > 0) {
    throw new Error(`Mapped record failed schema validation: ${schemaIssues.join(', ')}`);
  }
  return {
    status: 'complete',
    eventUnitCode,
    source: candidate,
    record,
    missingFields: [],
    issues: [],
  };
}

function toIncomplete(evaluation: MatchRecordEvaluation, issue: string): IncompleteMatchEvaluation {
  return {
    status: 'incomplete',
    eventUnitCode: evaluation.eventUnitCode,
    source: evaluation.source,
    downloadRecord:
      evaluation.status === 'incomplete'
        ? evaluation.downloadRecord
        : toNullFilledMatchRecord(evaluation.record),
    missingFields: evaluation.missingFields,
    issues: [...evaluation.issues, issue].sort(compareText),
  };
}

export function compareByKickoffAndCode(
  left: Pick<OfficialMatchCandidate, 'kickoff' | 'eventUnitCode'>,
  right: Pick<OfficialMatchCandidate, 'kickoff' | 'eventUnitCode'>,
): number {
  const leftTime = Date.parse(left.kickoff);
  const rightTime = Date.parse(right.kickoff);
  const leftValid = Number.isFinite(leftTime);
  const rightValid = Number.isFinite(rightTime);
  if (leftValid && rightValid && leftTime !== rightTime) {
    return leftTime - rightTime;
  }
  if (leftValid !== rightValid) {
    return leftValid ? -1 : 1;
  }
  return compareText(left.eventUnitCode, right.eventUnitCode);
}

function uniqueSorted(values: Iterable<string>): string[] {
  return [...new Set(values)].sort(compareText);
}

export function generateMatchRecords(inventory: OfficialScheduleInventory): MatchRecordGeneration {
  const eligibleCodes = [...inventory.eligibleEventUnitCodes];
  const eligibleCodeSet = new Set(eligibleCodes);
  if (eligibleCodes.some((eventUnitCode) => eventUnitCode.trim() === '')) {
    throw new Error('Official schedule inventory contains an empty event-unit code');
  }
  if (eligibleCodeSet.size !== eligibleCodes.length) {
    throw new Error('Official schedule inventory contains duplicate event-unit codes');
  }

  const candidateCounts = new Map<string, number>();
  for (const candidate of inventory.matches) {
    candidateCounts.set(
      candidate.eventUnitCode,
      (candidateCounts.get(candidate.eventUnitCode) ?? 0) + 1,
    );
  }
  const evaluations = inventory.matches.map((candidate) => {
    const evaluation = evaluateCandidate(candidate);
    if (!eligibleCodeSet.has(candidate.eventUnitCode)) {
      return toIncomplete(evaluation, 'Event unit is outside the eligible official inventory');
    }
    if ((candidateCounts.get(candidate.eventUnitCode) ?? 0) > 1) {
      return toIncomplete(evaluation, 'Duplicate event-unit code in source candidates');
    }
    return evaluation;
  });
  evaluations.sort((left, right) => compareByKickoffAndCode(left.source, right.source));

  const records = evaluations.flatMap((evaluation) =>
    evaluation.status === 'complete' ? [evaluation.record] : [],
  );
  const candidateCodeSet = new Set(inventory.matches.map(({ eventUnitCode }) => eventUnitCode));
  const recordCodeSet = new Set(
    evaluations
      .filter((evaluation) => evaluation.status === 'complete')
      .map(({ eventUnitCode }) => eventUnitCode),
  );
  const incompleteEvaluations = evaluations.filter(
    (evaluation) => evaluation.status === 'incomplete',
  );

  return {
    evaluations,
    records,
    coverage: {
      eligibleMatchCount: eligibleCodes.length,
      candidateMatchCount: inventory.matches.length,
      completeRecordCount: records.length,
      incompleteMatchCount: incompleteEvaluations.length,
      duplicateEventUnitCodes: uniqueSorted(
        [...candidateCounts]
          .filter(([, count]) => count > 1)
          .map(([eventUnitCode]) => eventUnitCode),
      ),
      missingCandidateEventUnitCodes: uniqueSorted(
        eligibleCodes.filter((eventUnitCode) => !candidateCodeSet.has(eventUnitCode)),
      ),
      unexpectedEventUnitCodes: uniqueSorted(
        [...candidateCodeSet].filter((eventUnitCode) => !eligibleCodeSet.has(eventUnitCode)),
      ),
      incompleteEventUnitCodes: uniqueSorted(
        incompleteEvaluations.map(({ eventUnitCode }) => eventUnitCode),
      ),
      omittedRecordEventUnitCodes: uniqueSorted(
        eligibleCodes.filter((eventUnitCode) => !recordCodeSet.has(eventUnitCode)),
      ),
    },
  };
}

function exactObject(
  value: unknown,
  path: string,
  requiredKeys: readonly string[],
  optionalKeys: readonly string[],
  errors: string[],
): SourceObject | undefined {
  if (!isObject(value)) {
    errors.push(path);
    return undefined;
  }
  const allowed = new Set([...requiredKeys, ...optionalKeys]);
  const actual = Object.keys(value);
  if (
    actual.length !==
      requiredKeys.length + optionalKeys.filter((key) => Object.hasOwn(value, key)).length ||
    actual.some((key) => !allowed.has(key)) ||
    requiredKeys.some((key) => !Object.hasOwn(value, key))
  ) {
    errors.push(`${path}.keys`);
  }
  return value;
}

function validateText(value: unknown, path: string, errors: string[]): void {
  if (typeof value !== 'string' || value.trim() === '') {
    errors.push(path);
  }
}

function validateInteger(value: unknown, path: string, errors: string[]): void {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    errors.push(path);
  }
}

function validatePlayers(value: unknown, path: string, errors: string[]): void {
  if (!Array.isArray(value)) {
    errors.push(path);
    return;
  }
  value.forEach((player, index) => {
    const playerPath = `${path}[${index}]`;
    const playerObject = exactObject(player, playerPath, PLAYER_KEYS, [], errors);
    if (!playerObject) {
      return;
    }
    validateText(playerObject['name'], `${playerPath}.name`, errors);
    validateInteger(playerObject['number'], `${playerPath}.number`, errors);
    validateText(playerObject['position'], `${playerPath}.position`, errors);
  });
}

function validateLineup(value: unknown, path: string, errors: string[]): SourceObject | undefined {
  const lineup = exactObject(value, path, LINEUP_KEYS, [], errors);
  if (!lineup) {
    return undefined;
  }
  validateText(lineup['team'], `${path}.team`, errors);
  validateText(lineup['formation'], `${path}.formation`, errors);
  validateText(lineup['coach'], `${path}.coach`, errors);
  validatePlayers(lineup['startingXI'], `${path}.startingXI`, errors);
  validatePlayers(lineup['bench'], `${path}.bench`, errors);
  return lineup;
}

export function validateMatchRecord(value: unknown): readonly string[] {
  const errors: string[] = [];
  const record = exactObject(value, 'record', MATCH_RECORD_KEYS, [], errors);
  if (!record) {
    return errors;
  }

  const competition = exactObject(
    record['competition'],
    'competition',
    COMPETITION_KEYS,
    [],
    errors,
  );
  if (competition) {
    validateText(competition['name'], 'competition.name', errors);
    validateText(competition['season'], 'competition.season', errors);
    validateText(competition['round'], 'competition.round', errors);
  }

  const venue = exactObject(record['venue'], 'venue', VENUE_KEYS, [], errors);
  if (venue) {
    validateText(venue['name'], 'venue.name', errors);
    validateText(venue['city'], 'venue.city', errors);
  }
  validateText(record['kickoff'], 'kickoff', errors);
  if (
    typeof record['kickoff'] === 'string' &&
    (!/(?:Z|[+-]\d{2}:\d{2})$/i.test(record['kickoff']) ||
      Number.isNaN(Date.parse(record['kickoff'])))
  ) {
    errors.push('kickoff');
  }
  if (record['status'] !== 'FT') {
    errors.push('status');
  }

  const teams = exactObject(record['teams'], 'teams', TEAMS_KEYS, [], errors);
  if (teams) {
    validateText(teams['home'], 'teams.home', errors);
    validateText(teams['away'], 'teams.away', errors);
  }

  const score = exactObject(record['score'], 'score', SCORE_KEYS, [], errors);
  if (score) {
    validateInteger(score['home'], 'score.home', errors);
    validateInteger(score['away'], 'score.away', errors);
    const halfTime = exactObject(score['halfTime'], 'score.halfTime', HALF_TIME_KEYS, [], errors);
    if (halfTime) {
      validateInteger(halfTime['home'], 'score.halfTime.home', errors);
      validateInteger(halfTime['away'], 'score.halfTime.away', errors);
    }
  }

  if (!Array.isArray(record['scorers'])) {
    errors.push('scorers');
  } else {
    record['scorers'].forEach((scorer, index) => {
      const path = `scorers[${index}]`;
      const scorerObject = exactObject(scorer, path, SCORER_KEYS, ['assist'], errors);
      if (!scorerObject) {
        return;
      }
      validateText(scorerObject['team'], `${path}.team`, errors);
      validateText(scorerObject['player'], `${path}.player`, errors);
      validateInteger(scorerObject['minute'], `${path}.minute`, errors);
      if (scorerObject['type'] !== 'goal' && scorerObject['type'] !== 'penalty') {
        errors.push(`${path}.type`);
      }
      if (Object.hasOwn(scorerObject, 'assist')) {
        validateText(scorerObject['assist'], `${path}.assist`, errors);
      }
    });
  }

  const lineups = exactObject(record['lineups'], 'lineups', LINEUPS_KEYS, [], errors);
  if (lineups) {
    const home = validateLineup(lineups['home'], 'lineups.home', errors);
    const away = validateLineup(lineups['away'], 'lineups.away', errors);
    if (teams && home && home['team'] !== teams['home']) {
      errors.push('lineups.home.team');
    }
    if (teams && away && away['team'] !== teams['away']) {
      errors.push('lineups.away.team');
    }
  }
  return errors;
}
