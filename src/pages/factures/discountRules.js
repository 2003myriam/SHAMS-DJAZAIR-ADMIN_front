// Bloc E : règles de saisie de la remise (partagées par les formulaires de facture)
import { formatRate, parsePercent } from '@/lib/money'

export const DISCOUNT_LABELS = { none: 'Sans remise', globale: 'Remise globale', ligne: 'Remise par ligne' }

// "7,5" -> 750 ; vide -> 0 ; invalide -> NaN
export const rateOf = (text) => {
  const bp = parsePercent(text)
  if (bp === null) return 0
  return Number.isInteger(bp) && bp >= 0 && bp <= 10000 ? bp : NaN
}

// erreurs de saisie et dépassement du maximum (affiché avant l'envoi)
export const discountIssues = ({ mode, globalRate, lineRates }, max, canExceed) => {
  const errors = []
  const rates = mode === 'globale' ? [rateOf(globalRate)] : mode === 'ligne' ? lineRates.map(rateOf) : []
  if (rates.some((r) => Number.isNaN(r))) errors.push('Remise : pourcentage entre 0 et 100')
  const top = Math.max(0, ...rates.filter((r) => !Number.isNaN(r)))
  const over = top > max
  if (over && !canExceed) errors.push(`Remise au-delà du maximum autorisé (${formatRate(max)}) : seul l'administrateur peut l'accorder`)
  return { errors, over }
}
