// Proformas d'une demande : émettre (validité, délais, paiement), télécharger le PDF, annuler (avec motif),
// enregistrer le bon de commande du client (proforma acceptée) puis créer la facture.
// Une proforma émise est figée : pour corriger, on l'annule et on en émet une nouvelle.
import { downloadPdf } from '@/lib/pdfMarks'
import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import { toast } from 'sonner'
import { AlertTriangle, Ban, Download, FileCheck, FileText, Paperclip, Receipt } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { usePermission } from '@/hooks/usePermission'
import { formatDA, formatRate } from '@/lib/money'
import { downloadFile } from '@/lib/download'
import { API, authHeaders, formatDate } from '../pipeline'
import { AcceptProformaDialog, CreateInvoiceDialog } from './InvoiceFromProforma'

const downloadProforma = (proforma) => downloadPdf(`${API}/proformas/${proforma._id}/pdf`, `${proforma.number}.pdf`)

export function ProformasCard({ demande, onChanged, invoices = [] }) {
  const canQuote = usePermission('devis', 'update')
  const canInvoice = usePermission('invoices', 'create')
  const [list, setList] = useState([])
  const [issueOpen, setIssueOpen] = useState(false)
  const [cancelTarget, setCancelTarget] = useState(null)
  const [acceptTarget, setAcceptTarget] = useState(null)
  const [invoiceTarget, setInvoiceTarget] = useState(null)

  const loadList = useCallback(() => {
    axios.get(`${API}/demandes/${demande._id}/proformas`, { headers: authHeaders() })
      .then((res) => setList(res.data.data || []))
      .catch(() => {})
  }, [demande._id])

  useEffect(loadList, [loadList, demande])

  const refresh = () => { loadList(); onChanged() }
  // facture active (non annulée) d'une proforma
  const activeInvoice = (p) => invoices.find((i) => i.proformaNumber === p.number && i.status === 'emise')

  return (
    <section className="demande-card">
      <div className="flex items-center justify-between">
        <h2 className="demande-card__title">Proformas</h2>
        {canQuote && (
          <Button size="sm" onClick={() => setIssueOpen(true)} disabled={!demande.pricing}>
            <FileText />
            Émettre une proforma
          </Button>
        )}
      </div>
      {canQuote && !demande.pricing && <p className="text-sm text-muted-foreground">Enregistrez d'abord le chiffrage.</p>}
      {list.length === 0 && !canQuote && <p className="text-sm text-muted-foreground">Aucune proforma.</p>}

      {list.length > 0 && (
        <table className="demande-lines">
          <thead>
            <tr>
              <th>N°</th>
              <th>Émise le</th>
              <th>Valable jusqu'au</th>
              <th className="text-end">Total TTC (DA)</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map((p) => {
              const invoice = activeInvoice(p)
              return (
                <tr key={p._id} className={p.status === 'annulee' ? 'text-muted-foreground' : ''}>
                  <td className="font-medium whitespace-nowrap">
                    {p.number}
                    {p.status === 'annulee' && <Badge variant="outline" className="ms-2">annulée</Badge>}
                    {p.status === 'acceptee' && <Badge variant="secondary" className="ms-2">acceptée</Badge>}
                    {p.status === 'annulee' && p.cancelReason && <span className="block text-xs">{p.cancelReason}</span>}
                    {p.clientPO && (
                      <span className="block text-xs font-normal text-muted-foreground">
                        BC client {p.clientPO.number} du {formatDate(p.clientPO.date)}
                        {p.clientPO.receivedDate && <> · reçu le {formatDate(p.clientPO.receivedDate)}</>}
                        {p.clientPO.deliveryDays && <> · délai {p.clientPO.deliveryDays} j ouvrables</>}
                      </span>
                    )}
                  </td>
                  <td>{formatDate(p.issuedAt)}{p.issuedBy && <span className="block text-xs text-muted-foreground">{p.issuedBy.firstName} {p.issuedBy.lastName}</span>}</td>
                  <td>{formatDate(p.validUntil)}</td>
                  <td className="text-end whitespace-nowrap">{formatDA(p.totals.ttc)}</td>
                  <td className="text-end whitespace-nowrap">
                    <Button variant="ghost" size="sm" onClick={() => downloadProforma(p)} title="Télécharger le PDF">
                      <Download />
                    </Button>
                    {p.clientPO?.storedName && (
                      <Button variant="ghost" size="sm" title="Bon de commande du client"
                        onClick={() => downloadFile(`${API}/proformas/${p._id}/client-po`, p.clientPO.originalName || 'bon-de-commande')}>
                        <Paperclip />
                      </Button>
                    )}
                    {p.status === 'emise' && canInvoice && (
                      <Button variant="outline" size="sm" onClick={() => setAcceptTarget(p)} title="Le client a envoyé son bon de commande">
                        <FileCheck />
                        Bon de commande reçu
                      </Button>
                    )}
                    {p.status === 'acceptee' && canInvoice && !invoice && (
                      <Button size="sm" onClick={() => setInvoiceTarget(p)}>
                        <Receipt />
                        Créer la facture
                      </Button>
                    )}
                    {p.status === 'acceptee' && invoice && <span className="ms-2 text-xs text-muted-foreground">facturée ({invoice.number})</span>}
                    {p.status !== 'annulee' && canQuote && !invoice && (
                      <Button variant="ghost" size="sm" onClick={() => setCancelTarget(p)} title="Annuler la proforma">
                        <Ban />
                      </Button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      <IssueDialog
        open={issueOpen}
        onOpenChange={setIssueOpen}
        demande={demande}
        onIssued={(p) => { refresh(); downloadProforma(p) }}
      />
      <CancelDialog
        proforma={cancelTarget}
        onOpenChange={(o) => !o && setCancelTarget(null)}
        onCancelled={() => { setCancelTarget(null); refresh() }}
      />
      <AcceptProformaDialog
        proforma={acceptTarget}
        onOpenChange={(o) => !o && setAcceptTarget(null)}
        onAccepted={() => { setAcceptTarget(null); refresh() }}
      />
      <CreateInvoiceDialog
        proforma={invoiceTarget}
        onOpenChange={(o) => !o && setInvoiceTarget(null)}
        onCreated={(inv) => { setInvoiceTarget(null); refresh(); downloadPdf(`${API}/invoices/${inv._id}/pdf`, `${inv.number}.pdf`) }}
      />
    </section>
  )
}

function IssueDialog({ open, onOpenChange, demande, onIssued }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* recréé à chaque ouverture : aperçu relu (totaux, problèmes, valeurs par défaut) */}
        {open && <IssueForm demande={demande} onClose={() => onOpenChange(false)} onIssued={onIssued} />}
      </DialogContent>
    </Dialog>
  )
}

function IssueForm({ demande, onClose, onIssued }) {
  const [preview, setPreview] = useState(null)
  const [form, setForm] = useState({ validityDays: '15', deliveryTerms: '', paymentTerms: '' })
  const [sending, setSending] = useState(false)

  useEffect(() => {
    axios.get(`${API}/demandes/${demande._id}/proformas/preview`, { headers: authHeaders() })
      .then((res) => {
        const d = res.data.data
        setPreview(d)
        setForm({ validityDays: String(d.defaults.validityDays), deliveryTerms: d.defaults.deliveryTerms, paymentTerms: d.defaults.paymentTerms })
      })
      .catch((error) => toast.error(error.response?.data?.message || "Impossible de préparer la proforma."))
  }, [demande._id])

  const submit = async () => {
    const validityDays = Number(form.validityDays)
    if (!Number.isInteger(validityDays) || validityDays < 1 || validityDays > 365) return toast.error('Validité : entre 1 et 365 jours.')
    setSending(true)
    try {
      const res = await axios.post(
        `${API}/demandes/${demande._id}/proformas`,
        { validityDays, deliveryTerms: form.deliveryTerms, paymentTerms: form.paymentTerms, expectedTTC: preview.totals.ttc },
        { headers: authHeaders() }
      )
      toast.success(res.data.message)
      onClose()
      onIssued(res.data.data)
    } catch (error) {
      toast.error(error.response?.data?.message || "Impossible d'émettre la proforma.")
    } finally {
      setSending(false)
    }
  }

  return (
    <>
        <DialogHeader>
          <DialogTitle>Émettre une proforma</DialogTitle>
          <DialogDescription>Une fois émise, la proforma est figée et numérotée. Pour la corriger, il faudra l'annuler.</DialogDescription>
        </DialogHeader>

        {!preview ? (
          <p className="text-sm text-muted-foreground">Préparation...</p>
        ) : (
          <div className="grid gap-4">
            <div className="text-sm">
              <div className="font-medium">{preview.buyer.companyName || preview.buyer.contactName}</div>
              <div className="text-muted-foreground">
                {preview.lineCount} ligne(s) · HT {formatDA(preview.totals.ht)} DA · TVA {formatRate(preview.vatRateBp)} {formatDA(preview.totals.tva)} DA
              </div>
              <div className="text-base font-semibold">Total TTC : {formatDA(preview.totals.ttc)} DA</div>
            </div>

            {preview.problems.length > 0 && (
              <div className="pricing-alert pricing-alert--error">
                {preview.problems.map((p) => <div key={p}>{p}</div>)}
              </div>
            )}
            {preview.warnings.length > 0 && (
              <div className="pricing-alert">
                <AlertTriangle />
                <div>{preview.warnings.map((w) => <div key={w}>{w}</div>)}</div>
              </div>
            )}

            <div className="grid gap-1.5">
              <Label htmlFor="pf-validity">Validité de l'offre (jours)</Label>
              <Input id="pf-validity" inputMode="numeric" value={form.validityDays} onChange={(e) => setForm((f) => ({ ...f, validityDays: e.target.value }))} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pf-delivery">Délais de livraison</Label>
              <Textarea id="pf-delivery" value={form.deliveryTerms} onChange={(e) => setForm((f) => ({ ...f, deliveryTerms: e.target.value }))} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pf-payment">Modalités de paiement</Label>
              <Textarea id="pf-payment" value={form.paymentTerms} onChange={(e) => setForm((f) => ({ ...f, paymentTerms: e.target.value }))} />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button onClick={submit} disabled={!preview || !preview.canIssue || sending}>
            {sending ? 'Émission...' : 'Émettre et télécharger'}
          </Button>
        </DialogFooter>
    </>
  )
}

function CancelDialog({ proforma, onOpenChange, onCancelled }) {
  return (
    <Dialog open={!!proforma} onOpenChange={onOpenChange}>
      <DialogContent>
        {proforma && <CancelForm key={proforma._id} proforma={proforma} onClose={() => onOpenChange(false)} onCancelled={onCancelled} />}
      </DialogContent>
    </Dialog>
  )
}

function CancelForm({ proforma, onClose, onCancelled }) {
  const [reason, setReason] = useState('')

  const submit = async () => {
    try {
      const res = await axios.patch(`${API}/proformas/${proforma._id}/cancel`, { reason }, { headers: authHeaders() })
      toast.success(res.data.message)
      onCancelled()
    } catch (error) {
      toast.error(error.response?.data?.message || "Impossible d'annuler la proforma.")
    }
  }

  return (
    <>
        <DialogHeader>
          <DialogTitle>Annuler la proforma {proforma.number} ?</DialogTitle>
          <DialogDescription>Elle reste dans l'historique avec la mention « annulée » ; son numéro n'est pas réutilisé.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="pf-reason">Motif</Label>
          <Textarea id="pf-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex : erreur de quantité, nouvelle offre" />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Retour</Button>
          <Button variant="destructive" onClick={submit} disabled={reason.trim().length < 3}>Annuler la proforma</Button>
        </DialogFooter>
    </>
  )
}
