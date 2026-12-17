export const OUTCOMES = [
  'Successful Visit',
  'Shop Closed',
  'Customer Unavailable',
  'Order Collected',
  'Follow-up Required',
] as const;

export type Outcome = (typeof OUTCOMES)[number];
export type SyncStatus = 'pending' | 'synced' | 'failed';

export type Visit = {
  id: string;
  shopName: string;
  outcome: Outcome;
  note: string;
  createdAt: string;
  syncStatus: SyncStatus;
  photoUri: string | null;
};

export type NewVisit = Omit<Visit, 'id' | 'createdAt' | 'syncStatus' | 'photoUri'> & { photoUri?: string | null };
