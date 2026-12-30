// Context des notifications : connexion Socket.IO + liste des notifications reçues.
// Accessible dans n'importe quel composant avec useNotifications().
import { createContext, useContext, useEffect, useState } from 'react'
import io from 'socket.io-client'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'

// Le "conteneur" partagé : par défaut, une liste vide
const NotificationsContext = createContext([])
// Signal pour recharger les compteurs de notifications non lues (sidebars)
const UnreadRefreshContext = createContext({ unreadVersion: 0, refreshUnread: () => { } })

export function NotificationsProvider({ children }) {
    const [notifications, setNotifications] = useState([])
    // change à chaque fois que les notifications lues / non lues changent
    const [unreadVersion, setUnreadVersion] = useState(0)
    const refreshUnread = () => setUnreadVersion((v) => v + 1)

    // le token de la personne connectée : il permet de recevoir aussi ses notifications personnelles
    // (ex : l'ingénieur affecté à une intervention). Connexion / déconnexion -> on se reconnecte.
    const accessToken = useAuthStore((s) => s.auth.accessToken)

    // ==== AFFICHAGE DES NOTIFICATIONS ========
    useEffect(() => {
        // socket io doit se connecter au backend
        const token = accessToken || localStorage.getItem('token') || ''
        const socket = io(import.meta.env.VITE_API_URL, token ? { auth: { token } } : {})

        // connect est un événement interne de Socket.IO :
        // il signifie juste « je suis connecté ». Il ne transporte aucune donnée
        socket.on('connect', () => {
            console.log('Connecté à Socket.IO :', socket.id)
            // après une coupure, on récupère les notifications manquées
            refreshUnread()
        })

        // On écoute l'événement envoyé par le serveur
        socket.on('notification', (data) => {
            toast.info(data.message, {
                // ne disparaît pas toute seule
                closeButton: true,   // bouton pour la fermer   
                duration: 8000, //disparaît après 8 secondes

            })
            // on ajoute la notification à la liste (la plus récente en premier)
            setNotifications((prev) => [data, ...prev])
            // nouvelle notification non lue : les compteurs doivent augmenter
            refreshUnread()
        })

        // l'admin vient de supprimer ce compte : déconnexion immédiate
        socket.on('account-deleted', () => {
            localStorage.removeItem('token')
            useAuthStore.getState().auth.reset()
            window.location.assign('/sign-in?deleted=1')
        })

        socket.on('connect_error', (error) => {
            console.error('Erreur Socket.IO :', error.message)
        })

        // quand le composant est démonté, on ferme la connexion
        // pour éviter les connexions en double
        return () => {
            socket.off('notification')
            socket.off('account-deleted')
            socket.disconnect()
        }
    }, [accessToken])

    // On rend la liste des notifications disponible à tous les composants enfants
    return (
        <NotificationsContext.Provider value={notifications}>
            <UnreadRefreshContext.Provider value={{ unreadVersion, refreshUnread }}>
                {children}
            </UnreadRefreshContext.Provider>
        </NotificationsContext.Provider>
    )
}

// Raccourci pour lire les notifications dans un composant (ex : Header)
export function useNotifications() {
    return useContext(NotificationsContext)
}

// Raccourci pour recharger les compteurs (refreshUnread) ou réagir à leur changement (unreadVersion)
export function useUnreadRefresh() {
    return useContext(UnreadRefreshContext)
}