// Point d'entrée de l'application : active le thème (clair / sombre) puis affiche <App />.
import { StrictMode } from 'react'
import ReactDOM from 'react-dom/client'
import axios from 'axios'
import { ThemeProvider } from './context/theme-provider'
import { useAuthStore } from './stores/auth-store'
import App from './App'
import { watchBrowserErrors } from './lib/errorReport'
// Styles globaux
import './styles/index.css'

// Jeton de connexion ajouté à toutes les requêtes vers NOTRE API (et seulement elle) :
// certaines routes publiques (ex : liste des produits) donnent plus d'informations à l'équipe.
const API_URL = String(import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')
axios.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  const url = String(config.url || '')
  const toOurApi = API_URL && (url === API_URL || url.startsWith(API_URL + '/'))
  if (token && toOurApi && !config.headers?.Authorization) {
    config.headers = config.headers || {}
    config.headers.Authorization = `Bearer ${token}`
  }
  // page ouverte : gardée dans le journal des erreurs si le serveur échoue
  if (toOurApi) {
    config.headers = config.headers || {}
    config.headers['X-Page'] = window.location.pathname
  }
  return config
})
watchBrowserErrors()

// Session expirée pendant qu'on travaille (le serveur répond 401) : retour à la connexion,
// puis retour automatique à la même page (?redirect=). Avant, la page affichait seulement des erreurs.
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    // mot de passe temporaire pas encore remplacé : le serveur refuse tout le reste (403)
    if (
      error.response?.status === 403 &&
      String(error.response.data?.message || '').includes('mot de passe temporaire') &&
      !window.location.pathname.startsWith('/change-password')
    ) {
      window.location.assign('/change-password')
      return Promise.reject(error)
    }
    const onSignIn = window.location.pathname.startsWith('/sign-in')
    const isLogin = String(error.config?.url || '').includes('/login')
    if (error.response?.status === 401 && localStorage.getItem('token') && !onSignIn && !isLogin) {
      localStorage.removeItem('token')
      useAuthStore.getState().auth.reset()
      // compte supprimé par l'admin (message de verifyToken) : pas de retour à la page précédente
      if (String(error.response.data?.message || '').includes('supprimé')) {
        window.location.assign('/sign-in?deleted=1')
        return Promise.reject(error)
      }
      const current = window.location.pathname + window.location.search
      window.location.assign(`/sign-in?expired=1&redirect=${encodeURIComponent(current)}`)
    }
    return Promise.reject(error)
  }
)

ReactDOM.createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </StrictMode>
)
