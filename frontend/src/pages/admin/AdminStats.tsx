import { useEffect, useState, type ReactNode } from 'react'
import { adminGetStats, type StatsCount, type StatsDay, type StatsRange, type StatsReport } from '../../lib/adminApi'

const RANGES: StatsRange[] = [7, 30, 90]

const PAGE_LABELS: Record<string, string> = {
  home: 'Ana sayfa',
  about: 'Hakkımızda',
  solutions: 'Çözümler',
  products: 'Ürünler',
  certificates: 'Sertifikalar',
  contact: 'İletişim',
  contactForm: 'İletişim formu',
  privacy: 'Gizlilik politikası',
  presentation: 'Şirket sunumu',
}

const LOCALE_LABELS: Record<string, string> = {
  tr: 'Türkçe',
  en: 'İngilizce',
  ru: 'Rusça',
  ar: 'Arapça',
  az: 'Azerice',
}

const CONTACT_LABELS: Record<string, string> = { phone: 'Telefon', email: 'E-posta' }

const CARD = 'rounded-2xl border border-[#1e3a8a]/40 bg-[#0a1638]/70 p-5 shadow-xl backdrop-blur-md'

const sum = (days: StatsDay[], key: keyof Omit<StatsDay, 'date'>) => days.reduce((total, day) => total + day[key], 0)

const formatDate = (date: string) => date.slice(8) + '.' + date.slice(5, 7)

function Summary({ label, value }: { label: string; value: number }) {
  return (
    <div className={CARD}>
      <p className="text-sm text-white/70">{label}</p>
      <p className="mt-1 text-3xl font-semibold text-white">{value.toLocaleString('tr-TR')}</p>
    </div>
  )
}

/** Günlük sayfa görüntülenmesi çubukları; tek renk, değerler erişilebilir metin olarak da verilir. */
function DailyChart({ days }: { days: StatsDay[] }) {
  const max = Math.max(1, ...days.map((day) => day.views))
  return (
    <div className={CARD}>
      <h2 className="mb-4 text-base font-semibold text-white">Günlük sayfa görüntülenmesi</h2>
      <div className="flex h-40 items-end gap-px" role="img" aria-label="Günlük sayfa görüntülenmesi grafiği">
        {days.map((day) => (
          <div key={day.date} className="flex h-full min-w-0 flex-1 items-end" title={`${formatDate(day.date)}: ${day.views}`}>
            <div
              className="w-full rounded-t-sm bg-blue-400/70"
              style={{ height: `${(day.views / max) * 100}%`, minHeight: day.views > 0 ? 2 : 0 }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs text-white/60">
        <span>{formatDate(days[0].date)}</span>
        <span>{formatDate(days[days.length - 1].date)}</span>
      </div>
    </div>
  )
}

function RankedList({ title, items, labels }: { title: string; items: StatsCount[]; labels?: Record<string, string> }) {
  const max = Math.max(1, ...items.map((item) => item.count))
  return (
    <Section title={title} empty={items.length === 0}>
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item.id} className="text-sm">
            <div className="flex justify-between gap-3 text-white">
              <span className="min-w-0 truncate">{labels?.[item.id] ?? item.id}</span>
              <span className="shrink-0 text-white/80">{item.count.toLocaleString('tr-TR')}</span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-white/10">
              <div className="h-full rounded-full bg-blue-400/70" style={{ width: `${(item.count / max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function Section({ title, empty, children }: { title: string; empty: boolean; children: ReactNode }) {
  return (
    <div className={CARD}>
      <h2 className="mb-4 text-base font-semibold text-white">{title}</h2>
      {empty ? <p className="text-sm text-white/60">Bu dönemde veri yok.</p> : children}
    </div>
  )
}

function AdminStats() {
  const [range, setRange] = useState<StatsRange>(30)
  const [report, setReport] = useState<StatsReport | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    adminGetStats(range)
      .then((data) => {
        if (cancelled) return
        setError(null)
        setReport(data)
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : 'İstatistikler alınamadı'))
    return () => {
      cancelled = true
    }
  }, [range])

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-white">Site İstatistikleri</h1>
        <div className="flex gap-2" role="group" aria-label="Dönem">
          {RANGES.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setRange(value)}
              aria-pressed={range === value}
              className={`cursor-pointer rounded-full border border-blue-300/50 px-4 py-2 text-sm text-white backdrop-blur-md transition hover:bg-blue-400/40 ${
                range === value ? 'bg-blue-400/40' : 'bg-blue-400/15'
              }`}
            >
              Son {value} gün
            </button>
          ))}
        </div>
      </div>

      {error && <p className="mb-4 text-sm text-red-300">{error}</p>}
      {!report && !error && <p className="text-white/70">Yükleniyor...</p>}

      {report && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Summary label="Sayfa görüntülenmesi" value={sum(report.days, 'views')} />
            <Summary label="Ürün görüntülenmesi" value={sum(report.days, 'productViews')} />
            <Summary label="İletişim tıklaması" value={sum(report.days, 'contacts')} />
            <Summary label="Veri sayfası indirme" value={sum(report.days, 'downloads')} />
          </div>

          <DailyChart days={report.days} />

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <RankedList title="Sayfalar" items={report.pages} labels={PAGE_LABELS} />
            <RankedList title="Diller" items={report.locales} labels={LOCALE_LABELS} />
            <RankedList title="İletişim tıklamaları" items={report.contacts} labels={CONTACT_LABELS} />
            <Section title="Veri sayfası indirmeleri" empty={report.downloads.length === 0}>
              <ul className="space-y-2 text-sm text-white">
                {report.downloads.map((item) => (
                  <li key={item.id} className="flex justify-between gap-3">
                    <span className="min-w-0 truncate">{item.label}</span>
                    <span className="shrink-0 text-white/80">{item.count.toLocaleString('tr-TR')}</span>
                  </li>
                ))}
              </ul>
            </Section>
          </div>

          <Section title="Ürünler" empty={report.products.length === 0}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-white">
                <thead className="text-white/70">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Ürün</th>
                    <th className="px-4 py-2 font-medium">Özet</th>
                    <th className="py-2 pl-4 font-medium">Detay</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e3a8a]/30">
                  {report.products.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2 pr-4">{item.label}</td>
                      <td className="px-4 py-2">{item.summary.toLocaleString('tr-TR')}</td>
                      <td className="py-2 pl-4">{item.detail.toLocaleString('tr-TR')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </div>
      )}
    </div>
  )
}

export default AdminStats
