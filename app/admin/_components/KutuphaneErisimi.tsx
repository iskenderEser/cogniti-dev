"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpen, Power } from "lucide-react";
import { BIBLIO_AD, BIBLIO_ALT_BASLIK } from "@/lib/kutuphane/marka";
import styles from "../admin.module.css";
import local from "./cclub-yonetimi.module.css";

interface Props {
  acik: boolean;
  onToggle: () => Promise<void>;
}

export default function KutuphaneErisimi({ acik, onToggle }: Props) {
  const [bekliyor, setBekliyor] = useState(false);
  const [hata, setHata] = useState("");
  const kilit = useRef(false);
  const canli = useRef(true);
  useEffect(() => {
    canli.current = true;
    return () => {
      canli.current = false;
    };
  }, []);

  async function degistir() {
    if (kilit.current) return;
    kilit.current = true;
    setBekliyor(true);
    setHata("");
    try {
      await onToggle();
    } catch {
      if (canli.current) setHata(`${BIBLIO_AD} durumu güncellenemedi. Tekrar deneyin.`);
    } finally {
      kilit.current = false;
      if (canli.current) setBekliyor(false);
    }
  }

  return (
    <section className={styles.card} aria-labelledby="admin-kutuphane-erisim-baslik">
      <div className={styles.cardHeader}>
        <h2 id="admin-kutuphane-erisim-baslik">
          <BookOpen />
          {BIBLIO_AD} — {BIBLIO_ALT_BASLIK}
        </h2>
        <span className={`${styles.status} ${acik ? styles.statusActive : ""}`}>
          {acik ? "Açık" : "Kapalı"}
        </span>
      </div>
      <div className={styles.cardBody}>
        <div className={local.row}>
          <p className={local.description}>
            Vücut sistemleri, temel hastalıklar ve temel tedavi seçenekleri başvuru kütüphanesi.
            Açıkken bu firmanın iç rolleri ve aktif bağlı E-Club üyeleri (eczacı ve eczane
            teknisyenleri) üst gezinme çubuğundaki {BIBLIO_AD} kulakçığını görür.
          </p>
          <button
            type="button"
            className={`${styles.button} ${!acik ? styles.primary : ""}`}
            disabled={bekliyor}
            onClick={() => void degistir()}
          >
            <Power />
            {bekliyor ? "Güncelleniyor…" : acik ? "Modülü kapat" : "Modülü aç"}
          </button>
        </div>
        <p className={`${styles.notice} ${local.note}`}>
          Eczanem müşterileri hiçbir koşulda {BIBLIO_AD} modülüne erişemez. Bu erişim yalnız
          Cogniti yöneticisi tarafından değiştirilebilir.
        </p>
        {hata && (
          <p className={`${styles.notice} ${local.note} ${local.error}`} role="alert">
            {hata}
          </p>
        )}
      </div>
    </section>
  );
}
