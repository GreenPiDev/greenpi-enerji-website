import { API_BASE_URL, type Location, type Category, type Product } from './api'

export type { Location, Category, Product }

export type ProductInput = {
  marka: string
  urunTr: string
  urunEn: string | null
  urunRu: string | null
  urunAr: string | null
  urunAz: string | null
  katalogLink: string | null
  urunWebLink: string | null
  datasheetLink: string | null
  gorselUrl: string | null
  model3dUrl: string | null
  aciklamaTr: string | null
  aciklamaEn: string | null
  aciklamaRu: string | null
  aciklamaAr: string | null
  aciklamaAz: string | null
  yayinda: boolean
  lokasyonlar: string[]
  kategoriler: string[]
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers },
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(typeof body.error === 'string' ? body.error : `İstek başarısız: ${res.status}`)
  }
  return res.json()
}

export function adminLogin(password: string) {
  return request<{ ok: true }>('/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
  })
}

export function adminLogout() {
  return request<{ ok: true }>('/admin/logout', { method: 'POST' })
}

export function adminMe() {
  return request<{ ok: true }>('/admin/me')
}

export function adminChangePassword(currentPassword: string, newPassword: string) {
  return request<{ ok: true }>('/admin/password', {
    method: 'PUT',
    body: JSON.stringify({ currentPassword, newPassword }),
  })
}

export function adminGetProducts() {
  return request<Product[]>('/admin/products')
}

export function adminCreateProduct(data: ProductInput) {
  return request<Product>('/admin/products', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function adminUpdateProduct(id: string, data: ProductInput) {
  return request<Product>(`/admin/products/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  })
}

export function adminDeleteProduct(id: string) {
  return request<{ ok: true }>(`/admin/products/${id}`, { method: 'DELETE' })
}

export type LocationInput = {
  adTr: string
  adEn?: string | null
  adRu?: string | null
  adAr?: string | null
  adAz?: string | null
  aciklamaTr?: string | null
  aciklamaEn?: string | null
  aciklamaRu?: string | null
  aciklamaAr?: string | null
  aciklamaAz?: string | null
  sira?: number
  xPercent?: number | null
  yPercent?: number | null
}

export function adminGetLocations() {
  return request<Location[]>('/admin/locations')
}

export function adminCreateLocation(data: LocationInput) {
  return request<Location>('/admin/locations', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function adminUpdateLocation(id: string, data: LocationInput) {
  return request<Location>(`/admin/locations/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  })
}

export function adminDeleteLocation(id: string) {
  return request<{ ok: true }>(`/admin/locations/${id}`, { method: 'DELETE' })
}

export type LocationProductOrderItem = {
  id: string
  marka: string
  urunTr: string
  gorselUrl: string | null
  yayinda: boolean
  sira: number
}

export function adminGetLocationProductOrder(locationId: string) {
  return request<LocationProductOrderItem[]>(`/admin/locations/${locationId}/product-order`)
}

export function adminSaveLocationProductOrder(locationId: string, productIds: string[]) {
  return request<{ ok: true }>(`/admin/locations/${locationId}/product-order`, {
    method: 'PUT',
    body: JSON.stringify({ productIds }),
  })
}

export type CategoryInput = {
  adTr: string
  adEn?: string | null
  adRu?: string | null
  adAr?: string | null
  adAz?: string | null
  aciklamaTr?: string | null
  aciklamaEn?: string | null
  aciklamaRu?: string | null
  aciklamaAr?: string | null
  aciklamaAz?: string | null
  sira?: number
}

export function adminGetCategories() {
  return request<Category[]>('/admin/categories')
}

export function adminCreateCategory(data: CategoryInput) {
  return request<Category>('/admin/categories', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function adminUpdateCategory(id: string, data: CategoryInput) {
  return request<Category>(`/admin/categories/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  })
}

export function adminDeleteCategory(id: string) {
  return request<{ ok: true }>(`/admin/categories/${id}`, { method: 'DELETE' })
}

export async function adminUploadImage(file: File): Promise<{ url: string }> {
  return adminUploadFile(file, 'product-images')
}

export async function adminUploadModel3d(file: File): Promise<{ url: string }> {
  return adminUploadFile(file, 'product-models')
}

async function adminUploadFile(
  file: File,
  folder: 'product-images' | 'hero-videos' | 'product-models'
): Promise<{ url: string }> {
  const formData = new FormData()
  formData.append('file', file)
  const res = await fetch(`${API_BASE_URL}/admin/upload?folder=${folder}`, {
    method: 'POST',
    credentials: 'include',
    body: formData,
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(typeof body.error === 'string' ? body.error : `Yükleme başarısız: ${res.status}`)
  }
  return res.json()
}

export type StatsRange = 7 | 30 | 90

export type StatsCount = { id: string; count: number }
export type StatsDay = { date: string; views: number; contacts: number; downloads: number; productViews: number }
export type StatsProduct = { id: string; label: string; summary: number; detail: number }
export type StatsDownload = { id: string; label: string; count: number }
export type StatsReport = {
  days: StatsDay[]
  pages: StatsCount[]
  locales: StatsCount[]
  contacts: StatsCount[]
  products: StatsProduct[]
  downloads: StatsDownload[]
}

export function adminGetStats(days: StatsRange) {
  return request<StatsReport>(`/admin/stats?days=${days}`)
}
