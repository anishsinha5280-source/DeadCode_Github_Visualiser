import { analyzeRepositoryFull } from '../analysis/analyzePipeline';
import type { RawSourceFile, RepoAnalysis } from '../analysis/types';

export function analyzeRepository(
  rawFiles: RawSourceFile[],
  overrideName?: string,
): RepoAnalysis {
  return analyzeRepositoryFull(rawFiles, {
    repoName: overrideName,
    sourceKind: 'sample',
  });
}
