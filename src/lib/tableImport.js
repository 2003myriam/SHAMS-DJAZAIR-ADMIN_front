// Lecture des cellules d'un tableau importé (Excel / CSV) : références, quantités, prix.

// même clé que le serveur (catalogParser.referenceKey) : lettres et chiffres seulement, sans accents ni majuscules
// "XPS-UAK 32/AP" et "xpsuak32ap" -> "xpsuak32ap"
export const referenceKey = (value) =>
  String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')

// "1 250,50 DA", "1.250,50", "1,250.50", "1250.5", "12 000" -> "1250.50"-like (point décimal) ; '' -> null ; invalide -> NaN
// un seul séparateur suivi d'exactement 3 chiffres = séparateur de milliers ("1.250" -> 1250 ; mais "0,005" -> 0,005)
const normalizeNumber = (text) => {
  const raw = String(text ?? '').trim()
  if (raw === '') return null
  if (/^[^\d]*-/.test(raw)) return NaN // signe moins avant le nombre : négatif
  let s = raw.replace(/[^\d.,]/g, '')
  if (!/\d/.test(s)) return NaN
  const lastDot = s.lastIndexOf('.')
  const lastComma = s.lastIndexOf(',')
  if (lastDot >= 0 && lastComma >= 0) {
    // les deux : le dernier est le séparateur décimal
    const dec = lastDot > lastComma ? '.' : ','
    const thousands = dec === '.' ? ',' : '.'
    s = s.split(thousands).join('').replace(dec, '.')
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? '.' : ','
    const parts = s.split(sep)
    if (parts.length > 2 || (parts[1].length === 3 && !/^0*$/.test(parts[0]))) s = parts.join('')
    else s = parts.join('.')
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return NaN
  return s
}

// prix -> centimes (arrondi au centime le plus proche, la moitié vers le haut) ; '' -> null ; invalide -> NaN
export const parseAmountCell = (text) => {
  const s = normalizeNumber(text)
  if (s === null || Number.isNaN(s)) return s
  const [units, decimals = ''] = s.split('.')
  const cents = Number(units) * 100 + Number(decimals.slice(0, 2).padEnd(2, '0'))
  const up = decimals.length > 2 && Number(decimals[2]) >= 5 ? 1 : 0
  const total = cents + up
  return Number.isSafeInteger(total) ? total : NaN
}

// quantité (3 décimales au plus, arrondie) ; '' -> null ; invalide ou nulle -> NaN
export const parseQuantityCell = (text) => {
  const s = normalizeNumber(text)
  if (s === null || Number.isNaN(s)) return s
  const q = Math.round(Number(s) * 1000) / 1000
  return q > 0 && q <= 1_000_000_000 ? q : NaN
}

export const TABLE_ACCEPT = '.xlsx,.csv'
