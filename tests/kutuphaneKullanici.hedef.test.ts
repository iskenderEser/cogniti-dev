import test from "node:test";
import assert from "node:assert/strict";
import {
  sistemAraFiltrele,
  sureBicimle,
  varsayilanPratikLensi,
} from "@/lib/kutuphane/kullaniciYardimci";

test("varsayilanPratikLensi rol ve kimlik türüne göre doğru perspektifi seçer", () => {
  assert.equal(varsayilanPratikLensi("eclub_kisi", "eczaci"), "eczane");
  assert.equal(varsayilanPratikLensi("eclub_kisi", "eczane_teknisyeni"), "eczane");
  assert.equal(varsayilanPratikLensi("kullanici", "utt"), "saha");
  assert.equal(varsayilanPratikLensi("kullanici", "kd_utt"), "saha");
  assert.equal(varsayilanPratikLensi("kullanici", "bm"), "saha");
  assert.equal(varsayilanPratikLensi("kullanici", "tm"), "saha");
  assert.equal(varsayilanPratikLensi("kullanici", "pm"), "ortak");
  assert.equal(varsayilanPratikLensi("kullanici", "gm"), "ortak");
  assert.equal(varsayilanPratikLensi("kullanici", "admin"), "ortak");
});

test("sistemAraFiltrele Türkçe harflerle arama yapar", () => {
  const sistemler = [
    { ad: "Solunum Sistemi", alt_baslik: "Hava yolları ve akciğer", slug: "solunum-sistemi" },
    { ad: "Sindirim Sistemi", alt_baslik: "Mide ve bağırsaklar", slug: "sindirim-sistemi" },
    { ad: "Üriner Sistem", alt_baslik: "Böbrek ve idrar yolları", slug: "uriner-sistem" },
  ];
  assert.equal(sistemAraFiltrele(sistemler, "").length, 3);
  assert.equal(sistemAraFiltrele(sistemler, "SOLUNUM").length, 1);
  assert.equal(sistemAraFiltrele(sistemler, "akciğer")[0]?.slug, "solunum-sistemi");
  assert.equal(sistemAraFiltrele(sistemler, "üriner")[0]?.slug, "uriner-sistem");
  assert.equal(sistemAraFiltrele(sistemler, "olmayan").length, 0);
});

test("sureBicimle saniyeyi m:ss biçiminde gösterir", () => {
  assert.equal(sureBicimle(0), "0:00");
  assert.equal(sureBicimle(-5), "0:00");
  assert.equal(sureBicimle(7), "0:07");
  assert.equal(sureBicimle(65), "1:05");
  assert.equal(sureBicimle(125.9), "2:05");
});
