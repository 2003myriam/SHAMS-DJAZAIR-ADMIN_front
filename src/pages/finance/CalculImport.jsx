// Calcul du coût de revient d'un achat en devise.
//   /calcul-import          : liste des calculs enregistrés
//   /calcul-import/nouveau  : nouveau calcul ;  /calcul-import/:id : calcul enregistré (modifiable)
//   /calcul-import/nouveau?demande=<id> : lancé depuis une demande (articles repris) ; le coût de revient en DA
//   de chaque article devient l'offre du fournisseur sur la ligne de la demande (la marge s'ajoute dans le chiffrage).
// prix fournisseur (devise) × quantité + transport + TVA étrangère + frais libres, × taux de change saisi pour cet achat
// = coût réel en DA, réparti sur les articles (valeur, quantité ou poids). Même calcul que le serveur (purchaseMath).
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'sonner'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { usePermission } from '@/hooks/usePermission'
import { formatDA, parseDA, parsePercent, toInputDA, toInputPercent } from '@/lib/money'
import { computeLandedCost, formatRateMicro, parseQuantity, parseRate } from '@/lib/purchaseMath'
import { API, authHeaders, formatDate } from '../demandes/pipeline'
import { useDebounced } from '../demandes/useDebounced'
import { todayDZ } from '../factures/invoiceLabels'
import { ALLOCATION_METHODS } from './financeLabels'
import { Field, PartyPicker, SelectField, errorMessage } from './common'
import '../products/Produits.css'
import '../demandes/Demandes.css'
import '../factures/Factures.css'

// ------------------------------------------------------------
// Liste
// ------------------------------------------------------------
export function CalculImportList() {
  const canCreate = usePermission('importCosts', 'create')
  const [search, setSearch] = useState('')
  const debounced = useDebounced(search, 300)
  const [rows, setRows] = useState(null)
  useEffect(() => {
    axios.get(`${API}/import-costs`, { headers: authHeaders(), params: debounced.trim() ? { search: debounced.trim() } : {} })
      .then((res) => setRows(res.data.data))
      .catch((error) => toast.error(errorMessage(error, 'Impossible de charger les calculs.')))
  }, [debounced])
  const navigate = useNavigate()
  return (
    <>
      <Header />
      <Main>
        <div className="produits__top">
          <div>
            <h1 className="produits__title">Calcul de coût d'import</h1>
            <p className="produits__subtitle">Prix en devise + transport + TVA étrangère + frais, au taux de change de l'achat : le coût réel en DA de chaque article.</p>
          </div>
          {canCreate && <Button asChild><Link to="/calcul-import/nouveau"><Plus /> Nouveau calcul</Link></Button>}
        </div>
        <div className="invoice-filters mb-4">
          <Input className="max-w-xs" placeholder="N°, nom, fournisseur, article..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {!rows ? <p className="text-sm text-muted-foreground">Chargement...</p> : rows.length === 0 ? <p className="produits__empty">Aucun calcul.</p> : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="demande-lines money-table">
              <thead><tr><th className="ps-3">N°</th><th>Nom</th><th>Fournisseur</th><th>Date</th><th>Devise</th><th className="text-end">Taux</th><th className="text-end pe-3">Coût total (DA)</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r._id} className="invoice-row" onClick={() => navigate(`/calcul-import/${r._id}`)}>
                    <td className="ps-3 font-medium whitespace-nowrap">{r.number}</td>
                    <td>{r.title}<span className="block text-xs text-muted-foreground">{r.lineCount} article(s)</span></td>
                    <td>{r.party?.name || '—'}</td>
                    <td className="whitespace-nowrap">{formatDate(r.date)}</td>
                    <td>{r.currency}</td>
                    <td className="text-end whitespace-nowrap">{formatRateMicro(r.rateMicro)}</td>
                    <td className="pe-3 text-end whitespace-nowrap font-medium">{formatDA(r.result.totalDA)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Main>
    </>
  )
}

