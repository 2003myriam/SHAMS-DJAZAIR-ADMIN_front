// Données des sidebars : les sections (icônes) et les liens de chaque section.
// Pour ajouter un lien : l'ajouter dans MENU_ITEMS2 avec le bon "parent".
import { LayoutDashboard } from 'lucide-react'
import { AiOutlineProduct } from 'react-icons/ai'
import { FiBriefcase, FiCreditCard, FiFileText, FiSettings, FiShoppingCart, FiTool, FiUsers } from "react-icons/fi";
import { RiContactsBook2Line } from "react-icons/ri";
import { FaRegBell } from "react-icons/fa";
import { hasPermission } from '@/config/haspermission'
// Sidebar 1 : les icônes (une icône = une section), dans l'ordre d'une affaire :
// vendre -> acheter -> réaliser -> encaisser, puis les référentiels et l'administration.
// roles : rôles qui voient la section (absent = tous) ; une section sans lien autorisé n'est pas affichée.
const SALES = ['admin', 'sales_manager', 'sales']
export const MENU_ITEMS = [
  { key: 'dashboard', label: 'Ma journée', icon: LayoutDashboard },
  { key: 'Orders', label: 'Ventes', icon: FiFileText, roles: SALES },
  { key: 'Purchases', label: 'Achats', icon: FiShoppingCart, roles: [...SALES, 'comptable'] },
  { key: 'Interventions', label: 'Interventions', icon: FiTool, roles: [...SALES, 'engineer'] },
  { key: 'Finance', label: 'Finance', icon: FiCreditCard, roles: [...SALES, 'comptable'] },
  { key: 'Customers', label: 'Clients', icon: FiUsers, roles: [...SALES, 'comptable'] },
  { key: 'Products', label: 'Catalogue', icon: AiOutlineProduct, roles: [...SALES, 'engineer'] },
  // RH (29/12) : tout employé a son espace ; la gestion est réservée à l'admin et au RH
  { key: 'RH', label: 'RH', icon: FiBriefcase },
  { key: 'Contacts', label: 'Adresses utiles', icon: RiContactsBook2Line },
  { key: 'Parametres', label: 'Administration', icon: FiSettings },
]

