import { SiGithub } from '@icons-pack/react-simple-icons'
import { Menu, Moon, Shield, Sun, X } from 'lucide-react'
import { useState } from 'react'
import { REPOSITORY } from '../data/links'
import { useI18n } from '../hooks/useI18n'
import { useTheme } from '../hooks/useTheme'

const SECTIONS = ['subscribe', 'setup', 'contribute']
const LANGUAGES = [
  { code: 'en', label: 'EN', name: 'English' },
  { code: 'th', label: 'TH', name: 'ภาษาไทย' },
] as const
const ITEM = 'inline-flex h-11 min-w-11 items-center justify-center rounded-lg font-medium whitespace-nowrap text-ink hover:bg-tint'

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const { t, language, changeLanguage } = useI18n()
  const { dark, toggleTheme } = useTheme()

  const links = SECTIONS.map((section) => (
    <a key={section} href={`#${section}`} onClick={() => setMenuOpen(false)} className={`${ITEM} px-4 max-lg:justify-start`}>
      {t(`nav.${section}`)}
    </a>
  ))

  return (
    <header className="sticky top-0 z-10 bg-page" onKeyDown={(event) => event.key === 'Escape' && setMenuOpen(false)}>
      <a href="#main" className="button button-primary absolute top-2 left-2 z-20 not-focus:sr-only">
        {t('nav.skip')}
      </a>
      <div className="container-page border-b border-line">
        <div className="flex h-16 items-center justify-between gap-2">
          <a href="#top" className="flex min-h-11 items-center gap-2 font-bold whitespace-nowrap text-ink sm:gap-3 sm:text-xl">
            <Shield aria-hidden className="-ml-1 size-6 shrink-0 text-accent sm:size-8" />
            <span>
              Thai Adblock<span className="max-[359px]:sr-only"> List</span>
            </span>
          </a>

          <nav aria-label={t('nav.label')} className="mr-auto ml-6 hidden lg:flex">
            {links}
          </nav>

          <div className="flex items-center sm:gap-2">
            <div role="group" aria-label={t('nav.language')} className="flex items-center">
              {LANGUAGES.map(({ code, label, name }) => (
                <button
                  key={code}
                  type="button"
                  lang={code}
                  aria-pressed={language === code}
                  onClick={() => changeLanguage(code)}
                  // Small screens show only the language to switch to
                  className={`${ITEM} aria-pressed:font-bold aria-pressed:text-accent max-sm:aria-pressed:hidden`}
                >
                  {label}
                  <span className="sr-only">&nbsp;{name}</span>
                </button>
              ))}
            </div>
            <button type="button" onClick={toggleTheme} aria-label={t(dark ? 'nav.light' : 'nav.dark')} className={ITEM}>
              {dark ? <Sun aria-hidden className="size-6" /> : <Moon aria-hidden className="size-6" />}
            </button>
            <a href={REPOSITORY} className={`${ITEM} gap-2 px-3 max-sm:hidden`}>
              <SiGithub aria-hidden className="size-6" />
              GitHub
            </a>
            <button
              type="button"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              aria-label={t('nav.menu')}
              className={`${ITEM} lg:hidden`}
            >
              {menuOpen ? <X aria-hidden className="size-6" /> : <Menu aria-hidden className="size-6" />}
            </button>
          </div>
        </div>

        <nav
          id="mobile-menu"
          aria-label={t('nav.label')}
          className={menuOpen ? '-mx-4 flex flex-col border-t border-line py-2 lg:hidden' : 'hidden'}
        >
          {links}
          <a href={REPOSITORY} className={`${ITEM} px-4 max-lg:justify-start sm:hidden`}>
            GitHub
          </a>
        </nav>
      </div>
    </header>
  )
}
