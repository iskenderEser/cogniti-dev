"use client";

import { useState, type MouseEvent } from "react";
import { MapPin, Plus, Save, Trash2 } from "lucide-react";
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
import type {
  KutuphaneAnatomiNoktasi,
  KutuphaneEtiketTarafi,
  KutuphaneSistem,
} from "@/lib/kutuphane/tipler";
import styles from "../../admin.module.css";
import { GorselKontrolu, SesKontrolu } from "./MedyaAraclari";

interface Props {
  sistem: KutuphaneSistem;
  noktalar: KutuphaneAnatomiNoktasi[];
  onYenile: () => Promise<void>;
  hata: (mesaj: string) => void;
  basari: (mesaj: string) => void;
}

interface NoktaForm {
  nokta_id: string | null;
  etiket: string;
  alt_etiket: string;
  x_orani: number;
  y_orani: number;
  etiket_tarafi: KutuphaneEtiketTarafi;
  aciklama: string;
  ses_yolu: string | null;
  ses_url: string | null;
  yakin_plan_gorsel_yolu: string | null;
  yakin_plan_gorsel_url: string | null;
  sira: number;
}

function bosForm(sira: number): NoktaForm {
  return {
    nokta_id: null,
    etiket: "",
    alt_etiket: "",
    x_orani: 50,
    y_orani: 50,
    etiket_tarafi: "sag",
    aciklama: "",
    ses_yolu: null,
    ses_url: null,
    yakin_plan_gorsel_yolu: null,
    yakin_plan_gorsel_url: null,
    sira,
  };
}

function noktadanForma(n: KutuphaneAnatomiNoktasi): NoktaForm {
  return {
    nokta_id: n.nokta_id,
    etiket: n.etiket,
    alt_etiket: n.alt_etiket,
    x_orani: Number(n.x_orani),
    y_orani: Number(n.y_orani),
    etiket_tarafi: n.etiket_tarafi,
    aciklama: n.aciklama,
    ses_yolu: n.ses_yolu,
    ses_url: n.ses_url ?? null,
    yakin_plan_gorsel_yolu: n.yakin_plan_gorsel_yolu,
    yakin_plan_gorsel_url: n.yakin_plan_gorsel_url ?? null,
    sira: n.sira,
  };
}

