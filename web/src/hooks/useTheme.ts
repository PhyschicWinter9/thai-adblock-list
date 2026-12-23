import { useEffect, useState } from 'react'

/** The script in index.html applies the saved theme, or else the device's, before the first paint */
export function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])

  const toggleTheme = () => {
    localStorage.setItem('thai-adblock-theme', dark ? 'light' : 'dark')
    setDark(!dark)
  }

  return { dark, toggleTheme }
}
