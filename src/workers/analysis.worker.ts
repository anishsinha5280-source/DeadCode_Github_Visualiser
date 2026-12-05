import { analyzeRepositoryFull } from '../analysis/analyzePipeline';
import type {
  GitEvolutionData,
  IngestionNotice,
  RawSourceFile,
  RepoAnalysis,
} from '../analysis/types';

export interface WorkerAnalyzeRequest {
  type: 'analyze';
  jobId: string;
  files: RawSourceFile[];
  repoName?: string;
  sourceKind?: RepoAnalysis['sourceKind'];
  sourceRef?: string;
  gitEvolution?: GitEvolutionData;
  ingestionNotice?: IngestionNotice;
}

export type WorkerOutboundMessage =
  | {
      type: 'progress';
      jobId: string;
      stage: string;
      percent: number;
      detail?: string;
    }
  | {
      type: 'result';
      jobId: string;
      analysis: RepoAnalysis;
    }
  | {
      type: 'error';
      jobId: string;
      message: string;
    };

self.onmessage = (event: MessageEvent<WorkerAnalyzeRequest>) => {
  const msg = event.data;
  if (!msg || msg.type !== 'analyze') return;

  try {
    const analysis = analyzeRepositoryFull(msg.files, {
      repoName: msg.repoName,
      sourceKind: msg.sourceKind,
      sourceRef: msg.sourceRef,
      gitEvolution: msg.gitEvolution,
      ingestionNotice: msg.ingestionNotice,
      onProgress: (stage, percent, detail) => {
        const update: WorkerOutboundMessage = {
          type: 'progress',
          jobId: msg.jobId,
          stage,
          percent,
          detail,
        };
        self.postMessage(update);
      },
    });

    const done: WorkerOutboundMessage = {
      type: 'result',
      jobId: msg.jobId,
      analysis,
    };
    self.postMessage(done);
  } catch (err) {
    const fail: WorkerOutboundMessage = {
      type: 'error',
      jobId: msg.jobId,
      message: err instanceof Error ? err.message : 'Static analysis failed inside worker.',
    };
    self.postMessage(fail);
  }
};
