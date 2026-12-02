import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { kutuphaneErisimiDogrula } from "@/lib/kutuphane/erisim";

type SahteVeri = {
  kimlik?: {
    kimlik_turu: string;
    rol: string | null;
    aktif_mi: boolean | null;
    firma_id: string | null;
  } | null;
  kimlikHatasi?: { message: string } | null;
  firma?: { aktif: boolean | null; kutuphane_aktif: boolean | null } | null;
  firmaHatasi?: { message: string } | null;
  eclubKisi?: {
    kisi_id: string;
    rol: string;
    ad: string;
    soyad: string;
    eposta: string;
    telefon: string;
  } | null;
  eclubEczaneIdler?: string[];
  eclubFirmaIdler?: string[];
  eclubFirmalar?: Array<{
    firma_id: string;
    firma_adi: string;
    aktif: boolean | null;
    eclub_aktif: boolean | null;
    eczanem_aktif: boolean | null;
    kutuphane_aktif: boolean | null;
  }>;
};

function sahteDb(veri: SahteVeri): SupabaseClient {
  return {
    from(tablo: string) {
      if (tablo === "v_auth_kimlik_admin") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: veri.kimlik ?? null,
                error: veri.kimlikHatasi ?? null,
              }),
            }),
          }),
        };
      }
      if (tablo === "firmalar") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: veri.firma ?? null,
                error: veri.firmaHatasi ?? null,
              }),
            }),
            in: async () => ({
              data: veri.eclubFirmalar ?? [],
              error: null,
            }),
          }),
        };
      }
      if (tablo === "eclub_kisiler") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: veri.eclubKisi ?? null,
                error: null,
              }),
            }),
          }),
        };
      }
      if (tablo === "eclub_kisi_eczane") {
        return {
          select: () => ({
            eq: () => ({
              eq: async () => ({
                data: (veri.eclubEczaneIdler ?? []).map((eczane_id) => ({ eczane_id })),
                error: null,
              }),
            }),
          }),
        };
      }
      if (tablo === "eclub_eczane_firma") {
        return {
          select: () => ({
            in: () => ({
              eq: async () => ({
                data: (veri.eclubFirmaIdler ?? []).map((firma_id) => ({ firma_id })),
                error: null,
              }),
            }),
          }),
        };
      }
      throw new Error(`Beklenmeyen tablo: ${tablo}`);
    },
  } as unknown as SupabaseClient;
}

test("Cogniti admini aktifse Biblio erişimi her zaman açıktır", async () => {
  const sonuc = await kutuphaneErisimiDogrula(
    sahteDb({ kimlik: { kimlik_turu: "kullanici", rol: "admin", aktif_mi: true, firma_id: null } }),
    "u-admin"
  );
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
  const sonuc = await kutuphaneErisimiDogrula(
    sahteDb({ kimlik: { kimlik_turu: "kullanici", rol: "admin", aktif_mi: false, firma_id: null } }),
    "u-admin-pasif"
  );
  assert.equal(sonuc.ok, true);
  if (sonuc.ok) {
    assert.equal(sonuc.acik, false);
    assert.equal(sonuc.adminMi, false);
  }
});

test("Eczanem müşterisi (musteri) hiçbir koşulda Biblio erişimi alamaz", async () => {
  const sonuc = await kutuphaneErisimiDogrula(
    sahteDb({ kimlik: { kimlik_turu: "musteri", rol: "musteri", aktif_mi: true, firma_id: null } }),
    "u-musteri"
  );
  assert.equal(sonuc.ok, true);
  if (sonuc.ok) {
    assert.equal(sonuc.acik, false);
    assert.equal(sonuc.musteriMi, true);
  }
});

test("Firma admini /kutuphane panel erişimine giremez", async () => {
  const sonuc = await kutuphaneErisimiDogrula(
    sahteDb({
      kimlik: { kimlik_turu: "kullanici", rol: "firma_admin", aktif_mi: true, firma_id: "f-1" },
      firma: { aktif: true, kutuphane_aktif: true },
    }),
    "u-firma-admin"
  );
  assert.equal(sonuc.ok, true);
  if (sonuc.ok) assert.equal(sonuc.acik, false);
});

