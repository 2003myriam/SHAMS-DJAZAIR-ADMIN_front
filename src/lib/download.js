// Téléchargement d'un fichier protégé (PDF, bon de commande) avec le jeton de connexion :
// un simple lien <a href> n'enverrait pas l'en-tête d'authentification.
import axios from 'axios'
import { toast } from 'sonner'

export const downloadFile = async (url, filename) => {
  try {
    const res = await axios.get(url, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }, responseType: 'blob' })
    const objectUrl = URL.createObjectURL(res.data)
    const a = document.createElement('a')
    a.href = objectUrl
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10000)
  } catch (error) {
    let message = 'Impossible de télécharger le fichier.'
    try { message = JSON.parse(await error.response.data.text()).message || message } catch { /* réponse non JSON */ }
    toast.error(message)
  }
}
