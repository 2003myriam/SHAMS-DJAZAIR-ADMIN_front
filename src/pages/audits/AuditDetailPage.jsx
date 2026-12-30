import { useEffect, useState } from 'react'
import axios from 'axios'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
    AlertTriangle,
    ArrowLeft,
    Building2,
    CalendarCheck,
    CalendarPlus,
    ClipboardCheck,
    Cpu,
    History,
    Mail,
    MessageSquare,
    Phone,
    Target,
    Trash2,
    UserRound,
} from 'lucide-react'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import { Button } from '@/components/ui/button'
import { usePermission } from '@/hooks/usePermission'
import AuditSuivi from './components/AuditSuivi'
import DeleteConfirmation from './components/DeleteConfirmation'
import { STATUS_LABELS, formatSlot, personName } from '../interventions/interventions'
import {
    AUDIT_OBJECTIVES,
    AUDIT_URGENCY,
    EQUIPMENT_AGE,
    auditStatusLabel,
    auditTypeLabel,
    formatLongDate,
    sectorLabel,
} from './auditLabels'
import './Audits.css'
import './AuditDetailPage.css'

// Une ligne "libellé : valeur" (masquée si la valeur est vide)
function Row({ label, children }) {
    if (children === undefined || children === null || children === '') return null
    return (
        <div className="audit-page__row">
            <dt>{label}</dt>
            <dd>{children}</dd>
        </div>
    )
}

// Une carte avec titre + icône
function Card({ icon: Icon, title, children }) {
    return (
        <section className="audit-page__card">
            <h2 className="audit-page__card-title"><Icon />{title}</h2>
            {children}
        </section>
    )
}

