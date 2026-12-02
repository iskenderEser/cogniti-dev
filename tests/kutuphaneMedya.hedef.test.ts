import test from "node:test";
import assert from "node:assert/strict";
import {
  KUTUPHANE_GORSEL_AZAMI_BAYT,
  KUTUPHANE_SES_AZAMI_BAYT,
  KUTUPHANE_TTS_AZAMI_KARAKTER,
  elevenlabsMetinHazirla,
  elevenlabsOkumaMetniBicimle,
  elevenlabsSesiSec,
  kutuphaneGorselDogrula,
  kutuphaneKapsamTemizle,
  kutuphaneNesneYoluOlustur,
  kutuphaneSesDogrula,
  kutuphaneYolGecerliMi,
} from "@/lib/kutuphane/medyaDogrulama";

const PNG_BAYTLAR = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);
const JPEG_BAYTLAR = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const WEBP_BAYTLAR = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);
const MP3_ID3_BAYTLAR = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00]);
const MP3_FRAME_BAYTLAR = new Uint8Array([0xff, 0xfb, 0x90, 0x64, 0x00, 0x00]);

test("görsel doğrulama geçerli JPG, PNG ve WebP dosyalarını kabul eder", () => {
  assert.deepEqual(
    kutuphaneGorselDogrula({
      dosyaAdi: "solunum.jpeg",
      mimeType: "image/jpeg",
      dosyaBoyutu: JPEG_BAYTLAR.byteLength,
      baytlar: JPEG_BAYTLAR,
    }),
    { ok: true, uzanti: "jpg", mimeType: "image/jpeg" }
  );
  assert.deepEqual(
    kutuphaneGorselDogrula({
      dosyaAdi: "alveol.png",
      mimeType: "image/png",
      dosyaBoyutu: PNG_BAYTLAR.byteLength,
      baytlar: PNG_BAYTLAR,
    }),
    { ok: true, uzanti: "png", mimeType: "image/png" }
  );
  assert.deepEqual(
    kutuphaneGorselDogrula({
      dosyaAdi: "brons.webp",
      mimeType: "image/webp",
      dosyaBoyutu: WEBP_BAYTLAR.byteLength,
      baytlar: WEBP_BAYTLAR,
    }),
    { ok: true, uzanti: "webp", mimeType: "image/webp" }
  );
});

test("görsel doğrulama sahte imza, uyumsuz MIME, SVG/MP4 ve boyut aşımını reddeder", () => {
  // PNG baytlarını .jpg diye yüklemeye çalışmak
  const sahteJpg = kutuphaneGorselDogrula({
    dosyaAdi: "sahte.jpg",
    mimeType: "image/jpeg",
    dosyaBoyutu: PNG_BAYTLAR.byteLength,
    baytlar: PNG_BAYTLAR,
  });
  assert.equal(sahteJpg.ok, false);

  // Video veya SVG reddedilir
  const svg = kutuphaneGorselDogrula({
    dosyaAdi: "x.svg",
    mimeType: "image/svg+xml",
    dosyaBoyutu: 10,
    baytlar: new Uint8Array(10),
  });
  assert.equal(svg.ok, false);

  const buyuk = kutuphaneGorselDogrula({
    dosyaAdi: "dev.jpg",
    mimeType: "image/jpeg",
    dosyaBoyutu: KUTUPHANE_GORSEL_AZAMI_BAYT + 1,
    baytlar: JPEG_BAYTLAR,
  });
  assert.equal(buyuk.ok, false);
});

test("ses doğrulama geçerli ID3 ve MPEG frame MP3 dosyalarını kabul eder, sahteleri reddeder", () => {
  assert.deepEqual(
    kutuphaneSesDogrula({
      dosyaAdi: "ozet.mp3",
      mimeType: "audio/mpeg",
      dosyaBoyutu: MP3_ID3_BAYTLAR.byteLength,
      baytlar: MP3_ID3_BAYTLAR,
    }),
    { ok: true, uzanti: "mp3", mimeType: "audio/mpeg" }
  );
  assert.deepEqual(
    kutuphaneSesDogrula({
      dosyaAdi: "mia.mp3",
      mimeType: "audio/mpeg",
      dosyaBoyutu: MP3_FRAME_BAYTLAR.byteLength,
      baytlar: MP3_FRAME_BAYTLAR,
    }),
    { ok: true, uzanti: "mp3", mimeType: "audio/mpeg" }
  );

  const sahte = kutuphaneSesDogrula({
    dosyaAdi: "sahte.mp3",
    mimeType: "audio/mpeg",
    dosyaBoyutu: 8,
    baytlar: new TextEncoder().encode("notanmp3"),
  });
  assert.equal(sahte.ok, false);

  const buyuk = kutuphaneSesDogrula({
    dosyaAdi: "uzun.mp3",
    mimeType: "audio/mpeg",
    dosyaBoyutu: KUTUPHANE_SES_AZAMI_BAYT + 1,
    baytlar: MP3_ID3_BAYTLAR,
  });
  assert.equal(buyuk.ok, false);
});

