"use client";

import { useState } from "react";
import { HelpCircle, Plus, Save, Trash2 } from "lucide-react";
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
import type { KutuphaneHastalik, KutuphaneSistem, KutuphaneSoru } from "@/lib/kutuphane/tipler";
import styles from "../../admin.module.css";

interface Props {
  sistem: KutuphaneSistem;
  hastaliklar: KutuphaneHastalik[];
  sorular: KutuphaneSoru[];
  onYenile: () => Promise<void>;
  hata: (mesaj: string) => void;
  basari: (mesaj: string) => void;
}

interface SoruForm {
  soru_id: string | null;
  hastalik_id: string;
  soru_metni: string;
  secenekler: string[];
  dogru_index: number;
  aciklama: string;
  sira: number;
}

function bosSoruForm(sira: number): SoruForm {
  return {
    soru_id: null,
    hastalik_id: "",
    soru_metni: "",
    secenekler: ["", "", "", ""],
    dogru_index: 0,
    aciklama: "",
    sira,
  };
}

function sorudanForma(s: KutuphaneSoru): SoruForm {
  const secenekler = Array.isArray(s.secenekler) && s.secenekler.length >= 2
    ? [...s.secenekler]
    : ["", "", "", ""];
  return {
    soru_id: s.soru_id,
    hastalik_id: s.hastalik_id ?? "",
    soru_metni: s.soru_metni,
    secenekler,
    dogru_index: s.dogru_index,
    aciklama: s.aciklama,
    sira: s.sira,
  };
}

