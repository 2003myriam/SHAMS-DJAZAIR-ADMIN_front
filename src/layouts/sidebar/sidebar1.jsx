// Sidebar d'icônes (Sidebar1) : logo et une icône par section.
// (la déconnexion est dans le menu profil du header)
import { Menu, MenuItem, Sidebar } from 'react-pro-sidebar'
import logo from '@/assets/logo.png'
import { useSidebar } from '@/components/ui/sidebar'
import { useLocation, useNavigate } from 'react-router-dom'
import { MENU_ITEMS, findActiveItem, firstPageOf, sectionHasItems } from '@/layouts/data/sidebar-data'
import { usePermission } from '@/hooks/usePermission'
import { useAuthStore } from '@/stores/auth-store'
import './sidebar1.css'

// Sidebar d'icônes : choisit la section affichée dans Sidebar2
export function Sidebar1({ selected, setSelected, totalCommandes, todoCount }) {
  const { isMobile, setOpen, setOpenMobile } = useSidebar()
  // la section Employés n'est visible que pour ceux qui peuvent créer un employé (admin)
  const canCreateEmployee = usePermission('employees', 'create')
  const role = useAuthStore((s) => s.auth.user?.role)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // + une section sans aucun lien autorisé pour ce rôle n'est pas affichée
  const menuItems = MENU_ITEMS.filter(
    (item) => (item.key !== 'Employees' || canCreateEmployee) && sectionHasItems(item.key, role)
  )

  const handleSelect = (key) => {
    setSelected(key)
    // ouvre la première page de la section (ex : Produits → Tous les produits),
    // sauf si on est déjà sur une page de cette section
    const first = firstPageOf(key, role)
    if (first && findActiveItem(pathname)?.parent !== key) navigate(first)
    // ouvre Sidebar2 si elle était fermée
    if (isMobile) setOpenMobile(true)
    else setOpen(true)
  }

  return (
    <>
      <Sidebar
        className='app-sidebar'
        width='72px'
        backgroundColor='transparent'
      >
        <div className='app-sidebar__brand'>
          <img src={logo} alt='Shams El Djazair' />
        </div>

        <Menu className='app-sidebar__nav'>
          {menuItems.map((item) => (
            <MenuItem
              key={item.key}
              icon={<item.icon size={21} />}
              active={selected === item.key}
              onClick={() => handleSelect(item.key)}
              data-label={item.label}
              aria-label={item.label}
              aria-current={selected === item.key ? 'page' : undefined}
            >
              {item.key === 'Orders' && totalCommandes > 0 && (
                <span className="notification-badge">{totalCommandes}</span>
              )}
              {item.key === 'Interventions' && todoCount > 0 && (
                <span className="notification-badge">{todoCount}</span>
              )}
            </MenuItem>
          ))}
        </Menu>
      </Sidebar>
    </>
  )
}
