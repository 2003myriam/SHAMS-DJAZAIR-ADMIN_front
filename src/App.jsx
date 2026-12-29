// Toutes les routes de l'application (react-router-dom).
// Pour ajouter une page : créer le composant dans src/pages puis ajouter une <Route> ici.
import { BrowserRouter, Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom'
import { Toaster } from './components/ui/sonner'
// Context des notifications (Socket.IO)
import { NotificationsProvider } from '@/context/NotificationsContext'
// Mises en page
import { AuthenticatedLayout } from '@/layouts/authenticated-layout'
// Pages
import { Dashboard } from '@/pages/dashboard/Dashboard'
import { NotFoundError } from '@/pages/errors/NotFoundError'
import { SignIn } from '@/pages/sign-in/SignIn'
import { ChangePassword } from '@/pages/change-password/ChangePassword'
import { Produits } from '@/pages/products/Produits'
import Marque from './pages/marques/Marque'
import Audits from './pages/audits/Audits'
import AuditDetailPage from './pages/audits/AuditDetailPage'
import Commande from './pages/commande/Commande'
import Category from './pages/categories/Category'
import Notification from './pages/notification/Notification'
import Clients from './pages/clients/Clients'
import Fournisseurs from './pages/fournisseurs/Fournisseurs'
import Entreprises from './pages/entreprises/Entreprises'
import AjouterEmploye from './pages/employes/AjouterEmploye'
import Employes from './pages/employes/Employes'
import ModifierEmploye from './pages/employes/ModifierEmploye'
import Settings from './pages/settings/Settings'
import ClientsCommerciaux from './pages/clients-commerciaux/ClientsCommerciaux'
import ClientFiche from './pages/clients-commerciaux/ClientFiche'
import EntrepriseFiche from './pages/entreprises/EntrepriseFiche'
import Contacts from './pages/contacts/Contacts'
import NouvelleDemande from './pages/demandes/NouvelleDemande'
import Demandes from './pages/demandes/Demandes'
import DemandeDetail from './pages/demandes/DemandeDetail'
import InterventionsList from './pages/interventions/InterventionsList'
import InterventionsCalendar from './pages/interventions/InterventionsCalendar'
import InterventionsSuivi from './pages/interventions/InterventionsSuivi'
import NouvelleIntervention from './pages/interventions/NouvelleIntervention'
import InterventionDetail from './pages/interventions/InterventionDetail'
import CompanySettings, { JoursFeries } from './pages/parametres/CompanySettings'
import Factures from './pages/factures/Factures'
import Tresorerie from './pages/finance/Tresorerie'
import MonEspaceRH from './pages/rh/MonEspaceRH'
import GestionRH from './pages/rh/GestionRH'
import Depenses from './pages/finance/Depenses'
import FournisseursAPayer from './pages/finance/FournisseursAPayer'
import FraisMission from './pages/finance/FraisMission'
import Benefice from './pages/finance/Benefice'
import QuiDoitQuoi from './pages/finance/QuiDoitQuoi'
import { CalculImportEditor, CalculImportList } from './pages/finance/CalculImport'
import PurchaseOrdersPage from './pages/achats/PurchaseOrders'
import QuoteRequestsPage from './pages/achats/QuoteRequests'

// /devis?search=email -> /demandes?search=email (anciens liens, favoris)
// Clients et prospects : une page, deux onglets (?onglet=prospects)
function ClientsProspects() {
  const [params, setParams] = useSearchParams()
  const status = params.get('onglet') === 'prospects' ? 'prospect' : 'client'
  const tab = (value, label) => (
    <button type='button' onClick={() => setParams(value === 'client' ? {} : { onglet: 'prospects' }, { replace: true })}
      className={`border-b-2 px-4 py-2 text-sm font-medium ${status === value ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
      {label}
    </button>
  )
  const tabs = <div className='mb-4 flex border-b'>{tab('client', 'Clients')}{tab('prospect', 'Prospects')}</div>
  return <ClientsCommerciaux key={status} status={status} tabs={tabs} />
}

function RedirectToPipeline() {
  const search = new URLSearchParams(useLocation().search).get('search')
  return <Navigate to={search ? `/demandes?search=${encodeURIComponent(search)}` : '/demandes'} replace />
}

export default function App() {
  return (
    // Le Provider entoure toute l'application :
    // tous les composants à l'intérieur peuvent lire les notifications
    <NotificationsProvider>
      <BrowserRouter>
        <Routes>
          {/* ===== Page sans sidebar ===== */}
          <Route path='/sign-in' element={<SignIn />} />
          <Route path='/change-password' element={<ChangePassword />} />

          {/* ===== Pages avec les sidebars + header ===== */}
          <Route element={<AuthenticatedLayout />}>
            <Route path='/' element={<Dashboard />} />
            <Route path='/produits' element={<Produits />} />
            <Route path='/marques' element={<Marque />} />
            {/* ancienne page "Demande de devis" : remplacée par le pipeline (on garde la recherche éventuelle) */}
            <Route path='/devis' element={<RedirectToPipeline />} />
            <Route path='/audits' element={<Audits />} />
            <Route path='/audits/:id' element={<AuditDetailPage />} />
            <Route path='/commande' element={<Commande />} />
            <Route path='/categorie' element={<Category />} />
            <Route path='/notification' element={<Notification />} />
            <Route path='/clients' element={<Clients />} />
            <Route path='/fournisseurs' element={<Fournisseurs />} />
            <Route path='/entreprises' element={<Entreprises />} />
            {/* fiche d'une entreprise : contacts + toutes leurs demandes */}
            <Route path='/entreprises/:id' element={<EntrepriseFiche />} />
            <Route path='/employes' element={<Employes />} />
            {/* paramètres du compte (ouverts depuis le menu profil du header) */}
            <Route path='/settings' element={<Settings />} />       {/*puisque elle est a l'interieur de AuthenticatedLayout elle va s'afficher avec le sidebar et tt mais pas d'icone de paramtre dans le sidebar    */}
            <Route path='/employes/ajouter' element={<AjouterEmploye />} />
            <Route path='/employes/:id/modifier' element={<ModifierEmploye />} />

            {/* même page, le status change (key pour repartir de zéro en changeant de page) */}
            <Route path='/clients-commerciaux' element={<ClientsProspects />} />
            <Route path='/prospects' element={<Navigate to='/clients-commerciaux?onglet=prospects' replace />} />
            {/* fiche d'un client ou d'un prospect, avec ses demandes */}
            <Route path='/clients-commerciaux/:id' element={<ClientFiche />} />

            {/* pipeline commercial */}
            <Route path='/demandes' element={<Demandes />} />
            <Route path='/demandes/nouvelle' element={<NouvelleDemande />} />
            <Route path='/demandes/:id' element={<DemandeDetail />} />
            <Route path='/interventions' element={<InterventionsList />} />
            <Route path='/interventions/calendrier' element={<InterventionsCalendar />} />
            <Route path='/interventions/a-traiter' element={<InterventionsSuivi />} />
            <Route path='/interventions/nouvelle' element={<NouvelleIntervention />} />
            <Route path='/interventions/:id' element={<InterventionDetail />} />
            <Route path='/parametres/societe' element={<CompanySettings />} />
            <Route path='/parametres/jours-feries' element={<JoursFeries />} />
            <Route path='/factures' element={<Factures />} />
            <Route path='/tresorerie' element={<Tresorerie />} />
            {/* RH (29/12) */}
            <Route path='/mon-espace-rh' element={<MonEspaceRH />} />
            <Route path='/rh' element={<GestionRH />} />
            <Route path='/depenses' element={<Depenses />} />
            <Route path='/fournisseurs-a-payer' element={<FournisseursAPayer />} />
            <Route path='/frais-mission' element={<FraisMission />} />
            <Route path='/benefice' element={<Benefice />} />
            <Route path='/qui-doit-quoi' element={<QuiDoitQuoi />} />
            <Route path='/calcul-import' element={<CalculImportList />} />
            <Route path='/bons-achat' element={<PurchaseOrdersPage />} />
            <Route path='/demandes-devis-fournisseurs' element={<QuoteRequestsPage />} />
            <Route path='/calcul-import/:id' element={<CalculImportEditor />} />

            {/* section Contacts : même page, le type change */}
            <Route path='/sous-traitants' element={<Contacts key='subcontractor' type='subcontractor' />} />
            <Route path='/adresses-utiles' element={<Contacts key='useful_address' type='useful_address' />} />
          </Route>

          {/* ===== Page introuvable (404) ===== */}
          <Route path='*' element={<NotFoundError />} />
        </Routes>

        {/* Notifications (toast) */}
        <Toaster duration={5000} />
      </BrowserRouter>
    </NotificationsProvider>
  )
}