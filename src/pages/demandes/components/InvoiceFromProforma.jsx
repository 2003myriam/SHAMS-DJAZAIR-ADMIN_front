// De la proforma à la facture :
//  1. « Bon de commande reçu » : numéro, date et fichier (facultatif) du bon de commande du client
//  2. « Créer la facture » : lignes de la proforma (quantités à la baisse ou ligne retirée, prix inchangés),
//     mode de paiement (espèces -> droit de timbre), échéance. Le net à payer est calculé ici puis
//     recalculé par le serveur, qui refuse s'il diffère.
import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { computeStamp, computeTotals, formatDA, formatRate, lineTotalOf } from '@/lib/money'
import { PAYMENT_MODES, todayDZ } from '../../factures/invoiceLabels'
import { API, authHeaders } from '../pipeline'
import { ReceptionFields } from './OrderTracking'

// ---------------------------------------------------------------- bon de commande
export function AcceptProformaDialog({ proforma, onOpenChange, onAccepted }) {
  return (
    <Dialog open={!!proforma} onOpenChange={onOpenChange}>
      <DialogContent>
        {proforma && <AcceptForm key={proforma._id} proforma={proforma} onClose={() => onOpenChange(false)} onAccepted={onAccepted} />}
      </DialogContent>
    </Dialog>
  )
}

