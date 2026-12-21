import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import { toast } from 'sonner'
import { AlertTriangle, CalendarDays, ChevronRight, ClipboardCheck, MapPin, SearchIcon, UserRound, X } from 'lucide-react'
import Pagination from '@mui/material/Pagination'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Header } from '@/layouts/header'
import { Main } from '@/layouts/main'
import {
    AUDIT_STATUS,
    AUDIT_TYPES,
    AUDIT_URGENCY,
    auditTypeLabel,
    formatDate,
    timeAgo,
} from './auditLabels'
import '../products/Produits.css'
import '@/styles/list-page.css'
import './Audits.css'

const PER_PAGE = 12

function Audits() {
    // ==========================================
    // Demandes d'audit + filtres
    // ==========================================
    const navigate = useNavigate()

    const [audits, setAudits] = useState([])
    const [loading, setLoading] = useState(true)

    const [search, setSearch] = useState('')
    const [status, setStatus] = useState('all')
    const [urgency, setUrgency] = useState('all')
    const [auditType, setAuditType] = useState('all')
    const [date, setDate] = useState('')

    const [pagination, setPagination] = useState({
        currentPage: 1,
        auditsPerPage: PER_PAGE,
        totalAudits: 0,
        totalPages: 0,
    })

    // ==========================================
    // Récupération des demandes (GET /audit-requests)
    // ==========================================
    const getAudits = async (page = 1) => {
        setLoading(true)
        try {
            const token = localStorage.getItem('token')
            const response = await axios.get(`${import.meta.env.VITE_API_URL}/audit-requests`, {
                headers: { Authorization: `Bearer ${token}` },
                params: {
                    page,
                    limit: PER_PAGE,
                    search,
                    date,
                    // "all" : pas de filtre
                    ...(status === 'all' ? {} : { status }),
                    ...(urgency === 'all' ? {} : { urgency }),
                    ...(auditType === 'all' ? {} : { auditType }),
                },
            })

            setAudits(response.data.data || [])
            setPagination(
                response.data.pagination || {
                    currentPage: page,
                    auditsPerPage: PER_PAGE,
                    totalAudits: 0,
                    totalPages: 0,
                }
            )
        } catch (error) {
            toast.error(error.response?.data?.message || "Impossible de récupérer les demandes d'audit.")
        } finally {
            setLoading(false)
        }
    }

    // recharge (page 1) à chaque changement de filtre
    useEffect(() => {
        getAudits(1)
    }, [search, status, urgency, auditType, date])

    // ouvre la page de détail
    const openDetail = (audit) => navigate(`/audits/${audit._id}`)

    const total = pagination.totalAudits || 0

    return (
        <>
            <Header />
            <Main>
                {/* Titre */}
                <div className="produits__top">
                    <div>
                        <h1 className="produits__title">Demandes d'audit</h1>
                        <p className="produits__subtitle">
                            {total} demande{total > 1 ? 's' : ''} d'audit envoyée{total > 1 ? 's' : ''} depuis le site.
                        </p>
                    </div>
                </div>

                {/* Barre d'outils : recherche + filtres */}
                <div className="devis__toolbar audits__toolbar">
                    <div className="produits__search">
                        <SearchIcon className="produits__search-icon" />
                        <Input
                            type="text"
                            placeholder="Entreprise, nom, email ou téléphone..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="produits__search-input"
                        />
                        {search && (
                            <button
                                type="button"
                                className="produits__search-clear"
                                onClick={() => setSearch('')}
                                aria-label="Effacer la recherche"
                            >
                                <X />
                            </button>
                        )}
                    </div>

                    {/* Statut */}
                    <Select value={status} onValueChange={setStatus}>
                        <SelectTrigger className="audits__filter">
                            <SelectValue placeholder="Statut" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Tous les statuts</SelectItem>
                            {Object.entries(AUDIT_STATUS).map(([value, label]) => (
                                <SelectItem key={value} value={value}>
                                    <span className={`audit-status__dot audit-status--${value}`} />{label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    {/* Urgence */}
                    <Select value={urgency} onValueChange={setUrgency}>
                        <SelectTrigger className="audits__filter">
                            <SelectValue placeholder="Urgence" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Toutes les urgences</SelectItem>
                            {Object.entries(AUDIT_URGENCY).map(([value, label]) => (
                                <SelectItem key={value} value={value}>{label}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    {/* Type d'audit */}
                    <Select value={auditType} onValueChange={setAuditType}>
                        <SelectTrigger className="audits__filter audits__filter--wide">
                            <SelectValue placeholder="Type d'audit" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Tous les types</SelectItem>
                            {Object.entries(AUDIT_TYPES).map(([value, label]) => (
                                <SelectItem key={value} value={value}>{label}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    {/* Date de réception */}
                    <div className="devis__date-filter">
                        <Input
                            type="date"
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                            className="devis__date-input"
                            aria-label="Filtrer par date"
                        />
                        {date && (
                            <button
                                type="button"
                                className="devis__date-clear"
                                onClick={() => setDate('')}
                                aria-label="Réinitialiser la date"
                                title="Réinitialiser"
                            >
                                <X />
                            </button>
                        )}
                    </div>
                </div>

                {/* Liste des demandes */}
                {loading ? (
                    <p className="audits__empty">Chargement des demandes...</p>
                ) : audits.length === 0 ? (
                    <div className="audits__empty">
                        <ClipboardCheck />
                        <p>Aucune demande d'audit ne correspond à votre recherche.</p>
                    </div>
                ) : (
                    <div className="audits__list">
                        {/* En-têtes de colonnes */}
                        <div className="audit-row audit-row--header" aria-hidden="true">
                            <span>Entreprise</span>
                            <span>Type d'audit</span>
                            <span>Assigné à</span>
                            <span>Wilaya</span>
                            <span>Reçue</span>
                            <span>Statut</span>
                            <span />
                        </div>

                        {audits.map((audit) => {
                            const types = audit.auditTypes || []
                            const isUrgent = audit.urgency === 'urgente' || audit.urgency === 'critique'
                            // personne en charge (objet grâce au populate du backend)
                            const assignee = typeof audit.assignedTo === 'object' ? audit.assignedTo : null
                            const assigneeName = assignee
                                ? `${assignee.firstName || ''} ${assignee.lastName || ''}`.trim() || assignee.email
                                : null
                            const initials = (audit.companyName || '?')
                                .split(/\s+/)
                                .slice(0, 2)
                                .map((word) => word[0])
                                .join('')
                                .toUpperCase()

                            return (
                                <div
                                    role="button"
                                    tabIndex={0}
                                    key={audit._id}
                                    className={`audit-row audit-row--${audit.urgency}`}
                                    onClick={() => openDetail(audit)}
                                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && openDetail(audit)}
                                >
                                    {/* Entreprise + contact */}
                                    <div className="audit-row__who">
                                        <div className="audit-row__avatar">{initials}</div>
                                        <div className="min-w-0">
                                            <div className="audit-row__company">
                                                <span>{audit.companyName}</span>
                                                {isUrgent && (
                                                    <span className={`audit-urgency audit-urgency--${audit.urgency}`}>
                                                        <AlertTriangle />{AUDIT_URGENCY[audit.urgency]}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="audit-row__contact">
                                                <span>{audit.firstName} {audit.lastName}</span>
                                                <span className="audit-row__sep">·</span>
                                                <a
                                                    href={`tel:${audit.phone}`}
                                                    onClick={(e) => e.stopPropagation()}
                                                    className="audit-row__phone"
                                                >
                                                    {audit.phone}
                                                </a>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Type d'audit */}
                                    <div className="audit-row__types">
                                        {types.slice(0, 2).map((type) => (
                                            <span key={type} className="audit-chip">{auditTypeLabel(type, audit)}</span>
                                        ))}
                                        {types.length > 2 && (
                                            <span className="audit-chip audit-chip--more">+{types.length - 2}</span>
                                        )}
                                    </div>

                                    {/* Assigné à */}
                                    <span className={`audit-row__assignee ${assigneeName ? '' : 'audit-row__assignee--none'}`}>
                                        {assigneeName ? (
                                            <>
                                                <span className="audit-row__assignee-avatar">
                                                    {`${assignee.firstName?.[0] || ''}${assignee.lastName?.[0] || ''}`.toUpperCase() || '?'}
                                                </span>
                                                <span className="truncate">{assigneeName}</span>
                                            </>
                                        ) : (
                                            <>
                                                <UserRound className="audit-row__cell-icon audit-row__cell-icon--always" />
                                                Non assigné
                                            </>
                                        )}
                                    </span>

                                    {/* Wilaya */}
                                    <span className="audit-row__cell audit-row__cell--place">
                                        <MapPin className="audit-row__cell-icon" />
                                        {audit.site?.wilaya || '—'}
                                    </span>

                                    {/* Date de réception */}
                                    <span className="audit-row__cell audit-row__cell--date" title={`Reçue le ${formatDate(audit.createdAt)}`}>
                                        <CalendarDays className="audit-row__cell-icon" />
                                        {timeAgo(audit.createdAt)}
                                    </span>

                                    {/* Statut */}
                                    <span className="audit-state">
                                        <span className={`audit-status__dot audit-status--${audit.status}`} />
                                        {AUDIT_STATUS[audit.status] || audit.status}
                                    </span>

                                    <ChevronRight className="audit-row__chevron" />
                                </div>
                            )
                        })}
                    </div>
                )}

                {pagination.totalPages > 1 && (
                    <div className="produitback-pagination">
                        <Pagination
                            count={pagination.totalPages}
                            page={pagination.currentPage}
                            onChange={(event, page) => getAudits(page)}
                            color="primary"
                        />
                    </div>
                )}

            </Main>
        </>
    )
}

export default Audits