// ------------------------------------------------------------
// Éditeur
// ------------------------------------------------------------
const emptyLine = () => ({ designation: '', reference: '', quantity: '1', unitPrice: '', unitWeight: '', transport: '', markup: '', demandeLineId: null })
const blank = () => ({
  title: '', party: null, date: todayDZ(), currency: 'EUR', rate: '', vat: '20', method: 'valeur', shippingMode: 'general',
  transport: '', transportInDZD: false, markupAll: true, markup: '', lines: [emptyLine()], note: '',
})
const fromDoc = (d) => ({
  title: d.title, party: d.party ? { kind: d.party.kind, id: d.party.id, name: d.party.name } : null,
  date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers' }).format(new Date(d.date)),
  currency: d.currency, rate: formatRateMicro(d.rateMicro), vat: toInputPercent(d.vatBp), method: d.method, shippingMode: d.shippingMode || 'general',
  transport: d.transport.amount ? toInputDA(d.transport.amount) : '', transportInDZD: d.transport.inDZD,
  markupAll: d.markupAll ?? true, markup: d.markupBp ? toInputPercent(d.markupBp) : '',
  lines: d.lines.map((l) => ({ designation: l.designation, reference: l.reference || '', quantity: String(l.quantity).replace('.', ','), unitPrice: toInputDA(l.unitPrice), unitWeight: l.unitWeight == null ? '' : String(l.unitWeight).replace('.', ','), transport: l.transport ? toInputDA(l.transport) : '', markup: l.markupBp ? toInputPercent(l.markupBp) : '', demandeLineId: l.demandeLineId || null })),
  note: d.note || '',
  demande: d.demandeId ? { _id: d.demandeId._id || d.demandeId, number: d.demandeId.number || '' } : null,
})

// lecture du formulaire -> { error } ou { input } (montants en centimes, taux × 1 000 000)
const readForm = (f) => {
  const rateMicro = parseRate(f.rate)
  if (rateMicro === null) return { error: 'Indiquez le taux de change.' }
  if (Number.isNaN(rateMicro) || rateMicro <= 0) return { error: 'Taux de change invalide (6 décimales au plus).' }
  const vatBp = parsePercent(f.vat || '0')
  if (Number.isNaN(vatBp) || vatBp < 0 || vatBp > 10000) return { error: 'TVA du fournisseur invalide.' }
  const perLine = f.shippingMode === 'ligne'
  const transport = perLine ? 0 : parseDA(f.transport) ?? 0
  if (Number.isNaN(transport)) return { error: 'Livraison invalide.' }
  const markupAll = parsePercent(f.markup) ?? 0
  if (f.markupAll && (Number.isNaN(markupAll) || markupAll < -9999 || markupAll > 100000)) return { error: 'Majoration invalide.' }
  const lines = []
  for (const [i, l] of f.lines.entries()) {
    if (!l.designation.trim()) return { error: `Désignation manquante (article ${i + 1}).` }
    const quantity = parseQuantity(l.quantity)
    if (!quantity || Number.isNaN(quantity)) return { error: `Quantité invalide (article ${i + 1}).` }
    const unitPrice = parseDA(l.unitPrice)
    if (unitPrice === null || Number.isNaN(unitPrice)) return { error: `Prix invalide (article ${i + 1}).` }
    const unitWeight = parseQuantity(l.unitWeight)
    if (Number.isNaN(unitWeight)) return { error: `Poids invalide (article ${i + 1}).` }
    if (!perLine && f.method === 'poids' && !unitWeight) return { error: `Indiquez le poids de l'article ${i + 1}.` }
    const lineTransport = perLine ? parseDA(l.transport) ?? 0 : 0
    if (Number.isNaN(lineTransport)) return { error: `Livraison invalide (article ${i + 1}).` }
    const markupBp = f.markupAll ? markupAll : parsePercent(l.markup) ?? 0
    if (Number.isNaN(markupBp) || markupBp < -9999 || markupBp > 100000) return { error: `Majoration invalide (article ${i + 1}).` }
    lines.push({ designation: l.designation.trim(), reference: l.reference.trim(), quantity, unitPrice, unitWeight, transport: lineTransport, markupBp, demandeLineId: l.demandeLineId || null })
  }
  if (!lines.length) return { error: 'Ajoutez au moins un article.' }
  if (!perLine && transport > 0 && f.method === 'valeur' && lines.every((l) => l.unitPrice === 0)) return { error: 'Répartition à la valeur impossible : tous les prix sont nuls.' }
  return { input: { rateMicro, vatBp, method: f.method, shippingMode: f.shippingMode, markupAll: f.markupAll, markupBp: f.markupAll ? markupAll : 0, transport: { amount: transport, inDZD: f.transportInDZD }, lines } }
}

