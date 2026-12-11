import type { SolveOptions } from "../core/types";
import { solveDirect } from "../core/solve";

interface Request {
  id: number;
  input: string;
  options: SolveOptions;
}

self.onmessage = (event: MessageEvent<Request>) => {
  const { id, input, options } = event.data;
  try {
    const solution = solveDirect(input, options);
    self.postMessage({ id, ok: true, solution });
  } catch (err) {
    const error = err as Error & { hint?: string };
    self.postMessage({
      id,
      ok: false,
      error: {
        message: error?.message ?? "The solver could not handle that input.",
        hint: error?.hint,
      },
    });
  }
};
