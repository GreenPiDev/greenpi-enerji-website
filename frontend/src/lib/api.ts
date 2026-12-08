export const API_BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4100";

export type Location = {
  id: string;
  adTr: string;
  adEn: string | null;
  adRu: string | null;
  adAr: string | null;
  adAz: string | null;
  aciklamaTr: string | null;
  aciklamaEn: string | null;
  aciklamaRu: string | null;
  aciklamaAr: string | null;
  aciklamaAz: string | null;
  sira: number;
  xPercent: number | null;
  yPercent: number | null;
};
export type Category = {
  id: string;
  adTr: string;
  adEn: string | null;
  adRu: string | null;
  adAr: string | null;
  adAz: string | null;
  aciklamaTr: string | null;
  aciklamaEn: string | null;
  aciklamaRu: string | null;
  aciklamaAr: string | null;
  aciklamaAz: string | null;
  sira: number;
};
export type Product = {
  id: string;
  marka: string;
  urunTr: string;
  urunEn: string | null;
  urunRu: string | null;
  urunAr: string | null;
  urunAz: string | null;
  katalogLink: string | null;
  urunWebLink: string | null;
  datasheetLink: string | null;
  gorselUrl: string | null;
  model3dUrl: string | null;
  aciklamaTr: string | null;
  aciklamaEn: string | null;
  aciklamaRu: string | null;
  aciklamaAr: string | null;
  aciklamaAz: string | null;
  yayinda: boolean;
  ozetGoruntulemeSayisi: number;
  detayGoruntulemeSayisi: number;
  lokasyonlar: string[];
  /** Lokasyon id -> o lokasyondaki gösterim sırası (küçük olan önce). Admin paneldeki "Ürün Sıralaması" ekranından yönetilir. */
  lokasyonSiralari: Record<string, number>;
  kategoriler: string[];
};

/**
 * Ürünleri, admin panelde verilen lokasyon için belirlenen sıraya göre dizer.
 * O lokasyona bağlı olmayan ürünler (başka bir filtreden gelenler) sona, kendi aralarındaki sırayı koruyarak eklenir.
 */
export function sortByLocationOrder(products: Product[], locationId: string): Product[] {
  return products
    .map((product, index) => ({ product, index, rank: product.lokasyonSiralari?.[locationId] }))
    .sort((a, b) => {
      if (a.rank == null && b.rank == null) return a.index - b.index;
      if (a.rank == null) return 1;
      if (b.rank == null) return -1;
      return a.rank - b.rank || a.index - b.index;
    })
    .map((x) => x.product);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `İstek başarısız: ${res.status}`);
  }
  return res.json();
}

export function getLocations() {
  return request<Location[]>("/api/locations");
}

export function getCategories() {
  return request<Category[]>("/api/categories");
}

export function getProducts(filters?: { lokasyon?: string; kategori?: string }) {
  const params = new URLSearchParams();
  if (filters?.lokasyon) params.set("lokasyon", filters.lokasyon);
  if (filters?.kategori) params.set("kategori", filters.kategori);
  const qs = params.toString();
  return request<Product[]>(`/api/products${qs ? `?${qs}` : ""}`);
}

export function trackProductSummaryView(id: string) {
  return request<{ ok: true }>(`/api/products/${id}/view-summary`, { method: "POST", body: "{}" });
}

export function trackProductDetailView(id: string) {
  return request<{ ok: true }>(`/api/products/${id}/view-detail`, { method: "POST", body: "{}" });
}
