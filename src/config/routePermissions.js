// Droit nécessaire pour ouvrir une page (même par son adresse, un ancien lien ou un favori).
// Sans ce droit, la page affiche « Accès refusé » au lieu de se charger à moitié avec des erreurs.
// Le menu (layouts/data/sidebar-data.js) cache déjà ces liens ; ici on protège l'adresse elle-même.
// Ordre : la première règle qui correspond l'emporte (les plus précises d'abord).
export const ROUTE_PERMISSIONS = [
  ['/demandes/nouvelle', ['devis', 'create']],
  [/^\/demandes\/[^/]+$/, ['devis', 'read']],
  ['/demandes', ['devis', 'update']],
  ['/interventions/nouvelle', ['interventions', 'create']],
  [/^\/interventions(\/.*)?$/, ['interventions', 'read']],
  ['/factures', ['invoices', 'read']],
  ['/qui-doit-quoi', ['invoices', 'read']],
  ['/tresorerie', ['treasury', 'read']],
  ['/depenses', ['expenses', 'read']],
  ['/fournisseurs-a-payer', ['supplierInvoices', 'read']],
  ['/frais-mission', ['treasury', 'read']],
  ['/benefice', ['profit', 'read']],
  ['/calcul-import/nouveau', ['importCosts', 'create']],
  [/^\/calcul-import(\/.*)?$/, ['importCosts', 'read']],
  ['/bons-achat', ['purchaseOrders', 'read']],
  ['/demandes-devis-fournisseurs', ['purchaseOrders', 'read']],
  ['/employes/ajouter', ['employees', 'create']],
  [/^\/employes\/[^/]+\/modifier$/, ['employees', 'update']],
  ['/employes', ['employees', 'read']],
  ['/parametres/societe', ['settings', 'read']],
  ['/parametres/jours-feries', ['settings', 'read']],
  ['/parametres/erreurs', ['errorLogs', 'read']],
  ['/rh', ['hr', 'read']],
]

export const routePermission = (pathname) => {
  const rule = ROUTE_PERMISSIONS.find(([p]) => (typeof p === 'string' ? p === pathname : p.test(pathname)))
  return rule ? rule[1] : null
}
