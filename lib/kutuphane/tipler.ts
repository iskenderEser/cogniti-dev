// lib/kutuphane/tipler.ts
// Biblio (kutuphane_*) tabloları için ortak TypeScript tipleri ve saf girdi doğrulayıcıları.

import { kutuphaneYolGecerliMi } from "@/lib/kutuphane/medyaDogrulama";

export type KutuphaneSistemDurum = "taslak" | "yayinda" | "arsiv";
export type KutuphaneHastalikDurum = "taslak" | "yayinda";
export type KutuphaneEtiketTarafi = "sol" | "sag";

export interface KutuphaneTedaviSecenegi {
  ad: string;
  rol_etiketi: string;
  aciklama: string;
}

export interface KutuphanePratikNotlar {
  ortak: string[];
  eczane: string[];
  saha: string[];
}

export interface KutuphaneSistem {
  sistem_id: string;
  slug: string;
  ad: string;
  alt_baslik: string;
  ikon: string;
  sira: number;
  durum: KutuphaneSistemDurum;
  ozet_metin: string;
  anatomi_gorsel_yolu: string | null;
  anatomi_gorsel_genislik: number | null;
  anatomi_gorsel_yukseklik: number | null;
  gorsel_kaynak_atfi: string | null;
  ozet_ses_yolu: string | null;
  model_3d_yolu: string | null;
  created_at: string;
  updated_at: string;
  anatomi_gorsel_url?: string | null;
  ozet_ses_url?: string | null;
  nokta_sayisi?: number;
  hastalik_sayisi?: number;
  soru_sayisi?: number;
}

export interface KutuphaneAnatomiNoktasi {
  nokta_id: string;
  sistem_id: string;
  etiket: string;
  alt_etiket: string;
  x_orani: number;
  y_orani: number;
  etiket_tarafi: KutuphaneEtiketTarafi;
  aciklama: string;
  ses_yolu: string | null;
  yakin_plan_gorsel_yolu: string | null;
  sira: number;
  created_at: string;
  updated_at: string;
  ses_url?: string | null;
  yakin_plan_gorsel_url?: string | null;
}

export interface KutuphaneHastalik {
  hastalik_id: string;
  sistem_id: string;
  slug: string;
  ad: string;
  kisa_tanim: string;
  sira: number;
  durum: KutuphaneHastalikDurum;
  fizyopatoloji_maddeleri: string[];
  belirti_maddeleri: string[];
  tedavi_secenekleri: KutuphaneTedaviSecenegi[];
  pratik_notlar: KutuphanePratikNotlar;
  mekanizma_gorsel_yolu: string | null;
  mekanizma_kaynak_atfi: string | null;
  hastalik_ses_yolu: string | null;
  tedavi_ses_yolu: string | null;
  created_at: string;
  updated_at: string;
  mekanizma_gorsel_url?: string | null;
  hastalik_ses_url?: string | null;
  tedavi_ses_url?: string | null;
}

