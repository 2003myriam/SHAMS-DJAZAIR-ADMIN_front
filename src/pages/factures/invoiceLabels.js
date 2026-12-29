// Libellés des factures et encaissements (mêmes clés que le backend : models/Invoice.ts, models/Payment.ts)
export const PAYMENT_MODES = {
  virement: 'Virement bancaire',
  cheque: 'Chèque',
  especes: 'Espèces',
  autre: 'Autre',
}
export const PAYMENT_METHODS = {
  virement: 'Virement',
  cheque: 'Chèque',
  versement: 'Versement bancaire',
  especes: 'Espèces',
  autre: 'Autre',
}
export const ACCOUNTS = { banque: 'Banque', caisse: 'Caisse' }

// état d'une facture pour l'affichage
export const invoiceState = (inv) => {
  if (inv.status === 'annulee') return { label: 'Annulée (avoir)', tone: 'muted' }
  // chèque reçu pas encore encaissé : la facture est réglée, mais l'argent n'est pas encore en banque
  if (inv.paymentStatus === 'payee' && inv.chequesPending > 0) return { label: 'Payée, chèque en attente', tone: 'partial' }
  if (inv.paymentStatus === 'payee') return { label: 'Payée', tone: 'ok' }
  if (inv.late) return { label: `En retard (${inv.daysLate} j)`, tone: 'late' }
  if (inv.paymentStatus === 'partiel') return { label: 'Partiellement payée', tone: 'partial' }
  return { label: 'En attente', tone: 'pending' }
}

// date du jour à Alger pour un <input type="date">
export const todayDZ = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers' }).format(new Date())
