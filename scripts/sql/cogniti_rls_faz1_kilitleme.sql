-- Cogniti RLS ve dış erişim kilitlemesi — Faz 1 (tarayıcının kullanmadığı yüzeyler).
-- Kapsam:
--   1) 59 RLS kapalı tablo: RLS aç + PUBLIC/anon/authenticated erişimini kapat + service_role yetkisini koru
--   2) 7 üretim tablosu: eski uretim_gorunurluk_select politikasını ve dış erişimi kaldır + service_role yetkisini koru
--   3) 4 tarayıcı-dışı açık view: dış erişimi kapat + service_role SELECT yetkisini koru
--   4) 58 dışarıya açık fonksiyon: dış EXECUTE yetkisini kapat + service_role EXECUTE yetkisini koru
-- Dokunulmayan (Faz 2 -> Faz 3'e bırakılan) yüzeyler:
--   - 7 tablo: bolgeler, firmalar, kullanicilar, soru_seti_puanlari, takimlar, yayin_tekrar_kayitlari, yayin_yonetimi
--   - 2 view: v_auth_kimlik, v_yayin_detay
--   - Storage bucket/politikaları

BEGIN;

-- ============================================================================
-- 1. 59 RLS KAPALI TABLO (42 yetkisiz + 17 tarayıcıda kullanılmayan açık tablo)
-- ============================================================================
DO $$
DECLARE
  t text;
  tablolar text[] := ARRAY[
    -- 42 yetkisiz RLS-kapalı tablo
    'eclub_bildirimler',
    'eclub_dogru_cevap_kayitlari',
    'eclub_eczane_firma',
    'eclub_eczane_master',
    'eclub_eczaneler',
    'eclub_izleme_kayitlari',
    'eclub_kazanilan_puanlar',
    'eclub_kisi_eczane',
    'eclub_kisiler',
    'eclub_oneri_kayip_kayitlari',
    'eclub_oneri_kayitlari',
    'eclub_store_adresler',
    'eclub_store_kategoriler',
    'eclub_store_siparis_firma_puan',
    'eclub_store_siparisler',
    'eclub_store_urunler',
    'eclub_takim_adlari',
    'eclub_utt_puanlari',
    'eclub_video_begeniler',
    'eclub_video_favoriler',
    'eclub_yanlis_cevap_kayitlari',
    'eczanem_eclub_gecis_kayitlari',
    'eczanem_eclub_gecis_talepleri',
    'eczanem_eclub_puan_kapanislari',
    'eczanem_eczane_gonderimleri',
    'eczanem_gonderimler',
    'eczanem_harcama_kayitlari',
    'eczanem_izleme_kayitlari',
    'eczanem_musteriler',
    'eczanem_personel_islemleri',
    'eczanem_puan_kayitlari',
    'eczanem_silinen_musteriler',
    'eczanem_siparisler',
    'eczanem_urun_tarifeleri',
    'eczanem_uyelikler',
    'eczanem_video_begeniler',
    'eczanem_video_favoriler',
    'firmastore_takvim_test_yedegi',
    'hb_ligi_ozet_v2',
    'kimlik_provizyon_islemleri',
    'push_abonelikleri',
    'push_gonderim_kayitlari',
    -- 17 tarayıcıda kullanılmayan açık RLS-kapalı tablo
    'ileri_sarma_kayitlari',
    'izleme_kayitlari',
    'kazanilan_puanlar',
    'oneri_kayip_kayitlari',
    'oneri_kayitlari',
    'silinmis_kullanicilar',
    'sistem_ayarlari',
    'soru_cevaplari',
    'store_puan_harcamalari',
    'store_siparisler',
    'store_urunler',
    'teknikler',
    'urunler',
    'video_begeniler',
    'video_favoriler',
    'video_puanlari',
    'yanlis_cevap_kayitlari'
  ];
BEGIN
  FOREACH t IN ARRAY tablolar LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role', t);
  END LOOP;
END $$;

-- ============================================================================
-- 2. 7 ÜRETİM TABLOSU (eski uretim_gorunurluk_select + dış yetki temizliği)
-- ============================================================================
DO $$
DECLARE
  t text;
  uretim_tablolari text[] := ARRAY[
    'senaryo_durumu',
    'senaryolar',
    'soru_seti_durumu',
    'soru_setleri',
    'talepler',
    'video_durumu',
    'videolar'
  ];
BEGIN
  FOREACH t IN ARRAY uretim_tablolari LOOP
    EXECUTE format('DROP POLICY IF EXISTS uretim_gorunurluk_select ON public.%I', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role', t);
  END LOOP;
END $$;

-- ============================================================================
-- 3. 4 TARAYICI-DIŞI AÇIK VIEW
-- ============================================================================
REVOKE ALL ON TABLE public.hb_ligi_v2 FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.hb_ligi_v2 TO service_role;

REVOKE ALL ON TABLE public.v_hbligi_sirali_v2 FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.v_hbligi_sirali_v2 TO service_role;

REVOKE ALL ON TABLE public.v_kullanici_detay FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.v_kullanici_detay TO service_role;

REVOKE ALL ON TABLE public.v_rapor_begeni_favori FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.v_rapor_begeni_favori TO service_role;

-- ============================================================================
-- 4. 58 DIŞARIYA AÇIK FONKSİYON (tarayıcı hiçbirini çağırmıyor)
-- ============================================================================
REVOKE ALL ON ROUTINE public._cc_ligi_aralik(date, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public._cc_ligi_aralik(date, date) TO service_role;

REVOKE ALL ON ROUTINE public._hb_ligi_v2_aralik(date, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public._hb_ligi_v2_aralik(date, date) TO service_role;

REVOKE ALL ON ROUTINE public.cogniti_rol_donusum_anahtari(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.cogniti_rol_donusum_anahtari(text) TO service_role;

REVOKE ALL ON ROUTINE public.firma_puan_araliklari_gecerli(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.firma_puan_araliklari_gecerli(jsonb) TO service_role;

REVOKE ALL ON ROUTINE public.get_bm_etkilesim_v2(uuid, timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_bm_etkilesim_v2(uuid, timestamp with time zone, timestamp with time zone) TO service_role;

REVOKE ALL ON ROUTINE public.get_bm_oneri_durumu_v1(uuid, timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_bm_oneri_durumu_v1(uuid, timestamp with time zone, timestamp with time zone) TO service_role;

REVOKE ALL ON ROUTINE public.get_bm_rapor_ana_ozet_v2(uuid, timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_bm_rapor_ana_ozet_v2(uuid, timestamp with time zone, timestamp with time zone) TO service_role;

REVOKE ALL ON ROUTINE public.get_bm_utt_performans_v2(uuid, timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_bm_utt_performans_v2(uuid, timestamp with time zone, timestamp with time zone) TO service_role;

REVOKE ALL ON ROUTINE public.get_bolge_bazli_grup(timestamp with time zone, timestamp with time zone, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_bolge_bazli_grup(timestamp with time zone, timestamp with time zone, uuid, uuid) TO service_role;

REVOKE ALL ON ROUTINE public.get_cc_ligi_aylik(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_cc_ligi_aylik(integer, integer) TO service_role;

REVOKE ALL ON ROUTINE public.get_cc_ligi_donemlik(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_cc_ligi_donemlik(integer, integer) TO service_role;

REVOKE ALL ON ROUTINE public.get_cc_ligi_haftalik(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_cc_ligi_haftalik(integer, integer) TO service_role;

REVOKE ALL ON ROUTINE public.get_cc_ligi_yillik(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_cc_ligi_yillik(integer) TO service_role;

REVOKE ALL ON ROUTINE public.get_eclub_ligi_detay_aylik(uuid, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_eclub_ligi_detay_aylik(uuid, integer, integer) TO service_role;

REVOKE ALL ON ROUTINE public.get_eclub_ligi_detay_donemlik(uuid, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_eclub_ligi_detay_donemlik(uuid, integer, integer) TO service_role;

REVOKE ALL ON ROUTINE public.get_eclub_ligi_detay_yillik(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_eclub_ligi_detay_yillik(uuid, integer) TO service_role;

REVOKE ALL ON ROUTINE public.get_eclub_ligi_utt_aylik(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_eclub_ligi_utt_aylik(integer, integer) TO service_role;

REVOKE ALL ON ROUTINE public.get_eclub_ligi_utt_donemlik(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_eclub_ligi_utt_donemlik(integer, integer) TO service_role;

REVOKE ALL ON ROUTINE public.get_eclub_ligi_utt_yillik(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_eclub_ligi_utt_yillik(integer) TO service_role;

REVOKE ALL ON ROUTINE public.get_harcama_bakiyesi_tarihli(uuid, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_harcama_bakiyesi_tarihli(uuid, timestamp with time zone) TO service_role;

REVOKE ALL ON ROUTINE public.get_harcama_bakiyesi(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_harcama_bakiyesi(uuid) TO service_role;

REVOKE ALL ON ROUTINE public.get_hb_ligi_aylik_v2(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_hb_ligi_aylik_v2(integer, integer) TO service_role;

REVOKE ALL ON ROUTINE public.get_hb_ligi_donemlik_v2(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_hb_ligi_donemlik_v2(integer, integer) TO service_role;

REVOKE ALL ON ROUTINE public.get_hb_ligi_haftalik_v2(integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_hb_ligi_haftalik_v2(integer, integer) TO service_role;

REVOKE ALL ON ROUTINE public.get_hb_ligi_yillik_v2(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_hb_ligi_yillik_v2(integer) TO service_role;

REVOKE ALL ON ROUTINE public.get_izle_videolari(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_izle_videolari(uuid, uuid, text) TO service_role;

REVOKE ALL ON ROUTINE public.get_kapsamli_siparisler(uuid, uuid, uuid, uuid, uuid, text, timestamp with time zone, timestamp with time zone, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_kapsamli_siparisler(uuid, uuid, uuid, uuid, uuid, text, timestamp with time zone, timestamp with time zone, integer, integer) TO service_role;

REVOKE ALL ON ROUTINE public.get_kullanici_kategori_dagilimi(timestamp with time zone, timestamp with time zone, uuid, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_kullanici_kategori_dagilimi(timestamp with time zone, timestamp with time zone, uuid, uuid, uuid, uuid) TO service_role;

REVOKE ALL ON ROUTINE public.get_kullanici_ozet(timestamp with time zone, timestamp with time zone, uuid, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_kullanici_ozet(timestamp with time zone, timestamp with time zone, uuid, uuid, uuid, uuid) TO service_role;

REVOKE ALL ON ROUTINE public.get_kullanici_urun_dagilimi(timestamp with time zone, timestamp with time zone, uuid, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_kullanici_urun_dagilimi(timestamp with time zone, timestamp with time zone, uuid, uuid, uuid, uuid) TO service_role;

REVOKE ALL ON ROUTINE public.get_oneri_listesi(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_oneri_listesi(uuid, text) TO service_role;

REVOKE ALL ON ROUTINE public.get_pm_uretim_ozet(uuid, timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_pm_uretim_ozet(uuid, timestamp with time zone, timestamp with time zone) TO service_role;

REVOKE ALL ON ROUTINE public.get_scope_ozet(timestamp with time zone, timestamp with time zone, uuid, uuid, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_scope_ozet(timestamp with time zone, timestamp with time zone, uuid, uuid, uuid, uuid, uuid) TO service_role;

REVOKE ALL ON ROUTINE public.get_siparis_filtre_hiyerarsi(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_siparis_filtre_hiyerarsi(uuid) TO service_role;

REVOKE ALL ON ROUTINE public.get_takim_bazli_grup(timestamp with time zone, timestamp with time zone, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_takim_bazli_grup(timestamp with time zone, timestamp with time zone, uuid) TO service_role;

REVOKE ALL ON ROUTINE public.get_tm_bm_performans_v1(uuid, timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_tm_bm_performans_v1(uuid, timestamp with time zone, timestamp with time zone) TO service_role;

REVOKE ALL ON ROUTINE public.get_tm_etkilesim_v2(uuid, timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_tm_etkilesim_v2(uuid, timestamp with time zone, timestamp with time zone) TO service_role;

REVOKE ALL ON ROUTINE public.get_tm_oneri_durumu_v1(uuid, timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_tm_oneri_durumu_v1(uuid, timestamp with time zone, timestamp with time zone) TO service_role;

REVOKE ALL ON ROUTINE public.get_uretici_rapor_ozet_v3(uuid, timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_uretici_rapor_ozet_v3(uuid, timestamp with time zone, timestamp with time zone) TO service_role;

REVOKE ALL ON ROUTINE public.get_uretici_yayin_ana_ozet_v1(uuid, timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_uretici_yayin_ana_ozet_v1(uuid, timestamp with time zone, timestamp with time zone) TO service_role;

REVOKE ALL ON ROUTINE public.get_urun_bazli_bolge_grup(timestamp with time zone, timestamp with time zone, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_urun_bazli_bolge_grup(timestamp with time zone, timestamp with time zone, uuid, uuid) TO service_role;

REVOKE ALL ON ROUTINE public.get_urun_from_yayin(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_urun_from_yayin(uuid) TO service_role;

REVOKE ALL ON ROUTINE public.get_yonetici_ana_sayfa(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_yonetici_ana_sayfa(uuid) TO service_role;

REVOKE ALL ON ROUTINE public.get_yonetici_egitim_turu_etkisi_v3(uuid, timestamp with time zone, timestamp with time zone, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_yonetici_egitim_turu_etkisi_v3(uuid, timestamp with time zone, timestamp with time zone, text) TO service_role;

REVOKE ALL ON ROUTINE public.get_yonetici_egitim_turu_etkisi_v3(uuid, timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_yonetici_egitim_turu_etkisi_v3(uuid, timestamp with time zone, timestamp with time zone) TO service_role;

REVOKE ALL ON ROUTINE public.get_yonetici_en_cok_extra_video(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_yonetici_en_cok_extra_video(uuid) TO service_role;

REVOKE ALL ON ROUTINE public.get_yonetici_hiyerarsi_v2(uuid, timestamp with time zone, timestamp with time zone, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_yonetici_hiyerarsi_v2(uuid, timestamp with time zone, timestamp with time zone, text, uuid) TO service_role;

REVOKE ALL ON ROUTINE public.get_yonetici_icerik_etkisi_v2(uuid, timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_yonetici_icerik_etkisi_v2(uuid, timestamp with time zone, timestamp with time zone) TO service_role;

REVOKE ALL ON ROUTINE public.get_yonetici_icerik_turu_sayimi(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_yonetici_icerik_turu_sayimi(uuid) TO service_role;

REVOKE ALL ON ROUTINE public.get_yonetici_rapor_ana_ozet_v2(uuid, timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_yonetici_rapor_ana_ozet_v2(uuid, timestamp with time zone, timestamp with time zone) TO service_role;

REVOKE ALL ON ROUTINE public.get_yonetici_uretim_konu_bazli(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.get_yonetici_uretim_konu_bazli(uuid) TO service_role;

REVOKE ALL ON ROUTINE public.hbstore_siparis_donemi_acik_mi(timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.hbstore_siparis_donemi_acik_mi(timestamp with time zone) TO service_role;

REVOKE ALL ON ROUTINE public.hiyerarsi_adi_anahtari(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.hiyerarsi_adi_anahtari(text) TO service_role;

REVOKE ALL ON ROUTINE public.oneri_kaybi_tara() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.oneri_kaybi_tara() TO service_role;

REVOKE ALL ON ROUTINE public.store_admin_kuyrukta_mi(timestamp with time zone, text, timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.store_admin_kuyrukta_mi(timestamp with time zone, text, timestamp with time zone, timestamp with time zone) TO service_role;

REVOKE ALL ON ROUTINE public.store_bekleme_bitti_mi(timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.store_bekleme_bitti_mi(timestamp with time zone, timestamp with time zone) TO service_role;

REVOKE ALL ON ROUTINE public.test_veri_sayim(text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.test_veri_sayim(text, uuid, uuid) TO service_role;

REVOKE ALL ON ROUTINE public.test_veri_temizle(text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ROUTINE public.test_veri_temizle(text, uuid, uuid) TO service_role;

COMMIT;

-- ============================================================================
-- DOĞRULAMA ÖZETİ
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
    SELECT coalesce(array_agg(c.relname ORDER BY c.relname), ARRAY[]::text[])
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e')
  ) AS kalan_rls_kapali_liste,
  (
    SELECT count(*)
    FROM pg_policies p
    WHERE p.schemaname = 'public' AND p.policyname = 'uretim_gorunurluk_select'
  ) AS kalan_uretim_politikasi,
  (
    SELECT coalesce(array_agg(c.relname ORDER BY c.relname), ARRAY[]::text[])
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('v', 'm')
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e')
      AND (
        has_table_privilege('anon', c.oid, 'SELECT')
        OR has_table_privilege('authenticated', c.oid, 'SELECT')
      )
  ) AS kalan_acik_view_liste,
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
  ) AS kalan_acik_fonksiyon;
