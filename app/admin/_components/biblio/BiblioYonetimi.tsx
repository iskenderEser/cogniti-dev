"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  BookOpen,
  ExternalLink,
  Eye,
  EyeOff,
  HelpCircle,
  MapPin,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { BIBLIO_AD, BIBLIO_ROTA } from "@/lib/kutuphane/marka";
import {
  slugOlustur,
  type KutuphaneAnatomiNoktasi,
  type KutuphaneHastalik,
  type KutuphaneSistem,
  type KutuphaneSistemDurum,
  type KutuphaneSoru,
} from "@/lib/kutuphane/tipler";
import styles from "../../admin.module.css";
import HastalikEditoru from "./HastalikEditoru";
import { GorselKontrolu, SesKontrolu } from "./MedyaAraclari";
import NoktaEditoru from "./NoktaEditoru";
import SoruEditoru from "./SoruEditoru";

interface Props {
  hata: (mesaj: string, adim?: string, detay?: string) => void;
  basari: (mesaj: string) => void;
}

type AltSekme = "genel" | "noktalar" | "hastaliklar" | "sorular";

interface MiaDurum {
  yapilandirildi: boolean;
  depolama_hazir: boolean;
  secili_ses: { id: string; ad: string } | null;
  hata?: string;
}

export default function BiblioYonetimi({ hata, basari }: Props) {
  const [sistemler, setSistemler] = useState<KutuphaneSistem[]>([]);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [seciliSistemId, setSeciliSistemId] = useState<string | null>(null);
  const [detayYukleniyor, setDetayYukleniyor] = useState(false);

  const [aktifSistem, setAktifSistem] = useState<KutuphaneSistem | null>(null);
  const [noktalar, setNoktalar] = useState<KutuphaneAnatomiNoktasi[]>([]);
  const [hastaliklar, setHastaliklar] = useState<KutuphaneHastalik[]>([]);
  const [sorular, setSorular] = useState<KutuphaneSoru[]>([]);
  const [altSekme, setAltSekme] = useState<AltSekme>("genel");

  // Yeni sistem ekleme
  const [yeniFormAcik, setYeniFormAcik] = useState(false);
  const [yeniAd, setYeniAd] = useState("");
  const [yeniAltBaslik, setYeniAltBaslik] = useState("");
  const [yeniEkleniyor, setYeniEkleniyor] = useState(false);

  // Genel form düzenleme durumu
  const [kaydediliyor, setKaydediliyor] = useState(false);
  const [silAdayi, setSilAdayi] = useState<KutuphaneSistem | null>(null);
  const [siliniyor, setSiliniyor] = useState(false);

  // ElevenLabs Mia durum bilgisi
  const [miaDurum, setMiaDurum] = useState<MiaDurum | null>(null);

  const sistemleriCek = useCallback(async () => {
    setYukleniyor(true);
    try {
      const res = await fetch("/admin/api/kutuphane/sistemler", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        hata(data.hata ?? "Sistemler yüklenemedi.");
        return;
      }
      const liste: KutuphaneSistem[] = data.sistemler ?? [];
      setSistemler(liste);
      setSeciliSistemId((onceki) =>
        onceki && liste.some((s) => s.sistem_id === onceki) ? onceki : liste[0]?.sistem_id ?? null
      );
    } catch {
      hata("Sistem listesi yüklenemedi.");
    } finally {
      setYukleniyor(false);
    }
  }, [hata]);

  const detayCek = useCallback(async (sistemId: string) => {
    setDetayYukleniyor(true);
    try {
      const res = await fetch(`/admin/api/kutuphane/sistemler/${sistemId}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        hata(data.hata ?? "Sistem detayı alınamadı.");
        return;
      }
      setAktifSistem(data.sistem);
      setNoktalar(data.noktalar ?? []);
      setHastaliklar(data.hastaliklar ?? []);
      setSorular(data.sorular ?? []);
    } catch {
      hata("Sistem detayı alınamadı.");
    } finally {
      setDetayYukleniyor(false);
    }
  }, [hata]);

  useEffect(() => {
    void sistemleriCek();
    void (async () => {
      try {
        const res = await fetch("/admin/api/kutuphane/ses-uret", { cache: "no-store" });
        if (res.ok) setMiaDurum(await res.json());
      } catch {}
    })();
  }, [sistemleriCek]);

  useEffect(() => {
    if (seciliSistemId) {
      void detayCek(seciliSistemId);
    } else {
      setAktifSistem(null);
      setNoktalar([]);
      setHastaliklar([]);
      setSorular([]);
    }
  }, [seciliSistemId, detayCek]);

  async function yeniSistemOlustur() {
    if (!yeniAd.trim()) {
      hata("Sistem adı zorunludur.");
      return;
    }
    setYeniEkleniyor(true);
    try {
      const res = await fetch("/admin/api/kutuphane/sistemler", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ad: yeniAd.trim(),
          slug: slugOlustur(yeniAd),
          alt_baslik: yeniAltBaslik.trim(),
          sira: sistemler.length + 1,
          durum: "taslak",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        hata(data.hata ?? "Sistem oluşturulamadı.");
        return;
      }
      basari("Yeni sistem oluşturuldu.");
      setYeniAd("");
      setYeniAltBaslik("");
      setYeniFormAcik(false);
      await sistemleriCek();
      if (data.sistem?.sistem_id) {
        setSeciliSistemId(data.sistem.sistem_id);
        setAltSekme("genel");
      }
    } catch {
      hata("Sistem oluşturulamadı.");
    } finally {
      setYeniEkleniyor(false);
    }
  }

  async function sistemGenelKaydet() {
    if (!aktifSistem) return;
    setKaydediliyor(true);
    try {
      const res = await fetch(`/admin/api/kutuphane/sistemler/${aktifSistem.sistem_id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ad: aktifSistem.ad,
          slug: aktifSistem.slug,
          alt_baslik: aktifSistem.alt_baslik,
          ikon: aktifSistem.ikon,
          sira: aktifSistem.sira,
          durum: aktifSistem.durum,
          ozet_metin: aktifSistem.ozet_metin,
          anatomi_gorsel_yolu: aktifSistem.anatomi_gorsel_yolu,
          anatomi_gorsel_genislik: aktifSistem.anatomi_gorsel_genislik,
          anatomi_gorsel_yukseklik: aktifSistem.anatomi_gorsel_yukseklik,
          gorsel_kaynak_atfi: aktifSistem.gorsel_kaynak_atfi,
          ozet_ses_yolu: aktifSistem.ozet_ses_yolu,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        hata(data.hata ?? "Sistem güncellenemedi.");
        return;
      }
      basari("Sistem bilgileri kaydedildi.");
      setAktifSistem(data.sistem);
      await sistemleriCek();
    } catch {
      hata("Sistem güncellenemedi.");
    } finally {
      setKaydediliyor(false);
    }
  }

  async function hizliDurumDegistir(s: KutuphaneSistem) {
    const yeniDurum: KutuphaneSistemDurum = s.durum === "yayinda" ? "taslak" : "yayinda";
    try {
      const res = await fetch(`/admin/api/kutuphane/sistemler/${s.sistem_id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ durum: yeniDurum }),
      });
      const data = await res.json();
      if (!res.ok) {
        hata(data.hata ?? "Durum değiştirilemedi.");
        return;
      }
      basari(yeniDurum === "yayinda" ? `${s.ad} yayına alındı.` : `${s.ad} taslağa alındı.`);
      await sistemleriCek();
      if (aktifSistem?.sistem_id === s.sistem_id) {
        setAktifSistem(data.sistem);
      }
    } catch {
      hata("Durum değiştirilemedi.");
    }
  }

  async function silOnayla() {
    if (!silAdayi) return;
    setSiliniyor(true);
    try {
      const res = await fetch(`/admin/api/kutuphane/sistemler/${silAdayi.sistem_id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        hata(data.hata ?? "Sistem silinemedi.");
        return;
      }
      basari(`${silAdayi.ad} silindi.`);
      setSilAdayi(null);
      await sistemleriCek();
    } catch {
      hata("Sistem silinemedi.");
    } finally {
      setSiliniyor(false);
    }
  }

  const detayVeListeyiYenile = async () => {
    if (!seciliSistemId) return;
    await Promise.all([detayCek(seciliSistemId), sistemleriCek()]);
  };

  return (
    <div className={styles.stack}>
      {/* Üst durum ve aksiyon şeridi */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h2><BookOpen />{BIBLIO_AD} İçerik Yönetimi</h2>
            <p>
              Sistemler, tıklanabilir 2D anatomi noktaları, hastalıklar, tedavi sınıfları ve Mia Türkçe seslendirmeleri.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {miaDurum && (
              <span
                className={`${styles.status} ${miaDurum.yapilandirildi && miaDurum.secili_ses ? styles.statusActive : ""}`}
                title={miaDurum.hata ?? miaDurum.secili_ses?.id}
              >
                <Sparkles size={12} style={{ display: "inline", marginRight: 4 }} />
                {miaDurum.yapilandirildi && miaDurum.secili_ses
                  ? `ElevenLabs: ${miaDurum.secili_ses.ad}`
                  : "ElevenLabs yapılandırılmadı"}
              </span>
            )}
            <Link href={BIBLIO_ROTA} className={styles.button}>
              <ExternalLink size={14} />Kullanıcı Önizlemesi
            </Link>
            <button
              type="button"
              className={`${styles.button} ${styles.primary}`}
              onClick={() => setYeniFormAcik((v) => !v)}
            >
              <Plus size={14} />Yeni Sistem
            </button>
          </div>
        </div>

        {yeniFormAcik && (
          <div className={styles.cardBody} style={{ borderTop: "1px solid var(--tema-cizgi)" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1.5fr 2fr auto", gap: 10, alignItems: "end" }}>
              <label className={styles.field}>
                Sistem Adı *
                <input
                  className={styles.input}
                  value={yeniAd}
                  onChange={(e) => setYeniAd(e.target.value)}
                  placeholder="Örn: Solunum Sistemi"
                />
              </label>
              <label className={styles.field}>
                Alt Başlık
                <input
                  className={styles.input}
                  value={yeniAltBaslik}
                  onChange={(e) => setYeniAltBaslik(e.target.value)}
                  placeholder="Örn: Hava yolları, gaz değişimi ve temel solunum hastalıkları"
                />
              </label>
              <button
                type="button"
                className={`${styles.button} ${styles.primary}`}
                disabled={yeniEkleniyor}
                onClick={() => void yeniSistemOlustur()}
              >
                {yeniEkleniyor ? "Ekleniyor…" : "Oluştur"}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Sistemler şeridi */}
      <section className={styles.card}>
        <div className={styles.cardBody}>
          {yukleniyor ? (
            <p role="status" className={styles.empty}>Sistemler yükleniyor…</p>
          ) : sistemler.length === 0 ? (
            <p className={styles.empty}>
              Henüz kayıtlı sistem yok. <strong>Yeni Sistem</strong> düğmesiyle <em>Solunum Sistemi</em>’ni oluşturarak başlayabilirsiniz.
            </p>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 10 }}>
              {sistemler.map((s) => {
                const secili = s.sistem_id === seciliSistemId;
                return (
                  <div
                    key={s.sistem_id}
                    style={{
                      borderRadius: 12,
                      padding: 12,
                      border: secili ? "1.5px solid var(--tema-vurgu)" : "1px solid var(--tema-cizgi)",
                      background: secili ? "var(--tema-kontrol-hover)" : "transparent",
                      display: "grid",
                      gap: 8,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setSeciliSistemId(s.sistem_id)}
                      style={{
                        textAlign: "left",
                        background: "transparent",
                        border: "none",
                        padding: 0,
                        cursor: "pointer",
                        color: "inherit",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                        <strong style={{ fontSize: 14 }}>{s.ad}</strong>
                        <span className={`${styles.status} ${s.durum === "yayinda" ? styles.statusActive : ""}`}>
                          {s.durum === "yayinda" ? "Yayında" : s.durum === "arsiv" ? "Arşiv" : "Taslak"}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: "var(--tema-ikincil-metin)", marginTop: 4 }}>
                        {s.nokta_sayisi ?? 0} nokta · {s.hastalik_sayisi ?? 0} hastalık · {s.soru_sayisi ?? 0} soru
                      </div>
                    </button>
                    <div style={{ display: "flex", gap: 6, justifyContent: "space-between" }}>
                      <button
                        type="button"
                        className={styles.button}
                        onClick={() => void hizliDurumDegistir(s)}
                      >
                        {s.durum === "yayinda" ? <EyeOff size={13} /> : <Eye size={13} />}
                        {s.durum === "yayinda" ? "Taslağa Al" : "Yayınla"}
                      </button>
                      <button
                        type="button"
                        className={`${styles.button} ${styles.danger}`}
                        aria-label={`${s.ad} sistemini sil`}
                        onClick={() => setSilAdayi(s)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Seçili sistem editörü */}
      {detayYukleniyor && <p role="status" className={styles.empty}>Sistem içeriği yükleniyor…</p>}

      {!detayYukleniyor && aktifSistem && (
        <div className={styles.stack}>
          {/* 4 alt sekme */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }} role="tablist" aria-label="Sistem içerik sekmeleri">
            {([
              { id: "genel", etiket: "1. Genel & Anatomi Görseli", ikon: <BookOpen size={14} /> },
              { id: "noktalar", etiket: `2. Anatomi Noktaları (${noktalar.length})`, ikon: <MapPin size={14} /> },
              { id: "hastaliklar", etiket: `3. Hastalıklar & Tedavi (${hastaliklar.length})`, ikon: <Activity size={14} /> },
              { id: "sorular", etiket: `4. Mini Sorular (${sorular.length})`, ikon: <HelpCircle size={14} /> },
            ] as const).map((sekme) => (
              <button
                key={sekme.id}
                type="button"
                role="tab"
                aria-selected={altSekme === sekme.id}
                className={`${styles.button} ${altSekme === sekme.id ? styles.primary : ""}`}
                onClick={() => setAltSekme(sekme.id)}
              >
                {sekme.ikon}
                {sekme.etiket}
              </button>
            ))}
          </div>

          {altSekme === "genel" && (
            <section className={styles.card}>
              <div className={styles.cardHeader}>
                <h2>{aktifSistem.ad} — Genel Bilgiler &amp; 2D Görsel</h2>
              </div>
              <div className={styles.cardBody} style={{ display: "grid", gap: 14 }}>
                <div style={{ display: "grid", gridTemplateColumns: "2fr 1.5fr 1fr 1fr", gap: 10 }}>
                  <label className={styles.field}>
                    Sistem Adı *
                    <input
                      className={styles.input}
                      value={aktifSistem.ad}
                      onChange={(e) => setAktifSistem({ ...aktifSistem, ad: e.target.value })}
                    />
                  </label>
                  <label className={styles.field}>
                    Kısa Adres (slug) *
                    <input
                      className={styles.input}
                      value={aktifSistem.slug}
                      onChange={(e) => setAktifSistem({ ...aktifSistem, slug: e.target.value })}
                    />
                  </label>
                  <label className={styles.field}>
                    Durum
                    <select
                      className={styles.input}
                      value={aktifSistem.durum}
                      onChange={(e) => setAktifSistem({ ...aktifSistem, durum: e.target.value as KutuphaneSistemDurum })}
                    >
                      <option value="taslak">Taslak</option>
                      <option value="yayinda">Yayında</option>
                      <option value="arsiv">Arşiv</option>
                    </select>
                  </label>
                  <label className={styles.field}>
                    Sıra
                    <input
                      type="number"
                      min={0}
                      className={styles.input}
                      value={aktifSistem.sira}
                      onChange={(e) => setAktifSistem({ ...aktifSistem, sira: Number(e.target.value) })}
                    />
                  </label>
                </div>

                <label className={styles.field}>
                  Alt Başlık
                  <input
                    className={styles.input}
                    value={aktifSistem.alt_baslik}
                    onChange={(e) => setAktifSistem({ ...aktifSistem, alt_baslik: e.target.value })}
                  />
                </label>

                <label className={styles.field}>
                  Sistem Özeti (Ekranda görünür &amp; Mia özet seslendirmesi için kullanılır)
                  <textarea
                    className={styles.input}
                    rows={4}
                    value={aktifSistem.ozet_metin}
                    onChange={(e) => setAktifSistem({ ...aktifSistem, ozet_metin: e.target.value })}
                    placeholder="Sistemin genel görevi, fizyolojisi ve klinik çerçevesi..."
                  />
                </label>

                <SesKontrolu
                  baslik="Sistem Özeti Seslendirmesi (Mia / MP3)"
                  kapsam={`${aktifSistem.slug}-ozet`}
                  dosyaYolu={aktifSistem.ozet_ses_yolu}
                  erisimUrl={aktifSistem.ozet_ses_url}
                  ttsMetin={[aktifSistem.ad, aktifSistem.ozet_metin].filter(Boolean).join(". ")}
                  onDegisti={({ dosyaYolu, erisimUrl }) =>
                    setAktifSistem((onceki) =>
                      onceki ? { ...onceki, ozet_ses_yolu: dosyaYolu, ozet_ses_url: erisimUrl } : onceki
                    )
                  }
                  hata={hata}
                  basari={basari}
                />

                <GorselKontrolu
                  baslik="Ana 2D Anatomi Görseli (Etiketsiz Blausen 3D-Render)"
                  kapsam={`${aktifSistem.slug}-anatomi`}
                  dosyaYolu={aktifSistem.anatomi_gorsel_yolu}
                  erisimUrl={aktifSistem.anatomi_gorsel_url}
                  onDegisti={({ dosyaYolu, erisimUrl, genislik, yukseklik }) =>
                    setAktifSistem((onceki) =>
                      onceki
                        ? {
                            ...onceki,
                            anatomi_gorsel_yolu: dosyaYolu,
                            anatomi_gorsel_url: erisimUrl,
                            anatomi_gorsel_genislik: genislik ?? null,
                            anatomi_gorsel_yukseklik: yukseklik ?? null,
                          }
                        : onceki
                    )
                  }
                  hata={hata}
                  basari={basari}
                />

                <label className={styles.field}>
                  Görsel Kaynak Atfı (Örn: Blausen Medical Gallery, CC BY 3.0)
                  <input
                    className={styles.input}
                    value={aktifSistem.gorsel_kaynak_atfi ?? ""}
                    onChange={(e) => setAktifSistem({ ...aktifSistem, gorsel_kaynak_atfi: e.target.value })}
                    placeholder="Blausen Medical Gallery (CC BY 3.0)"
                  />
                </label>

                <div className={styles.formActions}>
                  <button
                    type="button"
                    className={`${styles.button} ${styles.primary}`}
                    disabled={kaydediliyor}
                    onClick={() => void sistemGenelKaydet()}
                  >
                    <Save size={14} />
                    {kaydediliyor ? "Kaydediliyor…" : "Sistem Bilgilerini Kaydet"}
                  </button>
                </div>
              </div>
            </section>
          )}

          {altSekme === "noktalar" && (
            <NoktaEditoru
              key={aktifSistem.sistem_id}
              sistem={aktifSistem}
              noktalar={noktalar}
              onYenile={detayVeListeyiYenile}
              hata={hata}
              basari={basari}
            />
          )}

          {altSekme === "hastaliklar" && (
            <HastalikEditoru
              key={aktifSistem.sistem_id}
              sistem={aktifSistem}
              hastaliklar={hastaliklar}
              onYenile={detayVeListeyiYenile}
              hata={hata}
              basari={basari}
            />
          )}

          {altSekme === "sorular" && (
            <SoruEditoru
              key={aktifSistem.sistem_id}
              sistem={aktifSistem}
              hastaliklar={hastaliklar}
              sorular={sorular}
              onYenile={detayVeListeyiYenile}
              hata={hata}
              basari={basari}
            />
          )}
        </div>
      )}

      <AlertDialog open={silAdayi !== null} onOpenChange={(acik) => !acik && setSilAdayi(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sistemi kalıcı olarak sil</AlertDialogTitle>
            <AlertDialogDescription>
              <strong>{silAdayi?.ad}</strong> sistemi ve içindeki tüm anatomi noktaları, hastalıklar,
              sorular ve medya kayıtları kalıcı olarak silinecek.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={siliniyor}>Vazgeç</AlertDialogCancel>
            <AlertDialogAction disabled={siliniyor} onClick={() => void silOnayla()}>
              {siliniyor ? "Siliniyor…" : "Sil"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
