// Frais de mission (/frais-mission) — admin et comptable.
// Par intervention et par ingénieur : dépenses, avances, remboursements, retours et ce qui reste à régler.
// Par défaut : seulement ce qui n'est pas soldé ou sans justificatif. Le comptable (qui n'ouvre pas les interventions)
// donne les avances, rembourse et enregistre le reste rendu depuis cette page.
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'sonner'
import { AlertTriangle, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { usePermission } from '@/hooks/usePermission'
import { MoveForm } from '../interventions/components/MissionCard'
import { Checkbox } from '@/components/ui/checkbox'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { formatDA } from '@/lib/money'
import { API, authHeaders, formatDate } from '../demandes/pipeline'
import { Field, errorMessage } from './common'
import '../products/Produits.css'
import '../demandes/Demandes.css'
import '../factures/Factures.css'

const cell = (v) => (v ? formatDA(v) : '—')

// avance : choisir d'abord l'intervention (planifiée, en cours ou récente), puis l'ingénieur et le montant
function AdvanceDialog({ onClose, onDone }) {
  const [list, setList] = useState(null)
  const [id, setId] = useState('')
  useEffect(() => {
    axios.get(`${API}/mission-balances/interventions`, { headers: authHeaders() })
      .then((res) => setList(res.data.data))
      .catch((error) => { toast.error(errorMessage(error, 'Impossible de charger les interventions.')); setList([]) })
  }, [])
  const it = list?.find((x) => x._id === id)
  return (
    <div className="grid gap-4">
      <Field id="adv-int" label="Intervention">
        <select id="adv-int" className="h-9 w-full rounded-md border bg-transparent px-3 text-sm" value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">{list ? (list.length ? '— Choisir —' : 'Aucune intervention prévue') : 'Chargement...'}</option>
          {(list || []).map((x) => <option key={x._id} value={x._id}>{x.number} — {x.clientName} — {formatDate(x.start)}</option>)}
        </select>
      </Field>
      {it ? (
        <MoveForm key={it._id} intervention={it} engineers={it.engineers} preset={{ type: 'avance' }} defaultEngineer={it.responsibleId} onClose={onClose} onDone={onDone} />
      ) : (
        <div className="flex justify-end"><Button variant="outline" onClick={onClose}>Annuler</Button></div>
      )}
    </div>
  )
}

function FraisMission() {
  const [data, setData] = useState(null)
  const [engineerId, setEngineerId] = useState('')
  const [all, setAll] = useState(false)
  const [moving, setMoving] = useState(null)
  const canMove = usePermission('treasury', 'create')
  const canOpen = usePermission('interventions', 'read')
  const load = useCallback(() => {
    const q = new URLSearchParams()
    if (engineerId) q.set('engineerId', engineerId)
    if (all) q.set('all', '1')
    axios.get(`${API}/mission-balances?${q}`, { headers: authHeaders() })
      .then((res) => setData(res.data))
      .catch((error) => toast.error(errorMessage(error, 'Impossible de charger les frais de mission.')))
  }, [engineerId, all])
  useEffect(() => { load() }, [load])

  return (
    <>
      <Header />
      <Main>
        <div className="produits__top">
          <div>
            <h1 className="produits__title">Frais de mission</h1>
            <p className="produits__subtitle">Dépenses des ingénieurs pendant les interventions, avances données et ce qui reste à régler. </p>
          </div>
          {canMove && <Button onClick={() => setMoving({ type: 'avance' })}><Plus className="size-4" /> Donner une avance</Button>}
        </div>
        {data && (
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            <div className="demande-card"><p className="text-sm text-muted-foreground">À rembourser aux ingénieurs</p><p className="text-xl font-semibold">{formatDA(data.totals.toReimburse)} DA</p></div>
            <div className="demande-card"><p className="text-sm text-muted-foreground">Reste d'avance à récupérer</p><p className="text-xl font-semibold">{formatDA(data.totals.toReturn)} DA</p></div>
            <div className="demande-card"><p className="text-sm text-muted-foreground">Dépenses sans justificatif</p><p className="text-xl font-semibold">{data.totals.missingReceipts}</p></div>
          </div>
        )}
        <div className="mb-3 flex flex-wrap items-center gap-4">
          <select className="h-9 rounded-md border bg-transparent px-3 text-sm" value={engineerId} onChange={(e) => setEngineerId(e.target.value)} aria-label="Ingénieur">
            <option value="">Tous les ingénieurs</option>
            {(data?.engineers || []).map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={all} onCheckedChange={(v) => setAll(!!v)} /> Afficher aussi les missions soldées</label>
        </div>
        {!data ? <p className="text-sm text-muted-foreground">Chargement...</p> : data.data.length === 0 ? (
          <p className="produits__empty">Rien à régler.</p>
        ) : (
          <div className="demande-card overflow-x-auto">
            <table className="demande-lines money-table">
              <thead><tr><th>Intervention</th><th>Ingénieur</th><th className="text-end">Dépenses</th><th className="text-end">Avances</th><th className="text-end">Remboursé</th><th className="text-end">Rendu</th><th>Reste à régler</th>{canMove && <th />}</tr></thead>
              <tbody>
                {data.data.map((r) => (
                  <tr key={`${r.interventionId}-${r.engineerId}`}>
                    <td className="whitespace-nowrap">
                      {canOpen ? <Link className="font-medium hover:underline" to={`/interventions/${r.interventionId}`}>{r.interventionNumber}</Link> : <span className="font-medium">{r.interventionNumber}</span>}
                      <span className="block text-xs text-muted-foreground">{r.clientName}{r.start ? ` · ${formatDate(r.start)}` : ''}</span>
                    </td>
                    <td>{r.engineerName}</td>
                    <td className="text-end whitespace-nowrap">{cell(r.spent)}</td>
                    <td className="text-end whitespace-nowrap">{cell(r.advanced)}</td>
                    <td className="text-end whitespace-nowrap">{cell(r.reimbursed)}</td>
                    <td className="text-end whitespace-nowrap">{cell(r.returned)}</td>
                    <td>
                      <span className={`font-medium ${r.balance === 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                        {r.balance === 0 ? 'Soldé' : r.balance < 0 ? `À rembourser ${formatDA(-r.balance)} DA` : `À récupérer ${formatDA(r.balance)} DA`}
                      </span>
                      {r.missingReceipts > 0 && <span className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400"><AlertTriangle className="size-3.5" /> {r.missingReceipts} sans justificatif</span>}
                    </td>
                    {canMove && (
                      <td className="text-end whitespace-nowrap">
                        {r.balance !== 0 && (
                          <Button size="sm" variant="outline" onClick={() => setMoving({ type: r.balance < 0 ? 'remboursement' : 'retour', max: Math.abs(r.balance), engineerId: r.engineerId, row: r })}>
                            {r.balance < 0 ? 'Rembourser' : 'Reste rendu'}
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Dialog open={!!moving} onOpenChange={(o) => !o && setMoving(null)}>
          <DialogContent>
            {moving?.type === 'avance' && <AdvanceDialog onClose={() => setMoving(null)} onDone={() => { setMoving(null); load() }} />}
            {moving?.row && (
              <MoveForm
                intervention={{ _id: moving.row.interventionId, number: moving.row.interventionNumber }}
                engineers={[{ _id: moving.row.engineerId, name: moving.row.engineerName }]}
                preset={moving}
                onClose={() => setMoving(null)}
                onDone={() => { setMoving(null); load() }}
              />
            )}
          </DialogContent>
        </Dialog>
      </Main>
    </>
  )
}

export default FraisMission
