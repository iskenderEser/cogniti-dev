"use client";

import Link from "next/link";
import { LogIn } from "lucide-react";
import CognitiLogo from "@/components/marka/CognitiLogo";
import CognitiHakkinda from "@/components/panel/bilgi/CognitiHakkinda";
import CognitiIsSurecleri from "./CognitiIsSurecleri";
import CognitiSunduklari, { type TanitimVideosu } from "./CognitiSunduklari";
import { useTema } from "@/app/providers/TemaProvider";
import GirisAltBilgileri from "@/app/login/_components/GirisAltBilgileri";
import type { KamuSosyalLink } from "@/lib/sosyalLinkler";
import styles from "@/app/login/login.module.css";
import switchStyles from "@/components/tema/tema-secici.module.css";

interface Props {
  tanitimVideolari: readonly TanitimVideosu[];
  bunnyPullZone?: string;
  sosyalLinkler?: KamuSosyalLink[];
}

export default function KarsilamaSayfasi({ tanitimVideolari, bunnyPullZone, sosyalLinkler = [] }: Props) {
  const { tema, temaDegistir } = useTema();
  return (
    <div className={`${styles.page} ${styles.welcomePage}`}>
      <header className={styles.header}>
        <Link className={styles.brand} href="/" aria-label="Cogniti">
          <CognitiLogo width={220} height={73} />
        </Link>
        <nav className={styles.welcomeActions} aria-label="Karşılama gezinmesi">
          <Link className={styles.pricingNav} href="/uyelik-basvurusu">ÜYELİK BAŞVURUSU</Link>
          <Link className={styles.action} href="/login">
            <LogIn size={16} aria-hidden="true" />Giriş
          </Link>
          <Link className={`${styles.action} ${styles.partnerAction}`} href="/partner"><LogIn size={16} aria-hidden="true" />Cogniti İş Partnerliği</Link>
        </nav>
      </header>
      <main>
        <CognitiHakkinda sosyalLinkler={sosyalLinkler} gorunum={
          <div className={styles.appearance}><span>Görünüm</span>
            <div className={`${switchStyles.secici} ${styles.themeSwitch}`}>
              <button type="button" role="switch" aria-label="Mavi ve yeşil görünüm arasında geçiş yap" aria-checked={tema === "mavi"} className={switchStyles[tema]} onClick={() => temaDegistir(tema === "mavi" ? "yesil" : "mavi")}>
                <span className={switchStyles.anahtar} aria-hidden="true"><span className={switchStyles.topuz} /></span>
              </button>
            </div>
          </div>
        } />
      </main>
      <CognitiIsSurecleri />
      <CognitiSunduklari videolar={tanitimVideolari} bunnyPullZone={bunnyPullZone} />
      <GirisAltBilgileri sirket={{
        ad: "MERKÜR ELEKTRONİK TİCARET HİZMETLERİ ANONİM ŞİRKETİ",
        adres: "Adres: QUICK TOWER No:8-10D Ataşehir - İstanbul",
        eposta: "destek@cogniti.net",
      }} />
    </div>
  );
}
