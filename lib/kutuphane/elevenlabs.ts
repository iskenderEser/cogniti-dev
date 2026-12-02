import "server-only";

// lib/kutuphane/elevenlabs.ts
// ElevenLabs (varsayılan Mia sesi) üzerinden Türkçe MP3 üretimi.
// Yalnız Cogniti Admin sunucu uçlarından çağrılır; son kullanıcılar ElevenLabs'e hiç ulaşmaz.

import {
  elevenlabsMetinHazirla,
  elevenlabsOkumaMetniBicimle,
  elevenlabsSesiSec,
  kutuphaneSesDogrula,
  type ElevenLabsSesKaydi,
} from "@/lib/kutuphane/medyaDogrulama";

const ELEVENLABS_BASE_URL = "https://api.elevenlabs.io/v1";
const VARSAYILAN_SES_ADI = "Mia — Clear, Steady and Warm";
const VARSAYILAN_VOICE_ID = "PdYVUd1CAGSXsTvZZTNn";
const VARSAYILAN_MODEL_ID = "eleven_multilingual_v2";
const SES_ONBELLEK_OMRU_MS = 10 * 60 * 1000;

interface OnbellekSes {
  id: string;
  ad: string;
  bitisMs: number;
}

let miaOnbellek: OnbellekSes | null = null;

export function elevenlabsYapilandirma() {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim() || "";
  const sabitVoiceId = process.env.ELEVENLABS_BIBLIO_VOICE_ID?.trim() || VARSAYILAN_VOICE_ID;
  const sesAdi = process.env.ELEVENLABS_BIBLIO_VOICE_NAME?.trim() || VARSAYILAN_SES_ADI;
  const modelId = process.env.ELEVENLABS_BIBLIO_MODEL_ID?.trim() || VARSAYILAN_MODEL_ID;
  return {
    yapilandirildi: apiKey.length > 0,
    apiKey,
    sabitVoiceId,
    sesAdi,
    modelId,
  };
}

export async function elevenlabsSesleriListele(): Promise<
  { ok: true; sesler: ElevenLabsSesKaydi[] } | { ok: false; durum: number; hata: string }
