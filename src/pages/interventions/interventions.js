// Libellés et outils des interventions des ingénieurs.
// Les clés doivent être les mêmes que dans le backend (models/Intervention.ts).
import axios from 'axios'
import { toast } from 'sonner'
import { API, authHeaders } from '../demandes/pipeline'

// catégories (+ une couleur douce, utilisée dans le calendrier)
export const CATEGORIES = [
  { key: 'etude', label: 'Étude', color: '#6366f1' },
  { key: 'realisation', label: 'Réalisation', color: '#0d9488' },
  { key: 'maintenance_preventive', label: 'Maintenance préventive', color: '#16a34a' },
  { key: 'diagnostic', label: 'Diagnostic', color: '#d97706' },
  { key: 'robotique', label: 'Robotique', color: '#7c3aed' },
  { key: 'visite_technique', label: 'Visite technique avant devis', color: '#0284c7' },
  { key: 'installation', label: 'Installation / Mise en service', color: '#059669' },
  { key: 'maintenance_corrective', label: 'Maintenance corrective / Dépannage', color: '#ea580c' },
  { key: 'automatisme', label: 'Automatisme & programmation', color: '#4f46e5' },
  { key: 'audit_energetique', label: 'Audit énergétique', color: '#ca8a04' },
  { key: 'controle_mesures', label: 'Contrôle & mesures', color: '#0891b2' },
  { key: 'mise_a_niveau', label: 'Mise à niveau / Rénovation', color: '#9333ea' },
  { key: 'sav_garantie', label: 'SAV / Garantie', color: '#db2777' },
  { key: 'assistance_distance', label: 'Assistance à distance', color: '#64748b' },
  { key: 'formation', label: 'Formation client', color: '#2563eb' },
  { key: 'autre', label: 'Autre', color: '#78716c' },
]
export const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label]))
export const categoryLabel = (intervention) =>
  intervention.category === 'autre' && intervention.categoryDetail
    ? intervention.categoryDetail
    : CATEGORY_LABELS[intervention.category] || intervention.category

export const STATUS_LABELS = {
  en_attente_validation: "En attente de l'admin",
  planifiee: 'Planifiée',
  a_reprogrammer: 'À reprogrammer',
  en_cours: 'En cours',
  accomplie: 'Accomplie',
  cloturee: 'Clôturée',
  annulee: 'Annulée',
}

// motifs d'un report ou d'une annulation
export const REASONS = {
  client_indisponible: 'Client indisponible',
  manque_materiel: 'Manque de matériel',
  diagnostic_insuffisant: 'Diagnostic client insuffisant',
  acces_impossible: 'Accès au site impossible',
  meteo: 'Conditions météo',
  materiel_non_conforme: 'Matériel client non conforme',
  annulee_par_client: 'Annulée par le client',
  ingenieur_indisponible: 'Ingénieur indisponible',
  autre: 'Autre',
}

// durées proposées en un clic dans le formulaire
export const DURATIONS = [
  { key: '1h', label: '1 h', start: null, hours: 1 },
  { key: '2h', label: '2 h', start: null, hours: 2 },
  { key: 'matin', label: 'Matinée', start: '08:00', end: '12:00' },
  { key: 'aprem', label: 'Après-midi', start: '13:00', end: '17:00' },
  { key: 'journee', label: 'Journée', start: '08:00', end: '17:00' },
]

// "2027-03-01" + "09:00" -> Date (heure locale du navigateur)
export const toDate = (day, time) => (day && time ? new Date(`${day}T${time}`) : null)
export const pad = (n) => String(n).padStart(2, '0')
export const toDayInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const toTimeInput = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
export const addHours = (time, hours) => {
  const [h, m] = time.split(':').map(Number)
  const total = Math.min(23 * 60 + 59, h * 60 + m + hours * 60)
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`
}

const dayFmt = { weekday: 'long', day: 'numeric', month: 'long' }
const timeFmt = { hour: '2-digit', minute: '2-digit' }
// "lundi 1 mars, 09:00 – 12:00" ou "du lundi 1 mars 08:00 au mercredi 3 mars 17:00"
export const formatSlot = (start, end) => {
  const s = new Date(start)
  const e = new Date(end)
  const sameDay = s.toDateString() === e.toDateString()
  if (sameDay) {
    return `${s.toLocaleDateString('fr-FR', dayFmt)}, ${s.toLocaleTimeString('fr-FR', timeFmt)} – ${e.toLocaleTimeString('fr-FR', timeFmt)}`
  }
  return `du ${s.toLocaleDateString('fr-FR', dayFmt)} ${s.toLocaleTimeString('fr-FR', timeFmt)} au ${e.toLocaleDateString('fr-FR', dayFmt)} ${e.toLocaleTimeString('fr-FR', timeFmt)}`
}

export const personName = (u) => (u ? `${u.firstName || ''} ${u.lastName || ''}`.trim() : '')

export const sizeLabel = (bytes) =>
  bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} Mo` : `${Math.max(1, Math.round(bytes / 1024))} Ko`

// le rapport est privé : on le télécharge avec le token (pas de lien public)
export const downloadReportFile = async (interventionId, file) => {
  try {
    const res = await axios.get(`${API}/interventions/${interventionId}/report/${file._id}`, {
      headers: authHeaders(),
      responseType: 'blob',
    })
    const url = URL.createObjectURL(res.data)
    const a = document.createElement('a')
    a.href = url
    a.download = file.originalName
    a.click()
    URL.revokeObjectURL(url)
  } catch {
    toast.error('Impossible de télécharger le fichier.')
  }
}
