"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, Sparkles, Trash2, Upload, Volume2 } from "lucide-react";
import styles from "../../admin.module.css";

interface GorselKontroluProps {
  baslik: string;
  kapsam: string;
  dosyaYolu: string | null;
  erisimUrl?: string | null;
  onDegisti: (sonuc: {
    dosyaYolu: string | null;
    erisimUrl: string | null;
    genislik?: number | null;
    yukseklik?: number | null;
  }) => void;
  hata: (mesaj: string) => void;
  basari: (mesaj: string) => void;
}

async function gorselOlculeriniOku(dosya: File): Promise<{ genislik: number | null; yukseklik: number | null }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(dosya);
    const img = new Image();
    img.onload = () => {
      const genislik = img.naturalWidth || null;
      const yukseklik = img.naturalHeight || null;
      URL.revokeObjectURL(url);
      resolve({ genislik, yukseklik });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ genislik: null, yukseklik: null });
    };
    img.src = url;
  });
}

export function GorselKontrolu({
  baslik,
  kapsam,
  dosyaYolu,
  erisimUrl,
  onDegisti,
  hata,
  basari,
}: GorselKontroluProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [yukleniyor, setYukleniyor] = useState(false);

  async function dosyaSecildi(dosya: File | null) {
    if (!dosya) return;
    setYukleniyor(true);
    try {
      const olculer = await gorselOlculeriniOku(dosya);
      const fd = new FormData();
      fd.append("dosya", dosya);
      fd.append("kapsam", kapsam);
      if (dosyaYolu) fd.append("eski_dosya_yolu", dosyaYolu);

      const res = await fetch("/admin/api/kutuphane/gorsel", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        hata(data.hata ?? "Görsel yüklenemedi.");
        return;
      }
      onDegisti({
        dosyaYolu: data.dosya_yolu,
        erisimUrl: data.erisim_url,
        genislik: olculer.genislik,
        yukseklik: olculer.yukseklik,
      });
      basari("Görsel yüklendi.");
    } catch {
      hata("Görsel yüklenirken bağlantı hatası oluştu.");
    } finally {
      setYukleniyor(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function kaldir() {
    if (!dosyaYolu) return;
    setYukleniyor(true);
    try {
      await fetch("/admin/api/kutuphane/gorsel", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dosya_yolu: dosyaYolu }),
      });
      onDegisti({ dosyaYolu: null, erisimUrl: null, genislik: null, yukseklik: null });
      basari("Görsel kaldırıldı. Değişikliği kaydetmeyi unutmayın.");
    } catch {
      hata("Görsel kaldırılamadı.");
    } finally {
      setYukleniyor(false);
    }
  }

  return (
    <div
      style={{
        border: "1px solid var(--tema-cizgi)",
        borderRadius: 12,
        padding: 12,
        background: "var(--tema-zemin)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        <strong style={{ fontSize: 13, display: "inline-flex", alignItems: "center", gap: 6 }}>
          <ImagePlus size={15} />
          {baslik}
        </strong>
        <div style={{ display: "flex", gap: 6 }}>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            style={{ display: "none" }}
            onChange={(e) => void dosyaSecildi(e.target.files?.[0] ?? null)}
          />
          <button
            type="button"
            className={styles.button}
            disabled={yukleniyor}
            onClick={() => inputRef.current?.click()}
          >
            {yukleniyor ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
            {dosyaYolu ? "Görseli Değiştir" : "Görsel Yükle"}
          </button>
          {dosyaYolu && (
            <button
              type="button"
              className={`${styles.button} ${styles.danger}`}
              disabled={yukleniyor}
              onClick={() => void kaldir()}
            >
              <Trash2 size={14} />
              Kaldır
            </button>
          )}
        </div>
      </div>
      {erisimUrl ? (
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={erisimUrl}
            alt={baslik}
            style={{
              maxHeight: 140,
              maxWidth: 220,
              objectFit: "contain",
              borderRadius: 8,
              background: "#ffffff",
              border: "1px solid var(--tema-cizgi)",
              padding: 4,
            }}
          />
          <code style={{ fontSize: 11, color: "var(--tema-ikincil-metin)", wordBreak: "break-all" }}>
            {dosyaYolu}
          </code>
        </div>
      ) : (
        <p style={{ margin: 0, fontSize: 12, color: "var(--tema-ikincil-metin)" }}>
          Henüz görsel yüklenmedi (JPG, PNG veya WebP · en fazla 10 MB).
        </p>
      )}
    </div>
  );
}

interface SesKontroluProps {
  baslik: string;
  kapsam: string;
  dosyaYolu: string | null;
  erisimUrl?: string | null;
  ttsMetin: string;
  onDegisti: (sonuc: { dosyaYolu: string | null; erisimUrl: string | null }) => void;
  hata: (mesaj: string) => void;
  basari: (mesaj: string) => void;
}

export function SesKontrolu({
  baslik,
  kapsam,
  dosyaYolu,
  erisimUrl,
  ttsMetin,
  onDegisti,
  hata,
  basari,
}: SesKontroluProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [islem, setIslem] = useState<"yok" | "mia" | "yukle" | "sil">("yok");

  async function miaIleSeslendir() {
    const metin = ttsMetin.trim();
    if (!metin) {
      hata("Mia ile seslendirmek için önce ilgili metin alanını doldurun.");
      return;
    }
    setIslem("mia");
    try {
      const res = await fetch("/admin/api/kutuphane/ses-uret", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          metin,
          kapsam,
          eski_dosya_yolu: dosyaYolu,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        hata(data.hata ?? "Mia seslendirmesi üretilemedi.");
        return;
      }
      onDegisti({ dosyaYolu: data.dosya_yolu, erisimUrl: data.erisim_url });
      basari(`Ses üretildi (${data.ses_adi ?? "Mia"}). Kaydet düğmesine basarak kayda işleyin.`);
    } catch {
      hata("ElevenLabs seslendirme isteğinde bağlantı hatası oluştu.");
    } finally {
      setIslem("yok");
    }
  }

  async function mp3Yukle(dosya: File | null) {
    if (!dosya) return;
    setIslem("yukle");
    try {
      const fd = new FormData();
      fd.append("dosya", dosya);
      fd.append("kapsam", kapsam);
      if (dosyaYolu) fd.append("eski_dosya_yolu", dosyaYolu);

      const res = await fetch("/admin/api/kutuphane/ses", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        hata(data.hata ?? "MP3 dosyası yüklenemedi.");
        return;
      }
      onDegisti({ dosyaYolu: data.dosya_yolu, erisimUrl: data.erisim_url });
      basari("MP3 ses dosyası yüklendi. Kaydet düğmesine basarak kayda işleyin.");
    } catch {
      hata("MP3 yüklenirken bağlantı hatası oluştu.");
    } finally {
      setIslem("yok");
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function kaldir() {
    if (!dosyaYolu) return;
    setIslem("sil");
    try {
      await fetch("/admin/api/kutuphane/ses", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dosya_yolu: dosyaYolu }),
      });
      onDegisti({ dosyaYolu: null, erisimUrl: null });
      basari("Ses kaydı kaldırıldı. Değişikliği kaydetmeyi unutmayın.");
    } catch {
      hata("Ses kaydı kaldırılamadı.");
    } finally {
      setIslem("yok");
    }
  }

  const mesgul = islem !== "yok";

  return (
    <div
      style={{
        border: "1px solid var(--tema-cizgi)",
        borderRadius: 12,
        padding: 12,
        background: "var(--tema-zemin)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        <strong style={{ fontSize: 13, display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Volume2 size={15} />
          {baslik}
        </strong>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button
            type="button"
            className={`${styles.button} ${styles.primary}`}
            disabled={mesgul || !ttsMetin.trim()}
            onClick={() => void miaIleSeslendir()}
          >
            {islem === "mia" ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            {islem === "mia" ? "Mia seslendiriyor…" : "Mia ile Seslendir"}
          </button>
          <input
            ref={inputRef}
            type="file"
            accept="audio/mpeg,.mp3"
            style={{ display: "none" }}
            onChange={(e) => void mp3Yukle(e.target.files?.[0] ?? null)}
          />
          <button
            type="button"
            className={styles.button}
            disabled={mesgul}
            onClick={() => inputRef.current?.click()}
          >
            {islem === "yukle" ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
            MP3 Yükle
          </button>
          {dosyaYolu && (
            <button
              type="button"
              className={`${styles.button} ${styles.danger}`}
              disabled={mesgul}
              onClick={() => void kaldir()}
            >
              <Trash2 size={14} />
              Kaldır
            </button>
          )}
        </div>
      </div>

      {erisimUrl ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <audio controls preload="none" src={erisimUrl} style={{ width: "100%", height: 36 }} />
          <code style={{ fontSize: 11, color: "var(--tema-ikincil-metin)", wordBreak: "break-all" }}>
            {dosyaYolu}
          </code>
        </div>
      ) : (
        <p style={{ margin: 0, fontSize: 12, color: "var(--tema-ikincil-metin)" }}>
          Henüz ses kaydı yok. Metni yazıp <strong>Mia ile Seslendir</strong>’e tıklayabilir veya hazır MP3 yükleyebilirsiniz.
        </p>
      )}
    </div>
  );
}
