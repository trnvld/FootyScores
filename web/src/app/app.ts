import { JsonPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import {
  createNullFilledMatchExportPlan,
  createMatchRecordExportPlan,
  downloadMatchRecordExport,
  downloadNullFilledMatchExport,
  downloadSingleMatchRecord,
} from './match-model/match-record-export';
import { generateMatchRecords } from './match-model/match-record.mapper';
import type {
  MatchRecordEvaluation,
  MatchRecordGeneration,
} from './match-model/match-record.models';
import { OfficialScheduleSource } from './schedule-source/official-schedule-source';

type AppState = 'idle' | 'loading' | 'loaded' | 'error';

interface MatchDownloadFeedback {
  eventUnitCode: string;
  message: string;
  kind: 'success' | 'error';
}

@Component({
  selector: 'fs-root',
  imports: [JsonPipe],
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  private readonly scheduleSource = inject(OfficialScheduleSource);

  protected readonly state = signal<AppState>('idle');
  protected readonly generation = signal<MatchRecordGeneration | null>(null);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly exportFeedback = signal<string | null>(null);
  protected readonly nullFilledExportFeedback = signal<string | null>(null);
  protected readonly matchDownloadFeedback = signal<MatchDownloadFeedback | null>(null);
  protected readonly selectedEvaluationIndex = signal<number | null>(null);
  protected readonly exportPlan = computed(() => {
    const generation = this.generation();
    return generation === null ? null : createMatchRecordExportPlan(generation);
  });
  protected readonly nullFilledExportPlan = computed(() => {
    const generation = this.generation();
    return generation === null ? null : createNullFilledMatchExportPlan(generation);
  });
  protected readonly selectedEvaluation = computed(() => {
    const index = this.selectedEvaluationIndex();
    return index === null ? null : (this.generation()?.evaluations[index] ?? null);
  });

  protected async loadSchedule(): Promise<void> {
    if (this.state() === 'loading') {
      return;
    }

    this.state.set('loading');
    this.errorMessage.set(null);
    this.exportFeedback.set(null);
    this.nullFilledExportFeedback.set(null);
    this.matchDownloadFeedback.set(null);
    this.generation.set(null);
    this.selectedEvaluationIndex.set(null);

    try {
      const generation = generateMatchRecords(await this.scheduleSource.load());
      this.generation.set(generation);
      this.selectedEvaluationIndex.set(generation.evaluations.length > 0 ? 0 : null);
      this.state.set('loaded');
    } catch (error) {
      this.errorMessage.set(error instanceof Error ? error.message : String(error));
      this.state.set('error');
    }
  }

  protected selectEvaluation(index: number): void {
    this.selectedEvaluationIndex.set(index);
  }

  protected isSelected(index: number): boolean {
    return this.selectedEvaluationIndex() === index;
  }

  protected isComplete(evaluation: MatchRecordEvaluation): boolean {
    return evaluation.status === 'complete';
  }

  protected matchDownloadFeedbackFor(eventUnitCode: string): MatchDownloadFeedback | null {
    const feedback = this.matchDownloadFeedback();
    return feedback?.eventUnitCode === eventUnitCode ? feedback : null;
  }

  protected downloadMatchRecord(evaluation: MatchRecordEvaluation): void {
    try {
      const record =
        evaluation.status === 'complete' ? evaluation.record : evaluation.downloadRecord;
      const fileName = downloadSingleMatchRecord(record, evaluation.eventUnitCode);
      this.matchDownloadFeedback.set({
        eventUnitCode: evaluation.eventUnitCode,
        message:
          evaluation.status === 'complete'
            ? `Download started: ${fileName}.`
            : `Download started: ${fileName}. Missing values were written as null.`,
        kind: 'success',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.matchDownloadFeedback.set({
        eventUnitCode: evaluation.eventUnitCode,
        message: `JSON download failed: ${message}`,
        kind: 'error',
      });
    }
  }

  protected downloadExport(): void {
    const plan = this.exportPlan();
    if (plan === null || plan.kind === 'unavailable') {
      this.exportFeedback.set('JSON export is not available for the current results.');
      return;
    }

    try {
      downloadMatchRecordExport(plan);
      this.exportFeedback.set(`Download started: ${plan.includedCount} match records.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.exportFeedback.set(`JSON export failed: ${message}`);
    }
  }

  protected downloadNullFilledExport(): void {
    const plan = this.nullFilledExportPlan();
    if (plan === null || plan.kind === 'unavailable') {
      this.nullFilledExportFeedback.set(
        'All-match JSON export is not available for the current results.',
      );
      return;
    }

    try {
      downloadNullFilledMatchExport(plan);
      this.nullFilledExportFeedback.set(
        `Download started: ${plan.includedCount} eligible match records; ${plan.nullFilledCount} include unavailable values as null.`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.nullFilledExportFeedback.set(`All-match JSON export failed: ${message}`);
    }
  }
}
