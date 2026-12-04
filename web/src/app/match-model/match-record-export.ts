import type {
  DownloadableMatchRecord,
  MatchRecord,
  MatchRecordGeneration,
  NullFilledMatchRecord,
} from './match-record.models';
import { createEmptyNullFilledMatchRecord, toNullFilledMatchRecord } from './match-record.models';

type ExportableMatchRecordPlanBase = {
  fileName: string;
  records: readonly MatchRecord[];
  includedCount: number;
  eligibleCount: number;
  excludedEventUnitCodes: readonly string[];
};

export type ExportableMatchRecordPlan =
  | (ExportableMatchRecordPlanBase & { kind: 'full' })
  | (ExportableMatchRecordPlanBase & { kind: 'partial' });

export type MatchRecordExportPlan =
  | ExportableMatchRecordPlan
  | {
      kind: 'unavailable';
      reason: 'no-eligible-matches' | 'no-complete-records' | 'coverage-inconsistent';
    };

export type NullFilledMatchExportPlan =
  | {
      kind: 'available';
      fileName: string;
      records: readonly NullFilledMatchRecord[];
      includedCount: number;
      nullFilledCount: number;
    }
  | {
      kind: 'unavailable';
      reason: 'no-eligible-matches' | 'coverage-inconsistent';
    };

type ObjectUrlApi = Pick<typeof URL, 'createObjectURL' | 'revokeObjectURL'>;

function uniqueSorted(values: Iterable<string>): string[] {
  return [...new Set(values)].sort();
}

function downloadJsonFile(
  content: string,
  fileName: string,
  documentRef: Document,
  urlApi: ObjectUrlApi,
): void {
  const blob = new Blob([content], {
    type: 'application/json',
  });
  const objectUrl = urlApi.createObjectURL(blob);
  const anchor = documentRef.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fileName;

  try {
    documentRef.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    urlApi.revokeObjectURL(objectUrl);
  }
}

export function createMatchRecordExportPlan(
  generation: MatchRecordGeneration,
): MatchRecordExportPlan {
  const { coverage, records } = generation;
  if (coverage.eligibleMatchCount === 0) {
    return { kind: 'unavailable', reason: 'no-eligible-matches' };
  }
  if (records.length === 0) {
    return { kind: 'unavailable', reason: 'no-complete-records' };
  }

  const omittedEventUnitCodes = uniqueSorted(coverage.omittedRecordEventUnitCodes);
  if (
    coverage.completeRecordCount !== records.length ||
    records.length + omittedEventUnitCodes.length !== coverage.eligibleMatchCount
  ) {
    return { kind: 'unavailable', reason: 'coverage-inconsistent' };
  }

  const excludedEventUnitCodes = uniqueSorted([
    ...omittedEventUnitCodes,
    ...coverage.unexpectedEventUnitCodes,
  ]);
  const isFullExport =
    records.length === coverage.eligibleMatchCount &&
    coverage.candidateMatchCount === coverage.eligibleMatchCount &&
    coverage.incompleteMatchCount === 0 &&
    coverage.duplicateEventUnitCodes.length === 0 &&
    coverage.missingCandidateEventUnitCodes.length === 0 &&
    coverage.unexpectedEventUnitCodes.length === 0 &&
    omittedEventUnitCodes.length === 0;

  if (!isFullExport && excludedEventUnitCodes.length === 0) {
    return { kind: 'unavailable', reason: 'coverage-inconsistent' };
  }

  if (isFullExport) {
    return {
      kind: 'full',
      fileName: 'paris-2024-football-matches.json',
      records,
      includedCount: records.length,
      eligibleCount: coverage.eligibleMatchCount,
      excludedEventUnitCodes,
    };
  }

  return {
    kind: 'partial',
    fileName: 'paris-2024-football-matches-partial.json',
    records,
    includedCount: records.length,
    eligibleCount: coverage.eligibleMatchCount,
    excludedEventUnitCodes,
  };
}

export function serializeMatchRecordExport(plan: ExportableMatchRecordPlan): string {
  return JSON.stringify(plan.records, null, 2);
}

