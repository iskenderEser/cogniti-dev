// scripts/lib/miaStudyo.mjs
// Stüdyo kalitesinde ElevenLabs Mia + ffmpeg Türkçe seslendirme üreticisi.
// - Başlık ve bölümleri ayrı okuyup araya milisaniyesi tam gerçek sessizlik ekler.
// - Parantez içlerini (/with-timestamps karakter zaman damgalarıyla) tonlamayı
//   kırmadan yumuşak geçişle -4 dB alçaltır.
// - Her bölümü SHA-256 anahtarıyla /tmp/cogniti-mia-cache altında saklar;
//   tek bir bölüm değiştiğinde diğer bölümler bit-birebir önbellekten gelir.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const FFMPEG = "/opt/homebrew/bin/ffmpeg";
const MIA_VOICE_ID = process.env.ELEVENLABS_BIBLIO_VOICE_ID?.trim() || "PdYVUd1CAGSXsTvZZTNn";
const ELEVEN_MODEL = process.env.ELEVENLABS_BIBLIO_MODEL_ID?.trim() || "eleven_multilingual_v2";
const ONBELLEK_DIZINI = join(tmpdir(), "cogniti-mia-cache");

/**
 * Metindeki (parantez içi) aralıkları çıkarır ve parantezsiz düz metindeki
 * [bas, bitis] karakter indekslerini döner.
 */
export function parantezAraliklariniCoz(hamMetin) {
  let duzMetin = "";
  const araliklar = [];
  const regex = /\(([^()]+)\)/g;
  let sonIndeks = 0;
  let eslesme;

  while ((eslesme = regex.exec(hamMetin)) !== null) {
    duzMetin += hamMetin.slice(sonIndeks, eslesme.index);
    const ic = eslesme[1].trim();
    if (ic.length > 0) {
      const bas = duzMetin.length;
      duzMetin += ic;
      const bitis = duzMetin.length - 1;
      araliklar.push({ bas, bitis, metin: ic });
    }
    sonIndeks = eslesme.index + eslesme[0].length;
  }
  duzMetin += hamMetin.slice(sonIndeks);
  const temiz = duzMetin.replace(/[ \t]{2,}/g, " ").trim();

  const eslesmis = [];
  let aramaBas = 0;
  for (const a of araliklar) {
    const idx = temiz.indexOf(a.metin, aramaBas);
    if (idx >= 0) {
      eslesmis.push({ bas: idx, bitis: idx + a.metin.length - 1, metin: a.metin });
      aramaBas = idx + a.metin.length;
    }
  }
  return { temizMetin: temiz, araliklar: eslesmis };
}

function zamanAraliklariniBul(alignment, araliklar) {
  if (!alignment || !Array.isArray(alignment.characters) || araliklar.length === 0) return [];
  const hizaliMetin = alignment.characters.join("");
  const baslar = alignment.character_start_times_seconds ?? [];
  const bitisler = alignment.character_end_times_seconds ?? [];
  const zamanlar = [];
  let aramaBas = 0;

  for (const a of araliklar) {
    const idx = hizaliMetin.indexOf(a.metin, aramaBas);
    if (idx < 0) continue;
    const sonIdx = Math.min(idx + a.metin.length - 1, bitisler.length - 1);
    const t0 = Number(baslar[idx]);
    const t1 = Number(bitisler[sonIdx]);
    if (Number.isFinite(t0) && Number.isFinite(t1) && t1 > t0) {
      zamanlar.push({ t0, t1, metin: a.metin });
      aramaBas = sonIdx + 1;
    }
  }
  return zamanlar;
}

function hacimFiltresiOlustur(zamanlar, hedefKazanc = 0.631, rampaSn = 0.06) {
  if (zamanlar.length === 0) return null;
  const fark = (1 - hedefKazanc).toFixed(4);
  const kazanc = hedefKazanc.toFixed(4);
  const r = rampaSn.toFixed(3);

  let ifade = "1";
  for (let i = zamanlar.length - 1; i >= 0; i--) {
    const { t0, t1 } = zamanlar[i];
    const a = Math.max(0, t0 - rampaSn).toFixed(3);
    const b = t0.toFixed(3);
    const c = t1.toFixed(3);
    const d = (t1 + rampaSn).toFixed(3);
    ifade =
      `if(between(t,${a},${b}),1-${fark}*(t-${a})/${r},` +
      `if(between(t,${b},${c}),${kazanc},` +
      `if(between(t,${c},${d}),${kazanc}+${fark}*(t-${c})/${r},${ifade})))`;
  }
  return `volume='${ifade}':eval=frame`;
}

