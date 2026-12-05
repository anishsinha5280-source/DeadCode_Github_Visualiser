import type { RepoAnalysis, StoredSnapshotSummary } from '../analysis/types';

const DB_NAME = 'deadcode_archaeologist_db';
const DB_VERSION = 1;
const STORE_NAME = 'snapshots';
const MAX_SNAPSHOTS = 12;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('analyzedAt', 'analyzedAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

/**
 * Strip full raw file contents before persisting to IndexedDB so uploaded source code
 * is not retained unnecessarily in browser storage.
 */
function sanitizeForStorage(analysis: RepoAnalysis): RepoAnalysis {
  return {
    ...analysis,
    nodes: analysis.nodes.map((n) => ({
      ...n,
      content: n.content.slice(0, 600), // Keep only tiny header snippet for cached comparison previews
    })),
  };
}

export async function saveAnalysisSnapshot(analysis: RepoAnalysis): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(sanitizeForStorage(analysis));

    const allReq = store.getAll();
    allReq.onsuccess = () => {
      const records = (allReq.result as RepoAnalysis[]).sort((a, b) =>
        b.analyzedAt.localeCompare(a.analyzedAt),
      );
      if (records.length > MAX_SNAPSHOTS) {
        for (const stale of records.slice(MAX_SNAPSHOTS)) {
          store.delete(stale.id);
        }
      }
    };

    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Non-fatal in private browsing / restricted environments
  }
}

export async function listSnapshotSummaries(): Promise<StoredSnapshotSummary[]> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const items = await new Promise<RepoAnalysis[]>((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result as RepoAnalysis[]);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items
      .sort((a, b) => b.analyzedAt.localeCompare(a.analyzedAt))
      .map((item) => ({
        id: item.id,
        repoName: item.repoName,
        sourceKind: item.sourceKind,
        analyzedAt: item.analyzedAt,
        totalFiles: item.stats.totalFiles,
        healthScore: item.stats.healthScore,
      }));
  } catch {
    return [];
  }
}

export async function loadSnapshotById(id: string): Promise<RepoAnalysis | null> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const item = await new Promise<RepoAnalysis | undefined>((resolve, reject) => {
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result as RepoAnalysis | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return item || null;
  } catch {
    return null;
  }
}

export async function clearAllStoredSnapshots(): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}
