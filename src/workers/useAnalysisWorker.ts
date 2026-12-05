import { useCallback, useEffect, useRef, useState } from 'react';
import { analyzeRepositoryFull } from '../analysis/analyzePipeline';
import type {
  AnalysisProgress,
  GitEvolutionData,
  IngestionNotice,
  RawSourceFile,
  RepoAnalysis,
} from '../analysis/types';
import type { WorkerAnalyzeRequest, WorkerOutboundMessage } from './analysis.worker';

export type AnalysisStatus = 'idle' | 'uploading' | 'analyzing' | 'completed' | 'error' | 'cancelled';

export interface RunAnalysisPayload {
  files: RawSourceFile[];
  repoName?: string;
  sourceKind?: RepoAnalysis['sourceKind'];
  sourceRef?: string;
  gitEvolution?: GitEvolutionData;
  ingestionNotice?: IngestionNotice;
}

export function useAnalysisWorker() {
  const workerRef = useRef<Worker | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const jobIdRef = useRef<string>('');

  const [status, setStatus] = useState<AnalysisStatus>('idle');
  const [progress, setProgress] = useState<AnalysisProgress>({ stage: '', percent: 0 });
  const [error, setError] = useState<string | null>(null);

  const terminateWorker = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      terminateWorker();
    };
  }, [terminateWorker]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    terminateWorker();
    jobIdRef.current = '';
    setStatus('cancelled');
    setProgress({ stage: 'Cancelled', percent: 0 });
  }, [terminateWorker]);

  const beginUpload = useCallback((detail: string) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setError(null);
    setStatus('uploading');
    setProgress({ stage: detail, percent: 8 });
    return controller.signal;
  }, []);

  const updateProgress = useCallback((stage: string, percent: number, detail?: string) => {
    setProgress({ stage, percent, detail });
  }, []);

  const runAnalysis = useCallback(
    (payload: RunAnalysisPayload): Promise<RepoAnalysis> => {
      terminateWorker();
      const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      jobIdRef.current = jobId;
      setError(null);
      setStatus('analyzing');
      setProgress({ stage: 'Starting Web Worker analyzer', percent: 40 });

      return new Promise<RepoAnalysis>((resolve, reject) => {
        if (typeof Worker === 'undefined') {
          try {
            const res = analyzeRepositoryFull(payload.files, {
              repoName: payload.repoName,
              sourceKind: payload.sourceKind,
              sourceRef: payload.sourceRef,
              gitEvolution: payload.gitEvolution,
              ingestionNotice: payload.ingestionNotice,
              onProgress: (stage, percent, detail) =>
                setProgress({ stage, percent, detail }),
            });
            setStatus('completed');
            resolve(res);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Analysis failed';
            setStatus('error');
            setError(msg);
            reject(err);
          }
          return;
        }

        const worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), {
          type: 'module',
        });
        workerRef.current = worker;

        worker.onmessage = (ev: MessageEvent<WorkerOutboundMessage>) => {
          const data = ev.data;
          if (!data || data.jobId !== jobIdRef.current) return;

          if (data.type === 'progress') {
            setProgress({ stage: data.stage, percent: data.percent, detail: data.detail });
          } else if (data.type === 'result') {
            setStatus('completed');
            setProgress({ stage: 'Analysis complete', percent: 100 });
            terminateWorker();
            resolve(data.analysis);
          } else if (data.type === 'error') {
            setStatus('error');
            setError(data.message);
            terminateWorker();
            reject(new Error(data.message));
          }
        };

        worker.onerror = () => {
          // Graceful fallback to main thread if worker fails to load
          terminateWorker();
          try {
            const res = analyzeRepositoryFull(payload.files, {
              repoName: payload.repoName,
              sourceKind: payload.sourceKind,
              sourceRef: payload.sourceRef,
              gitEvolution: payload.gitEvolution,
              ingestionNotice: payload.ingestionNotice,
            });
            setStatus('completed');
            resolve(res);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Analysis failed';
            setStatus('error');
            setError(msg);
            reject(err);
          }
        };

        const req: WorkerAnalyzeRequest = {
          type: 'analyze',
          jobId,
          files: payload.files,
          repoName: payload.repoName,
          sourceKind: payload.sourceKind,
          sourceRef: payload.sourceRef,
          gitEvolution: payload.gitEvolution,
          ingestionNotice: payload.ingestionNotice,
        };
        worker.postMessage(req);
      });
    },
    [terminateWorker],
  );

  const fail = useCallback((message: string) => {
    setStatus('error');
    setError(message);
  }, []);

  return {
    status,
    progress,
    error,
    beginUpload,
    updateProgress,
    runAnalysis,
    cancel,
    fail,
    setError,
  };
}