export default function NoktaEditoru({ sistem, noktalar, onYenile, hata, basari }: Props) {
  const [form, setForm] = useState<NoktaForm>(() =>
    noktalar[0] ? noktadanForma(noktalar[0]) : bosForm(noktalar.length + 1)
  );
  const [kaydediliyor, setKaydediliyor] = useState(false);
  const [silAdayi, setSilAdayi] = useState<KutuphaneAnatomiNoktasi | null>(null);
  const [siliniyor, setSiliniyor] = useState(false);

  function gorseleTiklandi(e: MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 10000) / 100));
    const y = Math.max(0, Math.min(100, Math.round(((e.clientY - rect.top) / rect.height) * 10000) / 100));
    setForm((onceki) => ({
      ...onceki,
      x_orani: x,
      y_orani: y,
      etiket_tarafi: x < 50 ? "sol" : "sag",
    }));
  }

  async function kaydet() {
    if (!form.etiket.trim()) {
      hata("Nokta etiketi zorunludur.");
      return;
    }
    setKaydediliyor(true);
    try {
      const guncelleme = Boolean(form.nokta_id);
      const res = await fetch("/admin/api/kutuphane/noktalar", {
        method: guncelleme ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(guncelleme ? { nokta_id: form.nokta_id } : { sistem_id: sistem.sistem_id }),
          etiket: form.etiket,
          alt_etiket: form.alt_etiket,
          x_orani: form.x_orani,
          y_orani: form.y_orani,
          etiket_tarafi: form.etiket_tarafi,
          aciklama: form.aciklama,
          ses_yolu: form.ses_yolu,
          yakin_plan_gorsel_yolu: form.yakin_plan_gorsel_yolu,
          sira: form.sira,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        hata(data.hata ?? "Anatomi noktası kaydedilemedi.");
        return;
      }
      basari(data.mesaj ?? "Anatomi noktası kaydedildi.");
      if (data.nokta) setForm(noktadanForma(data.nokta));
      await onYenile();
    } catch {
      hata("Anatomi noktası kaydedilemedi.");
    } finally {
      setKaydediliyor(false);
    }
  }

  async function silOnayla() {
    if (!silAdayi) return;
    setSiliniyor(true);
    try {
      const res = await fetch("/admin/api/kutuphane/noktalar", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nokta_id: silAdayi.nokta_id }),
      });
      const data = await res.json();
      if (!res.ok) {
        hata(data.hata ?? "Nokta silinemedi.");
        return;
      }
      basari("Anatomi noktası silindi.");
      if (form.nokta_id === silAdayi.nokta_id) {
        setForm(bosForm(noktalar.length));
      }
      setSilAdayi(null);
      await onYenile();
    } catch {
      hata("Nokta silinemedi.");
    } finally {
      setSiliniyor(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16, alignItems: "start" }}>
        {/* Sol: Görsel üstü tıklamalı konumlandırma */}
        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <div>
              <h2><MapPin />2D Görsel Konumlandırma</h2>
              <p>Görselin üstüne tıklayın; seçili noktanın X / Y yüzdesi otomatik güncellenir.</p>
            </div>
            <button
              type="button"
              className={`${styles.button} ${styles.primary}`}
              onClick={() => setForm(bosForm(noktalar.length + 1))}
            >
              <Plus size={14} />Yeni Nokta
            </button>
          </div>
          <div className={styles.cardBody}>
            {sistem.anatomi_gorsel_url ? (
              <div
                onClick={gorseleTiklandi}
                role="button"
                tabIndex={0}
                aria-label="Anatomi görseli üzerinde konum seç"
                style={{
                  position: "relative",
                  background: "#ffffff",
                  border: "1px solid var(--tema-cizgi)",
                  borderRadius: 12,
                  overflow: "hidden",
                  cursor: "crosshair",
                  userSelect: "none",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={sistem.anatomi_gorsel_url}
                  alt={sistem.ad}
                  draggable={false}
                  style={{ display: "block", width: "100%", height: "auto" }}
                />

                {noktalar.map((n, idx) => {
                  const secili = form.nokta_id === n.nokta_id;
                  const x = secili ? form.x_orani : Number(n.x_orani);
                  const y = secili ? form.y_orani : Number(n.y_orani);
                  return (
                    <button
                      key={n.nokta_id}
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setForm(noktadanForma(n));
                      }}
                      title={`${idx + 1}. ${n.etiket}`}
                      style={{
                        position: "absolute",
                        left: `${x}%`,
                        top: `${y}%`,
                        transform: "translate(-50%, -50%)",
                        width: secili ? 28 : 24,
                        height: secili ? 28 : 24,
                        borderRadius: "999px",
                        border: "2px solid #ffffff",
                        background: secili ? "var(--tema-vurgu)" : "#0f172a",
                        color: "#ffffff",
                        fontSize: 11,
                        fontWeight: 800,
                        cursor: "pointer",
                        boxShadow: "0 2px 8px rgba(0,0,0,0.25)",
                      }}
                    >
                      {idx + 1}
                    </button>
                  );
                })}

                {!form.nokta_id && (
                  <span
                    style={{
                      position: "absolute",
                      left: `${form.x_orani}%`,
                      top: `${form.y_orani}%`,
                      transform: "translate(-50%, -50%)",
                      width: 28,
                      height: 28,
                      borderRadius: "999px",
                      border: "2px dashed #ffffff",
                      background: "var(--tema-vurgu)",
                      color: "#ffffff",
                      fontSize: 12,
                      fontWeight: 800,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      pointerEvents: "none",
                      boxShadow: "0 2px 10px rgba(0,0,0,0.3)",
                    }}
                  >
                    +
                  </span>
                )}
              </div>
            ) : (
              <p className={styles.notice}>
                Önce <strong>Genel &amp; Görsel</strong> sekmesinden sistemin 2D anatomi görselini yükleyin.
              </p>
            )}

            {/* Nokta listesi */}
            <div style={{ display: "grid", gap: 6, marginTop: 12 }}>
              {noktalar.length === 0 ? (
                <p style={{ fontSize: 12, color: "var(--tema-ikincil-metin)", margin: 0 }}>
                  Henüz anatomi noktası eklenmedi.
                </p>
              ) : (
                noktalar.map((n, idx) => {
                  const secili = form.nokta_id === n.nokta_id;
                  return (
                    <div
                      key={n.nokta_id}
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
                        onClick={() => setForm(noktadanForma(n))}
                        style={{
                          flex: 1,
                          textAlign: "left",
                          background: "transparent",
                          border: "none",
                          cursor: "pointer",
                          color: "inherit",
                        }}
                      >
                        <strong style={{ fontSize: 13 }}>{idx + 1}. {n.etiket}</strong>
                        <div style={{ fontSize: 11, color: "var(--tema-ikincil-metin)" }}>
                          X: %{Number(n.x_orani).toFixed(1)} · Y: %{Number(n.y_orani).toFixed(1)} · {n.etiket_tarafi === "sol" ? "Sol" : "Sağ"}
                          {n.ses_yolu ? " · Ses hazır" : ""}
                        </div>
                      </button>
                      <button
                        type="button"
                        className={`${styles.button} ${styles.danger}`}
                        aria-label={`${n.etiket} noktasını sil`}
                        onClick={() => setSilAdayi(n)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>

        {/* Sağ: Seçili / Yeni nokta formu */}
        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <h2>{form.nokta_id ? "Noktayı Düzenle" : "Yeni Anatomi Noktası"}</h2>
          </div>
          <div className={styles.cardBody} style={{ display: "grid", gap: 12 }}>
            <label className={styles.field}>
              Türkçe Etiket *
              <input
                className={styles.input}
                value={form.etiket}
                onChange={(e) => setForm({ ...form, etiket: e.target.value })}
                placeholder="Örn: Bronşlar ve Bronşiyoller"
              />
            </label>

            <label className={styles.field}>
              Alt Etiket (isteğe bağlı)
              <input
                className={styles.input}
                value={form.alt_etiket}
                onChange={(e) => setForm({ ...form, alt_etiket: e.target.value })}
                placeholder="Örn: İletici ve solunumsal hava yolları"
              />
            </label>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
              <label className={styles.field}>
                X (%)
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  className={styles.input}
                  value={form.x_orani}
                  onChange={(e) => setForm({ ...form, x_orani: Number(e.target.value) })}
                />
              </label>
              <label className={styles.field}>
                Y (%)
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  className={styles.input}
                  value={form.y_orani}
                  onChange={(e) => setForm({ ...form, y_orani: Number(e.target.value) })}
                />
              </label>
              <label className={styles.field}>
                Etiket Tarafı
                <select
                  className={styles.input}
                  value={form.etiket_tarafi}
                  onChange={(e) => setForm({ ...form, etiket_tarafi: e.target.value as KutuphaneEtiketTarafi })}
                >
                  <option value="sol">Sol</option>
                  <option value="sag">Sağ</option>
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
              Açıklama (Ekranda görünür &amp; Mia bu metni seslendirir)
              <textarea
                className={styles.input}
                rows={4}
                value={form.aciklama}
                onChange={(e) => setForm({ ...form, aciklama: e.target.value })}
                placeholder="Yapının görevi ve klinik önemi..."
              />
            </label>

            <SesKontrolu
              baslik="Nokta Seslendirmesi (Mia / MP3)"
              kapsam={`${sistem.slug}-nokta`}
              dosyaYolu={form.ses_yolu}
              erisimUrl={form.ses_url}
              ttsMetin={[form.etiket, form.aciklama].filter(Boolean).join(". ")}
              onDegisti={({ dosyaYolu, erisimUrl }) =>
                setForm((onceki) => ({ ...onceki, ses_yolu: dosyaYolu, ses_url: erisimUrl }))
              }
              hata={hata}
              basari={basari}
            />

            <GorselKontrolu
              baslik="Yakın Plan Görseli (isteğe bağlı)"
              kapsam={`${sistem.slug}-yakin`}
              dosyaYolu={form.yakin_plan_gorsel_yolu}
              erisimUrl={form.yakin_plan_gorsel_url}
              onDegisti={({ dosyaYolu, erisimUrl }) =>
                setForm((onceki) => ({
                  ...onceki,
                  yakin_plan_gorsel_yolu: dosyaYolu,
                  yakin_plan_gorsel_url: erisimUrl,
                }))
              }
              hata={hata}
              basari={basari}
            />

            <div className={styles.formActions}>
              <button
                type="button"
                className={`${styles.button} ${styles.primary}`}
                disabled={kaydediliyor}
                onClick={() => void kaydet()}
              >
                <Save size={14} />
                {kaydediliyor ? "Kaydediliyor…" : form.nokta_id ? "Noktayı Güncelle" : "Noktayı Kaydet"}
              </button>
            </div>
          </div>
        </section>
      </div>

      <AlertDialog open={silAdayi !== null} onOpenChange={(acik) => !acik && setSilAdayi(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Anatomi noktasını sil</AlertDialogTitle>
            <AlertDialogDescription>
              <strong>{silAdayi?.etiket}</strong> noktası ve bağlı ses/görsel kaydı kalıcı olarak silinecek.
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
