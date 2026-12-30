// Tableau des demandes d'un client ou d'une entreprise (fiches), avec un résumé discret.
import { useNavigate } from 'react-router-dom'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CLOSED_STAGES, clientName, formatDate, timeAgo } from '../pipeline'
import { LateBadge, OriginBadge, StageBadge, StaleDot } from './StageBadge'

// étapes où l'affaire est gagnée (bon de commande reçu et après)
const WON_STAGES = ['bon_commande', 'attente_paiement', 'paiement_partiel', 'paiement_recu', 'cloture']

export function DemandesSummary({ demandes }) {
  if (demandes.length === 0) return null
  const inProgress = demandes.filter((d) => !CLOSED_STAGES.includes(d.stage)).length
  const won = demandes.filter((d) => WON_STAGES.includes(d.stage)).length
  const lost = demandes.filter((d) => d.stage === 'perdu').length
  return (
    <p className="text-sm text-muted-foreground">
      {demandes.length} au total · {inProgress} en cours · {won} gagnée{won > 1 ? 's' : ''} · {lost} perdue{lost > 1 ? 's' : ''}
    </p>
  )
}

// showContact : affiche la personne qui a fait la demande (fiche entreprise)
export function DemandesTable({ demandes, showContact = false, emptyText = 'Aucune demande.' }) {
  const navigate = useNavigate()
  if (demandes.length === 0) return <p className="text-sm text-muted-foreground">{emptyText}</p>

  return (
    <div className="produits__table">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>N°</TableHead>
            {showContact && <TableHead>Contact</TableHead>}
            <TableHead>Étape</TableHead>
            <TableHead>Contenu</TableHead>
            <TableHead>Prochaine action</TableHead>
            <TableHead>Mise à jour</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {demandes.map((d) => (
            <TableRow key={d._id} className="cursor-pointer" onClick={() => navigate(`/demandes/${d._id}`)}>
              <TableCell className="font-medium">
                <span className="inline-flex items-center gap-2">{d.number}<OriginBadge origin={d.origin} /></span>
              </TableCell>
              {showContact && <TableCell>{clientName(d)}</TableCell>}
              <TableCell><StageBadge stage={d.stage} /> <LateBadge demande={d} /></TableCell>
              <TableCell className="max-w-xs">
                <span className="line-clamp-2 whitespace-normal text-sm">
                  {d.products?.length
                    ? d.products.map((p) => `${p.quantity} × ${p.productReference}`).join(', ')
                    : d.description || '-'}
                </span>
              </TableCell>
              <TableCell>
                {d.nextAction?.label ? (
                  <>
                    <div>{d.nextAction.label}</div>
                    {d.nextAction.date && <div className="text-xs text-muted-foreground">{formatDate(d.nextAction.date)}</div>}
                  </>
                ) : (
                  <span className="text-muted-foreground">-</span>
                )}
              </TableCell>
              <TableCell>
                <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                  {timeAgo(d.lastActivityAt)}
                  <StaleDot demande={d} />
                </span>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
