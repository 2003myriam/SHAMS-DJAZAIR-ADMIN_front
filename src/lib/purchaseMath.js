// Calculs des achats du dashboard : MÊME algorithme que le backend (src/utils/purchaseMath.ts).
// TVA des factures fournisseurs / dépenses, coût de revient d'un achat en devise.
// Le dashboard calcule pour afficher ; le serveur refait le calcul et refuse si le résultat diffère.
import { lineTotalOf, mulDivRound } from './money'

// un ou plusieurs taux de TVA + montant hors TVA (timbre...) : TVA arrondie une fois par taux
export const computeVatLines = (lines, other = 0) => {
  const rows = lines.map((l) => ({ rateBp: l.rateBp, ht: l.ht, tva: mulDivRound(l.ht, l.rateBp, 10000) }))
  const ht = rows.reduce((s, r) => s + r.ht, 0)
  const tva = rows.reduce((s, r) => s + r.tva, 0)
  return { lines: rows, ht, tva, other, total: ht + tva + other }
}

export const RATE_SCALE = 1000000
const q1000Of = (q) => Math.round(q * 1000)

// partage exact d'un montant selon des poids entiers (plus grand reste, égalité -> ligne la plus haute)
export const allocate = (total, keys) => {
  const sumK = keys.reduce((s, k) => s + k, 0n)
  if (total === 0 || sumK <= 0n) return keys.map(() => 0)
  const T = BigInt(total)
  const base = keys.map((k) => (T * k) / sumK)
  const rest = keys.map((k) => (T * k) % sumK)
  let left = Number(T - base.reduce((s, b) => s + b, 0n))
  const order = keys.map((_, i) => i).sort((a, b) => (rest[b] > rest[a] ? 1 : rest[b] < rest[a] ? -1 : a - b))
  const out = base.map(Number)
  for (const i of order) {
    if (left <= 0) break
    out[i] += 1
    left -= 1
  }
  return out
}

// coût de revient : marchandises × taux (par ligne) + transport + TVA étrangère + frais, réparti sur les articles
// (lignes invalides : à vérifier avant l'appel ; le serveur refuse de toute façon)
export const computeLandedCost = ({ rateMicro, vatBp, vatOnTransport, method, transport, fees, lines }) => {
  const toDA = (amount, inDZD) => (inDZD ? amount : mulDivRound(amount, rateMicro, RATE_SCALE))
  const rows = lines.map((l) => {
    const foreignTotal = lineTotalOf(l.unitPrice, l.quantity)
    return { foreignTotal, goodsDA: toDA(foreignTotal, false) }
  })
  const goodsForeign = rows.reduce((s, l) => s + l.foreignTotal, 0)
  const goodsDA = rows.reduce((s, l) => s + l.goodsDA, 0)
  const transportDA = toDA(transport.amount, transport.inDZD)
  const vatDA = mulDivRound(goodsDA + (vatOnTransport ? transportDA : 0), vatBp, 10000)
  const feesDA = fees.map((f) => toDA(f.amount, f.inDZD))
  const costsDA = transportDA + vatDA + feesDA.reduce((s, v) => s + v, 0)

  let keys
  if (method === 'valeur') keys = rows.map((l) => BigInt(l.goodsDA))
  else if (method === 'quantite') keys = lines.map((l) => BigInt(q1000Of(l.quantity)))
  else keys = lines.map((l) => BigInt(q1000Of(l.quantity)) * BigInt(Math.round((l.unitWeight || 0) * 1000)))
  const shares = allocate(costsDA, keys)

  const out = rows.map((l, i) => {
    const landedDA = l.goodsDA + shares[i]
    return { ...l, shareDA: shares[i], landedDA, unitLandedDA: mulDivRound(landedDA, 1000, q1000Of(lines[i].quantity)) }
  })
  return { goodsForeign, goodsDA, transportDA, vatDA, feesDA, costsDA, totalDA: goodsDA + costsDA, lines: out }
}

// "145,3726" -> 145372600 (6 décimales au plus) ; "" -> null ; invalide -> NaN
export const parseRate = (text) => {
  const s = String(text ?? '').replace(/[\s\u00A0]/g, '').replace(',', '.')
  if (s === '') return null
  if (!/^\d+(\.\d{0,6})?$/.test(s)) return NaN
  const [u, d = ''] = s.split('.')
  return Number(u) * RATE_SCALE + Number(d.padEnd(6, '0'))
}

// 145372600 -> "145,3726"
export const formatRateMicro = (micro) => {
  const u = Math.floor(micro / RATE_SCALE)
  const d = String(micro % RATE_SCALE).padStart(6, '0').replace(/0+$/, '')
  return d ? `${u},${d}` : String(u)
}

// "2,5" -> 2.5 (3 décimales au plus) ; "" -> null ; invalide -> NaN
export const parseQuantity = (text) => {
  const s = String(text ?? '').replace(/[\s\u00A0]/g, '').replace(',', '.')
  if (s === '') return null
  if (!/^\d+(\.\d{0,3})?$/.test(s)) return NaN
  return Number(s)
}
