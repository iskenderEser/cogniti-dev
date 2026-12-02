"use client";

import { useState } from "react";
import { Activity, Plus, Save, Trash2 } from "lucide-react";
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
import {
  slugOlustur,
  type KutuphaneHastalik,
  type KutuphaneHastalikDurum,
  type KutuphaneSistem,
  type KutuphaneTedaviSecenegi,
} from "@/lib/kutuphane/tipler";
import styles from "../../admin.module.css";
import { GorselKontrolu, SesKontrolu } from "./MedyaAraclari";

interface Props {
  sistem: KutuphaneSistem;
  hastaliklar: KutuphaneHastalik[];
  onYenile: () => Promise<void>;
  hata: (mesaj: string) => void;
  basari: (mesaj: string) => void;
}

interface HastalikForm {
  hastalik_id: string | null;
  ad: string;
  slug: string;
  kisa_tanim: string;
  sira: number;
  durum: KutuphaneHastalikDurum;
  fizyopatolojiMetin: string;
  belirtiMetin: string;
  tedaviler: KutuphaneTedaviSecenegi[];
  notOrtakMetin: string;
  notEczaneMetin: string;
  notSahaMetin: string;
  mekanizma_gorsel_yolu: string | null;
  mekanizma_gorsel_url: string | null;
  mekanizma_kaynak_atfi: string;
  hastalik_ses_yolu: string | null;
  hastalik_ses_url: string | null;
  tedavi_ses_yolu: string | null;
  tedavi_ses_url: string | null;
}