> {
  const ayar = elevenlabsYapilandirma();
  if (!ayar.yapilandirildi) {
    return { ok: false, durum: 503, hata: "ElevenLabs API anahtarı (ELEVENLABS_API_KEY) tanımlı değil." };
  }

  try {
    const yanit = await fetch(`${ELEVENLABS_BASE_URL}/voices`, {
      method: "GET",
      headers: {
        "xi-api-key": ayar.apiKey,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });

    if (yanit.status === 401 || yanit.status === 403) {
      return { ok: false, durum: 502, hata: "ElevenLabs kimlik doğrulaması başarısız oldu." };
    }
    if (!yanit.ok) {
      return { ok: false, durum: 502, hata: "ElevenLabs ses listesi alınamadı." };
    }

    const veri = (await yanit.json()) as { voices?: Array<{ voice_id?: unknown; name?: unknown; category?: unknown }> };
    const sesler: ElevenLabsSesKaydi[] = (veri.voices ?? [])
      .filter((v): v is { voice_id: string; name: string; category?: string } =>
        typeof v.voice_id === "string" && v.voice_id.length > 0 && typeof v.name === "string" && v.name.length > 0
      )
      .map((v) => ({
        voice_id: v.voice_id,
        name: v.name,
        ...(typeof v.category === "string" ? { category: v.category } : {}),
      }));

    return { ok: true, sesler };
  } catch {
    return { ok: false, durum: 502, hata: "ElevenLabs servisine erişilemedi." };
  }
}

export async function elevenlabsVarsayilanSesiCoz(): Promise<
  { ok: true; voiceId: string; voiceAd: string } | { ok: false; durum: number; hata: string }
> {
  const ayar = elevenlabsYapilandirma();
  if (!ayar.yapilandirildi) {
    return { ok: false, durum: 503, hata: "ElevenLabs API anahtarı (ELEVENLABS_API_KEY) tanımlı değil." };
  }

  if (ayar.sabitVoiceId) {
    return { ok: true, voiceId: ayar.sabitVoiceId, voiceAd: ayar.sesAdi };
  }

  if (miaOnbellek && Date.now() < miaOnbellek.bitisMs) {
    return { ok: true, voiceId: miaOnbellek.id, voiceAd: miaOnbellek.ad };
  }

  const liste = await elevenlabsSesleriListele();
  if (!liste.ok) return liste;

  const eslesen = elevenlabsSesiSec(liste.sesler, ayar.sesAdi);
  if (!eslesen) {
    return {
      ok: false,
      durum: 404,
      hata: `ElevenLabs hesabında "${ayar.sesAdi}" sesi bulunamadı. İsterseniz ELEVENLABS_BIBLIO_VOICE_ID tanımlayabilirsiniz.`,
    };
  }

  miaOnbellek = {
    id: eslesen.voice_id,
    ad: eslesen.name,
    bitisMs: Date.now() + SES_ONBELLEK_OMRU_MS,
  };
  return { ok: true, voiceId: eslesen.voice_id, voiceAd: eslesen.name };
}

export type ElevenLabsTtsSonucu =
  | {
      ok: true;
      baytlar: Uint8Array;
      voiceId: string;
      voiceAd: string;
      modelId: string;
    }
  | { ok: false; durum: number; hata: string };

export async function elevenlabsTurkceMp3Uret(girdi: {
  metin: unknown;
  voiceId?: string | null;
}): Promise<ElevenLabsTtsSonucu> {
  const ayar = elevenlabsYapilandirma();
  if (!ayar.yapilandirildi) {
    return { ok: false, durum: 503, hata: "ElevenLabs API anahtarı (ELEVENLABS_API_KEY) tanımlı değil." };
  }

  const metinKontrol = elevenlabsMetinHazirla(girdi.metin);
  if (!metinKontrol.ok) {
    return { ok: false, durum: 400, hata: metinKontrol.hata };
  }

  let voiceId = typeof girdi.voiceId === "string" && /^[a-zA-Z0-9_-]{8,64}$/.test(girdi.voiceId.trim())
    ? girdi.voiceId.trim()
    : null;
  let voiceAd = ayar.sesAdi;

  if (!voiceId) {
    const cozulen = await elevenlabsVarsayilanSesiCoz();
    if (!cozulen.ok) return cozulen;
    voiceId = cozulen.voiceId;
    voiceAd = cozulen.voiceAd;
  }

  try {
    const yanit = await fetch(
      `${ELEVENLABS_BASE_URL}/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": ayar.apiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: elevenlabsOkumaMetniBicimle(metinKontrol.metin),
          model_id: ayar.modelId,
          language_code: "tr",
          voice_settings: {
            stability: 0.55,
            similarity_boost: 0.78,
            style: 0.15,
            use_speaker_boost: true,
          },
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(45_000),
      }
    );

    if (yanit.status === 401 || yanit.status === 403) {
      return { ok: false, durum: 502, hata: "ElevenLabs kimlik doğrulaması başarısız oldu." };
    }
    if (yanit.status === 429) {
      return { ok: false, durum: 429, hata: "ElevenLabs hız veya kota sınırına ulaşıldı. Lütfen biraz sonra tekrar deneyin." };
    }
    if (!yanit.ok) {
      return { ok: false, durum: 502, hata: "ElevenLabs seslendirme isteği başarısız oldu." };
    }

    const baytlar = new Uint8Array(await yanit.arrayBuffer());
    const mp3Kontrol = kutuphaneSesDogrula({
      dosyaAdi: "tts.mp3",
      mimeType: "audio/mpeg",
      dosyaBoyutu: baytlar.byteLength,
      baytlar,
    });
    if (!mp3Kontrol.ok) {
      return { ok: false, durum: 502, hata: "ElevenLabs geçerli bir MP3 ses verisi döndürmedi." };
    }

    return {
      ok: true,
      baytlar,
      voiceId,
      voiceAd,
      modelId: ayar.modelId,
    };
  } catch {
    return { ok: false, durum: 502, hata: "ElevenLabs seslendirme servisine erişilemedi." };
  }
}
