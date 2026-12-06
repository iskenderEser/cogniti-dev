"use client";

import { BookOpen } from "lucide-react";
import { BIBLIO_AD } from "@/lib/kutuphane/marka";

export default function KutuphaneSayfasi() {
  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 pt-8 pb-12 sm:px-6 sm:pt-10">
      <section
        className="flex flex-col items-center justify-center rounded-2xl border px-6 py-16 text-center"
        style={{
          background: "var(--tema-yuzey)",
          borderColor: "var(--tema-cizgi)",
        }}
      >
        <div
          className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl"
          style={{
            background: "var(--tema-kontrol-hover)",
            color: "var(--tema-vurgu)",
          }}
        >
          <BookOpen className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="m-0 text-xl font-extrabold" style={{ color: "var(--tema-baslik)" }}>
          {BIBLIO_AD}
        </h1>
        <p className="mt-1.5 mb-0 text-sm" style={{ color: "var(--tema-ikincil-metin)" }}>
          Kütüphane içerikleri hazırlanıyor.
        </p>
      </section>
    </div>
  );
}
