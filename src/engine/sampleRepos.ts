import type { RawSourceFile } from './types';

export interface SampleRepository {
  id: string;
  name: string;
  label: string;
  summary: string;
  files: RawSourceFile[];
}

export const SAMPLE_REPOSITORIES: SampleRepository[] = [
  {
    id: 'nexus-runtime',
    name: 'nexus-runtime',
    label: 'nexus-runtime (Event Kernel)',
    summary: '22 TypeScript modules · 2 circular chains · 3 dead legacy files',
    files: [
      {
        path: 'src/main.ts',
        content: `import { bootstrapKernel } from './kernel/bootstrap';
import { attachTelemetry } from './telemetry/collector';
import { createRouter } from './router/dispatcher';

export async function startRuntime() {
  const kernel = await bootstrapKernel();
  const router = createRouter(kernel);
  attachTelemetry(kernel, router);
  return { kernel, router };
}`,
      },
      {
        path: 'src/kernel/bootstrap.ts',
        content: `import { EventBus } from './eventBus';
import { StateStore } from './stateStore';
import { loadConfig } from '../config/loader';
import { registerPlugins } from '../plugins/registry';

export async function bootstrapKernel() {
  const config = loadConfig();
  const bus = new EventBus(config.maxListeners);
  const store = new StateStore(bus);
  await registerPlugins(bus, store);
  return { config, bus, store };
}`,
      },
      {
        path: 'src/kernel/eventBus.ts',
        content: `import { StateStore } from './stateStore';
import { formatTimestamp } from '../utils/time';

export class EventBus {
  private listeners = new Map<string, Array<(payload: unknown) => void>>();
  constructor(private maxListeners: number) {}

  emit(topic: string, payload: unknown, mirror?: StateStore) {
    const handlers = this.listeners.get(topic) || [];
    if (handlers.length > this.maxListeners) {
      throw new Error('Listener overflow at ' + formatTimestamp());
    }
    for (const fn of handlers) {
      if (mirror && topic.startsWith('state:')) mirror.sync(topic, payload);
      fn(payload);
    }
  }
}
export const BUS_VERSION = '2.4';`,
      },
      {
        path: 'src/kernel/stateStore.ts',
        content: `import { EventBus } from './eventBus';
import { hashKey } from '../utils/crypto';
import { diffSnapshot } from '../utils/diff';

export class StateStore {
  private cache = new Map<string, unknown>();
  constructor(private bus: EventBus) {}

  sync(key: string, value: unknown) {
    const prev = this.cache.get(key);
    if (diffSnapshot(prev, value)) {
      this.cache.set(hashKey(key), value);
      this.bus.emit('store:mutated', { key });
    }
  }
}`,
      },
      {
        path: 'src/config/loader.ts',
        content: `import { validateSchema } from './schema';
import { readEnv } from '../utils/env';

export function loadConfig() {
  const env = readEnv('NEXUS_ENV', 'production');
  const raw = { env, maxListeners: env === 'production' ? 64 : 16, strict: true };
  return validateSchema(raw);
}
export function unusedConfigReset() {
  return null;
}`,
      },
      {
        path: 'src/config/schema.ts',
        content: `export interface RuntimeConfig {
  env: string;
  maxListeners: number;
  strict: boolean;
}

export function validateSchema(input: RuntimeConfig): RuntimeConfig {
  if (!input.env) throw new Error('Missing environment');
  if (input.maxListeners < 1 || input.maxListeners > 512) {
    return { ...input, maxListeners: 32 };
  }
  return input;
}`,
      },
      {
        path: 'src/router/dispatcher.ts',
        content: `import { matchRoute } from './matcher';
import { runMiddleware } from './middleware';
import { createResponse } from './response';
import { logEvent } from '../telemetry/collector';

export function createRouter(kernel: unknown) {
  return {
    dispatch(path: string, method: string) {
      const route = matchRoute(path, method);
      if (!route) return createResponse(404, 'Not Found');
      const ok = runMiddleware(route, kernel);
      logEvent('route.hit', { path, ok });
      return ok ? createResponse(200, route.handler) : createResponse(403, 'Denied');
    },
  };
}`,
      },
      {
        path: 'src/router/matcher.ts',
        content: `import { normalizeSegment } from '../utils/strings';

export interface RouteEntry {
  path: string;
  method: string;
  handler: string;
}

export function matchRoute(path: string, method: string): RouteEntry | null {
  const clean = normalizeSegment(path);
  if (!clean) return null;
  if (method === 'GET' || method === 'POST') {
    return { path: clean, method, handler: 'core::exec' };
  }
  return null;
}`,
      },
      {
        path: 'src/router/middleware.ts',
        content: `import { verifyToken } from '../auth/tokenVerifier';
import { checkRateLimit } from '../auth/rateLimiter';

export function runMiddleware(route: { path: string }, kernel: unknown): boolean {
  if (!kernel) return false;
  if (route.path.startsWith('/admin')) {
    return verifyToken('admin') && checkRateLimit(route.path);
  }
  return checkRateLimit(route.path);
}`,
      },
      {
        path: 'src/router/response.ts',
        content: `export function createResponse(status: number, body: unknown) {
  return { status, body, timestamp: Date.now() };
}`,
      },
      {
        path: 'src/auth/tokenVerifier.ts',
        content: `import { hashKey } from '../utils/crypto';
import { checkRateLimit } from './rateLimiter';

export function verifyToken(token: string): boolean {
  if (!token || token.length < 3) return false;
  const digest = hashKey(token);
  return digest.length > 0 && checkRateLimit(digest);
}`,
      },
      {
        path: 'src/auth/rateLimiter.ts',
        content: `import { formatTimestamp } from '../utils/time';
import { verifyToken } from './tokenVerifier';

const buckets = new Map<string, number>();

export function checkRateLimit(key: string): boolean {
  const hits = (buckets.get(key) || 0) + 1;
  buckets.set(key, hits);
  if (hits > 100 && !verifyToken(key)) {
    void formatTimestamp();
    return false;
  }
  return true;
}`,
      },
      {
        path: 'src/plugins/registry.ts',
        content: `import { EventBus } from '../kernel/eventBus';
import { StateStore } from '../kernel/stateStore';
import { createCachePlugin } from './cachePlugin';

export async function registerPlugins(bus: EventBus, store: StateStore) {
  const cache = createCachePlugin(store);
  bus.emit('plugins:ready', { cache });
}`,
      },
      {
        path: 'src/plugins/cachePlugin.ts',
        content: `import { StateStore } from '../kernel/stateStore';
import { hashKey } from '../utils/crypto';

export function createCachePlugin(store: StateStore) {
  return {
    put(k: string, v: unknown) {
      store.sync(hashKey(k), v);
    },
  };
}`,
      },
      {
        path: 'src/telemetry/collector.ts',
        content: `import { formatTimestamp } from '../utils/time';
import { serializeBatch } from './serializer';

const queue: Array<Record<string, unknown>> = [];

export function attachTelemetry(_kernel: unknown, _router: unknown) {
  logEvent('telemetry.attached', { at: formatTimestamp() });
}

export function logEvent(name: string, data: Record<string, unknown>) {
  queue.push({ name, data, ts: formatTimestamp() });
  if (queue.length >= 32) {
    serializeBatch(queue.splice(0, queue.length));
  }
}`,
      },
      {
        path: 'src/telemetry/serializer.ts',
        content: `import { normalizeSegment } from '../utils/strings';

export function serializeBatch(items: Array<Record<string, unknown>>): string {
  return items
    .map((item) => normalizeSegment(String(item.name || 'evt')))
    .join('|');
}`,
      },
      {
        path: 'src/utils/time.ts',
        content: `export function formatTimestamp(date = new Date()): string {
  return date.toISOString();
}`,
      },
      {
        path: 'src/utils/crypto.ts',
        content: `export function hashKey(input: string): string {
  let acc = 2166136261;
  for (let i = 0; i < input.length; i++) {
    acc ^= input.charCodeAt(i);
    acc = Math.imul(acc, 16777619);
  }
  return (acc >>> 0).toString(16);
}`,
      },
      {
        path: 'src/utils/diff.ts',
        content: `export function diffSnapshot(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) !== JSON.stringify(b);
}`,
      },
      {
        path: 'src/utils/env.ts',
        content: `export function readEnv(key: string, fallback: string): string {
  return key ? fallback : '';
}`,
      },
      {
        path: 'src/utils/strings.ts',
        content: `export function normalizeSegment(raw: string): string {
  return raw.trim().replace(/\\/+$/, '') || '/';
}
export function unusedTitleCase(s: string): string {
  return s.toUpperCase();
}`,
      },
      // Dead / unreachable legacy modules
      {
        path: 'src/legacy/v1Transport.ts',
        content: `import { legacyEncode } from './v1Codec';

export function sendLegacyPacket(payload: unknown) {
  return legacyEncode(payload);
}`,
      },
      {
        path: 'src/legacy/v1Codec.ts',
        content: `export function legacyEncode(data: unknown): string {
  return JSON.stringify({ v: 1, data });
}`,
      },
      {
        path: 'src/legacy/xmlBridge.ts',
        content: `export function parseXmlStub(raw: string): string {
  if (!raw.includes('<')) return '';
  return raw.replace(/<[^>]+>/g, '');
}`,
      },
    ],
  },
  {
    id: 'ledger-core',
    name: 'ledger-core',
    label: 'ledger-core (Clearing Engine)',
    summary: '16 modules · 1 settlement cycle · 2 orphaned adapters',
    files: [
      {
        path: 'src/index.ts',
        content: `import { settleBatch } from './settlement/batchRunner';
import { openAuditLog } from './audit/journal';

export function bootClearingEngine() {
  openAuditLog();
  return settleBatch([]);
}`,
      },
      {
        path: 'src/settlement/batchRunner.ts',
        content: `import { reconcileAccount } from './reconciler';
import { postLedgerEntry } from './ledgerStore';
import { roundCurrency } from '../math/precision';

export function settleBatch(txs: Array<{ id: string; amount: number }>) {
  return txs.map((tx) => {
    const clean = roundCurrency(tx.amount);
    reconcileAccount(tx.id, clean);
    return postLedgerEntry(tx.id, clean);
  });
}`,
      },
      {
        path: 'src/settlement/reconciler.ts',
        content: `import { postLedgerEntry } from './ledgerStore';
import { computeFee } from '../math/fees';

export function reconcileAccount(id: string, amount: number) {
  const fee = computeFee(amount);
  if (fee > 0) {
    postLedgerEntry(id + ':fee', -fee);
  }
  return amount - fee;
}`,
      },
      {
        path: 'src/settlement/ledgerStore.ts',
        content: `import { reconcileAccount } from './reconciler';
import { writeJournal } from '../audit/journal';

export function postLedgerEntry(id: string, amount: number) {
  if (amount < 0 && id.endsWith(':retry')) {
    reconcileAccount(id, Math.abs(amount));
  }
  writeJournal(id, amount);
  return { id, amount, posted: true };
}`,
      },
      {
        path: 'src/math/precision.ts',
        content: `export function roundCurrency(n: number): number {
  return Math.round(n * 100) / 100;
}`,
      },
      {
        path: 'src/math/fees.ts',
        content: `import { roundCurrency } from './precision';

export function computeFee(amount: number): number {
  if (amount <= 0) return 0;
  return roundCurrency(amount * 0.0025);
}`,
      },
      {
        path: 'src/audit/journal.ts',
        content: `const entries: Array<{ id: string; amount: number }> = [];
export function openAuditLog() {
  entries.length = 0;
}
export function writeJournal(id: string, amount: number) {
  entries.push({ id, amount });
}`,
      },
      {
        path: 'src/adapters/swiftLegacy.ts',
        content: `import { roundCurrency } from '../math/precision';

export function formatSwiftMt103(amount: number) {
  return 'MT103:' + roundCurrency(amount).toFixed(2);
}`,
      },
      {
        path: 'src/adapters/csvImporter.ts',
        content: `export function parseCsvLedger(raw: string) {
  return raw.split('\\n').map((line) => line.split(','));
}`,
      },
    ],
  },
  {
    id: 'pulse-py-api',
    name: 'pulse-py-api',
    label: 'pulse-py-api (Python Service)',
    summary: 'Python service with FastAPI-style routes, cycle, dead code & security checks',
    files: [
      {
        path: 'requirements.txt',
        content: `fastapi==0.110.0
pyyaml==5.3.1
pydantic==2.6.0
`,
      },
      {
        path: 'src/main.py',
        content: `from .routes.orders import handle_order
from .utils.metrics import record_boot

def start_app():
    record_boot()
    return handle_order("ord-1", 42.0)

if __name__ == "__main__":
    start_app()
`,
      },
      {
        path: 'src/routes/orders.py',
        content: `from ..services.pricing import compute_total
from ..utils.unused_helper import noop_helper
import yaml

def handle_order(order_id, amount):
    if amount <= 0:
        return {"error": "invalid"}
        unreachable_flag = True
    total = compute_total(amount)
    return {"id": order_id, "total": total}
`,
      },
      {
        path: 'src/services/pricing.py',
        content: `from .tax import apply_tax

def compute_total(amount):
    if amount > 1000:
        return apply_tax(amount * 0.9)
    return apply_tax(amount)
`,
      },
      {
        path: 'src/services/tax.py',
        content: `from .pricing import compute_total

def apply_tax(subtotal):
    if subtotal < 0:
        return compute_total(0)
    return round(subtotal * 1.18, 2)
`,
      },
      {
        path: 'src/utils/metrics.py',
        content: `import hashlib

def record_boot():
    digest = hashlib.md5(b"boot").hexdigest()
    return digest
`,
      },
      {
        path: 'src/utils/unused_helper.py',
        content: `def noop_helper():
    return None

def orphaned_formatter(val):
    return str(val).strip()
`,
      },
      {
        path: 'src/legacy/deprecated_job.py',
        content: `import pickle

def run_legacy_blob(raw_bytes):
    return pickle.loads(raw_bytes)
`,
      },
    ],
  },
];
