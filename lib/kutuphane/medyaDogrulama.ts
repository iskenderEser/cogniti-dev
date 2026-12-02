// lib/kutuphane/medyaDogrulama.ts
// Biblio (kutuphane) görsel, ses ve TTS girdileri için saf doğrulama yardımcıları.
// Video araçları bu akışa ASLA dahil edilmez (video yalnız Bunny Stream GUID standardındadır).

import { randomUUID } from "node:crypto";

export const KUTUPHANE_GORSEL_AZAMI_BAYT = 10 * 1024 * 1024; // 10 MB
export const KUTUPHANE_SES_AZAMI_BAYT = 15 * 1024 * 1024; // 15 MB
export const KUTUPHANE_TTS_AZAMI_KARAKTER = 4500;

export type KutuphaneMedyaTuru = "gorsel" | "ses";

const GORSEL_UZANTILARI = new Set(["jpg", "jpeg", "png", "webp"]);
const GORSEL_MIME_TURLERI = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const SES_UZANTILARI = new Set(["mp3"]);
const SES_MIME_TURLERI = new Set(["audio/mpeg", "audio/mp3"]);

function pngImzasi(baytlar: Uint8Array): boolean {
  return baytlar.length >= 8
    && [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => baytlar[i] === b);
}

function jpegImzasi(baytlar: Uint8Array): boolean {
  return baytlar.length >= 3
    && baytlar[0] === 0xff && baytlar[1] === 0xd8 && baytlar[2] === 0xff;
}

function webpImzasi(baytlar: Uint8Array): boolean {
  if (baytlar.length < 12) return false;
  const bas = new TextDecoder("ascii").decode(baytlar.slice(0, 4));
  const tur = new TextDecoder("ascii").decode(baytlar.slice(8, 12));
  return bas === "RIFF" && tur === "WEBP";
}

export function mp3ImzasiDogrula(baytlar: Uint8Array): boolean {
  if (baytlar.length < 4) return false;
  const id3 = new TextDecoder("ascii").decode(baytlar.slice(0, 3)) === "ID3";
  const mpegFrame = baytlar[0] === 0xff && (baytlar[1] & 0xe0) === 0xe0;
  return id3 || mpegFrame;
}

export function kutuphaneGorselDogrula(girdi: {
  dosyaAdi: string;
  mimeType: string;
  dosyaBoyutu: number;
  baytlar: Uint8Array;
}): { ok: true; uzanti: "jpg" | "png" | "webp"; mimeType: "image/jpeg" | "image/png" | "image/webp" } | { ok: false; hata: string } {
  const uzantiHam = girdi.dosyaAdi.trim().toLowerCase().split(".").pop() ?? "";
  const mimeHam = girdi.mimeType.trim().toLowerCase();

  if (!GORSEL_UZANTILARI.has(uzantiHam)) {
    return { ok: false, hata: "Yalnızca JPG, PNG veya WebP görseller yüklenebilir." };
  }
  if (!GORSEL_MIME_TURLERI.has(mimeHam)) {
    return { ok: false, hata: "Görsel MIME türü geçersiz. JPG, PNG veya WebP seçin." };
  }
  if (!Number.isSafeInteger(girdi.dosyaBoyutu) || girdi.dosyaBoyutu <= 0 || girdi.dosyaBoyutu > KUTUPHANE_GORSEL_AZAMI_BAYT) {
    return { ok: false, hata: "Görsel boyutu 10 MB sınırını aşamaz." };
  }
  if (girdi.baytlar.byteLength !== girdi.dosyaBoyutu) {
    return { ok: false, hata: "Görsel dosya boyutu doğrulanamadı." };
  }

  if ((uzantiHam === "jpg" || uzantiHam === "jpeg") && (mimeHam === "image/jpeg" || mimeHam === "image/jpg")) {
    if (!jpegImzasi(girdi.baytlar)) return { ok: false, hata: "Dosya içeriği geçerli bir JPEG görseli değil." };
    return { ok: true, uzanti: "jpg", mimeType: "image/jpeg" };
  }
  if (uzantiHam === "png" && mimeHam === "image/png") {
    if (!pngImzasi(girdi.baytlar)) return { ok: false, hata: "Dosya içeriği geçerli bir PNG görseli değil." };
    return { ok: true, uzanti: "png", mimeType: "image/png" };
  }
  if (uzantiHam === "webp" && mimeHam === "image/webp") {
    if (!webpImzasi(girdi.baytlar)) return { ok: false, hata: "Dosya içeriği geçerli bir WebP görseli değil." };
    return { ok: true, uzanti: "webp", mimeType: "image/webp" };
  }

  return { ok: false, hata: "Görsel uzantısı ve MIME türü birbiriyle uyumlu olmalıdır." };
}

