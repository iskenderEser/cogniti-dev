-- Cogniti RLS ve dış erişim durumu: salt okunur tespit sorgusu (Adım 1).
-- Supabase SQL Editor'da tamamını çalıştırıp sonuç satırlarını paylaşın.
-- Hiçbir tablo, kayıt, politika veya yetki değiştirilmez.

WITH public_tablolar AS (
  SELECT
    c.oid,
    c.relname AS tablo,
    c.relrowsecurity AS rls_acik,
    c.relforcerowsecurity AS rls_zorunlu,
    array_remove(ARRAY[
      CASE WHEN has_table_privilege('anon', c.oid, 'SELECT') THEN 'SELECT' END,
      CASE WHEN has_table_privilege('anon', c.oid, 'INSERT') THEN 'INSERT' END,
      CASE WHEN has_table_privilege('anon', c.oid, 'UPDATE') THEN 'UPDATE' END,
      CASE WHEN has_table_privilege('anon', c.oid, 'DELETE') THEN 'DELETE' END
    ], NULL) AS anon_yetki,
    array_remove(ARRAY[
      CASE WHEN has_table_privilege('authenticated', c.oid, 'SELECT') THEN 'SELECT' END,
      CASE WHEN has_table_privilege('authenticated', c.oid, 'INSERT') THEN 'INSERT' END,
      CASE WHEN has_table_privilege('authenticated', c.oid, 'UPDATE') THEN 'UPDATE' END,
      CASE WHEN has_table_privilege('authenticated', c.oid, 'DELETE') THEN 'DELETE' END
    ], NULL) AS auth_yetki
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind IN ('r', 'p')
    AND NOT EXISTS (
      SELECT 1 FROM pg_depend d
      WHERE d.objid = c.oid AND d.deptype = 'e'
    )
),
tablo_politikalari AS (
  SELECT
    p.tablename AS tablo,
    jsonb_agg(
      jsonb_build_object(
        'ad', p.policyname,
        'komut', p.cmd,
        'tur', p.permissive,
        'roller', p.roles
      )
      ORDER BY p.policyname
    ) AS politikalar
  FROM pg_policies p
  WHERE p.schemaname = 'public'
  GROUP BY p.tablename
),
tablo_durumu AS (
  SELECT
    t.tablo,
    t.rls_acik,
    t.rls_zorunlu,
    t.anon_yetki,
    t.auth_yetki,
    coalesce(tp.politikalar, '[]'::jsonb) AS politikalar
  FROM public_tablolar t
  LEFT JOIN tablo_politikalari tp ON tp.tablo = t.tablo
),
public_viewler AS (
  SELECT
    c.relname AS ad,
    CASE c.relkind WHEN 'v' THEN 'view' ELSE 'materialized_view' END AS tur,
    coalesce('security_invoker=true' = ANY(c.reloptions), false) AS security_invoker,
    has_table_privilege('anon', c.oid, 'SELECT') AS anon_select,
    has_table_privilege('authenticated', c.oid, 'SELECT') AS auth_select
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind IN ('v', 'm')
    AND NOT EXISTS (
      SELECT 1 FROM pg_depend d
      WHERE d.objid = c.oid AND d.deptype = 'e'
    )
),
acik_fonksiyonlar AS (
  SELECT
    p.oid::regprocedure::text AS fonksiyon,
    p.prosecdef AS security_definer,
    has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_execute,
    has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_execute
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.prokind IN ('f', 'p')
    AND p.prorettype <> 'trigger'::regtype
    AND NOT EXISTS (
      SELECT 1 FROM pg_depend d
      WHERE d.objid = p.oid AND d.deptype = 'e'
    )
    AND (
      has_function_privilege('anon', p.oid, 'EXECUTE')
      OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
    )
),
storage_bucketlar AS (
  SELECT id, name, public
  FROM storage.buckets
),
storage_politikalar AS (
  SELECT
    policyname AS ad,
    cmd AS komut,
    permissive AS tur,
    roles AS roller,
    qual AS kosul,
    with_check AS yazma_kosulu
  FROM pg_policies
  WHERE schemaname = 'storage'
    AND tablename = 'objects'
)
SELECT
  '1_ozet' AS kontrol,
  jsonb_build_object(
    'toplam_tablo', (SELECT count(*) FROM tablo_durumu),
    'rls_kapali_tablo', (SELECT count(*) FROM tablo_durumu WHERE NOT rls_acik),
    'rls_acik_tam_kapali_tablo', (
      SELECT count(*) FROM tablo_durumu
      WHERE rls_acik
        AND coalesce(array_length(anon_yetki, 1), 0) = 0
        AND coalesce(array_length(auth_yetki, 1), 0) = 0
        AND jsonb_array_length(politikalar) = 0
    ),
    'rls_acik_ama_yetki_veya_policy_olan_tablo', (
      SELECT count(*) FROM tablo_durumu
      WHERE rls_acik
        AND (
          coalesce(array_length(anon_yetki, 1), 0) > 0
          OR coalesce(array_length(auth_yetki, 1), 0) > 0
          OR jsonb_array_length(politikalar) > 0
        )
    ),
    'toplam_view', (SELECT count(*) FROM public_viewler),
    'anon_veya_auth_acik_view', (SELECT count(*) FROM public_viewler WHERE anon_select OR auth_select),
    'anon_veya_auth_acik_fonksiyon', (SELECT count(*) FROM acik_fonksiyonlar),
    'storage_bucket_sayisi', (SELECT count(*) FROM storage_bucketlar),
    'storage_object_policy_sayisi', (SELECT count(*) FROM storage_politikalar)
  ) AS sonuc
