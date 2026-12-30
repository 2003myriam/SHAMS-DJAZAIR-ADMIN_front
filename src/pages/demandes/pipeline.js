// Libellés et règles du pipeline commercial.
// Les clés doivent être les mêmes que dans le backend (models/Demande.ts).

// Étapes, dans l'ordre
export const STAGES = [
  { key: 'recu', label: 'Reçu' },
  { key: 'en_cours', label: 'En cours de traitement' },
  { key: 'devis_fournisseur', label: 'Devis reçu du fournisseur' },
  { key: 'devis_envoye', label: 'Devis envoyé' },
  { key: 'bon_commande', label: 'Bon de commande reçu' },
  { key: 'attente_paiement', label: 'Attente de paiement' },
  { key: 'paiement_partiel', label: 'Paiement partiel' },
  { key: 'paiement_recu', label: 'Paiement reçu' },
  { key: 'cloture', label: 'Livré / Clôturé' },
  { key: 'perdu', label: 'Perdu / Annulé' },
]
export const STAGE_LABELS = Object.fromEntries(STAGES.map((s) => [s.key, s.label]))

// Étapes terminées : masquées par défaut (onglet Archives)
export const CLOSED_STAGES = ['cloture', 'perdu']

// Vue en colonnes : 4 grandes phases au lieu de 10 colonnes (pour garder une vue légère)
export const PHASES = [
  { key: 'nouvelles', label: 'Nouvelles', stages: ['recu'] },
  { key: 'preparation', label: 'En préparation', stages: ['en_cours', 'devis_fournisseur'] },
  { key: 'client', label: 'Chez le client', stages: ['devis_envoye'] },
  { key: 'commande', label: 'Commande & paiement', stages: ['bon_commande', 'attente_paiement', 'paiement_partiel', 'paiement_recu'] },
]

// Attribuer une demande à un autre membre : seulement l'admin et le responsable commercial
// (le backend refuse aussi). Un commercial peut seulement cliquer sur « Je m'en occupe ».
export const ASSIGNER_ROLES = ['admin', 'sales_manager']
export const canAssignDemandes = (role) => ASSIGNER_ROLES.includes(role)

// Canal par lequel la demande est arrivée
export const CHANNELS = {
  telephone: 'Téléphone',
  email: 'Email',
  whatsapp: 'WhatsApp',
  visite: 'Visite',
  site_web: 'Site web',
  reseaux_sociaux: 'Réseaux sociaux',
  autre: 'Autre',
}

// Motifs d'une demande perdue
export const LOST_REASONS = {
  prix: 'Prix trop élevé',
  delai: 'Délai trop long',
  concurrent: 'Parti chez un concurrent',
  sans_reponse: 'Plus de réponse du client',
  projet_annule: 'Projet annulé par le client',
  autre: 'Autre',
}

// Pastille discrète "à relancer" : demande en cours qui n'a pas bougé depuis 7 jours
export const STALE_DAYS = 7
const DAY = 24 * 60 * 60 * 1000
export const daysSince = (date) => (date ? Math.floor((Date.now() - new Date(date).getTime()) / DAY) : 0)
export const isStale = (demande) =>
  !CLOSED_STAGES.includes(demande.stage) && daysSince(demande.lastActivityAt) >= STALE_DAYS

// "aujourd'hui", "hier", "il y a 3 jours"
export const timeAgo = (date) => {
  const days = daysSince(date)
  if (days <= 0) return "aujourd'hui"
  if (days === 1) return 'hier'
  return `il y a ${days} jours`
}

// prochaine action à faire aujourd'hui (ou en retard)
export const isDueToday = (demande) => {
  const date = demande.nextAction?.date
  if (!date || CLOSED_STAGES.includes(demande.stage)) return false
  const endOfToday = new Date()
  endOfToday.setHours(23, 59, 59, 999)
  return new Date(date) <= endOfToday
}

export const formatDate = (date) =>
  date
    ? new Date(date).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : '-'

// nom affiché du client d'une demande (client rattaché, sinon coordonnées saisies)
export const clientName = (demande) => demande.clientId?.fullName || demande.contact?.name || 'Client à rattacher'
export const companyName = (demande) => demande.clientId?.companyId?.name || demande.contact?.company || ''

// produits du formulaire -> données envoyées au backend (lignes vides retirées, quantité > 0)
// _id : une ligne existante garde son chiffrage (prix, description, unité) côté serveur
export const productsPayload = (products) =>
  products
    .filter((p) => p.productId || p.productReference?.trim() || p.productTitle?.trim())
    .map(({ _id, productId, productReference, productTitle, quantity }) => {
      const q = Number(String(quantity).replace(',', '.'))
      return {
        _id,
        productId,
        productReference,
        productTitle,
        quantity: Number.isFinite(q) && q > 0 ? q : 1,
      }
    })

// en-têtes d'authentification pour axios
export const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem('token')}` })
export const API = import.meta.env.VITE_API_URL
