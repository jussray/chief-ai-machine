// Trusted, sanitized receipts only. This is a read-only projection, not an evidence verifier.
export function partnerSummary(partnerId, currency, receipts) {
  if (typeof partnerId !== 'string' || !partnerId || !/^[A-Z]{3}$/.test(currency)) throw new TypeError('invalid_scope');
  const seen = new Map();
  for (const r of receipts) {
    if (r?.partnerId !== partnerId || r.currency !== currency || r.verified !== true) continue;
    if (typeof r.receiptId !== 'string' || !r.receiptId || !Number.isSafeInteger(r.netMinor)) throw new TypeError('invalid_receipt');
    if (seen.has(r.receiptId) && seen.get(r.receiptId) !== r.netMinor) throw new Error('conflicting_receipt');
    seen.set(r.receiptId, r.netMinor);
  }
  const total = [...seen.values()].reduce((sum, n) => sum + BigInt(n), 0n);
  if (total > BigInt(Number.MAX_SAFE_INTEGER) || total < BigInt(Number.MIN_SAFE_INTEGER)) throw new RangeError('total_overflow');
  return { receiptCount: seen.size, netMinor: Number(total), currency, canAuthorize: false };
}
