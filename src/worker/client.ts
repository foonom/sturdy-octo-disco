import type { Solution, SolveOptions } from "../core/types";
import { SolveError } from "../core/types";
import { solveDirect } from "../core/solve";

interface WorkerReply {
  id: number;
  ok: boolean;
  solution?: Solution;
  error?: { message: string; hint?: string };
}

interface Pending {
  resolve: (solution: Solution) => void;
  reject: (error: SolveError) => void;
  timer: ReturnType<typeof setTimeout>;
}

let worker: Worker | null = null;
let sequence = 0;
const pending = new Map<number, Pending>();

function failAll(error: SolveError) {
  for (const entry of pending.values()) {
    clearTimeout(entry.timer);
    entry.reject(error);
  }
  pending.clear();
}

function getWorker(): Worker | null {
  if (typeof Worker === "undefined") return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL("./solver.worker.ts", import.meta.url), { type: "module" });
  } catch {
    return null;
  }
  worker.onmessage = (event: MessageEvent<WorkerReply>) => {
    const reply = event.data;
    const entry = pending.get(reply.id);
    if (!entry) return;
    pending.delete(reply.id);
    clearTimeout(entry.timer);
    if (reply.ok && reply.solution) {
      entry.resolve(reply.solution);
    } else {
      entry.reject(new SolveError(reply.error?.message ?? "The solver failed.", reply.error?.hint));
    }
  };
  worker.onerror = () => {
    failAll(new SolveError("The solver worker crashed", "Try a simpler input, or reload the page."));
    worker?.terminate();
    worker = null;
  };
  return worker;
}

/**
 * Runs the solver off the main thread. A runaway computation is terminated
 * after the timeout so the UI never freezes.
 */
export function solveAsync(input: string, options: SolveOptions = {}, timeoutMs = 7000): Promise<Solution> {
  const active = getWorker();
  if (!active) {
    try {
      return Promise.resolve(solveDirect(input, options));
    } catch (err) {
      return Promise.reject(err);
    }
  }
  const id = ++sequence;
  return new Promise<Solution>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      active.terminate();
      worker = null;
      reject(
        new SolveError(
          "This computation took too long",
          "Try a smaller expression, fewer terms, or a lower degree.",
        ),
      );
    }, timeoutMs);
    pending.set(id, { resolve, reject, timer });
    active.postMessage({ id, input, options });
  });
}

/** For tests and environments without workers. */
export { solveDirect };
