// Libellés de la trésorerie, des dépenses et des fournisseurs (mêmes clés que le backend : models/frozen.ts...)
export const ACCOUNTS = { banque: 'Banque', caisse: 'Caisse' }

export const OUT_METHODS = {
  virement: 'Virement',
  cheque: 'Chèque',
  especes: 'Espèces',
  versement: 'Versement bancaire',
  prelevement: 'Prélèvement',
  carte: 'Carte bancaire',
  autre: 'Autre',
}

export const JOURNAL_SOURCES = {
  ouverture: "Solde d'ouverture",
  encaissement: 'Encaissement client',
  cheque_rejete: 'Chèque client rejeté (impayé)',
  depense: 'Dépense',
  paiement_fournisseur: 'Paiement fournisseur',
  virement: 'Virement interne',
  entree: 'Autre entrée',
  sortie: 'Autre sortie',
}

export const AGING = [
  { key: 'notDue', label: 'Pas encore échu' },
  { key: 'd1_30', label: '1 à 30 j' },
  { key: 'd31_60', label: '31 à 60 j' },
  { key: 'd61_90', label: '61 à 90 j' },
  { key: 'd90', label: '+ de 90 j' },
]

export const PARTY_KINDS = { supplier: 'Fournisseur', subcontractor: 'Sous-traitant' }

export const ALLOCATION_METHODS = {
  valeur: 'Selon la valeur des articles',
  quantite: 'Selon la quantité',
  poids: 'Selon le poids',
}

// état d'une facture fournisseur pour l'affichage (mêmes couleurs que les factures clients)
export const supplierInvoiceState = (inv) => {
  if (inv.status === 'annulee') return { label: 'Annulée', tone: 'muted' }
  if (inv.paymentStatus === 'payee') return { label: 'Payée', tone: 'ok' }
  if (inv.late) return { label: `En retard (${inv.daysLate} j)`, tone: 'late' }
  if (inv.paymentStatus === 'partiel') return { label: 'Partiellement payée', tone: 'partial' }
  return { label: 'À payer', tone: 'pending' }
}

export const currentMonth = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers' }).format(new Date()).slice(0, 7)
// "2026-12" -> "décembre 2026"
export const monthLabel = (month) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
// premier et dernier jour d'un mois "2026-12" -> ["2026-12-01", "2026-12-31"]
export const monthBounds = (month) => {
  const [y, m] = month.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return [`${month}-01`, `${month}-${String(last).padStart(2, '0')}`]
}