export function CalculImportEditor() {
  const { id } = useParams()
  const isNew = !id || id === 'nouveau'
  const navigate = useNavigate()
  const canSave = usePermission('importCosts', isNew ? 'create' : 'update')
  const canDelete = usePermission('importCosts', 'delete')
  const [form, setForm] = useState(isNew ? blank() : null)
  const [doc, setDoc] = useState(null)
  const [sending, setSending] = useState(false)
  const [params] = useSearchParams()
  const fromDemande = isNew ? params.get('demande') : null

  // lancé depuis une demande : on reprend ses articles (prix en devise à saisir)
  useEffect(() => {
    if (!fromDemande) return
    axios.get(`${API}/demandes/${fromDemande}`, { headers: authHeaders() })
      .then((res) => {
        const d = res.data.data
        setForm((f) => ({
          ...f,
          title: f.title || `Demande ${d.number}`,
          demande: { _id: d._id, number: d.number },
          lines: d.products.length
            ? d.products.map((p) => ({ ...emptyLine(), designation: p.productTitle, reference: p.productReference === '-' ? '' : p.productReference, quantity: String(p.quantity).replace('.', ','), demandeLineId: p._id }))
            : f.lines,
        }))
      })
      .catch((error) => toast.error(errorMessage(error, 'Demande introuvable.')))
  }, [fromDemande])

  useEffect(() => {
    if (isNew) return
    axios.get(`${API}/import-costs/${id}`, { headers: authHeaders() })
      .then((res) => { setDoc(res.data.data); setForm(fromDoc(res.data.data)) })
      .catch((error) => toast.error(errorMessage(error, 'Calcul introuvable.')))
  }, [id, isNew])

  const read = useMemo(() => (form ? readForm(form) : null), [form])
  const result = useMemo(() => (read?.input ? computeLandedCost(read.input) : null), [read])

  if (!form) return (<><Header /><Main><p className="text-sm text-muted-foreground">Chargement...</p></Main></>)
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }))
  const setLine = (i, k) => (e) => setForm((f) => ({ ...f, lines: f.lines.map((l, j) => (j === i ? { ...l, [k]: e.target.value } : l)) }))
  const perLine = form.shippingMode === 'ligne'
  const showWeight = !perLine && form.method === 'poids'
  const legacy = doc && (doc.fees?.length > 0 || doc.vatOnTransport)
  const cur = (form.currency || 'devise').toUpperCase()

  const save = async () => {
    if (form.title.trim().length < 2) return toast.error('Donnez un nom à ce calcul.')
    if (!/^[A-Za-z]{3}$/.test(form.currency)) return toast.error('Devise : 3 lettres (EUR, USD, CNY...).')
    if (read.error) return toast.error(read.error)
    if (form.demande && !form.party) return toast.error('Choisissez le fournisseur : ses prix seront proposés sur la demande.')
    setSending(true)
    const body = {
      title: form.title, party: form.party ? { kind: form.party.kind, id: form.party.id } : null, date: form.date,
      currency: form.currency, ...read.input, note: form.note, expectedTotalDA: result.totalDA,
      ...(form.demande ? { demandeId: form.demande._id } : {}),
    }
    try {
      const res = isNew
        ? await axios.post(`${API}/import-costs`, body, { headers: authHeaders() })
        : await axios.put(`${API}/import-costs/${id}`, body, { headers: authHeaders() })
      toast.success(res.data.message)
      if (isNew) navigate(`/calcul-import/${res.data.data._id}`, { replace: true })
      else { setDoc((d) => ({ ...res.data.data, createdBy: d?.createdBy, demandeId: d?.demandeId })) }
    } catch (error) {
      toast.error(errorMessage(error, "Impossible d'enregistrer le calcul."))
    } finally {
      setSending(false)
    }
  }
  const remove = async () => {
    if (!window.confirm(`Supprimer le calcul ${doc.number} ?`)) return
    try {
      const res = await axios.delete(`${API}/import-costs/${id}`, { headers: authHeaders() })
      toast.success(res.data.message)
      navigate('/calcul-import')
    } catch (error) {
      toast.error(errorMessage(error, 'Suppression impossible.'))
    }
  }

  return (
    <>
      <Header />
      <Main>
        <div className="produits__top">
          <div>
            <Button asChild variant="ghost" size="sm" className="mb-1 -ms-2"><Link to="/calcul-import"><ArrowLeft /> Calculs</Link></Button>
            <h1 className="produits__title">{isNew ? 'Nouveau calcul de coût d\'import' : `${doc.number} — ${doc.title}`}</h1>
            {!isNew && <p className="produits__subtitle">Créé par {doc.createdBy?.firstName} {doc.createdBy?.lastName}, modifié le {formatDate(doc.updatedAt)}</p>}
          </div>
          <div className="flex gap-2">
            {form.demande && !isNew && <Button asChild variant="outline"><Link to={`/demandes/${form.demande._id}`}>Retour à la demande</Link></Button>}
            {!isNew && canDelete && <Button variant="outline" onClick={remove}><Trash2 /> Supprimer</Button>}
            {canSave && <Button onClick={save} disabled={sending}>{sending ? 'Enregistrement...' : 'Enregistrer'}</Button>}
          </div>
        </div>

        {form.demande && (
          <div className="mb-4 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-100">
            Relié à la demande <Link className="font-medium underline" to={`/demandes/${form.demande._id}`}>{form.demande.number || 'ouvrir'}</Link> :
            à l'enregistrement, le coût de revient en DA de chaque article devient l'offre de ce fournisseur sur la demande.
            La majoration de ce calcul reste une indication : elle n'est pas reportée sur la demande.
          </div>
        )}
        {legacy && (
          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
            Calcul créé avec l'ancienne formule{doc.fees?.length ? ` (frais : ${doc.fees.map((x) => `${x.label} ${formatDA(x.amount)}${x.inDZD ? ' DA' : ` ${doc.currency}`}`).join(', ')})` : ''}{doc.vatOnTransport ? ', TVA aussi sur le transport' : ''} —
            coût de revient enregistré : <strong>{formatDA(doc.result?.totalDA ?? 0)} DA</strong>. Si vous l'enregistrez, il sera recalculé avec la nouvelle formule (sans ces frais).
          </div>
        )}
        <div className="grid gap-4 rounded-lg border bg-card p-4 md:grid-cols-3">
          <Field id="ic-title" label="Nom du calcul"><Input id="ic-title" maxLength={150} value={form.title} onChange={(e) => set('title')(e.target.value)} placeholder="Ex : commande KUKA mars" /></Field>
          <PartyPicker value={form.party} onChange={set('party')} label={form.demande ? 'Fournisseur' : 'Fournisseur (facultatif)'} />
          <Field id="ic-date" label="Date de l'achat"><Input id="ic-date" type="date" value={form.date} onChange={(e) => set('date')(e.target.value)} /></Field>
          <Field id="ic-cur" label="Devise"><Input id="ic-cur" maxLength={3} value={form.currency} onChange={(e) => set('currency')(e.target.value.toUpperCase())} /></Field>
          <Field id="ic-rate" label={`Taux de change (DA pour 1 ${cur})`} hint="Le taux réellement appliqué pour cet achat (6 décimales au plus).">
            <Input id="ic-rate" inputMode="decimal" value={form.rate} onChange={(e) => set('rate')(e.target.value)} placeholder="145,3726" />
          </Field>
          <Field id="ic-vat" label="TVA du fournisseur étranger (%)" hint="Sur l'article seulement. 0 si facture hors taxe.">
            <Input id="ic-vat" inputMode="decimal" value={form.vat} onChange={(e) => set('vat')(e.target.value)} />
          </Field>
          <div className="grid content-end gap-2 pb-2 text-sm">
            <div className="flex items-center gap-2">
              <Switch id="ic-ship-line" checked={perLine} onCheckedChange={(v) => set('shippingMode')(v ? 'ligne' : 'general')} />
              <Label htmlFor="ic-ship-line">Livraison propre à chaque produit</Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch id="ic-markup-all" checked={form.markupAll} onCheckedChange={set('markupAll')} />
              <Label htmlFor="ic-markup-all">Même majoration pour tous les produits</Label>
            </div>
          </div>
          {perLine ? (
            <Field id="ic-ship-cur" label="Livraison des produits saisie en">
              <div><CurrencyToggle inDZD={form.transportInDZD} cur={cur} onChange={set('transportInDZD')} /></div>
            </Field>
          ) : (
            <>
              <Field id="ic-transport" label="Livraison générale">
                <div className="flex items-center gap-2">
                  <Input id="ic-transport" inputMode="decimal" value={form.transport} onChange={(e) => set('transport')(e.target.value)} placeholder="0,00" />
                  <CurrencyToggle inDZD={form.transportInDZD} cur={cur} onChange={set('transportInDZD')} />
                </div>
              </Field>
              <SelectField id="ic-method" label="Répartir la livraison" value={form.method} onChange={set('method')} options={ALLOCATION_METHODS} />
            </>
          )}
          {form.markupAll && (
            <Field id="ic-markup" label="Majoration (%)" hint="Ex : 25 → coût × 1,25.">
              <Input id="ic-markup" inputMode="decimal" value={form.markup} onChange={(e) => set('markup')(e.target.value)} placeholder="0" />
            </Field>
          )}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Prix produit HT = ((prix article × (1 + TVA)) + livraison) × taux de change × (1 + majoration).</p>

        <section className="mt-4 overflow-x-auto rounded-lg border bg-card">
          <table className="demande-lines money-table">
            <thead>
              <tr>
                <th className="ps-3">Désignation</th><th>Réf.</th><th className="text-end">Qté</th><th className="text-end">Prix unitaire ({cur})</th>
                {showWeight && <th className="text-end">Poids unit. (kg)</th>}
                {perLine && <th className="text-end">Livraison ligne ({form.transportInDZD ? 'DA' : cur})</th>}
                {!form.markupAll && <th className="text-end">Majoration (%)</th>}
                <th className="text-end">Prix × qté ({cur})</th><th className="text-end">TVA ({cur})</th><th className="text-end">Livraison ({form.transportInDZD ? 'DA' : cur})</th>
                <th className="text-end">Total {cur}</th><th className="text-end">Coût total (DA)</th><th className="text-end">Coût unitaire (DA)</th>
                <th className="text-end">Prix unit. HT (DA)</th><th className="text-end pe-3">Total HT (DA)</th><th />
              </tr>
            </thead>
            <tbody>
              {form.lines.map((l, i) => {
                const r = result?.lines[i]
                return (
                  <tr key={i}>
                    <td className="ps-3"><Input className="h-8 min-w-48" value={l.designation} maxLength={300} onChange={setLine(i, 'designation')} /></td>
                    <td><Input className="h-8 w-24" value={l.reference} maxLength={100} onChange={setLine(i, 'reference')} /></td>
                    <td><Input className="h-8 w-20 text-end" inputMode="decimal" value={l.quantity} onChange={setLine(i, 'quantity')} /></td>
                    <td><Input className="h-8 w-28 text-end" inputMode="decimal" value={l.unitPrice} onChange={setLine(i, 'unitPrice')} /></td>
                    {showWeight && <td><Input className="h-8 w-24 text-end" inputMode="decimal" value={l.unitWeight} onChange={setLine(i, 'unitWeight')} /></td>}
                    {perLine && <td><Input className="h-8 w-28 text-end" inputMode="decimal" value={l.transport} placeholder="0,00" onChange={setLine(i, 'transport')} /></td>}
                    {!form.markupAll && <td><Input className="h-8 w-20 text-end" inputMode="decimal" value={l.markup} placeholder="0" onChange={setLine(i, 'markup')} /></td>}
                    <td className="text-end whitespace-nowrap">{r ? formatDA(r.foreignTotal) : '—'}</td>
                    <td className="text-end whitespace-nowrap">{r ? formatDA(r.vatForeign) : '—'}</td>
                    <td className="text-end whitespace-nowrap">{r ? formatDA(form.transportInDZD ? r.shipDA : r.shipForeign) : '—'}</td>
                    <td className="text-end whitespace-nowrap font-medium">{r ? formatDA(r.totalForeign) : '—'}</td>
                    <td className="text-end whitespace-nowrap font-medium">{r ? formatDA(r.landedDA) : '—'}</td>
                    <td className="text-end whitespace-nowrap font-medium">{r ? formatDA(r.unitLandedDA) : '—'}</td>
                    <td className="text-end whitespace-nowrap font-semibold">{r ? formatDA(r.unitPriceDA) : '—'}</td>
                    <td className="pe-3 text-end whitespace-nowrap font-semibold">{r ? formatDA(r.saleDA) : '—'}</td>
                    <td>{form.lines.length > 1 && <Button variant="ghost" size="icon" title="Retirer" onClick={() => setForm((f) => ({ ...f, lines: f.lines.filter((_, j) => j !== i) }))}><Trash2 /></Button>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <div className="p-3">
            <Button variant="outline" size="sm" onClick={() => setForm((f) => ({ ...f, lines: [...f.lines, emptyLine()] }))}><Plus /> Ajouter un article</Button>
          </div>
        </section>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Field id="ic-note" label="Note (facultatif)"><Input id="ic-note" maxLength={500} value={form.note} onChange={(e) => set('note')(e.target.value)} /></Field>
          <div className="rounded-lg border bg-card p-4">
            {!result ? <p className="text-sm text-muted-foreground">{read?.error}</p> : (
              <dl className="pricing-summary__totals invoice-totals">
                <dt>Marchandises</dt><dd>{formatDA(result.goodsForeign)} {cur}</dd>
                <dt>TVA du fournisseur</dt><dd>{formatDA(result.vatForeign)} {cur}</dd>
                {form.transportInDZD
                  ? <><dt className="is-strong">Total {cur}</dt><dd className="is-strong">{formatDA(result.totalForeign)} {cur}</dd><dt>Livraison</dt><dd>{formatDA(result.shipDA)} DA</dd></>
                  : <><dt>Livraison</dt><dd>{formatDA(result.shipForeign)} {cur}</dd><dt className="is-strong">Total {cur}</dt><dd className="is-strong">{formatDA(result.totalForeign)} {cur}</dd></>}
                <dt className="is-strong">Coût de revient total</dt><dd className="is-strong">{formatDA(result.totalDA)} DA</dd>
                <dt>Majoration</dt><dd>{formatDA(result.saleDA - result.totalDA)} DA</dd>
                <dt className="is-strong">Prix de vente total HT</dt><dd className="is-strong">{formatDA(result.saleDA)} DA</dd>
              </dl>
            )}
            <p className="mt-2 text-xs text-muted-foreground">Le total en devise de chaque article est converti une seule fois, arrondi au centime. La livraison générale est répartie au centime près : la somme des articles = le total.</p>
          </div>
        </div>
      </Main>
    </>
  )
}

function CurrencyToggle({ inDZD, cur, onChange }) {
  return (
    <div className="inline-flex shrink-0 overflow-hidden rounded-md border text-xs">
      <button type="button" className={`px-2 py-1.5 ${!inDZD ? 'bg-primary text-primary-foreground' : ''}`} onClick={() => onChange(false)}>{cur}</button>
      <button type="button" className={`px-2 py-1.5 ${inDZD ? 'bg-primary text-primary-foreground' : ''}`} onClick={() => onChange(true)}>DA</button>
    </div>
  )
}
