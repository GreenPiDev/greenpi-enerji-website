import { API_BASE_URL } from './api'

// Site istatistikleri: yalnızca toplam sayılar gönderilir; kişisel veri, IP veya çerez yoktur.

export const STATS_PAGES = [
  'home',
  'about',
  'solutions',
  'products',
  'certificates',
  'contact',
  'contactForm',
  'privacy',
  'presentation',
] as const
export type StatsPage = (typeof STATS_PAGES)[number]

export type StatsLocale = 'tr' | 'en' | 'ru' | 'ar' | 'az'

export type StatsEvent =
  | { type: 'view'; page: StatsPage; locale: StatsLocale }
  | { type: 'contact'; channel: 'phone' | 'email' }
  | { type: 'download'; id: string }

/** Olayı sayaca gönderir. Yanıt beklenmez; başarısız olursa sessizce geçilir. */
export function sendStat(event: StatsEvent): void {
  // Otomasyonla açılan tarayıcılar sayılmaz.
  if (navigator.webdriver) return
  // `keepalive`: bağlantı sayfadan çıkarsa istek yine tamamlanır.
  void fetch(`${API_BASE_URL}/api/stats`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(event),
    keepalive: true,
  }).catch(() => undefined)
}

let lastView = ''

/** Aynı görüntüleme art arda iki kez sayılmaz (ör. StrictMode'da çift çalışan efektler). */
export function trackView(page: StatsPage, locale: StatsLocale): void {
  const view = `${locale}:${page}`
  if (view === lastView) return
  lastView = view
  sendStat({ type: 'view', page, locale })
}
