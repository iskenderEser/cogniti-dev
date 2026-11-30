import { NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import type { AuthKullanici, KimlikTuru } from "@/types/auth";

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json(
        { kullanici: null, firma_aktif: null, takim_id: null },
        { status: 401, headers: { "Cache-Control": "private, no-store" } }
      );
    }

    const adminSupabase = createAdminClient();
    // v_auth_kimlik içinde auth.uid() filtresi vardır; service_role bağlantısında
    // auth.uid() NULL döndüğü için sunucu ucu v_auth_kimlik_admin view'ını okur.
    const { data, error } = await adminSupabase
      .from("v_auth_kimlik_admin")
      .select("kimlik_turu, rol, ad, soyad, firma_id, takim_id, telefon")
      .eq("auth_id", user.id)
      .single();

    if (error || !data) {
      return NextResponse.json(
        { kullanici: null, firma_aktif: null, takim_id: null },
        { status: 404, headers: { "Cache-Control": "private, no-store" } }
      );
    }

    const kullanici: AuthKullanici = {
      id: user.id,
      email: user.email ?? "",
      rol: data.rol,
      ad: data.ad,
      soyad: data.soyad,
      adSoyad: [data.ad, data.soyad]
        .filter((parca): parca is string => typeof parca === "string" && parca.trim().length > 0)
        .map((parca) => parca.trim())
        .join(" "),
      firma_id: data.firma_id ?? null,
      kimlik_turu: data.kimlik_turu as KimlikTuru,
      telefon: data.telefon ?? null,
    };

    let firma_aktif: boolean | null = null;
    const takim_id: string | null = data.takim_id ?? null;

    if (kullanici.kimlik_turu === "kullanici" && kullanici.rol !== "admin" && kullanici.firma_id) {
      const { data: firma } = await adminSupabase
        .from("firmalar")
        .select("aktif")
        .eq("firma_id", kullanici.firma_id)
        .maybeSingle();

      if (firma && typeof firma.aktif === "boolean") {
        firma_aktif = firma.aktif;
      }
    }

    return NextResponse.json(
      { kullanici, firma_aktif, takim_id },
      { status: 200, headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error("[GET /api/auth/kimlik] Hata:", err);
    return NextResponse.json(
      { hata: "Kimlik bilgisi alınamadı." },
      { status: 500, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
