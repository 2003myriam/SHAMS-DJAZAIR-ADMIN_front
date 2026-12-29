// Bloc « Gestion » sur la fiche d'une intervention (commercial / admin) :
// - rapport attendu (fin prévue passée) : voir depuis quand + Relancer l'ingénieur (au plus toutes les 2 h)
// - Reprogrammer (planifiée ou à reprogrammer) : nouveau créneau + ingénieurs, disponibilités vérifiées en direct
// - admin : Valider / Refuser une urgence, Rapport envoyé au client
// Les boutons viennent du serveur (actions) : l'écran ne refait pas le calcul des droits.
import { useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { BellRing, CalendarClock, CheckCircle2, Send, ShieldCheck, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { API, authHeaders } from '../../demandes/pipeline'
import { formatSlot, personName, toDate, toDayInput, toTimeInput } from '../interventions'
import { ResponsiblePicker, responsibleFor } from './ResponsiblePicker'

const errorMessage = (error, fallback) => error.response?.data?.message || fallback
const dateTime = (d) => new Date(d).toLocaleString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

// ---------- Reprogrammer ----------
function RescheduleDialog({ intervention, open, onOpenChange, onDone }) {
  const s = new Date(intervention.start), e = new Date(intervention.end)
  const initial = {
    day: toDayInput(s), startTime: toTimeInput(s), endDay: toDayInput(e), endTime: toTimeInput(e),
    engineers: intervention.engineers.map((u) => u._id),
    responsible: intervention.responsible?._id || '',
  }
  const [form, setForm] = useState(initial)
  const [engineers, setEngineers] = useState([])
  const [availability, setAvailability] = useState({ key: '', conflicts: [] })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (changes) => { setForm((f) => ({ ...f, ...changes })); setError('') }

  useEffect(() => {
    if (!open) return
    axios.get(`${API}/interventions/engineers`, { headers: authHeaders() })
      .then((res) => setEngineers(res.data.data || []))
      .catch(() => setEngineers([]))
  }, [open])

  const start = toDate(form.day, form.startTime)
  const end = toDate(form.endDay, form.endTime)
  const slotOk = start && end && end > start
  // disponibilités de TOUS les ingénieurs sur le nouveau créneau (sans compter cette intervention)
  const slotKey = open && slotOk ? `${start.toISOString()}|${end.toISOString()}|${engineers.length}` : ''
  useEffect(() => {
    if (!slotKey || engineers.length === 0) return
    const [from, to] = slotKey.split('|')
    const timer = setTimeout(() => {
      axios.post(`${API}/interventions/check-conflicts`, {
        engineers: engineers.map((u) => u._id), start: from, end: to, excludeId: intervention._id,
      }, { headers: authHeaders() })
        .then((res) => setAvailability({ key: slotKey, conflicts: res.data.conflicts || [], absences: res.data.absences || [] }))
        .catch(() => setAvailability({ key: slotKey, conflicts: [], absences: [] }))
    }, 300)
    return () => clearTimeout(timer)
  }, [slotKey, engineers, intervention._id])

  const checked = availability.key === slotKey && slotKey !== ''
  const busyBy = (id) => (checked ? availability.conflicts.filter((c) => c.engineers.some((x) => x._id === id)) : [])
  const selectedBusy = form.engineers.some((id) => busyBy(id).length > 0)
  const absentOf = (id) => (checked ? (availability.absences || []).find((a) => a.userId === id) : null)
  const selectedAbsent = form.engineers.map(absentOf).filter(Boolean)
  const responsible = responsibleFor(form.engineers, form.responsible)
  const ready = slotOk && form.engineers.length > 0 && !!responsible && (!selectedBusy || intervention.urgent)

  const toggle = (id) => set({ engineers: form.engineers.includes(id) ? form.engineers.filter((x) => x !== id) : [...form.engineers, id] })
  const close = () => { setForm(initial); setError(''); onOpenChange(false) }

  const submit = async () => {
    setSaving(true)
    try {
      const res = await axios.put(`${API}/interventions/${intervention._id}`, {
        start: start.toISOString(), end: end.toISOString(), engineers: form.engineers, responsible,
      }, { headers: authHeaders() })
      toast.success(res.data.message || 'Intervention reprogrammée')
      close()
      onDone()
    } catch (err) {
      setError(errorMessage(err, 'Impossible de reprogrammer.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close() }}>
      <DialogContent className="intervention-dialog sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Reprogrammer {intervention.number}</DialogTitle>
          <DialogDescription>Choisissez le nouveau créneau et les ingénieurs. Ils sont prévenus du changement.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="produit-sheet__field">
              <Label htmlFor="rs-day">Du</Label>
              <Input id="rs-day" type="date" value={form.day} onChange={(ev) => set({ day: ev.target.value, ...(form.endDay < ev.target.value ? { endDay: ev.target.value } : {}) })} />
            </div>
            <div className="produit-sheet__field">
              <Label htmlFor="rs-start">à</Label>
              <Input id="rs-start" type="time" value={form.startTime} onChange={(ev) => set({ startTime: ev.target.value })} />
            </div>
            <div className="produit-sheet__field">
              <Label htmlFor="rs-endday">Au</Label>
              <Input id="rs-endday" type="date" min={form.day} value={form.endDay} onChange={(ev) => set({ endDay: ev.target.value })} />
            </div>
            <div className="produit-sheet__field">
              <Label htmlFor="rs-end">à</Label>
              <Input id="rs-end" type="time" value={form.endTime} onChange={(ev) => set({ endTime: ev.target.value })} />
            </div>
          </div>
          {start && end && !slotOk && <p className="intervention-hint">La fin doit être après le début.</p>}
          <div className="produit-sheet__field">
            <Label>Ingénieurs</Label>
            <div className="intervention-engineers">
              {engineers.map((u) => {
                const selected = form.engineers.includes(u._id)
                const busy = busyBy(u._id)
                return (
                  <button
                    type="button"
                    key={u._id}
                    className={`intervention-engineer ${selected ? 'is-selected' : ''} ${busy.length ? 'is-busy' : ''}`}
                    aria-pressed={selected}
                    onClick={() => toggle(u._id)}
                  >
                    <span className="client__avatar">{(u.firstName?.[0] || '').toUpperCase()}</span>
                    <span className="intervention-engineer__name">{personName(u)}</span>
                    {checked && (
                      <span className="intervention-engineer__state">{busy.length ? `pris (${busy.map((c) => c.number).join(', ')})` : absentOf(u._id) ? 'en arrêt maladie' : 'libre'}</span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
          <ResponsiblePicker engineers={engineers} selectedIds={form.engineers} value={form.responsible} onChange={(v) => set({ responsible: v })} />
          {selectedBusy && (
            <p className="intervention-notice">
              {intervention.urgent
                ? "Créneau déjà pris : comme l'intervention est urgente, l'admin devra valider."
                : 'Un ingénieur choisi est déjà pris sur ce créneau : choisissez un autre créneau ou un autre ingénieur.'}
            </p>
          )}
          {selectedAbsent.length > 0 && (
            <p className="intervention-notice">
              {selectedAbsent.map((a) => `${a.name} est en arrêt maladie du ${a.startDay.slice(8, 10)}/${a.startDay.slice(5, 7)} au ${a.endDay.slice(8, 10)}/${a.endDay.slice(5, 7)}`).join(' ; ')}. Vous pouvez le garder : l'admin sera prévenu et décidera.
            </p>
          )}
          {error && <p className="intervention-notice">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={close}>Retour</Button>
          <Button onClick={submit} disabled={!ready || saving}>{saving ? 'Enregistrement...' : 'Reprogrammer'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------- Urgence : valider / refuser (admin) ----------
function ValidateDialog({ intervention, open, onOpenChange, onDone }) {
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(null)
  const close = () => { setNote(''); setError(''); onOpenChange(false) }

  const decide = async (decision) => {
    setSaving(decision)
    try {
      const res = await axios.post(`${API}/interventions/${intervention._id}/validate`, { decision, note }, { headers: authHeaders() })
      const bumped = res.data.bumped || []
      toast.success(decision === 'accept'
        ? `Urgence validée${bumped.length ? ` : ${bumped.join(', ')} à reprogrammer` : ''}`
        : 'Urgence refusée : le commercial doit choisir un autre créneau')
      close()
      onDone()
    } catch (err) {
      setError(errorMessage(err, 'Impossible d’enregistrer la décision.'))
    } finally {
      setSaving(null)
    }
  }

  const conflicts = intervention.conflictsWith || []
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close() }}>
      <DialogContent className="intervention-dialog">
        <DialogHeader>
          <DialogTitle>Urgence {intervention.number}</DialogTitle>
          <DialogDescription>
            {conflicts.length
              ? 'Si vous validez, ces interventions passent « à reprogrammer » et les personnes concernées sont prévenues :'
              : 'Validez pour la planifier, ou refusez pour que le commercial choisisse un autre créneau.'}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {conflicts.length > 0 && (
            <ul className="intervention-files">
              {conflicts.map((c) => (
                <li key={c._id}>
                  <span className="font-medium">{c.number}</span>
                  <span className="truncate text-muted-foreground">{c.start ? formatSlot(c.start, c.end) : ''}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="produit-sheet__field">
            <Label htmlFor="vd-note">Note (facultatif)</Label>
            <Textarea id="vd-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          {error && <p className="intervention-notice">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => decide('refuse')} disabled={!!saving}>{saving === 'refuse' ? 'Enregistrement...' : 'Refuser'}</Button>
          <Button onClick={() => decide('accept')} disabled={!!saving}>{saving === 'accept' ? 'Enregistrement...' : 'Valider l’urgence'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------- bloc Gestion ----------
export function OfficeActions({ intervention, actions, onDone }) {
  const [dialog, setDialog] = useState(null) // 'reschedule' | 'validate' | null
  const [busy, setBusy] = useState(null)
  if (!actions) return null
  // bloc réservé au commercial / admin ; il y voit aussi où en est le rapport (attendu, reçu, envoyé au client)
  const show = actions.isOffice && (actions.reschedule || actions.validate || actions.reportLate || intervention.status === 'accomplie')
  if (!show) return null

  const post = async (key, path, body, success) => {
    setBusy(key)
    try {
      await axios.post(`${API}/interventions/${intervention._id}/${path}`, body, { headers: authHeaders() })
      toast.success(success)
      onDone()
    } catch (err) {
      toast.error(errorMessage(err, 'Action impossible.'))
    } finally {
      setBusy(null)
    }
  }
  const close = (o) => { if (!o) setDialog(null) }

  return (
    <section className="demande-card">
      <h2 className="demande-card__title">Gestion</h2>

      {actions.reportLate && (
        <p className="intervention-notice">
          Rapport attendu : la fin prévue était le {dateTime(intervention.end)} et l'ingénieur ne l'a pas encore envoyé.
          {actions.lastReminderAt && ` Dernière relance : ${dateTime(actions.lastReminderAt)}.`}
        </p>
      )}
      {intervention.status === 'accomplie' && (
        <p className="intervention-hint">
          {intervention.report?.sentAt
            ? `Rapport envoyé au client le ${new Date(intervention.report.sentAt).toLocaleDateString('fr-FR')}.`
            : "Rapport reçu de l'ingénieur, pas encore envoyé au client."}
        </p>
      )}

      <div className="intervention-actions">
        {actions.validate && (
          <Button onClick={() => setDialog('validate')}><ShieldCheck /> Valider ou refuser l'urgence</Button>
        )}
        {actions.reschedule && (
          <Button variant={intervention.status === 'a_reprogrammer' ? 'default' : 'outline'} onClick={() => setDialog('reschedule')}>
            <CalendarClock /> Reprogrammer
          </Button>
        )}
        {actions.reportLate && (
          <Button
            variant="outline"
            disabled={!actions.remind || busy === 'remind'}
            title={actions.remind ? '' : 'Une relance a été envoyée il y a moins de 2 heures'}
            onClick={() => post('remind', 'remind', {}, 'Relance envoyée aux ingénieurs')}
          >
            <BellRing /> {busy === 'remind' ? 'Envoi...' : actions.remind ? "Relancer l'ingénieur" : 'Relancé récemment'}
          </Button>
        )}
        {actions.markSent && (
          <Button onClick={() => post('sent', 'report-sent', { sent: true }, 'Rapport marqué comme envoyé au client')} disabled={busy === 'sent'}>
            <Send /> Rapport envoyé au client
          </Button>
        )}
        {actions.unmarkSent && (
          <Button variant="ghost" className="text-muted-foreground" onClick={() => post('unsent', 'report-sent', { sent: false }, 'Rapport marqué comme non envoyé')} disabled={busy === 'unsent'}>
            <Undo2 /> Marquer comme non envoyé
          </Button>
        )}
        {intervention.status === 'accomplie' && intervention.report?.sentAt && !actions.unmarkSent && (
          <span className="inline-flex items-center gap-1 text-sm text-muted-foreground"><CheckCircle2 className="size-4" /> Envoyé</span>
        )}
      </div>

      {actions.reschedule && <RescheduleDialog key={`${intervention.start}|${intervention.end}|${intervention.status}`} intervention={intervention} open={dialog === 'reschedule'} onOpenChange={close} onDone={onDone} />}
      {actions.validate && <ValidateDialog intervention={intervention} open={dialog === 'validate'} onOpenChange={close} onDone={onDone} />}
    </section>
  )
}
