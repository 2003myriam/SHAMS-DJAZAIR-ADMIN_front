// Calculs d'argent du dashboard : MÊME algorithme que le backend (src/utils/money.ts).
// Montants en centimes entiers (1 DA = 100), pourcentages en points de base (19 % = 1900).
// Le dashboard calcule pour afficher ; le serveur refait le calcul et refuse si le résultat diffère.

// a × b / d arrondi au plus proche (0,5 vers le haut), en entiers exacts
export const mulDivRound = (a, b, d) => {
  const A = BigInt(a), B = BigInt(b), D = BigInt(d)
  return Number((A * B * 2n + D) / (2n * D))
}

export const priceFromMarkup = (unitCost, markupBp) => mulDivRound(unitCost, 10000 + markupBp, 10000)

export const lineTotalOf = (unitPrice, quantity) => {
  if (Number.isInteger(quantity)) return Number(BigInt(unitPrice) * BigInt(quantity))
  return mulDivRound(unitPrice, Math.round(quantity * 1000), 1000)
}

// une ligne : majoration donnée -> prix depuis le coût ; sinon prix saisi
export const computeLine = ({ quantity, unitCost = null, markupBp = null, unitPrice = null }) => {
  let price = unitPrice
  if (markupBp !== null && unitCost !== null) price = priceFromMarkup(unitCost, markupBp)
  else if (markupBp !== null) price = null
  return { unitCost, markupBp, unitPrice: price, lineTotal: price === null ? null : lineTotalOf(price, quantity) }
}

export const computeTotals = (lineTotals, vatRateBp) => {
  const ht = lineTotals.reduce((s, v) => s + v, 0)
  const tva = mulDivRound(ht, vatRateBp, 10000)
  return { ht, tva, ttc: ht + tva }
}

// résumé : totaux + coût + marge (interne)
export const summarize = (lines, vatRateBp) => {
  const priced = lines.filter((l) => l.unitPrice !== null && l.lineTotal !== null)
  const totals = computeTotals(priced.map((l) => l.lineTotal), vatRateBp)
  const withCost = priced.filter((l) => l.unitCost !== null)
  const totalCost = withCost.reduce((s, l) => s + lineTotalOf(l.unitCost, l.quantity), 0)
  const sold = withCost.reduce((s, l) => s + l.lineTotal, 0)
  const margin = withCost.length ? sold - totalCost : null
  const marginBp = margin !== null && totalCost > 0 ? Math.sign(margin) * mulDivRound(Math.abs(margin), 10000, totalCost) : null
  return { ...totals, totalCost, margin, marginBp, pricedLines: priced.length }
}

// ---------- saisie et affichage ----------

// "1 234,56" / "1234.5" / "1234" -> 123456 centimes ; "" -> null ; invalide -> NaN
export const parseDA = (text) => {
  const s = String(text ?? '').replace(/[\s\u00A0\u202F]/g, '').replace(',', '.')
  if (s === '') return null
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return NaN
  const [units, cents = ''] = s.split('.')
  return Number(units) * 100 + Number(cents.padEnd(2, '0'))
}

// "25" / "12,5" -> 2500 / 1250 points de base ; "" -> null ; invalide -> NaN
export const parsePercent = (text) => {
  const s = String(text ?? '').replace(/\s/g, '').replace(',', '.')
  if (s === '') return null
  if (!/^-?\d+(\.\d{0,2})?$/.test(s)) return NaN
  return Math.round(Number(s) * 100)
}

// 123456 -> "1 234,56"
export const formatDA = (centimes) => {
  if (centimes === null || centimes === undefined || Number.isNaN(centimes)) return '—'
  const negative = centimes < 0
  const abs = Math.abs(centimes)
  const units = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0')
  return `${negative ? '-' : ''}${units},${String(abs % 100).padStart(2, '0')}`
}

// valeur d'un champ de saisie : 123456 -> "1234,56"
export const toInputDA = (centimes) => (centimes === null || centimes === undefined ? '' : (centimes / 100).toFixed(2).replace('.', ','))
export const toInputPercent = (bp) => (bp === null || bp === undefined ? '' : String(bp / 100).replace('.', ','))

// 1900 -> "19 %"
export const formatRate = (bp) =>
  bp === null || bp === undefined ? '—' : `${String(Number((bp / 100).toFixed(2))).replace('.', ',')}\u00A0%`

// bloc E : facture avec remise (même calcul que le serveur, src/utils/invoiceMath.ts)
// remise par ligne (taux de chaque ligne) OU globale (sur le HT brut) ; TVA sur le HT net
export const computeInvoiceMath = (lines, discount, vatRateBp) => {
  const mode = discount?.mode || 'none'
  const out = lines.map((l) => {
    const lineTotal = lineTotalOf(l.unitPrice, l.quantity)
    const bp = mode === 'ligne' ? (l.discountBp || 0) : 0
    const discountAmount = bp ? mulDivRound(lineTotal, bp, 10000) : 0
    return { lineTotal, discountBp: bp, discountAmount, netTotal: lineTotal - discountAmount }
  })
  const grossHt = out.reduce((s, l) => s + l.lineTotal, 0)
  const disc = mode === 'ligne' ? out.reduce((s, l) => s + l.discountAmount, 0) : mode === 'globale' ? mulDivRound(grossHt, discount.rateBp || 0, 10000) : 0
  const ht = grossHt - disc
  const tva = mulDivRound(ht, vatRateBp, 10000)
  return { lines: out, grossHt, discount: disc, ht, tva, ttc: ht + tva }
}

// droit de timbre (paiement en espèces) : même règle que le serveur
// taux sur le TTC arrondi au centime supérieur, au moins le minimum, au plus le plafond (0 = aucun)
export const computeStamp = (ttc, { rateBp, minimum, cap }) => {
  if (ttc === 0 || rateBp === 0) return 0
  const raw = Number((BigInt(ttc) * BigInt(rateBp) + 9999n) / 10000n)
  const withMin = Math.max(raw, minimum)
  return cap > 0 ? Math.min(withMin, cap) : withMin
}