export function kutuphaneSesDogrula(girdi: {
  dosyaAdi: string;
  mimeType: string;
  dosyaBoyutu: number;
  baytlar: Uint8Array;
}): { ok: true; uzanti: "mp3"; mimeType: "audio/mpeg" } | { ok: false; hata: string } {
  const uzantiHam = girdi.dosyaAdi.trim().toLowerCase().split(".").pop() ?? "";
  const mimeHam = girdi.mimeType.trim().toLowerCase();

  if (!SES_UZANTILARI.has(uzantiHam)) {
    return { ok: false, hata: "Yalnızca MP3 ses dosyaları yüklenebilir." };
  }
  if (!SES_MIME_TURLERI.has(mimeHam)) {
    return { ok: false, hata: "Ses dosyası MIME türü geçersiz. MP3 dosyası seçin." };
  }
  if (!Number.isSafeInteger(girdi.dosyaBoyutu) || girdi.dosyaBoyutu <= 0 || girdi.dosyaBoyutu > KUTUPHANE_SES_AZAMI_BAYT) {
    return { ok: false, hata: "Ses dosyası 15 MB sınırını aşamaz." };
  }
  if (girdi.baytlar.byteLength !== girdi.dosyaBoyutu) {
    return { ok: false, hata: "Ses dosya boyutu doğrulanamadı." };
  }
  if (!mp3ImzasiDogrula(girdi.baytlar)) {
    return { ok: false, hata: "Dosya içeriği geçerli bir MP3 ses kaydı değil." };
  }

  return { ok: true, uzanti: "mp3", mimeType: "audio/mpeg" };
}

export function kutuphaneKapsamTemizle(kapsam?: string | null): string {
  const temiz = (kapsam ?? "")
    .trim()
    .toLowerCase()
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  return temiz || "genel";
}

export function kutuphaneNesneYoluOlustur(girdi: {
  tur: KutuphaneMedyaTuru;
  kapsam?: string | null;
  uzanti: "jpg" | "png" | "webp" | "mp3";
}): string {
  const klasor = girdi.tur === "gorsel" ? "gorseller" : "sesler";
  const kapsam = kutuphaneKapsamTemizle(girdi.kapsam);
  return `kutuphane/${klasor}/${kapsam}/${randomUUID()}.${girdi.uzanti}`;
}

export function kutuphaneYolGecerliMi(
  dosyaYolu: string | null | undefined,
  tur?: KutuphaneMedyaTuru
): dosyaYolu is string {
  if (typeof dosyaYolu !== "string") return false;
  const yol = dosyaYolu.trim();
  if (!yol || yol.startsWith("/") || yol.includes("..") || yol.includes("\\")) return false;
  if (tur === "gorsel") {
    return /^kutuphane\/gorseller\/[a-z0-9-]+\/[a-z0-9-]+\.(jpg|png|webp)$/.test(yol);
  }
  if (tur === "ses") {
    return /^kutuphane\/sesler\/[a-z0-9-]+\/[a-z0-9-]+\.mp3$/.test(yol);
  }
  return /^kutuphane\/(gorseller\/[a-z0-9-]+\/[a-z0-9-]+\.(jpg|png|webp)|sesler\/[a-z0-9-]+\/[a-z0-9-]+\.mp3)$/.test(yol);
}

