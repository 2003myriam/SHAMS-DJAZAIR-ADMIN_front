// Le dashboard doit calculer comme le serveur : mêmes résultats attendus que tests/unit/argent.test.ts du backend.
// Si un de ces chiffres change ici, il doit changer aussi côté serveur (sinon il refuse les documents : erreur 409).
import test from 'node:test'
import assert from 'node:assert/strict'
import { computeInvoiceMath, computeStamp, computeTotals, formatDA, lineTotalOf, mulDivRound, parseDA, parsePercent, priceFromMarkup } from '../src/lib/money.js'

test('arrondis, majoration et lignes', () => {
  assert.equal(mulDivRound(1, 1, 2), 1)
  assert.equal(mulDivRound(1, 49, 100), 0)
  assert.equal(priceFromMarkup(100_000, 2_500), 125_000)
  assert.equal(lineTotalOf(33_333, 2.5), 83_333)
})
test('totaux et TVA', () => {
  const t = computeTotals([375_000, 83_333], 1_900)
  assert.deepEqual([t.ht, t.tva, t.ttc], [458_333, 87_083, 545_416])
  assert.equal(computeTotals([3, 3, 3], 1_900).tva, 2)
})
test('remise par ligne ou globale', () => {
  const lines = [{ unitPrice: 10_000, quantity: 1, discountBp: 1_000 }, { unitPrice: 5_000, quantity: 2, discountBp: 0 }]
  for (const d of [{ mode: 'ligne', rateBp: 0 }, { mode: 'globale', rateBp: 500 }]) {
    const m = computeInvoiceMath(lines, d, 1_900)
    assert.deepEqual([m.discount, m.ht, m.tva, m.ttc], [1_000, 19_000, 3_610, 22_610])
  }
})
test('timbre', () => {
  const rule = { rateBp: 100, minimum: 500, cap: 250_000 }
  assert.deepEqual([545_416, 1_000, 100_000_000, 0].map((v) => computeStamp(v, rule)), [5_455, 500, 250_000, 0])
})
test('saisie et affichage des montants', () => {
  assert.equal(parseDA('1 234,56'), 123_456)
  assert.equal(parseDA('1234.5'), 123_450)
  assert.equal(parsePercent('12,5'), 1_250)
  assert.equal(formatDA(362_029_204).replace(/\s/g, ' '), '3 620 292,04')
})
