import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  hastalikGirdisiDogrula,
  noktaGirdisiDogrula,
  sistemGuncellemeDogrula,
  sistemOlusturmaDogrula,
  slugOlustur,
  soruGirdisiDogrula,
} from "@/lib/kutuphane/tipler";

test("slugOlustur Türkçe karakterleri güvenli URL slug'ına dönüştürür", () => {
  assert.equal(slugOlustur("Solunum Sistemi"), "solunum-sistemi");
  assert.equal(slugOlustur("Göğüs & Akciğer — Üst/Alt"), "gogus-akciger-ust-alt");
  assert.equal(slugOlustur("  Alerjik Rinit (Çocuk) "), "alerjik-rinit-cocuk");
});

test("sistemOlusturmaDogrula geçerli sistem verisini normalize eder, hatalı alanları reddeder", () => {
  const gecerli = sistemOlusturmaDogrula({
    ad: "Solunum Sistemi",
    alt_baslik: "Hava yolları ve gaz değişimi",
    sira: 1,
    durum: "taslak",
    anatomi_gorsel_yolu: "kutuphane/gorseller/solunum-sistemi/abc-123.jpg",
    ozet_ses_yolu: "kutuphane/sesler/solunum-sistemi/def-456.mp3",
  });
  assert.equal(gecerli.ok, true);
  if (gecerli.ok) {
    assert.equal(gecerli.veri.slug, "solunum-sistemi");
    assert.equal(gecerli.veri.durum, "taslak");
  }

  assert.equal(sistemOlusturmaDogrula({ ad: "   " }).ok, false);
  assert.equal(sistemOlusturmaDogrula({ ad: "Solunum", durum: "bilinmeyen" }).ok, false);
  assert.equal(
    sistemOlusturmaDogrula({
      ad: "Solunum",
      anatomi_gorsel_yolu: "bolis/firma/abc.jpg",
    }).ok,
    false
  );
  assert.equal(sistemGuncellemeDogrula({}).ok, false);
});

test("noktaGirdisiDogrula koordinat sınırlarını (0-100) ve etiket tarafını doğrular", () => {
  const gecerli = noktaGirdisiDogrula({
    etiket: "Alveoller",
    x_orani: 62.345,
    y_orani: 48.1,
    etiket_tarafi: "sag",
    aciklama: "Gaz değişiminin gerçekleştiği hava kesecikleri.",
    sira: 4,
  });
  assert.equal(gecerli.ok, true);
  if (gecerli.ok) {
    assert.equal(gecerli.veri.x_orani, 62.35);
    assert.equal(gecerli.veri.y_orani, 48.1);
  }

  assert.equal(noktaGirdisiDogrula({ etiket: "X", x_orani: -1, y_orani: 50 }).ok, false);
  assert.equal(noktaGirdisiDogrula({ etiket: "X", x_orani: 50, y_orani: 100.5 }).ok, false);
  assert.equal(
    noktaGirdisiDogrula({ etiket: "X", x_orani: 50, y_orani: 50, etiket_tarafi: "ust" }).ok,
    false
  );
});

test("hastalikGirdisiDogrula tedavi sınıfları ve rol pratik notlarını temizler", () => {
  const gecerli = hastalikGirdisiDogrula({
    ad: "Astım",
    kisa_tanim: "Kronik hava yolu inflamasyonu.",
    durum: "yayinda",
    fizyopatoloji_maddeleri: ["Bronkokonstriksiyon", "  ", "Mukus artışı"],
    belirti_maddeleri: ["Hışıltılı solunum", "Gece öksürüğü"],
    tedavi_secenekleri: [
      { ad: "İnhale Kortikosteroidler", rol_etiketi: "Kontrol Edici", aciklama: "İnflamasyonu baskılar." },
      { ad: "   ", rol_etiketi: "Boş", aciklama: "Atlanmalı" },
    ],
    pratik_notlar: {
      ortak: ["Tetikleyicilerden kaçınma"],
      eczane: ["İnhaler sonrası ağız çalkalama"],
      saha: ["Kontrol edici düzenli kullanım vurgusu"],
    },
  });
  assert.equal(gecerli.ok, true);
  if (gecerli.ok) {
    assert.equal(gecerli.veri.slug, "astim");
    assert.deepEqual(gecerli.veri.fizyopatoloji_maddeleri, ["Bronkokonstriksiyon", "Mukus artışı"]);
    assert.equal(gecerli.veri.tedavi_secenekleri.length, 1);
    assert.equal(gecerli.veri.pratik_notlar.eczane[0], "İnhaler sonrası ağız çalkalama");
  }

  assert.equal(hastalikGirdisiDogrula({ ad: "" }).ok, false);
});

test("soruGirdisiDogrula seçenek sayısı, doğru indeks ve hastalık UUID kontrolü yapar", () => {
  const gecerli = soruGirdisiDogrula({
    soru_metni: "İKS sonrası hangi pratik öneri verilir?",
    secenekler: ["Ağız çalkalamak", "Su içmemek", "Hemen yatmak"],
    dogru_index: 0,
    aciklama: "Oral kandidiyazis riskini azaltır.",
    hastalik_id: "11111111-1111-4111-8111-111111111111",
  });
  assert.equal(gecerli.ok, true);

  assert.equal(
    soruGirdisiDogrula({ soru_metni: "Tek şık", secenekler: ["A"], dogru_index: 0 }).ok,
    false
  );
  assert.equal(
    soruGirdisiDogrula({ soru_metni: "Sınır dışı", secenekler: ["A", "B"], dogru_index: 2 }).ok,
    false
  );
  assert.equal(
    soruGirdisiDogrula({
      soru_metni: "Kötü UUID",
      secenekler: ["A", "B"],
      dogru_index: 0,
      hastalik_id: "not-a-uuid",
    }).ok,
    false
  );
});

test("Admin Biblio bileşenleri tarayıcının window.alert/confirm/prompt pencerelerini kullanmaz", () => {
  for (const dosya of [
    "app/admin/_components/biblio/BiblioYonetimi.tsx",
    "app/admin/_components/biblio/NoktaEditoru.tsx",
    "app/admin/_components/biblio/HastalikEditoru.tsx",
    "app/admin/_components/biblio/SoruEditoru.tsx",
    "app/admin/_components/biblio/MedyaAraclari.tsx",
  ]) {
    const kaynak = readFileSync(dosya, "utf8");
    assert.doesNotMatch(kaynak, /\bwindow\.(alert|confirm|prompt)\b/, dosya);
  }
});
