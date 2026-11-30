/**
 * Security Rules Test Suite for Sarvagya Hotel Firestore Rules.
 * Verifies all "Dirty Dozen" adversarial payloads and authorized flows.
 * Note: Intended to run against Firebase Emulator Suite (@firebase/rules-unit-testing).
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unverified Email Admin Spoof',
    collection: 'menuItems',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { price: 1 }
  },
  {
    id: 2,
    name: 'Self-Assigned Admin Role on User Create',
    collection: 'users',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'cust1', name: 'Attacker', email: 'a@b.com', role: 'admin' }
  },
  {
    id: 3,
    name: 'Role Escalation on User Update',
    collection: 'users',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { role: 'kitchen' }
  },
  {
    id: 4,
    name: 'Shadow Ghost Field on Order Create',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { isFreeOverride: true }
  },
  {
    id: 5,
    name: 'Identity Spoofing on Order Create',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { customerId: 'victim_uid' }
  },
  {
    id: 6,
    name: 'Customer Menu Price Tampering',
    collection: 'menuItems',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { price: 0 }
  },
  {
    id: 7,
    name: 'Customer State Shortcutting to Ready',
    collection: 'orders',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { orderStatus: 'ready', kitchenStatus: 'ready' }
  },
  {
    id: 8,
    name: 'Terminal State Mutation After Completed',
    collection: 'orders',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { orderStatus: 'cancelled' }
  },
  {
    id: 9,
    name: 'Cross-Customer PII Order Get',
    collection: 'orders',
    operation: 'get',
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 10,
    name: 'Blanket Order List Scraping',
    collection: 'orders',
    operation: 'list',
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 11,
    name: 'ID Poisoning & Resource Exhaustion',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { specialInstructions: 'X'.repeat(5000) }
  },
  {
    id: 12,
    name: 'Client-Forged Timestamp',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' }
  }
];
