import { useEffect, useRef, useState } from 'react'
import {
  adminGetLocationProductOrder,
  adminGetLocations,
  adminSaveLocationProductOrder,
  type Location,
  type LocationProductOrderItem,
} from '../../lib/adminApi'
import Tooltip from '../../components/Tooltip'

const ICON_BUTTON =
  'cursor-pointer rounded-lg p-1.5 text-white/60 transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent'

function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

// Satır başındaki sıra numarası: yazılan sıraya taşır (Enter/odak kaybı uygular, Esc iptal eder).
function PositionInput({
  position,
  max,
  onCommit,
  onFocusChange,
}: {
  position: number
  max: number
  onCommit: (position: number) => void
  onFocusChange: (focused: boolean) => void
}) {
  const [draft, setDraft] = useState(String(position))

  useEffect(() => setDraft(String(position)), [position])

  function commit() {
    const n = parseInt(draft, 10)
    if (Number.isNaN(n) || n === position) {
      setDraft(String(position))
      return
    }
    onCommit(Math.min(Math.max(n, 1), max))
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      value={draft}
      aria-label="Sıra numarası"
      onChange={(e) => setDraft(e.target.value.replace(/\D/g, ''))}
      onFocus={(e) => {
        onFocusChange(true)
        e.target.select()
      }}
      onBlur={() => {
        onFocusChange(false)
        commit()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          e.currentTarget.blur()
        } else if (e.key === 'Escape') {
          setDraft(String(position))
          e.currentTarget.blur()
        }
      }}
      className="w-11 shrink-0 rounded-md border border-white/10 bg-white/5 px-1 py-1 text-right text-sm tabular-nums text-white/70 outline-none transition hover:border-white/25 focus:border-emerald-300/60 focus:text-white"
    />
  )
}

function normalize(text: string) {
  return text.toLocaleLowerCase('tr')
}

