import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { initDatabaseAndRecoverJobs, prisma } from '../config/prisma.js';
import { ensureStorageDirectories } from '../config/storage.js';
import {
  AiAutofillExtractionSchema,
  isNonProductMarketplaceUrl
} from '../services/affiliate-autofill-sanitizer.service.js';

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

  it('M26F.2: mengekstrak DOM Tokopedia nyata (#main-pdp-container) dengan presisi judul, toko, harga, deskripsi bersih, & foto HD unik', async () => {
    const tokopediaPdpHtml = `
      <div data-ssr="mainPDPSSR" id="main-pdp-container">
        <nav aria-label="Breadcrumb">
          <ol data-testid="lnkPDPDetailBreadcrumb">
            <li><a href="/">Home</a></li>
            <li><a href="https://www.tokopedia.com/p/handphone-tablet">Handphone &amp; Tablet</a></li>
            <li><a href="https://www.tokopedia.com/p/handphone-tablet/handphone">Handphone</a></li>
            <li><h2 aria-current="page">Samsung Galaxy A57 5G 8/128GB, 8/256GB, 12/256GB | Smartphone AI | Original BNIB | Garansi Resmi SEIN - 8/256GB Dark Blue</h2></li>
          </ol>
        </nav>
        <div id="pdp_comp-product_media">
          <img src="https://p16-images-sign-sg.tokopedia-static.net/tos-alisg-i-aphluv4xwc-sg/8e521fa8ecf74508b796585f91e64cad~tplv-aphluv4xwc-white-pad-v1:1600:1600.jpeg?x-signature=aaa" alt="Gambar Samsung Galaxy A57 5G dari samsung.mhi Kota Administrasi Jakarta Selatan Tokopedia" />
          <img src="data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg'/%3e" aria-hidden="true" />
          <img src="https://p16-images-sign-sg.tokopedia-static.net/tos-alisg-i-aphluv4xwc-sg/8e521fa8ecf74508b796585f91e64cad~tplv-aphluv4xwc-resize-jpeg:200:0.webp?x-signature=bbb" />
          <img src="https://p16-images-sign-sg.tokopedia-static.net/tos-alisg-i-aphluv4xwc-sg/8e521fa8ecf74508b796585f91e64cad~tplv-aphluv4xwc-resize-jpeg:200:0.webp?x-signature=ccc" />
          <img class="playIcon" src="https://lf-web-assets.tokopedia-static.net/obj/tokopedia-web-sg/zeus_v2/783c04cd.svg" alt="" />
          <img src="https://p16-images-sign-sg.tokopedia-static.net/tos-alisg-i-aphluv4xwc-sg/f1555f91085f4623a968234f9f885343~tplv-aphluv4xwc-resize-jpeg:200:0.webp?x-signature=ddd" />
          <img src="https://p16-images-sign-sg.tokopedia-static.net/tos-alisg-i-aphluv4xwc-sg/3a0235f474d94cc7bcc40733ac6c7421~tplv-aphluv4xwc-resize-jpeg:200:0.webp?x-signature=eee" />
        </div>
        <div id="pdpFloatingActions">
          <div>
            <h6>Atur jumlah dan catatan</h6>
            <div>8/256GB Dark Blue</div>
            <div>Stok: 25</div>
            <div>Rp9.499.000</div>
            <div>Subtotal</div>
            <div>Rp8.699.000</div>
            <button>+ Keranjang</button>
            <button>Beli Langsung</button>
          </div>
        </div>
        <div id="pdp_comp-product_content">
          <h1 data-testid="lblPDPDetailProductName">Samsung Galaxy A57 5G 8/128GB, 8/256GB, 12/256GB | Smartphone AI | Original BNIB | Garansi Resmi SEIN - 8/256GB Dark Blue</h1>
          <p data-testid="lblPDPDetailProductSoldCounter">Terjual 500+</p>
          <span data-testid="lblPDPDetailProductRatingNumber">5</span>
          <span data-testid="lblPDPDetailProductRatingCounter">(270 rating)</span>
          <div data-testid="lblPDPDetailProductPrice">Rp8.699.000</div>
          <div data-testid="lblPDPDetailOriginalPrice">Rp9.499.000</div>
          <p data-testid="pdpVariantTitle">Pilih warna: 8/256GB Dark Blue</p>
        </div>
        <div id="pdp_comp-product_detail">
          <div data-testid="lblPDPDescriptionProduk">READY STOCK!! Dapatkan benefit setiap pembelian A57:<br>A57 8/256GB -&gt; FREE TA 25, Case, dan Antigores<br>A57 8/128GB dan 12/256GB -&gt; FREE TA 25 dan Antigores<br>Spesifikasi Layar<br>6.6 - 6.7 inci Super AMOLED<br>Resolusi Full HD+ (1080 x 2340)<br>Refresh rate 120Hz...</div>
          <button>Lihat Selengkapnya</button>
        </div>
        <div id="pdp_comp-shop_credibility">
          <a href="https://www.tokopedia.com/mhi-samsung/etalase/all">
            <img alt="Logo samsung.mhi" src="https://images.tokopedia.net/img/seller_logo.jpg" />
            <div data-testid="llbPDPFooterShopName"><h2>samsung.mhi</h2></div>
          </a>
          <button>Follow</button>
          <div>5.0 (24,6 rb)</div>
          <div>107 total barang</div>
        </div>
        <div id="pdp_comp-shipment_v4">
          <div>Pengiriman</div>
          <div>Dikirim dari Kota Administrasi Jakarta Selatan</div>
          <div>Ongkir mulai Rp8.000</div>
          <div>Reguler • Estimasi tiba 16 Dec</div>
          <button>Lihat Kurir Lainnya</button>
        </div>
        <div id="pdp_comp-QRCode">
          <div>Beli di aplikasi, makin banyak promo!</div>
          <div>Scan QR-nya untuk lihat barang ini di aplikasi Tokopedia. Bebas ongkir, lho~</div>
          <button>Scan QR</button>
        </div>
        <div id="pdp_comp-report">
          <div>Ada masalah dengan produk ini?</div>
          <button>Laporkan</button>
        </div>
        <div id="pdp_comp-review">
          <h2>ULASAN PEMBELI</h2>
          <img data-testid="imgPhotoPembeli" src="https://p16-images-sign-sg.tokopedia-static.net/tos-alisg-i-aphluv4xwc-sg/reviewphoto111~tplv-aphluv4xwc-resize-jpeg:100:100.webp?x-signature=rev" />
        </div>
      </div>
    `;

    const res = await request(app)
      .post('/api/affiliate/products/autofill-extract')
      .set('Cookie', authCookie)
      .send({ rawInput: tokopediaPdpHtml, useAi: false });

    expect(res.status).toBe(200);
    const data = res.body.data;

    expect(data.fields.title).toContain('Samsung Galaxy A57 5G');
    expect(data.fields.title).not.toMatch(/atur jumlah/i);
    expect(data.fields.brandName).toBe('samsung.mhi');
    expect(data.fields.marketplace).toBe('tokopedia');
    expect(data.fields.category).toBe('gadget_tech');
    expect(data.fields.priceIdr).toBe(9499000);
    expect(data.fields.promoPriceIdr).toBe(8699000);
    // URL breadcrumb kategori /p/ dan /etalase/ wajib disaring agar tidak salah masuk Link Produk
    expect(data.fields.productUrl).toBe('');

    // Deskripsi bersih dari Ongkir, Scan QR, Laporkan, dan memuat info produk + social proof
    expect(data.fields.rawDescription).toContain('FREE TA 25');
    expect(data.fields.rawDescription).toContain('Super AMOLED');
    expect(data.fields.rawDescription).toContain('Info Toko:');
    expect(data.fields.rawDescription).toContain('Terjual 500+');
    expect(data.fields.rawDescription).not.toMatch(/estimasi tiba|scan qr|ada masalah dengan produk|lihat kurir|atur jumlah/i);

    // Deteksi deskripsi terlipat "..." -> muncul tips Lihat Selengkapnya
    expect(
      (data.insights as Array<{ severity: string; message: string }>).some(
        (i) => i.severity === 'info' && /lihat selengkapnya/i.test(i.message)
      )
    ).toBe(true);

    // Deduplikasi foto HD: 1600px menang atas 200px dengan hash sama, 0 foto ulasan 100px & 0 svg
    expect(data.referenceImageUrls).toHaveLength(3);
    expect(data.referenceImageUrls[0]).toContain(':1600:1600.jpeg');
    expect(data.referenceImageUrls.join(' ')).not.toContain('reviewphoto111');
    expect(data.referenceImageUrls.join(' ')).not.toContain('.svg');
  });

  it('M26F.2: menerima nilai null/string angka pada AiAutofillExtractionSchema, memblokir URL non-produk, & menyaring Ctrl+A Tokopedia', async () => {
    // 1. Uji skema AI BYOK menerima null (penyebab fallback lama pada Gemini/OpenAI)
    const parsedNullAi = AiAutofillExtractionSchema.safeParse({
      title: 'Samsung Galaxy A57 5G 8/256GB Garansi Resmi SEIN',
      brandName: null,
      marketplace: 'Tokopedia',
      category: 'gadget_tech',
      priceIdr: 'Rp9.499.000',
      promoPriceIdr: 8699000,
      commissionPct: null,
      productUrl: null,
      rawDescription: 'Smartphone AI layar Super AMOLED 120Hz dengan bonus charger & case.',
      extraNote: null
    });
    expect(parsedNullAi.success).toBe(true);
    if (parsedNullAi.success) {
      expect(parsedNullAi.data.brandName).toBe('');
      expect(parsedNullAi.data.productUrl).toBe('');
      expect(parsedNullAi.data.extraNote).toBe('');
      expect(parsedNullAi.data.marketplace).toBe('tokopedia');
      expect(parsedNullAi.data.priceIdr).toBe(9499000);
      expect(parsedNullAi.data.promoPriceIdr).toBe(8699000);
      expect(parsedNullAi.data.commissionPct).toBeNull();
    }

    // 2. Uji blacklist URL kategori/etalase vs permalink produk asli
    expect(isNonProductMarketplaceUrl('https://www.tokopedia.com/p/handphone-tablet')).toBe(true);
    expect(isNonProductMarketplaceUrl('https://www.tokopedia.com/mhi-samsung/etalase/all')).toBe(true);
    expect(isNonProductMarketplaceUrl('https://shopee.co.id/search?keyword=samsung')).toBe(true);
    expect(isNonProductMarketplaceUrl('https://www.tokopedia.com/mhi-samsung/samsung-galaxy-a57-5g')).toBe(false);
    expect(isNonProductMarketplaceUrl('https://shopee.co.id/Serum-Niacinamide-i.12345.67890')).toBe(false);

    // 3. Uji plain-text Ctrl+A halaman Tokopedia
    const plainTokopediaCopy = `
      Atur jumlah dan catatan
      Stok: 25
      Samsung Galaxy A57 5G 8/256GB Garansi Resmi SEIN
      Terjual 500+
      Rp8.699.000
      Rp9.499.000
      Detail Produk
      READY STOCK!! Benefit pembelian A57 8/256GB FREE TA 25, Case, dan Antigores. Layar Super AMOLED 120Hz.
      samsung.mhi
      Follow
      5.0 (24,6 rb)
      Pengiriman
      Dikirim dari Kota Administrasi Jakarta Selatan
      Ongkir mulai Rp8.000
      Reguler • Estimasi tiba 16 Dec
      Lihat Kurir Lainnya
      Beli di aplikasi, makin banyak promo!
      Scan QR-nya untuk lihat barang ini di aplikasi Tokopedia.
      Ada masalah dengan produk ini?
    `;

    const res = await request(app)
      .post('/api/affiliate/products/autofill-extract')
      .set('Cookie', authCookie)
      .send({ rawInput: plainTokopediaCopy, useAi: false });

    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.fields.title).toContain('Samsung Galaxy A57 5G');
    expect(data.fields.brandName).toBe('samsung.mhi');
    expect(data.fields.priceIdr).toBe(9499000);
    expect(data.fields.promoPriceIdr).toBe(8699000);
    expect(data.fields.rawDescription).toContain('Super AMOLED');
    expect(data.fields.rawDescription).not.toMatch(/estimasi tiba|scan qr|ada masalah/i);
  });
});
