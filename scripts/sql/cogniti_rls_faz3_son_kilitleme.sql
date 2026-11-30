-- Cogniti RLS ve dış erişim kilitlemesi — Faz 3 (son kilitleme).
-- ÖNEMLİ: Bu SQL'i YALNIZCA Faz 2 kod değişiklikleri canlıya deploy edildikten SONRA çalıştırın!
-- Kapsam:
--   1) Kalan 7 RLS-kapalı tablo: RLS aç + PUBLIC/anon/authenticated erişimini kapat + service_role yetkisini koru
--   2) Kalan 2 açık view: v_auth_kimlik ve v_yayin_detay dış erişimini kapat + service_role SELECT yetkisini koru
--   3) Storage (storage.objects): talep-dosyalari ve profil-fotograflari üzerindeki 5 açık istemci yazma/silme/okuma
--      politikasını kaldır (public okuma kuralları ve agora_partner_logo_istemci_kapali korunur)

BEGIN;

-- ============================================================================
-- 1. KALAN 7 TABLO
-- ============================================================================
DO $$
DECLARE
  t text;
  tablolar text[] := ARRAY[
    'bolgeler',
    'firmalar',
    'kullanicilar',
    'soru_seti_puanlari',
    'takimlar',
    'yayin_tekrar_kayitlari',
    'yayin_yonetimi'
  ];
BEGIN
  FOREACH t IN ARRAY tablolar LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role', t);
  END LOOP;
END $$;

-- ============================================================================
-- 2. KALAN 2 AÇIK VIEW
-- ============================================================================
REVOKE ALL ON TABLE public.v_auth_kimlik FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.v_auth_kimlik TO service_role;

REVOKE ALL ON TABLE public.v_yayin_detay FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.v_yayin_detay TO service_role;

-- ============================================================================
-- 3. STORAGE AÇIK POLİTİKALARININ KALDIRILMASI
-- ============================================================================
DROP POLICY IF EXISTS "kullanici kendi fotografini yukleyebilir" ON storage.objects;
DROP POLICY IF EXISTS "iu dosya yukleyebilir 15s8hmh_0" ON storage.objects;
DROP POLICY IF EXISTS "pm dosya silebilir" ON storage.objects;
DROP POLICY IF EXISTS "pm dosya yukleyebilir" ON storage.objects;
DROP POLICY IF EXISTS "pm ve iu dosyalari gorebilir" ON storage.objects;

COMMIT;

-- ============================================================================
-- FİNAL DOĞRULAMA ÖZETİ (tüm açık sayaçlar 0 olmalı)
-- ============================================================================
SELECT
  'TAMAMLANDI' AS sql_sonucu,
  (
    SELECT count(*)
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e')
  ) AS kalan_rls_kapali_tablo,
  (
    SELECT count(*)
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e')
      AND (
        has_table_privilege('anon', c.oid, 'SELECT')
        OR has_table_privilege('anon', c.oid, 'INSERT')
        OR has_table_privilege('anon', c.oid, 'UPDATE')
        OR has_table_privilege('anon', c.oid, 'DELETE')
        OR has_table_privilege('authenticated', c.oid, 'SELECT')
        OR has_table_privilege('authenticated', c.oid, 'INSERT')
        OR has_table_privilege('authenticated', c.oid, 'UPDATE')
        OR has_table_privilege('authenticated', c.oid, 'DELETE')
      )
  ) AS kalan_dis_yetkili_tablo,
  (
    SELECT count(*)
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('v', 'm')
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e')
      AND (
        has_table_privilege('anon', c.oid, 'SELECT')
        OR has_table_privilege('authenticated', c.oid, 'SELECT')
      )
  ) AS kalan_acik_view,
  (
    SELECT count(*)
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prokind IN ('f', 'p') AND p.prorettype <> 'trigger'::regtype
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
      AND (
        has_function_privilege('anon', p.oid, 'EXECUTE')
        OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
      )
  ) AS kalan_acik_fonksiyon,
  (
    SELECT coalesce(array_agg(policyname ORDER BY policyname), ARRAY[]::text[])
    FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
  ) AS kalan_storage_politikalari;
