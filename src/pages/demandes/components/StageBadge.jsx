// Petits badges du pipeline : étape de la demande et pastille discrète "à relancer".
import { Badge } from '@/components/ui/badge'
import { isStale, STAGE_LABELS, STALE_DAYS } from '../pipeline'

export function StageBadge({ stage }) {
  return <Badge className={`demande-stage demande-stage--${stage}`}>{STAGE_LABELS[stage] || stage}</Badge>
}

// label de l'origine : demande de devis ou commande reçue depuis le site
// (rien pour une demande saisie avec « Nouvelle demande »)
const ORIGIN_LABELS = { devis: 'Devis', commande: 'Commande' }

export function OriginBadge({ origin }) {
  if (!ORIGIN_LABELS[origin]) return null
  return <Badge className={`demande-origin demande-origin--${origin}`}>{ORIGIN_LABELS[origin]}</Badge>
}

// pastille grise, pas d'alerte : la demande n'a pas bougé depuis 7 jours
export function StaleDot({ demande, withLabel = false }) {
  if (!isStale(demande)) return null
  return (
    <span className="demande-stale" title={`Pas de changement depuis plus de ${STALE_DAYS} jours`}>
      <span className="demande-stale__dot" />
      {withLabel && 'À relancer'}
    </span>
  )
}

// badge rouge : délai de livraison dépassé (jours ouvrables depuis la réception du BC client)
export function LateBadge({ demande }) {
  if (!demande.late) return null
  const n = demande.late.daysLate
  return <span className="intervention-late-badge" title={`Livraison prévue au plus tard le ${demande.late.dueDay.split('-').reverse().join('/')}`}>En retard{n > 0 ? ` de ${n} j` : ''}</span>
}
