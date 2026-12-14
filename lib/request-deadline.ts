export const AUTH_REQUEST_TIMEOUT_MS = 15_000;

export class RequestTimeoutError extends Error {
  constructor() {
    super('O servidor demorou para responder. Tente novamente em instantes.');
    this.name = 'RequestTimeoutError';
  }
}

/** Bounds the entire operation, including response body consumption. */
export async function withRequestDeadline<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  parent?: AbortSignal | null,
  timeoutMs = AUTH_REQUEST_TIMEOUT_MS,
): Promise<T> {
  if (parent?.aborted) throw parent.reason;
  const controller = new AbortController();
  const relay = () => controller.abort(parent?.reason);
  parent?.addEventListener('abort', relay, { once: true });
  let rejectAbort: (() => void) | undefined;
  const aborted = new Promise<never>((_, reject) => {
    rejectAbort = () => reject(controller.signal.reason);
    controller.signal.addEventListener('abort', rejectAbort, { once: true });
  });
  const timer = setTimeout(() => controller.abort(new RequestTimeoutError()), timeoutMs);
  try {
    const result = await Promise.race([operation(controller.signal), aborted]);
    if (controller.signal.aborted) throw controller.signal.reason;
    return result;
  } finally {
    clearTimeout(timer);
    parent?.removeEventListener('abort', relay);
    if (rejectAbort) controller.signal.removeEventListener('abort', rejectAbort);
  }
}