function AuditDetailPage() {
    const { id } = useParams()
    const navigate = useNavigate()
    const canUpdate = usePermission('audits', 'update')
    const canDelete = usePermission('audits', 'delete') // admin uniquement
    const canPlan = usePermission('interventions', 'create')

    const [audit, setAudit] = useState(null)
    const [loading, setLoading] = useState(true)
    const [notFound, setNotFound] = useState(false)
    // boîte de confirmation de suppression ouverte ou fermée
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)

    // ==========================================
    // Supprimer la demande (DELETE /audit-requests/:id)
    // ==========================================
    const handleDelete = async () => {
        try {
            const token = localStorage.getItem('token')
            await axios.delete(`${import.meta.env.VITE_API_URL}/audit-requests/${id}`, {
                headers: { Authorization: `Bearer ${token}` },
            })
            setDeleteDialogOpen(false)
            toast.success("Demande d'audit supprimée.")
            navigate('/audits') // retour à la liste
        } catch (error) {
            toast.error(error.response?.data?.message || "Impossible de supprimer la demande d'audit.")
        }
    }

    // ==========================================
    // Détail de la demande (GET /audit-requests/:id)
    // ==========================================
    useEffect(() => {
        const getAudit = async () => {
            setLoading(true)
            setNotFound(false)
            try {
                const token = localStorage.getItem('token')
                const response = await axios.get(`${import.meta.env.VITE_API_URL}/audit-requests/${id}`, {
                    headers: { Authorization: `Bearer ${token}` },
                })
                const data = response.data.data
                if (!data) setNotFound(true)
                setAudit(data || null)
            } catch (error) {
                if (error.response?.status === 404 || error.response?.status === 400) setNotFound(true)
                else toast.error(error.response?.data?.message || "Impossible de récupérer la demande d'audit.")
            } finally {
                setLoading(false)
            }
        }
        getAudit()
    }, [id])

    if (loading) {
        return (
            <>
                <Header />
                <Main>
                    {/* Retour à la liste */}
                    <Link to="/audits" className="audit-page__back">
                        <ArrowLeft />Demandes d'audit
                    </Link>
                    <p className="audits__empty">Chargement de la demande...</p>
                </Main>
            </>
        )
    }

    if (notFound || !audit) {
        return (
            <>
                <Header />
                <Main>
                    {/* Retour à la liste */}
                    <Link to="/audits" className="audit-page__back">
                        <ArrowLeft />Demandes d'audit
                    </Link>
                    <div className="audits__empty">
                        <ClipboardCheck />
                        <p>Cette demande d'audit est introuvable.</p>
                    </div>
                </Main>
            </>
        )
    }

    const installation = audit.installation || {}
    const site = audit.site || {}
    // intervention créée avec « Planifier l'audit » (null si pas encore planifié)
    const intervention = audit.intervention
    const isUrgent = audit.urgency === 'urgente' || audit.urgency === 'critique'
    const initials = `${audit.firstName?.[0] || ''}${audit.lastName?.[0] || ''}`.toUpperCase() || '?'

    return (
        <>
            <Header />
            <Main>
                {/* Retour à la liste */}
                <Link to="/audits" className="audit-page__back">
                    <ArrowLeft />Demandes d'audit
                </Link>

                {/* ===== En-tête ===== */}
                <div className="audit-page__head">
                    <div className="min-w-0">
                        <h1 className="audit-page__title">{audit.companyName}</h1>
                        <p className="audit-page__subtitle">
                            Demande d'audit reçue le {formatLongDate(audit.createdAt)}
                            {sectorLabel(audit) && <> · {sectorLabel(audit)}</>}
                        </p>
                    </div>
                    <div className="audit-page__badges">
                        {isUrgent && (
                            <span className={`audit-urgency audit-urgency--${audit.urgency}`}>
                                <AlertTriangle />Urgence {AUDIT_URGENCY[audit.urgency].toLowerCase()}
                            </span>
                        )}
                        <span className="audit-state audit-page__status">
                            <span className={`audit-status__dot audit-status--${audit.status}`} />
                            {auditStatusLabel(audit.status)}
                        </span>

                        {/* Planifier : ouvre le formulaire d'intervention pré-rempli (audit énergétique, contexte, lieu, contact) */}
                        {canPlan && !intervention && (
                            <Button size="sm" asChild>
                                <Link to={`/interventions/nouvelle?audit=${audit._id}`}><CalendarPlus />Planifier l'audit</Link>
                            </Button>
                        )}

                        {/* Déjà planifié : on ouvre l'intervention au lieu d'en créer une deuxième */}
                        {intervention && (
                            <Button size="sm" asChild>
                                <Link to={`/interventions/${intervention._id}`}><CalendarCheck />Voir l'intervention</Link>
                            </Button>
                        )}

                        {/* Supprimer : visible seulement avec la permission audits:delete */}
                        {canDelete && (
                            <Button
                                variant="outline"
                                size="sm"
                                className="audit-page__delete"
                                onClick={() => setDeleteDialogOpen(true)}
                            >
                                <Trash2 />Supprimer
                            </Button>
                        )}
                    </div>
                </div>

                {/* Confirmation avant suppression (action irréversible) */}
                <DeleteConfirmation
                    open={deleteDialogOpen}
                    onOpenChange={setDeleteDialogOpen}
                    onConfirm={handleDelete}
                />

                <div className="audit-page__layout">
                    {/* ===== Colonne principale : ce que le client a rempli ===== */}
                    <div className="audit-page__main">
                        {/* Contact */}
                        <Card icon={UserRound} title="Contact">
                            <div className="audit-page__contact">
                                <div className="audit-page__avatar">{initials}</div>
                                <div className="min-w-0">
                                    <p className="audit-page__name">{audit.firstName} {audit.lastName}</p>
                                    {audit.jobTitle && <p className="audit-page__muted">{audit.jobTitle}</p>}
                                </div>
                                <div className="audit-page__contact-links">
                                    <a href={`mailto:${audit.email}`}><Mail />{audit.email}</a>
                                    <a href={`tel:${audit.phone}`}><Phone />{audit.phone}</a>
                                </div>
                            </div>
                        </Card>

                        {/* Besoin */}
                        <Card icon={Target} title="Besoin">
                            <p className="audit-page__label">Type(s) d'audit</p>
                            <div className="audit-page__chips">
                                {(audit.auditTypes || []).map((type) => (
                                    <span key={type} className="audit-chip">{auditTypeLabel(type, audit)}</span>
                                ))}
                            </div>
                            {audit.objectives?.length > 0 && (
                                <>
                                    <p className="audit-page__label">Objectifs</p>
                                    <div className="audit-page__chips">
                                        {audit.objectives.map((obj) => (
                                            <span key={obj} className="audit-chip audit-chip--soft">
                                                {AUDIT_OBJECTIVES[obj] || obj}
                                            </span>
                                        ))}
                                    </div>
                                </>
                            )}
                        </Card>

                        {/* Entreprise & site */}
                        <Card icon={Building2} title="Entreprise & site">
                            <dl className="audit-page__grid">
                                <Row label="Entreprise">{audit.companyName}</Row>
                                <Row label="Secteur d'activité">{sectorLabel(audit)}</Row>
                                <Row label="Effectif">{audit.employeesCount && `${audit.employeesCount} employés`}</Row>
                                <Row label="Wilaya">{site.wilaya}</Row>
                                <Row label="Ville">{site.city}</Row>
                                <Row label="Adresse">{site.address}</Row>
                            </dl>
                        </Card>

                        {/* Installation */}
                        <Card icon={Cpu} title="Installation">
                            <dl className="audit-page__grid">
                                <Row label="Nombre d'équipements">{installation.equipmentCount}</Row>
                                <Row label="Ancienneté">{EQUIPMENT_AGE[installation.equipmentServiceYears]}</Row>
                                <Row label="Marques présentes">{installation.brands}</Row>
                                <Row label="Date souhaitée">{audit.preferredDate && formatLongDate(audit.preferredDate)}</Row>
                            </dl>
                            {installation.description && (
                                <div className="audit-page__text">
                                    <p className="audit-page__label">Description</p>
                                    <p>{installation.description}</p>
                                </div>
                            )}
                            {installation.knownIssues && (
                                <div className="audit-page__text">
                                    <p className="audit-page__label">Problèmes constatés</p>
                                    <p>{installation.knownIssues}</p>
                                </div>
                            )}
                        </Card>

                        {/* Message du client */}
                        {audit.message && (
                            <Card icon={MessageSquare} title="Message du client">
                                <p className="audit-page__message">{audit.message}</p>
                            </Card>
                        )}
                    </div>

                    {/* ===== Colonne de droite : suivi interne ===== */}
                    <aside className="audit-page__side">
                        <Card icon={ClipboardCheck} title="Suivi de la demande">
                            {canUpdate ? (
                                <AuditSuivi
                                    audit={audit}
                                    onUpdated={(updated) => setAudit((prev) => ({ ...prev, ...updated }))}
                                />
                            ) : (
                                <dl className="audit-page__grid audit-page__grid--single">
                                    <Row label="Notes internes">{audit.internalNotes || 'Aucune note'}</Row>
                                </dl>
                            )}
                        </Card>

                        {/* ===== Intervention liée : lecture seule, tout se modifie dans l'intervention ===== */}
                        {intervention && (
                            <Card icon={CalendarCheck} title="Intervention">
                                <dl className="audit-page__grid audit-page__grid--single">
                                    <Row label="Numéro">{intervention.number}</Row>
                                    <Row label="Avancement">{STATUS_LABELS[intervention.status]}</Row>
                                    <Row label="Date">{formatSlot(intervention.start, intervention.end)}</Row>
                                    <Row label="Ingénieurs">{intervention.engineers.map(personName).join(', ')}</Row>
                                    <Row label="Rapport">
                                        {intervention.report?.sentAt && `Envoyé au client le ${formatLongDate(intervention.report.sentAt)}`}
                                    </Row>
                                </dl>
                            </Card>
                        )}

                        {/* ===== Historique : une ligne par "Enregistrer" (le plus récent en haut) ===== */}
                        <Card icon={History} title="Historique">
                            {!audit.history || audit.history.length === 0 ? (
                                <p className="audit-history__empty">Aucun changement pour le moment.</p>
                            ) : (
                                <ul className="audit-history">
                                    {[...audit.history].reverse().map((h) => (
                                        <li key={h._id} className="audit-history__item">
                                            <span className="audit-history__dot" />

                                            {/* qui + quand */}
                                            <p className="audit-history__head">
                                                <span className="audit-history__by">
                                                    {h.by ? `${h.by.firstName || ''} ${h.by.lastName || ''}`.trim() : 'Utilisateur'}
                                                </span>
                                                <span className="audit-history__date">
                                                    {new Date(h.date).toLocaleString('fr-FR', {
                                                        day: 'numeric',
                                                        month: 'short',
                                                        year: 'numeric',
                                                        hour: '2-digit',
                                                        minute: '2-digit',
                                                    })}
                                                </span>
                                            </p>

                                            {/* ce qui a changé */}
                                            {h.status && (
                                                <p className="audit-history__change">
                                                    Statut :{' '}
                                                    <span className="audit-state">
                                                        <span className={`audit-status__dot audit-status--${h.status}`} />
                                                        {auditStatusLabel(h.status)}
                                                    </span>
                                                </p>
                                            )}
                                            {h.assignedTo !== undefined && (
                                                <p className="audit-history__change">
                                                    Assigné à :{' '}
                                                    <strong>
                                                        {h.assignedTo
                                                            ? `${h.assignedTo.firstName || ''} ${h.assignedTo.lastName || ''}`.trim()
                                                            : 'Non assigné'}
                                                    </strong>
                                                </p>
                                            )}

                                            {h.note && <p className="audit-history__note">{h.note}</p>}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Card>
                    </aside>
                </div>
            </Main>
        </>
    )
}

export default AuditDetailPage
