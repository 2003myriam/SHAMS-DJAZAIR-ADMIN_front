// Sidebar de texte (Sidebar2) : liens de la section choisie dans Sidebar1.
import { Menu, MenuItem, Sidebar } from 'react-pro-sidebar'
import { Link, useLocation } from 'react-router-dom'
import { useSidebar } from '@/components/ui/sidebar'
import { findActiveItem, sidebarItems } from '@/layouts/data/sidebar-data'
import { useAuthStore } from '@/stores/auth-store'
import './sidebar2.css'

// Sidebar de texte : liens de la section choisie dans Sidebar1
export function Sidebar2({ selected, commandesCount, devisCount, demandesCount, auditsCount, todoCount }) {
  const { pathname } = useLocation()
  // ouverture / fermeture gérées par le SidebarProvider
  // (bouton du header, Ctrl+B)
  const { open, openMobile, isMobile, setOpenMobile } = useSidebar()

  const active = findActiveItem(pathname)?.key
  const isOpen = isMobile ? openMobile : open

  const role = useAuthStore((s) => s.auth.user?.role)
  // (la recherche se fait avec la barre du header / Ctrl+K)
  const items = sidebarItems(selected, role)

  return (
    <Sidebar
      className='app-sidebar2'
      collapsed={!isOpen}
      collapsedWidth='0px'
      width='220px'
    >
      {/* le sidebar */}
      <Menu className='app-sidebar2__nav'>
        {items.map((item) => (
          <MenuItem
            key={item.key}
            active={active === item.key}
            component={<Link to={item.path} />}
            onClick={() => isMobile && setOpenMobile(false)}
          >
            <p>{item.label}</p>
            {/* Affichage de nombre de notif */}
            {item.key === 'Orders' && commandesCount > 0 && (
              <span className="notification-badge">{commandesCount}</span>
            )}

            {item.key === 'quote' && devisCount > 0 && (
              <span className="notification-badge">{devisCount}</span>
            )}

            {item.key === 'Pipeline' && demandesCount > 0 && (
              <span className="notification-badge">{demandesCount}</span>
            )}

            {item.key === 'InterventionsToDo' && todoCount > 0 && (
              <span className="notification-badge">{todoCount}</span>
            )}

            {item.key === 'audit' && auditsCount > 0 && (
              <span className="notification-badge">{auditsCount}</span>
            )}
          </MenuItem>
        ))}
      </Menu>
    </Sidebar>
  )
}
