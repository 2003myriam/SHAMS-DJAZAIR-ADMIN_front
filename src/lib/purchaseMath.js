// Calculs des achats du dashboard : MÊME algorithme que le backend (src/utils/purchaseMath.ts).
// TVA des factures fournisseurs / dépenses, coût de revient d'un achat en devise.
// Le dashboard calcule pour afficher ; le serveur refait le calcul et refuse si le résultat diffère.
import { lineTotalOf, mulDivRound, priceFromMarkup } from './money'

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

// Formule : ((prix article × (1 + TVA)) + livraison) × taux × (1 + majoration) = prix produit HT
// TVA étrangère sur l'article seulement ; livraison générale (répartie) ou par ligne (montant de la ligne).
// (lignes invalides : à vérifier avant l'appel ; le serveur refuse de toute façon)
export const computeLandedCost = ({ rateMicro, vatBp, method, shippingMode, transport, lines }) => {
  const inDZD = transport.inDZD
  const base = lines.map((l) => {
    const foreignTotal = lineTotalOf(l.unitPrice, l.quantity)
    return { foreignTotal, vatForeign: mulDivRound(foreignTotal, vatBp, 10000), markupBp: l.markupBp ?? 0 }
  })
  let ships
  if (shippingMode === 'ligne') ships = lines.map((l) => l.transport ?? 0)
  else {
    let keys
    if (method === 'valeur') keys = base.map((l) => BigInt(l.foreignTotal))
    else if (method === 'quantite') keys = lines.map((l) => BigInt(q1000Of(l.quantity)))
    else keys = lines.map((l) => BigInt(q1000Of(l.quantity)) * BigInt(Math.round((l.unitWeight || 0) * 1000)))
    ships = allocate(transport.amount, keys)
  }
  const out = base.map((l, i) => {
    const shipForeign = inDZD ? 0 : ships[i]
    const shipDA = inDZD ? ships[i] : 0
    const totalForeign = l.foreignTotal + l.vatForeign + shipForeign
    const landedDA = mulDivRound(totalForeign, rateMicro, RATE_SCALE) + shipDA
    const unitLandedDA = mulDivRound(landedDA, 1000, q1000Of(lines[i].quantity))
    const unitPriceDA = priceFromMarkup(unitLandedDA, l.markupBp)
    return { ...l, shipForeign, shipDA, totalForeign, landedDA, unitLandedDA, unitPriceDA, saleDA: lineTotalOf(unitPriceDA, lines[i].quantity) }
  })
  const total = (k) => out.reduce((s, l) => s + l[k], 0)
  return {
    goodsForeign: total('foreignTotal'), vatForeign: total('vatForeign'), shipForeign: total('shipForeign'), shipDA: total('shipDA'),
    totalForeign: total('totalForeign'), totalDA: total('landedDA'), saleDA: total('saleDA'), lines: out,
  }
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
