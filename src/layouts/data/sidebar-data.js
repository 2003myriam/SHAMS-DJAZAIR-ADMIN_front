// Données des sidebars : les sections (icônes) et les liens de chaque section.
// Pour ajouter un lien : l'ajouter dans MENU_ITEMS2 avec le bon "parent".
import { LayoutDashboard } from 'lucide-react'
import { AiOutlineProduct } from 'react-icons/ai'
import { FiBriefcase, FiCreditCard, FiFileText, FiFolder, FiSettings, FiTool, FiUsers } from "react-icons/fi";
import { RiContactsBook2Line } from "react-icons/ri";
import { FaRegBell } from "react-icons/fa";
import { hasPermission } from '@/config/haspermission'
// Sidebar 1 : les icônes (une icône = une section)
export const MENU_ITEMS = [
  { key: 'dashboard', label: 'Ma journée', icon: LayoutDashboard },
  { key: 'Products', label: 'Produits', icon: AiOutlineProduct },
  { key: 'Orders', label: 'Demandes', icon: FiFileText },
  { key: 'Interventions', label: 'Interventions', icon: FiTool },
  { key: 'Finance', label: 'Finance', icon: FiCreditCard },
  { key: 'Customers', label: 'Clients', icon: FiUsers },
  { key: 'Contacts', label: 'Contacts', icon: RiContactsBook2Line },
  // { key: 'Documents', label: 'Documents', icon: FiFolder },
  { key: 'Employees', label: 'Employés', icon: FiBriefcase },
  { key: 'Parametres', label: 'Paramètres', icon: FiSettings },
 
]

