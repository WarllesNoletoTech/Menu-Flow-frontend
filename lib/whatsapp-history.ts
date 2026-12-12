export type HistoryMessage = { _id: string; createdAt: string };
/** Merge statuses and new messages without duplicates or an unbounded thread. */
export function mergeWhatsAppHistory<T extends HistoryMessage>(current: readonly T[], changes: readonly T[], limit = 100): T[] {
  const byId = new Map<string, T>();
  for (const message of current) byId.set(message._id, message);
  for (const message of changes) byId.set(message._id, message);
  return [...byId.values()].sort((a, b) => {
    const order = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    return order || a._id.localeCompare(b._id);
  }).slice(-limit);
}