function AcceptForm({ proforma, onClose, onAccepted }) {
  const [poNumber, setPoNumber] = useState('')
  const [poDate, setPoDate] = useState(todayDZ())
  const [receivedDate, setReceivedDate] = useState(todayDZ())
  const [deliveryDays, setDeliveryDays] = useState('')
  const [file, setFile] = useState(null)
  const [sending, setSending] = useState(false)

  const submit = async () => {
    if (receivedDate < poDate) return toast.error('La date de réception est avant la date du bon de commande.')
    if (!file && !window.confirm('Aucun scan du bon de commande joint. Enregistrer quand même ? (le BC sera signalé « sans scan »)')) return
    const form = new FormData()
    form.append('poNumber', poNumber)
    form.append('poDate', poDate)
    form.append('receivedDate', receivedDate)
    form.append('deliveryDays', deliveryDays)
    if (file) form.append('file', file)
    setSending(true)
    try {
      const res = await axios.post(`${API}/proformas/${proforma._id}/accept`, form, { headers: authHeaders() })
      toast.success(res.data.message)
      onAccepted()
    } catch (error) {
      toast.error(error.response?.data?.message || "Impossible d'enregistrer le bon de commande.")
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Bon de commande reçu — {proforma.number}</DialogTitle>
        <DialogDescription>La proforma devient « acceptée » et la demande passe à l'étape « Bon de commande reçu ».</DialogDescription>
      </DialogHeader>
      <div className="grid gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="po-number">N° du bon de commande du client</Label>
          <Input id="po-number" maxLength={100} value={poNumber} onChange={(e) => setPoNumber(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="po-date">Date du bon de commande</Label>
          <Input id="po-date" type="date" max={todayDZ()} value={poDate} onChange={(e) => setPoDate(e.target.value)} />
        </div>
        <ReceptionFields minDate={poDate} receivedDate={receivedDate} setReceivedDate={setReceivedDate} deliveryDays={deliveryDays} setDeliveryDays={setDeliveryDays} />
        <div className="grid gap-1.5">
          <Label htmlFor="po-file">Scan du BC (PDF ou image, facultatif mais conseillé, 10 Mo max.)</Label>
          <Input id="po-file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Annuler</Button>
        <Button onClick={submit} disabled={sending || !poNumber.trim() || !poDate || !receivedDate || !(Number(deliveryDays) >= 1)}>{sending ? 'Enregistrement...' : 'Enregistrer'}</Button>
      </DialogFooter>
    </>
  )
}

// ---------------------------------------------------------------- facture
export function CreateInvoiceDialog({ proforma, onOpenChange, onCreated }) {
  return (
    <Dialog open={!!proforma} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        {proforma && <InvoiceForm key={proforma._id} proforma={proforma} onClose={() => onOpenChange(false)} onCreated={onCreated} />}
      </DialogContent>
    </Dialog>
  )
}

function InvoiceForm({ proforma, onClose, onCreated }) {
  const [preview, setPreview] = useState(null)
  const [rows, setRows] = useState([])
  const [paymentMode, setPaymentMode] = useState('virement')
  const [dueDays, setDueDays] = useState('0')
  const [sending, setSending] = useState(false)

  useEffect(() => {
    axios.get(`${API}/proformas/${proforma._id}/invoice-preview`, { headers: authHeaders() })
      .then((res) => {
        const d = res.data.data
        setPreview(d)
        setRows(d.lines.map((l) => ({ ...l, keep: true, qty: String(l.quantity).replace('.', ',') })))
        setPaymentMode(d.defaults.paymentMode)
        setDueDays(String(d.defaults.dueDays))
      })
      .catch((error) => toast.error(error.response?.data?.message || 'Impossible de préparer la facture.'))
  }, [proforma._id])

  // lignes gardées et quantités saisies -> totaux (même calcul que le serveur)
  const computed = useMemo(() => {
    if (!preview) return null
    const errors = []
    const lines = []
    for (const r of rows) {
      if (!r.keep) continue
      const q = Number(String(r.qty).replace(',', '.'))
      if (!(q > 0)) { errors.push(`F${r.n} : quantité invalide`); continue }
      if (q > r.quantity) { errors.push(`F${r.n} : au plus ${r.quantity}`); continue }
      const quantity = Math.round(q * 1000) / 1000
      lines.push({ n: r.n, quantity, lineTotal: lineTotalOf(r.unitPrice, quantity) })
    }
    if (lines.length === 0) errors.push('Gardez au moins une ligne')
    const t = computeTotals(lines.map((l) => l.lineTotal), preview.vatRateBp)
    const stamp = paymentMode === 'especes' ? computeStamp(t.ttc, preview.stampRule) : 0
    return { errors, lines, ...t, stamp, totalDue: t.ttc + stamp }
  }, [rows, preview, paymentMode])

  const update = (i, changes) => setRows((r) => r.map((row, j) => (j === i ? { ...row, ...changes } : row)))

  const submit = async () => {
    const days = Number(dueDays)
    if (!Number.isInteger(days) || days < 0 || days > 365) return toast.error('Échéance : entre 0 et 365 jours.')
    setSending(true)
    try {
      const res = await axios.post(`${API}/invoices`, {
        proformaId: proforma._id,
        lines: computed.lines.map(({ n, quantity }) => ({ n, quantity })),
        dueDays: days,
        paymentMode,
        expectedTotalDue: computed.totalDue,
      }, { headers: authHeaders() })
      toast.success(res.data.message)
      onCreated(res.data.data)
    } catch (error) {
      toast.error(error.response?.data?.message || "Impossible d'émettre la facture.")
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Créer la facture — {proforma.number}</DialogTitle>
        <DialogDescription>
          Une fois émise, la facture est numérotée et figée. Pour la corriger, il faudra faire un avoir.
        </DialogDescription>
      </DialogHeader>

      {!preview || !computed ? (
        <p className="text-sm text-muted-foreground">Préparation...</p>
      ) : (
        <div className="grid gap-4">
          {preview.problems.length > 0 && (
            <div className="pricing-alert pricing-alert--error">{preview.problems.map((p) => <div key={p}>{p}</div>)}</div>
          )}
          {preview.warnings.length > 0 && (
            <div className="pricing-alert"><AlertTriangle /><div>{preview.warnings.map((w) => <div key={w}>{w}</div>)}</div></div>
          )}

          <div className="overflow-x-auto">
            <table className="demande-lines">
              <thead>
                <tr><th /><th>Désignation</th><th className="text-end">Qté proforma</th><th className="text-end">Qté facturée</th><th className="text-end">PU HT (DA)</th><th className="text-end">Total HT (DA)</th></tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const q = Number(String(r.qty).replace(',', '.'))
                  const ok = r.keep && q > 0 && q <= r.quantity
                  return (
                    <tr key={r.n} className={r.keep ? '' : 'text-muted-foreground'}>
                      <td><Checkbox checked={r.keep} onCheckedChange={(v) => update(i, { keep: !!v })} aria-label="Garder la ligne" /></td>
                      <td>
                        <span className="font-medium">{r.title}</span>
                        <span className="block text-xs text-muted-foreground">{r.reference}</span>
                      </td>
                      <td className="text-end">{String(r.quantity).replace('.', ',')}</td>
                      <td className="text-end">
                        <Input className="pricing-input ms-auto w-24" inputMode="decimal" value={r.qty} disabled={!r.keep}
                          onChange={(e) => update(i, { qty: e.target.value })} />
                      </td>
                      <td className="text-end whitespace-nowrap">{formatDA(r.unitPrice)}</td>
                      <td className="text-end whitespace-nowrap">{ok ? formatDA(lineTotalOf(r.unitPrice, Math.round(q * 1000) / 1000)) : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {computed.errors.length > 0 && <div className="text-sm text-destructive">{computed.errors.join(' · ')}</div>}

          <div className="pricing-summary">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label>Mode de paiement prévu</Label>
                <Select value={paymentMode} onValueChange={setPaymentMode}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectGroup>
                    {Object.entries(PAYMENT_MODES).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
                  </SelectGroup></SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="due-days">Échéance (jours, 0 = à réception)</Label>
                <Input id="due-days" inputMode="numeric" value={dueDays} onChange={(e) => setDueDays(e.target.value)} />
              </div>
            </div>
            <dl className="pricing-summary__totals">
              <dt>Total HT</dt><dd>{formatDA(computed.ht)} DA</dd>
              <dt>TVA {formatRate(preview.vatRateBp)}</dt><dd>{formatDA(computed.tva)} DA</dd>
              <dt>Total TTC</dt><dd>{formatDA(computed.ttc)} DA</dd>
              {computed.stamp > 0 && <><dt>Droit de timbre</dt><dd>{formatDA(computed.stamp)} DA</dd></>}
              <dt className="is-strong">Net à payer</dt><dd className="is-strong">{formatDA(computed.totalDue)} DA</dd>
            </dl>
          </div>
        </div>
      )}

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Annuler</Button>
        <Button onClick={submit} disabled={!computed || computed.errors.length > 0 || preview.problems.length > 0 || sending}>
          {sending ? 'Émission...' : 'Émettre la facture et télécharger'}
        </Button>
      </DialogFooter>
    </>
  )
}