export function elevenlabsMetinHazirla(
  metin: unknown
): { ok: true; metin: string } | { ok: false; hata: string } {
  if (typeof metin !== "string") {
    return { ok: false, hata: "Seslendirilecek metin zorunludur." };
  }
  const temiz = metin.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim();
  if (temiz.length === 0) {
    return { ok: false, hata: "Seslendirilecek metin boş olamaz." };
  }
  if (temiz.length > KUTUPHANE_TTS_AZAMI_KARAKTER) {
    return {
      ok: false,
      hata: `Seslendirilecek metin en fazla ${KUTUPHANE_TTS_AZAMI_KARAKTER} karakter olabilir.`,
    };
  }
  return { ok: true, metin: temiz };
}

/**
 * Biblio seslendirmelerinde başlık sonralarına doğal durak (es) ve
 * parantez içlerine kısa vurgu arası ekler (ElevenLabs eleven_multilingual_v2 <break> standardı).
 */
export function elevenlabsOkumaMetniBicimle(metin: string): string {
  let sonuc = metin.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim();
  if (!sonuc) return "";

  // "ve/veya" ifadesi Türkçede akıcı okunur.
  sonuc = sonuc.replace(/\bve\/veya\b/gi, "ve veya");

  // Başlık sonralarına belirgin "es" (0.7 sn) ekle.
  sonuc = sonuc.replace(
    /\b(Temel\s+[Ff]izyopatoloji)\s*:?\s*/g,
    'Temel Fizyopatoloji. <break time="0.7s"/> '
  );
  sonuc = sonuc.replace(
    /\b(Başlıca\s+[Bb]elirtiler)\s*:?\s*/g,
    'Başlıca Belirtiler. <break time="0.7s"/> '
  );

  // "Kırmızı bayrak" öncesinde ve sonrasında belirgin "es" (0.6 sn) ekle.
  sonuc = sonuc.replace(
    /\b(Kırmızı\s+[Bb]ayrak)\s*:?\s*/g,
    '<break time="0.6s"/> Kırmızı bayrak. <break time="0.6s"/> '
  );

  // Parantez içleri için giriş/çıkışta kısa es (0.25 sn — Seçenek B).
  sonuc = sonuc.replace(
    /\(([^()]{1,240})\)/g,
    ' <break time="0.25s"/> $1 <break time="0.25s"/> '
  );

  return sonuc.replace(/[ \t]{2,}/g, " ").trim();
}

export interface ElevenLabsSesKaydi {
  voice_id: string;
  name: string;
  category?: string;
}

/** Hesaptaki ses listesinde istenen adı (varsayılan Mia) deterministik öncelikle eşleştirir. */
export function elevenlabsSesiSec(
  sesler: readonly ElevenLabsSesKaydi[],
  arananAd: string
): ElevenLabsSesKaydi | null {
  const hedef = arananAd.trim().toLocaleLowerCase("tr-TR");
  if (!hedef || sesler.length === 0) return null;

  const tam = sesler.find((s) => s.name.trim().toLocaleLowerCase("tr-TR") === hedef);
  if (tam) return tam;

  const onek = sesler.find((s) => {
    const ad = s.name.trim().toLocaleLowerCase("tr-TR");
    return ad.startsWith(`${hedef} `) || ad.startsWith(`${hedef}-`) || ad.startsWith(`${hedef}_`) || ad.startsWith(`${hedef}(`);
  });
  if (onek) return onek;

  const iceren = sesler.find((s) => s.name.trim().toLocaleLowerCase("tr-TR").includes(hedef));
  return iceren ?? null;
}