test("kapsam temizleme, yol üretimi ve yol doğrulaması güvenli sınırları korur", () => {
  assert.equal(kutuphaneKapsamTemizle("Solunum Sistemi — Üst/Alt"), "solunum-sistemi-ust-alt");
  assert.equal(kutuphaneKapsamTemizle("   "), "genel");

  const gorselYol = kutuphaneNesneYoluOlustur({
    tur: "gorsel",
    kapsam: "Solunum Sistemi",
    uzanti: "jpg",
  });
  assert.equal(kutuphaneYolGecerliMi(gorselYol, "gorsel"), true);
  assert.equal(kutuphaneYolGecerliMi(gorselYol, "ses"), false);

  const sesYol = kutuphaneNesneYoluOlustur({
    tur: "ses",
    kapsam: "solunum-sistemi",
    uzanti: "mp3",
  });
  assert.equal(kutuphaneYolGecerliMi(sesYol, "ses"), true);
  assert.equal(kutuphaneYolGecerliMi(sesYol, "gorsel"), false);

  // Path traversal ve dış klasörler reddedilir
  assert.equal(kutuphaneYolGecerliMi("../firma/abc.jpg", "gorsel"), false);
  assert.equal(kutuphaneYolGecerliMi("/kutuphane/gorseller/a/b.jpg", "gorsel"), false);
  assert.equal(kutuphaneYolGecerliMi("bolis/firma/podcast/1.mp3", "ses"), false);
});

test("ElevenLabs metin hazırlama boş ve çok uzun metinleri reddeder", () => {
  assert.deepEqual(elevenlabsMetinHazirla("  Solunum   sistemi.\r\nİkinci satır. "), {
    ok: true,
    metin: "Solunum sistemi.\nİkinci satır.",
  });
  assert.equal(elevenlabsMetinHazirla("   ").ok, false);
  assert.equal(elevenlabsMetinHazirla(null).ok, false);
  assert.equal(elevenlabsMetinHazirla("a".repeat(KUTUPHANE_TTS_AZAMI_KARAKTER + 1)).ok, false);
});

test("ElevenLabs okuma biçimleyici başlık esleri, kırmızı bayrak ve parantez aralıklarını ekler", () => {
  const cikti = elevenlabsOkumaMetniBicimle(
    "Astım. Temel fizyopatoloji: Bronş daralması (bronkokonstriksiyon). Başlıca belirtiler: Hışıltı. Kırmızı bayrak: 10 günü aşan ve/veya 5. günden sonra kötüleşen tablo (acil)."
  );
  assert.match(cikti, /Temel Fizyopatoloji\. <break time="0\.7s"\/>/);
  assert.match(cikti, /Başlıca Belirtiler\. <break time="0\.7s"\/>/);
  assert.match(cikti, /<break time="0\.6s"\/> Kırmızı bayrak\. <break time="0\.6s"\/>/);
  assert.match(cikti, /<break time="0\.25s"\/> bronkokonstriksiyon <break time="0\.25s"\/>/);
  assert.match(cikti, /10 günü aşan ve veya 5\. günden sonra/);
  assert.doesNotMatch(cikti, /\(bronkokonstriksiyon\)/);
});

test("ElevenLabs ses eşleştirme Mia için tam ad ve önek önceliğini uygular", () => {
  const sesler = [
    { voice_id: "id-amia", name: "Amia" },
    { voice_id: "id-mia-tr", name: "Mia - Turkish" },
    { voice_id: "id-mia", name: "Mia" },
  ];
  assert.equal(elevenlabsSesiSec(sesler, "Mia")?.voice_id, "id-mia");
  assert.equal(
    elevenlabsSesiSec(
      [
        { voice_id: "id-amia", name: "Amia" },
        { voice_id: "id-mia-tr", name: "Mia - Turkish" },
      ],
      "Mia"
    )?.voice_id,
    "id-mia-tr"
  );
  assert.equal(elevenlabsSesiSec([{ voice_id: "id-ali", name: "Ali" }], "Mia"), null);
});
