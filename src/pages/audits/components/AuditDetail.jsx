import { Building2, ClipboardCheck, Cpu, Mail, MessageSquare, Phone, Target } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import {
    AUDIT_OBJECTIVES,
    AUDIT_STATUS,
    AUDIT_URGENCY,
    EQUIPMENT_AGE,
    auditTypeLabel,
    formatLongDate,
    sectorLabel,
} from '../auditLabels'
import './AuditDetail.css'

// Une ligne "libellé : valeur" (masquée si la valeur est vide)
function Row({ label, children }) {
    if (children === undefined || children === null || children === '') return null
    return (
        <div className="audit-detail__row">
            <dt>{label}</dt>
            <dd>{children}</dd>
        </div>
    )
}

// Un bloc avec titre + icône
function Section({ icon: Icon, title, children }) {
    return (
        <section className="audit-detail__section">
            <h3 className="audit-detail__section-title"><Icon />{title}</h3>
            {children}
        </section>
    )
}

function AuditDetail({ open, onOpenChange, audit }) {
    if (!audit) return null

    const installation = audit.installation || {}
    const site = audit.site || {}
    const initials = `${audit.firstName?.[0] || ''}${audit.lastName?.[0] || ''}`.toUpperCase() || '?'

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="audit-detail">
                {/* En-tête */}
                <DialogHeader className="audit-detail__header">
                    <div className="audit-detail__header-icon"><ClipboardCheck /></div>
                    <div className="min-w-0">
                        <DialogTitle>{audit.companyName}</DialogTitle>
                        <DialogDescription>Demande d'audit reçue le {formatLongDate(audit.createdAt)}</DialogDescription>
                    </div>
                </DialogHeader>

                <div className="audit-detail__badges">
                    <span className={`audit-status audit-status--${audit.status}`}>
                        {AUDIT_STATUS[audit.status] || audit.status}
                    </span>
                    <span className={`audit-urgency audit-urgency--${audit.urgency}`}>
                        Urgence : {AUDIT_URGENCY[audit.urgency] || audit.urgency}
                    </span>
                </div>

                <div className="audit-detail__body no-scrollbar">
                    {/* Contact */}
                    <div className="audit-detail__contact">
                        <div className="audit-detail__avatar">{initials}</div>
                        <div className="min-w-0">
                            <p className="audit-detail__name">{audit.firstName} {audit.lastName}</p>
                            {audit.jobTitle && <p className="audit-detail__job">{audit.jobTitle}</p>}
                        </div>
                        <div className="audit-detail__contact-links">
                            <a href={`mailto:${audit.email}`}><Mail />{audit.email}</a>
                            <a href={`tel:${audit.phone}`}><Phone />{audit.phone}</a>
                        </div>
                    </div>

                    {/* Entreprise & site */}
                    <Section icon={Building2} title="Entreprise & site">
                        <dl className="audit-detail__grid">
                            <Row label="Secteur d'activité">{sectorLabel(audit)}</Row>
                            <Row label="Effectif">{audit.employeesCount && `${audit.employeesCount} employés`}</Row>
                            <Row label="Wilaya">{site.wilaya}</Row>
                            <Row label="Ville">{site.city}</Row>
                            <Row label="Adresse">{site.address}</Row>
                        </dl>
                    </Section>

                    {/* Type d'audit + objectifs */}
                    <Section icon={Target} title="Besoin">
                        <p className="audit-detail__label">Type(s) d'audit</p>
                        <div className="audit-detail__chips">
                            {(audit.auditTypes || []).map((type) => (
                                <span key={type} className="audit-chip">{auditTypeLabel(type, audit)}</span>
                            ))}
                        </div>
                        {audit.objectives?.length > 0 && (
                            <>
                                <p className="audit-detail__label">Objectifs</p>
                                <div className="audit-detail__chips">
                                    {audit.objectives.map((obj) => (
                                        <span key={obj} className="audit-chip audit-chip--soft">
                                            {AUDIT_OBJECTIVES[obj] || obj}
                                        </span>
                                    ))}
                                </div>
                            </>
                        )}
                    </Section>

                    {/* Installation */}
                    <Section icon={Cpu} title="Installation">
                        <dl className="audit-detail__grid">
                            <Row label="Nombre d'équipements">{installation.equipmentCount}</Row>
                            <Row label="Ancienneté">{EQUIPMENT_AGE[installation.equipmentServiceYears]}</Row>
                            <Row label="Marques présentes">{installation.brands}</Row>
                            <Row label="Date souhaitée">{audit.preferredDate && formatLongDate(audit.preferredDate)}</Row>
                        </dl>
                        {installation.description && (
                            <div className="audit-detail__text">
                                <p className="audit-detail__label">Description</p>
                                <p>{installation.description}</p>
                            </div>
                        )}
                        {installation.knownIssues && (
                            <div className="audit-detail__text">
                                <p className="audit-detail__label">Problèmes constatés</p>
                                <p>{installation.knownIssues}</p>
                            </div>
                        )}
                    </Section>

                    {/* Message du client */}
                    {audit.message && (
                        <Section icon={MessageSquare} title="Message du client">
                            <p className="audit-detail__message">{audit.message}</p>
                        </Section>
                    )}

                    {/* Suivi interne */}
                    {(audit.assignedTo || audit.scheduledDate || audit.internalNotes) && (
                        <Section icon={ClipboardCheck} title="Suivi interne">
                            <dl className="audit-detail__grid">
                                <Row label="En charge">
                                    {audit.assignedTo && `${audit.assignedTo.firstName || ''} ${audit.assignedTo.lastName || ''}`.trim()}
                                </Row>
                                <Row label="Date d'audit">{audit.scheduledDate && formatLongDate(audit.scheduledDate)}</Row>
                            </dl>
                            {audit.internalNotes && (
                                <div className="audit-detail__text">
                                    <p className="audit-detail__label">Notes internes</p>
                                    <p>{audit.internalNotes}</p>
                                </div>
                            )}
                        </Section>
                    )}
                </div>

                <DialogFooter>
                    <DialogClose asChild>
                        <Button variant="outline" className="audit-detail__close">Fermer</Button>
                    </DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

export default AuditDetail
