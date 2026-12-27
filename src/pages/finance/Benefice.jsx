// Bénéfice (/benefice) — admin et comptable seulement. Bloc F.
// Bénéfice de chaque vente sur le montant facturé (HT net de remise, et TTC), sans les salaires.
// Coût d'une vente : factures fournisseurs reliées aux bons d'achat (réel) ; sinon prix du bon d'achat
// ou du chiffrage (« estimé ») ; + frais de mission des interventions ; + dépenses reliées à la main.
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'sonner'
import { AlertTriangle, Link2, Unlink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { usePermission } from '@/hooks/usePermission'
import { formatDA } from '@/lib/money'
import { todayDZ } from '../factures/invoiceLabels'
import { API, authHeaders, formatDate } from '../demandes/pipeline'
import { errorMessage } from './common'
import '../products/Produits.css'
import '../demandes/Demandes.css'
import '../factures/Factures.css'

const pct = (bp) => (bp === null || bp === undefined ? '—' : `${String(Number((bp / 100).toFixed(1))).replace('.', ',')} %`)
const tone = (v) => (v < 0 ? 'text-destructive' : 'text-emerald-700 dark:text-emerald-400')
const COST_TYPES = {
  achat: 'Achat (facture fournisseur)', achat_estime: 'Achat (bon d\'achat)', chiffrage: 'Achat (chiffrage)',
  mission: 'Frais de mission', depense: 'Dépense reliée', facture_fournisseur: 'Facture fournisseur reliée',
}

// périodes rapides (heure d'Alger)
const periods = () => {
  const t = todayDZ(), y = t.slice(0, 4), m = Number(t.slice(5, 7))
  const pm = m === 1 ? `${Number(y) - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
  const last = (ym) => { const [a, b] = ym.split('-').map(Number); return `${ym}-${String(new Date(Date.UTC(a, b, 0)).getUTCDate()).padStart(2, '0')}` }
  return {
    month: { label: 'Ce mois', from: `${t.slice(0, 7)}-01`, to: t },
    prev: { label: 'Mois précédent', from: `${pm}-01`, to: last(pm) },
    year: { label: 'Cette année', from: `${y}-01-01`, to: t },
    all: { label: 'Tout', from: '', to: '' },
  }
}

function Benefice() {
  const P = periods()
  const [period, setPeriod] = useState('year')
  const [range, setRange] = useState({ from: P.year.from, to: P.year.to })
  const [search, setSearch] = useState('')
  const [data, setData] = useState(null)
  const [open, setOpen] = useState(null)
  const canOpenDemande = usePermission('devis', 'update')
  const canOpenIntervention = usePermission('interventions', 'read')

  const load = useCallback(() => {
    const q = new URLSearchParams()
    if (range.from) q.set('from', range.from)
    if (range.to) q.set('to', range.to)
    if (search.trim()) q.set('search', search.trim())
    axios.get(`${API}/profit?${q}`, { headers: authHeaders() })
      .then((res) => setData(res.data))
      .catch((error) => toast.error(errorMessage(error, 'Impossible de calculer le bénéfice.')))
  }, [range, search])
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [load])

  const pick = (key) => { setPeriod(key); if (key !== 'custom') setRange({ from: P[key].from, to: P[key].to }) }
  const t = data?.totals

  return (
    <>
      <Header />
      <Main>
        <div className="produits__top">
          <div>
            <h1 className="produits__title">Bénéfice</h1>
            <p className="produits__subtitle">
              Bénéfice de chaque vente sur le montant facturé, sans les salaires. Une vente compte dans la période de sa première facture ; les factures annulées par un avoir ne comptent pas.
            </p>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-2">
          {Object.entries(P).map(([k, v]) => (
            <Button key={k} size="sm" variant={period === k ? 'default' : 'outline'} onClick={() => pick(k)}>{v.label}</Button>
          ))}
          <span className="flex items-center gap-1 text-sm">
            du <Input type="date" aria-label="Du" className="w-40" value={range.from} max={todayDZ()} onChange={(e) => { setPeriod('custom'); setRange((r) => ({ ...r, from: e.target.value })) }} />
            au <Input type="date" aria-label="Au" className="w-40" value={range.to} onChange={(e) => { setPeriod('custom'); setRange((r) => ({ ...r, to: e.target.value })) }} />
          </span>
          <Input className="w-64" placeholder="N° de demande, d'intervention, de facture, client" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Rechercher" />
        </div>

        {t && (
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="demande-card"><p className="text-sm text-muted-foreground">Chiffre d'affaires HT</p><p className="text-xl font-semibold">{formatDA(t.revenueHt)} DA</p><p className="text-xs text-muted-foreground">TTC : {formatDA(t.revenueTtc)} DA · {t.count} vente(s)</p></div>
            <div className="demande-card"><p className="text-sm text-muted-foreground">Coûts HT</p><p className="text-xl font-semibold">{formatDA(t.costHt)} DA</p><p className="text-xs text-muted-foreground">Achats {formatDA(t.purchaseHt)} · Mission {formatDA(t.missionHt)} · Autres {formatDA(t.otherHt)}</p></div>
            <div className="demande-card"><p className="text-sm text-muted-foreground">Bénéfice HT</p><p className={`text-xl font-semibold ${tone(t.marginHt)}`}>{formatDA(t.marginHt)} DA</p><p className="text-xs text-muted-foreground">TTC : {formatDA(t.marginTtc)} DA</p></div>
            <div className="demande-card"><p className="text-sm text-muted-foreground">Marge sur le CA HT</p><p className={`text-xl font-semibold ${tone(t.marginHt)}`}>{pct(t.marginBp)}</p>
              {t.estimated > 0 && <p className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400"><AlertTriangle className="size-3.5" /> {t.estimated} vente(s) au coût en partie estimé</p>}
            </div>
          </div>
        )}

        {!data ? <p className="text-sm text-muted-foreground">Calcul...</p> : data.data.length === 0 ? (
          <p className="produits__empty">Aucune vente facturée sur cette période.</p>
        ) : (
          <div className="demande-card overflow-x-auto">
            <table className="demande-lines money-table">
              <thead>
                <tr>
                  <th>Vente</th><th>Factures</th><th className="text-end">CA HT</th><th className="text-end">Achats</th><th className="text-end">Mission</th>
                  <th className="text-end">Autres</th><th className="text-end">Coût HT</th><th className="text-end">Bénéfice HT</th><th className="text-end">Marge</th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((r) => (
                  <tr key={r.key} className="cursor-pointer hover:bg-muted/50" onClick={() => setOpen(r)}>
                    <td className="whitespace-nowrap">
                      <span className="font-medium">{r.number}</span>
                      {r.kind === 'intervention' && <span className="ms-1 text-xs text-muted-foreground">(intervention)</span>}
                      <span className="block text-xs text-muted-foreground">{r.clientName} · {formatDate(r.firstInvoiceAt)}</span>
                    </td>
                    <td className="text-xs">{r.invoices.join(', ')}</td>
                    <td className="text-end whitespace-nowrap">{formatDA(r.revenueHt)}</td>
                    <td className="text-end whitespace-nowrap">{formatDA(r.purchaseHt)}{r.estimated && <span className="ms-1 text-xs text-amber-700 dark:text-amber-400" title="Coût en partie estimé">est.</span>}</td>
                    <td className="text-end whitespace-nowrap">{formatDA(r.missionHt)}</td>
                    <td className="text-end whitespace-nowrap">{formatDA(r.otherHt)}</td>
                    <td className="text-end whitespace-nowrap">{formatDA(r.costHt)}</td>
                    <td className={`text-end whitespace-nowrap font-medium ${tone(r.marginHt)}`}>{formatDA(r.marginHt)}</td>
                    <td className={`text-end whitespace-nowrap ${tone(r.marginHt)}`}>{pct(r.marginBp)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold">
                  <td colSpan={2}>Total</td>
                  <td className="text-end whitespace-nowrap">{formatDA(t.revenueHt)}</td>
                  <td className="text-end whitespace-nowrap">{formatDA(t.purchaseHt)}</td>
                  <td className="text-end whitespace-nowrap">{formatDA(t.missionHt)}</td>
                  <td className="text-end whitespace-nowrap">{formatDA(t.otherHt)}</td>
                  <td className="text-end whitespace-nowrap">{formatDA(t.costHt)}</td>
                  <td className={`text-end whitespace-nowrap ${tone(t.marginHt)}`}>{formatDA(t.marginHt)}</td>
                  <td className={`text-end whitespace-nowrap ${tone(t.marginHt)}`}>{pct(t.marginBp)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
          <DialogContent className="sm:max-w-4xl">
            {open && <Detail key={open.key} unit={open} canOpenDemande={canOpenDemande} canOpenIntervention={canOpenIntervention} onChanged={load} />}
          </DialogContent>
        </Dialog>
      </Main>
    </>
  )
}

function Detail({ unit, canOpenDemande, canOpenIntervention, onChanged }) {
  const canLink = usePermission('profit', 'update')
  const [d, setD] = useState(null)
  const [linking, setLinking] = useState(false)
  const load = useCallback(() => {
    axios.get(`${API}/profit/${unit.kind}/${unit.id}`, { headers: authHeaders() })
      .then((res) => setD(res.data.data))
      .catch((error) => toast.error(errorMessage(error, 'Détail indisponible.')))
  }, [unit.kind, unit.id])
  useEffect(load, [load])
  const changed = () => { load(); onChanged() }
  const unlink = async (c) => {
    try {
      const res = await axios.patch(`${API}/profit/links`, { kind: c.kind, id: c.id, demandeId: null }, { headers: authHeaders() })
      toast.success(res.data.message)
      changed()
    } catch (error) {
      toast.error(errorMessage(error, 'Impossible de détacher.'))
    }
  }
  const link = unit.kind === 'demande' ? (canOpenDemande ? `/demandes/${unit.id}` : null) : (canOpenIntervention ? `/interventions/${unit.id}` : null)

  return (
    <div className="grid max-h-[75vh] gap-4 overflow-y-auto pe-1">
      <DialogHeader>
        <DialogTitle className="flex flex-wrap items-center gap-3">
          Bénéfice — {unit.number}
          {link && <Button asChild size="sm" variant="ghost"><Link to={link}>Ouvrir {unit.kind === 'demande' ? 'la demande' : "l'intervention"}</Link></Button>}
        </DialogTitle>
        <DialogDescription>{unit.clientName}</DialogDescription>
      </DialogHeader>
      {!d ? <p className="text-sm text-muted-foreground">Calcul...</p> : (
        <>
          {d.warnings.length > 0 && <div className="pricing-alert"><AlertTriangle /><div>{d.warnings.map((w) => <div key={w}>{w}</div>)}</div></div>}
          <section className="grid gap-2">
            <h3 className="text-sm font-semibold">Factures</h3>
            <table className="demande-lines">
              <thead><tr><th>Facture</th><th>Date</th><th className="text-end">HT net (DA)</th><th className="text-end">TTC (DA)</th></tr></thead>
              <tbody>
                {d.invoicesDetail.map((i) => (
                  <tr key={i._id}><td>{i.number}{i.source === 'intervention' ? <span className="ms-1 text-xs text-muted-foreground">(intervention)</span> : null}</td><td>{formatDate(i.issuedAt)}</td><td className="text-end">{formatDA(i.ht)}</td><td className="text-end">{formatDA(i.ttc)}</td></tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="grid gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Coûts</h3>
              {canLink && unit.kind === 'demande' && <Button size="sm" variant="outline" onClick={() => setLinking((v) => !v)}><Link2 /> Relier une dépense</Button>}
            </div>
            {linking && <LinkPanel demandeId={unit.id} onLinked={changed} />}
            {d.costs.length === 0 ? <p className="text-sm text-muted-foreground">Aucun coût enregistré : bénéfice = chiffre d'affaires.</p> : (
              <table className="demande-lines money-table">
                <thead><tr><th>Type</th><th>Pièce</th><th className="px-3">Date</th><th className="text-end">HT (DA)</th><th className="text-end">TTC (DA)</th><th /></tr></thead>
                <tbody>
                  {d.costs.map((c, k) => (
                    <tr key={`${c.number}-${k}`}>
                      <td className="whitespace-nowrap">{COST_TYPES[c.type]}{c.estimated && <span className="ms-1 rounded bg-amber-100 px-1 text-xs text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">estimé</span>}</td>
                      <td>{c.label}<span className="block text-xs text-muted-foreground">{c.number}</span></td>
                      <td className="whitespace-nowrap px-3">{c.date ? formatDate(c.date) : '—'}</td>
                      <td className="text-end whitespace-nowrap ps-3">{formatDA(c.ht)}</td>
                      <td className="text-end whitespace-nowrap ps-3">{formatDA(c.ttc)}</td>
                      <td>{canLink && c.id && <Button variant="ghost" size="sm" title="Détacher de la vente" onClick={() => unlink(c)}><Unlink /></Button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <dl className="pricing-summary__totals invoice-totals">
            <dt>Chiffre d'affaires HT</dt><dd>{formatDA(d.revenueHt)} DA</dd>
            <dt>Coûts HT</dt><dd>- {formatDA(d.costHt)} DA</dd>
            <dt className="is-strong">Bénéfice HT</dt><dd className={`is-strong ${tone(d.marginHt)}`}>{formatDA(d.marginHt)} DA ({pct(d.marginBp)})</dd>
            <dt>Chiffre d'affaires TTC</dt><dd>{formatDA(d.revenueTtc)} DA</dd>
            <dt>Coûts TTC</dt><dd>- {formatDA(d.costTtc)} DA</dd>
            <dt>Bénéfice TTC</dt><dd className={tone(d.marginTtc)}>{formatDA(d.marginTtc)} DA</dd>
          </dl>
        </>
      )}
    </div>
  )
}

// relier une dépense ou une facture fournisseur sans bon d'achat (transport, sous-traitance...)
function LinkPanel({ demandeId, onLinked }) {
  const [search, setSearch] = useState('')
  const [list, setList] = useState(null)
  useEffect(() => {
    const t = setTimeout(() => {
      axios.get(`${API}/profit/linkable?search=${encodeURIComponent(search.trim())}`, { headers: authHeaders() })
        .then((res) => setList(res.data.data)).catch(() => setList([]))
    }, 250)
    return () => clearTimeout(t)
  }, [search])
  const link = async (x) => {
    try {
      const res = await axios.patch(`${API}/profit/links`, { kind: x.kind, id: x._id, demandeId }, { headers: authHeaders() })
      toast.success(res.data.message)
      setList((l) => l.filter((y) => y._id !== x._id))
      onLinked()
    } catch (error) {
      toast.error(errorMessage(error, 'Impossible de relier.'))
    }
  }
  return (
    <section className="invoice-panel">
      <p className="text-sm text-muted-foreground">Dépenses et factures fournisseurs sans bon d'achat, pas encore reliées à une vente. Ne reliez pas les salaires : ils ne comptent pas dans le bénéfice.</p>
      <Input placeholder="N°, libellé, fournisseur, catégorie" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Chercher une dépense" />
      {!list ? <p className="text-sm text-muted-foreground">Recherche...</p> : list.length === 0 ? <p className="text-sm text-muted-foreground">Rien à relier.</p> : (
        <table className="demande-lines">
          <tbody>
            {list.slice(0, 20).map((x) => (
              <tr key={x._id}>
                <td>{x.label}<span className="block text-xs text-muted-foreground">{x.number}{x.category ? ` · ${x.category}` : ''} · {formatDate(x.date)}</span></td>
                <td className="text-end whitespace-nowrap">{formatDA(x.ht)} HT</td>
                <td className="text-end"><Button size="sm" variant="outline" onClick={() => link(x)}>Relier</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

export default Benefice
