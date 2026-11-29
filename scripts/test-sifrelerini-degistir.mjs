// Proje kökünde: node --env-file=.env.local scripts/test-sifrelerini-degistir.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';
import { sifreKuralHatasi } from '../lib/auth/sifreKurali.ts';
import { partnerSifreDogrula, partnerSifreOzeti } from '../lib/agora/partnerSifre.ts';

const partnerEposta = process.env.TEST_SIFRE_PARTNER_EPOSTA?.trim();
const proje = 'ssdbgvxergowbzgjtbjp';

function sifreOku() {
  if (!process.stdin.isTTY) throw new Error('Betiği etkileşimli bir terminalde çalıştırın.');
  process.stderr.write('Yeni ortak test şifresi (gizli): ');
  try {
    // Bash read -s terminal yankısını yönetir. Şifre komut satırına veya ortama yazılmaz.
    const sifre = execFileSync('/bin/bash', ['-c', 'IFS= read -rs parola && printf %s "$parola"'], {
      encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'],
    });
    const hata = sifreKuralHatasi(sifre);
    if (hata) throw new Error(hata);
    if (Buffer.byteLength(sifre) > 72) throw new Error('Şifre UTF-8 olarak 72 baytı aşamaz.');
    return sifre;
  } finally {
    process.stderr.write('\n');
  }
}

export async function authHedefleri(admin) {
  const dosya = new URL('./test-sifresi-auth-hesaplari.txt', import.meta.url);
  const hedefler = new Map(readFileSync(dosya, 'utf8').trim().split(/\r?\n/).map(e => [e, null]));
  if (hedefler.size !== 105) throw new Error('Beklenen 105 hesap listede bulunamadı.');
  for (let page = 1; ; page++) {
    const { data, error } = await admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error('Supabase Auth hesapları okunamadı.');
    for (const { email, id } of data.users) {
      if (hedefler.has(email)) {
        if (hedefler.get(email)) throw new Error('Tekrarlanan hesap: ' + email);
        hedefler.set(email, id);
      }
    }
    if (data.users.length < 200) break;
  }
  const eksik = [...hedefler].filter(([, id]) => !id).map(([email]) => email);
  if (eksik.length) throw new Error('Bulunamayan hesaplar: ' + eksik.join(', '));
  return hedefler;
}

export async function partnerGuncelle(db, sifre) {
  await db.query('BEGIN');
  try {
    const { rows } = await db.query(
      `SELECT partner_id, sifre_ozeti FROM public.agora_is_partnerleri
       WHERE eposta = $1 AND ilk_giris_durumu = 'onaylandi' AND sifre_ozeti IS NOT NULL
       FOR UPDATE`, [partnerEposta],
    );
    if (rows.length !== 1) throw new Error('Onaylı ve şifreli Agora hesabı bulunamadı: ' + partnerEposta);
    const partner = rows[0];
    if (!await partnerSifreDogrula(sifre, partner.sifre_ozeti)) {
      await db.query(
        `UPDATE public.agora_is_partnerleri SET sifre_ozeti = $1, giris_surum = giris_surum + 1,
         giris_deneme = 0, giris_pencere_at = NULL WHERE partner_id = $2`,
        [await partnerSifreOzeti(sifre), partner.partner_id],
      );
      await db.query('DELETE FROM public.agora_partner_oturumlari WHERE partner_id = $1', [partner.partner_id]);
    }
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
}

export async function authGuncelle(admin, hedefler, sifre) {
  const basarisiz = [];
  for (const [email, id] of hedefler) {
    try {
      const { data, error } = await admin.updateUserById(id, { password: sifre });
      if (error?.code === 'same_password') continue;
      if (error || data.user?.id !== id) basarisiz.push(email);
    } catch {
      basarisiz.push(email);
    }
  }
  return basarisiz;
}

async function calistir() {
  if (!partnerEposta) throw new Error('.env.local içinde TEST_SIFRE_PARTNER_EPOSTA tanımlanmalıdır.');
  const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, DATABASE_URL: dbUrl } = process.env;
  if (!url || !key || !dbUrl) throw new Error('.env.local içinde Supabase ve DATABASE_URL bilgileri gerekiyor.');
  const adres = new URL(dbUrl);
  const dogrudan = adres.hostname === 'db.' + proje + '.supabase.co';
  const havuz = adres.hostname.endsWith('.pooler.supabase.com') && adres.username.endsWith('.' + proje);
  if (new URL(url).origin !== 'https://' + proje + '.supabase.co' || !(dogrudan || havuz)) {
    throw new Error('Bağlantılar hesap listesinin alındığı Supabase projesine ait olmalıdır.');
  }
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).auth.admin;
  const sifre = sifreOku();
  const hedefler = await authHedefleri(admin);
  const ca = readFileSync(new URL('./supabase-prod-ca-2021.crt', import.meta.url), 'utf8');
  const db = new pg.Client({ connectionString: dbUrl, ssl: { ca, rejectUnauthorized: true }, connectionTimeoutMillis: 15000 });
  await db.connect();
  try {
    await partnerGuncelle(db, sifre);
  } finally {
    await db.end();
  }
  console.log('Agora tamam: ' + partnerEposta);
  const basarisiz = await authGuncelle(admin, hedefler, sifre);
  console.log('Supabase Auth tamam: %d/%d', hedefler.size - basarisiz.length, hedefler.size);
  if (basarisiz.length) {
    throw new Error('Sonucu doğrulanamayan hesaplar: ' + basarisiz.join(', ') + '. Aynı şifreyle tekrar çalıştırabilirsiniz.');
  }
}

if (import.meta.main) {
  calistir().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
