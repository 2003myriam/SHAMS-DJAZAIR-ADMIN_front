// Volet RH (29/12) : libellés et petits outils communs à « Mon espace RH » et « Gestion RH ».
import axios from 'axios'
import { toast } from 'sonner'
import { API, authHeaders } from '../demandes/pipeline'
import { errorMessage } from '../finance/common'

export const REQUEST_KINDS = {
  attestation_travail: 'Attestation de travail', attestation_salaire: 'Attestation de salaire', releve_emoluments: 'Relevé des émoluments', autre: 'Autre document',
}
export const REQUEST_STATUS = {
  en_attente: ['En attente', 'invoice-state--partial'], prete: ['Prêt', 'invoice-state--paid'], refusee: ['Refusée', 'invoice-state--late'], annulee: ['Annulée', ''],
}
export const SICK_STATUS = {
  declare: ['Déclaré', 'invoice-state--partial'], recu: ['Certificat reçu', 'invoice-state--paid'], annule: ['Annulé', ''],
}
export const CONTRACTS = { cdi: 'CDI', cdd: 'CDD', stage: 'Stage', autre: 'Autre' }
export const ROLE_LABELS = { admin: 'Administrateur', sales_manager: 'Responsable commercial', sales: 'Commercial', engineer: 'Ingénieur', comptable: 'Comptable', rh: 'RH' }
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
export const monthLabel = (m) => (m ? `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}` : '')
export const frDay = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '—')
export const todayDZ = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers' }).format(new Date())
export const fullName = (u) => (u ? `${u.firstName} ${u.lastName}` : '')

export const State = ({ map, value }) => {
  const [label, tone] = map[value] || [value, '']
  return <span className={`invoice-state ${tone}`}>{label}</span>
}

export const api = {
  get: (p) => axios.get(`${API}${p}`, { headers: authHeaders() }),
  send: (method, p, body) => axios({ method, url: `${API}${p}`, data: body, headers: authHeaders() }),
  // envoi d'un fichier (multipart) avec des champs
  upload: (method, p, file, fields = {}) => {
    const f = new FormData()
    for (const [k, v] of Object.entries(fields)) if (v != null) f.append(k, v)
    if (file) f.append('file', file)
    return axios({ method, url: `${API}${p}`, data: f, headers: authHeaders() })
  },
}

// lance une action ; affiche le message du serveur ; renvoie true si c'est passé
export const run = async (fn, fallback = 'Opération impossible.') => {
  try {
    const r = await fn()
    if (r?.data?.message) toast.success(r.data.message)
    return r || true
  } catch (error) {
    toast.error(errorMessage(error, fallback))
    return false
  }
}
