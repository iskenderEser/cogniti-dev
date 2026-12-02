// app/admin/_types.ts

export interface YeniFirmaBilgileri {
  firma_adi: string;
  adres: string;
  vergi_dairesi: string;
  il_id: number | null;
  ilce_id: number | null;
  vergi_dairesi_kodu: string;
  vergi_numarasi: string;
  sorumlu_ad_soyad: string;
  sorumlu_telefon: string;
  sorumlu_eposta: string;
  logo_url: string;
}

export interface Firma {
  firma_admin_aktif?: boolean;
  firma_id: string;
  firma_adi: string;
  hbstore_aktif: boolean;
  aktif: boolean;
  cc_aktif: boolean;
  eclub_aktif: boolean;
  eczanem_aktif: boolean;
  kutuphane_aktif?: boolean;
  logo_url?: string | null;
  ogrenme_platformu_aktif?: boolean;
  son_export_at: string | null;
  created_at: string;
  // T-2: GET /admin/api/firmalar hesaplayıp ekler (eksik tanımı kullaniciEksikMi);
  // firma kartındaki "⚠ N eksik bilgili" rozeti bunu okur.
  eksik_sayisi?: number;
}

export interface Kullanici {
  kullanici_id: string;
  ad: string;
  soyad: string;
  eposta: string;
  // Kolon sonradan eklendi — eski kayıtlar null olabilir; eksik tanımına girer.
  telefon: string | null;
  rol: string;
  aktif_mi: boolean;
  davet_bekliyor?: boolean;
  yetki_kullanici_yonetim: boolean;
  yetki_aktif_pasif: boolean;
  takim_id?: string | null;
  bolge_id?: string | null;
  takim_adi?: string;
  bolge_adi?: string;
}

export interface OnizlemeSatir {
  index: number;
  ad: string;
  soyad: string;
  rol: string;
  eposta: string;
  telefon: string;
  takim_adi: string;
  bolge_adi: string;
  // K-A6: "eksik" = kimlik çekirdeği tam, takım/bölge çözülemedi — YÜKLENİR.
  durum: "hazir" | "eksik" | "hatali";
  // Upsert: satır mevcut kayda eşleşirse "guncelle" (degisen alan listesiyle)
  // ya da "degisiklik-yok"; eşleşmezse "yeni". Hatalı satırda boş kalır.
  islem?: "yeni" | "guncelle" | "degisiklik-yok";
  degisen?: string[];
  hata_mesaji?: string;
  uyari_mesaji?: string;
}

// K-A8: önizleme yanıtındaki kurulum planı — bu yüklemeyle oluşturulacak
// takım/bölgeler (özet şeridinde gösterilir; kaydette gerçekten açılır).
export interface OnizlemeKurulum {
  yeniTakimlar: string[];
  yeniBolgeler: { bolge_adi: string; takim_adi: string }[];
}

export interface TakimBlok {
  id: number;
  takim_adi: string;
  bolgeler: string[];
}

export interface Bolge {
  bolge_id: string;
  bolge_adi: string;
}

export interface Takim {
  takim_id: string;
  takim_adi: string;
  bolgeler: Bolge[];
}

export interface Urun {
  sorumlu_pm_id?: string | null;
  urun_id: string;
  urun_adi: string;
  takim_id: string;
}

export interface Teknik {
  teknik_id: string;
  teknik_adi: string;
}

export type GirisSecimi = "tekil" | "toplu";

// Sistem Ayarları (sistem_ayarlari tablosu — admin ekranı)
export interface SistemAyari {
  anahtar: string;
  deger: number | number[];
  aciklama: string | null;
  updated_at: string;
}
