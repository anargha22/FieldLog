import type { Visit } from '../types/visit';

export interface SyncRepository {
  listNeedingSync(): Promise<Visit[]>;
  setStatus(id: string, status: 'synced' | 'failed'): Promise<void>;
}

export type VisitSender = (visit: Visit) => Promise<void>;

const inFlight = new Set<string>();

/** Sync is injected with a sender so a real API can replace the mock without changing UI code. */
export async function syncVisits(repository: SyncRepository, send: VisitSender): Promise<void> {
  const visits = await repository.listNeedingSync();
  await Promise.all(visits.map(async (visit) => {
    if (inFlight.has(visit.id)) return;
    inFlight.add(visit.id);
    try {
      await send(visit);
      await repository.setStatus(visit.id, 'synced');
    } catch {
      // Keep the complete record locally; only its retry state changes.
      await repository.setStatus(visit.id, 'failed');
    } finally {
      inFlight.delete(visit.id);
    }
  }));
}

/** Assignment mock: deterministic successful server acknowledgement keyed by the visit ID. */
export async function mockSendVisit(_visit: Visit): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 250));
}
