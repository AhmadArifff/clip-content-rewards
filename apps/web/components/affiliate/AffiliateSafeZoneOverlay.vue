<script setup lang="ts">
import { Heart, MessageCircle, Share2, ShoppingBag, ShoppingCart, Tag } from 'lucide-vue-next';

defineProps<{
  mode: 'off' | 'tiktok_shop' | 'shopee_video' | 'tokopedia';
}>();
</script>

<template>
  <div
    v-if="mode !== 'off'"
    class="pointer-events-none absolute inset-0 z-10 overflow-hidden select-none text-white"
    aria-hidden="true"
  >
    <!-- TIKTOK SHOP: Safe-Zone + Anchor Keranjang Kuning Kiri Bawah -->
    <template v-if="mode === 'tiktok_shop'">
      <div
        class="absolute top-0 left-0 right-0 flex items-center justify-center text-[9px] font-bold"
        style="height: 9%; background: rgba(244, 63, 94, 0.22); border-bottom: 1px dashed rgba(253, 164, 175, 0.85);"
      >
        <span>Top Bar TikTok (0%-9%)</span>
      </div>

      <!-- Zona Aman Teks & Produk di Atas Keranjang Kuning -->
      <div
        class="absolute rounded border border-dashed flex items-end justify-start p-1.5"
        style="top: 10%; left: 3%; right: 20%; bottom: 35%; border-color: rgba(16, 185, 129, 0.9); background: rgba(16, 185, 129, 0.06);"
      >
        <span
          class="px-1.5 py-0.5 rounded text-[8.5px] font-mono font-bold uppercase"
          style="background: rgba(6, 78, 59, 0.92); color: #a7f3d0;"
        >
          Safe-Zone TikTok Shop
        </span>
      </div>

      <!-- Rail Aksi Kanan -->
      <div
        class="absolute right-1.5 rounded flex flex-col items-center justify-around py-2 px-1"
        style="top: 38%; bottom: 12%; width: 16%; background: rgba(244, 63, 94, 0.22); border: 1px dashed rgba(253, 164, 175, 0.85);"
      >
        <Heart class="w-3.5 h-3.5" />
        <MessageCircle class="w-3.5 h-3.5" />
        <Share2 class="w-3.5 h-3.5" />
      </div>

      <!-- Zona Merah Eksklusif Keranjang Kuning & Caption -->
      <div
        class="absolute left-0 bottom-0 px-2.5 pt-1.5 pb-6 flex flex-col justify-start gap-1"
        style="width: 82%; height: 34%; background: rgba(244, 63, 94, 0.24); border-top: 1px dashed rgba(253, 164, 175, 0.9);"
      >
        <div
          class="inline-flex items-center gap-1.5 px-2 py-1 rounded text-[9px] font-bold w-fit"
          style="background: rgba(250, 204, 21, 0.92); color: #111827;"
        >
          <ShoppingCart class="w-3 h-3 shrink-0" />
          <span>Keranjang Kuning (Jangan Tutup Area Ini!)</span>
        </div>
        <span class="text-[8.5px] opacity-90">Caption produk, @kreator &amp; audio bawah layar</span>
      </div>
    </template>

    <!-- SHOPEE VIDEO: Safe-Zone + Kartu Produk Oranye Kiri Bawah -->
    <template v-else-if="mode === 'shopee_video'">
      <div
        class="absolute top-0 left-0 right-0 flex items-center justify-center text-[9px] font-bold"
        style="height: 9%; background: rgba(244, 63, 94, 0.22); border-bottom: 1px dashed rgba(253, 164, 175, 0.85);"
      >
        <span>Top Bar Shopee Video (0%-9%)</span>
      </div>

      <div
        class="absolute rounded border border-dashed flex items-end justify-start p-1.5"
        style="top: 10%; left: 3%; right: 20%; bottom: 37%; border-color: rgba(16, 185, 129, 0.9); background: rgba(16, 185, 129, 0.06);"
      >
        <span
          class="px-1.5 py-0.5 rounded text-[8.5px] font-mono font-bold uppercase"
          style="background: rgba(6, 78, 59, 0.92); color: #a7f3d0;"
        >
          Safe-Zone Shopee Video
        </span>
      </div>

      <div
        class="absolute right-1.5 rounded flex flex-col items-center justify-around py-2 px-1"
        style="top: 40%; bottom: 12%; width: 16%; background: rgba(244, 63, 94, 0.22); border: 1px dashed rgba(253, 164, 175, 0.85);"
      >
        <Heart class="w-3.5 h-3.5" />
        <Tag class="w-3.5 h-3.5" />
        <Share2 class="w-3.5 h-3.5" />
      </div>

      <div
        class="absolute left-0 bottom-0 px-2.5 pt-1.5 pb-6 flex flex-col justify-start gap-1"
        style="width: 82%; height: 36%; background: rgba(244, 63, 94, 0.24); border-top: 1px dashed rgba(253, 164, 175, 0.9);"
      >
        <div
          class="inline-flex items-center gap-1.5 px-2 py-1 rounded text-[9px] font-bold w-fit"
          style="background: rgba(249, 115, 22, 0.95); color: #ffffff;"
        >
          <ShoppingBag class="w-3 h-3 shrink-0" />
          <span>Kartu Produk Oranye &amp; Voucher (Area Terlarang Teks)</span>
        </div>
        <span class="text-[8.5px] opacity-90">Nama toko, caption &amp; tombol Beli Sekarang</span>
      </div>
    </template>

    <!-- TOKOPEDIA VIDEO: Safe-Zone + Banner Produk Hijau Bawah -->
    <template v-else>
      <div
        class="absolute top-0 left-0 right-0 flex items-center justify-center text-[9px] font-bold"
        style="height: 8%; background: rgba(244, 63, 94, 0.22); border-bottom: 1px dashed rgba(253, 164, 175, 0.85);"
      >
        <span>Top Bar Tokopedia Video</span>
      </div>

      <div
        class="absolute rounded border border-dashed flex items-end justify-start p-1.5"
        style="top: 9%; left: 3%; right: 16%; bottom: 33%; border-color: rgba(16, 185, 129, 0.9); background: rgba(16, 185, 129, 0.06);"
      >
        <span
          class="px-1.5 py-0.5 rounded text-[8.5px] font-mono font-bold uppercase"
          style="background: rgba(6, 78, 59, 0.92); color: #a7f3d0;"
        >
          Safe-Zone Tokopedia
        </span>
      </div>

      <div
        class="absolute left-0 right-0 bottom-0 px-2.5 pt-2 pb-6 flex flex-col justify-start gap-1"
        style="height: 32%; background: rgba(244, 63, 94, 0.24); border-top: 1px dashed rgba(253, 164, 175, 0.9);"
      >
        <div
          class="inline-flex items-center gap-1.5 px-2 py-1 rounded text-[9px] font-bold w-fit"
          style="background: rgba(3, 172, 14, 0.94); color: #ffffff;"
        >
          <ShoppingBag class="w-3 h-3 shrink-0" />
          <span>Banner Produk Hijau Tokopedia (Area Terlarang Teks)</span>
        </div>
        <span class="text-[8.5px] opacity-90">Kartu produk, harga promo &amp; tombol Keranjang</span>
      </div>
    </template>
  </div>
</template>
