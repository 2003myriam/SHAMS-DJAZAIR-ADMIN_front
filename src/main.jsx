// Point d'entrée de l'application : active le thème (clair / sombre) puis affiche <App />.
import { StrictMode } from 'react'
import ReactDOM from 'react-dom/client'
import axios from 'axios'
import { ThemeProvider } from './context/theme-provider'
import { useAuthStore } from './stores/auth-store'
import App from './App'
// Styles globaux
import './styles/index.css'

// Session expirée pendant qu'on travaille (le serveur répond 401) : retour à la connexion,
// puis retour automatique à la même page (?redirect=). Avant, la page affichait seulement des erreurs.
axios.interceptors.response.use(
  (response) => response,
  (error) => {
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
