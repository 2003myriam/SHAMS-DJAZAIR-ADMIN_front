// Mise en page principale : les 2 sidebars à gauche et la page affichée à droite.
// Elle entoure toutes les pages internes (voir App.jsx) : c'est donc ici qu'on
// vérifie que l'utilisateur est connecté avant d'afficher quoi que ce soit.
import { PdfMarksDialog } from '@/lib/pdfMarks'
import { useEffect } from 'react'
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import { getCookie } from '@/lib/cookies'
import { useAuthStore } from '@/stores/auth-store'
import { SearchProvider } from '@/context/search-provider'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { SidebarGeneral } from '@/layouts/sidebar/sidebar-general'
import { hasPermission } from '@/config/haspermission'
import { ErrorBoundary } from '@/components/error-boundary'
import { routePermission } from '@/config/routePermissions'
import './layouts.css'

// Le token est-il encore valable ?
// Un JWT a 3 parties séparées par des points : en-tête.contenu.signature.
// Le contenu (2e partie) est du JSON encodé en base64url ; il contient "exp",
// la date d'expiration en secondes. On la compare à l'heure actuelle.
// (La vraie vérification, celle de la signature, reste faite par le backend
// à chaque appel : ici on évite seulement d'afficher le dashboard pour rien.)
function isTokenValid(token) {
  if (!token) return false
  try {
    const payload = token.split('.')[1]
    // base64url → base64 classique, puis décodage
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    const { exp } = JSON.parse(json)
    // pas de date d'expiration dans le token : on le considère valable
    if (!exp) return true
    return exp * 1000 > Date.now()
  } catch {
    // token abîmé ou illisible
    return false
  }
}

// page ouverte sans le droit nécessaire
function AccessDenied() {
  return (
    <div className='flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center'>
      <h1 className='text-xl font-semibold'>Accès refusé</h1>
      <p className='max-w-md text-sm text-muted-foreground'>Votre rôle ne donne pas accès à cette page. Si vous en avez besoin, demandez à l'administrateur.</p>
      <Link to='/' className='text-sm font-medium underline'>Retour à Ma journée</Link>
    </div>
  )
}

export function AuthenticatedLayout() {
  const location = useLocation()
  const role = useAuthStore((s) => s.auth.user?.role)
  const needed = routePermission(location.pathname)
  const allowed = !needed || hasPermission(role, needed[0], needed[1])

  // état ouvert / fermé de la sidebar, mémorisé dans un cookie
  const defaultOpen = getCookie('sidebar_state') !== 'false'

  // ===== Protection des pages internes =====
  // token enregistré par SignIn (localStorage) : présent et pas expiré ?
  const isLoggedIn = isTokenValid(localStorage.getItem('token'))

  // Pas connecté ou token expiré → on vide la session (token, utilisateur, cookie).
  // Fait dans un useEffect : on ne modifie pas le store pendant l'affichage.
  // ⚠️ On lit le store avec getState() au lieu de useAuthStore() : reset() crée un
  // nouvel objet "auth" ; si "auth" était une dépendance de l'effet, l'effet se
  // relancerait à chaque reset → boucle infinie (erreur React #185).
  useEffect(() => {
    if (!isLoggedIn) {
      localStorage.removeItem('token')
      useAuthStore.getState().auth.reset()
    }
  }, [isLoggedIn])

  if (!isLoggedIn) {
    // ?redirect= garde la page demandée : après la connexion, SignIn y renvoie
    const currentPath = location.pathname + location.search
    return (
      <Navigate
        to={`/sign-in?redirect=${encodeURIComponent(currentPath)}`}
        replace
      />
    )
  }

  return (
    // SearchProvider : menu de recherche (Ctrl+K)
    // SidebarProvider : ouverture / fermeture de la sidebar (bouton du header, Ctrl+B)
    <SearchProvider>
      <SidebarProvider defaultOpen={defaultOpen} className='app-layout'>
        <SidebarGeneral />
        {/* la page de la route actuelle s'affiche ici */}
        <SidebarInset>
          {/* une page qui plante affiche un message ; changer de page l'efface */}
          {allowed ? <ErrorBoundary page={location.pathname}><Outlet /></ErrorBoundary> : <AccessDenied />}
        </SidebarInset>
        <PdfMarksDialog />
      </SidebarProvider>
    </SearchProvider>
  )
}
