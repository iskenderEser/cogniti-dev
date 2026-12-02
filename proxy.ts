import { firmaAdminBaslangicYolu, firmaAdminErisiminiDogrula, firmaAdminIstegiIzinliMi } from "@/lib/admin/firmaAdminErisimi";
import { panelBaslangici } from "@/lib/panel/baslangic";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { FIRMA_ADMIN_ROLU, ADMIN_ROLLER, ECLUB_TUKETICI_ROLLERI, MUSTERI_ROLU, TUKETICI_ROLLER, URETICI_ROLLER, YAYINDAKI_VIDEO_GORENLER, YONETICI_ROLLER } from "@/lib/utils/roller";
import { rolCozucu } from "@/lib/utils/rolCozucu";
import { eclubFirmaRotasiKapsami } from "@/lib/eclub/firmaGezinme";
import { eclubKisiErisimi } from "@/lib/eclub/kisiErisim";
import { ECZANEM_KAPALI_MESAJI, eczanemRolErisimi } from "@/lib/eczanem/erisim";
import { kutuphaneErisimiDogrula } from "@/lib/kutuphane/erisim";
import { BIBLIO_AD, BIBLIO_ROTA } from "@/lib/kutuphane/marka";

export async function proxy(request: NextRequest) {
  // Agora iş partnerlerinin açık tanıtım/kayıt sayfaları; alt panel yolları bu muafiyete dahil değildir.
  if (request.nextUrl.pathname === "/partner" || request.nextUrl.pathname === "/partner/basvuru" || request.nextUrl.pathname === "/partner/sifre-olustur") return NextResponse.next({ request });
  // Bu yolların partner kimliği kendi sunucu kapısında doğrulanır; iç kullanıcı oturumuna bağlanmaz.
  if (["/partner/profil", "/partner/egitimler", "/partner/egitimler/yeni", "/partner/hak-edisleri", "/partner/raporlar", "/partner/fiyatlar", "/partner/planlama-araci"].includes(request.nextUrl.pathname) && ["GET", "HEAD"].includes(request.method)) return NextResponse.next({ request });
  if (["/partner/api/giris", "/partner/api/cikis"].includes(request.nextUrl.pathname) && request.method === "POST") return NextResponse.next({ request });
  if (request.nextUrl.pathname === "/partner/api/fiyatlar" && request.method === "GET") return NextResponse.next({ request });
  // Profil ve logo yollarında ayrı partner oturumu endpoint içinde zorunludur.
  if (request.nextUrl.pathname === "/partner/api/profil" && ["GET", "POST"].includes(request.method)) return NextResponse.next({ request });
  if (request.nextUrl.pathname === "/partner/api/logo" && request.method === "GET") return NextResponse.next({ request });
  if (request.nextUrl.pathname === "/partner/api/egitimler" && ["GET", "POST", "DELETE"].includes(request.method)) return NextResponse.next({ request });
  // Medya uçları partner üyeliğini ve eğitim sahipliğini kendi sunucu kapısında doğrular.
  if (request.nextUrl.pathname === "/partner/api/medya/video" && ["GET", "POST", "PUT"].includes(request.method)) return NextResponse.next({ request });
  if (request.nextUrl.pathname === "/partner/api/medya/podcast" && ["GET", "POST", "PATCH", "PUT"].includes(request.method)) return NextResponse.next({ request });
  // BOLIS harici sınav katılım sayfaları ve API'si kendi erişim kodu/oturum kontrolünü yapar.
  if (/^\/bolis-sinav\/[a-zA-Z0-9_-]{6,32}$/.test(request.nextUrl.pathname) && ["GET", "HEAD"].includes(request.method)) return NextResponse.next({ request });
  if (/^\/api\/bolis-sinav\/[a-zA-Z0-9_-]{6,32}$/.test(request.nextUrl.pathname) && ["GET", "POST"].includes(request.method)) return NextResponse.next({ request });
  // Deneme uyarısı kişisel veri veya eğitim içeriği içermez; partner çerezi bu yola gönderilmez.
  if (request.nextUrl.pathname === "/agora/kogniti-deneme-yayini.wav" && ["GET", "HEAD"].includes(request.method)) return NextResponse.next({ request });
  // Koruma önizlemesi ve ses akışı kendi partner oturumunu her istekte doğrular.
  if (/^\/partner\/api\/koruma\/[a-f0-9-]{36}$/i.test(request.nextUrl.pathname) && request.method === "GET") return NextResponse.next({ request });
  if (request.nextUrl.pathname === "/partner/api/yayinla" && request.method === "POST") return NextResponse.next({ request });
  // Yalnız üyelik kaydı POST isteği açık; endpoint origin/girdi/DB kapılarını denetler.
  if (request.nextUrl.pathname === "/partner/api/kayit" && request.method === "POST") return NextResponse.next({ request });
  if (request.nextUrl.pathname === "/partner/api/sifre-olustur" && ["GET", "POST"].includes(request.method)) return NextResponse.next({ request });
  // Bu endpoint kendi CRON_SECRET kontrolünü yapar; kullanıcı oturumu gerekmez.
  if (request.nextUrl.pathname === "/api/cron/firmastore-cek-eposta") return NextResponse.next({ request });
  // Daily başlangıç testi dahil HMAC kontrolü route içinde; oturum/DB çağrısı gerekmez.
  if (request.nextUrl.pathname === "/api/viva/daily-webhook") return NextResponse.next({ request });
  if (["/marka/cogniti-blue.svg", "/marka/cogniti-green.svg"].includes(request.nextUrl.pathname)) return NextResponse.next({ request });
  // Karşılama adresleri herkese açıktır; oturuma göre panel içeriğine dönüşmez.
  if (["/", "/welcome", "/uyelik-basvurusu", "/kurumsal-uyelik"].includes(request.nextUrl.pathname)) return NextResponse.next({ request });
  if (request.nextUrl.pathname === "/uyelik-basvurusu/api" && request.method === "POST") return NextResponse.next({ request });
  if (request.nextUrl.pathname === "/api/auth/sifre-degisti-bildir" && request.method === "POST") return NextResponse.next({ request });
  // Kendi oturumunu doğrular; pasif firma, firma_admin ve tüm kimlik düzlemleri için açık kalır.
  if (request.nextUrl.pathname === "/api/auth/kimlik" && request.method === "GET") return NextResponse.next({ request });
  if (request.nextUrl.pathname === "/kurumsal-uyelik/api/rol-donusumleri" && request.method === "GET") return NextResponse.next({ request });
  if (request.nextUrl.pathname === "/kurumsal-uyelik/api/basvuru" && ["GET", "PUT", "POST"].includes(request.method)) return NextResponse.next({ request });
  if (request.nextUrl.pathname === "/kurumsal-uyelik/api/basvuru/belge" && ["GET", "POST", "DELETE"].includes(request.method)) return NextResponse.next({ request });
  if (request.nextUrl.pathname === "/kurumsal-urun-listesi-sablonu.xlsx" && ["GET", "HEAD"].includes(request.method)) return NextResponse.next({ request });
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();
  const { pathname } = request.nextUrl;
  // Kullanıcı paneli ve karşılama ayrı adreslerdir; /ana-sayfa asla rewrite edilmez.
  if (pathname === "/ana-sayfa") {
    if (!user) {
      const loginUrl = new URL("/login", request.url);
      if (request.nextUrl.search) {
        loginUrl.searchParams.set("donus", `${pathname}${request.nextUrl.search}`);
      }
      const girisResponse = NextResponse.redirect(loginUrl);
      supabaseResponse.cookies.getAll().forEach((cookie) => girisResponse.cookies.set(cookie));
      girisResponse.headers.set("Cache-Control", "private, no-store");
      return girisResponse;
    }
    supabaseResponse.headers.set("Cache-Control", "private, no-store");
  }

  // Yalnız bir yetki/modül dönüşü gerektiğinde rolü çöz; normal istek yoluna sorgu ekleme.
  const panelBaslangicinaDon = async (istemci: SupabaseClient, bilinenRol?: string) => {
    if (!user) return NextResponse.redirect(new URL("/login", request.url));
    const rol = bilinenRol ?? await rolCozucu(istemci, user.id);
    return NextResponse.redirect(new URL(panelBaslangici(rol).yol, request.url));
  };
  const eclubFirmaRotasi = pathname.match(/^\/eclub\/firma\/([^/]+)\/(yayinlar|yayin-tamamlama-performansi|hediye-ceki-talebi|hediye-ceki-takibi|performans|hediye-cekleri|cek-talepleri)(?:\/|$)/);
  if ((user?.app_metadata.eclub_davet_bekliyor === true || user?.app_metadata.eczanem_davet_bekliyor === true) && ![
    "/login", "/sifre-olustur", "/sifre-olustur/api", "/sifre-yenile", "/davet-bekliyor",
  ].includes(pathname)) {
    if (pathname.startsWith("/api/") || pathname.includes("/api/")) {
      return NextResponse.json({ hata: "Önce üyelik davetinizden şifrenizi oluşturun." }, { status: 403 });
    }
    return NextResponse.redirect(new URL("/davet-bekliyor", request.url));
  }

  // İç kullanıcı kimliği yetkili kaynaktan okunur. Firma admini diğer rol
  // sayfalarına veya merkezi admin API'lerine bu sınırdan geçemez.
  if (user && !["/login", "/sifre-olustur", "/sifre-olustur/api", "/sifre-yenile"].includes(pathname)) {
    const kontrolDb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
    const { data: kimlik, error: kimlikHatasi } = await kontrolDb.from("kullanicilar").select("rol,firma_id,aktif_mi").eq("kullanici_id", user.id).maybeSingle();
    if (kimlikHatasi) return NextResponse.json({ error: "Firma durumu doğrulanamadı." }, { status: 503 });
    if (kimlik?.rol?.toLowerCase() === FIRMA_ADMIN_ROLU) {
      const apiYolu = pathname.startsWith("/api/") || pathname.includes("/api/") || pathname.endsWith("/api");
      const erisim = await firmaAdminErisiminiDogrula(kontrolDb, kimlik);
      if (!erisim.ok) {
        if (apiYolu) return NextResponse.json({ hata: erisim.hata }, { status: erisim.status });
        return NextResponse.redirect(new URL("/login", request.url));
      }
      if (!firmaAdminIstegiIzinliMi(pathname, request.method, request.nextUrl.searchParams, erisim.firma.firma_id)) {
        if (apiYolu || !["GET", "HEAD"].includes(request.method)) return NextResponse.json({ hata: "Bu alana erişim yetkiniz bulunmuyor." }, { status: 403 });
        return NextResponse.redirect(new URL(firmaAdminBaslangicYolu(erisim.firma.firma_id), request.url));
      }
      supabaseResponse.headers.set("Cache-Control", "private, no-store");
      return supabaseResponse;
    }
    // Mevcut diğer iç rollerin firma-pasif kontrolü korunur.
    if (!pathname.startsWith("/admin") && kimlik?.firma_id && kimlik.rol !== "admin") {
      const { data: firma, error: firmaHatasi } = await kontrolDb.from("firmalar").select("aktif").eq("firma_id",kimlik.firma_id).maybeSingle();
      if (firmaHatasi || !firma) return NextResponse.json({ error: "Firma durumu doğrulanamadı." }, { status: 503 });
      if (firma.aktif === false) {
        if (pathname.startsWith("/api/") || pathname.includes("/api/") || pathname.endsWith("/api")) return NextResponse.json({ error: "Firmanızın sisteme erişimi kapalıdır. Lütfen Cogniti ile iletişime geçin." }, { status: 403 });
        return NextResponse.redirect(new URL("/login", request.url));
      }
    }
  }

  let eclubKisiErisimPromise: ReturnType<typeof eclubKisiErisimi> | null = null;
  const eclubKisiErisimOku = (istemci: SupabaseClient) => {
    if (!user) throw new Error("E-Club kişi erişimi için oturum gerekir.");
    if (!eclubKisiErisimPromise) eclubKisiErisimPromise = eclubKisiErisimi(istemci, user.id);
    return eclubKisiErisimPromise;
  };

  // --- Admin API bekçisi ---------------------------------------------------
  // /admin/api/* (giris hariç) yalnızca rolü admin olan kullanıcıya açıktır.
  // Yetki, kullanıcının değiştirebildiği user_metadata'dan DEĞİL, yetkili
  // kaynak olan kullanicilar tablosundan (service_role) doğrulanır.
  // İleride firma admini eklenince firma_id de buradan çekilip /firmalar/[firma_id]
  // yoluyla karşılaştırılabilir.
  if (
    pathname.startsWith("/admin/api/") &&
    !pathname.startsWith("/admin/api/giris")
  ) {
    if (!user) {
      return NextResponse.json(
        { error: "Oturum açmanız gerekiyor." },
        { status: 401 }
      );
    }

    const adminSupabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
    const { data: kullanici } = await adminSupabase
      .from("kullanicilar")
      .select("rol")
      .eq("kullanici_id", user.id)
      .single();

    const rol = (kullanici?.rol ?? "").toLowerCase();
    if (!ADMIN_ROLLER.includes(rol)) {
      return NextResponse.json(
        { error: "Bu işlem için yetkiniz bulunmuyor." },
        { status: 403 }
      );
    }

    return supabaseResponse; // admin → geç
  }
  // -------------------------------------------------------------------------

  // --- Kullanıcı yönetimi bekçisi ------------------------------------------
  // /kullanicilar/* (sayfa + API) yalnızca admin'e açıktır. Bu ekran kullanıcı
  // ROLÜNÜ değiştirebildiği için korumasız kalması yetki yükseltmesi demektir:
  // 29.07.2026'da ne bekçisi ne de uç-içi kontrolü olduğu görüldü — giriş yapan
  // herhangi bir kullanıcı kendi rolünü admin yapabiliyordu.
  if (pathname.startsWith("/kullanicilar")) {
    const kApiYolu = pathname.includes("/api/") || pathname.endsWith("/api");

    if (!user) {
      if (kApiYolu) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 });
      return NextResponse.redirect(new URL("/login", request.url));
    }

    const kSupabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
    const kRol = await rolCozucu(kSupabase, user.id);

    if (!ADMIN_ROLLER.includes(kRol)) {
      if (kApiYolu) return NextResponse.json({ error: "Bu sayfaya erişim yetkiniz yok." }, { status: 403 });
      return panelBaslangicinaDon(kSupabase, kRol);
    }
  }
  // -------------------------------------------------------------------------

  // --- Challenge Club firma bekçisi ----------------------------------------
  // /challenge-club/* ve /c-club-ligi/* (sayfa + API) yalnızca firması CC açık
  // (firmalar.cc_aktif = true) olan kullanıcıya açıktır. Admin bu işi
  // FirmaSidebar toggle'ı ile firma bazında kapatır; kapalı firmada o firmanın
  // hiçbir kullanıcısı (BM, TM, üretici, yönetici...) CC'yi göremez/erişemez.
  //
  // Tek noktadan kontrol: 8 CC API'sine ve 3 CC sayfasına ayrı ayrı dokunmak
  // yerine engel burada uygulanır. Sorgu YALNIZCA CC yollarında çalışır
  // (diğer isteklerde firma sorgusu yapılmaz — dar kapsam).
  if (
    pathname.startsWith("/challenge-club") ||
    pathname.startsWith("/c-club-ligi")
  ) {
    const ccApiYolu = pathname.includes("/api/") || pathname.endsWith("/api");

    if (!user) {
      // Oturum yoksa: API → 401, sayfa → login'e
      if (ccApiYolu) {
        return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 });
      }
      return NextResponse.redirect(new URL("/login", request.url));
    }

    const ccSupabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
    const { data: ccKullanici } = await ccSupabase
      .from("kullanicilar")
      .select("firma_id")
      .eq("kullanici_id", user.id)
      .single();

    if (ccKullanici?.firma_id) {
      const { data: ccFirma } = await ccSupabase
        .from("firmalar")
        .select("cc_aktif")
        .eq("firma_id", ccKullanici.firma_id)
        .single();

      if (ccFirma && ccFirma.cc_aktif === false) {
        // Firma CC kapalı: API → 403 JSON, sayfa → ana-sayfa
        if (ccApiYolu) {
          return NextResponse.json(
            { error: "Challenge Club firmanız için kapalıdır." },
            { status: 403 }
          );
        }
        return panelBaslangicinaDon(ccSupabase);
      }
    }
    // cc_aktif = true veya firma yok → geç (akış aşağıda sürer)
  }
  // -------------------------------------------------------------------------

  // --- Yayın kataloğu bekçisi ----------------------------------------------
  // Eğitim yayınları sayfası ile ortak katalog API'sine yalnız katalog rolleri erişir.
  if (pathname.startsWith("/egitim-yayinlari") || pathname.startsWith("/yayin-katalogu/api")) {
    const yvApiYolu = pathname.startsWith("/yayin-katalogu/api");

    if (!user) {
      if (yvApiYolu) return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 });
      return NextResponse.redirect(new URL("/login", request.url));
    }

    const yvSupabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
    const yvRol = await rolCozucu(yvSupabase, user.id);

    if (!YAYINDAKI_VIDEO_GORENLER.includes(yvRol) && (yvApiYolu || !TUKETICI_ROLLER.includes(yvRol))) {
      if (yvApiYolu) return NextResponse.json({ error: "Bu sayfaya erişim yetkiniz yok." }, { status: 403 });
      return panelBaslangicinaDon(yvSupabase, yvRol);
    }
    if (!yvApiYolu && URETICI_ROLLER.includes(yvRol)) {
      return NextResponse.redirect(new URL("/tum-yayinlar", request.url));
    }
  }
  // -------------------------------------------------------------------------

  // --- Üretici yayın katalogları bekçisi -----------------------------------
  if (pathname.startsWith("/sizin-yayinlariniz") || pathname.startsWith("/tum-yayinlar")) {
    if (!user) return NextResponse.redirect(new URL("/login", request.url));

    const katalogSupabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
    const katalogRol = await rolCozucu(katalogSupabase, user.id);
    if (!URETICI_ROLLER.includes(katalogRol)) {
      return panelBaslangicinaDon(katalogSupabase, katalogRol);
    }
  }
  // -------------------------------------------------------------------------

  // --- FirmaStore firma bekçisi -----------------------------------------------
  // /store/* (sayfa + API) yalnızca firması FirmaStore açık (firmalar.hbstore_aktif
  // = true) olan kullanıcıya açıktır. Admin bu işi FirmaSidebar toggle'ı ile
  // firma bazında kapatır; kapalı firmada o firmanın hiçbir kullanıcısı
  // (sipariş veren UTT/KD_UTT/BM, sipariş izleyen TM/GM/yönetici...) store'a
  // erişemez.
  //
  // Tek noktadan kontrol: store API'lerine ve sayfalarına ayrı ayrı guard
  // koymak yerine engel burada uygulanır (CC bekçisiyle aynı desen). Sorgu
  // YALNIZCA /store yollarında çalışır — diğer isteklerde firma sorgusu yapılmaz.
  if (pathname.startsWith("/store")) {
    const storeApiYolu = pathname.includes("/api/") || pathname.endsWith("/api");

    if (!user) {
      if (storeApiYolu) {
        return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 });
      }
      return NextResponse.redirect(new URL("/login", request.url));
    }

    const storeSupabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
    const { data: storeKullanici } = await storeSupabase
      .from("kullanicilar")
      .select("firma_id")
      .eq("kullanici_id", user.id)
      .single();

    if (storeKullanici?.firma_id) {
      const { data: storeFirma } = await storeSupabase
        .from("firmalar")
        .select("hbstore_aktif")
        .eq("firma_id", storeKullanici.firma_id)
        .single();

      if (storeFirma && storeFirma.hbstore_aktif === false) {
        if (storeApiYolu) {
          return NextResponse.json(
            { error: "FirmaStore firmanız için kapalıdır." },
            { status: 403 }
          );
        }
        return panelBaslangicinaDon(storeSupabase);
      }
    }
    // hbstore_aktif = true veya firma yok → geç
  }
  // -------------------------------------------------------------------------

  // --- E-Club firma bekçisi ------------------------------------------------
  // /eclub/* (sayfa + API) yalnızca firması E-Club açık (firmalar.eclub_aktif
  // = true) olan kullanıcıya açıktır. Admin bu işi FirmaSidebar toggle'ı ile
  // firma bazında kapatır; kapalı firmada o firmanın kullanıcıları (UTT/KD_UTT)
  // E-Club liste yönetimine erişemez.
  //
  // NOT: /admin/eclub bu bekçinin KAPSAMINDA DEĞİLDİR (o /admin/api bekçisiyle
  // ve sayfa auth guard'ıyla korunur, firma bağımsızdır). Burada yalnızca
  // /eclub yolları kontrol edilir. Sorgu YALNIZCA /eclub yollarında çalışır.
  if (pathname.startsWith("/eclub") || pathname.startsWith("/e-club-ligi")) {
    const eclubApiYolu = pathname.includes("/api/") || pathname.endsWith("/api");

    if (!user) {
      if (eclubApiYolu) {
        return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 });
      }
      return NextResponse.redirect(new URL("/login", request.url));
    }

    const eclubSupabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
    const { data: eclubKullanici, error: eclubKullaniciError } = await eclubSupabase
      .from("kullanicilar")
      .select("firma_id")
      .eq("kullanici_id", user.id)
      .maybeSingle();

    if (eclubKullaniciError) {
      if (eclubApiYolu) return NextResponse.json({ error: "E-Club erişimi doğrulanamadı." }, { status: 500 });
      return NextResponse.redirect(new URL("/profil", request.url));
    }

    if (eclubKullanici?.firma_id) {
      const { data: eclubFirma } = await eclubSupabase
        .from("firmalar")
        .select("eclub_aktif")
        .eq("firma_id", eclubKullanici.firma_id)
        .single();

      if (eclubFirma && eclubFirma.eclub_aktif === false) {
        if (eclubApiYolu) {
          return NextResponse.json(
            { error: "E-Club firmanız için kapalıdır." },
            { status: 403 }
          );
        }
        return panelBaslangicinaDon(eclubSupabase);
      }
    } else {
      try {
        const kisiErisim = await eclubKisiErisimOku(eclubSupabase);
        if (!kisiErisim.kisi || !kisiErisim.eclub_aktif
          || (eclubFirmaRotasi !== null && eclubFirmaRotasiKapsami(kisiErisim.firmalar, eclubFirmaRotasi[1]).length === 0)) {
          if (eclubApiYolu) {
            return NextResponse.json({ error: "E-Club bağlı olduğunuz firmalar için kapalıdır." }, { status: 403 });
          }
          return NextResponse.redirect(new URL("/profil", request.url));
        }
      } catch {
        if (eclubApiYolu) return NextResponse.json({ error: "E-Club erişimi doğrulanamadı." }, { status: 500 });
        return NextResponse.redirect(new URL("/profil", request.url));
      }
    }
    // İç kullanıcı firma kapısı veya dış müşteri çok-firmalı kapısı açık → geç.
  }
  // -------------------------------------------------------------------------

  // --- Eczanem bekçisi (beşinci) --------------------------------------------
  // Önce rol, ardından rolün ilişki zincirindeki firmalar doğrulanır. UTT kendi
  // firmasından; eczacı aktif eczane→firma; müşteri aktif üyelik→eczane→firma
  // zincirinden geçer. Böylece admin toggle'ı yalnız pill'i gizlemez, doğrudan
  // sayfa/API erişimini de sunucuda kapatır.
  //
  // İki dal — sıralama kritiktir (/eclub/store dersi): önce özel prefix
  // /eczanem/eczane (eczacı/teknisyen, E-Club oturumu), /eczanem/utt ve
  // /eczanem/bm ve /eczanem/tm (iç uygulama), sonra genel /eczanem
  // (üye). Girişsiz istisnalar: telefon + şifre giriş API'si (üyelik
  // davetleri ortak /sifre-olustur akışından yürür).
  if (pathname.startsWith("/eczanem")) {
    const girissizYol =
      pathname.startsWith("/eczanem/giris") ||
      pathname.startsWith("/eczanem/api/giris");

    if (!girissizYol) {
      const apiYolu = pathname.includes("/api/") || pathname.endsWith("/api");
      const eczaneDali = pathname.startsWith("/eczanem/eczane");
      const uttDali = pathname.startsWith("/eczanem/utt") || pathname.startsWith("/eczanem/yayinlar");
      const bmDali = pathname.startsWith("/eczanem/bm");
      const tmDali = pathname.startsWith("/eczanem/tm");
      const ureticiYayinlari = ["/eczanem/uretici/yayinlar", "/eczanem/uretici/uyelere-gonderilen-yayinlar", "/eczanem/uretici/api/yayinlar"].includes(pathname);
      const yoneticiMutabakat = pathname === "/eczanem/yonetici/mutabakat-takip" || pathname === "/eczanem/yonetici/api/mutabakat";
      // Üye ve iç kullanıcılar ortak giriş sayfasını (/login) kullanır.
      // Dal ayrımı oturumdan sonraki modül kapısında korunur.
      const icUygulamaDali = eczaneDali || uttDali || bmDali || tmDali || ureticiYayinlari || yoneticiMutabakat;

      if (!user) {
        if (apiYolu) {
          return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 });
        }
        return NextResponse.redirect(new URL("/login", request.url));
      }

      const eczanemSupabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
      );
      const rol = await rolCozucu(eczanemSupabase, user.id);
      let rolUygun = true;

      if (eczaneDali) {
        if (!ECLUB_TUKETICI_ROLLERI.includes(rol)) {
          rolUygun = false;
          if (apiYolu) {
            return NextResponse.json({ error: "Bu bölüm eczacı/teknisyene açıktır." }, { status: 403 });
          }
          return NextResponse.redirect(new URL(rol === MUSTERI_ROLU ? "/eczanem" : panelBaslangici(rol).yol, request.url));
        }
      } else if (uttDali) {
        if (!TUKETICI_ROLLER.includes(rol)) {
          rolUygun = false;
          if (apiYolu) {
            return NextResponse.json({ error: "Bu bölüm UTT'ye açıktır." }, { status: 403 });
          }
          return NextResponse.redirect(
            new URL(ECLUB_TUKETICI_ROLLERI.includes(rol) ? "/eczanem/eczane" : rol === MUSTERI_ROLU ? "/eczanem" : panelBaslangici(rol).yol, request.url)
          );
        }
      } else if (bmDali) {
        if (rol !== "bm") {
          rolUygun = false;
          if (apiYolu) {
            return NextResponse.json({ error: "Bu bölüm BM rolüne açıktır." }, { status: 403 });
          }
          return NextResponse.redirect(
            new URL(ECLUB_TUKETICI_ROLLERI.includes(rol) ? "/eczanem/eczane" : rol === MUSTERI_ROLU ? "/eczanem" : panelBaslangici(rol).yol, request.url)
          );
        }
      } else if (tmDali) {
        if (rol !== "tm") {
          rolUygun = false;
          if (apiYolu) return NextResponse.json({ error: "Bu bölüm TM rolüne açıktır." }, { status: 403 });
          return NextResponse.redirect(new URL(panelBaslangici(rol).yol, request.url));
        }
      } else if (ureticiYayinlari) {
        if (!URETICI_ROLLER.includes(rol)) {
          if (apiYolu) return NextResponse.json({ error: "Bu bölüm üretici rollerine açıktır." }, { status: 403 });
          return NextResponse.redirect(new URL(panelBaslangici(rol).yol, request.url));
        }
      } else if (yoneticiMutabakat) {
        if (!YONETICI_ROLLER.includes(rol)) {
          if (apiYolu) return NextResponse.json({ error: "Bu bölüm yönetici rollerine açıktır." }, { status: 403 });
          return NextResponse.redirect(new URL(panelBaslangici(rol).yol, request.url));
        }
      } else if (rol !== MUSTERI_ROLU) {
        rolUygun = false;
        if (apiYolu) {
          return NextResponse.json({ error: "Bu bölüm Eczanem üyelerine açıktır." }, { status: 403 });
        }
        return NextResponse.redirect(
          new URL(ECLUB_TUKETICI_ROLLERI.includes(rol) ? "/eczanem/eczane" : panelBaslangici(rol).yol, request.url)
        );
      }

      // KVKK tam silme ve kapalı-bilgi ekranı firma modülü kapalı olsa bile
      // erişilebilir kalır; müşteri giriş→panel yönlendirmesi döngüye girmez.
      const modulKapisiMuaf =
        pathname.startsWith("/eczanem/api/hesabimi-sil") ||
        pathname.startsWith("/eczanem/api/eclub-gecisi") ||
        pathname.startsWith("/eczanem/api/baglama-talepleri") ||
        pathname.startsWith("/eczanem/kapali");
      if (rolUygun && !modulKapisiMuaf) {
        const erisim = await eczanemRolErisimi(eczanemSupabase, user.id, rol);
        if (!erisim.ok) {
          if (apiYolu) return NextResponse.json({ error: erisim.hata ?? "Eczanem erişimi doğrulanamadı." }, { status: 500 });
          return NextResponse.redirect(new URL(icUygulamaDali ? "/profil" : "/eczanem/kapali", request.url));
        }
        if (!erisim.acik) {
          if (apiYolu) return NextResponse.json({ error: ECZANEM_KAPALI_MESAJI }, { status: 403 });
          return NextResponse.redirect(new URL(icUygulamaDali ? "/profil" : "/eczanem/kapali", request.url));
        }
      }
    }
  }
  // -------------------------------------------------------------------------

  // --- Biblio (Tıbbi Bilgi Kütüphanesi) bekçisi -----------------------------
  // /kutuphane ve /kutuphane/api/* yalnızca Biblio erişimi açık kullanıcılara
  // açıktır: Cogniti admini her zaman; iç kullanıcı kendi firmasında aktif +
  // kutuphane_aktif; E-Club kişisi en az bir aktif + eclub_aktif + kutuphane_aktif
  // bağlı firmada. Eczanem müşterileri (musteri) kesinlikle engellenir.
  if (pathname === BIBLIO_ROTA || pathname.startsWith(`${BIBLIO_ROTA}/`)) {
    const kApiYolu = pathname.includes("/api/") || pathname.endsWith("/api");

    if (!user) {
      if (kApiYolu) {
        return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 });
      }
      return NextResponse.redirect(new URL("/login", request.url));
    }

    const kutuphaneSupabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );
    const erisim = await kutuphaneErisimiDogrula(kutuphaneSupabase, user.id);

    if (!erisim.ok) {
      if (kApiYolu) {
        return NextResponse.json({ error: erisim.hata }, { status: erisim.durum });
      }
      return NextResponse.redirect(new URL("/profil", request.url));
    }

    if (!erisim.acik) {
      if (kApiYolu) {
        return NextResponse.json({ error: `${BIBLIO_AD} erişiminiz bulunmuyor.` }, { status: 403 });
      }
      if (erisim.musteriMi) {
        return NextResponse.redirect(new URL("/eczanem", request.url));
      }
      return panelBaslangicinaDon(kutuphaneSupabase, erisim.rol || undefined);
    }
  }
  // -------------------------------------------------------------------------

  if (["/fiyatlar", "/planlama-araci"].includes(pathname)) supabaseResponse.headers.set("Cache-Control", "private, no-store");
  return supabaseResponse;
}

export const config = {
  // sw.js + manifest.json + PWA ikonları statik dosyadır; oturum/rol katmanından
  // geçmeleri gereksiz (push planı P1 — SW kök scope'tan serbest sunulur).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.json|icon-192.png|icon-512.png|logo.png).*)"],
};
