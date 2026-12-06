import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { initDatabaseAndRecoverJobs, prisma } from '../config/prisma.js';
import { ensureStorageDirectories } from '../config/storage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

describe('M26F - Smart Paste & Pre-Sanitizer Auto-Fill Produk Affiliate (DevTools HTML & Block-Copy)', () => {
  const app = createApp();
  const qaEmail = `qa-m26f-${Date.now()}@clipstudio.local`;
  let authCookie = '';
  let qaUserId = '';

  beforeAll(async () => {
    ensureStorageDirectories();
    await initDatabaseAndRecoverJobs();

    const hash = await bcrypt.hash('PasswordKuat123!', 10);
    const user = await prisma.user.create({
      data: { name: 'QA M26F Smart Paste', email: qaEmail, passwordHash: hash, role: 'admin' }
    });
    qaUserId = user.id;

    const loginRes = await request(app).post('/api/auth/login').send({
      email: qaEmail,
      password: 'PasswordKuat123!'
    });
    expect(loginRes.status).toBe(200);
    authCookie = loginRes.headers['set-cookie'][0];
  }, 30000);

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: qaUserId } });
  });

  it('melindungi endpoint autofill dengan auth 401 dan menolak input terlalu pendek (422)', async () => {
    const unauth = await request(app)
      .post('/api/affiliate/products/autofill-extract')
      .send({ rawInput: 'Serum niacinamide 5%' });
    expect(unauth.status).toBe(401);

    const shortRes = await request(app)
      .post('/api/affiliate/products/autofill-extract')
      .set('Cookie', authCookie)
      .send({ rawInput: 'pendek' });
    expect(shortRes.status).toBe(422);
  });

  it('mensanitasi HTML DevTools berat (>85% hemat token), menyelamatkan JSON-LD & URL foto referensi, dengan 0 tulis DB', async () => {
    const fakeSvg = `<svg viewBox="0 0 24 24">${'<path d="M12 2L2 22h20L12 2z"/>'.repeat(120)}</svg>`;
    const fakeCss = `<style>${'.shopee-btn-xyz { color: red; padding: 12px; display: flex; }\n'.repeat(100)}</style>`;
    const fakeBase64 = `data:image/png;base64,${'A'.repeat(4000)}`;
    const devtoolsHtml = `
      <!doctype html>
      <html>
        <head>
          <meta property="og:title" content="GlowLab Serum Niacinamide 5% 30ml | Shopee Indonesia" />
          <meta property="og:url" content="https://shopee.co.id/GlowLab-Serum-Niacinamide-5-30ml-i.12345.67890" />
          <meta property="og:image" content="https://cf.shopee.co.id/file/product-serum-main-01.jpg" />
          ${fakeCss}
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@type": "Product",
              "name": "GlowLab Serum Niacinamide 5% 30ml",
              "brand": { "@type": "Brand", "name": "GlowLab Official" },
              "description": "Serum wajah ringan dengan Niacinamide 5% dan Panthenol, cepat meresap tanpa rasa lengket untuk pemakaian pagi dan malam.",
              "image": ["https://cf.shopee.co.id/file/product-serum-main-01.jpg", "https://cf.shopee.co.id/file/product-serum-detail-02.jpg"],
              "offers": {
                "@type": "Offer",
                "price": "89000",
                "priceCurrency": "IDR",
                "url": "https://shopee.co.id/GlowLab-Serum-Niacinamide-5-30ml-i.12345.67890"
              }
            }
          </script>
          <script>window.__INITIAL_STATE__ = { junk: "${'x'.repeat(2500)}" };</script>
        </head>
        <body>
          <nav>Masuk Daftar Bantuan Download Aplikasi</nav>
          <main>
            ${fakeSvg}
            <img src="${fakeBase64}" />
            <img src="https://cf.shopee.co.id/file/product-serum-texture-03.jpg" />
            <h1>GlowLab Serum Niacinamide 5% 30ml</h1>
            <div>Rp89.000</div>
            <div>Rp129.000</div>
            <button>Tambah ke Keranjang</button>
            <button>Beli Sekarang</button>
            <section>
              <h2>Kamu Mungkin Juga Suka</h2>
              <div>Tas Kulit Mewah Rp950.000</div>
            </section>
          </main>
        </body>
      </html>
    `;

    const res = await request(app)
      .post('/api/affiliate/products/autofill-extract')
      .set('Cookie', authCookie)
      .send({ rawInput: devtoolsHtml, useAi: false });

    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.extractionMode).toBe('local_deterministic');
    expect(data.sanitizationStats.detectedInputKind).toBe('devtools_html');
    expect(data.sanitizationStats.jsonLdRescued).toBe(true);
    expect(data.sanitizationStats.reductionPct).toBeGreaterThanOrEqual(85);
    expect(data.sanitizedPreviewText).not.toContain('<svg');
    expect(data.sanitizedPreviewText).not.toContain('data:image/png;base64');
    expect(data.sanitizedPreviewText).not.toContain('Tas Kulit Mewah');

    expect(data.fields.title).toContain('GlowLab Serum Niacinamide');
    expect(data.fields.brandName).toBe('GlowLab Official');
    expect(data.fields.marketplace).toBe('shopee_video');
    expect(data.fields.category).toBe('skincare_beauty');
    expect(data.fields.priceIdr).toBe(129000);
    expect(data.fields.promoPriceIdr).toBe(89000);
    expect(data.fields.productUrl).toContain('shopee.co.id');
    expect(data.referenceImageUrls.length).toBeGreaterThanOrEqual(2);

    // Pastikan tidak menulis ke DB sebelum user klik Simpan
    const countAfter = await prisma.affiliateProduct.count({ where: { userId: qaUserId } });
    expect(countAfter).toBe(0);
  });

  it('menyaring harga jebakan ongkir/voucher/footer, mengonversi Komisi Rupiah ke %, & melaporkan kolom yang hilang', async () => {
    const blockCopyText = `
      TWS Earbuds Bluetooth 5.3 Bass Pro Anti Delay
      Brand: SoundPeak Official Store
      TikTok Shop Mall
      Rp89.000
      Rp129.000
      Gratis Ongkir Rp0 Min. Belanja Rp50.000
      Voucher Diskon s/d Rp20.000
      Cicilan SPayLater Rp12.000/bln
      Est. Komisi Rp10.680
      Tambah ke Keranjang
      Beli Sekarang
      Chat Penjual
      Deskripsi Produk:
      Headset Bluetooth 5.3 low latency nyaman dipakai gaming dan rapat online, baterai tahan hingga 24 jam dengan casing charger Type-C.
      Produk Serupa
      Laptop Gaming Pro Rp12.500.000
    `;

    const res = await request(app)
      .post('/api/affiliate/products/autofill-extract')
      .set('Cookie', authCookie)
      .send({ rawInput: blockCopyText, useAi: false });

    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.fields.marketplace).toBe('tiktok_shop');
    expect(data.fields.category).toBe('gadget_tech');
    expect(data.fields.brandName).toContain('SoundPeak');
    expect(data.fields.priceIdr).toBe(129000);
    expect(data.fields.promoPriceIdr).toBe(89000);
    expect(data.fields.commissionPct).toBe(12); // Rp10.680 / Rp89.000 = 12%
    expect(data.sanitizedPreviewText).not.toContain('Laptop Gaming Pro');

    // URL produk tidak ikut di blok teks -> wajib muncul di missingFields
    const missingKeys = (data.missingFields as Array<{ field: string }>).map((m) => m.field);
    expect(missingKeys).toContain('productUrl');
  });

  it('mendeteksi rentang harga multi-varian, pre-check overclaim BPOM, & fallback aman saat useAi=true tanpa kunci BYOK', async () => {
    const variantOverclaimText = `
      Krim Wajah Pencerah Herbal 30gr
      Rp45.000 - Rp129.000
      Deskripsi Produk:
      Dijamin putih permanen 3 hari dan sembuh total dari flek hitam. Tersedia varian travel 15gr dan full size 30gr.
    `;

    const res = await request(app)
      .post('/api/affiliate/products/autofill-extract')
      .set('Cookie', authCookie)
      .send({ rawInput: variantOverclaimText, useAi: true });

    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.extractionMode).toBe('local_deterministic');
    expect(data.aiFallbackNote).toBeTruthy();
    // Rentang varian tidak boleh salah diisi menjadi Harga Promo Rp45.000
    expect(data.fields.priceIdr).toBe(129000);
    expect(data.fields.promoPriceIdr).toBeNull();
    expect(data.overclaimPreview.riskLevel).toBe('high_risk');

    const missingKeys = (data.missingFields as Array<{ field: string }>).map((m) => m.field);
    expect(missingKeys).toContain('commissionPct');
    expect(
      (data.insights as Array<{ severity: string; message: string }>).some(
        (i) => i.severity === 'warn' && /multi-varian/i.test(i.message)
      )
    ).toBe(true);

    // Zero em-dash hygiene check
    const m26fFiles = [
      'apps/api/src/services/affiliate-autofill-sanitizer.service.ts',
      'apps/api/src/controllers/affiliate.controller.ts',
      'apps/api/src/routes/affiliate.routes.ts',
      'apps/web/pages/affiliate/index.vue'
    ];
    for (const rel of m26fFiles) {
      const content = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      expect(content.includes('\u2014'), `Em-dash ditemukan di ${rel}`).toBe(false);
    }
  });
});