// Sidebar 2 : les liens de la section sélectionnée (parent = key de MENU_ITEMS)
export const MENU_ITEMS2 = [
  // accueil : ce que j'ai à faire aujourd'hui (selon le rôle)
  { key: 'apercu', label: 'Ma journée', parent: 'dashboard', path: '/' },
  // VENTES
  // pipeline = suivi commercial : réservé à ceux qui font avancer les demandes (pas les ingénieurs)
  {key: 'Pipeline', label: 'Pipeline des demandes',parent: 'Orders',path: '/demandes', permission: ['devis', 'update'],},
  // demandes de devis envoyées depuis le formulaire du site (à ne pas confondre avec celles envoyées aux fournisseurs, dans Achats)
  {key: 'quote', label: 'Demandes de devis du site',parent: 'Orders',path: '/devis', permission: ['devis', 'read'],},
  {key: 'audit', label: "Demandes d'audit",parent: 'Orders',path: '/audits', permission: ['audits', 'read'],},
  {key: 'Orders', label: 'Commandes du site',parent: 'Orders',path: '/commande', permission: ['orders', 'read'],},
  // page ouverte par les boutons « Ajouter une demande » : pas dans le menu, seulement dans Ctrl+K
  {key: 'NewDemande', label: 'Ajouter une demande',parent: 'Orders',path: '/demandes/nouvelle', permission: ['devis', 'create'], hideInSidebar: true,},
  // ACHATS
  {key: 'QuoteRequests', label: 'Demandes de prix fournisseurs', parent: 'Purchases', path: '/demandes-devis-fournisseurs', permission: ['purchaseOrders', 'read'],},
  {key: 'PurchaseOrders', label: "Bons d'achat",parent: 'Purchases',path: '/bons-achat', permission: ['purchaseOrders', 'read'],},
  {key: 'ImportCosts', label: "Calcul de coût d'import",parent: 'Purchases',path: '/calcul-import', permission: ['importCosts', 'read'],},
  {key: 'NewImportCost', label: "Nouveau calcul d'import",parent: 'Purchases',path: '/calcul-import/nouveau', permission: ['importCosts', 'create'], hideInSidebar: true,},
  {key: 'Suppliers', label: 'Fournisseurs',parent: 'Purchases',path: '/fournisseurs', permission: ['suppliers', 'read'],},
  {key: 'Subcontractors', label: 'Sous-traitants',parent: 'Purchases',path: '/sous-traitants', permission: ['suppliers', 'read'],},
  // INTERVENTIONS (le calendrier d'abord : la vue la plus utilisée)
  {key: 'InterventionsCalendar', label: 'Calendrier',parent: 'Interventions',path: '/interventions/calendrier', permission: ['interventions', 'read'],},
  {key: 'InterventionsToDo', label: 'À traiter',parent: 'Interventions',path: '/interventions/a-traiter', permission: ['interventions', 'read'],},
  {key: 'MyInterventions', label: 'À venir',parent: 'Interventions',path: '/interventions', permission: ['interventions', 'read'],},
  // pages ouvertes par les boutons « Planifier une intervention » : pas dans le menu, seulement dans Ctrl+K
  {key: 'NewIntervention', label: 'Planifier une intervention',parent: 'Interventions',path: '/interventions/nouvelle', permission: ['interventions', 'create'], hideInSidebar: true,},
  // FINANCE (29/12) : ce qu'on facture, ce qu'on doit, ce qu'on dépense, puis la trésorerie et le bénéfice
  {key: 'Invoices', label: 'Factures clients',parent: 'Finance',path: '/factures', permission: ['invoices', 'read'],},
  {key: 'WhoOwes', label: 'Qui doit quoi',parent: 'Finance',path: '/qui-doit-quoi', permission: ['invoices', 'read'],},
  {key: 'SupplierInvoices', label: 'Fournisseurs à payer',parent: 'Finance',path: '/fournisseurs-a-payer', permission: ['supplierInvoices', 'read'],},
  {key: 'Expenses', label: 'Dépenses',parent: 'Finance',path: '/depenses', permission: ['expenses', 'read'],},
  {key: 'MissionExpenses', label: 'Frais de mission',parent: 'Finance',path: '/frais-mission', permission: ['treasury', 'read'],},
  {key: 'Treasury', label: 'Trésorerie',parent: 'Finance',path: '/tresorerie', permission: ['treasury', 'read'],},
  {key: 'Profit', label: 'Bénéfice',parent: 'Finance',path: '/benefice', permission: ['profit', 'read'],},
  // CLIENTS (clients et prospects : une page à deux onglets)
  {key: 'CommercialClients', label: 'Clients et prospects',parent: 'Customers',path: '/clients-commerciaux', permission: ['customers', 'read'],},
  {key: 'Companies', label: 'Entreprises',parent: 'Customers',path: '/entreprises', permission: ['customers', 'read'],},
  {key: 'Clients', label: 'Clients du site',parent: 'Customers',path: '/clients', permission: ['customers', 'read'],},
  // CATALOGUE
  {key: 'Products', label: 'Produits',parent: 'Products',path: '/produits',},
  {key: 'Brands', label: 'Marques',parent: 'Products',path: '/marques',},
  {key: 'Categories', label: 'Catégories',parent: 'Products',path: '/categorie',},
  // RH
  {key: 'MyHr', label: 'Mon espace RH',parent: 'RH',path: '/mon-espace-rh',},
  {key: 'HrManagement', label: 'Gestion RH',parent: 'RH',path: '/rh', permission: ['hr', 'read'],},
  // ADRESSES UTILES
  {key: 'UsefulAddresses', label: 'Adresses utiles',parent: 'Contacts',path: '/adresses-utiles',},
  // ADMINISTRATION : employés + paramètres de la société (admin)
  {key: 'AllEmployees', label: 'Employés',parent: 'Parametres',path: '/employes', permission: ['employees', 'create'],},
  {key: 'AddEmployee', label: 'Ajouter un employé',parent: 'Parametres',path: '/employes/ajouter', permission: ['employees', 'create'], hideInSidebar: true,},
  {key: 'CompanySettings', label: 'Société et facturation',parent: 'Parametres',path: '/parametres/societe', permission: ['settings', 'update'],},
  {key: 'Holidays', label: 'Jours fériés',parent: 'Parametres',path: '/parametres/jours-feries', permission: ['settings', 'update'],},
  {key: 'ErrorLogs', label: 'Journal des erreurs',parent: 'Parametres',path: '/parametres/erreurs', permission: ['errorLogs', 'read'],},
]

// La section est-elle prévue pour ce rôle ?
export const sectionVisible = (sectionKey, role) => {
  const section = MENU_ITEMS.find((m) => m.key === sectionKey)
  return !section?.roles || section.roles.includes(role)
}

// Un lien avec "permission: [ressource, action]" n'est affiché que si le rôle a ce droit
export const canSeeItem = (item, role) => !item.permission || hasPermission(role, item.permission[0], item.permission[1])

// Liens affichés dans Sidebar2 pour ce rôle (sans ceux marqués hideInSidebar, gardés pour Ctrl+K)
export const sidebarItems = (sectionKey, role) =>
  MENU_ITEMS2.filter((item) => item.parent === sectionKey && !item.hideInSidebar && canSeeItem(item, role))

// Première page d'une section (ouverte au clic sur son icône)
export const firstPageOf = (sectionKey, role) => sidebarItems(sectionKey, role)[0]?.path

// Une section n'est affichée que si elle contient au moins un lien visible
export const sectionHasItems = (sectionKey, role) =>
  sectionVisible(sectionKey, role) && sidebarItems(sectionKey, role).length > 0

// Retourne le lien correspondant à l'URL actuelle (le plus précis)
export function findActiveItem(pathname) {
  return MENU_ITEMS2.filter(
    (item) =>
      !item.hideInSidebar &&
      (
      item.path === pathname ||
      (item.path !== '/' && pathname.startsWith(item.path + '/')))
  ).sort((a, b) => b.path.length - a.path.length)[0]
}
