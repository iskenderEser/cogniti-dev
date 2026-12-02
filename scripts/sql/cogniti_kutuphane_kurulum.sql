-- =============================================================================
-- Cogniti Biblio (Tıbbi Bilgi Kütüphanesi) — Adım 1 Veritabanı Kurulumu
-- Tarih: 1 Aralık 2026
--
-- Özellikler:
--   1. Tamamen idempotent (birden fazla kez güvenle çalıştırılabilir).
--   2. public.firmalar tablosuna firma bazlı kutuphane_aktif anahtarı ekler.
--   3. 4 kütüphane tablosunu (sistemler, anatomi noktaları, hastalıklar, sorular)
--      oluşturur.
--   4. Tüm tablolarda RLS açık + PUBLIC/anon/authenticated erişimi kapalı,
--      yalnız service_role yetkilidir (Cogniti RLS standardı).
-- =============================================================================

BEGIN;

-- 1. Firma bazlı Biblio erişim anahtarı (varsayılan kapalı)
ALTER TABLE public.firmalar
  ADD COLUMN IF NOT EXISTS kutuphane_aktif boolean NOT NULL DEFAULT false;

-- 2. Ortak updated_at tetikleyici işlevi (search_path sabit, dış erişim kapalı)
CREATE OR REPLACE FUNCTION public.kutuphane_updated_at_guncelle()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.kutuphane_updated_at_guncelle() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kutuphane_updated_at_guncelle() TO service_role;

-- 3. Sistemler (Solunum, Kardiyovasküler, Sindirim, ...)
CREATE TABLE IF NOT EXISTS public.kutuphane_sistemler (
  sistem_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  ad text NOT NULL,
  alt_baslik text NOT NULL DEFAULT '',
  ikon text NOT NULL DEFAULT 'stethoscope',
  sira integer NOT NULL DEFAULT 0,
  durum text NOT NULL DEFAULT 'taslak'
    CHECK (durum IN ('taslak', 'yayinda', 'arsiv')),
  ozet_metin text NOT NULL DEFAULT '',
  anatomi_gorsel_yolu text,
  anatomi_gorsel_genislik integer
    CHECK (anatomi_gorsel_genislik IS NULL OR anatomi_gorsel_genislik > 0),
  anatomi_gorsel_yukseklik integer
    CHECK (anatomi_gorsel_yukseklik IS NULL OR anatomi_gorsel_yukseklik > 0),
  gorsel_kaynak_atfi text,
  ozet_ses_yolu text,
  model_3d_yolu text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kutuphane_sistemler_durum_sira
  ON public.kutuphane_sistemler (durum, sira, ad);

DROP TRIGGER IF EXISTS trg_kutuphane_sistemler_updated_at ON public.kutuphane_sistemler;
CREATE TRIGGER trg_kutuphane_sistemler_updated_at
  BEFORE UPDATE ON public.kutuphane_sistemler
  FOR EACH ROW
  EXECUTE FUNCTION public.kutuphane_updated_at_guncelle();

-- 4. Anatomi noktaları (2D görsel üstü tıklanabilir Türkçe etiketler)
CREATE TABLE IF NOT EXISTS public.kutuphane_anatomi_noktalari (
  nokta_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sistem_id uuid NOT NULL
    REFERENCES public.kutuphane_sistemler(sistem_id) ON DELETE CASCADE,
  etiket text NOT NULL,
  alt_etiket text NOT NULL DEFAULT '',
  x_orani numeric(5,2) NOT NULL
    CHECK (x_orani >= 0 AND x_orani <= 100),
  y_orani numeric(5,2) NOT NULL
    CHECK (y_orani >= 0 AND y_orani <= 100),
  etiket_tarafi text NOT NULL DEFAULT 'sag'
    CHECK (etiket_tarafi IN ('sol', 'sag')),
  aciklama text NOT NULL DEFAULT '',
  ses_yolu text,
  yakin_plan_gorsel_yolu text,
  sira integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kutuphane_anatomi_noktalari_sistem_sira
  ON public.kutuphane_anatomi_noktalari (sistem_id, sira);

DROP TRIGGER IF EXISTS trg_kutuphane_anatomi_noktalari_updated_at ON public.kutuphane_anatomi_noktalari;
CREATE TRIGGER trg_kutuphane_anatomi_noktalari_updated_at
  BEFORE UPDATE ON public.kutuphane_anatomi_noktalari
  FOR EACH ROW
  EXECUTE FUNCTION public.kutuphane_updated_at_guncelle();

-- 5. Hastalıklar, temel tedavi seçenekleri ve rol pratik notları
CREATE TABLE IF NOT EXISTS public.kutuphane_hastaliklar (
  hastalik_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sistem_id uuid NOT NULL
    REFERENCES public.kutuphane_sistemler(sistem_id) ON DELETE CASCADE,
  slug text NOT NULL,
  ad text NOT NULL,
  kisa_tanim text NOT NULL DEFAULT '',
  sira integer NOT NULL DEFAULT 0,
  durum text NOT NULL DEFAULT 'taslak'
    CHECK (durum IN ('taslak', 'yayinda')),
  fizyopatoloji_maddeleri jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(fizyopatoloji_maddeleri) = 'array'),
  belirti_maddeleri jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(belirti_maddeleri) = 'array'),
  tedavi_secenekleri jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(tedavi_secenekleri) = 'array'),
  pratik_notlar jsonb NOT NULL DEFAULT '{"ortak":[],"eczane":[],"saha":[]}'::jsonb
    CHECK (jsonb_typeof(pratik_notlar) = 'object'),
  mekanizma_gorsel_yolu text,
  mekanizma_kaynak_atfi text,
  hastalik_ses_yolu text,
  tedavi_ses_yolu text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sistem_id, slug)
);

