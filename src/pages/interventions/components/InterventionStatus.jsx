// Pastille du statut d'une intervention (couleurs douces, voir Interventions.css)
import { STATUS_LABELS } from '../interventions'

export function InterventionStatus({ status }) {
  return <span className={`intervention-status intervention-status--${status}`}>{STATUS_LABELS[status] || status}</span>
}
