type RefreshContext = { signal: AbortSignal; isCurrent: () => boolean };
type RefreshWork = (context: RefreshContext) => Promise<void>;
type RefreshOperation = { scope: string; controller: AbortController; promise: Promise<void>; queued?: RefreshWork };

/** Share overlapping poll/socket refreshes and cancel them when the viewed resource changes. */
export class BackgroundRefresh {
  private active?: RefreshOperation;

  run(scope: string, work: RefreshWork, afterCurrent = false): Promise<void> {
    if (this.active?.scope === scope) {
      // A socket event can describe data newer than an already-running GET.
      // Keep only one follow-up; polling ticks simply reuse the current request.
      if (afterCurrent) this.active.queued = work;
      return this.active.promise;
    }
    this.cancel();
    const operation: RefreshOperation = { scope, controller: new AbortController(), promise: Promise.resolve() };
    this.active = operation;
    const context: RefreshContext = {
      signal: operation.controller.signal,
      isCurrent: () => this.active === operation && !operation.controller.signal.aborted,
    };
    operation.promise = Promise.resolve().then(async () => {
      let next: RefreshWork | undefined = work;
      while (next && context.isCurrent()) {
        operation.queued = undefined;
        await next(context);
        next = operation.queued;
      }
    }).finally(() => { if (this.active === operation) this.active = undefined; });
    return operation.promise;
  }

  cancel() {
    this.active?.controller.abort();
    this.active = undefined;
  }
}
