// Chèques (29/12) : libellés des étapes, partagés par la trésorerie, les factures et les paiements.
// Un chèque reçu ne compte dans le solde de la banque qu'une fois encaissé ; un chèque émis, une fois débité.
export const CHEQUE_IN_LABELS = { recu: 'Reçu, à remettre', remis: 'Remis en banque', encaisse: 'Encaissé', rejete: 'Rejeté' }
export const CHEQUE_OUT_LABELS = { emis: 'Émis, non débité', debite: 'Débité' }
export const CHEQUE_TONE = { recu: 'warning', remis: 'info', encaisse: 'success', rejete: 'danger', emis: 'warning', debite: 'success' }