export interface KutuphaneSoru {
  soru_id: string;
  sistem_id: string;
  hastalik_id: string | null;
  soru_metni: string;
  secenekler: string[];
  dogru_index: number;
  aciklama: string;
  sira: number;
  created_at: string;
  updated_at: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SISTEM_DURUMLARI = new Set<KutuphaneSistemDurum>(["taslak", "yayinda", "arsiv"]);
const HASTALIK_DURUMLARI = new Set<KutuphaneHastalikDurum>(["taslak", "yayinda"]);
const ETIKET_TARAFLARI = new Set<KutuphaneEtiketTarafi>(["sol", "sag"]);

export function kutuphaneUuidMi(deger: unknown): deger is string {
  return typeof deger === "string" && UUID_REGEX.test(deger.trim());
}

export function slugOlustur(metin: string): string {
  return metin
    .trim()
    .toLocaleLowerCase("tr-TR")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

function temizMetin(deger: unknown, azamiUzunluk: number): string {
  if (typeof deger !== "string") return "";
  return deger.trim().slice(0, azamiUzunluk);
}

function temizMetinDizisi(deger: unknown, azamiOge = 30, azamiUzunluk = 600): string[] {
  if (!Array.isArray(deger)) return [];
  return deger
    .filter((x): x is string => typeof x === "string")
    .map((x) => x.trim().slice(0, azamiUzunluk))
    .filter((x) => x.length > 0)
    .slice(0, azamiOge);
}

function opsiyonelMedyaYolu(
  deger: unknown,
  tur: "gorsel" | "ses"
): { ok: true; yol: string | null } | { ok: false; hata: string } {
  if (deger === null || deger === undefined || deger === "") {
    return { ok: true, yol: null };
  }
  if (typeof deger !== "string" || !kutuphaneYolGecerliMi(deger.trim(), tur)) {
    return {
      ok: false,
      hata: tur === "gorsel" ? "Geçersiz görsel dosya yolu." : "Geçersiz ses dosya yolu.",
    };
  }
  return { ok: true, yol: deger.trim() };
}

function tamsayi(deger: unknown, varsayilan = 0): number {
  const n = typeof deger === "number" ? deger : Number(deger);
  return Number.isFinite(n) ? Math.trunc(n) : varsayilan;
}

function pozitifOpsiyonelTamsayi(deger: unknown): number | null {
  if (deger === null || deger === undefined || deger === "") return null;
  const n = typeof deger === "number" ? deger : Number(deger);
  return Number.isFinite(n) && Math.trunc(n) > 0 ? Math.trunc(n) : null;
}

export function sistemOlusturmaDogrula(body: Record<string, unknown>) {
  const ad = temizMetin(body.ad, 160);
  if (!ad) return { ok: false as const, hata: "Sistem adı zorunludur." };

  const slug = slugOlustur(typeof body.slug === "string" && body.slug.trim() ? body.slug : ad);
  if (!slug) return { ok: false as const, hata: "Geçerli bir kısa adres (slug) oluşturulamadı." };

  const durumHam = typeof body.durum === "string" ? body.durum.trim() : "taslak";
  if (!SISTEM_DURUMLARI.has(durumHam as KutuphaneSistemDurum)) {
    return { ok: false as const, hata: "Geçersiz sistem durumu." };
  }

  const gorsel = opsiyonelMedyaYolu(body.anatomi_gorsel_yolu, "gorsel");
  if (!gorsel.ok) return gorsel;
  const ses = opsiyonelMedyaYolu(body.ozet_ses_yolu, "ses");
  if (!ses.ok) return ses;

  return {
    ok: true as const,
    veri: {
      ad,
      slug,
      alt_baslik: temizMetin(body.alt_baslik, 240),
      ikon: temizMetin(body.ikon, 40) || "stethoscope",
      sira: Math.max(0, tamsayi(body.sira, 0)),
      durum: durumHam as KutuphaneSistemDurum,
      ozet_metin: temizMetin(body.ozet_metin, 4500),
      anatomi_gorsel_yolu: gorsel.yol,
      anatomi_gorsel_genislik: pozitifOpsiyonelTamsayi(body.anatomi_gorsel_genislik),
      anatomi_gorsel_yukseklik: pozitifOpsiyonelTamsayi(body.anatomi_gorsel_yukseklik),
      gorsel_kaynak_atfi: temizMetin(body.gorsel_kaynak_atfi, 300) || null,
      ozet_ses_yolu: ses.yol,
    },
  };
}

export function sistemGuncellemeDogrula(body: Record<string, unknown>) {
  const veri: Record<string, unknown> = {};

  if (Object.hasOwn(body, "ad")) {
    const ad = temizMetin(body.ad, 160);
    if (!ad) return { ok: false as const, hata: "Sistem adı boş olamaz." };
    veri.ad = ad;
  }
  if (Object.hasOwn(body, "slug")) {
    const slug = slugOlustur(String(body.slug ?? ""));
    if (!slug) return { ok: false as const, hata: "Geçerli bir kısa adres (slug) girin." };
    veri.slug = slug;
  }
  if (Object.hasOwn(body, "alt_baslik")) veri.alt_baslik = temizMetin(body.alt_baslik, 240);
  if (Object.hasOwn(body, "ikon")) veri.ikon = temizMetin(body.ikon, 40) || "stethoscope";
  if (Object.hasOwn(body, "sira")) veri.sira = Math.max(0, tamsayi(body.sira, 0));
  if (Object.hasOwn(body, "durum")) {
    const durumHam = String(body.durum ?? "").trim();
    if (!SISTEM_DURUMLARI.has(durumHam as KutuphaneSistemDurum)) {
      return { ok: false as const, hata: "Geçersiz sistem durumu." };
    }
    veri.durum = durumHam;
  }
  if (Object.hasOwn(body, "ozet_metin")) veri.ozet_metin = temizMetin(body.ozet_metin, 4500);
  if (Object.hasOwn(body, "anatomi_gorsel_yolu")) {
    const gorsel = opsiyonelMedyaYolu(body.anatomi_gorsel_yolu, "gorsel");
    if (!gorsel.ok) return gorsel;
    veri.anatomi_gorsel_yolu = gorsel.yol;
  }
  if (Object.hasOwn(body, "anatomi_gorsel_genislik")) {
    veri.anatomi_gorsel_genislik = pozitifOpsiyonelTamsayi(body.anatomi_gorsel_genislik);
  }
  if (Object.hasOwn(body, "anatomi_gorsel_yukseklik")) {
    veri.anatomi_gorsel_yukseklik = pozitifOpsiyonelTamsayi(body.anatomi_gorsel_yukseklik);
  }
  if (Object.hasOwn(body, "gorsel_kaynak_atfi")) {
    veri.gorsel_kaynak_atfi = temizMetin(body.gorsel_kaynak_atfi, 300) || null;
  }
  if (Object.hasOwn(body, "ozet_ses_yolu")) {
    const ses = opsiyonelMedyaYolu(body.ozet_ses_yolu, "ses");
    if (!ses.ok) return ses;
    veri.ozet_ses_yolu = ses.yol;
  }

  if (Object.keys(veri).length === 0) {
    return { ok: false as const, hata: "Güncellenecek alan gönderilmedi." };
  }
  return { ok: true as const, veri };
}

export function noktaGirdisiDogrula(body: Record<string, unknown>) {
  const etiket = temizMetin(body.etiket, 120);
  if (!etiket) return { ok: false as const, hata: "Nokta etiketi zorunludur." };

  const x = Number(body.x_orani);
  const y = Number(body.y_orani);
  if (!Number.isFinite(x) || x < 0 || x > 100 || !Number.isFinite(y) || y < 0 || y > 100) {
    return { ok: false as const, hata: "Koordinatlar 0 ile 100 arasında olmalıdır." };
  }

  const taraf = typeof body.etiket_tarafi === "string" ? body.etiket_tarafi.trim() : "sag";
  if (!ETIKET_TARAFLARI.has(taraf as KutuphaneEtiketTarafi)) {
    return { ok: false as const, hata: "Etiket tarafı 'sol' veya 'sag' olmalıdır." };
  }

  const ses = opsiyonelMedyaYolu(body.ses_yolu, "ses");
  if (!ses.ok) return ses;
  const yakinPlan = opsiyonelMedyaYolu(body.yakin_plan_gorsel_yolu, "gorsel");
  if (!yakinPlan.ok) return yakinPlan;

  return {
    ok: true as const,
    veri: {
      etiket,
      alt_etiket: temizMetin(body.alt_etiket, 160),
      x_orani: Math.round(x * 100) / 100,
      y_orani: Math.round(y * 100) / 100,
      etiket_tarafi: taraf as KutuphaneEtiketTarafi,
      aciklama: temizMetin(body.aciklama, 4500),
      ses_yolu: ses.yol,
      yakin_plan_gorsel_yolu: yakinPlan.yol,
      sira: Math.max(0, tamsayi(body.sira, 0)),
    },
  };
}

export function hastalikGirdisiDogrula(body: Record<string, unknown>) {
  const ad = temizMetin(body.ad, 160);
  if (!ad) return { ok: false as const, hata: "Hastalık adı zorunludur." };

  const slug = slugOlustur(typeof body.slug === "string" && body.slug.trim() ? body.slug : ad);
  if (!slug) return { ok: false as const, hata: "Geçerli bir hastalık kısa adresi oluşturulamadı." };

  const durumHam = typeof body.durum === "string" ? body.durum.trim() : "taslak";
  if (!HASTALIK_DURUMLARI.has(durumHam as KutuphaneHastalikDurum)) {
    return { ok: false as const, hata: "Geçersiz hastalık durumu." };
  }

  const tedaviHam = Array.isArray(body.tedavi_secenekleri) ? body.tedavi_secenekleri : [];
  const tedavi_secenekleri: KutuphaneTedaviSecenegi[] = tedaviHam
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item) => ({
      ad: temizMetin(item.ad, 160),
      rol_etiketi: temizMetin(item.rol_etiketi, 100),
      aciklama: temizMetin(item.aciklama, 600),
    }))
    .filter((item) => item.ad.length > 0)
    .slice(0, 20);