async function elevenlabsBolumUret({ apiKey, metin, oncekiMetin, sonrakiMetin, baslikMi = false }) {
  const { temizMetin, araliklar } = parantezAraliklariniCoz(metin);
  const payload = {
    text: temizMetin,
    model_id: ELEVEN_MODEL,
    language_code: "tr",
    voice_settings: {
      stability: baslikMi ? 0.80 : 0.56,
      similarity_boost: 0.78,
      style: baslikMi ? 0.0 : 0.16,
      use_speaker_boost: true,
    },
    ...(oncekiMetin ? { previous_text: oncekiMetin } : {}),
    ...(sonrakiMetin ? { next_text: sonrakiMetin } : {}),
  };

  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(MIA_VOICE_ID)}/with-timestamps?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: {
        "xi-api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`ElevenLabs /with-timestamps hatası (HTTP ${res.status}): ${errText.slice(0, 220)}`);
  }

  const veri = await res.json();
  const mp3Baytlar = Buffer.from(veri.audio_base64, "base64");
  const parantezZamanlari = zamanAraliklariniBul(veri.alignment, araliklar);
  return { mp3Baytlar, parantezZamanlari };
}

/**
 * Bölümler dizisinden (her biri { metin, sonraEsSn?, baslikMi?, baslikBaglam? })
 * tek bir stüdyo MP3 üretir ve Uint8Array döner.
 * Değişmeyen bölümler /tmp/cogniti-mia-cache üzerinden bit-birebir korunur.
 */
export async function miaStudyoMp3Uret({ apiKey, bolumler, parantezKazanc = 0.631 }) {
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY eksik.");
  mkdirSync(ONBELLEK_DIZINI, { recursive: true });
  const gecici = mkdtempSync(join(tmpdir(), "cogniti-mia-"));

  try {
    const wavParcalar = [];
    const temizMetinler = bolumler.map((b) => parantezAraliklariniCoz(b.metin).temizMetin);

    for (let i = 0; i < bolumler.length; i++) {
      const b = bolumler[i];
      const oncekiMetin = b.baslikMi ? (b.baslikBaglam ?? undefined) : temizMetinler[i - 1];
      const sonrakiMetin = b.baslikMi ? undefined : temizMetinler[i + 1];

      const anahtar = createHash("sha256")
        .update(
          JSON.stringify({
            v: 2,
            voice: MIA_VOICE_ID,
            model: ELEVEN_MODEL,
            metin: b.metin,
            baslikMi: Boolean(b.baslikMi),
            oncekiMetin: oncekiMetin ?? null,
            sonrakiMetin: sonrakiMetin ?? null,
            parantezKazanc,
          })
        )
        .digest("hex")
        .slice(0, 24);

      const onbellekWav = join(ONBELLEK_DIZINI, `${anahtar}.wav`);

      if (existsSync(onbellekWav)) {
        console.log(`    · Bölüm ${i + 1} önbellekten korundu (${temizMetinler[i].slice(0, 40)}...)`);
        wavParcalar.push(onbellekWav);
      } else {
        const { mp3Baytlar, parantezZamanlari } = await elevenlabsBolumUret({
          apiKey,
          metin: b.metin,
          oncekiMetin,
          sonrakiMetin,
          baslikMi: Boolean(b.baslikMi),
        });

        const hamMp3 = join(gecici, `b_${i}.mp3`);
        writeFileSync(hamMp3, mp3Baytlar);

        const hacimFiltre = hacimFiltresiOlustur(parantezZamanlari, parantezKazanc);
        if (parantezZamanlari.length > 0) {
          console.log(
            `    · Parantez hacim düşürme (-4 dB):`,
            parantezZamanlari.map((z) => `"${z.metin}" (${z.t0.toFixed(2)}s–${z.t1.toFixed(2)}s)`).join(", ")
          );
        }

        const args = ["-y", "-i", hamMp3, "-ar", "44100", "-ac", "1"];
        if (hacimFiltre) args.push("-af", hacimFiltre);
        args.push("-c:a", "pcm_s16le", onbellekWav);
        execFileSync(FFMPEG, args, { stdio: "pipe" });
        wavParcalar.push(onbellekWav);
      }

      const esSn = Number(b.sonraEsSn ?? 0);
      if (esSn > 0) {
        const esWav = join(gecici, `es_${i}.wav`);
        execFileSync(
          FFMPEG,
          [
            "-y",
            "-f", "lavfi",
            "-i", "anullsrc=r=44100:cl=mono",
            "-t", esSn.toFixed(3),
            "-c:a", "pcm_s16le",
            esWav,
          ],
          { stdio: "pipe" }
        );
        wavParcalar.push(esWav);
      }
    }

    const listeDosyasi = join(gecici, "liste.txt");
    writeFileSync(
      listeDosyasi,
      wavParcalar.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n")
    );

    const ciktiMp3 = join(gecici, "final.mp3");
    execFileSync(
      FFMPEG,
      [
        "-y",
        "-f", "concat",
        "-safe", "0",
        "-i", listeDosyasi,
        "-c:a", "libmp3lame",
        "-b:a", "128k",
        "-ar", "44100",
        "-ac", "1",
        ciktiMp3,
      ],
      { stdio: "pipe" }
    );

    return new Uint8Array(readFileSync(ciktiMp3));
  } finally {
    rmSync(gecici, { recursive: true, force: true });
  }
}
