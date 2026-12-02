/* =====================================================
   Adresse complète d'une image ou d'une fiche PDF produit
   - /uploads/...  → fichier uploadé depuis le dashboard, hébergé par le BACKEND
                     → on ajoute l'adresse de l'API devant (VITE_API_URL)
   - /assets/...   → ancien fichier hébergé par le site client → inchangé
   - https://...   → adresse complète → inchangée
   ===================================================== */
export const fileUrl = (path) => {
    if (!path) return path;

    if (path.startsWith("/uploads/")) {
        return `${import.meta.env.VITE_API_URL}${path}`;
    }

    return path;
};