test("İç kullanıcı aktif firmada kutuphane_aktif=true ise erişir, false veya pasif firmada engellenir", async () => {
  const acik = await kutuphaneErisimiDogrula(
    sahteDb({
      kimlik: { kimlik_turu: "kullanici", rol: "utt", aktif_mi: true, firma_id: "f-1" },
      firma: { aktif: true, kutuphane_aktif: true },
    }),
    "u-utt-1"
  );
  assert.equal(acik.ok && acik.acik, true);

  const kapali = await kutuphaneErisimiDogrula(
    sahteDb({
      kimlik: { kimlik_turu: "kullanici", rol: "utt", aktif_mi: true, firma_id: "f-1" },
      firma: { aktif: true, kutuphane_aktif: false },
    }),
    "u-utt-2"
  );
  assert.equal(kapali.ok && kapali.acik, false);

  const pasifFirma = await kutuphaneErisimiDogrula(
    sahteDb({
      kimlik: { kimlik_turu: "kullanici", rol: "bm", aktif_mi: true, firma_id: "f-1" },
      firma: { aktif: false, kutuphane_aktif: true },
    }),
    "u-bm-1"
  );
  assert.equal(pasifFirma.ok && pasifFirma.acik, false);

  const pasifKullanici = await kutuphaneErisimiDogrula(
    sahteDb({
      kimlik: { kimlik_turu: "kullanici", rol: "pm", aktif_mi: false, firma_id: "f-1" },
      firma: { aktif: true, kutuphane_aktif: true },
    }),
    "u-pm-1"
  );
  assert.equal(pasifKullanici.ok && pasifKullanici.acik, false);
});

test("E-Club üyesi en az bir aktif + eclub_aktif + kutuphane_aktif firmaya bağlıysa erişir", async () => {
  const kisi = {
    kisi_id: "k-1",
    rol: "eczaci",
    ad: "Ayşe",
    soyad: "Kaya",
    eposta: "ayse@eczane.com",
    telefon: "5551112233",
  };

  const acik = await kutuphaneErisimiDogrula(
    sahteDb({
      kimlik: { kimlik_turu: "eclub_kisi", rol: "eczaci", aktif_mi: true, firma_id: null },
      eclubKisi: kisi,
      eclubEczaneIdler: ["e-1"],
      eclubFirmaIdler: ["f-1", "f-2"],
      eclubFirmalar: [
        { firma_id: "f-1", firma_adi: "Firma 1", aktif: true, eclub_aktif: true, eczanem_aktif: false, kutuphane_aktif: false },
        { firma_id: "f-2", firma_adi: "Firma 2", aktif: true, eclub_aktif: true, eczanem_aktif: false, kutuphane_aktif: true },
      ],
    }),
    "u-eczaci-1"
  );
  assert.equal(acik.ok && acik.acik, true);

  // E-Club kapalı olan firmada kutuphane_aktif=true olsa bile açılmaz.
  const kapali = await kutuphaneErisimiDogrula(
    sahteDb({
      kimlik: { kimlik_turu: "eclub_kisi", rol: "eczane_teknisyeni", aktif_mi: true, firma_id: null },
      eclubKisi: { ...kisi, rol: "eczane_teknisyeni" },
      eclubEczaneIdler: ["e-1"],
      eclubFirmaIdler: ["f-1", "f-2"],
      eclubFirmalar: [
        { firma_id: "f-1", firma_adi: "Firma 1", aktif: true, eclub_aktif: true, eczanem_aktif: false, kutuphane_aktif: false },
        { firma_id: "f-2", firma_adi: "Firma 2", aktif: true, eclub_aktif: false, eczanem_aktif: false, kutuphane_aktif: true },
      ],
    }),
    "u-tek-1"
  );
  assert.equal(kapali.ok && kapali.acik, false);
});

test("Veritabanı hatasında fail-closed 503 döner", async () => {
  const sonuc = await kutuphaneErisimiDogrula(
    sahteDb({ kimlikHatasi: { message: "db erişim hatası" } }),
    "u-hata"
  );
  assert.equal(sonuc.ok, false);
  if (!sonuc.ok) assert.equal(sonuc.durum, 503);
});

test("Kurulum SQL'i 4 tabloyu, firmalar.kutuphane_aktif kolonunu ve tam RLS kilidini içerir", () => {
  const sql = readFileSync("scripts/sql/cogniti_kutuphane_kurulum.sql", "utf8");
  assert.match(sql, /ALTER TABLE public\.firmalar[\s\S]*ADD COLUMN IF NOT EXISTS kutuphane_aktif boolean NOT NULL DEFAULT false/i);
  for (const tablo of [
    "kutuphane_sistemler",
    "kutuphane_anatomi_noktalari",
    "kutuphane_hastaliklar",
    "kutuphane_sorular",
  ]) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${tablo}`, "i"));
    assert.match(sql, new RegExp(`ALTER TABLE public\\.${tablo} ENABLE ROW LEVEL SECURITY`, "i"));
    assert.match(sql, new RegExp(`REVOKE ALL ON TABLE public\\.${tablo} FROM PUBLIC, anon, authenticated`, "i"));
    assert.match(sql, new RegExp(`GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\\.${tablo} TO service_role`, "i"));
  }
});
