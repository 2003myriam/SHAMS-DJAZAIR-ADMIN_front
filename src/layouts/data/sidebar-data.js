// Données des sidebars : les sections (icônes) et les liens de chaque section.
// Pour ajouter un lien : l'ajouter dans MENU_ITEMS2 avec le bon "parent".
import { LayoutDashboard } from 'lucide-react'
import { AiOutlineProduct } from 'react-icons/ai'
import { FiBriefcase, FiFileText, FiFolder, FiUsers } from "react-icons/fi";
import { RiContactsBook2Line } from "react-icons/ri";
import { FaRegBell } from "react-icons/fa";
// Sidebar 1 : les icônes (une icône = une section)
export const MENU_ITEMS = [
  // { key: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { key: 'Products', label: 'Produits', icon: AiOutlineProduct },
  { key: 'Orders', label: 'Demandes', icon: FiFileText },
  { key: 'Customers', label: 'Clients', icon: FiUsers },
  { key: 'Contacts', label: 'Contacts', icon: RiContactsBook2Line },
  // { key: 'Documents', label: 'Documents', icon: FiFolder },
  { key: 'Employees', label: 'Employés', icon: FiBriefcase },
 
]

// Sidebar 2 : les liens de la section sélectionnée (parent = key de MENU_ITEMS)
export const MENU_ITEMS2 = [
  //{ key: 'apercu', label: 'Aperçu général', parent: 'dashboard', path: '/' },
  // PARENT PRODUIT
  {key: 'Products', label: 'Tous les produits',parent: 'Products',path: '/produits',},
  {key: 'Brands', label: 'Toutes les marques',parent: 'Products',path: '/marques',},
  {key: 'Categories', label: 'Toutes les catégories',parent: 'Products',path: '/categorie',},
  // PARENT commande
  {key: 'Pipeline', label: 'Pipeline des demandes',parent: 'Orders',path: '/demandes',},
  {key: 'NewDemande', label: 'Nouvelle demande',parent: 'Orders',path: '/demandes/nouvelle',},
  {key: 'Orders', label: 'Toutes les commandes',parent: 'Orders',path: '/commande',},
  // les demandes de devis du site arrivent dans le pipeline (l'ancienne page /devis redirige vers /demandes)
  {key: 'audit', label: "Demande d'audit",parent: 'Orders',path: '/audits',},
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
  {key: 'AllEmployees', label: 'Tous les employés',parent: 'Employees',path: '/employes',},
  {key: 'AddEmployee', label: 'Ajouter un employé',parent: 'Employees',path: '/employes/ajouter',},
 
 
]

// Retourne le lien correspondant à l'URL actuelle (le plus précis)
export function findActiveItem(pathname) {
  return MENU_ITEMS2.filter(
    (item) =>
      item.path === pathname ||
      (item.path !== '/' && pathname.startsWith(item.path + '/'))
  ).sort((a, b) => b.path.length - a.path.length)[0]
}