// Sidebar 2 : les liens de la section sélectionnée (parent = key de MENU_ITEMS)
export const MENU_ITEMS2 = [
  // accueil : ce que j'ai à faire aujourd'hui (selon le rôle)
  { key: 'apercu', label: 'Ma journée', parent: 'dashboard', path: '/' },
  // PARENT PRODUIT
  {key: 'Products', label: 'Tous les produits',parent: 'Products',path: '/produits',},
  {key: 'Brands', label: 'Toutes les marques',parent: 'Products',path: '/marques',},
  {key: 'Categories', label: 'Toutes les catégories',parent: 'Products',path: '/categorie',},
  // PARENT commande
  // pipeline = suivi commercial : réservé à ceux qui font avancer les demandes (pas les ingénieurs)
  {key: 'Pipeline', label: 'Pipeline des demandes',parent: 'Orders',path: '/demandes', permission: ['devis', 'update'],},
  {key: 'Orders', label: 'Toutes les commandes',parent: 'Orders',path: '/commande',},
  // bloc B : bons d'achat aux fournisseurs (filtrés par fournisseur et client)
  {key: 'PurchaseOrders', label: "Bons d'achat",parent: 'Orders',path: '/bons-achat', permission: ['purchaseOrders', 'read'],},
  // les demandes de devis du site arrivent dans le pipeline (l'ancienne page /devis redirige vers /demandes)
  {key: 'audit', label: "Demande d'audit",parent: 'Orders',path: '/audits',},
  // page ouverte par les boutons « Ajouter une demande » : pas dans le menu, seulement dans Ctrl+K
  {key: 'NewDemande', label: 'Ajouter une demande',parent: 'Orders',path: '/demandes/nouvelle', permission: ['devis', 'create'], hideInSidebar: true,},
  // PARENT interventions des ingénieurs
  // permission : lien affiché seulement si le rôle a ce droit
  {key: 'MyInterventions', label: 'Interventions à venir',parent: 'Interventions',path: '/interventions', permission: ['interventions', 'read'],},
  {key: 'InterventionsToDo', label: 'À traiter',parent: 'Interventions',path: '/interventions/a-traiter', permission: ['interventions', 'read'],},
  {key: 'InterventionsCalendar', label: 'Calendrier',parent: 'Interventions',path: '/interventions/calendrier', permission: ['interventions', 'read'],},
  // pages ouvertes par les boutons « Planifier une intervention » : pas dans le menu, seulement dans Ctrl+K
  {key: 'NewIntervention', label: 'Planifier une intervention',parent: 'Interventions',path: '/interventions/nouvelle', permission: ['interventions', 'create'], hideInSidebar: true,},
  // PARENT finance : factures clients, reste à encaisser, retards
  {key: 'Invoices', label: 'Factures',parent: 'Finance',path: '/factures', permission: ['invoices', 'read'],},
  // étape 3 : ce que les clients doivent / ce que nous devons, caisse + banque, dépenses, factures fournisseurs, coût d'import
  {key: 'WhoOwes', label: 'Qui doit quoi',parent: 'Finance',path: '/qui-doit-quoi', permission: ['invoices', 'read'],},
  {key: 'Treasury', label: 'Trésorerie',parent: 'Finance',path: '/tresorerie', permission: ['treasury', 'read'],},
  {key: 'Expenses', label: 'Dépenses',parent: 'Finance',path: '/depenses', permission: ['expenses', 'read'],},
  {key: 'SupplierInvoices', label: 'Fournisseurs à payer',parent: 'Finance',path: '/fournisseurs-a-payer', permission: ['supplierInvoices', 'read'],},
  {key: 'ImportCosts', label: "Calcul de coût d'import",parent: 'Finance',path: '/calcul-import', permission: ['importCosts', 'read'],},
  {key: 'NewImportCost', label: "Nouveau calcul d'import",parent: 'Finance',path: '/calcul-import/nouveau', permission: ['importCosts', 'create'], hideInSidebar: true,},
  // PARENT clients (inscrits sur le site + clients commerciaux + prospects)
  {key: 'Clients', label: 'Clients du site',parent: 'Customers',path: '/clients',},
  {key: 'CommercialClients', label: 'Clients commerciaux',parent: 'Customers',path: '/clients-commerciaux',},
  {key: 'Prospects', label: 'Prospects',parent: 'Customers',path: '/prospects',},
  {key: 'Companies', label: 'Toutes les entreprises',parent: 'Customers',path: '/entreprises',},
  // PARENT contacts (nos contacts : fournisseurs, sous-traitants, adresses utiles)
  {key: 'Suppliers', label: 'Fournisseurs',parent: 'Contacts',path: '/fournisseurs',},
  {key: 'Subcontractors', label: 'Sous-traitants',parent: 'Contacts',path: '/sous-traitants',},
  {key: 'UsefulAddresses', label: 'Adresses utiles',parent: 'Contacts',path: '/adresses-utiles',},
  // PARENT documents
  // {key: 'Documents', label: 'Tous les documents',parent: 'Documents',path: '/documents',},
  // PARENT employés
  // réservé aux rôles qui ont accès aux employés (l'admin) : sinon le menu menait à une page refusée
  {key: 'AllEmployees', label: 'Tous les employés',parent: 'Employees',path: '/employes', permission: ['employees', 'read'],},
  {key: 'AddEmployee', label: 'Ajouter un employé',parent: 'Employees',path: '/employes/ajouter', permission: ['employees', 'create'],},
  // PARENT paramètres : coordonnées et identifiants fiscaux imprimés sur les proformas (admin)
  {key: 'CompanySettings', label: 'Société et facturation',parent: 'Parametres',path: '/parametres/societe', permission: ['settings', 'update'],},
 
 
]

// Un lien avec "permission: [ressource, action]" n'est affiché que si le rôle a ce droit
export const canSeeItem = (item, role) => !item.permission || hasPermission(role, item.permission[0], item.permission[1])

// Liens affichés dans Sidebar2 pour ce rôle (sans ceux marqués hideInSidebar, gardés pour Ctrl+K)
export const sidebarItems = (sectionKey, role) =>
  MENU_ITEMS2.filter((item) => item.parent === sectionKey && !item.hideInSidebar && canSeeItem(item, role))

// Première page d'une section (ouverte au clic sur son icône)
export const firstPageOf = (sectionKey, role) => sidebarItems(sectionKey, role)[0]?.path

// Une section n'est affichée que si elle contient au moins un lien visible
export const sectionHasItems = (sectionKey, role) =>
  sidebarItems(sectionKey, role).length > 0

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