UNION ALL
SELECT
  '2_rls_kapali_tablolar',
  coalesce(
    jsonb_agg(
      jsonb_build_object(
        'tablo', tablo,
        'anon_yetki', anon_yetki,
        'auth_yetki', auth_yetki
      )
      ORDER BY tablo
    ),
    '[]'::jsonb
  )
FROM tablo_durumu
WHERE NOT rls_acik
UNION ALL
SELECT
  '3_rls_acik_yetki_veya_policy_olanlar',
  coalesce(
    jsonb_agg(
      jsonb_build_object(
        'tablo', tablo,
        'rls_zorunlu', rls_zorunlu,
        'anon_yetki', anon_yetki,
        'auth_yetki', auth_yetki,
        'politikalar', politikalar
      )
      ORDER BY tablo
    ),
    '[]'::jsonb
  )
FROM tablo_durumu
WHERE rls_acik
  AND (
    coalesce(array_length(anon_yetki, 1), 0) > 0
    OR coalesce(array_length(auth_yetki, 1), 0) > 0
    OR jsonb_array_length(politikalar) > 0
  )
UNION ALL
SELECT
  '4_public_viewler',
  coalesce(
    jsonb_agg(
      jsonb_build_object(
        'ad', ad,
        'tur', tur,
        'security_invoker', security_invoker,
        'anon_select', anon_select,
        'auth_select', auth_select
      )
      ORDER BY ad
    ),
    '[]'::jsonb
  )
FROM public_viewler
UNION ALL
SELECT
  '5_anon_auth_acik_fonksiyonlar',
  coalesce(
    jsonb_agg(
      jsonb_build_object(
        'fonksiyon', fonksiyon,
        'security_definer', security_definer,
        'anon_execute', anon_execute,
        'auth_execute', auth_execute
      )
      ORDER BY fonksiyon
    ),
    '[]'::jsonb
  )
FROM acik_fonksiyonlar
UNION ALL
SELECT
  '6_storage_durumu',
  jsonb_build_object(
    'bucketlar', coalesce((SELECT jsonb_agg(to_jsonb(b) ORDER BY b.id) FROM storage_bucketlar b), '[]'::jsonb),
    'politikalar', coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.ad) FROM storage_politikalar p), '[]'::jsonb)
  )
ORDER BY kontrol;
