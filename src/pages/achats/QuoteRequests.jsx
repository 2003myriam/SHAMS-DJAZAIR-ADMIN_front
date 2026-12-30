// Demandes de prix aux fournisseurs (DDP-AAAA-NNNN) — 29/12.
//  - depuis une demande client (articles repris de ses lignes, modifiables) ou libre (stock, besoin interne) ;
//  - un PDF par fournisseur (numéro chacun), sans prix ni nom de client, à télécharger et envoyer soi-même ;
//  - demande libre : « Créer le bon d'achat » avec les prix reçus (reliée à un client : depuis la demande) ;
//  - suivi : à envoyer -> envoyée -> réponse reçue (prix saisis dans la consultation, « réponse à DDP-… ») ; annulée.
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'sonner'
import { Ban, Download, FileQuestion, FileText, Plus, Send, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { usePermission } from '@/hooks/usePermission'
import { computeTotals, formatDA, lineTotalOf, parseDA, parsePercent, toInputPercent } from '@/lib/money'
import { downloadPdf } from '@/lib/pdfMarks'
import { API, authHeaders, formatDate } from '../demandes/pipeline'
import { todayDZ } from '../factures/invoiceLabels'
import { Field, PartyPicker, ReasonForm, errorMessage } from '../finance/common'
import '../products/Produits.css'
import '../demandes/Demandes.css'
import '../factures/Factures.css'

export const QR_STATUS = {
  a_envoyer: { label: 'À envoyer', tone: 'neutral' },
  envoyee: { label: 'Envoyée — en attente', tone: 'warn' },
  repondue: { label: 'Réponse reçue', tone: 'ok' },
  annulee: { label: 'Annulée', tone: 'muted' },
}
const TONE = { neutral: 'bg-muted text-foreground', warn: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100', ok: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100', muted: 'bg-muted text-muted-foreground line-through' }
export const QrBadge = ({ status }) => <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${TONE[QR_STATUS[status]?.tone || 'neutral']}`}>{QR_STATUS[status]?.label || status}</span>
const frDay = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '')
const emptyLine = () => ({ key: Math.random(), include: true, group: '', title: '', reference: '', brand: '', details: '', quantity: '', unit: 'U' })
const plural = (n) => `${n} référence${n > 1 ? 's' : ''}`
const SUBJECTS = { fr: 'Demande de prix', en: 'Request for quotation' }
const LangTag = ({ q }) => (q.language === 'en' ? <span className="ms-1 rounded border px-1 text-[10px] font-semibold text-muted-foreground" title="PDF en anglais">EN</span> : null)

// ---------- création ----------
export function QuoteRequestDialog({ open, onOpenChange, demande, onDone }) {
  const [form, setForm] = useState(null)
  const [parties, setParties] = useState([])
  const [picker, setPicker] = useState(null)
  const [sending, setSending] = useState(false)
  const [created, setCreated] = useState(null)

  useEffect(() => {
    if (!open) return
    let alive = true
    axios.get(`${API}/quote-requests/form`, { headers: authHeaders(), params: demande ? { demandeId: demande._id } : {} })
      .then((r) => {
        if (!alive) return
        const d = r.data.data
        const lines = d.lines.length ? d.lines.map((l) => ({ ...l, key: l.demandeLineId, include: true, quantity: l.quantity == null ? '' : String(l.quantity).replace('.', ',') })) : [emptyLine()]
        setForm({ lines, note: d.note, notes: d.notes, language: 'fr', subject: SUBJECTS.fr, showQuantities: true, replyBy: '', already: d.already })
        setParties([]); setCreated(null)
      })
      .catch((e) => toast.error(errorMessage(e, 'Chargement impossible.')))
    return () => { alive = false }
  }, [open, demande])

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  // changer de langue : l'objet et la note par défaut suivent, s'ils n'ont pas été modifiés
  const setLanguage = (lang) => setForm((f) => ({
    ...f, language: lang,
    subject: f.subject === SUBJECTS[f.language] ? SUBJECTS[lang] : f.subject,
    note: f.notes && f.note === f.notes[f.language] ? f.notes[lang] : f.note,
  }))
  const setLine = (key, patch) => setForm((f) => ({ ...f, lines: f.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }))
  const addParty = (p) => { if (p && !parties.some((x) => x.id === p.id)) setParties((list) => [...list, p]); setPicker(null) }
  const picked = form?.lines.filter((l) => l.include) || []

  const submit = async () => {
    if (!parties.length) return toast.error('Choisissez au moins un fournisseur.')
    if (!picked.length) return toast.error('Gardez au moins un article.')
    const lines = []
    for (const l of picked) {
      if (!l.title.trim()) return toast.error('Une ligne n\'a pas de désignation.')
      const q = String(l.quantity).trim() === '' ? null : Number(String(l.quantity).replace(',', '.'))
      if (q !== null && (Number.isNaN(q) || q <= 0)) return toast.error(`Quantité invalide : ${l.title}`)
      lines.push({ demandeLineId: l.demandeLineId || null, group: l.group.trim(), title: l.title.trim(), reference: l.reference.trim(), brand: l.brand.trim(), details: l.details.trim(), quantity: q, unit: l.unit.trim() })
    }
    setSending(true)
    try {
      const r = await axios.post(`${API}/quote-requests`, {
        demandeId: demande?._id || null, parties: parties.map((p) => ({ kind: p.kind, id: p.id })), subject: form.subject, language: form.language,
        showQuantities: form.showQuantities, replyBy: form.replyBy || null, note: form.note, lines,
      }, { headers: authHeaders() })
      toast.success(r.data.message)
      setCreated(r.data.data)
      onDone?.()
    } catch (e) {
      toast.error(errorMessage(e, 'Impossible de créer la demande de prix.'))
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[min(64rem,calc(100vw-10rem))] max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Demande de prix fournisseur{demande ? ` — ${demande.number}` : ''}</DialogTitle>
          <DialogDescription>
            Un document par fournisseur, avec son propre numéro. Aucun prix et aucun nom de client ne sont imprimés.
            Vous téléchargez le PDF et l'envoyez vous-même.
          </DialogDescription>
        </DialogHeader>
        {!form ? <p className="text-sm text-muted-foreground">Chargement...</p> : created ? (
          <div className="grid gap-3">
            <p className="text-sm">Téléchargez chaque PDF, envoyez-le, puis cliquez « Marquer envoyée » dans la liste.</p>
            {created.map((c) => (
              <div key={c._id} className="invoice-panel flex items-center gap-3">
                <strong>{c.number}</strong><span>{c.party.name}</span>
                <Button size="sm" className="ms-auto" onClick={() => downloadPdf(`${API}/quote-requests/${c._id}/pdf`, `${c.number} - ${c.party.name}.pdf`)}><Download /> PDF</Button>
              </div>
            ))}
            <DialogFooter><Button onClick={() => onOpenChange(false)}>Fermer</Button></DialogFooter>
          </div>
        ) : (
          <div className="grid gap-4">
            {form.already?.length > 0 && (
              <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                Déjà demandées pour cette demande : {form.already.map((a) => `${a.number} (${a.party.name}, ${QR_STATUS[a.status]?.label.toLowerCase()})`).join(' · ')}
              </p>
            )}
            <div className="grid gap-2">
              <Label>Fournisseurs (un PDF chacun)</Label>
              <div className="flex flex-wrap items-center gap-2">
                {parties.map((p) => (
                  <span key={p.id} className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-sm">
                    {p.name}<button type="button" aria-label={`Retirer ${p.name}`} onClick={() => setParties((l) => l.filter((x) => x.id !== p.id))}><X className="size-3.5" /></button>
                  </span>
                ))}
              </div>
              <div className="max-w-md"><PartyPicker label="Ajouter un fournisseur" value={picker} onChange={addParty} /></div>
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
              <div className="grid gap-1.5">
                <Label htmlFor="qr-subject">Objet</Label>
                <Input id="qr-subject" maxLength={200} value={form.subject} onChange={(e) => set('subject', e.target.value)} placeholder="Ex : Demande de prix – filtres à air" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="qr-reply">Réponse souhaitée avant le</Label>
                <Input id="qr-reply" type="date" min={todayDZ()} value={form.replyBy} onChange={(e) => set('replyBy', e.target.value)} />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span>Langue du PDF :</span>
              {[['fr', 'Français'], ['en', 'English']].map(([k, l]) => <Button key={k} type="button" size="sm" variant={form.language === k ? 'default' : 'outline'} onClick={() => setLanguage(k)}>{l}</Button>)}
              {form.language === 'en' && <span className="text-xs text-muted-foreground">Écrivez les désignations, groupes et détails en anglais : ils sont imprimés tels quels.</span>}
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={form.showQuantities} onCheckedChange={(v) => set('showQuantities', !!v)} />
              Imprimer les quantités (décochez pour laisser la colonne « Qté » vide)
            </label>

            <div className="overflow-x-auto rounded-lg border">
              <table className="demande-lines money-table text-sm">
                <thead><tr><th className="w-8" /><th>Groupe (titre)</th><th>Désignation *</th><th>Référence</th><th>Marque</th><th>Dimensions / détails</th><th>Qté</th><th>Unité</th><th /></tr></thead>
                <tbody>{form.lines.map((l) => (
                  <tr key={l.key} className={l.include ? '' : 'opacity-50'}>
                    <td><Checkbox checked={l.include} onCheckedChange={(v) => setLine(l.key, { include: !!v })} aria-label="Inclure la ligne" /></td>
                    <td><Input className="h-8 min-w-28" maxLength={80} placeholder="ex. Filtres à air" value={l.group} onChange={(e) => setLine(l.key, { group: e.target.value })} /></td>
                    <td><Input className="h-8 min-w-48" maxLength={200} value={l.title} onChange={(e) => setLine(l.key, { title: e.target.value })} /></td>
                    <td><Input className="h-8 min-w-24" maxLength={80} value={l.reference} onChange={(e) => setLine(l.key, { reference: e.target.value })} /></td>
                    <td><Input className="h-8 min-w-24" maxLength={80} value={l.brand} onChange={(e) => setLine(l.key, { brand: e.target.value })} /></td>
                    <td><Input className="h-8 min-w-36" maxLength={300} placeholder="592 x 592 x 48 mm" value={l.details} onChange={(e) => setLine(l.key, { details: e.target.value })} /></td>
                    <td><Input className="h-8 w-20" inputMode="decimal" value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} /></td>
                    <td><Input className="h-8 w-16" maxLength={15} value={l.unit} onChange={(e) => setLine(l.key, { unit: e.target.value })} /></td>
                    <td>{!l.demandeLineId && <Button variant="ghost" size="sm" aria-label="Supprimer la ligne" onClick={() => set('lines', form.lines.filter((x) => x.key !== l.key))}><Trash2 /></Button>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-2">
              <Button variant="outline" size="sm" onClick={() => set('lines', [...form.lines, emptyLine()])}><Plus /> Ajouter un article</Button>
              <span className="text-sm text-muted-foreground">{plural(picked.length)} · le groupe s'imprime comme titre au-dessus de ses lignes</span>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="qr-note">Note imprimée</Label>
              <Textarea id="qr-note" rows={2} maxLength={1000} value={form.note} onChange={(e) => set('note', e.target.value)} />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
              <Button disabled={sending} onClick={submit}><FileQuestion /> {sending ? 'Création...' : `Créer ${parties.length > 1 ? `${parties.length} demandes` : 'la demande'}`}</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

// ---------- bon d'achat d'une demande libre : prix reçus du fournisseur ----------
function FreeOrderForm({ q, onClose, onDone }) {
  const [form, setForm] = useState(null)
  const [sending, setSending] = useState(false)
  useEffect(() => {
    let alive = true
    Promise.all([
      axios.get(`${API}/quote-requests/${q._id}`, { headers: authHeaders() }),
      axios.get(`${API}/settings/company`, { headers: authHeaders() }),
    ]).then(([a, b]) => {
      if (!alive) return
      const s = b.data.data
      setForm({
        lines: a.data.data.lines.map((l) => ({ ...l, include: true, quantity: l.quantity == null ? '' : String(l.quantity).replace('.', ','), price: '' })),
        vat: toInputPercent(s.vatRateBp), deliveryAddress: s.address || '', conditions: '',
      })
    }).catch((e) => toast.error(errorMessage(e, 'Chargement impossible.')))
    return () => { alive = false }
  }, [q._id])
  if (!form) return <p className="text-sm text-muted-foreground">Chargement...</p>
  const setLine = (n, patch) => setForm((f) => ({ ...f, lines: f.lines.map((l) => (l.n === n ? { ...l, ...patch } : l)) }))
  const read = (l) => {
    const quantity = Math.round(Number(String(l.quantity).trim().replace(',', '.')) * 1000) / 1000
    const unitPrice = parseDA(l.price)
    return quantity > 0 && unitPrice > 0 ? { n: l.n, quantity, unitPrice, total: lineTotalOf(unitPrice, quantity) } : null
  }
  const picked = form.lines.filter((l) => l.include)
  const values = picked.map(read)
  const vatRateBp = parsePercent(form.vat || '0')
  const vatOk = Number.isInteger(vatRateBp) && vatRateBp >= 0 && vatRateBp <= 10000
  const ready = picked.length > 0 && values.every(Boolean) && vatOk
  const totals = ready ? computeTotals(values.map((v) => v.total), vatRateBp) : null
  const submit = async () => {
    setSending(true)
    try {
      const r = await axios.post(`${API}/quote-requests/${q._id}/purchase-order`, {
        lines: values.map(({ n, quantity, unitPrice }) => ({ n, quantity, unitPrice })),
        vatRateBp, deliveryAddress: form.deliveryAddress, conditions: form.conditions, expectedTTC: totals.ttc,
      }, { headers: authHeaders() })
      toast.success(r.data.message)
      onDone()
      downloadPdf(`${API}/purchase-orders/${r.data.data._id}/pdf`, `${r.data.data.number}.pdf`)
    } catch (e) {
      toast.error(errorMessage(e, "Impossible de créer le bon d'achat."))
    } finally {
      setSending(false)
    }
  }
  return (
    <div className="grid gap-4">
      <table className="demande-lines money-table text-sm">
        <thead><tr><th className="w-8" /><th>Désignation</th><th>Qté</th><th>Prix unit. HT (DA)</th><th className="text-end">Total HT</th></tr></thead>
        <tbody>{form.lines.map((l) => {
          const v = l.include ? read(l) : null
          return (
            <tr key={l.n} className={l.include ? '' : 'opacity-50'}>
              <td><Checkbox checked={l.include} onCheckedChange={(x) => setLine(l.n, { include: !!x })} aria-label={`Commander ${l.title}`} /></td>
              <td>{l.title}<span className="block text-xs text-muted-foreground">{[l.reference, l.brand, l.details].filter(Boolean).join(' · ')}</span></td>
              <td><span className="flex items-center gap-1"><Input className="h-8 w-20" inputMode="decimal" disabled={!l.include} value={l.quantity} onChange={(e) => setLine(l.n, { quantity: e.target.value })} aria-label={`Quantité ${l.title}`} /> {l.unit}</span></td>
              <td><Input className="h-8 w-32" inputMode="decimal" placeholder="0,00" disabled={!l.include} value={l.price} onChange={(e) => setLine(l.n, { price: e.target.value })} aria-label={`Prix ${l.title}`} /></td>
              <td className="text-end whitespace-nowrap">{v ? formatDA(v.total) : '—'}</td>
            </tr>
          )
        })}</tbody>
      </table>
      <div className="grid gap-3 sm:grid-cols-[8rem_1fr_auto]">
        <Field id="fo-vat" label="TVA (%)" hint="0 : fournisseur étranger."><Input id="fo-vat" inputMode="decimal" value={form.vat} onChange={(e) => setForm((f) => ({ ...f, vat: e.target.value }))} /></Field>
        <Field id="fo-addr" label="Adresse de livraison"><Input id="fo-addr" maxLength={300} value={form.deliveryAddress} onChange={(e) => setForm((f) => ({ ...f, deliveryAddress: e.target.value }))} /></Field>
        <div className="text-sm sm:text-end">{totals ? <>HT {formatDA(totals.ht)} · TVA {formatDA(totals.tva)}<br /><strong>TTC {formatDA(totals.ttc)} DA</strong></> : <span className="text-muted-foreground">Saisissez les quantités et les prix.</span>}</div>
      </div>
      <Field id="fo-cond" label="Conditions (délai, paiement...)"><Textarea id="fo-cond" maxLength={1000} value={form.conditions} onChange={(e) => setForm((f) => ({ ...f, conditions: e.target.value }))} /></Field>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Fermer</Button>
        <Button disabled={!ready || sending} onClick={submit}><FileText /> {sending ? 'Création...' : "Créer le bon d'achat"}</Button>
      </DialogFooter>
    </div>
  )
}

// ---------- actions d'une DDP ----------
function QrActions({ q, onChanged }) {
  const canUpdate = usePermission('purchaseOrders', 'update')
  const canCreate = usePermission('purchaseOrders', 'create')
  const [dialog, setDialog] = useState(null) // 'cancel' | 'answer' | 'order'
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const status = async (s, extra = {}) => {
    setBusy(true)
    try {
      const r = await axios.patch(`${API}/quote-requests/${q._id}/status`, { status: s, ...extra }, { headers: authHeaders() })
      toast.success(r.data.message)
      setDialog(null); setNote('')
      onChanged()
    } catch (e) {
      toast.error(errorMessage(e, 'Opération impossible.'))
    } finally {
      setBusy(false)
    }
  }
  const open = q.status === 'a_envoyer' || q.status === 'envoyee'
  return (
    <>
      <div className="flex flex-wrap justify-end gap-1">
        <Button variant="ghost" size="sm" title="Télécharger le PDF" onClick={() => downloadPdf(`${API}/quote-requests/${q._id}/pdf`, `${q.number} - ${q.party.name}.pdf`)}><Download /></Button>
        {canUpdate && q.status === 'a_envoyer' && <Button variant="outline" size="sm" disabled={busy} onClick={() => status('envoyee')}><Send /> Marquer envoyée</Button>}
        {canUpdate && open && (q.demandeId
          ? <Button variant="outline" size="sm" asChild><Link to={`/demandes/${q.demandeId}`} title="Saisir les prix dans « Consultation fournisseurs », en choisissant « réponse à » cette demande de prix">Saisir les prix</Link></Button>
          : <Button variant="outline" size="sm" onClick={() => setDialog('answer')}>Réponse reçue</Button>)}
        {q.purchaseOrder && <Button variant="ghost" size="sm" asChild><Link to="/bons-achat" title="Voir les bons d'achat"><FileText /> {q.purchaseOrder.number}</Link></Button>}
        {canCreate && !q.demandeId && !q.purchaseOrder && q.status !== 'annulee' && <Button size="sm" onClick={() => setDialog('order')}><FileText /> Créer le bon d'achat</Button>}
        {canUpdate && open && <Button variant="ghost" size="sm" title="Annuler" onClick={() => setDialog('cancel')}><Ban /></Button>}
      </div>
      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className={dialog === 'order' ? 'sm:max-w-3xl max-h-[90vh] overflow-y-auto' : 'sm:max-w-md'}>
          <DialogHeader>
            <DialogTitle>{{ cancel: 'Annuler', order: "Créer le bon d'achat" }[dialog] || 'Réponse reçue'} — {q.number}</DialogTitle>
            <DialogDescription>{q.party.name}{dialog === 'order' && " · saisissez les prix reçus ; décochez ce que vous ne commandez pas."}</DialogDescription>
          </DialogHeader>
          {dialog === 'cancel' && <ReasonForm title={`${q.number} — ${q.party.name}`} action="Annuler la demande" onCancel={() => setDialog(null)}
            onSubmit={async (reason) => {
              try {
                const r = await axios.patch(`${API}/quote-requests/${q._id}/cancel`, { reason }, { headers: authHeaders() })
                toast.success(r.data.message); setDialog(null); onChanged()
              } catch (e) { toast.error(errorMessage(e, 'Annulation impossible.')) }
            }} />}
          {dialog === 'order' && <FreeOrderForm q={q} onClose={() => setDialog(null)} onDone={() => { setDialog(null); onChanged() }} />}
          {dialog === 'answer' && (
            <div className="grid gap-3">
              <Textarea rows={3} maxLength={300} placeholder="Ex : offre reçue par email le 30/12, 12 500 DA HT le lot, livraison 2 semaines" value={note} onChange={(e) => setNote(e.target.value)} />
              <DialogFooter>
                <Button variant="outline" onClick={() => setDialog(null)}>Fermer</Button>
                <Button disabled={busy} onClick={() => status('repondue', { note })}>Enregistrer</Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

const QrStateCell = ({ q }) => (
  <td>
    <QrBadge status={q.status} />
    {q.status === 'envoyee' && q.sentAt && <span className="block text-xs text-muted-foreground">le {formatDate(q.sentAt)}</span>}
    {q.status === 'envoyee' && q.replyBy && q.replyBy < todayDZ() && <span className="block text-xs text-destructive">réponse attendue le {frDay(q.replyBy)} : relancez</span>}
    {q.answerNote && <span className="block text-xs text-muted-foreground">{q.answerNote}</span>}
    {q.cancelReason && <span className="block text-xs text-muted-foreground">{q.cancelReason}</span>}
  </td>
)

// ---------- carte sur la fiche d'une demande ----------
export function QuoteRequestsCard({ demande }) {
  const canCreate = usePermission('purchaseOrders', 'create')
  const [rows, setRows] = useState(null)
  const [open, setOpen] = useState(false)
  const load = useCallback(() => {
    axios.get(`${API}/quote-requests`, { headers: authHeaders(), params: { demandeId: demande._id } })
      .then((r) => setRows(r.data.data)).catch(() => setRows([]))
  }, [demande._id])
  useEffect(load, [load])
  return (
    <section className="demande-card">
      <div className="flex items-center justify-between gap-2">
        <h2 className="demande-card__title">Demandes de prix fournisseurs</h2>
        {canCreate && <Button size="sm" variant="outline" onClick={() => setOpen(true)}><FileQuestion /> Demander les prix</Button>}
      </div>
      {!rows ? <p className="text-sm text-muted-foreground">Chargement...</p> : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune. Envoyez les articles de cette demande à vos fournisseurs pour obtenir leurs prix, puis saisissez leurs réponses dans « Consultation fournisseurs ».</p>
      ) : (
        <table className="demande-lines money-table">
          <thead><tr><th>N°</th><th>Fournisseur</th><th>Date</th><th>Articles</th><th>État</th><th /></tr></thead>
          <tbody>{rows.map((q) => (
            <tr key={q._id}>
              <td className="font-medium whitespace-nowrap">{q.number}<LangTag q={q} /></td>
              <td>{q.party.name}</td>
              <td className="whitespace-nowrap">{formatDate(q.issuedAt)}</td>
              <td>{q.count}</td>
              <QrStateCell q={q} />
              <td><QrActions q={q} onChanged={load} /></td>
            </tr>
          ))}</tbody>
        </table>
      )}
      <QuoteRequestDialog open={open} onOpenChange={setOpen} demande={demande} onDone={load} />
    </section>
  )
}

// ---------- page « Demandes de prix » ----------
const FILTERS = { ouvertes: 'En cours', repondue: 'Réponse reçue', annulee: 'Annulées', all: 'Toutes' }
export default function QuoteRequestsPage() {
  const canCreate = usePermission('purchaseOrders', 'create')
  const [status, setStatus] = useState('ouvertes')
  const [search, setSearch] = useState('')
  const [rows, setRows] = useState(null)
  const [open, setOpen] = useState(false)
  const load = useCallback(() => {
    axios.get(`${API}/quote-requests`, { headers: authHeaders(), params: { status, search: search.trim() || undefined } })
      .then((r) => setRows(r.data.data)).catch((e) => toast.error(errorMessage(e, 'Chargement impossible.')))
  }, [status, search])
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [load])
  return (
    <>
      <Header />
      <Main>
        <div className="produits__top">
          <div>
            <h1 className="produits__title">Demandes de prix fournisseurs</h1>
            <p className="produits__subtitle">Demandes de prix envoyées à nos fournisseurs, depuis une demande client ou libres (stock, besoin interne).</p>
          </div>
          {canCreate && <Button onClick={() => setOpen(true)}><Plus /> Nouvelle demande de prix</Button>}
        </div>
        <div className="invoice-filters mb-4">
          {Object.entries(FILTERS).map(([k, l]) => <Button key={k} size="sm" variant={status === k ? 'default' : 'outline'} onClick={() => setStatus(k)}>{l}</Button>)}
          <Input className="ms-auto w-64" placeholder="N°, fournisseur, article..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <section className="overflow-x-auto rounded-lg border bg-card">
          <table className="demande-lines money-table">
            <thead><tr><th className="ps-3">N°</th><th>Date</th><th>Fournisseur</th><th>Objet</th><th>Demande</th><th>Articles</th><th>État</th><th className="pe-3" /></tr></thead>
            <tbody>
              {!rows ? <tr><td colSpan={8} className="p-3 text-sm text-muted-foreground">Chargement...</td></tr>
                : rows.length === 0 ? <tr><td colSpan={8} className="p-3 text-sm text-muted-foreground">Aucune demande de prix.</td></tr>
                : rows.map((q) => (
                  <tr key={q._id}>
                    <td className="ps-3 font-medium whitespace-nowrap">{q.number}<LangTag q={q} /></td>
                    <td className="whitespace-nowrap">{formatDate(q.issuedAt)}</td>
                    <td>{q.party.name}</td>
                    <td>{q.subject}</td>
                    <td>{q.demandeId ? <Link className="underline" to={`/demandes/${q.demandeId}`}>{q.demandeNumber}</Link> : <span className="text-muted-foreground">libre</span>}</td>
                    <td>{q.count}</td>
                    <QrStateCell q={q} />
                    <td className="pe-3"><QrActions q={q} onChanged={load} /></td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
        <QuoteRequestDialog open={open} onOpenChange={setOpen} onDone={load} />
      </Main>
    </>
  )
}