export default function SoruEditoru({ sistem, hastaliklar, sorular, onYenile, hata, basari }: Props) {
  const [form, setForm] = useState<SoruForm>(() =>
    sorular[0] ? sorudanForma(sorular[0]) : bosSoruForm(sorular.length + 1)
  );
  const [kaydediliyor, setKaydediliyor] = useState(false);
  const [silAdayi, setSilAdayi] = useState<KutuphaneSoru | null>(null);
  const [siliniyor, setSiliniyor] = useState(false);

  async function kaydet() {
    const doluSecenekler = form.secenekler.map((s) => s.trim()).filter(Boolean);
    if (!form.soru_metni.trim()) {
      hata("Soru metni zorunludur.");
      return;
    }
    if (doluSecenekler.length < 2) {
      hata("En az 2 seçenek doldurulmalıdır.");
      return;
    }
    if (form.dogru_index < 0 || form.dogru_index >= doluSecenekler.length) {
      hata("Doğru seçenek işaretini kontrol edin.");
      return;
    }

    setKaydediliyor(true);
    try {
      const guncelleme = Boolean(form.soru_id);
      const res = await fetch("/admin/api/kutuphane/sorular", {
        method: guncelleme ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(guncelleme ? { soru_id: form.soru_id } : { sistem_id: sistem.sistem_id }),
          hastalik_id: form.hastalik_id || null,
          soru_metni: form.soru_metni,
          secenekler: doluSecenekler,
          dogru_index: form.dogru_index,
          aciklama: form.aciklama,
          sira: form.sira,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        hata(data.hata ?? "Soru kaydedilemedi.");
        return;
      }
      basari(data.mesaj ?? "Soru kaydedildi.");
      if (data.soru) setForm(sorudanForma(data.soru));
      await onYenile();
    } catch {
      hata("Soru kaydedilemedi.");
    } finally {
      setKaydediliyor(false);
    }
  }

  async function silOnayla() {
    if (!silAdayi) return;
    setSiliniyor(true);
    try {
      const res = await fetch("/admin/api/kutuphane/sorular", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ soru_id: silAdayi.soru_id }),
      });
      const data = await res.json();
      if (!res.ok) {
        hata(data.hata ?? "Soru silinemedi.");
        return;
      }
      basari("Soru silindi.");
      if (form.soru_id === silAdayi.soru_id) setForm(bosSoruForm(sorular.length));
      setSilAdayi(null);
      await onYenile();
    } catch {
      hata("Soru silinemedi.");
    } finally {
      setSiliniyor(false);
    }
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16, alignItems: "start" }}>
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2><HelpCircle />Mini Pekiştirme Soruları ({sorular.length})</h2>
          <button
            type="button"
            className={`${styles.button} ${styles.primary}`}
            onClick={() => setForm(bosSoruForm(sorular.length + 1))}
          >
            <Plus size={14} />Yeni Soru
          </button>
        </div>
        <div className={styles.cardBody} style={{ display: "grid", gap: 8 }}>
          {sorular.length === 0 ? (
            <p style={{ fontSize: 12, color: "var(--tema-ikincil-metin)", margin: 0 }}>
              Henüz pekiştirme sorusu eklenmedi.
            </p>
          ) : (
            sorular.map((s, idx) => {
              const secili = form.soru_id === s.soru_id;
              return (
                <div
                  key={s.soru_id}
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
                    onClick={() => setForm(sorudanForma(s))}
                    style={{
                      flex: 1,
                      textAlign: "left",
                      background: "transparent",
                      border: "none",
                      cursor: "pointer",
                      color: "inherit",
                      fontSize: 13,
                    }}
                  >
                    <strong>{idx + 1}.</strong> {s.soru_metni}
                  </button>
                  <button
                    type="button"
                    className={`${styles.button} ${styles.danger}`}
                    aria-label="Soruyu sil"
                    onClick={() => setSilAdayi(s)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>

      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2>{form.soru_id ? "Soruyu Düzenle" : "Yeni Soru"}</h2>
        </div>
        <div className={styles.cardBody} style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 8 }}>
            <label className={styles.field}>
              İlgili Hastalık (isteğe bağlı)
              <select
                className={styles.input}
                value={form.hastalik_id}
                onChange={(e) => setForm({ ...form, hastalik_id: e.target.value })}
              >
                <option value="">Genel Sistem Sorusu</option>
                {hastaliklar.map((h) => (
                  <option key={h.hastalik_id} value={h.hastalik_id}>
                    {h.ad}
                  </option>
                ))}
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
            Soru Metni *
            <textarea
              className={styles.input}
              rows={3}
              value={form.soru_metni}
              onChange={(e) => setForm({ ...form, soru_metni: e.target.value })}
              placeholder="Örn: İnhale kortikosteroid kullanımı sonrası hastaya hangi pratik uyarı verilmelidir?"
            />
          </label>

          <div style={{ display: "grid", gap: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 600 }}>Seçenekler (Doğru seçeneği işaretleyin)</span>
            {form.secenekler.map((secenek, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input
                  type="radio"
                  name="biblio-dogru-secenek"
                  checked={form.dogru_index === i}
                  onChange={() => setForm({ ...form, dogru_index: i })}
                  aria-label={`Seçenek ${i + 1} doğru`}
                />
                <input
                  className={styles.input}
                  value={secenek}
                  onChange={(e) => {
                    const yeni = [...form.secenekler];
                    yeni[i] = e.target.value;
                    setForm({ ...form, secenekler: yeni });
                  }}
                  placeholder={`Seçenek ${String.fromCharCode(65 + i)}`}
                />
              </div>
            ))}
          </div>

          <label className={styles.field}>
            Doğru Cevap Açıklaması
            <textarea
              className={styles.input}
              rows={3}
              value={form.aciklama}
              onChange={(e) => setForm({ ...form, aciklama: e.target.value })}
              placeholder="Cevap sonrası gösterilecek kısa klinik açıklama..."
            />
          </label>

          <div className={styles.formActions}>
            <button
              type="button"
              className={`${styles.button} ${styles.primary}`}
              disabled={kaydediliyor}
              onClick={() => void kaydet()}
            >
              <Save size={14} />
              {kaydediliyor ? "Kaydediliyor…" : form.soru_id ? "Soruyu Güncelle" : "Soruyu Kaydet"}
            </button>
          </div>
        </div>
      </section>

      <AlertDialog open={silAdayi !== null} onOpenChange={(acik) => !acik && setSilAdayi(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Soruyu sil</AlertDialogTitle>
            <AlertDialogDescription>
              Seçili pekiştirme sorusu kalıcı olarak silinecek.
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
