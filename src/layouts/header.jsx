// En-tête en haut des pages : bouton sidebar, barre de recherche (Ctrl+K), contenu de la page, bouton dark mode.
import { useAuthStore } from '@/stores/auth-store'
import { hasPermission } from '@/config/haspermission'
import { useEffect, useState } from 'react'
import axios from 'axios'
import { Separator } from '@/components/ui/separator'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { CiBellOn } from "react-icons/ci";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { useUnreadRefresh } from '@/context/NotificationsContext'
import '@/context/notifications.css'
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

// étiquette + page ouverte au clic, selon le type de notification
const TYPE_LABELS = { commande: 'Commande', demande: 'Demande', devis: 'Devis', audit: 'Audit', intervention: 'Intervention', rh: 'RH' }
const notifLink = (notif) => {
  if (notif.type === 'rh') return hasPermission(useAuthStore.getState().auth.user?.role, 'hr', 'read') ? '/rh' : '/mon-espace-rh'
  const id = notif.relatedId?._id || notif.relatedId
  if (!id) return '/notification'
  if (notif.type === 'intervention') return `/interventions/${id}`
  if (notif.type === 'demande') return `/demandes/${id}`
  if (notif.type === 'audit') return `/audits/${id}`
  // commandes et devis : la liste s'ouvre avec une recherche, et la ligne est surlignée (?id=)
  if (notif.type === 'commande') return `/commande?id=${id}&search=${encodeURIComponent(notif.relatedId?.orderNumber || '')}`
  if (notif.type === 'devis') return `/devis?id=${id}&search=${encodeURIComponent(notif.relatedId?.email || '')}`
  return '/notification'
}

export function Header({ children }) {
  // Les notifications NON LUES enregistrées côté serveur (générales + personnelles).
  // Avant, la cloche ne montrait que celles reçues en direct pendant la session :
  // un ingénieur qui se connectait après la création de son intervention ne voyait rien.
  const { unreadVersion, refreshUnread } = useUnreadRefresh()
  const [unread, setUnread] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (!token) return
    let cancelled = false
    axios
      .get(`${import.meta.env.VITE_API_URL}/notification`, {
        params: { isRead: false, page: 1, limit: 8 },
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((res) => {
        if (cancelled) return
        setUnread(res.data.data || [])
        setUnreadCount(res.data.pagination?.totalnotifs ?? (res.data.data || []).length)
      })
      .catch(() => { })
    return () => { cancelled = true }
  }, [unreadVersion])

  // clic sur une notification : elle passe en lue, puis on ouvre la page liée
  const markRead = (notif) => {
    axios
      .patch(`${import.meta.env.VITE_API_URL}/notification/${notif._id}/read`, { isRead: true }, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      })
      .then(() => refreshUnread())
      .catch(() => { })
  }

  return (
    <header className='header'>
      <SidebarTrigger variant='outline' />
      <Separator orientation='vertical' className='header__separator' />
      <Search />
      {/* contenu propre à la page (optionnel) */}
      <div className='header__content'>{children}</div>
      {/* Notification */}
      <Popover>
        <PopoverTrigger className='notif-bell'><CiBellOn /></PopoverTrigger> {/*  on clique sur la cloche on obtiens les notifs */}
        {unreadCount > 0 && <p className='notif-badge'> {unreadCount} </p>}
        <PopoverContent align='end' className='notif-popover'>
          <PopoverHeader className='notif-header'>
            <PopoverTitle className='notif-title'>Notifications</PopoverTitle>
            <PopoverDescription className='notif-description'>
              {unreadCount > 0 ? `${unreadCount} notification(s) non lue(s).` : 'Aucune notification non lue.'}
            </PopoverDescription>
          </PopoverHeader>

          {unread.map((notification) => (
            <Link
              key={notification._id}
              to={notifLink(notification)}
              className='notif-item'
              onClick={() => markRead(notification)}
            >
              <p className='notif-item__type'>{TYPE_LABELS[notification.type] || notification.type}</p>
              <p className='notif-item__message'>{notification.message}</p>
            </Link>
          ))}
          <Link to="/notification" className='notif-footer'>
            Ouvrir le centre de notification <ArrowRight />
          </Link>
        </PopoverContent>

      </Popover>
      <ThemeSwitch />
      {/* Profil : paramètres + déconnexion */}
      <ProfileDropdown />
    </header>
  )
}
