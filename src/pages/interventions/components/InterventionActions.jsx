// Boutons de suivi sur la fiche d'une intervention (ingénieur affecté, admin ; annulation aussi pour le créateur) :
// Démarrer · Accomplie · Clôturer (résumé + rapport obligatoire) · Reporter (nouveau créneau + motif) · Annuler (motif).
// Le serveur dit quels boutons afficher (actions) : l'écran ne refait pas le calcul des droits.
import { useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { CalendarClock, CheckCircle2, FileCheck, Play, Upload, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { API, authHeaders } from '../../demandes/pipeline'
import { REASONS, sizeLabel, toDate, toDayInput, toTimeInput } from '../interventions'

const MAX_FILES = 5
const MAX_SIZE = 10 * 1024 * 1024
const ACCEPT = '.pdf,.doc,.docx,.jpg,.jpeg,.png,.webp'

const errorMessage = (error, fallback) => error.response?.data?.message || fallback

// ---------- motif (liste + « Autre » avec texte obligatoire) ----------
function ReasonFields({ reason, detail, onChange, idPrefix }) {
  return (
    <>
      <div className="produit-sheet__field">
        <Label htmlFor={`${idPrefix}-reason`}>Motif</Label>
        <Select value={reason} onValueChange={(v) => onChange({ reason: v })}>
          <SelectTrigger id={`${idPrefix}-reason`} className="w-full"><SelectValue placeholder="Choisir un motif" /></SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {Object.entries(REASONS).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
      {reason && (
        <div className="produit-sheet__field">
          <Label htmlFor={`${idPrefix}-detail`}>{reason === 'autre' ? 'Précisez le motif' : 'Précision (facultatif)'}</Label>
          <Textarea id={`${idPrefix}-detail`} rows={2} value={detail} onChange={(e) => onChange({ detail: e.target.value })} />
        </div>
      )}
    </>
  )
}

const reasonReady = ({ reason, detail }) => Boolean(reason) && (reason !== 'autre' || detail.trim())

// ---------- Reporter ----------
function PostponeDialog({ intervention, open, onOpenChange, onDone }) {
  const s = new Date(intervention.start), e = new Date(intervention.end)
  const initial = { day: toDayInput(s), startTime: toTimeInput(s), endDay: toDayInput(e), endTime: toTimeInput(e), reason: '', detail: '' }
  const [form, setForm] = useState(initial)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (changes) => { setForm((f) => ({ ...f, ...changes })); setError('') }

  const start = toDate(form.day, form.startTime)
  const end = toDate(form.endDay, form.endTime)
  const sameSlot = start && end && start.getTime() === s.getTime() && end.getTime() === e.getTime()
  const ready = start && end && end > start && !sameSlot && reasonReady(form)

  const close = () => { setForm(initial); setError(''); onOpenChange(false) }

  const submit = async () => {
    setSaving(true)
    try {
      await axios.post(`${API}/interventions/${intervention._id}/postpone`, {
        start: start.toISOString(), end: end.toISOString(), reason: form.reason, detail: form.detail,
      }, { headers: authHeaders() })
      toast.success(`${intervention.number} reportée`)
      close()
      onDone()
    } catch (err) {
      setError(errorMessage(err, 'Impossible de reporter.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close() }}>
      <DialogContent className="intervention-dialog">
        <DialogHeader>
          <DialogTitle>Reporter {intervention.number}</DialogTitle>
          <DialogDescription>Choisissez le nouveau créneau et le motif. Les personnes concernées sont prévenues.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="produit-sheet__field">
              <Label htmlFor="pp-day">Du</Label>
              <Input id="pp-day" type="date" value={form.day} onChange={(ev) => set({ day: ev.target.value, ...(form.endDay < ev.target.value ? { endDay: ev.target.value } : {}) })} />
            </div>
            <div className="produit-sheet__field">
              <Label htmlFor="pp-start">à</Label>
              <Input id="pp-start" type="time" value={form.startTime} onChange={(ev) => set({ startTime: ev.target.value })} />
            </div>
            <div className="produit-sheet__field">
              <Label htmlFor="pp-endday">Au</Label>
              <Input id="pp-endday" type="date" value={form.endDay} min={form.day} onChange={(ev) => set({ endDay: ev.target.value })} />
            </div>
            <div className="produit-sheet__field">
              <Label htmlFor="pp-end">à</Label>
              <Input id="pp-end" type="time" value={form.endTime} onChange={(ev) => set({ endTime: ev.target.value })} />
            </div>
          </div>
          {start && end && end <= start && <p className="intervention-hint">La fin doit être après le début.</p>}
          {sameSlot && <p className="intervention-hint">Choisissez un créneau différent de l'actuel.</p>}
          <ReasonFields reason={form.reason} detail={form.detail} onChange={set} idPrefix="pp" />
          {error && <p className="intervention-notice">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={close}>Retour</Button>
          <Button onClick={submit} disabled={!ready || saving}>{saving ? 'Enregistrement...' : 'Reporter'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------- Annuler ----------
function CancelDialog({ intervention, open, onOpenChange, onDone }) {
  const [form, setForm] = useState({ reason: '', detail: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (changes) => { setForm((f) => ({ ...f, ...changes })); setError('') }

  const close = () => { setForm({ reason: '', detail: '' }); setError(''); onOpenChange(false) }

  const submit = async () => {
    setSaving(true)
    try {
      await axios.post(`${API}/interventions/${intervention._id}/cancel`, form, { headers: authHeaders() })
      toast.success(`${intervention.number} annulée`)
      close()
      onDone()
    } catch (err) {
      setError(errorMessage(err, "Impossible d'annuler."))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close() }}>
      <DialogContent className="intervention-dialog">
        <DialogHeader>
          <DialogTitle>Annuler {intervention.number}</DialogTitle>
          <DialogDescription>L'intervention ne sera plus au calendrier. Indiquez pourquoi : les personnes concernées sont prévenues.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <ReasonFields reason={form.reason} detail={form.detail} onChange={set} idPrefix="cc" />
          {error && <p className="intervention-notice">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={close}>Retour</Button>
          <Button variant="destructive" onClick={submit} disabled={!reasonReady(form) || saving}>
            {saving ? 'Enregistrement...' : "Annuler l'intervention"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------- Clôturer (résumé + rapport technique) ----------
function CloseDialog({ intervention, open, onOpenChange, onDone }) {
  const [summary, setSummary] = useState('')
  const [files, setFiles] = useState([])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const reset = () => { setSummary(''); setFiles([]); setError('') }
  const close = () => { reset(); onOpenChange(false) }

  const addFiles = (list) => {
    setError('')
    const picked = Array.from(list || [])
    const tooBig = picked.filter((f) => f.size > MAX_SIZE)
    if (tooBig.length) setError(`Trop lourd (10 Mo maximum) : ${tooBig.map((f) => f.name).join(', ')}`)
    setFiles((prev) => {
      const next = [...prev, ...picked.filter((f) => f.size <= MAX_SIZE)]
      if (next.length > MAX_FILES) setError(`${MAX_FILES} fichiers maximum.`)
      return next.slice(0, MAX_FILES)
    })
  }

  const submit = async () => {
    setSaving(true)
    try {
      const data = new FormData()
      data.append('summary', summary)
      files.forEach((f) => data.append('files', f))
      await axios.post(`${API}/interventions/${intervention._id}/close`, data, { headers: authHeaders() })
      toast.success(`${intervention.number} clôturée : le rapport est transmis à l'admin`)
      close()
      onDone()
    } catch (err) {
      setError(errorMessage(err, "Impossible d'envoyer le rapport."))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close() }}>
      <DialogContent className="intervention-dialog">
        <DialogHeader>
          <DialogTitle>Clôturer {intervention.number}</DialogTitle>
          <DialogDescription>Le rapport technique est obligatoire pour clôturer : l'admin le reçoit pour l'envoyer au client.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="produit-sheet__field">
            <Label htmlFor="cp-summary">Résumé de l'intervention</Label>
            <Textarea id="cp-summary" rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Ce qui a été fait, ce qu'il reste à prévoir…" />
          </div>
          <div className="produit-sheet__field">
            <Label htmlFor="cp-files">Rapport technique (PDF, Word ou photos — {MAX_FILES} fichiers, 10 Mo chacun)</Label>
            <label htmlFor="cp-files" className="intervention-upload">
              <Upload />
              <span>Choisir des fichiers</span>
            </label>
            <input
              id="cp-files" type="file" multiple accept={ACCEPT} className="sr-only"
              onChange={(e) => { addFiles(e.target.files); e.target.value = '' }}
            />
            {files.length > 0 && (
              <ul className="intervention-files">
                {files.map((f, idx) => (
                  <li key={`${f.name}-${idx}`}>
                    <span className="truncate">{f.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{sizeLabel(f.size)}</span>
                    <button type="button" className="intervention-files__remove" onClick={() => setFiles((l) => l.filter((_, k) => k !== idx))} aria-label={`Retirer ${f.name}`}>
                      <XCircle />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {error && <p className="intervention-notice">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={close}>Retour</Button>
          <Button onClick={submit} disabled={!summary.trim() || files.length === 0 || saving}>
            {saving ? 'Envoi...' : 'Clôturer'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------- barre d'actions ----------
export function InterventionActions({ intervention, actions, onDone }) {
  const [dialog, setDialog] = useState(null) // 'postpone' | 'cancel' | 'close' | null
  const [starting, setStarting] = useState(false)
  const [completing, setCompleting] = useState(false)
  if (!actions) return null
  const any = actions.start || actions.complete || actions.close || actions.postpone || actions.cancel
  if (!any && !actions.availableFrom) return null
  // l'admin a aussi ces boutons ; le bloc Gestion affiche déjà le retard pour lui
  const showLate = actions.reportLate && (actions.complete || actions.close) && !actions.isOffice

  const start = async () => {
    setStarting(true)
    try {
      await axios.post(`${API}/interventions/${intervention._id}/start`, {}, { headers: authHeaders() })
      toast.success(`${intervention.number} en cours`)
      onDone()
    } catch (err) {
      toast.error(errorMessage(err, 'Impossible de démarrer.'))
    } finally {
      setStarting(false)
    }
  }

  const complete = async () => {
    setCompleting(true)
    try {
      await axios.post(`${API}/interventions/${intervention._id}/complete`, {}, { headers: authHeaders() })
      toast.success(`${intervention.number} accomplie : il reste le rapport pour la clôturer`)
      onDone()
    } catch (err) {
      toast.error(errorMessage(err, 'Impossible de marquer comme accomplie.'))
    } finally {
      setCompleting(false)
    }
  }

  const close = (o) => { if (!o) setDialog(null) }

  return (
    <section className="demande-card">
      <h2 className="demande-card__title">Suivi de l'intervention</h2>
      {showLate && (
        <p className="intervention-notice">
          {actions.close
            ? 'La fin prévue est passée : joignez le rapport pour clôturer l\'intervention.'
            : 'La fin prévue est passée : marquez l\'intervention comme accomplie, ou reportez-la.'}
        </p>
      )}
      <div className="intervention-actions">
        {actions.start && (
          <Button onClick={start} disabled={starting}><Play /> {starting ? 'Démarrage...' : 'Démarrer'}</Button>
        )}
        {actions.complete && (
          <Button variant={actions.start ? 'outline' : 'default'} onClick={complete} disabled={completing}>
            <CheckCircle2 /> {completing ? 'Enregistrement...' : 'Accomplie'}
          </Button>
        )}
        {actions.close && (
          <Button onClick={() => setDialog('close')}><FileCheck /> Clôturer avec le rapport</Button>
        )}
        {actions.postpone && (
          <Button variant="outline" onClick={() => setDialog('postpone')}><CalendarClock /> Reporter</Button>
        )}
        {actions.cancel && (
          <Button variant="ghost" className="text-muted-foreground" onClick={() => setDialog('cancel')}><XCircle /> Annuler</Button>
        )}
      </div>
      {actions.availableFrom && (
        <p className="intervention-hint">
          Démarrer et Accomplie seront disponibles le {new Date(actions.availableFrom).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}.
        </p>
      )}

      {/* key : après un report, la fenêtre repart du nouveau créneau */}
      {actions.postpone && <PostponeDialog key={`${intervention.start}|${intervention.end}`} intervention={intervention} open={dialog === 'postpone'} onOpenChange={close} onDone={onDone} />}
      {actions.cancel && <CancelDialog intervention={intervention} open={dialog === 'cancel'} onOpenChange={close} onDone={onDone} />}
      {actions.close && <CloseDialog intervention={intervention} open={dialog === 'close'} onOpenChange={close} onDone={onDone} />}
    </section>
  )
}
