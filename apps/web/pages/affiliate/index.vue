<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type {
  AffiliateAssetRole,
  AffiliateCategory,
  AffiliateMarketplace,
  AffiliateProductAsset,
  AffiliateProductBrief,
  AutofillAffiliateFieldKey,
  AutofillAffiliateProductResult
} from '@clip/shared';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ClipboardPaste,
  Cpu,
  Eye,
  Film,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
  UserCheck
} from 'lucide-vue-next';
import StudioShell from '~/components/layout/StudioShell.vue';
import { apiRequest } from '~/composables/useApi';
import { useThemeCopy } from '~/composables/useThemeCopy';
import { useWorkspaceStore } from '~/stores/workspace';

interface AffiliateProductAssetItem extends AffiliateProductAsset {
  previewUrl: string;
}

interface AffiliateProductItem {
  id: string;
  title: string;
  brandName: string;
  marketplace: AffiliateMarketplace;
  category: AffiliateCategory;
  priceIdr: number | null;
  promoPriceIdr: number | null;
  commissionPct: number | null;
  effectivePriceIdr: number | null;
  discountPct: number | null;
  estimatedCommissionIdr: number | null;
  productUrl: string;
  rawDescription: string;
  parsedBrief: AffiliateProductBrief | null;
  assets: AffiliateProductAssetItem[];
  status: string;
  updatedAt: string;
}

const copy = useThemeCopy();
const workspaceStore = useWorkspaceStore();

const MARKETPLACE_LABELS: Record<AffiliateMarketplace, string> = {
  tiktok_shop: 'TikTok Shop',
  shopee_video: 'Shopee Video',
  tokopedia: 'Tokopedia Video',
  multi_marketplace: 'Multi-Marketplace'
};

const CATEGORY_LABELS: Record<AffiliateCategory, string> = {
  skincare_beauty: 'Skincare & Kecantikan',
  fashion: 'Fashion & Outfit',
  gadget_tech: 'Gadget & Teknologi',
  home_living: 'Rumah & Peralatan',
  food_beverage: 'Makanan & Minuman',
  health_wellness: 'Kesehatan & Kebugaran',
  general: 'Umum / Lainnya'
};

const ASSET_ROLE_LABELS: Record<AffiliateAssetRole, string> = {
  product_photo: 'Foto Produk',
  product_video: 'Video Demo / B-Roll',
  packaging_shot: 'Foto Kemasan / Label',
  proof_screenshot: 'Bukti Rating / Ulasan'
};

const products = ref<AffiliateProductItem[]>([]);
const selectedId = ref('');
const loading = ref(false);
const showCreateForm = ref(false);
const submitting = ref(false);
const uploadingAsset = ref(false);
const parsingMode = ref<'idle' | 'local' | 'ai'>('idle');
const notice = ref<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);

// Filters
const filterMarketplace = ref('all');
const filterCategory = ref('all');
const searchText = ref('');

// Create Form State
const newTitle = ref('');
const newBrand = ref('');
const newMarketplace = ref<AffiliateMarketplace>('tiktok_shop');
const newCategory = ref<AffiliateCategory>('skincare_beauty');
const newPriceIdr = ref<string>('');
const newPromoPriceIdr = ref<string>('');
const newCommissionPct = ref<string>('10');
const newProductUrl = ref('');
const newDescription = ref('');

// Smart Paste & Pre-Sanitizer Auto-Fill State
const COMMISSION_PRESETS = ['5', '8', '10', '12', '15'] as const;
const OPTIONAL_MANUAL_FIELDS: AutofillAffiliateFieldKey[] = ['commissionPct', 'productUrl'];
const smartPasteRaw = ref('');
const autofillBusy = ref<'idle' | 'local' | 'ai'>('idle');
const autofillResult = ref<AutofillAffiliateProductResult | null>(null);
const autofillError = ref('');
const showSanitizedPreview = ref(false);

const requiredMissingFields = computed(() =>
  (autofillResult.value?.missingFields ?? []).filter((m) => !OPTIONAL_MANUAL_FIELDS.includes(m.field))
);
const optionalMissingFields = computed(() =>
  (autofillResult.value?.missingFields ?? []).filter((m) => OPTIONAL_MANUAL_FIELDS.includes(m.field))
);

function isFieldMissing(key: AutofillAffiliateFieldKey): boolean {
  if (!autofillResult.value?.missingFields.some((m) => m.field === key)) return false;
  if (key === 'commissionPct' && newCommissionPct.value.trim().length > 0) return false;
  if (key === 'productUrl' && newProductUrl.value.trim().length >= 10) return false;
  if (key === 'brandName' && newBrand.value.trim().length >= 2) return false;
  if (key === 'priceIdr' && newPriceIdr.value.trim().length > 0) return false;
  if (key === 'title' && newTitle.value.trim().length >= 3) return false;
  if (key === 'rawDescription' && newDescription.value.trim().length >= 20) return false;
  return true;
}

function isFieldAutoFilled(key: AutofillAffiliateFieldKey): boolean {
  return Boolean(autofillResult.value?.filledFields.includes(key));
}

function clearSmartPaste() {
  smartPasteRaw.value = '';
  autofillResult.value = null;
  autofillError.value = '';
  showSanitizedPreview.value = false;
}

async function handleSmartAutofill(useAi: boolean) {
  if (smartPasteRaw.value.trim().length < 10) {
    autofillError.value = 'Tempel teks katalog atau kode HTML DevTools produk terlebih dahulu (minimal 10 karakter).';
    return;
  }
  autofillBusy.value = useAi ? 'ai' : 'local';
  autofillError.value = '';
  try {
    const res = await apiRequest<AutofillAffiliateProductResult>('/api/affiliate/products/autofill-extract', {
      method: 'POST',
      body: JSON.stringify({
        rawInput: smartPasteRaw.value,
        useAi,
        preferredMarketplace: newMarketplace.value
      })
    });
    if (res.data) {
      autofillResult.value = res.data;
      const f = res.data.fields;
      if (f.title) newTitle.value = f.title;
      newBrand.value = f.brandName;
      newMarketplace.value = f.marketplace;
      newCategory.value = f.category;
      newPriceIdr.value = f.priceIdr !== null ? String(f.priceIdr) : '';
      newPromoPriceIdr.value = f.promoPriceIdr !== null ? String(f.promoPriceIdr) : '';
      newCommissionPct.value = f.commissionPct !== null ? String(f.commissionPct) : '';
      newProductUrl.value = f.productUrl;
      if (f.rawDescription) newDescription.value = f.rawDescription;
    }
  } catch (err) {
    autofillError.value = err instanceof Error ? err.message : 'Gagal mengekstrak teks katalog produk.';
  } finally {
    autofillBusy.value = 'idle';
  }
}

