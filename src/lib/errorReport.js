// Signale au serveur une page qui a planté dans le navigateur (Administration > Journal des erreurs).
// Rien de saisi n'est envoyé : seulement le message technique et la page ouverte.
import axios from 'axios'

const API_URL = String(import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')
const seen = new Map() // la même erreur n'est signalée qu'une fois par ouverture du dashboard

// renvoie la référence (ERR-…) ou null si le signalement est impossible
export const reportError = (error) => {
  if (!localStorage.getItem('token')) return Promise.resolve(null)
  const message = String(error?.message || error || 'Erreur inconnue').slice(0, 5000)
  const page = window.location.pathname
  const key = `${page}|${message}`
  if (!seen.has(key)) {
    seen.set(key, axios.post(`${API_URL}/error-logs/client`, { message, stack: String(error?.stack || '').slice(0, 20000), page })
      .then((r) => r.data.reference).catch(() => null))
  }
  return seen.get(key)
}

// erreurs hors de l'affichage (clic, calcul...). Les réponses du serveur (axios) sont déjà dans son journal.
export const watchBrowserErrors = () => {
  window.addEventListener('error', (e) => { if (e.error) reportError(e.error) })
  window.addEventListener('unhandledrejection', (e) => { if (e.reason instanceof Error && !e.reason.isAxiosError) reportError(e.reason) })
}
