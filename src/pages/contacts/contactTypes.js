// Annuaire : fournisseurs, sous-traitants, adresses utiles.
// Mêmes champs et même formulaire pour les trois (voir components/DirectorySheet.jsx) ;
// seuls les textes et l'adresse de l'API changent. Les fournisseurs ont en plus la catégorie de produits.
// (clés : "supplier" + celles de CONTACT_TYPES dans le backend : models/Contact.ts)
import axios from 'axios'
import { saveAs } from 'file-saver'
import { toast } from 'sonner'

export const CONTACT_TEXT = {
  supplier: {
    title: 'Fournisseurs',
    subtitle: 'Voici la liste des fournisseurs.',
    empty: 'Aucun fournisseur.',
    add: 'Ajouter un fournisseur',
    edit: 'Modifier le fournisseur',
    one: 'le fournisseur',
    searchPlaceholder: 'Nom, contact, spécialité, téléphone...',
    activityLabel: 'Spécialités',
    activityPlaceholder: 'Séparées par des virgules : variateurs, capteurs',
    notesPlaceholder: 'Délais, conditions de paiement, remarques...',
    exportFile: 'Fournisseurs_DATA.xlsx',
  },
  subcontractor: {
    title: 'Sous-traitants',
    subtitle: 'Voici la liste de nos sous-traitants.',
    empty: 'Aucun sous-traitant.',
    add: 'Ajouter un sous-traitant',
    edit: 'Modifier le sous-traitant',
    one: 'le sous-traitant',
    searchPlaceholder: 'Nom, contact, métier, téléphone...',
    activityLabel: 'Métiers / spécialités',
    activityPlaceholder: 'Séparés par des virgules : électricité, génie civil',
    notesPlaceholder: 'Tarifs, disponibilités, qualité du travail...',
    exportFile: 'Sous-traitants_DATA.xlsx',
  },
  useful_address: {
    title: 'Adresses utiles',
    subtitle: 'Voici la liste de nos adresses utiles (transport, administration, banque, services...).',
    empty: 'Aucune adresse utile.',
    add: 'Ajouter une adresse utile',
    edit: "Modifier l'adresse utile",
    one: "l'adresse utile",
    searchPlaceholder: 'Nom, contact, catégorie, téléphone...',
    activityLabel: 'Catégories',
    activityPlaceholder: 'Séparées par des virgules : transport, douane',
    notesPlaceholder: 'Horaires, documents à prévoir, remarques...',
    exportFile: 'Adresses-utiles_DATA.xlsx',
  },
}

// adresse de l'API : fournisseurs à part, les autres sont des « contacts » avec un type
export const directoryApi = (kind) =>
  kind === 'supplier' ? `${import.meta.env.VITE_API_URL}/suppliers` : `${import.meta.env.VITE_API_URL}/contacts`

// paramètre "type" pour les contacts (rien pour les fournisseurs)
export const typeParam = (kind) => (kind === 'supplier' ? {} : { type: kind })

// Export Excel (même bouton sur les trois pages) ; params = filtres en cours (recherche, catégorie...)
export async function exportDirectory(kind, params = {}) {
  try {
    const response = await axios.get(`${directoryApi(kind)}/export`, {
      params: { ...typeParam(kind), ...params },
      headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      responseType: 'blob',
    })
    saveAs(
      new Blob([response.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
      CONTACT_TEXT[kind].exportFile
    )
    toast.success('Exportation réussie !')
  } catch (error) {
    // avec responseType "blob", le message d'erreur du serveur arrive sous forme de Blob
    let message = "Impossible d'exporter la liste."
    if (error.response?.data instanceof Blob) {
      try {
        const json = JSON.parse(await error.response.data.text())
        if (json.message) message = json.message
      } catch { /* réponse non JSON */ }
    }
    toast.error(message)
  }
}
