-- =============================================================================
-- Cogniti Biblio (/kutuphane) — İskelet Erişim Anahtarı Kurulumu
-- Tarih: 6 Aralık 2026
--
-- Kapsam:
--   Yalnızca public.firmalar tablosuna firma bazlı kutuphane_aktif (boolean,
--   varsayılan false) erişim kolonunu idempotent olarak ekler.
--   İçerik tablosu oluşturulmaz.
-- =============================================================================

BEGIN;

ALTER TABLE public.firmalar
  ADD COLUMN IF NOT EXISTS kutuphane_aktif boolean NOT NULL DEFAULT false;

COMMIT;

SELECT
  'TAMAMLANDI' AS sql_sonucu,
  (SELECT count(*)
     FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'firmalar'
      AND column_name = 'kutuphane_aktif') AS firmalar_kutuphane_aktif_kolonu;
