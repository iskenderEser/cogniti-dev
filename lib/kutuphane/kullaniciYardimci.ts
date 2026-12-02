// lib/kutuphane/kullaniciYardimci.ts
// Biblio kullanıcı arayüzü için saf rol lensi ve arama yardımcıları.

import { TUKETICI_ROLLER, YONLENDIRICI_ROLLER } from "@/lib/utils/roller";
import type { KimlikTuru } from "@/types/auth";

export type PratikNotLensi = "ortak" | "eczane" | "saha";

/** Kullanıcının kimlik türüne ve rolüne göre varsayılan pratik not sekmesini seçer. */
export function varsayilanPratikLensi(
  kimlikTuru: KimlikTuru | null | undefined,
  rol: string | null | undefined
): PratikNotLensi {
  if (kimlikTuru === "eclub_kisi") return "eczane";
  const r = (rol ?? "").trim().toLowerCase();
  if (TUKETICI_ROLLER.includes(r) || YONLENDIRICI_ROLLER.includes(r)) {
    return "saha";
  }
  return "ortak";
}

/** Sistem listesini Türkçe büyük/küçük harf duyarlı olmadan arar. */
export function sistemAraFiltrele<T extends { ad: string; alt_baslik?: string; slug?: string }>(
  sistemler: readonly T[],
  sorgu: string
): T[] {
  const aranan = sorgu.trim().toLocaleLowerCase("tr-TR");
  if (!aranan) return [...sistemler];
  return sistemler.filter((s) => {
    const metin = `${s.ad} ${s.alt_baslik ?? ""} ${s.slug ?? ""}`.toLocaleLowerCase("tr-TR");
    return metin.includes(aranan);
  });
}

/** Saniyeyi m:ss biçiminde gösterir. */
export function sureBicimle(saniye: number): string {
  if (!Number.isFinite(saniye) || saniye <= 0) return "0:00";
  const toplam = Math.floor(saniye);
  const dk = Math.floor(toplam / 60);
  const sn = toplam % 60;
  return `${dk}:${String(sn).padStart(2, "0")}`;
}
