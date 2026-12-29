// Bloc C : fin de commande.
//  - DeliveryNotesCard (fiche demande) : bon de livraison BL-AAAA-NNNN, toutes les lignes du bon de commande
//    en une fois, sans prix ; ou « pas de marchandise à livrer » (prestation seule).
//  - ServiceCompletionCard (fiche intervention) : service fait SF-AAAA-NNNN, une fois l'intervention commencée.
// Les deux se téléchargent en PDF pour signature ; la copie signée est ensuite ajoutée (facultatif, mais signalé).
// Une erreur se corrige en annulant (motif) puis en générant à nouveau.
import { downloadPdf } from '@/lib/pdfMarks'
import { useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { AlertTriangle, Ban, Download, FileCheck2, FileText, Plus, Trash2, Truck, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { usePermission } from '@/hooks/usePermission'
import { downloadFile } from '@/lib/download'
import { todayDZ } from '../../factures/invoiceLabels'
import { Field, ReasonForm, errorMessage } from '../../finance/common'
import { API, authHeaders, formatDate } from '../pipeline'

const qty = (q) => (Number.isInteger(q) ? String(q) : String(q).replace('.', ','))

// copie signée : téléversement (PDF ou image, 10 Mo) et téléchargement
function SignedCopy({ doc, base, canSign, onChanged }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 10 * 1024 * 1024) return toast.error('Le fichier dépasse 10 Mo.')
    const form = new FormData()
    form.append('file', file)
    setBusy(true)
    try {
      const res = await axios.put(`${API}/${base}/${doc._id}/signed`, form, { headers: authHeaders() })
      toast.success(res.data.message)
      onChanged()
    } catch (error) {
      toast.error(errorMessage(error, "Impossible d'enregistrer la copie signée."))
    } finally {
      setBusy(false)
    }
  }
  if (doc.status === 'annule') return null
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {doc.signed
        ? <Button variant="ghost" size="sm" title={`Copie signée : ${doc.signed.originalName}`} onClick={() => downloadFile(`${API}/${base}/${doc._id}/signed`, doc.signed.originalName)}><FileCheck2 className="text-emerald-600" /> Copie signée</Button>
        : <span className="inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400"><AlertTriangle className="size-3.5" /> copie signée manquante</span>}
      {canSign && (
        <>
          <input ref={input} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" className="hidden" onChange={pick} />
          <Button variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}><Upload /> {doc.signed ? 'Remplacer' : 'Ajouter la copie signée'}</Button>
        </>
      )}
    </span>
  )
}

