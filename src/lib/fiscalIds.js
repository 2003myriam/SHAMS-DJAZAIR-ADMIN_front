// Contrôle du FORMAT des identifiants fiscaux algériens (29/12). Ce n'est qu'un avertissement :
// on ne vérifie pas que le numéro existe (pas d'accès public à la base de la DGI / du CNRC).
// Formats habituels : NIF 15 chiffres (20 pour certains contribuables), NIS 15 chiffres,
// RC « 16/00-1234567B12 » (wilaya/année-numéro, lettre, chiffres), AI 11 chiffres.
export const DGI_NIF_URL = 'https://nifenligne.mf.gov.dz'

const digits = (v) => String(v || '').replace(/[\s.-]/g, '')
export const fiscalWarning = (kind, value) => {
  const v = String(value || '').trim()
  if (!v) return null
  if (kind === 'NIF') return /^(\d{15}|\d{20})$/.test(digits(v)) ? null : 'Le NIF compte en général 15 chiffres (20 pour certains).'
  if (kind === 'NIS') return /^\d{15}$/.test(digits(v)) ? null : 'Le NIS compte en général 15 chiffres.'
  if (kind === 'AI') return /^\d{11}$/.test(digits(v)) ? null : "L'article d'imposition compte en général 11 chiffres."
  if (kind === 'RC') return /^\d{2}\/\d{2}-\d{5,8}\s*[A-Z]\s*\d{2}$/i.test(v.replace(/\s+/g, ' ')) ? null : 'Format habituel du RC : 16/00-1234567B12.'
  return null
}
