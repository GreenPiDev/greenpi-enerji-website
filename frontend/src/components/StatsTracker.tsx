import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { sendStat, trackView, type StatsLocale, type StatsPage } from '../lib/stats'

// Ürün sayfaları (`/products/:id`) burada sayılmaz; ürün görüntülemeleri kendi uçlarından gelir.
const PAGE_BY_PATH: Record<string, StatsPage> = {
  '/home': 'home',
  '/about': 'about',
  '/solutions': 'solutions',
  '/products': 'products',
  '/certificates': 'certificates',
  '/contact': 'contact',
  '/contact-form': 'contactForm',
  '/privacy-policy': 'privacy',
  '/company-presentation': 'presentation',
}

const LOCALES: readonly string[] = ['tr', 'en', 'ru', 'ar', 'az']

function trackLinkClick(event: MouseEvent): void {
  const href = (event.target as Element | null)?.closest?.('a[href]')?.getAttribute('href')
  if (!href) return
  // E-posta bağlantısı konu satırı alabildiği için başlangıcı karşılaştırılır.
  if (href.startsWith('mailto:')) sendStat({ type: 'contact', channel: 'email' })
  else if (href.startsWith('tel:')) sendStat({ type: 'contact', channel: 'phone' })
}

/** Sayfa görüntülenmelerini ve telefon/e-posta tıklamalarını sayar. Görsel çıktısı yoktur. */
function StatsTracker() {
  const { pathname } = useLocation()
  const { i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'tr'

  useEffect(() => {
    const page = PAGE_BY_PATH[pathname.replace(/\/+$/, '') || '/']
    const locale = LOCALES.includes(language) ? (language as StatsLocale) : 'tr'
    if (page) trackView(page, locale)
  }, [pathname, language])

  useEffect(() => {
    // Yakalama aşaması: bir bileşen olayı durdursa da tıklama sayılır.
    document.addEventListener('click', trackLinkClick, true)
    return () => document.removeEventListener('click', trackLinkClick, true)
  }, [])

  return null
}

export default StatsTracker