function CancelDialog({ open, onOpenChange, title, hint, url, onDone }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open && (
          <ReasonForm title={title} hint={hint} action="Annuler le document" onCancel={() => onOpenChange(false)}
            onSubmit={async (reason) => {
              const res = await axios.patch(url, { reason }, { headers: authHeaders() })
              toast.success(res.data.message)
              onOpenChange(false)
              onDone()
            }} />
        )}
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------- bon de livraison (fiche demande)
export function DeliveryNotesCard({ demande, onChanged }) {
  const canRead = usePermission('deliveries', 'read')
  const canCreate = usePermission('deliveries', 'create')
  const canUpdate = usePermission('deliveries', 'update')
  const [rows, setRows] = useState(null)
  const [state, setState] = useState(null)
  const [generating, setGenerating] = useState(false)
  const [cancelling, setCancelling] = useState(null)
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => {
    axios.get(`${API}/demandes/${demande._id}/delivery-notes`, { headers: authHeaders() })
      .then((res) => { setRows(res.data.data); setState(res.data.state) })
      .catch(() => setRows([]))
  }, [demande._id])
  useEffect(() => { if (canRead) load() }, [canRead, load, demande.updatedAt])
  if (!canRead || !rows || !state) return null
  // pas encore de bon de commande du client : rien à livrer pour l'instant
  if (!state.ordered && rows.length === 0) return null
  const changed = () => { load(); onChanged?.() }
  const closed = demande.stage === 'cloture'
  const active = rows.find((r) => r.status === 'emis')

  const toggleNoDelivery = async (value) => {
    if (value && !window.confirm('Cette commande ne comporte aucune marchandise à livrer (prestation seulement) ? Aucun bon de livraison ne sera attendu.')) return
    setBusy(true)
    try {
      const res = await axios.patch(`${API}/demandes/${demande._id}/no-delivery`, { noDelivery: value }, { headers: authHeaders() })
      toast.success(res.data.message)
      changed()
    } catch (error) {
      toast.error(errorMessage(error, 'Opération impossible.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="demande-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="demande-card__title">Bon de livraison</h2>
        {canCreate && !closed && !active && !state.noDelivery && state.ordered && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => toggleNoDelivery(true)}>Pas de marchandise à livrer</Button>
            <Button size="sm" onClick={() => setGenerating(true)}><Truck /> Générer le bon de livraison</Button>
          </div>
        )}
      </div>
      {state.noDelivery ? (
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          Pas de marchandise à livrer : aucun bon de livraison attendu.
          {canCreate && !closed && <Button size="sm" variant="outline" disabled={busy} onClick={() => toggleNoDelivery(false)}>Annuler ce choix</Button>}
        </p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun bon de livraison. Il reprend toutes les lignes du bon de commande du client (pas de livraison partielle).</p>
      ) : null}
      {rows.length > 0 && (
        <table className="demande-lines money-table">
          <thead><tr><th>N°</th><th>Livré le</th><th>Adresse</th><th>Copie signée</th><th /></tr></thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d._id} className={d.status === 'annule' ? 'text-muted-foreground' : ''}>
                <td className="font-medium whitespace-nowrap">{d.number}{d.status === 'annule' && <span className="block text-xs font-normal">Annulé — {d.cancelReason}</span>}</td>
                <td className="whitespace-nowrap">{formatDate(d.deliveredOn)}</td>
                <td>{d.deliveryAddress || '-'}</td>
                <td><SignedCopy doc={d} base="delivery-notes" canSign={canCreate} onChanged={changed} /></td>
                <td>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="sm" title="Télécharger le PDF à faire signer" onClick={() => downloadPdf(`${API}/delivery-notes/${d._id}/pdf`, `${d.number}.pdf`)}><Download /></Button>
                    {canUpdate && d.status === 'emis' && !closed && <Button variant="ghost" size="sm" title="Annuler" onClick={() => setCancelling(d)}><Ban /></Button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Dialog open={generating} onOpenChange={setGenerating}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          {generating && <DeliveryForm demande={demande} onClose={() => setGenerating(false)} onDone={() => { setGenerating(false); changed() }} />}
        </DialogContent>
      </Dialog>
      <CancelDialog open={!!cancelling} onOpenChange={(o) => !o && setCancelling(null)}
        title={`Annuler le bon de livraison ${cancelling?.number} ?`} hint="Il reste dans l'historique avec la mention « annulé » ; vous pourrez en générer un nouveau."
        url={`${API}/delivery-notes/${cancelling?._id}/cancel`} onDone={changed} />
    </section>
  )
}

function DeliveryForm({ demande, onClose, onDone }) {
  const [plan, setPlan] = useState(null)
  const [deliveredOn, setDeliveredOn] = useState(todayDZ())
  const [address, setAddress] = useState('')
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  const closeRef = useRef(onClose)
  useEffect(() => {
    axios.get(`${API}/demandes/${demande._id}/delivery-notes/preview`, { headers: authHeaders() })
      .then((res) => { setPlan(res.data.data); setAddress(res.data.data.defaultAddress || '') })
      .catch((error) => { toast.error(errorMessage(error, 'Aperçu impossible.')); closeRef.current() })
  }, [demande._id])
  if (!plan) return <p className="text-sm text-muted-foreground">Chargement...</p>
  const submit = async () => {
    setSending(true)
    try {
      const res = await axios.post(`${API}/demandes/${demande._id}/delivery-notes`, { deliveredOn, deliveryAddress: address.trim(), note: note.trim(), expectedLines: plan.lines.length }, { headers: authHeaders() })
      toast.success(res.data.message)
      const d = res.data.data
      await downloadPdf(`${API}/delivery-notes/${d._id}/pdf`, `${d.number}.pdf`)
      onDone()
    } catch (error) {
      toast.error(errorMessage(error, 'Impossible de générer le bon de livraison.'))
    } finally {
      setSending(false)
    }
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>Bon de livraison — {demande.number}</DialogTitle>
        <DialogDescription>
          Toutes les lignes du bon de commande du client{plan.clientPONumber ? ` (BC ${plan.clientPONumber})` : ''}, en une seule livraison. Le PDF se télécharge pour être signé par le client.
        </DialogDescription>
      </DialogHeader>
      {plan.problems.length > 0 ? (
        <ul className="grid gap-1 text-sm text-destructive">{plan.problems.map((p) => <li key={p} className="flex items-center gap-2"><AlertTriangle className="size-4" /> {p}</li>)}</ul>
      ) : (
        <div className="grid gap-3">
          <table className="demande-lines money-table">
            <thead><tr><th>N</th><th>Désignation</th><th>Unité</th><th className="text-end">Quantité</th></tr></thead>
            <tbody>
              {plan.lines.map((l) => (
                <tr key={l.n}><td>F{l.n}</td><td>{l.title}<span className="block text-xs text-muted-foreground">Réf. : {l.reference}</span></td><td>{l.unit}</td><td className="text-end">{qty(l.quantity)}</td></tr>
              ))}
            </tbody>
          </table>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="bl-date" label="Date de livraison"><Input id="bl-date" type="date" min={plan.minDay || undefined} max={todayDZ()} value={deliveredOn} onChange={(e) => setDeliveredOn(e.target.value)} /></Field>
            <Field id="bl-address" label="Adresse de livraison"><Input id="bl-address" maxLength={300} value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
          </div>
          <Field id="bl-note" label="Remarque (facultatif, imprimée)"><Textarea id="bl-note" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex : livré par nos soins, 3 colis" /></Field>
        </div>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Fermer</Button>
        {plan.problems.length === 0 && <Button onClick={submit} disabled={sending || !deliveredOn}><FileText /> {sending ? 'Génération...' : 'Générer et télécharger'}</Button>}
      </DialogFooter>
    </>
  )
}

// ---------------------------------------------------------------- service fait (fiche intervention)
export function ServiceCompletionCard({ intervention, onChanged }) {
  const [info, setInfo] = useState(null)
  const [generating, setGenerating] = useState(false)
  const [cancelling, setCancelling] = useState(null)
  const load = useCallback(() => {
    axios.get(`${API}/interventions/${intervention._id}/service-completions`, { headers: authHeaders() })
      .then((res) => setInfo(res.data)).catch(() => setInfo(null))
  }, [intervention._id])
  useEffect(() => { load() }, [load, intervention.status, intervention.updatedAt])
  if (!info || intervention.status === 'annulee' && info.data.length === 0) return null
  const changed = () => { load(); onChanged?.() }
  const rows = info.data
  return (
    <section className="demande-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="demande-card__title">Service fait</h2>
        {info.canCreate && <Button size="sm" onClick={() => setGenerating(true)}><FileText /> Générer le service fait</Button>}
      </div>
      {rows.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {info.problems[0] || "Aucun service fait. Il atteste que la prestation est réalisée ; le client le signe."}
        </p>
      )}
      {rows.length > 0 && (
        <table className="demande-lines money-table">
          <thead><tr><th>N°</th><th>Date</th><th>Copie signée</th><th /></tr></thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d._id} className={d.status === 'annule' ? 'text-muted-foreground' : ''}>
                <td className="font-medium whitespace-nowrap">{d.number}{d.status === 'annule' && <span className="block text-xs font-normal">Annulé — {d.cancelReason}</span>}</td>
                <td className="whitespace-nowrap">{formatDate(d.issuedAt)}</td>
                <td><SignedCopy doc={d} base="service-completions" canSign={info.canSign} onChanged={changed} /></td>
                <td>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="sm" title="Télécharger le PDF à faire signer" onClick={() => downloadPdf(`${API}/service-completions/${d._id}/pdf`, `${d.number}.pdf`)}><Download /></Button>
                    {info.canCancel && d.status === 'emis' && <Button variant="ghost" size="sm" title="Annuler" onClick={() => setCancelling(d)}><Ban /></Button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Dialog open={generating} onOpenChange={setGenerating}>
        <DialogContent className="sm:max-w-5xl max-h-[90vh] overflow-y-auto">
          {generating && <ServiceForm intervention={intervention} suggested={info.suggestedWorkDone} suggestedLines={info.suggestedLines} onClose={() => setGenerating(false)} onDone={() => { setGenerating(false); changed() }} />}
        </DialogContent>
      </Dialog>
      <CancelDialog open={!!cancelling} onOpenChange={(o) => !o && setCancelling(null)}
        title={`Annuler le service fait ${cancelling?.number} ?`} hint="Il reste dans l'historique avec la mention « annulé » ; vous pourrez en générer un nouveau."
        url={`${API}/service-completions/${cancelling?._id}/cancel`} onDone={changed} />
    </section>
  )
}

// n° de série : plusieurs par ligne (un par unité), séparés par une virgule, un point-virgule ou un retour à la ligne
const splitSerials = (v) => v.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean)
const blankLine = () => ({ designation: '', reference: '', serials: '', quantity: '1', observation: '', demandeLineId: null })
const parseQty = (v) => {
  const n = Number(String(v).replace(',', '.'))
  return String(v).trim() === '' || !Number.isFinite(n) || n <= 0 ? null : n
}
// avertissement (n'empêche pas l'émission) : nombre de n° de série différent de la quantité
const serialWarning = (l) => {
  const n = splitSerials(l.serials).length, q = parseQty(l.quantity)
  if (!n || q == null || !Number.isInteger(q) || n === q) return ''
  return `${n} n° de série pour ${q} unité${q > 1 ? 's' : ''}`
}

function ServiceForm({ intervention, suggested, suggestedLines, onClose, onDone }) {
  const [lines, setLines] = useState(() => (suggestedLines || []).map((l) => ({
    ...l, serials: '', quantity: l.quantity == null ? '' : String(l.quantity).replace('.', ','),
  })))
  const [workDone, setWorkDone] = useState('')
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  const set = (k, field, value) => setLines((ls) => ls.map((l, i) => (i === k ? { ...l, [field]: value } : l)))
  const missing = lines.some((l) => !l.designation.trim())
  const badQty = lines.some((l) => String(l.quantity).trim() !== '' && parseQty(l.quantity) == null)
  const empty = lines.length === 0 && workDone.trim().length < 3
  const submit = async () => {
    setSending(true)
    try {
      const body = {
        workDone: workDone.trim(), note: note.trim(),
        lines: lines.map((l) => ({
          designation: l.designation.trim(), reference: l.reference.trim(), serials: splitSerials(l.serials),
          quantity: parseQty(l.quantity), unit: l.unit || 'U', observation: l.observation.trim(), demandeLineId: l.demandeLineId || null,
        })),
      }
      const res = await axios.post(`${API}/interventions/${intervention._id}/service-completions`, body, { headers: authHeaders() })
      toast.success(res.data.message)
      const d = res.data.data
      await downloadPdf(`${API}/service-completions/${d._id}/pdf`, `${d.number}.pdf`)
      onDone()
    } catch (error) {
      toast.error(errorMessage(error, 'Impossible de générer le service fait.'))
    } finally {
      setSending(false)
    }
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>Service fait — {intervention.number}</DialogTitle>
        <DialogDescription>
          Le PDF reprend la prestation, le lieu, les dates et les intervenants, puis le tableau ci-dessous ; il se télécharge pour être signé par le client.
          {suggestedLines?.length ? ' Les lignes viennent des articles de la demande : complétez-les, retirez celles qui ne sont pas faites.' : ''}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-3">
        <div className="overflow-x-auto">
          <table className="demande-lines">
            <thead>
              <tr><th className="w-8">N°</th><th>Désignation (tâche faite ou article installé)</th><th className="w-56">Référence / N° de série</th><th className="w-20">Qté</th><th>Observation</th><th className="w-8" /></tr>
            </thead>
            <tbody>
              {lines.map((l, k) => (
                <tr key={k} className="align-top">
                  <td className="pt-3 text-center">{k + 1}</td>
                  <td><Textarea rows={2} maxLength={300} aria-label={`Désignation ligne ${k + 1}`} value={l.designation} onChange={(e) => set(k, 'designation', e.target.value)} /></td>
                  <td>
                    <div className="grid gap-1">
                      <Input maxLength={100} placeholder="Référence" aria-label={`Référence ligne ${k + 1}`} value={l.reference} onChange={(e) => set(k, 'reference', e.target.value)} />
                      <Input placeholder="N° de série (séparés par ,)" aria-label={`N° de série ligne ${k + 1}`} value={l.serials} onChange={(e) => set(k, 'serials', e.target.value)} />
                      {serialWarning(l) && <span className="flex items-center gap-1 text-xs text-amber-700"><AlertTriangle className="size-3" /> {serialWarning(l)}</span>}
                    </div>
                  </td>
                  <td><Input inputMode="decimal" placeholder="-" aria-label={`Quantité ligne ${k + 1}`} value={l.quantity} onChange={(e) => set(k, 'quantity', e.target.value)} /></td>
                  <td><Textarea rows={2} maxLength={500} aria-label={`Observation ligne ${k + 1}`} value={l.observation} onChange={(e) => set(k, 'observation', e.target.value)} /></td>
                  <td className="pt-2"><Button variant="ghost" size="sm" title="Retirer la ligne" onClick={() => setLines((ls) => ls.filter((_, i) => i !== k))}><Trash2 /></Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div><Button variant="outline" size="sm" onClick={() => setLines((ls) => [...ls, blankLine()])}><Plus /> Ajouter une ligne</Button></div>
        <Field id="sf-work" label="Travaux réalisés (paragraphe facultatif, imprimé au-dessus du tableau)">
          <Textarea id="sf-work" rows={3} maxLength={3000} value={workDone} onChange={(e) => setWorkDone(e.target.value)} />
        </Field>
        {suggested && !workDone && (
          <div><Button variant="link" size="sm" className="h-auto p-0" onClick={() => setWorkDone(suggested)}>Reprendre le résumé du rapport de l'intervention</Button></div>
        )}
        <Field id="sf-note" label="Remarque (facultatif, imprimée sous le tableau)"><Textarea id="sf-note" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        {missing && <p className="text-sm text-destructive">Indiquez la désignation de chaque ligne.</p>}
        {badQty && <p className="text-sm text-destructive">Quantité invalide sur une ligne (laissez vide pour une tâche).</p>}
        {empty && <p className="text-sm text-muted-foreground">Ajoutez au moins une ligne, ou décrivez les travaux réalisés.</p>}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Fermer</Button>
        <Button onClick={submit} disabled={sending || missing || badQty || empty}><FileText /> {sending ? 'Génération...' : 'Générer et télécharger'}</Button>
      </DialogFooter>
    </>
  )
}
