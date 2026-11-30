'use strict';
const assert = require('node:assert/strict');
global.window = {};
require('../scripts/finance-intelligence.js');
const engine = global.window.WELLCOME_FINANCE_INTELLIGENCE;

const parsed = engine.parseStatement('\uFEFFDate,Description,Reference,Amount,Type\n21/11/2026,"POS, SUPERMARKET","REF-1",-12500,Debit\n2026-11-20,Customer transfer,REF-2,12500,Credit\n2026-02-30,Bad date,REF-3,100,Credit\n2026-11-19,Invalid amount,REF-4,nope,Credit\n');
assert.equal(parsed.transactions.length, 2);
assert.equal(parsed.rejected.length, 2);
assert.equal(parsed.transactions[0].date, '2026-11-21');
assert.equal(parsed.transactions[0].direction, 'debit');
assert.equal(parsed.transactions[0].description, 'POS, SUPERMARKET');
assert.equal(parsed.transactions[1].direction, 'credit');

const semicolon = engine.parseStatement('Date;Details;Debit;Credit\n20/11/2026;Office supplies;2500;\n21/11/2026;Customer paid;;9000\n');
assert.equal(semicolon.transactions.length, 2);
assert.equal(semicolon.transactions[0].amount, 2500);
assert.equal(semicolon.transactions[0].direction, 'debit');
assert.equal(semicolon.transactions[1].direction, 'credit');

const transactions = [
  { row: 2, date: '2026-11-20', description: 'Transfer A', reference: 'A', amount: 5000, direction: 'credit' },
  { row: 3, date: '2026-11-20', description: 'Transfer A', reference: 'A', amount: 5000, direction: 'credit' },
  { row: 4, date: '2026-11-21', description: 'Transfer B', reference: 'B', amount: 5000, direction: 'credit' },
  { row: 5, date: '2026-11-20', description: 'Expense', reference: 'E', amount: 2000, direction: 'debit' },
  { row: 6, date: '2026-11-20', description: 'No match', reference: 'N', amount: 999, direction: 'credit' }
];
const result = engine.reconcileStatement(transactions,
  [{ id: 'p1', amount: 5000, transactionDate: '2026-11-20', customer: 'Ada' }, { id: 'p2', amount: 5000, transactionDate: '2026-11-21', customer: 'Bola' }],
  [{ id: 'e1', amount: 2000, transactionDate: '2026-11-20', title: 'Stationery' }]
);
assert.equal(result.summary.imported, 5);
assert.equal(result.summary.duplicates, 1);
assert.equal(result.summary.possibleMatches, 3);
assert.equal(result.summary.unmatched, 1);
assert.equal(result.rows.filter(row => row.status === 'possible-match').length, 3);
assert.equal(new Set(result.rows.filter(row => row.selectedMatch).map(row => row.selectedMatch.record.id)).size, 3, 'a workspace record must not be allocated twice');

const ambiguous = engine.reconcileStatement(
  [{ row: 2, date: '2026-11-20', description: 'Cash deposit', reference: '', amount: 700, direction: 'credit' }],
  [{ id: 'a', amount: 700, transactionDate: '2026-11-20' }, { id: 'b', amount: 700, transactionDate: '2026-11-20' }], []
);
assert.equal(ambiguous.summary.ambiguous, 1);
assert.equal(ambiguous.rows[0].status, 'ambiguous');

console.log('PASS: CSV parsing, quoted fields, BOM, date and amount validation');
console.log('PASS: semicolon delimiter and debit/credit columns');
console.log('PASS: duplicate detection and one-to-one reconciliation suggestions');
console.log('PASS: equally close candidates are marked ambiguous');

const anomalySignals = engine.detectExpenseAnomalies([
  { id: 'e4', category: 'Transport', amount: 18000, transactionDate: '2026-11-10' },
  { id: 'e1', category: 'Transport', amount: 5000, transactionDate: '2026-08-10' },
  { id: 'e3', category: 'Transport', amount: 6000, transactionDate: '2026-10-10' },
  { id: 'e2', category: 'Transport', amount: 5500, transactionDate: '2026-09-10' },
  { id: 'e5', category: 'Utilities', amount: 12000, transactionDate: '2026-11-11' },
  { id: 'e6', category: 'Utilities', amount: 1000, transactionDate: '2026-08-11' },
  { id: 'e7', category: 'Utilities', amount: 1500, transactionDate: '2026-09-11' }
]);
assert.equal(anomalySignals.length, 1, 'requires three prior expenses and one latest expense');
assert.equal(anomalySignals[0].expenseId, 'e4', 'latest expense must be selected by transaction date, not array order');
assert.equal(anomalySignals[0].baseline, 5500, 'uses the median of prior entries');
console.log('PASS: expense anomaly baseline uses chronological median and at least three prior records');

const coverage = engine.calculateEvidenceCoverage(
  [{ id: 'o1', status: 'open' }, { id: 'o2', status: 'cancelled' }],
  [{ id: 'p1', status: 'recorded' }, { id: 'p2', status: 'reversed' }],
  [{ id: 'x1' }],
  [{ linkType: 'order', linkId: 'o1', category: 'Invoice' }, { linkType: 'payment', linkId: 'p1', category: 'Receipt' }]
);
assert.equal(coverage.expected, 3);
assert.equal(coverage.covered, 2);
assert.equal(coverage.missing, 1);
assert.equal(coverage.percentage, 67);
console.log('PASS: evidence coverage excludes cancelled orders and reversed payments');