// Sitede bir mekana (lokasyona) tıklanınca açılan ürün listesinin sırasını belirleme ekranı.
function AdminProductOrder() {
  const [locations, setLocations] = useState<Location[] | null>(null)
  const [locationId, setLocationId] = useState('')
  const [items, setItems] = useState<LocationProductOrderItem[] | null>(null)
  const [savedIds, setSavedIds] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [savedMessage, setSavedMessage] = useState(false)
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [overIndex, setOverIndex] = useState<number | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [matchCursor, setMatchCursor] = useState(0)
  const rowRefs = useRef(new Map<string, HTMLLIElement>())

  useEffect(() => {
    adminGetLocations()
      .then((locs) => {
        setLocations(locs)
        if (locs.length > 0) setLocationId(locs[0].id)
      })
      .catch((e) => setError(e.message))
  }, [])

  useEffect(() => {
    if (!locationId) return
    setItems(null)
    setError(null)
    setSavedMessage(false)
    setSearch('')
    setHighlightId(null)
    adminGetLocationProductOrder(locationId)
      .then((list) => {
        setItems(list)
        setSavedIds(list.map((p) => p.id))
      })
      .catch((e) => setError(e.message))
  }, [locationId])

  const query = normalize(search.trim())
  const matchIds =
    query && items
      ? items.filter((p) => normalize(`${p.urunTr} ${p.marka}`).includes(query)).map((p) => p.id)
      : []
  const activeMatchId = matchIds.length > 0 ? matchIds[matchCursor % matchIds.length] : null

  // Taşınan ya da aramada bulunan satırı görünür alana kaydır.
  const focusId = highlightId ?? activeMatchId
  useEffect(() => {
    if (focusId) rowRefs.current.get(focusId)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [focusId, matchCursor])

  useEffect(() => {
    if (!highlightId) return
    const timer = window.setTimeout(() => setHighlightId(null), 1500)
    return () => window.clearTimeout(timer)
  }, [highlightId])

  const isDirty = items !== null && items.map((p) => p.id).join('|') !== savedIds.join('|')

  useEffect(() => {
    if (!isDirty) return
    const handler = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [isDirty])

  function changeLocation(nextId: string) {
    if (isDirty && !window.confirm('Kaydedilmemiş sıralama değişiklikleri kaybolacak. Devam edilsin mi?')) return
    setLocationId(nextId)
  }

  function move(from: number, to: number) {
    if (!items || to < 0 || to >= items.length || from === to) return
    setItems(moveItem(items, from, to))
    setSavedMessage(false)
  }

  function moveToPosition(from: number, position: number) {
    if (!items) return
    const id = items[from].id
    move(from, position - 1)
    setHighlightId(id)
  }

  function handleReset() {
    if (!items) return
    const byId = new Map(items.map((p) => [p.id, p]))
    setItems(savedIds.map((id) => byId.get(id)!).filter(Boolean))
  }

  async function handleSave() {
    if (!items || !locationId) return
    setSaving(true)
    setError(null)
    try {
      const ids = items.map((p) => p.id)
      await adminSaveLocationProductOrder(locationId, ids)
      setSavedIds(ids)
      setSavedMessage(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sıralama kaydedilemedi')
    } finally {
      setSaving(false)
    }
  }

  function handleDrop(index: number) {
    if (dragIndex !== null) move(dragIndex, index)
    setDragIndex(null)
    setOverIndex(null)
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Ürün Sıralaması</h2>
          <p className="mt-1 text-sm text-white/50">
            Sitede mekana tıklanınca açılan listede ürünler burada belirlenen sırayla gösterilir. Satırları
            sürükleyerek, oklarla veya satır başındaki sıra numarasını değiştirerek taşıyıp kaydedin.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            disabled={!isDirty || saving}
            className="cursor-pointer rounded-full border border-white/20 bg-white/5 px-4 py-2 text-sm text-white/80 backdrop-blur-md transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Geri al
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty || saving}
            className="cursor-pointer rounded-full border border-[#1e3a8a]/40 bg-[#12245c]/70 px-4 py-2 text-sm font-medium text-emerald-300 backdrop-blur-md transition hover:bg-[#1a2f75]/80 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {saving ? 'Kaydediliyor...' : 'Kaydet'}
          </button>
        </div>
      </div>

      <label className="mb-4 block max-w-sm">
        <span className="mb-1 block text-xs text-white/50">Lokasyon</span>
        <select
          value={locationId}
          onChange={(e) => changeLocation(e.target.value)}
          disabled={!locations || locations.length === 0}
          className="w-full cursor-pointer rounded-lg border border-white/20 bg-[#0a1638] px-3 py-2 text-sm text-white outline-none focus:border-white/40"
        >
          {locations?.map((loc) => (
            <option key={loc.id} value={loc.id}>
              {loc.adTr}
            </option>
          ))}
        </select>
      </label>

      {items && items.length > 0 && (
        <div className="mb-4 flex max-w-sm items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setMatchCursor(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && matchIds.length > 0) {
                e.preventDefault()
                setMatchCursor((c) => (c + (e.shiftKey ? matchIds.length - 1 : 1)) % matchIds.length)
              }
            }}
            placeholder="Ürün veya marka ara..."
            className="w-full rounded-lg border border-white/20 bg-[#0a1638] px-3 py-2 text-sm text-white outline-none placeholder:text-white/30 focus:border-white/40"
          />
          {query && (
            <span className="shrink-0 text-xs tabular-nums text-white/50">
              {matchIds.length > 0 ? `${(matchCursor % matchIds.length) + 1}/${matchIds.length}` : 'Sonuç yok'}
            </span>
          )}
        </div>
      )}

      {error && <p className="mb-4 text-sm text-red-300">{error}</p>}
      {savedMessage && !isDirty && <p className="mb-4 text-sm text-emerald-300">Sıralama kaydedildi.</p>}
      {isDirty && <p className="mb-4 text-sm text-amber-300">Kaydedilmemiş değişiklikler var.</p>}

      <div className="overflow-hidden rounded-2xl border border-[#1e3a8a]/40 bg-[#0a1638]/60 backdrop-blur-md">
        {!locations ? (
          <p className="p-4 text-white/70">Yükleniyor...</p>
        ) : locations.length === 0 ? (
          <p className="p-4 text-sm text-white/50">Henüz lokasyon eklenmedi</p>
        ) : !items ? (
          <p className="p-4 text-white/70">Yükleniyor...</p>
        ) : items.length === 0 ? (
          <p className="p-4 text-sm text-white/50">
            Bu lokasyona bağlı ürün yok. Ürünler, ürün düzenleme formundaki lokasyon seçimiyle bağlanır.
          </p>
        ) : (
          <ul className="divide-y divide-[#1e3a8a]/30">
            {items.map((p, index) => (
              <li
                key={p.id}
                ref={(el) => {
                  if (el) rowRefs.current.set(p.id, el)
                  else rowRefs.current.delete(p.id)
                }}
                draggable={editingId !== p.id}
                onDragStart={(e) => {
                  setDragIndex(index)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                onDragOver={(e) => {
                  e.preventDefault()
                  if (overIndex !== index) setOverIndex(index)
                }}
                onDragLeave={() => setOverIndex((i) => (i === index ? null : i))}
                onDrop={(e) => {
                  e.preventDefault()
                  handleDrop(index)
                }}
                onDragEnd={() => {
                  setDragIndex(null)
                  setOverIndex(null)
                }}
                className={`flex cursor-grab items-center gap-3 px-4 py-2.5 transition active:cursor-grabbing ${
                  highlightId === p.id
                    ? 'bg-emerald-400/15'
                    : activeMatchId === p.id
                      ? 'bg-amber-300/15'
                      : matchIds.includes(p.id)
                        ? 'bg-amber-300/5'
                        : ''
                } ${
                  dragIndex === index ? 'opacity-40' : ''
                } ${
                  overIndex === index && dragIndex !== null && dragIndex !== index
                    ? dragIndex < index
                      ? 'shadow-[inset_0_-2px_0_0_#6ee7b7]'
                      : 'shadow-[inset_0_2px_0_0_#6ee7b7]'
                    : ''
                }`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4 shrink-0 text-white/30" aria-hidden>
                  <circle cx="9" cy="6" r="1.5" />
                  <circle cx="15" cy="6" r="1.5" />
                  <circle cx="9" cy="12" r="1.5" />
                  <circle cx="15" cy="12" r="1.5" />
                  <circle cx="9" cy="18" r="1.5" />
                  <circle cx="15" cy="18" r="1.5" />
                </svg>
                <PositionInput
                  position={index + 1}
                  max={items.length}
                  onCommit={(position) => moveToPosition(index, position)}
                  onFocusChange={(focused) => setEditingId((cur) => (focused ? p.id : cur === p.id ? null : cur))}
                />
                <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-white/5">
                  {p.gorselUrl && (
                    <img src={p.gorselUrl} alt="" draggable={false} className="h-full w-full object-contain" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-white">{p.urunTr}</p>
                  <p className="truncate text-xs text-white/50">
                    {p.marka}
                    {!p.yayinda && <span className="ml-2 text-amber-300/80">· Yayında değil</span>}
                  </p>
                </div>
                <div className="flex shrink-0 items-center">
                  <Tooltip label="En üste taşı">
                    <button type="button" onClick={() => move(index, 0)} disabled={index === 0} className={ICON_BUTTON}>
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                        <path d="m17 11-5-5-5 5" />
                        <path d="m17 18-5-5-5 5" />
                      </svg>
                    </button>
                  </Tooltip>
                  <Tooltip label="Yukarı taşı">
                    <button type="button" onClick={() => move(index, index - 1)} disabled={index === 0} className={ICON_BUTTON}>
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                        <path d="m18 15-6-6-6 6" />
                      </svg>
                    </button>
                  </Tooltip>
                  <Tooltip label="Aşağı taşı">
                    <button
                      type="button"
                      onClick={() => move(index, index + 1)}
                      disabled={index === items.length - 1}
                      className={ICON_BUTTON}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </button>
                  </Tooltip>
                  <Tooltip label="En alta taşı">
                    <button
                      type="button"
                      onClick={() => move(index, items.length - 1)}
                      disabled={index === items.length - 1}
                      className={ICON_BUTTON}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                        <path d="m7 6 5 5 5-5" />
                        <path d="m7 13 5 5 5-5" />
                      </svg>
                    </button>
                  </Tooltip>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export default AdminProductOrder
