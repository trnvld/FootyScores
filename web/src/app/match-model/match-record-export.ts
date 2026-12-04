import type { MatchRecord, MatchRecordGeneration } from './match-record.models';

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

type ObjectUrlApi = Pick<typeof URL, 'createObjectURL' | 'revokeObjectURL'>;

function uniqueSorted(values: Iterable<string>): string[] {
  return [...new Set(values)].sort();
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

export function downloadMatchRecordExport(
  plan: ExportableMatchRecordPlan,
  documentRef: Document = document,
  urlApi: ObjectUrlApi = URL,
): void {
  const blob = new Blob([serializeMatchRecordExport(plan)], {
    type: 'application/json',
  });
  const objectUrl = urlApi.createObjectURL(blob);
  const anchor = documentRef.createElement('a');
  anchor.href = objectUrl;
  anchor.download = plan.fileName;
  documentRef.body.appendChild(anchor);

  try {
    anchor.click();
  } finally {
    anchor.remove();
    urlApi.revokeObjectURL(objectUrl);
  }
}
