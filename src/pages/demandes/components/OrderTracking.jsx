// Suivi de commande : Proforma -> Bon de commande client -> Facture -> Bon de livraison / Service fait.
// Chaque étape est cochée dès que son document existe (calculé par le serveur, rien à saisir ici).
// Délai de livraison en jours ouvrables (week-end vendredi + samedi, jours fériés des paramètres),
// compté depuis la date de réception du bon de commande.
import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { AlertTriangle, Check, Clock, Pencil } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { usePermission } from '@/hooks/usePermission'
import { todayDZ } from '../../factures/invoiceLabels'
import { API, authHeaders, formatDate } from '../pipeline'

const frDay = (day) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`
const dayOf = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers' }).format(new Date(d))
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`

export function OrderTrackingCard({ demande, refreshKey }) {
  const canEdit = usePermission('invoices', 'create')
  const [data, setData] = useState(null)
  const [editing, setEditing] = useState(false)

  const load = useCallback(() => {
    axios.get(`${API}/demandes/${demande._id}/tracking`, { headers: authHeaders() })
      .then((res) => setData(res.data.data))
      .catch(() => setData(null))
  }, [demande._id])
  useEffect(() => { load() }, [load, refreshKey])

  if (!data || !data.steps[0].done) return null
  const bc = data.steps.find((s) => s.key === 'bc')
  const d = data.deadline

  return (
    <section className="demande-card">
      <h2 className="demande-card__title">Suivi de commande</h2>
      <ol className="order-steps">
        {data.steps.map((s) => (
          <li key={s.key} className={`order-step ${s.done ? 'is-done' : ''} ${data.current === s.key ? 'is-current' : ''}`}>
            <span className="order-step__dot">{s.done ? <Check className="size-3.5" /> : null}</span>
            <span className="order-step__label">{s.label}</span>
            {s.doc && <span className="order-step__doc">{s.doc.number}{s.doc.date ? ` — ${formatDate(s.doc.date)}` : ''}</span>}
            {s.skipped && <span className="order-step__doc">sans objet (pas de marchandise)</span>}
            {s.doc?.signed === false && <span className="order-step__doc text-amber-700 dark:text-amber-400">non signé</span>}
          </li>
        ))}
      </ol>

      {bc?.doc && (
        <div className="mt-3 grid gap-2 text-sm">
          {!bc.doc.hasFile && (
            <p className="flex items-center gap-2 text-amber-700 dark:text-amber-400"><AlertTriangle className="size-4" /> Bon de commande sans scan joint.</p>
          )}
          {d?.missing ? (
            <p className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
              <AlertTriangle className="size-4" /> Date de réception du BC et délai de livraison non renseignés.
              {canEdit && <Button size="sm" variant="outline" onClick={() => setEditing(true)}>Renseigner</Button>}
            </p>
          ) : d?.delivered ? (
            <div className="flex flex-wrap items-center gap-2">
              <Check className="size-4 text-emerald-600" />
              <span>Livré le <strong>{frDay(d.deliveredDay)}</strong> · date limite {frDay(d.dueDay)}</span>
              {d.late
                ? <Badge variant="destructive">Livré avec {plural(-d.remaining || 1, 'jour')} ouvrable{(-d.remaining || 1) > 1 ? 's' : ''} de retard</Badge>
                : <Badge variant="secondary">Dans les délais</Badge>}
            </div>
          ) : d && (
            <div className="flex flex-wrap items-center gap-2">
              <Clock className="size-4 text-muted-foreground" />
              <span>BC reçu le <strong>{frDay(d.receivedDay)}</strong> · délai {plural(d.deliveryDays, 'jour')} ouvrable{d.deliveryDays > 1 ? 's' : ''} · livraison au plus tard le <strong>{frDay(d.dueDay)}</strong></span>
              {d.late
                ? <Badge variant="destructive">En retard de {plural(-d.remaining || 1, 'jour')} ouvrable{(-d.remaining || 1) > 1 ? 's' : ''}</Badge>
                : <Badge variant="secondary">{d.remaining === 0 ? "Dernier jour aujourd'hui" : `Reste ${plural(d.remaining, 'jour')} ouvrable${d.remaining > 1 ? 's' : ''}`}</Badge>}
              {canEdit && <Button size="sm" variant="ghost" title="Corriger la réception ou le délai" onClick={() => setEditing(true)}><Pencil /></Button>}
            </div>
          )}
        </div>
      )}

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent>
          {editing && bc?.doc && <ScheduleForm bc={bc.doc} deadline={d} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); load() }} />}
        </DialogContent>
      </Dialog>
    </section>
  )
}

function ScheduleForm({ bc, deadline, onClose, onSaved }) {
  const [receivedDate, setReceivedDate] = useState(deadline?.receivedDay || todayDZ())
  const [deliveryDays, setDeliveryDays] = useState(deadline?.deliveryDays ? String(deadline.deliveryDays) : '')
  const [sending, setSending] = useState(false)
  const submit = async () => {
    setSending(true)
    try {
      const res = await axios.put(`${API}/proformas/${bc.proformaId}/client-po/schedule`, { receivedDate, deliveryDays: Number(deliveryDays) }, { headers: authHeaders() })
      toast.success(res.data.message)
      onSaved()
    } catch (error) {
      toast.error(error.response?.data?.message || "Impossible d'enregistrer.")
    } finally {
      setSending(false)
    }
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>Réception du BC {bc.number}</DialogTitle>
        <DialogDescription>Le délai de livraison est compté en jours ouvrables à partir de la date de réception.</DialogDescription>
      </DialogHeader>
      <ReceptionFields minDate={dayOf(bc.date)} receivedDate={receivedDate} setReceivedDate={setReceivedDate} deliveryDays={deliveryDays} setDeliveryDays={setDeliveryDays} />
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Annuler</Button>
        <Button onClick={submit} disabled={sending || !receivedDate || !(Number(deliveryDays) >= 1)}>{sending ? 'Enregistrement...' : 'Enregistrer'}</Button>
      </DialogFooter>
    </>
  )
}

// champs communs : fenêtre « Bon de commande reçu » et correction
export function ReceptionFields({ minDate, receivedDate, setReceivedDate, deliveryDays, setDeliveryDays }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="grid gap-1.5">
        <Label htmlFor="po-received">Date de réception du BC</Label>
        <Input id="po-received" type="date" min={minDate || undefined} max={todayDZ()} value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="po-delay">Délai de livraison (jours ouvrables)</Label>
        <Input id="po-delay" inputMode="numeric" value={deliveryDays} onChange={(e) => setDeliveryDays(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="Ex : 15" />
      </div>
      <p className="text-xs text-muted-foreground sm:col-span-2">Vendredi, samedi et jours fériés (Paramètres) ne comptent pas.</p>
    </div>
  )
}
