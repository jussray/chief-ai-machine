import test from 'node:test';
import assert from 'node:assert/strict';
import { partnerSummary } from './partner-pilot.mjs';
test('excludes other partners, unverified records and duplicate identical receipts', () => { const a = { partnerId: 'p1', receiptId: 'r1', currency: 'USD', netMinor: 500, verified: true }; assert.deepEqual(partnerSummary('p1', 'USD', [a, a, { ...a, receiptId: 'r2', partnerId: 'p2' }, { ...a, receiptId: 'r3', verified: false }]), { receiptCount: 1, netMinor: 500, currency: 'USD', canAuthorize: false }); });
test('conflicting duplicate receipts fail closed', () => { const a = { partnerId: 'p1', receiptId: 'r1', currency: 'USD', netMinor: 500, verified: true }; assert.throws(() => partnerSummary('p1', 'USD', [a, { ...a, netMinor: 501 }])); });
