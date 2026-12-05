import { Worker } from 'node:worker_threads';

export interface SandboxExecutionResult {
  mode: 'sandbox' | 'error';
  stdout: string[];
  returnValue: string | null;
  error: string | null;
  executionMs: number;
}

const WORKER_SCRIPT = `
  const { parentPort, workerData } = require('node:worker_threads');
  const vm = require('node:vm');

  const logs = [];
  const formatVal = (v) => {
    if (typeof v === 'string') return v;
    if (v === undefined) return 'undefined';
    try { return JSON.stringify(v); } catch { return String(v); }
  };

  const sandbox = {
    console: {
      log: (...args) => { if (logs.length < 100) logs.push(args.map(formatVal).join(' ')); },
      warn: (...args) => { if (logs.length < 100) logs.push('[warn] ' + args.map(formatVal).join(' ')); },
      error: (...args) => { if (logs.length < 100) logs.push('[error] ' + args.map(formatVal).join(' ')); },
    },
    Math, JSON, Array, Object, String, Number, Boolean, Date, RegExp, Map, Set,
    parseInt, parseFloat, isNaN, isFinite,
  };

  vm.createContext(sandbox);
  const start = Date.now();
  try {
    const result = vm.runInContext(workerData.code, sandbox, { timeout: 1200 });
    parentPort.postMessage({
      mode: 'sandbox',
      stdout: logs,
      returnValue: result !== undefined ? formatVal(result) : null,
      error: null,
      executionMs: Date.now() - start,
    });
  } catch (err) {
    parentPort.postMessage({
      mode: 'error',
      stdout: logs,
      returnValue: null,
      error: err && err.message ? String(err.message) : String(err),
      executionMs: Date.now() - start,
    });
  }
`;

export function runJavaScriptInSandbox(code: string): Promise<SandboxExecutionResult> {
  if (code.length > 20000) {
    return Promise.resolve({
      mode: 'error',
      stdout: [],
      returnValue: null,
      error: 'Code exceeds 20,000 character sandbox limit.',
      executionMs: 0,
    });
  }

  return new Promise((resolve) => {
    let settled = false;
    const worker = new Worker(WORKER_SCRIPT, {
      eval: true,
      workerData: { code },
      resourceLimits: {
        maxOldGenerationSizeMb: 32,
        maxYoungGenerationSizeMb: 16,
      },
    });

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        worker.terminate().catch(() => {});
        resolve({
          mode: 'error',
          stdout: [],
          returnValue: null,
          error: 'Execution timed out (1.5s sandbox limit). Check for infinite loops.',
          executionMs: 1500,
        });
      }
    }, 1500);

    worker.on('message', (msg: SandboxExecutionResult) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        worker.terminate().catch(() => {});
        resolve(msg);
      }
    });

    worker.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({
          mode: 'error',
          stdout: [],
          returnValue: null,
          error: err.message,
          executionMs: 0,
        });
      }
    });
  });
}