  const notHam = body.pratik_notlar && typeof body.pratik_notlar === "object"
    ? (body.pratik_notlar as Record<string, unknown>)
    : {};
  const pratik_notlar: KutuphanePratikNotlar = {
    ortak: temizMetinDizisi(notHam.ortak, 15, 500),
    eczane: temizMetinDizisi(notHam.eczane, 15, 500),
    saha: temizMetinDizisi(notHam.saha, 15, 500),
  };

  const mekanizmaGorsel = opsiyonelMedyaYolu(body.mekanizma_gorsel_yolu, "gorsel");
  if (!mekanizmaGorsel.ok) return mekanizmaGorsel;
  const hastalikSes = opsiyonelMedyaYolu(body.hastalik_ses_yolu, "ses");
  if (!hastalikSes.ok) return hastalikSes;
  const tedaviSes = opsiyonelMedyaYolu(body.tedavi_ses_yolu, "ses");
  if (!tedaviSes.ok) return tedaviSes;

  return {
    ok: true as const,
    veri: {
      ad,
      slug,
      kisa_tanim: temizMetin(body.kisa_tanim, 1000),
      sira: Math.max(0, tamsayi(body.sira, 0)),
      durum: durumHam as KutuphaneHastalikDurum,
      fizyopatoloji_maddeleri: temizMetinDizisi(body.fizyopatoloji_maddeleri, 20, 600),
      belirti_maddeleri: temizMetinDizisi(body.belirti_maddeleri, 20, 400),
      tedavi_secenekleri,
      pratik_notlar,
      mekanizma_gorsel_yolu: mekanizmaGorsel.yol,
      mekanizma_kaynak_atfi: temizMetin(body.mekanizma_kaynak_atfi, 300) || null,
      hastalik_ses_yolu: hastalikSes.yol,
      tedavi_ses_yolu: tedaviSes.yol,
    },
  };
}

