jest.mock('../src/database/database', () => ({ getDatabase: jest.fn() }));

import { getDatabase } from '../src/database/database';
import { visitRepository } from '../src/database/visitRepository';

describe('visitRepository.create', () => {
  it('saves a complete pending visit locally before returning it', async () => {
    const runAsync = jest.fn().mockResolvedValue({ lastInsertRowId: 1 });
    (getDatabase as jest.Mock).mockResolvedValue({ runAsync });
    const visit = await visitRepository.create({ shopName: 'Corner Shop', outcome: 'Order Collected', note: 'Two cartons' });
    expect(runAsync).toHaveBeenCalledWith(
      'INSERT INTO visits (id, shop_name, outcome, note, created_at, sync_status, photo_uri) VALUES (?, ?, ?, ?, ?, ?, ?)',
      visit.id, 'Corner Shop', 'Order Collected', 'Two cartons', visit.createdAt, 'pending', null,
    );
    expect(visit.syncStatus).toBe('pending');
    expect(visit.id).toBeTruthy();
  });

  it('persists an optional local photo URI with a visit', async () => {
    const runAsync = jest.fn().mockResolvedValue({ lastInsertRowId: 1 });
    (getDatabase as jest.Mock).mockResolvedValue({ runAsync });
    const photoUri = 'file:///documents/visit-photos/visit-photo.jpg';
    const visit = await visitRepository.create({ shopName: 'Corner Shop', outcome: 'Successful Visit', note: '', photoUri });
    expect(runAsync).toHaveBeenCalledWith(
      'INSERT INTO visits (id, shop_name, outcome, note, created_at, sync_status, photo_uri) VALUES (?, ?, ?, ?, ?, ?, ?)',
      visit.id, 'Corner Shop', 'Successful Visit', '', visit.createdAt, 'pending', photoUri,
    );
    expect(visit.photoUri).toBe(photoUri);
  });

  it('queries only the current local calendar day in newest-first order', async () => {
    const getAllAsync = jest.fn().mockResolvedValue([]);
    (getDatabase as jest.Mock).mockResolvedValue({ getAllAsync });
    await visitRepository.listToday(new Date('2026-12-17T12:00:00.000Z'));
    expect(getAllAsync).toHaveBeenCalledWith(
      'SELECT * FROM visits WHERE created_at >= ? AND created_at < ? ORDER BY created_at DESC',
      expect.any(String), expect.any(String),
    );
    const [, start, end] = getAllAsync.mock.calls[0];
    expect(new Date(start).getTime()).toBeLessThan(new Date(end).getTime());
  });

  it('maps the stored photo URI back onto a visit', async () => {
    const photoUri = 'file:///documents/visit-photos/shop.jpg';
    const getAllAsync = jest.fn().mockResolvedValue([{
      id: 'visit-photo', shop_name: 'Corner Shop', outcome: 'Successful Visit', note: '',
      created_at: '2026-12-17T10:00:00.000Z', sync_status: 'pending', photo_uri: photoUri,
    }]);
    (getDatabase as jest.Mock).mockResolvedValue({ getAllAsync });
    const visits = await visitRepository.listToday();
    expect(visits[0].photoUri).toBe(photoUri);
  });
});