export function createNullFilledMatchExportPlan(
  generation: MatchRecordGeneration,
): NullFilledMatchExportPlan {
  const { coverage, evaluations } = generation;
  if (coverage.eligibleMatchCount === 0) {
    return { kind: 'unavailable', reason: 'no-eligible-matches' };
  }

  const eligibleCodes = [
    ...new Set([
      ...evaluations
        .map(({ eventUnitCode }) => eventUnitCode)
        .filter((eventUnitCode) => !coverage.unexpectedEventUnitCodes.includes(eventUnitCode)),
      ...coverage.missingCandidateEventUnitCodes,
    ]),
  ];
  if (eligibleCodes.length > coverage.eligibleMatchCount) {
    return { kind: 'unavailable', reason: 'coverage-inconsistent' };
  }

  const eligibleCodeSet = new Set(eligibleCodes);
  const evaluationsByCode = new Map<string, MatchRecordGeneration['evaluations'][number][]>();
  for (const evaluation of evaluations) {
    if (!eligibleCodeSet.has(evaluation.eventUnitCode)) {
      continue;
    }
    const matches = evaluationsByCode.get(evaluation.eventUnitCode) ?? [];
    matches.push(evaluation);
    evaluationsByCode.set(evaluation.eventUnitCode, matches);
  }

  const orderedCodes: string[] = [];
  const seenCodes = new Set<string>();
  for (const evaluation of evaluations) {
    const code = evaluation.eventUnitCode;
    if (eligibleCodeSet.has(code) && !seenCodes.has(code)) {
      orderedCodes.push(code);
      seenCodes.add(code);
    }
  }
  const missingCodes = coverage.missingCandidateEventUnitCodes
    .filter((code) => eligibleCodeSet.has(code) && !seenCodes.has(code))
    .sort();
  orderedCodes.push(...missingCodes);

  const records = orderedCodes.map((code) => {
    const matches = evaluationsByCode.get(code) ?? [];
    if (matches.length !== 1) {
      return createEmptyNullFilledMatchRecord();
    }

    const [evaluation] = matches;
    if (!evaluation) {
      return createEmptyNullFilledMatchRecord();
    }
    return evaluation.status === 'complete'
      ? toNullFilledMatchRecord(evaluation.record)
      : evaluation.downloadRecord;
  });

  if (records.length !== coverage.eligibleMatchCount) {
    return { kind: 'unavailable', reason: 'coverage-inconsistent' };
  }

  return {
    kind: 'available',
    fileName: 'paris-2024-football-matches-null-filled.json',
    records,
    includedCount: records.length,
    nullFilledCount: coverage.eligibleMatchCount - coverage.completeRecordCount,
  };
}

export function serializeNullFilledMatchExport(
  plan: Extract<NullFilledMatchExportPlan, { kind: 'available' }>,
): string {
  return JSON.stringify(plan.records, null, 2);
}

export function downloadSingleMatchRecord(
  record: DownloadableMatchRecord,
  eventUnitCode: string,
  documentRef: Document = document,
  urlApi: ObjectUrlApi = URL,
): string {
  if (!/^[A-Za-z0-9_-]+$/.test(eventUnitCode)) {
    throw new Error(`Cannot create a safe filename for event-unit code: ${eventUnitCode}`);
  }

  const fileName = `paris-2024-football-${eventUnitCode}.json`;
  downloadJsonFile(JSON.stringify(record, null, 2), fileName, documentRef, urlApi);
  return fileName;
}

export function downloadMatchRecordExport(
  plan: ExportableMatchRecordPlan,
  documentRef: Document = document,
  urlApi: ObjectUrlApi = URL,
): void {
  downloadJsonFile(serializeMatchRecordExport(plan), plan.fileName, documentRef, urlApi);
}

export function downloadNullFilledMatchExport(
  plan: Extract<NullFilledMatchExportPlan, { kind: 'available' }>,
  documentRef: Document = document,
  urlApi: ObjectUrlApi = URL,
): void {
  downloadJsonFile(serializeNullFilledMatchExport(plan), plan.fileName, documentRef, urlApi);
}
