import { useEffect, useState } from 'react'

// attend que l'utilisateur arrête de taper avant de renvoyer la valeur (recherches en direct)
export function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return debounced
}