// Edit Selected Product State
const editTitle = ref('');
const editBrand = ref('');
const editMarketplace = ref<AffiliateMarketplace>('tiktok_shop');
const editCategory = ref<AffiliateCategory>('general');
const editPriceIdr = ref<string>('');
const editPromoPriceIdr = ref<string>('');
const editCommissionPct = ref<string>('');
const editProductUrl = ref('');
const editDescription = ref('');
const selectedUploadRole = ref<AffiliateAssetRole>('product_photo');

const selectedProduct = computed(
  () => products.value.find((p) => p.id === selectedId.value) ?? products.value[0] ?? null
);

function parseOptionalInt(raw: string): number | null {
  const cleaned = raw.replace(/[^0-9]/g, '');
  if (!cleaned) return null;
  const n = Number.parseInt(cleaned, 10);
  return Number.isFinite(n) ? n : null;
}

function parseOptionalFloat(raw: string): number | null {
  const cleaned = raw.replace(',', '.').trim();
  if (!cleaned) return null;
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : null;
}

function formatRupiah(val: number | null | undefined): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '-';
  return `Rp${val.toLocaleString('id-ID')}`;
}

function formatSizeMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function riskBadgeClass(level: 'safe' | 'warning' | 'high_risk' | undefined): string {
  if (level === 'high_risk') return 'studio-badge-err';
  if (level === 'warning') return 'studio-badge-warn';
  return 'studio-badge-ok';
}

function riskLabel(level: 'safe' | 'warning' | 'high_risk' | undefined): string {
  if (level === 'high_risk') return 'Risiko Klaim Tinggi';
  if (level === 'warning') return 'Perlu Cek Klaim';
  return 'Klaim Aman';
}

function syncEditForm(product: AffiliateProductItem | null) {
  if (!product) return;
  editTitle.value = product.title;
  editBrand.value = product.brandName;
  editMarketplace.value = product.marketplace;
  editCategory.value = product.category;
  editPriceIdr.value = product.priceIdr != null ? String(product.priceIdr) : '';
  editPromoPriceIdr.value = product.promoPriceIdr != null ? String(product.promoPriceIdr) : '';
  editCommissionPct.value = product.commissionPct != null ? String(product.commissionPct) : '';
  editProductUrl.value = product.productUrl;
  editDescription.value = product.rawDescription;
}

function selectProduct(product: AffiliateProductItem) {
  selectedId.value = product.id;
  syncEditForm(product);
}

