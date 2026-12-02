import "server-only";

// lib/kutuphane/medya.ts
// Biblio 2D görselleri ve Türkçe MP3 sesleri için Bunny Learning Storage sarmalayıcısı.
// Statik görsel ve MP3 dosyaları kutuphane/gorseller/... ve kutuphane/sesler/... altında saklanır.

import { createHash } from "node:crypto";
import {
  bunnyCdnImzaliUrl,
  bunnyStorageNesneSil,
  bunnyStorageNesneYukle,
  bunnyStorageOrtami,
} from "@/lib/ogrenmeAraci/bunnyStorage";
import {
  kutuphaneGorselDogrula,
  kutuphaneNesneYoluOlustur,
  kutuphaneSesDogrula,
  kutuphaneYolGecerliMi,
  type KutuphaneMedyaTuru,
} from "@/lib/kutuphane/medyaDogrulama";

export function kutuphaneMedyaHazirMi(): boolean {
  return Boolean(bunnyStorageOrtami());
}

export type KutuphaneYuklemeSonucu =
  | { ok: true; dosyaYolu: string; erisimUrl: string; boyutBayt: number }
  | { ok: false; durum: number; hata: string };

export async function kutuphaneGorselYukle(girdi: {
  dosyaAdi: string;
  mimeType: string;
  baytlar: Uint8Array;
  kapsam?: string | null;
}): Promise<KutuphaneYuklemeSonucu> {
  if (!kutuphaneMedyaHazirMi()) {
    return { ok: false, durum: 503, hata: "Medya depolama hizmeti yapılandırılmamış." };
  }

  const dogrulama = kutuphaneGorselDogrula({
    dosyaAdi: girdi.dosyaAdi,
    mimeType: girdi.mimeType,
    dosyaBoyutu: girdi.baytlar.byteLength,
    baytlar: girdi.baytlar,
  });
  if (!dogrulama.ok) {
    return { ok: false, durum: 400, hata: dogrulama.hata };
  }

  const dosyaYolu = kutuphaneNesneYoluOlustur({
    tur: "gorsel",
    kapsam: girdi.kapsam,
    uzanti: dogrulama.uzanti,
  });
  const checksumSha256 = createHash("sha256").update(girdi.baytlar).digest("hex");

  const yuklendi = await bunnyStorageNesneYukle({
    dosyaYolu,
    mimeType: dogrulama.mimeType,
    checksumSha256,
    govde: girdi.baytlar,
  });
  if (!yuklendi) {
    return { ok: false, durum: 502, hata: "Görsel Bunny CDN depolamasına aktarılamadı." };
  }

  const erisimUrl = bunnyCdnImzaliUrl(dosyaYolu);
  if (!erisimUrl) {
    return { ok: false, durum: 503, hata: "Görsel erişim adresi üretilemedi." };
  }

  return {
    ok: true,
    dosyaYolu,
    erisimUrl,
    boyutBayt: girdi.baytlar.byteLength,
  };
}

export async function kutuphaneSesYukle(girdi: {
  dosyaAdi: string;
  mimeType: string;
  baytlar: Uint8Array;
  kapsam?: string | null;
}): Promise<KutuphaneYuklemeSonucu> {
  if (!kutuphaneMedyaHazirMi()) {
    return { ok: false, durum: 503, hata: "Medya depolama hizmeti yapılandırılmamış." };
  }

  const dogrulama = kutuphaneSesDogrula({
    dosyaAdi: girdi.dosyaAdi,
    mimeType: girdi.mimeType,
    dosyaBoyutu: girdi.baytlar.byteLength,
    baytlar: girdi.baytlar,
  });
  if (!dogrulama.ok) {
    return { ok: false, durum: 400, hata: dogrulama.hata };
  }

  const dosyaYolu = kutuphaneNesneYoluOlustur({
    tur: "ses",
    kapsam: girdi.kapsam,
    uzanti: dogrulama.uzanti,
  });
  const checksumSha256 = createHash("sha256").update(girdi.baytlar).digest("hex");

  const yuklendi = await bunnyStorageNesneYukle({
    dosyaYolu,
    mimeType: dogrulama.mimeType,
    checksumSha256,
    govde: girdi.baytlar,
  });
  if (!yuklendi) {
    return { ok: false, durum: 502, hata: "Ses dosyası Bunny CDN depolamasına aktarılamadı." };
  }

  const erisimUrl = bunnyCdnImzaliUrl(dosyaYolu);
  if (!erisimUrl) {
    return { ok: false, durum: 503, hata: "Ses erişim adresi üretilemedi." };
  }

  return {
    ok: true,
    dosyaYolu,
    erisimUrl,
    boyutBayt: girdi.baytlar.byteLength,
  };
}

/** Yalnızca kutuphane/ altındaki doğrulanmış nesneleri siler. */
export async function kutuphaneMedyaSil(
  dosyaYolu: string | null | undefined,
  tur?: KutuphaneMedyaTuru
): Promise<boolean> {
  if (!kutuphaneYolGecerliMi(dosyaYolu, tur)) return false;
  return bunnyStorageNesneSil(dosyaYolu);
}

/** Yalnızca kutuphane/ altındaki doğrulanmış nesneler için imzalı Bunny CDN adresi üretir. */
export function kutuphaneMedyaImzaliUrl(
  dosyaYolu: string | null | undefined,
  tur?: KutuphaneMedyaTuru
): string | null {
  if (!kutuphaneYolGecerliMi(dosyaYolu, tur)) return null;
  return bunnyCdnImzaliUrl(dosyaYolu);
}
