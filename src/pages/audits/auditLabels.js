// Libellés en français des valeurs du modèle AuditRequest (backend)

export const AUDIT_STATUS = {
    nouveau: "Nouveau",
    contacte: "Contacté",
    planifie: "Planifié",
    en_cours: "En cours",
    rapport_envoye: "Rapport envoyé",
    termine: "Terminé",
    annule: "Annulé",
}

export const AUDIT_URGENCY = {
    normale: "Normale",
    urgente: "Urgente",
    critique: "Critique",
}

export const AUDIT_TYPES = {
    solaire_photovoltaique: "Solaire photovoltaïque",
    electricite_industrielle: "Électricité industrielle",
    automatisation_robotique: "Automatisation & robotique",
    batiment_domotique: "Bâtiment & domotique",
    maintenance_electronique: "Maintenance électronique",
    mecanique_chaudronnerie: "Mécanique & chaudronnerie",
    autre: "Autre",
}

export const AUDIT_OBJECTIVES = {
    reduire_couts_energetiques: "Réduire les coûts énergétiques",
    autoconsommation_solaire: "Autoconsommation solaire",
    decarbonation: "Décarbonation",
    fiabiliser_reduire_pannes: "Fiabiliser / réduire les pannes",
    maintenance_predictive: "Maintenance prédictive",
    moderniser_migrer: "Moderniser / migrer",
    augmenter_productivite: "Augmenter la productivité",
    supervision_digitalisation: "Supervision & digitalisation",
    mise_en_conformite: "Mise en conformité",
    reparer_plutot_remplacer: "Réparer plutôt que remplacer",
}

export const EQUIPMENT_AGE = {
    moins_5_ans: "Moins de 5 ans",
    "5_10_ans": "5 à 10 ans",
    "10_20_ans": "10 à 20 ans",
    plus_20_ans: "Plus de 20 ans",
}

// Date courte (ex : 26 nov. 2026)
export const formatDate = (date) =>
    date
        ? new Date(date).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })
        : "—"

// Date longue (ex : 26 novembre 2026)
export const formatLongDate = (date) =>
    date
        ? new Date(date).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })
        : "—"

// Date relative (ex : "Aujourd'hui", "Hier", "Il y a 3 jours"), puis date courte au-delà d'une semaine
export const timeAgo = (date) => {
    if (!date) return "—"
    const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
    const days = Math.round((startOfDay(new Date()) - startOfDay(new Date(date))) / 86400000)
    if (days <= 0) return "Aujourd'hui"
    if (days === 1) return "Hier"
    if (days < 7) return `Il y a ${days} jours`
    return formatDate(date)
}

// Libellé d'un type d'audit ("autre" -> précision du client si elle existe)
export const auditTypeLabel = (type, audit) =>
    type === "autre" && audit?.otherAuditType ? `Autre : ${audit.otherAuditType}` : AUDIT_TYPES[type] || type

// Secteur d'activité (liste ou saisi par le client)
export const sectorLabel = (audit) =>
    audit?.activitySectorId?.name || audit?.otherActivitySector || null
