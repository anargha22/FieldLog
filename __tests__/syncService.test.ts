import { syncVisits, type SyncRepository } from '../src/services/syncService';
import type { Visit } from '../src/types/visit';

const sample: Visit = {
  id: 'visit-1', shopName: 'Corner Shop', outcome: 'Successful Visit', note: '',
  createdAt: '2026-12-17T10:00:00.000Z', syncStatus: 'pending', photoUri: null,
};

function memoryRepository(initial: Visit[] = [sample]) {
  const rows = new Map(initial.map((visit) => [visit.id, { ...visit }]));
  const repository: SyncRepository = {
    listNeedingSync: async () => [...rows.values()].filter((visit) => visit.syncStatus !== 'synced'),
    setStatus: async (id, status) => {
      const visit = rows.get(id);
      if (visit) rows.set(id, { ...visit, syncStatus: status });
    },
  };
  return { repository, rows };
}

describe('syncVisits', () => {
  it('marks a pending visit synced after a successful acknowledgement', async () => {
    const { repository, rows } = memoryRepository();
    const sender = jest.fn().mockResolvedValue(undefined);
    await syncVisits(repository, sender);
    expect(sender).toHaveBeenCalledWith(sample);
    expect(rows.get(sample.id)?.syncStatus).toBe('synced');
  });

  it('keeps the locally stored visit and marks it failed when sync fails', async () => {
    const { repository, rows } = memoryRepository();
    await syncVisits(repository, async () => { throw new Error('server unavailable'); });
    expect(rows.get(sample.id)).toMatchObject({ id: sample.id, shopName: sample.shopName, syncStatus: 'failed' });
    expect(rows.has(sample.id)).toBe(true);
  });

  it('retries a failed visit and updates it after success', async () => {
    const failed = { ...sample, syncStatus: 'failed' as const };
    const { repository, rows } = memoryRepository([failed]);
    await syncVisits(repository, async () => undefined);
    expect(rows.get(sample.id)?.syncStatus).toBe('synced');
  });

  it('retries the same locally retained visit after a transient sender failure', async () => {
    const { repository, rows } = memoryRepository();
    await syncVisits(repository, async () => { throw new Error('temporary network error'); });
    expect(rows.get(sample.id)).toMatchObject({ id: sample.id, syncStatus: 'failed' });
    await syncVisits(repository, async () => undefined);
    expect(rows.get(sample.id)).toMatchObject({ id: sample.id, syncStatus: 'synced' });
    expect(rows.size).toBe(1);
  });

  it('does not remove a record when its latest synchronization fails', async () => {
    const { repository, rows } = memoryRepository();
    await syncVisits(repository, async () => { throw new Error('offline'); });
    expect(rows.size).toBe(1);
    expect(rows.get(sample.id)?.shopName).toBe('Corner Shop');
  });

  it('handles multiple pending visits in one sync pass', async () => {
    const second = { ...sample, id: 'visit-2', shopName: 'Market Street' };
    const { repository, rows } = memoryRepository([sample, second]);
    const sender = jest.fn().mockResolvedValue(undefined);
    await syncVisits(repository, sender);
    expect(sender).toHaveBeenCalledTimes(2);
    expect([...rows.values()].every((visit) => visit.syncStatus === 'synced')).toBe(true);
  });

  it('synchronizes visits with local photo attachments without changing their local URI', async () => {
    const withPhoto = { ...sample, photoUri: 'file:///documents/visit-photos/shop.jpg' };
    const { repository, rows } = memoryRepository([withPhoto]);
    const sender = jest.fn().mockResolvedValue(undefined);
    await syncVisits(repository, sender);
    expect(sender).toHaveBeenCalledWith(withPhoto);
    expect(rows.get(sample.id)).toMatchObject({ syncStatus: 'synced', photoUri: withPhoto.photoUri });
  });

  it('does not send the same visit concurrently from overlapping sync requests', async () => {
    const { repository, rows } = memoryRepository();
    let acknowledge!: () => void;
    const sender = jest.fn(() => new Promise<void>((resolve) => { acknowledge = resolve; }));
    const firstAttempt = syncVisits(repository, sender);
    const secondAttempt = syncVisits(repository, sender);
    await Promise.resolve();
    await Promise.resolve();
    expect(sender).toHaveBeenCalledTimes(1);
    acknowledge();
    await Promise.all([firstAttempt, secondAttempt]);
    expect(rows.get(sample.id)?.syncStatus).toBe('synced');
  });
});
