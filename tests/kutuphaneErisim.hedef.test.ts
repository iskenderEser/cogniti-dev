import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { kutuphaneErisimiDogrula } from "@/lib/kutuphane/erisim";

function sahteDb(tabloYanitlari: Record<string, { data: unknown; error: unknown }>): SupabaseClient {
  return {
    from(tablo: string) {
      const yanit = tabloYanitlari[tablo] ?? { data: null, error: null };
      const zincir = {
        select() {
          return zincir;
        },
        eq() {
          return zincir;
        },
        in() {
          return zincir;
        },
        maybeSingle() {
          return Promise.resolve(yanit);
        },
        then(onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) {
          return Promise.resolve(yanit).then(onFulfilled, onRejected);
        },
      };
      return zincir;
    },
  } as unknown as SupabaseClient;
}

test("Cogniti admini aktifse Biblio erişimi her zaman açıktır", async () => {
  const db = sahteDb({
    v_auth_kimlik_admin: {
      data: { kimlik_turu: "kullanici", rol: "admin", aktif_mi: true, firma_id: null },
      error: null,
    },
  });
  const sonuc = await kutuphaneErisimiDogrula(db, "u-admin");
  assert.deepEqual(sonuc, {
    ok: true,
    acik: true,
    adminMi: true,
    musteriMi: false,
    rol: "admin",
    kimlikTuru: "kullanici",
    firmaId: null,
  });
});

test("Pasif Cogniti admini Biblio erişimi alamaz", async () => {
  const db = sahteDb({
    v_auth_kimlik_admin: {
      data: { kimlik_turu: "kullanici", rol: "admin", aktif_mi: false, firma_id: null },
      error: null,
    },
  });
  const sonuc = await kutuphaneErisimiDogrula(db, "u-admin-pasif");
  assert.equal(sonuc.ok && sonuc.acik, false);
});

test("Eczanem müşterisi (musteri) hiçbir koşulda Biblio erişimi alamaz", async () => {
  const db = sahteDb({
    v_auth_kimlik_admin: {
      data: { kimlik_turu: "musteri", rol: "musteri", aktif_mi: true, firma_id: "f1" },
      error: null,
    },
  });
  const sonuc = await kutuphaneErisimiDogrula(db, "u-musteri");
  assert.equal(sonuc.ok, true);
  if (sonuc.ok) {
    assert.equal(sonuc.acik, false);
    assert.equal(sonuc.musteriMi, true);
  }
});

test("Firma admini /kutuphane panel erişimine giremez", async () => {
  const db = sahteDb({
    v_auth_kimlik_admin: {
      data: { kimlik_turu: "kullanici", rol: "firma_admin", aktif_mi: true, firma_id: "f1" },
      error: null,
    },
  });
  const sonuc = await kutuphaneErisimiDogrula(db, "u-fadmin");
  assert.equal(sonuc.ok && sonuc.acik, false);
});

test("İç kullanıcı aktif firmada kutuphane_aktif=true ise erişir, false veya pasif firmada engellenir", async () => {
  const acikDb = sahteDb({
    v_auth_kimlik_admin: {
      data: { kimlik_turu: "kullanici", rol: "utt", aktif_mi: true, firma_id: "f1" },
      error: null,
    },
    firmalar: { data: { aktif: true, kutuphane_aktif: true }, error: null },
  });
  const acik = await kutuphaneErisimiDogrula(acikDb, "u-utt");
  assert.equal(acik.ok && acik.acik, true);

  const kapaliDb = sahteDb({
    v_auth_kimlik_admin: {
      data: { kimlik_turu: "kullanici", rol: "utt", aktif_mi: true, firma_id: "f1" },
      error: null,
    },
    firmalar: { data: { aktif: true, kutuphane_aktif: false }, error: null },
  });
  const kapali = await kutuphaneErisimiDogrula(kapaliDb, "u-utt");
  assert.equal(kapali.ok && kapali.acik, false);
});

test("E-Club üyesi en az bir aktif + eclub_aktif + kutuphane_aktif firmaya bağlıysa erişir", async () => {
  const db = sahteDb({
    v_auth_kimlik_admin: {
      data: { kimlik_turu: "eclub_kisi", rol: "eczaci", aktif_mi: true, firma_id: null },
      error: null,
    },
    eclub_kisiler: {
      data: { kisi_id: "k1", rol: "eczaci", ad: "Adil", soyad: "Güçlü", eposta: "a@b.c", telefon: "555" },
      error: null,
    },
    eclub_kisi_eczane: { data: [{ eczane_id: "e1" }], error: null },
    eclub_eczane_firma: { data: [{ firma_id: "f1" }], error: null },
    firmalar: {
      data: [{ firma_id: "f1", firma_adi: "Firma", aktif: true, eclub_aktif: true, eczanem_aktif: false, kutuphane_aktif: true }],
      error: null,
    },
  });
  const sonuc = await kutuphaneErisimiDogrula(db, "u-eclub");
  assert.equal(sonuc.ok && sonuc.acik, true);
});

test("Veritabanı hatasında fail-closed 503 döner", async () => {
  const db = sahteDb({
    v_auth_kimlik_admin: { data: null, error: { message: "db down" } },
  });
  const sonuc = await kutuphaneErisimiDogrula(db, "u-1");
  assert.deepEqual(sonuc, { ok: false, durum: 503, hata: "Biblio erişimi doğrulanamadı." });
});

test("İskelet SQL'i yalnız firmalar.kutuphane_aktif kolonunu ekler, içerik tablosu oluşturmaz", () => {
  const sql = readFileSync("scripts/sql/cogniti_kutuphane_iskelet.sql", "utf8");
  assert.match(sql, /ADD COLUMN IF NOT EXISTS kutuphane_aktif boolean NOT NULL DEFAULT false/);
  assert.doesNotMatch(sql, /CREATE TABLE/i);
});
