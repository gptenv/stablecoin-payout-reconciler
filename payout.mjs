export const USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const ADDRESS = /^0x[0-9a-f]{40}$/i;
const HASH = /^0x[0-9a-f]{64}$/i;
const QUANTITY = /^0x(?:0|[1-9a-f][0-9a-f]{0,15})$/i;
const ADDRESS_WORD = /^0x0{24}[0-9a-f]{40}$/i;
const AMOUNT = /^[1-9][0-9]{0,77}$/;
const UINT256_MAX = (1n << 256n) - 1n;

function coordinate(transaction, index) {
  if (typeof transaction !== 'string' || !HASH.test(transaction) ||
      typeof index !== 'string' || !QUANTITY.test(index)) {
    throw new Error('Each transfer must have a transaction hash and hex log index.');
  }
  return `${transaction.toLowerCase()}:${index.toLowerCase()}`;
}

export function reconcilePayouts({ expected, receipts } = {}) {
  if (!Array.isArray(expected) || !expected.length || expected.length > 200 ||
      !Array.isArray(receipts) || receipts.length > 200) {
    throw new Error('Supply 1 to 200 expected payouts and up to 200 Base receipt objects.');
  }
  const statuses = new Map();
  const transfers = new Map();
  let logCount = 0;
  for (const receipt of receipts) {
    const { transactionHash: hash, status, logs } = receipt ?? {};
    if (typeof hash !== 'string' || !HASH.test(hash) ||
        !['0x0', '0x1'].includes(status) || !Array.isArray(logs)) {
      throw new Error('Receipts require transactionHash, status 0x0 or 0x1, and logs.');
    }
    const transaction = hash.toLowerCase();
    if (statuses.has(transaction)) throw new Error('Duplicate receipt transaction hash.');
    statuses.set(transaction, status);
    logCount += logs.length;
    if (logCount > 1000) throw new Error('Supply at most 1,000 total receipt logs.');
    if (status === '0x0') continue;
    for (const log of logs) {
      if (typeof log?.address !== 'string' || log.address.toLowerCase() !== USDC ||
          typeof log.topics?.[0] !== 'string' || log.topics[0].toLowerCase() !== TRANSFER) continue;
      if (!Array.isArray(log.topics) || log.topics.length !== 3) {
        throw new Error('Found a malformed USDC transfer log.');
      }
      const [, from, to] = log.topics;
      if (typeof from !== 'string' || !ADDRESS_WORD.test(from) ||
          typeof to !== 'string' || !ADDRESS_WORD.test(to) ||
          typeof log.data !== 'string' || !HASH.test(log.data) ||
          (log.removed !== undefined && log.removed !== false) ||
          (log.transactionHash !== undefined && String(log.transactionHash).toLowerCase() !== transaction)) {
        throw new Error('Found a malformed or removed USDC transfer log.');
      }
      const key = coordinate(transaction, log.logIndex);
      if (transfers.has(key)) throw new Error('Duplicate receipt transfer coordinate.');
      transfers.set(key, { transaction_hash: transaction, log_index: log.logIndex.toLowerCase(),
        recipient: `0x${to.slice(-40).toLowerCase()}`, amount_micros: BigInt(log.data).toString() });
    }
  }
  const references = new Set();
  const coordinates = new Set();
  const findings = [];
  let matched = 0;
  let matchedMicros = 0n;
  const rows = expected.map(row => {
    const { reference, transaction_hash, log_index, recipient, amount_micros } = row ?? {};
    if (typeof reference !== 'string' || !reference.trim() || reference.length > 100 ||
        typeof transaction_hash !== 'string' || !HASH.test(transaction_hash) ||
        typeof recipient !== 'string' || !ADDRESS.test(recipient) ||
        typeof amount_micros !== 'string' || !AMOUNT.test(amount_micros) || BigInt(amount_micros) > UINT256_MAX) {
      throw new Error('Each expected payout requires a reference, transaction hash, recipient, and positive integer USDC amount_micros.');
    }
    const key = log_index === undefined ? undefined : coordinate(transaction_hash, log_index);
    if (references.has(reference) || (key !== undefined && coordinates.has(key))) {
      throw new Error('Expected references and transfer coordinates must be unique.');
    }
    references.add(reference);
    if (key !== undefined) coordinates.add(key);
    return { reference, transaction: transaction_hash.toLowerCase(), key,
      recipient: recipient.toLowerCase(), amount_micros };
  });
  for (const row of rows) {
    const { reference, transaction, key, recipient, amount_micros } = row;
    const status = statuses.get(transaction);
    let transfer = transfers.get(key);
    if (key === undefined && status === '0x1') {
      for (const [candidateKey, candidate] of transfers) {
        if (!coordinates.has(candidateKey) && candidate.transaction_hash === transaction &&
            candidate.recipient === recipient && candidate.amount_micros === amount_micros) {
          transfer = candidate;
          coordinates.add(candidateKey);
          break;
        }
      }
    }
    const codes = [];
    if (!status) codes.push('receipt_missing');
    else if (status === '0x0') codes.push('transaction_failed');
    else if (!transfer) codes.push(key === undefined ? 'matching_usdc_transfer_missing' : 'usdc_transfer_missing');
    else {
      if (transfer.recipient !== recipient) codes.push('recipient_mismatch');
      if (transfer.amount_micros !== amount_micros) codes.push('amount_mismatch');
    }
    if (codes.length) findings.push({ reference, codes, observed: transfer ?? null });
    else {
      matched++;
      matchedMicros += BigInt(amount_micros);
    }
  }
  const extra_transfers = [...transfers].filter(([key]) => !coordinates.has(key)).map(([, value]) => value);
  return {
    matches: !findings.length && !extra_transfers.length,
    expected_count: expected.length, matched_count: matched,
    matched_amount_micros: matchedMicros.toString(), findings, extra_transfers,
  };
}

const hash = `0x${'a'.repeat(64)}`;
const recipient = `0x${'2'.repeat(40)}`;
export const example = {
  expected: [{ reference: 'synthetic-payout-01', transaction_hash: hash, log_index: '0x3',
    recipient, amount_micros: '1500000' }],
  receipts: [{ transactionHash: hash, status: '0x1', logs: [{ address: USDC, logIndex: '0x3',
    topics: [TRANSFER, `0x${'0'.repeat(24)}${'1'.repeat(40)}`, `0x${'0'.repeat(24)}${recipient.slice(2)}`],
    data: `0x${(1500000).toString(16).padStart(64, '0')}` }] }],
};
