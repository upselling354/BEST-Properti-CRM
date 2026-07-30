import { DocumentTemplate } from "../types/document";

export const initialDocumentTemplates: DocumentTemplate[] = [
  {
    id: "tpl-mkt-01",
    code: "MKT-01",
    title: "Tanda Terima Pembayaran UTJ (Uang Tanda Jadi)",
    category: "Tanda Terima",
    version: "v1.0",
    description: "Tanda terima pembayaran Uang Tanda Jadi (UTJ / Booking Fee) konsumen lengkap dengan syarat & ketentuan UTJ.",
    companyName: "ARCADIA TOWNHOUSE CIMAHI",
    projectName: "Arcadia Townhouse Cimahi",
    autoNumberFormat: "{000}/ UTJ / ARC / {ROMAN_MONTH} / {YYYY}",
    placeholders: [
      "no_dokumen",
      "panggilan_konsumen",
      "nama_konsumen",
      "uang_jumlah_rp",
      "terbilang_uang",
      "is_rumah",
      "is_ruko",
      "unit_blok",
      "nama_cluster",
      "no_spkb",
      "tanggal_dokumen",
      "nama_kasir_sales",
      "jabatan_penerima",
      "is_materai"
    ],
    defaultContentHtml: `
<div class="document-page p-8 max-w-3xl mx-auto bg-white text-slate-900 border border-slate-200 shadow-md rounded-md font-sans text-xs leading-relaxed">
  <!-- Header Banner -->
  <div class="bg-black text-white px-6 py-2 flex justify-between items-center mb-4">
    <div>
      <h1 class="text-xl font-extrabold tracking-wider">TANDA TERIMA</h1>
      <p class="text-sm font-semibold tracking-wide">PEMBAYARAN UTJ (Uang Tanda Jadi)</p>
    </div>
    <div class="bg-black border border-white/40 px-3 py-1 font-mono font-bold text-sm">
      MKT - 01
    </div>
  </div>

  <div class="border-t border-b border-black py-2 mb-4 space-y-2">
    <div class="grid grid-cols-12 gap-2">
      <div class="col-span-3 font-semibold">Telah terima dari</div>
      <div class="col-span-9 flex items-center gap-1 font-bold">
        : <span>{{panggilan_konsumen}}</span> <span class="uppercase underline decoration-1">{{nama_konsumen}}</span>
      </div>
    </div>

    <div class="grid grid-cols-12 gap-2">
      <div class="col-span-3 font-semibold">Uang sejumlah</div>
      <div class="col-span-9 font-black text-sm flex items-center gap-1">
        : <span class="bg-slate-100 px-2 py-0.5 border border-slate-300 rounded-sm">{{uang_jumlah_rp}}</span>
      </div>
    </div>

    <div class="grid grid-cols-12 gap-2">
      <div class="col-span-3 font-semibold">Terbilang</div>
      <div class="col-span-9 italic font-semibold text-slate-800">
        : {{terbilang_uang}}
      </div>
    </div>

    <div class="grid grid-cols-12 gap-2">
      <div class="col-span-3 font-semibold">Untuk Pembayaran</div>
      <div class="col-span-9">
        : Uang Tanda Jadi pembelian 1 unit [ {{is_rumah}} ] Rumah [ {{is_ruko}} ] Ruko 
        Blok <span class="font-bold underline">{{unit_blok}}</span>, di Cluster <span class="font-bold underline">{{nama_cluster}}</span>
      </div>
    </div>

    <div class="grid grid-cols-12 gap-2">
      <div class="col-span-3 font-semibold">Keterangan</div>
      <div class="col-span-9 text-[11px] space-y-1">
        <p>: - Tanda Terima ini merupakan bagian yang tidak terpisahkan dari SPKB (Surat Pesanan Kavling & Bangunan) No. <span class="font-bold">{{no_spkb}}</span></p>
        <p>&nbsp; - Apabila terjadi pembatalan transaksi dengan alasan apapun, UTJ ini tidak bisa dikembalikan, dan sepenuhnya menjadi hak Penjual sebagai sanksi pembatalan.</p>
        <p>&nbsp; - Selambat-lambatnya dalam waktu 7 hari sejak pembayaran UTJ ini, pembeli harus datang ke kantor pemasaran untuk menandatangani SKJB (Surat Kesepakatan Jual Beli) sekaligus membayarkan angsuran uang muka ke-1.</p>
        <p>&nbsp; - Apabila pembeli lalai menjalankan kewajiban penandatanganan SKJB tersebut, maka segala hak dan kewajiban yang tertulis dalam SKJB tersebut secara otomatis tetap berlaku dan mengikat penjual dan pembeli.</p>
      </div>
    </div>
  </div>

  <div class="grid grid-cols-2 gap-8 mt-6 pt-2">
    <div>
      <p class="font-semibold text-[10px] text-slate-500">Keterangan Materai:</p>
      <div class="flex items-center gap-4 text-[11px] mt-1">
        <label class="flex items-center gap-1"><span class="font-bold">{{is_materai}}</span> Bermaterai / Tanpa Materai</label>
      </div>
    </div>
    <div class="text-right">
      <p>Cimahi, <span class="font-semibold">{{tanggal_dokumen}}</span></p>
      <p class="font-bold">a/n ARCADIA TOWNHOUSE</p>
      
      <div class="h-16 my-2 flex items-center justify-end">
        <div class="border border-dashed border-slate-300 text-slate-400 text-[10px] px-4 py-2 rounded">
          [ Area Tanda Tangan Digital ]
        </div>
      </div>

      <div class="text-right">
        <p class="font-bold underline uppercase">{{nama_kasir_sales}}</p>
        <p class="text-[10px] text-slate-600">Jabatan: [ {{jabatan_penerima}} ] Kasir / Sales</p>
      </div>
    </div>
  </div>

  <!-- Footer Office Address -->
  <div class="mt-8 pt-3 border-t border-slate-300 text-center text-[10px] bg-slate-100 p-2 rounded">
    <p class="font-bold uppercase text-slate-800">Alamat Kantor Pemasaran :</p>
    <p>ARCADIA TOWNHOUSE, Jalan Somawinata, Tanimulya, Ngamprah, KBB</p>
    <p>Telp. +62 821-1471-8786 &nbsp;|&nbsp; Email: arcadiatownhousecimahi@gmail.com</p>
  </div>
</div>
`,
    isActive: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-07-30T00:00:00.000Z"
  },
  {
    id: "tpl-kuitansi-01",
    code: "KUITANSI-01",
    title: "Kuitansi Pembayaran Resmi Gabungan",
    category: "Kuitansi",
    version: "v1.0",
    description: "Kuitansi penerimaan pembayaran resmi gabungan dari semua pembayaran yang sudah dilakukan oleh pembeli.",
    companyName: "PT ARCADIA TOWNHOUSE CIMAHI",
    projectName: "Arcadia Townhouse Cimahi",
    autoNumberFormat: "{0000}/ KW / ARC / {YYYY}",
    placeholders: [
      "nama_pt",
      "nama_proyek",
      "no_dokumen",
      "panggilan_konsumen",
      "nama_konsumen",
      "uang_jumlah_rp",
      "terbilang_uang",
      "untuk_pembayaran",
      "is_rumah",
      "is_ruko",
      "nama_komplek",
      "nama_cluster",
      "unit_blok",
      "kota_proyek",
      "tanggal_dokumen",
      "nama_direktur"
    ],
    defaultContentHtml: `
<div class="document-page p-8 max-w-3xl mx-auto bg-white text-slate-900 border border-slate-200 shadow-md rounded-md font-sans text-xs leading-relaxed">
  <div class="flex justify-between items-start mb-4">
    <div class="bg-black text-white px-8 py-2 font-black text-2xl tracking-widest uppercase">
      KUITANSI
    </div>
    <div class="text-right">
      <p class="text-sm font-bold text-red-600">No : <span class="font-mono text-base">{{no_dokumen}}</span></p>
    </div>
  </div>

  <div class="mb-4">
    <p class="font-bold text-sm">{{nama_pt}}</p>
    <p class="text-xs text-slate-600 font-semibold">{{nama_proyek}}</p>
  </div>

  <div class="border-t border-b border-slate-800 py-3 space-y-2.5">
    <div class="grid grid-cols-12 gap-2">
      <div class="col-span-3 font-semibold">Telah terima dari</div>
      <div class="col-span-9 font-bold border-b border-slate-300 pb-0.5">
        : <span>{{panggilan_konsumen}}</span> <span class="uppercase">{{nama_konsumen}}</span>
      </div>
    </div>

    <div class="grid grid-cols-12 gap-2">
      <div class="col-span-3 font-semibold">Uang Sejumlah</div>
      <div class="col-span-9 italic font-bold border-b border-slate-300 pb-0.5 text-slate-800">
        : {{terbilang_uang}}
      </div>
    </div>

    <div class="grid grid-cols-12 gap-2">
      <div class="col-span-3 font-semibold">Untuk Pembayaran</div>
      <div class="col-span-9 border-b border-slate-300 pb-0.5">
        : <span class="font-semibold">{{untuk_pembayaran}}</span> untuk 1 (satu) unit bangunan [ {{is_rumah}} ] Rumah Tinggal [ {{is_ruko}} ] Ruko 
        di Komplek <span class="font-bold">{{nama_komplek}}</span> Cluster <span class="font-bold">{{nama_cluster}}</span> 
        Blok - No Kavling <span class="font-bold underline">{{unit_blok}}</span>, Kota {{kota_proyek}}
      </div>
    </div>

    <div class="grid grid-cols-12 gap-2">
      <div class="col-span-3 font-semibold">Keterangan</div>
      <div class="col-span-9 text-slate-700">
        : Kuitansi ini adalah tanda terima gabungan dari semua pembayaran yang sudah dilakukan oleh pembeli kepada penjual.
      </div>
    </div>
  </div>

  <div class="grid grid-cols-12 gap-4 mt-6 items-end">
    <div class="col-span-5">
      <div class="border-2 border-black p-3 text-xl font-extrabold font-mono text-center bg-slate-50">
        Rp. {{uang_jumlah_rp}}
      </div>
    </div>

    <div class="col-span-7 text-right space-y-1">
      <p>{{kota_proyek}}, tanggal <span class="font-bold underline">{{tanggal_dokumen}}</span></p>

      <div class="h-20 my-2 flex items-center justify-end">
        <div class="border border-slate-300 text-slate-400 text-[10px] px-4 py-2 rounded">
          Materai Rp. 10.000,-
        </div>
      </div>

      <div class="pt-2 border-t border-slate-800 inline-block text-center min-w-[200px]">
        <p class="font-bold underline uppercase">{{nama_direktur}}</p>
        <p class="text-[11px] text-slate-600">Direktur Utama</p>
      </div>
    </div>
  </div>
</div>
`,
    isActive: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-07-30T00:00:00.000Z"
  },
  {
    id: "tpl-mkt-02",
    code: "MKT-02",
    title: "Surat Pesanan Kavling & Bangunan (SPKB / SPR)",
    category: "SPKB / SPR",
    version: "v1.0",
    description: "Surat pesanan pemesanan kavling dan unit bangunan lengkap dengan data spesifikasi, harga deal, skema pembayaran, serta syarat pembatalan.",
    companyName: "ARCADIA TOWNHOUSE CIMAHI",
    projectName: "Arcadia Townhouse Cimahi",
    autoNumberFormat: "{00}/ SPKB / ARC / {ROMAN_MONTH} / {YYYY}",
    placeholders: [
      "no_dokumen",
      "nama_konsumen",
      "no_ktp",
      "alamat_ktp",
      "alamat_surat",
      "no_telp_hp",
      "email_konsumen",
      "is_rumah",
      "is_ruko",
      "unit_blok",
      "nama_cluster",
      "type_luas_bangunan",
      "luas_tanah",
      "harga_resmi",
      "diskon_rp",
      "harga_setelah_diskon",
      "terbilang_harga",
      "jadwal_stb",
      "uang_tanda_jadi",
      "tgl_utj",
      "angsuran_um_1",
      "tgl_um_1",
      "pelunasan_rp",
      "metode_pelunasan",
      "catatan_khusus",
      "tanggal_dokumen",
      "nama_marketing",
      "nama_finance"
    ],
    defaultContentHtml: `
<div class="document-page p-6 max-w-4xl mx-auto bg-white text-slate-900 border border-slate-200 shadow-md rounded-md font-sans text-xs leading-relaxed">
  <div class="bg-black text-white py-2 px-4 flex justify-between items-center mb-3">
    <h1 class="font-extrabold text-base tracking-wider uppercase">SURAT PESANAN KAVLING & BANGUNAN</h1>
    <span class="bg-black border border-white/50 px-2 py-0.5 font-mono text-xs font-bold">MKT - 02</span>
  </div>
  
  <p class="text-center font-bold text-xs mb-3">No. {{no_dokumen}}</p>

  <div class="space-y-3">
    <!-- Data Pemesan -->
    <div class="border border-slate-300 p-2.5 rounded bg-slate-50/50">
      <p class="font-bold mb-1 border-b border-slate-300 pb-1">Yang bertanda-tangan dibawah ini :</p>
      <div class="grid grid-cols-12 gap-1.5 text-[11px]">
        <div class="col-span-3 font-semibold">N a m a</div>
        <div class="col-span-9 font-bold">: {{nama_konsumen}}</div>

        <div class="col-span-3 font-semibold">No KTP</div>
        <div class="col-span-9 font-mono">: {{no_ktp}}</div>

        <div class="col-span-3 font-semibold">Alamat KTP</div>
        <div class="col-span-9">: {{alamat_ktp}}</div>

        <div class="col-span-3 font-semibold">Alamat Surat Menyurat</div>
        <div class="col-span-9">: {{alamat_surat}}</div>

        <div class="col-span-3 font-semibold">No Telp / HP</div>
        <div class="col-span-9 font-mono">: {{no_telp_hp}}</div>

        <div class="col-span-3 font-semibold">Email</div>
        <div class="col-span-9">: {{email_konsumen}}</div>
      </div>
    </div>

    <!-- Data Pesanan Unit -->
    <div class="border border-slate-300 p-2.5 rounded">
      <p class="mb-1">
        Dengan ini menyatakan memesan 1 (satu) unit [ {{is_rumah}} ] Rumah Tinggal [ {{is_ruko}} ] Ruko 
        Blok <span class="font-bold underline">{{unit_blok}}</span> di Cluster <span class="font-bold">{{nama_cluster}}</span>, Desa Tanimulya, Kec. Ngamprah, KBB.
      </p>
      <div class="grid grid-cols-2 gap-4 text-[11px] mt-2 bg-slate-100 p-2 rounded">
        <div><span class="font-semibold">Type/Luas Bangunan :</span> <span class="font-bold">{{type_luas_bangunan}} m2</span></div>
        <div><span class="font-semibold">Luas Tanah/Kavling :</span> <span class="font-bold">{{luas_tanah}} m2</span></div>
      </div>
    </div>

    <!-- Rincian Harga -->
    <div class="border border-slate-300 p-2.5 rounded">
      <p class="font-bold mb-1">Dengan rincian harga sebagai berikut :</p>
      <div class="space-y-1 text-[11px]">
        <div class="flex justify-between border-b border-slate-200 pb-0.5">
          <span>Harga Resmi</span>
          <span class="font-mono font-semibold">Rp. {{harga_resmi}}</span>
        </div>
        <div class="flex justify-between border-b border-slate-200 pb-0.5 text-red-600">
          <span>Diskon Promo</span>
          <span class="font-mono font-semibold">- Rp. {{diskon_rp}}</span>
        </div>
        <div class="flex justify-between border-b border-slate-300 pb-0.5 font-bold text-sm bg-slate-100 p-1">
          <span>Harga Setelah Diskon</span>
          <span class="font-mono text-emerald-700">Rp. {{harga_setelah_diskon}}</span>
        </div>
        <div class="pt-1 italic font-semibold">
          <span>Terbilang : </span> <span>{{terbilang_harga}}</span>
        </div>
        <div class="pt-0.5">
          <span class="font-semibold">Jadwal STB (Serah Terima) :</span> <span>{{jadwal_stb}}</span>
        </div>
      </div>
    </div>

    <!-- Perincian Cara & Jadwal Pembayaran -->
    <div class="border border-slate-300 p-2.5 rounded">
      <p class="font-bold mb-1">Dan perincian cara serta jadwal pembayaran sebagai berikut :</p>
      <table class="w-full text-left border-collapse text-[11px]">
        <thead>
          <tr class="bg-slate-200 font-bold border-b border-slate-400">
            <th class="p-1">Komponen Pembayaran</th>
            <th class="p-1 text-right">Jumlah (Rp)</th>
            <th class="p-1">Jadwal / Ketentuan Pembayaran</th>
          </tr>
        </thead>
        <tbody>
          <tr class="border-b border-slate-200">
            <td class="p-1 font-semibold">- Uang Tanda Jadi (UTJ)</td>
            <td class="p-1 text-right font-mono font-bold">Rp. {{uang_tanda_jadi}}</td>
            <td class="p-1">dibayar pada tanggal <span class="font-semibold">{{tgl_utj}}</span></td>
          </tr>
          <tr class="border-b border-slate-200">
            <td class="p-1 font-semibold">- Angsuran UM ke - 1</td>
            <td class="p-1 text-right font-mono font-bold">Rp. {{angsuran_um_1}}</td>
            <td class="p-1">dibayar pada saat <span class="font-semibold">{{tgl_um_1}}</span></td>
          </tr>
          <tr class="border-b border-slate-200">
            <td class="p-1 font-semibold">- Pelunasan Sisa Pembayaran</td>
            <td class="p-1 text-right font-mono font-bold">Rp. {{pelunasan_rp}}</td>
            <td class="p-1">dibayar melalui <span class="font-bold text-indigo-700">{{metode_pelunasan}}</span></td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Ketentuan -->
    <div class="text-[10px] text-slate-700 space-y-1 bg-slate-50 p-2 border border-slate-200 rounded">
      <p class="font-bold text-slate-900">Dengan ini saya menyatakan :</p>
      <p>- Apabila dalam waktu 7 (Tujuh) hari sejak Penandatanganan SPKB ini saya tidak melaksanakan kewajiban pembayaran angsuran uang muka ke-1 dan menandatangani SKJB, serta menyerahkan berkas KPR, maka saya bersedia pesanan ini dianggap batal, dan UTJ yang telah dibayarkan dengan sendirinya menjadi milik Penjual sebagai sanksi pembatalan.</p>
      <p>- Harga ini sudah termasuk BPHTB, AJB PPAT/PPJB Not, balik nama sertifikat dan PBG.</p>
      <p>- Bersedia membayar Rp. 250.000,- untuk proses pindah kavling, dengan catatan pindah kavling tersebut disetujui oleh Penjual.</p>
      <p>- Lampiran siteplan, denah/tampak bangunan dan spesifikasi bangunan merupakan bagian yang tidak terpisahkan dengan SPKB ini.</p>
    </div>

    <!-- Catatan Khusus -->
    <div class="border border-slate-300 p-2 rounded">
      <p class="font-bold text-[11px]">Catatan / Keterangan Khusus :</p>
      <p class="italic text-slate-800 text-[11px] min-h-[24px]">{{catatan_khusus}}</p>
    </div>
  </div>

  <!-- Signatures -->
  <div class="mt-4 pt-2">
    <p class="mb-2 font-semibold">Cimahi, <span>{{tanggal_dokumen}}</span></p>

    <div class="grid grid-cols-3 gap-4 text-center text-[11px]">
      <div>
        <p class="font-bold text-slate-600 mb-12">Pembeli</p>
        <p class="font-bold underline uppercase">{{nama_konsumen}}</p>
      </div>
      <div>
        <p class="font-bold text-slate-600 mb-12">Marketing</p>
        <p class="font-bold underline uppercase">{{nama_marketing}}</p>
      </div>
      <div>
        <p class="font-bold text-slate-600 mb-12">Diketahui oleh / Finance</p>
        <p class="font-bold underline uppercase">{{nama_finance}}</p>
      </div>
    </div>
  </div>
</div>
`,
    isActive: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-07-30T00:00:00.000Z"
  },
  {
    id: "tpl-skjb-01",
    code: "SKJB-01",
    title: "Surat Kesepakatan Jual Beli (SKJB) Ringkasan Ketentuan",
    category: "SKJB",
    version: "v1.0",
    description: "Ringkasan ketentuan SKJB resmi 8 Pasal untuk calon pembeli di Arcadia Townhouse Cimahi.",
    companyName: "ARCADIA TOWNHOUSE CIMAHI",
    projectName: "Arcadia Townhouse Cimahi",
    autoNumberFormat: "{00}/ SKJB / ARC / {YYYY}",
    placeholders: [
      "no_dokumen",
      "pembayaran_via_rek",
      "nama_pemilik_rek",
      "kota_dokumen",
      "tanggal_dokumen",
      "nama_pembeli",
      "nama_direktur"
    ],
    defaultContentHtml: `
<div class="document-page p-6 max-w-4xl mx-auto bg-white text-slate-900 border border-slate-200 shadow-md rounded-md font-sans text-xs leading-normal">
  <div class="text-center mb-4 border-b border-slate-800 pb-3">
    <h1 class="text-base font-black tracking-wider uppercase text-slate-900">SURAT KESEPAKATAN JUAL BELI (SKJB)</h1>
    <p class="text-xs font-bold text-slate-700">Ringkasan Ketentuan untuk Pembeli — Arcadia Townhouse Cimahi</p>
    <p class="text-xs font-mono font-bold mt-1">No. {{no_dokumen}}</p>
  </div>

  <div class="space-y-3 text-[11px] leading-snug">
    <!-- Pasal 1 -->
    <div>
      <div class="bg-slate-900 text-white font-extrabold px-2 py-1 text-[11px] uppercase tracking-wide">
        1. PENGGUNAAN & HARGA
      </div>
      <ul class="list-disc pl-5 mt-1 space-y-0.5 text-slate-800">
        <li>Tanah dan bangunan hanya boleh digunakan sesuai fungsinya: rumah untuk tempat tinggal, ruko untuk usaha. Tidak boleh dialihfungsikan.</li>
        <li>Harga jual-beli di Lampiran <span class="font-bold">SUDAH TERMASUK</span>: BPHTB, biaya AJB/PPAT/Notaris, biaya balik nama SHM, dan biaya KPR.</li>
      </ul>
    </div>

    <!-- Pasal 2 -->
    <div>
      <div class="bg-slate-900 text-white font-extrabold px-2 py-1 text-[11px] uppercase tracking-wide">
        2. UANG TANDA JADI (UTJ) & CARA BAYAR
      </div>
      <ul class="list-disc pl-5 mt-1 space-y-0.5 text-slate-800">
        <li>Jika dalam 7 hari sejak UTJ dibayar Anda belum melanjutkan angsuran berikutnya, UTJ hangus menjadi milik Penjual.</li>
        <li>Pembayaran hanya sah via transfer ke rekening <span class="font-bold font-mono">{{pembayaran_via_rek}}</span> a.n. <span class="font-bold">{{nama_pemilik_rek}}</span>, dan dianggap sah setelah dana diterima penuh di rekening Penjual.</li>
      </ul>
    </div>

    <!-- Pasal 3 -->
    <div>
      <div class="bg-slate-900 text-white font-extrabold px-2 py-1 text-[11px] uppercase tracking-wide">
        3. JIKA PEMBELI MEMBATALKAN / MENUNGGAK
      </div>
      <ul class="list-disc pl-5 mt-1 space-y-0.5 text-slate-800">
        <li>Berlaku jika Anda menunggak 1x angsuran, atau telat bayar lebih dari 30 hari dari jatuh tempo. Unit boleh dijual Penjual ke pihak lain tanpa pemberitahuan lebih dulu.</li>
        <li>Total bayar &lt; Rp 5 juta → seluruhnya hangus sebagai sanksi.</li>
        <li>Total bayar &gt; Rp 5 juta → 50% dari total bayar atau minimal Rp 5 juta (mana lebih besar) hangus; sisanya dikembalikan setelah unit terjual kembali, maksimal 3 bulan sejak Surat Pembatalan, dikurangi biaya administrasi.</li>
        <li>Jika pembatalan disebabkan kebijakan pemerintah, Penjual hanya mengembalikan uang yang sudah dibayar tanpa tambahan ganti rugi.</li>
      </ul>
    </div>

    <!-- Pasal 4 -->
    <div>
      <div class="bg-slate-900 text-white font-extrabold px-2 py-1 text-[11px] uppercase tracking-wide">
        4. JIKA MEMBAYAR MELALUI KPR
      </div>
      <ul class="list-disc pl-5 mt-1 space-y-0.5 text-slate-800">
        <li>Pengurusan KPR ke bank adalah tanggung jawab Pembeli; Penjual hanya membantu sebagai fasilitator dan tidak menjamin kredit disetujui.</li>
        <li>Jika plafon yang disetujui bank lebih kecil dari pengajuan, selisihnya wajib dilunasi Pembeli sebagai tambahan uang muka, maksimal 1 minggu sebelum akad kredit.</li>
        <li>Penundaan akad kredit &gt;14 hari akibat Pembeli dikenakan denda 0,2% per hari dari nilai plafon.</li>
        <li>Jika KPR ditolak bank: sanksi pembatalan Rp 5 juta (fisik bangunan belum dibangun) atau Rp 10 juta (sudah dibangun/rumah stok).</li>
      </ul>
    </div>

    <!-- Pasal 5 -->
    <div>
      <div class="bg-slate-900 text-white font-extrabold px-2 py-1 text-[11px] uppercase tracking-wide">
        5. SERAH TERIMA & PEMELIHARAAN
      </div>
      <ul class="list-disc pl-5 mt-1 space-y-0.5 text-slate-800">
        <li>Serah terima dilakukan setelah semua kewajiban lunas (termasuk biaya lingkungan 3 bulan pertama), di kantor Arcadia Townhouse Cimahi.</li>
        <li>Jika dalam 14 hari sejak jadwal serah terima Pembeli tidak hadir/tidak bersedia menerima, unit dianggap sudah diterima dalam kondisi layak huni, dan biaya lingkungan/listrik/air menjadi kewajiban Pembeli sejak saat itu.</li>
        <li>Masa pemeliharaan bangunan: 60 hari sejak serah terima.</li>
      </ul>
    </div>

    <!-- Pasal 6 -->
    <div>
      <div class="bg-slate-900 text-white font-extrabold px-2 py-1 text-[11px] uppercase tracking-wide">
        6. JIKA PENJUAL TERLAMBAT SERAH TERIMA
      </div>
      <ul class="list-disc pl-5 mt-1 space-y-0.5 text-slate-800">
        <li>Pembeli memberi tambahan waktu 90 hari tanpa denda. Jika masih terlambat, Penjual dikenakan sanksi 10% per tahun dari uang yang sudah dibayar Pembeli, dihitung sejak habisnya 90 hari tersebut.</li>
        <li>Jika lewat 1 tahun sejak itu unit tetap belum diserahkan, Penjual wajib mengembalikan seluruh uang yang dibayarkan Pembeli ditambah sanksi di atas.</li>
        <li>Keterlambatan akibat force majeure (di luar kendali manusia, termasuk krisis moneter) memundurkan jadwal tanpa denda apapun.</li>
      </ul>
    </div>

    <!-- Pasal 7 -->
    <div>
      <div class="bg-slate-900 text-white font-extrabold px-2 py-1 text-[11px] uppercase tracking-wide">
        7. LUAS TANAH, PERALIHAN HAK & LAIN-LAIN
      </div>
      <ul class="list-disc pl-5 mt-1 space-y-0.5 text-slate-800">
        <li>Selisih luas tanah dihitung hanya jika berbeda &ge; 3% dari yang tercantum di kesepakatan; dihargai Rp 5 juta/m².</li>
        <li>Pengalihan unit ke pihak ketiga wajib izin Penjual + biaya administrasi 2% dari harga jual sebelum pajak (bebas biaya untuk peralihan antar suami istri/orang tua-anak/saudara kandung dengan bukti).</li>
        <li>Perubahan spesifikasi bangunan akibat kebijakan pemerintah (air/listrik) menjadi beban biaya Pembeli tanpa ada denda dari Penjual.</li>
        <li>AJB (Akta Jual Beli) wajib ditandatangani maksimal 1 bulan sejak pemberitahuan tertulis dari Penjual; keterlambatan akibat Pembeli menjadi tanggung jawab Pembeli sepenuhnya.</li>
        <li>Lampiran (site plan, denah, spesifikasi bangunan) dan Surat Pernyataan Tunduk pada Peraturan Lingkungan & Pembangunan adalah bagian tak terpisahkan dari kesepakatan ini.</li>
        <li>Jika unit yang dipesan ternyata tidak dapat dijual, Pembeli akan dipindahkan ke kavling lain tanpa sanksi atau kompensasi apapun.</li>
      </ul>
    </div>

    <!-- Pasal 8 -->
    <div>
      <div class="bg-slate-900 text-white font-extrabold px-2 py-1 text-[11px] uppercase tracking-wide">
        8. PENUTUP & PENYELESAIAN SENGKETA
      </div>
      <ul class="list-disc pl-5 mt-1 space-y-0.5 text-slate-800">
        <li>Dengan menandatangani, Penjual dan Pembeli setuju mentaati seluruh ketentuan ini. Hal yang belum diatur akan disepakati bersama secara musyawarah.</li>
        <li>Perselisihan yang tidak selesai secara musyawarah diselesaikan secara perdata melalui Pengadilan Negeri setempat.</li>
      </ul>
    </div>
  </div>

  <div class="mt-6 pt-2 border-t border-slate-300">
    <p>{{kota_dokumen}}, <span class="font-bold underline">{{tanggal_dokumen}}</span></p>

    <div class="grid grid-cols-2 gap-8 mt-4 text-center">
      <div>
        <p class="font-bold mb-12">Pembeli,</p>
        <p class="font-bold underline uppercase">{{nama_pembeli}}</p>
      </div>
      <div>
        <p class="font-bold mb-1 font-sans">Penjual,</p>
        <p class="text-[10px] text-slate-600 mb-10">Direktur Utama</p>
        <p class="font-bold underline uppercase">{{nama_direktur}}</p>
      </div>
    </div>

    <p class="mt-6 text-[9px] text-slate-500 italic text-center">
      Catatan: Dokumen ini adalah ringkasan berbahasa sederhana dari SKJB resmi untuk memudahkan pemahaman calon pembeli. Versi lengkap dan sah secara hukum tetap mengacu pada dokumen SKJB asli beserta lampirannya.
    </p>
  </div>
</div>
`,
    isActive: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-07-30T00:00:00.000Z"
  },
  {
    id: "tpl-skp-kpr",
    code: "SKP-KPR",
    title: "Surat Pernyataan Kesediaan Menunggu Proses Pengajuan KPR",
    category: "Pernyataan KPR",
    version: "v1.0",
    description: "Surat pernyataan kesediaan pembeli menunggu proses persetujuan KPR bank tanpa mengajukan tuntutan ke developer.",
    companyName: "ARCADIA TOWNHOUSE CIMAHI",
    projectName: "Arcadia Townhouse Cimahi",
    autoNumberFormat: "{000}/ SKP-KPR / ARC / {YYYY}",
    placeholders: [
      "nama_konsumen",
      "no_ktp",
      "alamat_ktp",
      "no_hp",
      "type_luas_bangunan",
      "unit_blok",
      "booking_fee_rp",
      "plafond_kpr_rp",
      "tanggal_dokumen",
      "nama_direktur"
    ],
    defaultContentHtml: `
<div class="document-page p-8 max-w-3xl mx-auto bg-white text-slate-900 border border-slate-200 shadow-md rounded-md font-sans text-xs leading-relaxed">
  <div class="text-center mb-6">
    <div class="flex items-center justify-center gap-2 mb-1">
      <span class="font-bold text-amber-600 text-lg">ARCADIA TOWNHOUSE CIMAHI</span>
    </div>
    <p class="text-[10px] text-slate-500 border-b border-slate-300 pb-3">Jl. Somawinata No. 420, Tanimulya, Kab. Bandung Barat</p>

    <h2 class="text-sm font-black mt-4 uppercase tracking-wide">SURAT PERNYATAAN KESEDIAAN MENUNGGU PROSES PENGAJUAN KPR</h2>
  </div>

  <div class="space-y-4">
    <p class="font-semibold">Yang bertanda tangan di bawah ini :</p>

    <div class="grid grid-cols-12 gap-2 text-xs pl-2">
      <div class="col-span-2 font-semibold">Nama</div>
      <div class="col-span-4 font-bold">: {{nama_konsumen}}</div>
      <div class="col-span-2 font-semibold">No KTP</div>
      <div class="col-span-4 font-mono">: {{no_ktp}}</div>

      <div class="col-span-2 font-semibold">Alamat</div>
      <div class="col-span-4">: {{alamat_ktp}}</div>
      <div class="col-span-2 font-semibold">No. HP</div>
      <div class="col-span-4 font-mono">: {{no_hp}}</div>
    </div>

    <div class="space-y-2 pt-2">
      <p class="font-semibold">Menyatakan :</p>
      <ol class="list-decimal pl-5 space-y-2 text-slate-800">
        <li>
          Bahwa saya telah mengajukan permohonan Kredit Pemilikan Rumah (KPR) untuk pembelian rumah di 
          <span class="font-bold">Cluster Arcadia Townhouse</span>, dengan data sebagai berikut:
          <div class="grid grid-cols-2 gap-2 bg-slate-50 p-2 mt-1 border border-slate-200 rounded">
            <div>Type / Luas Bangunan : <span class="font-bold">{{type_luas_bangunan}} m2</span></div>
            <div>Booking Fee : <span class="font-bold font-mono">Rp. {{booking_fee_rp}}</span></div>
            <div>Blok Kavling : <span class="font-bold">{{unit_blok}}</span></div>
            <div>Plafond KPR : <span class="font-bold font-mono">Rp. {{plafond_kpr_rp}}</span></div>
          </div>
        </li>
        <li>
          Bersedia menunggu seluruh proses pengajuan Kredit Pemilikan Rumah (KPR) sampai diterbitkannya keputusan resmi dari pihak bank.
        </li>
        <li>
          Memahami bahwa proses analisis, verifikasi, dan persetujuan KPR sepenuhnya menjadi kewenangan pihak bank, sehingga waktu penyelesaiannya tidak dapat ditentukan oleh pihak developer.
        </li>
        <li>
          Bersedia melengkapi seluruh dokumen yang diperlukan apabila diminta oleh pihak bank maupun developer selama proses pengajuan KPR berlangsung.
        </li>
        <li>
          Tidak akan mengajukan tuntutan kepada pihak developer atas lamanya proses maupun keputusan yang diberikan oleh pihak bank.
        </li>
      </ol>
    </div>

    <p class="pt-2">Demikian surat pemesanan rumah ini saya buat, untuk dipergunakan sebagaimana mestinya.</p>
  </div>

  <div class="mt-10 pt-4">
    <p class="text-right font-semibold mb-6">Cimahi, <span>{{tanggal_dokumen}}</span></p>

    <div class="grid grid-cols-2 gap-12 text-center font-bold">
      <div>
        <p class="mb-16">Developer</p>
        <p class="underline uppercase">{{nama_direktur}}</p>
      </div>
      <div>
        <p class="mb-16">Pemesan</p>
        <p class="underline uppercase">{{nama_konsumen}}</p>
      </div>
    </div>
  </div>
</div>
`,
    isActive: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-07-30T00:00:00.000Z"
  }
];
