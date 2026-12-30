// Détail d'une demande : client, contenu, suivi (responsable, canal, prochaine action), étapes et historique.
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'sonner'
import { ArrowLeft, ArrowRightLeft, Building2, Check, Mail, Pencil, Phone, ShoppingCart, Trash2, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { usePermission } from '@/hooks/usePermission'
import { useAuthStore } from '@/stores/auth-store'
import { API, authHeaders, canAssignDemandes, CHANNELS, LOST_REASONS, productsPayload, STAGES, STAGE_LABELS, clientName, companyName, formatDate, timeAgo } from './pipeline'
import { OriginBadge, StageBadge, StaleDot } from './components/StageBadge'
import { ChangeStageDialog } from './components/ChangeStageDialog'
import { ProductsEditor } from './components/ProductsEditor'
import { LinkClientCard } from './components/LinkClientCard'
import { PricingCard } from './components/PricingCard'
import { ProformasCard } from './components/ProformasCard'
import { OrderTrackingCard } from './components/OrderTracking'
import { PurchaseOrdersCard } from '../achats/PurchaseOrders'
import { DeliveryNotesCard } from './components/Fulfillment'
import { InvoicesCard } from './components/InvoicesCard'
import { PURCHASE_STAGES, PurchasesCard, SupplierOffersCard } from './components/SupplierOffers'
import { InvoiceDialog } from '../factures/InvoiceDialog'
import { QuoteRequestsCard } from '../achats/QuoteRequests'
import { OrderStatusBadge, PaymentStatusBadge } from '../commande/components/StatusBadge'
import '../products/Produits.css'
import '../clients/Clients.css'
import './Demandes.css'

const NOBODY = 'none'
// étapes du parcours normal (sans "Perdu")
const PATH = STAGES.filter((s) => s.key !== 'perdu')

// date ISO -> valeur d'un <input type="date">
const toDateInput = (date) => (date ? new Date(date).toISOString().slice(0, 10) : '')

function DemandeDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const canUpdate = usePermission('devis', 'update')
  const canDelete = usePermission('devis', 'delete')
  // choisir le responsable : admin et responsable commercial seulement
  const canAssign = canAssignDemandes(useAuthStore((s) => s.auth.user?.role))
  const canPlanIntervention = usePermission('interventions', 'create')
  const canReadInvoices = usePermission('invoices', 'read')
  const [invoices, setInvoices] = useState([])
  const [openInvoice, setOpenInvoice] = useState(null)

  const [demande, setDemande] = useState(null)
  const [notFound, setNotFound] = useState(false)
  const [team, setTeam] = useState([])
  const [stageOpen, setStageOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  // édition du contenu (produits + description)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState({ products: [], description: '' })

  // prochaine action
  const [nextAction, setNextAction] = useState({ label: '', date: '' })

  const load = (data) => {
    setDemande(data)
    setNextAction({ label: data.nextAction?.label || '', date: toDateInput(data.nextAction?.date) })
  }

  // factures de la demande (relues à chaque changement de la demande)
  const demandeVersion = demande?.updatedAt
  useEffect(() => {
    if (!canReadInvoices || !demandeVersion) return
    axios
      .get(`${API}/invoices`, { headers: authHeaders(), params: { demandeId: id, limit: 100 } })
      .then((res) => setInvoices(res.data.data || []))
      .catch(() => {})
  }, [id, canReadInvoices, demandeVersion])

  // relit la demande (après une proforma : l'historique a changé)
  const reload = () =>
    axios
      .get(`${API}/demandes/${id}`, { headers: authHeaders() })
      .then((res) => load(res.data.data))
      .catch(() => {})

  useEffect(() => {
    axios
      .get(`${API}/demandes/${id}`, { headers: authHeaders() })
      .then((res) => load(res.data.data))
      .catch(() => setNotFound(true))
    axios
      .get(`${API}/demandes/team`, { headers: authHeaders() })
      .then((res) => setTeam(res.data.data || []))
      .catch(() => {})
  }, [id])

  // enregistre une partie de la demande (PUT) et recharge l'affichage
  const save = async (changes, successMessage = 'Enregistré') => {
    try {
      const res = await axios.put(`${API}/demandes/${id}`, changes, { headers: authHeaders() })
      load(res.data.data)
      toast.success(successMessage)
      return true
    } catch (error) {
      toast.error(error.response?.data?.message || "Impossible d'enregistrer.")
      return false
    }
  }

  const startEditing = () => {
    setDraft({
      products: demande.products.map((p) => ({ ...p, custom: !p.productId })),
      description: demande.description || '',
    })
    setEditing(true)
  }

  const saveContent = async () => {
    const ok = await save({ products: productsPayload(draft.products), description: draft.description }, 'Demande modifiée')
    if (ok) setEditing(false)
  }

  const handleDelete = async () => {
    try {
      await axios.delete(`${API}/demandes/${id}`, { headers: authHeaders() })
      toast.success('Demande supprimée')
      navigate('/demandes')
    } catch (error) {
      toast.error(error.response?.data?.message || 'Impossible de supprimer la demande.')
    }
  }

  if (notFound) {
    return (
      <>
        <Header />
        <Main>
          <p className="produits__empty">Demande introuvable.</p>
          <Button asChild variant="outline"><Link to="/demandes">Retour au pipeline</Link></Button>
        </Main>
      </>
    )
  }
  if (!demande) {
    return (
      <>
        <Header />
        <Main><p className="text-sm text-muted-foreground">Chargement...</p></Main>
      </>
    )
  }

  const client = demande.clientId
  const currentIndex = PATH.findIndex((s) => s.key === demande.stage)

  return (
    <>
      <Header />
      <Main>
        <Link to="/demandes" className="demande-back">
          <ArrowLeft />
          Pipeline
        </Link>

        {/* En-tête */}
        <div className="produits__top">
          <div>
            <h1 className="produits__title flex flex-wrap items-center gap-3">
              {demande.number}
              <OriginBadge origin={demande.origin} />
              <StageBadge stage={demande.stage} />
              <StaleDot demande={demande} withLabel />
            </h1>
            <p className="produits__subtitle">
              {clientName(demande)}
              {companyName(demande) && ` — ${companyName(demande)}`} · mise à jour {timeAgo(demande.lastActivityAt)}
            </p>
          </div>
          <div className="produits__toolbar">
            {canPlanIntervention && demande.clientId && (
              <Button asChild variant="outline">
                <Link to={`/interventions/nouvelle?demande=${demande._id}`}>
                  <Wrench />
                  Planifier une intervention
                </Link>
              </Button>
            )}
            {canDelete && (
              <Button variant="outline" onClick={() => setDeleteOpen(true)}>
                <Trash2 />
                Supprimer
              </Button>
            )}
            {canUpdate && (
              <Button onClick={() => setStageOpen(true)}>
                <ArrowRightLeft />
                Changer l'étape
              </Button>
            )}
          </div>
        </div>

        {/* Parcours */}
        {demande.stage === 'perdu' ? (
          <div className="demande-lost">
            Demande perdue — {LOST_REASONS[demande.lostReason] || 'motif non précisé'}
            {demande.lostDetail && ` : ${demande.lostDetail}`}
          </div>
        ) : (
          <ol className="demande-path">
            {PATH.map((s, i) => (
              <li
                key={s.key}
                className={`demande-path__step ${i < currentIndex ? 'is-done' : ''} ${i === currentIndex ? 'is-current' : ''}`}
              >
                <span className="demande-path__dot">{i < currentIndex ? <Check /> : i + 1}</span>
                <span className="demande-path__label">{s.label}</span>
              </li>
            ))}
          </ol>
        )}

        <div className="demande-detail">
          {/* ===== Colonne principale ===== */}
          <div className="demande-detail__main">
            <section className="demande-card">
              <div className="flex items-center justify-between">
                <h2 className="demande-card__title">Demande</h2>
                {canUpdate && !editing && (
                  <Button variant="ghost" size="sm" onClick={startEditing}>
                    <Pencil />
                    Modifier
                  </Button>
                )}
              </div>

              {editing ? (
                <div className="grid gap-4">
                  <div className="produit-sheet__field">
                    <Label>Produits</Label>
                    <ProductsEditor value={draft.products} onChange={(products) => setDraft((d) => ({ ...d, products }))} />
                  </div>
                  <div className="produit-sheet__field">
                    <Label htmlFor="description">Description</Label>
                    <Textarea id="description" value={draft.description} onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))} />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => setEditing(false)}>Annuler</Button>
                    <Button onClick={saveContent}>Enregistrer</Button>
                  </div>
                </div>
              ) : (
                <>
                  {demande.products.length > 0 ? (
                    <table className="demande-lines">
                      <thead>
                        <tr>
                          <th>Référence</th>
                          <th>Désignation</th>
                          <th className="text-end">Qté</th>
                        </tr>
                      </thead>
                      <tbody>
                        {demande.products.map((p, i) => (
                          <tr key={i}>
                            <td className="font-medium">{p.productReference}</td>
                            <td>
                              {p.productTitle}
                              {!p.productId && <Badge variant="outline" className="ms-2">hors catalogue</Badge>}
                            </td>
                            <td className="text-end">{p.quantity}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="text-sm text-muted-foreground">Aucun produit.</p>
                  )}
                  {demande.description && <p className="demande-description">{demande.description}</p>}
                </>
              )}
            </section>

            {!editing && <OrderTrackingCard demande={demande} refreshKey={`${demande.updatedAt}-${invoices?.length ?? 0}`} />}
            {!editing && <DeliveryNotesCard demande={demande} onChanged={reload} />}

            {/* chiffrage et proformas : rôles qui modifient les demandes (les ingénieurs ne voient aucun montant) */}
            {(canUpdate || canReadInvoices) && !editing && (
              <>
                {canUpdate && <QuoteRequestsCard demande={demande} />}
                {canUpdate && <SupplierOffersCard demande={demande} onChanged={reload} />}
                {canUpdate && <PricingCard key={demande.updatedAt} demande={demande} onSaved={load} />}
                {canUpdate && PURCHASE_STAGES.includes(demande.stage) && <PurchasesCard demande={demande} />}
                {PURCHASE_STAGES.includes(demande.stage) && <PurchaseOrdersCard demande={demande} onChanged={reload} />}
                <ProformasCard demande={demande} onChanged={reload} invoices={invoices} />
                {canReadInvoices && <InvoicesCard invoices={invoices} onOpen={setOpenInvoice} />}
              </>
            )}

            <section className="demande-card">
              <h2 className="demande-card__title">Historique</h2>
              <ol className="demande-history">
                {[...demande.history].reverse().map((h, i) => (
                  <li key={i} className="demande-history__item">
                    <span className="demande-history__dot" />
                    <div>
                      <div className="font-medium">{STAGE_LABELS[h.stage]}</div>
                      {h.note && <div className="text-sm">{h.note}</div>}
                      <div className="text-xs text-muted-foreground">
                        {new Date(h.at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                        {' · '}
                        {h.by ? `${h.by.firstName} ${h.by.lastName}` : 'automatique (site)'}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          {/* ===== Colonne latérale ===== */}
          <aside className="demande-detail__side">
            {/* carte « Commande » : la commande du site liée (ses statuts suivent l'étape du pipeline) */}
            {demande.orderId?._id && (
              <section className="demande-card">
                <h2 className="demande-card__title">Commande du site</h2>
                <div className="grid gap-2 text-sm">
                  <Link
                    className="demande-contact font-medium hover:underline"
                    to={`/commande?${new URLSearchParams({ id: demande.orderId._id, search: String(demande.orderId.orderNumber ?? '') })}`}
                  >
                    <ShoppingCart />Commande n°{demande.orderId.orderNumber}
                  </Link>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Statut</span>
                    <OrderStatusBadge status={demande.orderId.status} />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Paiement</span>
                    <PaymentStatusBadge status={demande.orderId.paymentStatus} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Mise à jour automatique quand l'étape change. Le client voit ces statuts dans « Mes commandes ».
                  </p>
                </div>
              </section>
            )}

            {client ? (
            <section className="demande-card">
              <h2 className="demande-card__title">Client</h2>
                <div className="grid gap-2 text-sm">
                  <div className="flex items-center gap-2 font-medium">
                    <Link to={`/clients-commerciaux/${client._id}`} className="hover:underline">{client.fullName}</Link>
                    <Badge variant={client.status === 'client' ? 'secondary' : 'outline'}>
                      {client.status === 'client' ? 'Client' : 'Prospect'}
                    </Badge>
                  </div>
                  {client.companyId?.name && (
                    <Link className="demande-contact" to={`/entreprises/${client.companyId._id}`}><Building2 />{client.companyId.name}</Link>
                  )}
                  {client.phone && <a className="demande-contact" href={`tel:${client.phone}`}><Phone />{client.phone}</a>}
                  {client.email && <a className="demande-contact" href={`mailto:${client.email}`}><Mail />{client.email}</a>}
                </div>
            </section>
            ) : (
              <LinkClientCard
                demande={demande}
                canUpdate={canUpdate}
                onLink={(clientId) => save({ clientId }, 'Demande rattachée au client')}
              />
            )}

            <section className="demande-card">
              <h2 className="demande-card__title">Prochaine action</h2>
              <div className="grid gap-3">
                <Input
                  placeholder="Ex : relancer le fournisseur"
                  value={nextAction.label}
                  disabled={!canUpdate}
                  onChange={(e) => setNextAction((n) => ({ ...n, label: e.target.value }))}
                />
                <Input
                  type="date"
                  value={nextAction.date}
                  disabled={!canUpdate}
                  onChange={(e) => setNextAction((n) => ({ ...n, date: e.target.value }))}
                />
                {canUpdate && (
                  <div className="flex justify-end gap-2">
                    {(demande.nextAction?.label || demande.nextAction?.date) && (
                      <Button variant="ghost" size="sm" onClick={() => save({ nextAction: { label: '', date: null } }, 'Action marquée comme faite')}>
                        <Check />
                        Fait
                      </Button>
                    )}
                    <Button
                      size="sm"
                      onClick={() => save({ nextAction: { label: nextAction.label, date: nextAction.date || null } }, 'Prochaine action enregistrée')}
                    >
                      Enregistrer
                    </Button>
                  </div>
                )}
              </div>
            </section>

            <section className="demande-card">
              <h2 className="demande-card__title">Suivi</h2>
              <div className="grid gap-3 text-sm">
                <div className="grid gap-1.5">
                  <div className="flex items-center justify-between">
                    <Label>Responsable</Label>
                    {canAssign && !demande.assignedTo && (
                      <Button variant="ghost" size="sm" onClick={() => save({ assignedTo: 'me' }, 'La demande est dans vos demandes')}>
                        Je m'en occupe
                      </Button>
                    )}
                  </div>
                  <Select
                    value={demande.assignedTo?._id || NOBODY}
                    disabled={!canUpdate || !canAssign}
                    onValueChange={(v) => save({ assignedTo: v === NOBODY ? null : v }, 'Responsable modifié')}
                  >
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value={NOBODY}>Personne</SelectItem>
                        {team.map((u) => (
                          <SelectItem key={u._id} value={u._id}>{u.firstName} {u.lastName}</SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-1.5">
                  <Label>Reçue par</Label>
                  <Select value={demande.channel} disabled={!canUpdate} onValueChange={(channel) => save({ channel }, 'Canal modifié')}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {Object.entries(CHANNELS).map(([value, label]) => (
                          <SelectItem key={value} value={value}>{label}</SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
                <div className="text-muted-foreground">
                  Créée le {formatDate(demande.createdAt)}
                  {demande.createdBy && ` par ${demande.createdBy.firstName} ${demande.createdBy.lastName}`}
                </div>
              </div>
            </section>
          </aside>
        </div>
      </Main>

      <InvoiceDialog invoiceId={openInvoice} onOpenChange={(o) => !o && setOpenInvoice(null)} onChanged={reload} />

      <ChangeStageDialog open={stageOpen} onOpenChange={setStageOpen} demande={demande} onChanged={load} />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer la demande {demande.number} ?</AlertDialogTitle>
            <AlertDialogDescription>
              La demande et son historique seront supprimés définitivement. Pour garder une trace, préférez l'étape « Perdu / Annulé ».
              Une demande qui a des proformas émises ne peut pas être supprimée.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel variant="outline">Annuler</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={handleDelete} className="delete-btn">Supprimer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export default DemandeDetail