CREATE INDEX IF NOT EXISTS idx_kutuphane_hastaliklar_sistem_durum_sira
  ON public.kutuphane_hastaliklar (sistem_id, durum, sira);

DROP TRIGGER IF EXISTS trg_kutuphane_hastaliklar_updated_at ON public.kutuphane_hastaliklar;
CREATE TRIGGER trg_kutuphane_hastaliklar_updated_at
  BEFORE UPDATE ON public.kutuphane_hastaliklar
  FOR EACH ROW
  EXECUTE FUNCTION public.kutuphane_updated_at_guncelle();

-- 6. Mini pekiştirme soruları
CREATE TABLE IF NOT EXISTS public.kutuphane_sorular (
  soru_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sistem_id uuid NOT NULL
    REFERENCES public.kutuphane_sistemler(sistem_id) ON DELETE CASCADE,
  hastalik_id uuid
    REFERENCES public.kutuphane_hastaliklar(hastalik_id) ON DELETE SET NULL,
  soru_metni text NOT NULL,
  secenekler jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(secenekler) = 'array'),
  dogru_index integer NOT NULL DEFAULT 0
    CHECK (dogru_index >= 0),
  aciklama text NOT NULL DEFAULT '',
  sira integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kutuphane_sorular_sistem_sira
  ON public.kutuphane_sorular (sistem_id, sira);

CREATE INDEX IF NOT EXISTS idx_kutuphane_sorular_hastalik
  ON public.kutuphane_sorular (hastalik_id)
  WHERE hastalik_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_kutuphane_sorular_updated_at ON public.kutuphane_sorular;
CREATE TRIGGER trg_kutuphane_sorular_updated_at
  BEFORE UPDATE ON public.kutuphane_sorular
  FOR EACH ROW
  EXECUTE FUNCTION public.kutuphane_updated_at_guncelle();

-- 7. Tam RLS kilidi ve yetki sınırlandırması (yalnız service_role)
ALTER TABLE public.kutuphane_sistemler ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kutuphane_anatomi_noktalari ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kutuphane_hastaliklar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kutuphane_sorular ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.kutuphane_sistemler FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.kutuphane_anatomi_noktalari FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.kutuphane_hastaliklar FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.kutuphane_sorular FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.kutuphane_sistemler TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.kutuphane_anatomi_noktalari TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.kutuphane_hastaliklar TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.kutuphane_sorular TO service_role;

COMMIT;

-- =============================================================================
-- Kurulum doğrulama sorgusu
-- =============================================================================
SELECT
  (SELECT count(*)
     FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'firmalar'
      AND column_name = 'kutuphane_aktif') AS firmalar_kutuphane_aktif_kolon,
  (SELECT count(*)
     FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname IN (
        'kutuphane_sistemler',
        'kutuphane_anatomi_noktalari',
        'kutuphane_hastaliklar',
        'kutuphane_sorular'
      )
      AND c.relrowsecurity = true) AS rls_acik_kutuphane_tablo_sayisi,
  (SELECT count(*)
     FROM information_schema.role_table_grants
    WHERE table_schema = 'public'
      AND table_name IN (
        'kutuphane_sistemler',
        'kutuphane_anatomi_noktalari',
        'kutuphane_hastaliklar',
        'kutuphane_sorular'
      )
      AND grantee IN ('PUBLIC', 'anon', 'authenticated')) AS dis_yetkili_kutuphane_tablo_sayisi;
