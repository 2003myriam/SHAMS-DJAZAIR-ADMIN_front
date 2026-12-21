// Provenance d'un client : comment il nous a connus.
// Les clés doivent être les mêmes que CLIENT_SOURCES dans le backend (models/CommercialClient.ts).
export const CLIENT_SOURCES = {
  site_web: 'Site web',
  reseaux_sociaux: 'Réseaux sociaux',
  bouche_a_oreille: 'Bouche à oreille',
  salon: 'Salon / événement',
  appel_entrant: 'Appel entrant',
  prospection: 'Prospection commerciale',
  autre: 'Autre',
}

// texte d'aide du champ "Précision" selon la provenance choisie
export const SOURCE_DETAIL_PLACEHOLDER = {
  site_web: 'Ex : formulaire de devis, page produit...',
  reseaux_sociaux: 'Ex : Facebook, Instagram, LinkedIn, TikTok...',
  bouche_a_oreille: 'Ex : recommandé par M. Benali',
  salon: 'Ex : Batimatec 2026',
  appel_entrant: 'Ex : a trouvé notre numéro sur Google Maps',
  prospection: 'Ex : visite terrain, emailing...',
  autre: 'Précisez la provenance',
}