export function soruGirdisiDogrula(body: Record<string, unknown>) {
  const soru_metni = temizMetin(body.soru_metni, 1000);
  if (!soru_metni) return { ok: false as const, hata: "Soru metni zorunludur." };

  const secenekler = temizMetinDizisi(body.secenekler, 6, 400);
  if (secenekler.length < 2) {
    return { ok: false as const, hata: "En az 2 seçenek girilmelidir." };
  }

  const dogru_index = tamsayi(body.dogru_index, -1);
  if (dogru_index < 0 || dogru_index >= secenekler.length) {
    return { ok: false as const, hata: "Doğru seçenek işareti geçerli seçenek aralığında olmalıdır." };
  }

  let hastalik_id: string | null = null;
  if (body.hastalik_id !== null && body.hastalik_id !== undefined && body.hastalik_id !== "") {
    if (!kutuphaneUuidMi(body.hastalik_id)) {
      return { ok: false as const, hata: "Geçersiz hastalık bağlantısı." };
    }
    hastalik_id = body.hastalik_id.trim();
  }

  return {
    ok: true as const,
    veri: {
      hastalik_id,
      soru_metni,
      secenekler,
      dogru_index,
      aciklama: temizMetin(body.aciklama, 1200),
      sira: Math.max(0, tamsayi(body.sira, 0)),
    },
  };
}