function satirlaraBol(metin: string): string[] {
  return metin
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function bosForm(sira: number): HastalikForm {
  return {
    hastalik_id: null,
    ad: "",
    slug: "",
    kisa_tanim: "",
    sira,
    durum: "taslak",
    fizyopatolojiMetin: "",
    belirtiMetin: "",
    tedaviler: [{ ad: "", rol_etiketi: "", aciklama: "" }],
    notOrtakMetin: "",
    notEczaneMetin: "",
    notSahaMetin: "",
    mekanizma_gorsel_yolu: null,
    mekanizma_gorsel_url: null,
    mekanizma_kaynak_atfi: "",
    hastalik_ses_yolu: null,
    hastalik_ses_url: null,
    tedavi_ses_yolu: null,
    tedavi_ses_url: null,
  };
}

function hastaliktanForma(h: KutuphaneHastalik): HastalikForm {
  return {
    hastalik_id: h.hastalik_id,
    ad: h.ad,
    slug: h.slug,
    kisa_tanim: h.kisa_tanim,
    sira: h.sira,
    durum: h.durum,
    fizyopatolojiMetin: (h.fizyopatoloji_maddeleri ?? []).join("\n"),
    belirtiMetin: (h.belirti_maddeleri ?? []).join("\n"),
    tedaviler: (h.tedavi_secenekleri ?? []).length > 0
      ? h.tedavi_secenekleri.map((t) => ({ ...t }))
      : [{ ad: "", rol_etiketi: "", aciklama: "" }],
    notOrtakMetin: (h.pratik_notlar?.ortak ?? []).join("\n"),
    notEczaneMetin: (h.pratik_notlar?.eczane ?? []).join("\n"),
    notSahaMetin: (h.pratik_notlar?.saha ?? []).join("\n"),
    mekanizma_gorsel_yolu: h.mekanizma_gorsel_yolu,
    mekanizma_gorsel_url: h.mekanizma_gorsel_url ?? null,
    mekanizma_kaynak_atfi: h.mekanizma_kaynak_atfi ?? "",
    hastalik_ses_yolu: h.hastalik_ses_yolu,
    hastalik_ses_url: h.hastalik_ses_url ?? null,
    tedavi_ses_yolu: h.tedavi_ses_yolu,
    tedavi_ses_url: h.tedavi_ses_url ?? null,
  };
}

export default function HastalikEditoru({ sistem, hastaliklar, onYenile, hata, basari }: Props) {
  const [form, setForm] = useState<HastalikForm>(() =>
    hastaliklar[0] ? hastaliktanForma(hastaliklar[0]) : bosForm(hastaliklar.length + 1)
  );
  const [kaydediliyor, setKaydediliyor] = useState(false);
  const [silAdayi, setSilAdayi] = useState<KutuphaneHastalik | null>(null);
  const [siliniyor, setSiliniyor] = useState(false);

  const fizyoMaddeleri = satirlaraBol(form.fizyopatolojiMetin);
  const belirtiMaddeleri = satirlaraBol(form.belirtiMetin);
  const hastalikTtsMetni = [
    form.ad,
    form.kisa_tanim,
    fizyoMaddeleri.length > 0 ? `Temel Fizyopatoloji: ${fizyoMaddeleri.join(" ")}` : "",
    belirtiMaddeleri.length > 0 ? `Başlıca Belirtiler: ${belirtiMaddeleri.join(". ")}.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const tedaviTtsMetni = form.tedaviler
    .filter((t) => t.ad.trim())
    .map((t) => [t.ad.trim(), t.rol_etiketi.trim(), t.aciklama.trim()].filter(Boolean).join(": "))
    .join(". ");

  async function kaydet() {
    if (!form.ad.trim()) {
      hata("Hastalık adı zorunludur.");
      return;
    }
    setKaydediliyor(true);
    try {
      const guncelleme = Boolean(form.hastalik_id);
      const res = await fetch("/admin/api/kutuphane/hastaliklar", {
        method: guncelleme ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(guncelleme ? { hastalik_id: form.hastalik_id } : { sistem_id: sistem.sistem_id }),
          ad: form.ad,
          slug: form.slug || slugOlustur(form.ad),
          kisa_tanim: form.kisa_tanim,
          sira: form.sira,
          durum: form.durum,
          fizyopatoloji_maddeleri: satirlaraBol(form.fizyopatolojiMetin),
          belirti_maddeleri: satirlaraBol(form.belirtiMetin),
          tedavi_secenekleri: form.tedaviler.filter((t) => t.ad.trim().length > 0),
          pratik_notlar: {
            ortak: satirlaraBol(form.notOrtakMetin),
            eczane: satirlaraBol(form.notEczaneMetin),
            saha: satirlaraBol(form.notSahaMetin),
          },
          mekanizma_gorsel_yolu: form.mekanizma_gorsel_yolu,
          mekanizma_kaynak_atfi: form.mekanizma_kaynak_atfi || null,
          hastalik_ses_yolu: form.hastalik_ses_yolu,
          tedavi_ses_yolu: form.tedavi_ses_yolu,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        hata(data.hata ?? "Hastalık kaydedilemedi.");
        return;
      }
      basari(data.mesaj ?? "Hastalık kaydedildi.");
      if (data.hastalik) setForm(hastaliktanForma(data.hastalik));
      await onYenile();
    } catch {
      hata("Hastalık kaydedilemedi.");
    } finally {
      setKaydediliyor(false);
    }
  }

  async function silOnayla() {
    if (!silAdayi) return;
    setSiliniyor(true);
    try {
      const res = await fetch("/admin/api/kutuphane/hastaliklar", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hastalik_id: silAdayi.hastalik_id }),
      });
      const data = await res.json();
      if (!res.ok) {
        hata(data.hata ?? "Hastalık silinemedi.");
        return;
      }
      basari("Hastalık silindi.");
      if (form.hastalik_id === silAdayi.hastalik_id) setForm(bosForm(hastaliklar.length));
      setSilAdayi(null);
      await onYenile();
    } catch {
      hata("Hastalık silinemedi.");
    } finally {
      setSiliniyor(false);
    }
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(240px, 300px) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
      {/* Sol: Hastalık listesi */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2><Activity />Hastalıklar ({hastaliklar.length})</h2>
          <button
            type="button"
            className={`${styles.button} ${styles.primary}`}
            onClick={() => setForm(bosForm(hastaliklar.length + 1))}
          >
            <Plus size={14} />Yeni
          </button>
        </div>
        <div className={styles.cardBody} style={{ display: "grid", gap: 8 }}>
          {hastaliklar.length === 0 ? (
            <p style={{ fontSize: 12, color: "var(--tema-ikincil-metin)", margin: 0 }}>
              Henüz hastalık eklenmedi.
            </p>
          ) : (
            hastaliklar.map((h) => {
              const secili = form.hastalik_id === h.hastalik_id;
              return (
                <div
                  key={h.hastalik_id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    padding: "8px 10px",
                    borderRadius: 10,
                    border: secili ? "1.5px solid var(--tema-vurgu)" : "1px solid var(--tema-cizgi)",
                    background: secili ? "var(--tema-kontrol-hover)" : "transparent",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setForm(hastaliktanForma(h))}
                    style={{
                      flex: 1,
                      textAlign: "left",
                      background: "transparent",
                      border: "none",
                      cursor: "pointer",
                      color: "inherit",
                    }}
                  >
                    <strong style={{ fontSize: 13 }}>{h.ad}</strong>
                    <div style={{ fontSize: 11, color: "var(--tema-ikincil-metin)" }}>
                      {h.durum === "yayinda" ? "Yayında" : "Taslak"} · {(h.tedavi_secenekleri ?? []).length} tedavi
                    </div>
                  </button>
                  <button
                    type="button"
                    className={`${styles.button} ${styles.danger}`}
                    aria-label={`${h.ad} hastalığını sil`}
                    onClick={() => setSilAdayi(h)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Sağ: Hastalık & Tedavi editörü */}
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2>{form.hastalik_id ? `${form.ad || "Hastalığı"} Düzenle` : "Yeni Hastalık"}</h2>
          <span className={`${styles.status} ${form.durum === "yayinda" ? styles.statusActive : ""}`}>
            {form.durum === "yayinda" ? "Yayında" : "Taslak"}
          </span>
        </div>
        <div className={styles.cardBody} style={{ display: "grid", gap: 14 }}>
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1.5fr 1fr 1fr", gap: 8 }}>
            <label className={styles.field}>
              Hastalık Adı *
              <input
                className={styles.input}
                value={form.ad}
                onChange={(e) => {
                  const ad = e.target.value;
                  setForm((onceki) => ({
                    ...onceki,
                    ad,
                    slug: onceki.hastalik_id ? onceki.slug : slugOlustur(ad),
                  }));
                }}
                placeholder="Örn: Astım"
              />
            </label>
            <label className={styles.field}>
              Kısa Adres (slug)
              <input
                className={styles.input}
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder="astim"
              />
            </label>
            <label className={styles.field}>
              Durum
              <select
                className={styles.input}
                value={form.durum}
                onChange={(e) => setForm({ ...form, durum: e.target.value as KutuphaneHastalikDurum })}
              >
                <option value="taslak">Taslak</option>
                <option value="yayinda">Yayında</option>
              </select>
            </label>
            <label className={styles.field}>
              Sıra
              <input
                type="number"
                min={0}
                className={styles.input}
                value={form.sira}
                onChange={(e) => setForm({ ...form, sira: Number(e.target.value) })}
              />
            </label>
          </div>

          <label className={styles.field}>
            Kısa Tanım
            <textarea
              className={styles.input}
              rows={2}
              value={form.kisa_tanim}
              onChange={(e) => setForm({ ...form, kisa_tanim: e.target.value })}
              placeholder="Hastalığın sade ve klinik özeti..."
            />
          </label>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <label className={styles.field}>
              Fizyopatoloji Maddeleri (her satır 1 madde)
              <textarea
                className={styles.input}
                rows={4}
                value={form.fizyopatolojiMetin}
                onChange={(e) => setForm({ ...form, fizyopatolojiMetin: e.target.value })}
              />
            </label>
            <label className={styles.field}>
              Temel Belirtiler (her satır 1 madde)
              <textarea
                className={styles.input}
                rows={4}
                value={form.belirtiMetin}
                onChange={(e) => setForm({ ...form, belirtiMetin: e.target.value })}
              />
            </label>
          </div>

          {/* Marka bağımsız tedavi seçenekleri */}
          <div style={{ border: "1px solid var(--tema-cizgi)", borderRadius: 12, padding: 12, display: "grid", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <strong style={{ fontSize: 13 }}>Temel Tedavi Seçenekleri (Marka Bağımsız İlaç Sınıfları)</strong>
              <button
                type="button"
                className={styles.button}
                onClick={() =>
                  setForm({
                    ...form,
                    tedaviler: [...form.tedaviler, { ad: "", rol_etiketi: "", aciklama: "" }],
                  })
                }
              >
                <Plus size={14} />Tedavi Sınıfı Ekle
              </button>
            </div>
            {form.tedaviler.map((t, i) => (
              <div
                key={i}
                style={{
                  display: "grid",
                  gridTemplateColumns: "1.4fr 1fr 2fr auto",
                  gap: 8,
                  alignItems: "center",
                }}
              >
                <input
                  className={styles.input}
                  value={t.ad}
                  placeholder="İlaç sınıfı (Örn: İnhale Kortikosteroidler)"
                  onChange={(e) => {
                    const liste = [...form.tedaviler];
                    liste[i] = { ...liste[i], ad: e.target.value };
                    setForm({ ...form, tedaviler: liste });
                  }}
                />
                <input
                  className={styles.input}
                  value={t.rol_etiketi}
                  placeholder="Rol (Örn: Kontrol Edici)"
                  onChange={(e) => {
                    const liste = [...form.tedaviler];
                    liste[i] = { ...liste[i], rol_etiketi: e.target.value };
                    setForm({ ...form, tedaviler: liste });
                  }}
                />
                <input
                  className={styles.input}
                  value={t.aciklama}
                  placeholder="Kısa etki mekanizması ve kullanım notu"
                  onChange={(e) => {
                    const liste = [...form.tedaviler];
                    liste[i] = { ...liste[i], aciklama: e.target.value };
                    setForm({ ...form, tedaviler: liste });
                  }}
                />
                <button
                  type="button"
                  className={`${styles.button} ${styles.danger}`}
                  aria-label="Tedavi satırını kaldır"
                  onClick={() => {
                    const liste = form.tedaviler.filter((_, idx) => idx !== i);
                    setForm({
                      ...form,
                      tedaviler: liste.length > 0 ? liste : [{ ad: "", rol_etiketi: "", aciklama: "" }],
                    });
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          {/* Rol pratik notları */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 10 }}>
            <label className={styles.field}>
              Pratik Notlar · Ortak (satır başı 1 not)
              <textarea
                className={styles.input}
                rows={3}
                value={form.notOrtakMetin}
                onChange={(e) => setForm({ ...form, notOrtakMetin: e.target.value })}
              />
            </label>
            <label className={styles.field}>
              Pratik Notlar · Eczane (Eczacı / Teknisyen)
              <textarea
                className={styles.input}
                rows={3}
                value={form.notEczaneMetin}
                onChange={(e) => setForm({ ...form, notEczaneMetin: e.target.value })}
              />
            </label>
            <label className={styles.field}>
              Pratik Notlar · UTT / Saha
              <textarea
                className={styles.input}
                rows={3}
                value={form.notSahaMetin}
                onChange={(e) => setForm({ ...form, notSahaMetin: e.target.value })}
              />
            </label>
          </div>

          {/* Mekanizma görseli + kaynak atfı */}
          <div style={{ display: "grid", gap: 8 }}>
            <GorselKontrolu
              baslik="Hastalık / Mekanizma Görseli (isteğe bağlı)"
              kapsam={`${sistem.slug}-hastalik`}
              dosyaYolu={form.mekanizma_gorsel_yolu}
              erisimUrl={form.mekanizma_gorsel_url}
              onDegisti={({ dosyaYolu, erisimUrl }) =>
                setForm((onceki) => ({
                  ...onceki,
                  mekanizma_gorsel_yolu: dosyaYolu,
                  mekanizma_gorsel_url: erisimUrl,
                }))
              }
              hata={hata}
              basari={basari}
            />
            <label className={styles.field}>
              Mekanizma Görseli Kaynak Atfı (Örn: Blausen Medical Gallery, CC BY 3.0)
              <input
                className={styles.input}
                value={form.mekanizma_kaynak_atfi}
                onChange={(e) => setForm({ ...form, mekanizma_kaynak_atfi: e.target.value })}
              />
            </label>
          </div>

          {/* Seslendirmeler */}
          <div style={{ display: "grid", gap: 10 }}>
            <SesKontrolu
              baslik="Hastalık Anlatımı Seslendirmesi (Mia / MP3)"
              kapsam={`${sistem.slug}-hastalik-ses`}
              dosyaYolu={form.hastalik_ses_yolu}
              erisimUrl={form.hastalik_ses_url}
              ttsMetin={hastalikTtsMetni}
              onDegisti={({ dosyaYolu, erisimUrl }) =>
                setForm((onceki) => ({
                  ...onceki,
                  hastalik_ses_yolu: dosyaYolu,
                  hastalik_ses_url: erisimUrl,
                }))
              }
              hata={hata}
              basari={basari}
            />
            <SesKontrolu
              baslik="Tedavi Seçenekleri Seslendirmesi (Mia / MP3)"
              kapsam={`${sistem.slug}-tedavi-ses`}
              dosyaYolu={form.tedavi_ses_yolu}
              erisimUrl={form.tedavi_ses_url}
              ttsMetin={tedaviTtsMetni}
              onDegisti={({ dosyaYolu, erisimUrl }) =>
                setForm((onceki) => ({
                  ...onceki,
                  tedavi_ses_yolu: dosyaYolu,
                  tedavi_ses_url: erisimUrl,
                }))
              }
              hata={hata}
              basari={basari}
            />
          </div>

          <div className={styles.formActions}>
            <button
              type="button"
              className={`${styles.button} ${styles.primary}`}
              disabled={kaydediliyor}
              onClick={() => void kaydet()}
            >
              <Save size={14} />
              {kaydediliyor ? "Kaydediliyor…" : form.hastalik_id ? "Hastalığı Güncelle" : "Hastalığı Kaydet"}
            </button>
          </div>
        </div>
      </section>

      <AlertDialog open={silAdayi !== null} onOpenChange={(acik) => !acik && setSilAdayi(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hastalığı sil</AlertDialogTitle>
            <AlertDialogDescription>
              <strong>{silAdayi?.ad}</strong> kaydı ve bağlı görsel/ses dosyaları kalıcı olarak silinecek.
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