async function fetchProducts() {
  loading.value = true;
  try {
    const qs = new URLSearchParams();
    if (filterMarketplace.value !== 'all') qs.set('marketplace', filterMarketplace.value);
    if (filterCategory.value !== 'all') qs.set('category', filterCategory.value);
    if (searchText.value.trim()) qs.set('search', searchText.value.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiRequest<AffiliateProductItem[]>(`/api/affiliate/products${suffix}`);
    products.value = res.data ?? [];
    if (products.value.length > 0) {
      const stillExists = products.value.find((p) => p.id === selectedId.value);
      const active = stillExists ?? products.value[0];
      selectedId.value = active.id;
      syncEditForm(active);
    } else {
      selectedId.value = '';
    }
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal memuat brankas produk affiliate.' };
  } finally {
    loading.value = false;
  }
}

async function handleCreateProduct() {
  submitting.value = true;
  notice.value = null;
  try {
    const res = await apiRequest<AffiliateProductItem>('/api/affiliate/products', {
      method: 'POST',
      body: JSON.stringify({
        title: newTitle.value,
        brandName: newBrand.value,
        marketplace: newMarketplace.value,
        category: newCategory.value,
        priceIdr: parseOptionalInt(newPriceIdr.value),
        promoPriceIdr: parseOptionalInt(newPromoPriceIdr.value),
        commissionPct: parseOptionalFloat(newCommissionPct.value),
        productUrl: newProductUrl.value.trim() || null,
        rawDescription: newDescription.value
      })
    });
    newTitle.value = '';
    newBrand.value = '';
    newPriceIdr.value = '';
    newPromoPriceIdr.value = '';
    newCommissionPct.value = '10';
    newProductUrl.value = '';
    newDescription.value = '';
    clearSmartPaste();
    showCreateForm.value = false;
    if (res.data?.id) {
      selectedId.value = res.data.id;
    }
    notice.value = {
      type: 'ok',
      text: 'Produk berhasil disimpan dan dianalisis otomatis ($0 lokal) beserta audit Anti-Overclaim!'
    };
    await fetchProducts();
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan produk baru.' };
  } finally {
    submitting.value = false;
  }
}

async function handleSaveProduct() {
  if (!selectedProduct.value) return;
  submitting.value = true;
  notice.value = null;
  try {
    await apiRequest<AffiliateProductItem>(`/api/affiliate/products/${selectedProduct.value.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        title: editTitle.value,
        brandName: editBrand.value,
        marketplace: editMarketplace.value,
        category: editCategory.value,
        priceIdr: parseOptionalInt(editPriceIdr.value),
        promoPriceIdr: parseOptionalInt(editPromoPriceIdr.value),
        commissionPct: parseOptionalFloat(editCommissionPct.value),
        productUrl: editProductUrl.value.trim() || null,
        rawDescription: editDescription.value
      })
    });
    notice.value = { type: 'ok', text: 'Perubahan produk disimpan & hasil audit Anti-Overclaim diperbarui.' };
    await fetchProducts();
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal memperbarui produk.' };
  } finally {
    submitting.value = false;
  }
}

async function handleReparse(useAi: boolean) {
  if (!selectedProduct.value) return;
  parsingMode.value = useAi ? 'ai' : 'local';
  notice.value = null;
  try {
    const res = await apiRequest<{ product: AffiliateProductItem; note: string }>(
      `/api/affiliate/products/${selectedProduct.value.id}/parse`,
      {
        method: 'POST',
        body: JSON.stringify({ useAi })
      }
    );
    notice.value = { type: 'ok', text: res.data?.note ?? 'Analisis produk selesai diperbarui.' };
    await fetchProducts();
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal menganalisis ulang produk.' };
  } finally {
    parsingMode.value = 'idle';
  }
}

async function onAssetFileSelected(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file || !selectedProduct.value) return;

  uploadingAsset.value = true;
  notice.value = null;
  try {
    const form = new FormData();
    form.append('file', file);
    form.append('role', selectedUploadRole.value);
    const res = await fetch(`/api/affiliate/products/${selectedProduct.value.id}/assets`, {
      method: 'POST',
      credentials: 'include',
      body: form
    });
    const payload = await res.json();
    if (!res.ok || !payload.success) {
      throw new Error(payload.error?.message || 'Gagal mengunggah lampiran produk.');
    }
    notice.value = { type: 'ok', text: `Lampiran "${file.name}" berhasil diunggah ke brankas lokal.` };
    await fetchProducts();
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal mengunggah lampiran.' };
  } finally {
    uploadingAsset.value = false;
    input.value = '';
  }
}

async function handleRemoveAsset(assetId: string) {
  if (!selectedProduct.value) return;
  notice.value = null;
  try {
    await apiRequest(`/api/affiliate/products/${selectedProduct.value.id}/assets/${assetId}`, {
      method: 'DELETE'
    });
    notice.value = { type: 'ok', text: 'Lampiran produk dan berkas fisiknya berhasil dihapus.' };
    await fetchProducts();
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal menghapus lampiran.' };
  }
}

async function handleDeleteProduct(productId: string) {
  notice.value = null;
  try {
    await apiRequest(`/api/affiliate/products/${productId}`, { method: 'DELETE' });
    notice.value = { type: 'ok', text: 'Produk dan seluruh lampirannya berhasil dihapus dari disk lokal.' };
    if (selectedId.value === productId) selectedId.value = '';
    await fetchProducts();
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal menghapus produk.' };
  }
}

onMounted(async () => {
  workspaceStore.setWorkspace('affiliate');
  await fetchProducts();
});
</script>

<template>
  <StudioShell>
    <div class="space-y-6 min-w-0">
      <!-- Header -->
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="space-y-1 max-w-3xl min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-bold studio-badge-ok">
              <ShoppingBag class="w-3.5 h-3.5" />
              <span>AFFILIATE STUDIO | M26C AKTIF</span>
            </span>
            <span class="px-2 py-0.5 rounded font-mono text-[11px] studio-muted" style="border: 1px solid var(--border-color);">
              TikTok Shop | Shopee Video | Tokopedia
            </span>
          </div>
          <h1 class="studio-heading text-2xl md:text-3xl font-bold">{{ copy.affiliateTitle }}</h1>
          <p class="studio-muted text-sm md:text-base">{{ copy.affiliateSubtitle }}</p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-tour="affiliate-add-product"
            class="studio-btn-primary text-xs"
            @click="showCreateForm = !showCreateForm"
          >
            <Plus class="w-4 h-4" />
            <span>{{ showCreateForm ? 'Tutup Form Produk' : 'Tambah Produk Affiliate' }}</span>
          </button>
          <NuxtLink to="/affiliate/ugc" class="studio-btn-secondary text-xs">
            <UserCheck class="w-4 h-4" style="color: var(--accent-bg);" />
            <span>Brankas Talent UGC</span>
          </NuxtLink>
          <NuxtLink to="/affiliate/studio" class="studio-btn-secondary text-xs">
            <Film class="w-4 h-4" style="color: var(--accent-bg);" />
            <span>Studio Video 3-Tier</span>
          </NuxtLink>
          <NuxtLink to="/calendar?workspace=affiliate" class="studio-btn-secondary text-xs">
            <CalendarDays class="w-4 h-4" />
            <span>Kalender</span>
          </NuxtLink>
        </div>
      </div>

      <div
        v-if="notice"
        class="p-3.5 rounded text-sm font-medium"
        :class="notice.type === 'ok' ? 'studio-badge-ok' : notice.type === 'warn' ? 'studio-badge-warn' : 'studio-badge-err'"
        role="status"
      >
        {{ notice.text }}
      </div>

      <!-- Form Tambah Produk Baru -->
      <form
        v-if="showCreateForm"
        class="studio-card p-5 md:p-6 space-y-4"
        @submit.prevent="handleCreateProduct"
      >
        <h2 class="studio-heading text-lg font-bold">Simpan Produk Affiliate Baru</h2>

        <!-- Kotak Smart Paste & Pre-Sanitizer Auto-Fill (Teks Blok / DevTools HTML) -->
        <div
          class="p-4 rounded space-y-3 text-xs"
          style="background: var(--bg-elevated); border: 1.5px dashed var(--accent-bg);"
        >
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="space-y-0.5">
              <p class="font-bold text-sm inline-flex items-center gap-1.5">
                <ClipboardPaste class="w-4 h-4" style="color: var(--accent-bg);" />
                <span>Smart Paste &amp; Auto-Fill Katalog (Teks Blok Halaman / HTML DevTools)</span>
              </p>
              <p class="studio-muted">
                Tempel salinan <strong>Ctrl+A halaman produk</strong> atau <strong>Copy OuterHTML dari DevTools</strong>. Sistem membaca anchor DOM produk (Tokopedia/Shopee/TikTok) dan membersihkan tag <code>&lt;svg&gt;/&lt;style&gt;/&lt;script&gt;</code>, ongkir, &amp; QR terlebih dahulu agar hemat token hingga 99%. <em>Tip: Klik "Lihat Selengkapnya" di deskripsi toko dulu sebelum menyalin agar seluruh spesifikasi terbawa utuh.</em>
              </p>
            </div>
            <button
              v-if="smartPasteRaw || autofillResult"
              type="button"
              class="studio-btn-secondary !min-h-[32px] !px-2.5 text-[11px] shrink-0"
              @click="clearSmartPaste"
            >
              <RotateCcw class="w-3 h-3" />
              <span>Bersihkan</span>
            </button>
          </div>

          <textarea
            id="aff-smart-paste"
            v-model="smartPasteRaw"
            rows="4"
            placeholder="Tempel di sini: blok semua teks halaman TikTok Shop / Shopee / Tokopedia sampai bawah, atau Copy OuterHTML dari DevTools..."
            class="studio-input text-xs font-mono !min-h-[92px]"
          />

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              class="studio-btn-secondary !min-h-[38px] text-xs"
              :disabled="autofillBusy !== 'idle'"
              @click="handleSmartAutofill(false)"
            >
              <Cpu class="w-3.5 h-3.5" style="color: var(--accent-bg);" />
              <span>{{ autofillBusy === 'local' ? 'Menyaring Lokal...' : 'Auto-Fill Cepat ($0 Lokal)' }}</span>
            </button>
            <button
              type="button"
              class="studio-btn-primary !min-h-[38px] text-xs"
              :disabled="autofillBusy !== 'idle'"
              @click="handleSmartAutofill(true)"
            >
              <Sparkles class="w-3.5 h-3.5" />
              <span>{{ autofillBusy === 'ai' ? 'Merapikan via AI...' : 'Rapikan & Auto-Fill via AI BYOK (Hemat Token)' }}</span>
            </button>
            <button
              v-if="autofillResult"
              type="button"
              class="studio-btn-secondary !min-h-[38px] text-xs"
              @click="showSanitizedPreview = !showSanitizedPreview"
            >
              <Eye class="w-3.5 h-3.5" />
              <span>{{ showSanitizedPreview ? 'Tutup Teks Sanitasi' : 'Intip Teks Hasil Sanitasi' }}</span>
            </button>
          </div>

          <div v-if="autofillError" class="p-2.5 rounded studio-badge-err font-medium" role="alert">
            {{ autofillError }}
          </div>

          <!-- Panel Telemetri Hemat Token & Insight Review Kelengkapan -->
          <div v-if="autofillResult" class="space-y-2.5 pt-2" style="border-top: 1px solid var(--border-color);">
            <div class="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
              <span class="px-2 py-0.5 rounded font-bold studio-badge-ok">
                {{ autofillResult.extractionMode === 'ai_byok' ? 'Mode: AI BYOK Hemat Token' : 'Mode: Lokal Deterministik ($0)' }}
              </span>
              <span class="px-2 py-0.5 rounded font-bold" style="background: var(--bg-surface); border: 1px solid var(--border-color);">
                Sanitasi: {{ autofillResult.sanitizationStats.rawChars.toLocaleString('id-ID') }} -&gt; {{ autofillResult.sanitizationStats.sanitizedChars.toLocaleString('id-ID') }} kar (Hemat {{ autofillResult.sanitizationStats.reductionPct }}% / ~{{ autofillResult.sanitizationStats.estimatedTokensSaved.toLocaleString('id-ID') }} token)
              </span>
              <span v-if="autofillResult.sanitizationStats.jsonLdRescued" class="px-2 py-0.5 rounded font-bold studio-badge-ok">
                Meta / DOM Terbaca
              </span>
              <span class="px-2 py-0.5 rounded font-bold" style="background: var(--accent-soft-bg); color: var(--accent-soft-fg);">
                Terisi: {{ autofillResult.filledFields.length }}/9 kolom
              </span>
            </div>

            <div v-if="autofillResult.aiFallbackNote" class="p-2 rounded studio-badge-warn text-[11px] font-medium">
              {{ autofillResult.aiFallbackNote }}
            </div>

            <!-- Insight Kolom Utama Belum Ditemukan (Perlu Dicek) -->
            <div v-if="requiredMissingFields.length > 0" class="p-2.5 rounded studio-badge-warn space-y-1">
              <p class="font-bold inline-flex items-center gap-1">
                <AlertTriangle class="w-3.5 h-3.5 shrink-0" />
                <span>Kolom Utama Perlu Dicek ({{ requiredMissingFields.length }}):</span>
              </p>
              <ul class="list-disc pl-4 space-y-0.5 text-[11px]">
                <li v-for="mf in requiredMissingFields" :key="mf.field">
                  <strong>{{ mf.label }}:</strong> {{ mf.reason }}
                </li>
              </ul>
            </div>

            <!-- Insight Kolom Opsional / Isi Manual dari Halaman Publik (Komisi & Link) -->
            <div
              v-if="optionalMissingFields.length > 0"
              class="p-2.5 rounded space-y-1 text-[11px]"
              style="background: var(--bg-surface); border: 1px solid var(--border-color);"
            >
              <p class="font-semibold">Info Pengisian Manual / Opsional ({{ optionalMissingFields.length }}):</p>
              <ul class="list-disc pl-4 space-y-0.5 studio-muted">
                <li v-for="mf in optionalMissingFields" :key="mf.field">
                  <strong style="color: var(--fg-primary);">{{ mf.label }}:</strong> {{ mf.reason }}
                </li>
              </ul>
            </div>

            <div
              v-for="(ins, idx) in autofillResult.insights.filter((i) => i.severity !== 'missing')"
              :key="idx"
              class="p-2 rounded text-[11px] font-medium"
              :class="ins.severity === 'warn' ? 'studio-badge-err' : 'studio-badge-ok'"
            >
              {{ ins.message }}
            </div>

            <!-- Opsi A: URL Gambar Referensi Terdeteksi dari HTML DevTools -->
            <div
              v-if="autofillResult.referenceImageUrls.length > 0"
              class="p-2.5 rounded space-y-1 text-[11px]"
              style="background: var(--bg-surface); border: 1px solid var(--border-color);"
            >
              <p class="font-bold">URL Foto Referensi Terdeteksi dari HTML DevTools ({{ autofillResult.referenceImageUrls.length }}):</p>
              <p class="studio-muted">Buka/simpan manual jika perlu lalu unggah lokal di panel Lampiran setelah produk tersimpan.</p>
              <div class="flex flex-wrap gap-1.5 pt-0.5">
                <a
                  v-for="(imgUrl, i) in autofillResult.referenceImageUrls"
                  :key="imgUrl"
                  :href="imgUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="px-2 py-0.5 rounded font-mono underline"
                  style="background: var(--bg-elevated);"
                >
                  Foto #{{ i + 1 }}
                </a>
              </div>
            </div>

            <!-- Intip Teks Hasil Sanitasi -->
            <pre
              v-if="showSanitizedPreview"
              class="p-2.5 rounded text-[11px] font-mono whitespace-pre-wrap max-h-48 overflow-y-auto"
              style="background: var(--bg-surface); border: 1px solid var(--border-color);"
            >{{ autofillResult.sanitizedPreviewText }}</pre>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
          <div class="md:col-span-2 space-y-1">
            <label for="aff-new-title" class="flex items-center justify-between gap-1 font-semibold">
              <span>Nama Produk</span>
              <span v-if="isFieldMissing('title')" class="px-1.5 py-0.5 rounded text-[10px] studio-badge-warn">Perlu Cek</span>
              <span v-else-if="isFieldAutoFilled('title')" class="px-1.5 py-0.5 rounded text-[10px] studio-badge-ok">Terisi</span>
            </label>
            <input
              id="aff-new-title"
              v-model="newTitle"
              type="text"
              required
              minlength="2"
              placeholder="Contoh: Serum Niacinamide 5% Brightening 30ml"
              class="studio-input text-xs"
              :style="isFieldMissing('title') ? { borderColor: 'var(--status-warn-fg)' } : {}"
            />
          </div>
          <div class="space-y-1">
            <label for="aff-new-brand" class="flex items-center justify-between gap-1 font-semibold">
              <span>Brand / Toko</span>
              <span v-if="isFieldMissing('brandName')" class="px-1.5 py-0.5 rounded text-[10px] studio-badge-warn">Belum Ada</span>
              <span v-else-if="isFieldAutoFilled('brandName')" class="px-1.5 py-0.5 rounded text-[10px] studio-badge-ok">Terisi</span>
            </label>
            <input
              id="aff-new-brand"
              v-model="newBrand"
              type="text"
              placeholder="Contoh: GlowLab Official"
              class="studio-input text-xs"
              :style="isFieldMissing('brandName') ? { borderColor: 'var(--status-warn-fg)' } : {}"
            />
          </div>
          <div class="space-y-1">
            <label for="aff-new-market" class="flex items-center justify-between gap-1 font-semibold">
              <span>Target Marketplace</span>
              <span v-if="isFieldMissing('marketplace')" class="px-1.5 py-0.5 rounded text-[10px] studio-badge-warn">Cek</span>
              <span v-else-if="isFieldAutoFilled('marketplace')" class="px-1.5 py-0.5 rounded text-[10px] studio-badge-ok">Terisi</span>
            </label>
            <select id="aff-new-market" v-model="newMarketplace" class="studio-input text-xs py-1">
              <option v-for="(lbl, key) in MARKETPLACE_LABELS" :key="key" :value="key">{{ lbl }}</option>
            </select>
          </div>

          <div class="space-y-1">
            <label for="aff-new-cat" class="flex items-center justify-between gap-1 font-semibold">
              <span>Kategori Produk</span>
              <span v-if="isFieldMissing('category')" class="px-1.5 py-0.5 rounded text-[10px] studio-badge-warn">Cek</span>
              <span v-else-if="isFieldAutoFilled('category')" class="px-1.5 py-0.5 rounded text-[10px] studio-badge-ok">Terisi</span>
            </label>
            <select id="aff-new-cat" v-model="newCategory" class="studio-input text-xs py-1">
              <option v-for="(lbl, key) in CATEGORY_LABELS" :key="key" :value="key">{{ lbl }}</option>
            </select>
          </div>
          <div class="space-y-1">
            <label for="aff-new-price" class="flex items-center justify-between gap-1 font-semibold">
              <span>Harga Normal (Rp)</span>
              <span v-if="isFieldMissing('priceIdr')" class="px-1.5 py-0.5 rounded text-[10px] studio-badge-warn">Belum Ada</span>
              <span v-else-if="isFieldAutoFilled('priceIdr')" class="px-1.5 py-0.5 rounded text-[10px] studio-badge-ok">Terisi</span>
            </label>
            <input
              id="aff-new-price"
              v-model="newPriceIdr"
              type="text"
              inputmode="numeric"
              placeholder="89000"
              class="studio-input text-xs font-mono"
              :style="isFieldMissing('priceIdr') ? { borderColor: 'var(--status-warn-fg)' } : {}"
            />
          </div>
          <div class="space-y-1">
            <label for="aff-new-promo" class="flex items-center justify-between gap-1 font-semibold">
              <span>Harga Promo (Rp, Opsional)</span>
              <span v-if="isFieldAutoFilled('promoPriceIdr')" class="px-1.5 py-0.5 rounded text-[10px] studio-badge-ok">Terisi</span>
            </label>
            <input id="aff-new-promo" v-model="newPromoPriceIdr" type="text" inputmode="numeric" placeholder="69000" class="studio-input text-xs font-mono" />
          </div>
          <div class="space-y-1">
            <label for="aff-new-comm" class="flex items-center justify-between gap-1 font-semibold">
              <span>Komisi Affiliate (%)</span>
              <span v-if="isFieldMissing('commissionPct')" class="px-1.5 py-0.5 rounded text-[10px] studio-badge-warn">Isi Manual</span>
              <span v-else-if="isFieldAutoFilled('commissionPct')" class="px-1.5 py-0.5 rounded text-[10px] studio-badge-ok">Terisi</span>
            </label>
            <input
              id="aff-new-comm"
              v-model="newCommissionPct"
              type="text"
              inputmode="decimal"
              placeholder="12"
              class="studio-input text-xs font-mono"
              :style="isFieldMissing('commissionPct') ? { borderColor: 'var(--status-warn-fg)' } : {}"
            />
            <div class="flex flex-wrap items-center gap-1 pt-0.5" aria-label="Preset cepat komisi affiliate">
              <span class="text-[10px] studio-muted">Cepat:</span>
              <button
                v-for="pct in COMMISSION_PRESETS"
                :key="pct"
                type="button"
                class="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold transition-colors"
                :style="
                  newCommissionPct === pct
                    ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' }
                    : { background: 'var(--bg-elevated)', color: 'var(--fg-secondary)', border: '1px solid var(--border-color)' }
                "
                @click="newCommissionPct = pct"
              >
                {{ pct }}%
              </button>
            </div>
          </div>
        </div>

        <div class="space-y-1 text-xs">
          <label for="aff-new-url" class="flex items-center justify-between gap-1 font-semibold">
            <span>Link Produk Marketplace (Opsional, untuk Referensi Sendiri)</span>
            <span v-if="isFieldMissing('productUrl')" class="px-1.5 py-0.5 rounded text-[10px] studio-badge-warn">Opsional Kosong</span>
            <span v-else-if="isFieldAutoFilled('productUrl')" class="px-1.5 py-0.5 rounded text-[10px] studio-badge-ok">Terisi</span>
          </label>
          <input
            id="aff-new-url"
            v-model="newProductUrl"
            type="text"
            placeholder="https://shop.tiktok.com/... atau https://shopee.co.id/..."
            class="studio-input text-xs"
            :style="isFieldMissing('productUrl') ? { borderColor: 'var(--status-warn-fg)' } : {}"
          />
        </div>

        <div class="space-y-1 text-xs">
          <label for="aff-new-desc" class="flex items-center justify-between gap-1 font-semibold">
            <span>Deskripsi &amp; Informasi Produk (Tempel dari Halaman Toko)</span>
            <span v-if="isFieldMissing('rawDescription')" class="px-1.5 py-0.5 rounded text-[10px] studio-badge-warn">Perlu Cek</span>
            <span v-else-if="isFieldAutoFilled('rawDescription')" class="px-1.5 py-0.5 rounded text-[10px] studio-badge-ok">Terisi</span>
          </label>
          <textarea
            id="aff-new-desc"
            v-model="newDescription"
            required
            minlength="10"
            rows="4"
            placeholder="Tempel manfaat utama, bahan/spesifikasi, ukuran, cara pakai, dan promo. Sistem otomatis mengekstrak USP + memeriksa klaim overclaim ($0 lokal)."
            class="studio-input text-xs !min-h-[110px]"
            :style="isFieldMissing('rawDescription') ? { borderColor: 'var(--status-warn-fg)' } : {}"
          />
        </div>

        <div class="flex flex-wrap gap-2">
          <button type="submit" class="studio-btn-primary text-xs" :disabled="submitting">
            <Save class="w-4 h-4" />
            <span>{{ submitting ? 'Menyimpan...' : 'Simpan & Analisis Otomatis ($0)' }}</span>
          </button>
          <button type="button" class="studio-btn-secondary text-xs" @click="showCreateForm = false">Batal</button>
        </div>
      </form>

      <!-- Bar Filter -->
      <section class="studio-card p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div class="relative">
          <Search class="w-3.5 h-3.5 studio-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            v-model="searchText"
            type="text"
            placeholder="Cari nama produk / brand..."
            class="studio-input !min-h-[38px] text-xs pl-8"
            @keyup.enter="fetchProducts"
          />
        </div>
        <select v-model="filterMarketplace" class="studio-input !min-h-[38px] text-xs py-1" @change="fetchProducts">
          <option value="all">Semua Marketplace</option>
          <option v-for="(lbl, key) in MARKETPLACE_LABELS" :key="key" :value="key">{{ lbl }}</option>
        </select>
        <select v-model="filterCategory" class="studio-input !min-h-[38px] text-xs py-1" @change="fetchProducts">
          <option value="all">Semua Kategori</option>
          <option v-for="(lbl, key) in CATEGORY_LABELS" :key="key" :value="key">{{ lbl }}</option>
        </select>
        <button type="button" class="studio-btn-secondary !min-h-[38px] text-xs" :disabled="loading" @click="fetchProducts">
          <RefreshCw class="w-3.5 h-3.5" :class="{ 'animate-spin': loading }" />
          <span>Segarkan Daftar</span>
        </button>
      </section>

      <!-- State Kosong -->
      <section v-if="!loading && products.length === 0" class="studio-card p-8 text-center space-y-3">
        <ShoppingBag class="w-10 h-10 mx-auto studio-muted" />
        <h2 class="studio-heading text-lg font-bold">Brankas Produk Affiliate Masih Kosong</h2>
        <p class="text-sm studio-muted max-w-lg mx-auto">
          Tambahkan produk TikTok Shop, Shopee Video, atau Tokopedia pertama Anda beserta deskripsi &amp; foto/video produknya. Sistem otomatis memeriksa klaim overclaim dan menyiapkan 7 sudut konten harian secara gratis ($0).
        </p>
        <div class="flex flex-wrap justify-center gap-2 pt-1">
          <button type="button" class="studio-btn-primary text-xs" @click="showCreateForm = true">
            <Plus class="w-4 h-4" />
            <span>Tambah Produk Pertama</span>
          </button>
          <NuxtLink to="/affiliate/ugc" class="studio-btn-secondary text-xs">
            <UserCheck class="w-4 h-4" />
            <span>Siapkan Profil Talent UGC</span>
          </NuxtLink>
        </div>
      </section>

      <!-- Master-Detail Layout Brankas Produk -->
      <div v-else-if="selectedProduct" class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <!-- Daftar Produk (Kiri) -->
        <aside class="lg:col-span-4 space-y-2.5">
          <button
            v-for="prod in products"
            :key="prod.id"
            type="button"
            class="w-full text-left studio-card p-4 space-y-2 transition-all"
            :style="
              selectedProduct.id === prod.id
                ? { borderColor: 'var(--accent-bg)', boxShadow: '0 0 0 1.5px var(--accent-bg)' }
                : {}
            "
            @click="selectProduct(prod)"
          >
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <span class="px-2 py-0.5 rounded font-mono text-[10px] font-bold" style="background: var(--accent-soft-bg); color: var(--accent-soft-fg);">
                {{ MARKETPLACE_LABELS[prod.marketplace] }}
              </span>
              <span
                class="px-2 py-0.5 rounded text-[10px] font-bold"
                :class="riskBadgeClass(prod.parsedBrief?.overclaimAudit.riskLevel)"
              >
                {{ riskLabel(prod.parsedBrief?.overclaimAudit.riskLevel) }}
              </span>
            </div>
            <p class="studio-heading font-bold text-sm leading-snug break-words">{{ prod.title }}</p>
            <div class="flex items-center justify-between text-xs studio-muted font-mono">
              <span>{{ formatRupiah(prod.effectivePriceIdr) }}</span>
              <span v-if="prod.estimatedCommissionIdr" style="color: var(--accent-bg);" class="font-bold">
                +{{ formatRupiah(prod.estimatedCommissionIdr) }}/order
              </span>
            </div>
            <p class="text-[11px] studio-muted">
              {{ prod.assets.length }} lampiran | {{ CATEGORY_LABELS[prod.category] }}
            </p>
          </button>
        </aside>

        <!-- Detail Produk Terpilih (Kanan) -->
        <section class="lg:col-span-8 space-y-5 min-w-0">
          <!-- 1. Ringkasan Finansial & Kalkulator Komisi Transparan -->
          <div class="studio-card p-5 space-y-4">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 class="studio-heading text-xl font-bold">{{ selectedProduct.title }}</h2>
                <p class="text-xs studio-muted">
                  {{ selectedProduct.brandName || 'Tanpa Nama Brand' }} | {{ MARKETPLACE_LABELS[selectedProduct.marketplace] }} | {{ CATEGORY_LABELS[selectedProduct.category] }}
                </p>
              </div>
              <button
                type="button"
                class="studio-btn-secondary !min-h-[36px] text-xs studio-muted"
                @click="handleDeleteProduct(selectedProduct.id)"
              >
                <Trash2 class="w-3.5 h-3.5" />
                <span>Hapus Produk</span>
              </button>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div class="p-3 rounded" style="background: var(--bg-elevated);">
                <p class="studio-muted text-[11px]">Harga Efektif</p>
                <p class="font-mono font-bold text-sm mt-0.5">{{ formatRupiah(selectedProduct.effectivePriceIdr) }}</p>
                <p v-if="selectedProduct.discountPct" class="text-[10px] studio-badge-ok inline-block px-1.5 rounded mt-0.5">
                  Hemat {{ selectedProduct.discountPct }}%
                </p>
              </div>
              <div class="p-3 rounded" style="background: var(--bg-elevated);">
                <p class="studio-muted text-[11px]">Est. Komisi / Order</p>
                <p class="font-mono font-bold text-sm mt-0.5" style="color: var(--accent-bg);">
                  {{ formatRupiah(selectedProduct.estimatedCommissionIdr) }}
                </p>
                <p class="text-[10px] studio-muted">{{ selectedProduct.commissionPct ?? 0 }}% komisi</p>
              </div>
              <div class="p-3 rounded" style="background: var(--bg-elevated);">
                <p class="studio-muted text-[11px]">Simulasi 10 Order</p>
                <p class="font-mono font-bold text-sm mt-0.5">
                  {{ selectedProduct.estimatedCommissionIdr ? formatRupiah(selectedProduct.estimatedCommissionIdr * 10) : '-' }}
                </p>
                <p class="text-[10px] studio-muted">Rumus: 10 x komisi</p>
              </div>
              <div class="p-3 rounded" style="background: var(--bg-elevated);">
                <p class="studio-muted text-[11px]">Simulasi 50 Order</p>
                <p class="font-mono font-bold text-sm mt-0.5">
                  {{ selectedProduct.estimatedCommissionIdr ? formatRupiah(selectedProduct.estimatedCommissionIdr * 50) : '-' }}
                </p>
                <p class="text-[10px] studio-muted">Rumus: 50 x komisi</p>
              </div>
            </div>
          </div>

          <!-- 2. Audit Anti-Overclaim & Parser Produk ($0 + Opt-In AI) -->
          <div class="studio-card p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <ShieldCheck
                  v-if="selectedProduct.parsedBrief?.overclaimAudit.riskLevel === 'safe'"
                  class="w-5 h-5"
                  style="color: var(--status-ok-fg);"
                />
                <ShieldAlert v-else class="w-5 h-5" style="color: var(--status-err-fg);" />
                <h3 class="studio-heading text-base font-bold">Audit Anti-Overclaim &amp; Intisari Produk</h3>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  class="studio-btn-secondary !min-h-[36px] text-xs"
                  :disabled="parsingMode !== 'idle'"
                  @click="handleReparse(false)"
                >
                  <Cpu class="w-3.5 h-3.5" />
                  <span>{{ parsingMode === 'local' ? 'Menganalisis...' : 'Analisis Lokal ($0)' }}</span>
                </button>
                <button
                  type="button"
                  class="studio-btn-primary !min-h-[36px] text-xs"
                  :disabled="parsingMode !== 'idle'"
                  @click="handleReparse(true)"
                >
                  <Sparkles class="w-3.5 h-3.5" />
                  <span>{{ parsingMode === 'ai' ? 'Memanggil AI...' : 'Perdalam AI BYOK' }}</span>
                </button>
              </div>
            </div>

            <template v-if="selectedProduct.parsedBrief">
              <div
                class="p-3.5 rounded text-xs space-y-2"
                :class="riskBadgeClass(selectedProduct.parsedBrief.overclaimAudit.riskLevel)"
              >
                <p class="font-bold flex items-center gap-1.5">
                  <CheckCircle2 v-if="selectedProduct.parsedBrief.overclaimAudit.riskLevel === 'safe'" class="w-4 h-4 shrink-0" />
                  <AlertTriangle v-else class="w-4 h-4 shrink-0" />
                  <span>{{ selectedProduct.parsedBrief.overclaimAudit.safeSummary }}</span>
                </p>

                <ul v-if="selectedProduct.parsedBrief.overclaimAudit.flags.length > 0" class="space-y-1.5 pt-1">
                  <li
                    v-for="(flag, idx) in selectedProduct.parsedBrief.overclaimAudit.flags"
                    :key="idx"
                    class="p-2 rounded text-[11px] space-y-0.5"
                    style="background: var(--bg-surface); color: var(--text-primary);"
                  >
                    <p class="font-bold">
                      Frasa terdeteksi: <span class="font-mono">"{{ flag.term }}"</span>
                    </p>
                    <p class="studio-muted">{{ flag.reason }}</p>
                    <p class="font-semibold" style="color: var(--accent-bg);">{{ flag.safeRewrite }}</p>
                  </li>
                </ul>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div class="p-3.5 rounded space-y-1.5" style="background: var(--bg-elevated);">
                  <p class="font-bold">Keunggulan Utama (USP)</p>
                  <ul class="list-disc pl-4 space-y-1 studio-muted">
                    <li v-for="(u, idx) in selectedProduct.parsedBrief.uspPoints" :key="idx">{{ u }}</li>
                  </ul>
                </div>
                <div class="p-3.5 rounded space-y-1.5" style="background: var(--bg-elevated);">
                  <p class="font-bold">Masalah Pembeli &amp; Target Audiens</p>
                  <p class="font-medium">{{ selectedProduct.parsedBrief.targetBuyer }}</p>
                  <ul class="list-disc pl-4 space-y-1 studio-muted">
                    <li v-for="(p, idx) in selectedProduct.parsedBrief.painPoints" :key="idx">{{ p }}</li>
                  </ul>
                </div>
              </div>

              <!-- 7 Sudut Konten Harian -->
              <div class="space-y-2">
                <div class="flex items-center justify-between flex-wrap gap-1">
                  <p class="font-bold text-xs uppercase tracking-wider studio-muted">
                    7 Sudut Konten Sprint Harian (Siap Dipakai Generator 3-Tier M26D)
                  </p>
                  <span class="font-mono text-[10px] studio-muted">
                    Sumber: {{ selectedProduct.parsedBrief.extractionMode === 'ai_byok' ? 'AI BYOK + Guard' : 'Lokal ($0)' }}
                  </span>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                  <div
                    v-for="angle in selectedProduct.parsedBrief.hookAngles7Days"
                    :key="angle.dayNumber"
                    class="p-3 rounded space-y-1"
                    style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
                  >
                    <p class="font-bold text-[11px]" style="color: var(--accent-bg);">{{ angle.angleLabel }}</p>
                    <p class="font-medium leading-snug">"{{ angle.hookLine }}"</p>
                    <p class="text-[11px] studio-muted">CTA: {{ angle.ctaLine }}</p>
                  </div>
                </div>
              </div>
            </template>
          </div>

          <!-- 3. Lampiran File Produk (Foto & Video Lokal) -->
          <div class="studio-card p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 class="studio-heading text-base font-bold">Lampiran Foto &amp; Video Produk ({{ selectedProduct.assets.length }}/20)</h3>
                <p class="text-xs studio-muted">Disimpan lokal di <code>storage/affiliate/products/</code>. Video produk otomatis dicek FFprobe.</p>
              </div>
              <div class="flex flex-wrap items-center gap-2 text-xs">
                <select v-model="selectedUploadRole" class="studio-input !w-auto !min-h-[38px] text-xs py-1">
                  <option v-for="(lbl, key) in ASSET_ROLE_LABELS" :key="key" :value="key">{{ lbl }}</option>
                </select>
                <label class="studio-btn-primary !min-h-[38px] text-xs cursor-pointer">
                  <Upload class="w-3.5 h-3.5" />
                  <span>{{ uploadingAsset ? 'Mengunggah...' : 'Unggah Berkas' }}</span>
                  <input
                    type="file"
                    class="sr-only"
                    :accept="selectedUploadRole === 'product_video' ? 'video/mp4,video/quicktime,video/webm,.mkv' : 'image/jpeg,image/png,image/webp'"
                    :disabled="uploadingAsset"
                    @change="onAssetFileSelected"
                  />
                </label>
              </div>
            </div>

            <div v-if="selectedProduct.assets.length === 0" class="p-4 rounded text-center text-xs studio-muted" style="border: 1px dashed var(--border-color);">
              Belum ada lampiran produk. Unggah foto produk (.jpg/.png/.webp) atau video demo (.mp4/.mov) agar siap dipakai generator video M26D.
            </div>

            <div v-else class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              <article
                v-for="asset in selectedProduct.assets"
                :key="asset.id"
                class="rounded overflow-hidden flex flex-col justify-between"
                style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
              >
                <div class="aspect-video bg-black/20 flex items-center justify-center overflow-hidden">
                  <video
                    v-if="asset.role === 'product_video'"
                    :src="asset.previewUrl"
                    controls
                    preload="metadata"
                    class="w-full h-full object-contain"
                  />
                  <img
                    v-else
                    :src="asset.previewUrl"
                    :alt="asset.originalFilename"
                    class="w-full h-full object-cover"
                  />
                </div>
                <div class="p-2.5 text-[11px] space-y-1">
                  <div class="flex items-center justify-between gap-1">
                    <span class="inline-flex items-center gap-1 font-bold" style="color: var(--accent-bg);">
                      <Film v-if="asset.role === 'product_video'" class="w-3 h-3" />
                      <ImageIcon v-else class="w-3 h-3" />
                      <span>{{ ASSET_ROLE_LABELS[asset.role] }}</span>
                    </span>
                    <button
                      type="button"
                      class="studio-muted hover:opacity-80"
                      aria-label="Hapus lampiran"
                      @click="handleRemoveAsset(asset.id)"
                    >
                      <Trash2 class="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p class="truncate font-medium" :title="asset.originalFilename">{{ asset.originalFilename }}</p>
                  <p class="font-mono text-[10px] studio-muted">
                    {{ formatSizeMb(asset.fileSizeBytes) }}
                    <template v-if="asset.durationSec"> | {{ asset.durationSec }}s ({{ asset.width }}x{{ asset.height }})</template>
                  </p>
                </div>
              </article>
            </div>
          </div>

          <!-- 4. Editor Detail & Deskripsi Produk -->
          <form class="studio-card p-5 space-y-3 text-xs" @submit.prevent="handleSaveProduct">
            <h3 class="studio-heading text-base font-bold">Sunting Informasi &amp; Deskripsi Produk</h3>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="space-y-1">
                <label class="block font-semibold">Nama Produk</label>
                <input v-model="editTitle" type="text" required class="studio-input text-xs" />
              </div>
              <div class="space-y-1">
                <label class="block font-semibold">Brand / Toko</label>
                <input v-model="editBrand" type="text" class="studio-input text-xs" />
              </div>
              <div class="space-y-1">
                <label class="block font-semibold">Marketplace Target</label>
                <select v-model="editMarketplace" class="studio-input text-xs py-1">
                  <option v-for="(lbl, key) in MARKETPLACE_LABELS" :key="key" :value="key">{{ lbl }}</option>
                </select>
              </div>
              <div class="space-y-1">
                <label class="block font-semibold">Kategori</label>
                <select v-model="editCategory" class="studio-input text-xs py-1">
                  <option v-for="(lbl, key) in CATEGORY_LABELS" :key="key" :value="key">{{ lbl }}</option>
                </select>
              </div>
              <div class="space-y-1">
                <label class="block font-semibold">Harga Normal (Rp)</label>
                <input v-model="editPriceIdr" type="text" inputmode="numeric" class="studio-input text-xs font-mono" />
              </div>
              <div class="space-y-1">
                <label class="block font-semibold">Harga Promo (Rp)</label>
                <input v-model="editPromoPriceIdr" type="text" inputmode="numeric" class="studio-input text-xs font-mono" />
              </div>
              <div class="space-y-1">
                <label class="block font-semibold">Komisi (%)</label>
                <input v-model="editCommissionPct" type="text" inputmode="decimal" class="studio-input text-xs font-mono" />
              </div>
              <div class="space-y-1">
                <label class="block font-semibold">Tautan Produk (Opsional)</label>
                <input v-model="editProductUrl" type="text" class="studio-input text-xs" />
              </div>
            </div>
            <div class="space-y-1">
              <label class="block font-semibold">Deskripsi Lengkap Produk</label>
              <textarea v-model="editDescription" rows="4" required class="studio-input text-xs !min-h-[100px]" />
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span class="text-[11px] studio-muted">Tahap berikutnya: Generator Video 3-Tier hadir di M26D &amp; Tim Audit Virtual di M26E.</span>
              <button type="submit" class="studio-btn-primary text-xs" :disabled="submitting">
                <Save class="w-4 h-4" />
                <span>{{ submitting ? 'Menyimpan...' : 'Simpan Perubahan' }}</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  </StudioShell>
</template>
