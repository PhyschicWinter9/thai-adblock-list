import { Menu, Moon, Shield, Sun, X } from 'lucide-react'
import { useState } from 'react'
import { useI18n } from '../hooks/useI18n'
import { useTheme } from '../hooks/useTheme'

const SECTIONS = ['subscribe', 'setup', 'notes', 'contribute']
const ICON_BUTTON =
  'inline-flex h-11 min-w-11 items-center justify-center rounded-lg px-1.5 text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800'

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const { t, language, changeLanguage } = useI18n()
  const { dark, toggleTheme } = useTheme()
  const other = language === 'en' ? 'th' : 'en'

  const links = SECTIONS.map((section) => (
    <a
      key={section}
      href={`#${section}`}
      onClick={() => setMenuOpen(false)}
      className="flex min-h-11 items-center rounded-lg px-3 font-medium whitespace-nowrap text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
    >
      {t(`nav.${section}`)}
    </a>
  ))

  return (
    <header
      className="sticky top-0 z-10 border-b border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900"
      onKeyDown={(event) => event.key === 'Escape' && setMenuOpen(false)}
    >
      <a href="#main" className="button button-primary absolute top-2 left-2 z-20 not-focus:sr-only">
        {t('nav.skip')}
      </a>
      <div className="container-page flex h-16 items-center justify-between gap-2">
        <a href="#top" className="flex min-h-11 items-center gap-2 font-bold whitespace-nowrap text-gray-900 sm:text-lg dark:text-white">
          <Shield aria-hidden className="size-6 shrink-0 sm:size-7 text-blue-600 dark:text-blue-400" />
          Thai Adblock
        </a>

        <nav aria-label={t('nav.label')} className="hidden gap-1 lg:flex">
          {links}
        </nav>

        <div className="flex items-center">
          <button type="button" onClick={() => changeLanguage(other)} lang={other} className={`${ICON_BUTTON} font-medium`}>
            {other === 'th' ? 'ไทย' : 'English'}
          </button>
          <button type="button" onClick={toggleTheme} aria-label={t(dark ? 'nav.light' : 'nav.dark')} className={ICON_BUTTON}>
            {dark ? <Sun aria-hidden className="size-5" /> : <Moon aria-hidden className="size-5" />}
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={t('nav.menu')}
            className={`${ICON_BUTTON} lg:hidden`}
          >
            {menuOpen ? <X aria-hidden className="size-6" /> : <Menu aria-hidden className="size-6" />}
          </button>
        </div>
      </div>

      <nav
        id="mobile-menu"
        aria-label={t('nav.label')}
        hidden={!menuOpen}
        className="border-t border-gray-200 px-1 py-2 lg:hidden dark:border-gray-800"
      >
        {links}
      </nav>
    </header>
  )
}
