# Sahabat PPA — Smart Assistant (Next.js + Google Gemini + Vercel)

**Sahabat PPA** (*Saluran Aduan dan Bantuan Perlindungan Perempuan dan Anak*) adalah aplikasi chatbot RAG (*Retrieval-Augmented Generation*) dan Knowledge Management berbasis dokumen lokal (**tanpa Supabase dan tanpa database eksternal**).

Aplikasi dibangun untuk dua kebutuhan utama:
1. **Mode Publik**: Informasi pelayanan masyarakat, persyaratan pengaduan, alur pendampingan, FAQ, biaya layanan, jam operasional, dan kontak instansi resmi.
2. **Mode Internal ASN** *(terproteksi autentikasi server-side)*: Administrasi ASN, SOP penanganan kasus, rujukan Rumah Aman, penyusunan laporan bulanan, aturan kerahasiaan data korban, dan template nota dinas/surat tugas.

---

## Arsitektur Utama

1. **Chat Engine** (`app/api/chat/route.ts`)
   - Validasi input & riwayat percakapan sementara (maksimal 6 pesan terakhir).
   - Penegakan mode akses di server (`public` vs `internal`).
   - Pembuatan embedding pertanyaan melalui Gemini, retrieval cosine similarity, pengiriman konteks terpagar ke Gemini, dan pengembalian jawaban + referensi sumber.
2. **Knowledge Engine** (`lib/knowledge/*`)
   - Pembacaan indeks JSON terbundel (`src/generated/kb-index.json`), filter status `Published`, filter hak akses (`modeAkses`), cosine similarity (maks. 5 chunk terbaik), dan deteksi konflik versi dokumen.
3. **Knowledge Management** (`app/kb`, `app/kb/[id]`, `app/status`)
   - Dashboard inventaris dokumen, detail metadata & chunks, serta laporan status pemrosesan (`src/generated/processing-report.json`).
4. **Gemini Engine** (`lib/gemini/*`)
   - Wrapper `@google/genai` untuk embedding (`gemini-embedding-001`, 768 dimensi) dan generasi jawaban (`gemini-2.5-flash`) dengan pemetaan error API yang aman.

---

## Struktur Folder

```text
├── app/
│   ├── api/
│   │   ├── auth/{login,logout,session}/route.ts
│   │   ├── chat/route.ts
│   │   ├── health/route.ts
│   │   └── kb/{documents,documents/[id],status}/route.ts
│   ├── kb/
│   │   ├── page.tsx
│   │   └── [id]/page.tsx
│   ├── login/page.tsx
│   ├── status/page.tsx
│   └── page.tsx
├── components/
├── knowledge-base/
│   ├── manifest.json
│   ├── internal/{sop,regulasi,administrasi,template}/
│   └── public/{pelayanan,regulasi,faq}/
├── lib/
│   ├── gemini/
│   ├── knowledge/
│   │   └── parsers/
│   └── security/
├── scripts/
│   ├── extract-documents.ts
│   ├── build-knowledge-base.ts
│   ├── validate-knowledge-base.ts
│   └── ocr-pdf.ts
├── src/generated/
│   ├── kb-index.json
│   └── processing-report.json
├── tests/
└── types/
```

---

## Panduan Instalasi Lokal

### Prasyarat
- Node.js 20+ (diuji pada Node.js v26.15.0)
- Google Gemini API Key (`GEMINI_API_KEY`)

### Langkah Instalasi
1. Masuk ke folder proyek dan pasang dependensi:
   ```bash
   npm install
   ```
2. Salin `.env.example` menjadi `.env.local` dan lengkapi variabel lingkungan:
   ```bash
   cp .env.example .env.local
   ```
   Isi minimal:
   - `GEMINI_API_KEY` (wajib untuk embedding & chat Gemini)
   - `AUTH_SECRET` (wajib di produksi, minimal 32 karakter acak)
   - `ADMIN_USERNAME` / `ADMIN_PASSWORD` dan `ASN_USERNAME` / `ASN_PASSWORD`
3. Validasi dan bangun indeks Knowledge Base secara lokal:
   ```bash
   npm run kb:validate
   npm run kb:build
   ```
4. Jalankan server pengembangan:
   ```bash
   npm run dev
   ```
5. Buka `http://localhost:3000`.

---

## Panduan Pengelolaan Dokumen & Pipeline

Seluruh dokumen sumber ditempatkan di folder `knowledge-base/` dan didaftarkan pada `knowledge-base/manifest.json`. Format yang didukung: **Markdown (`.md`), TXT (`.txt`), PDF (`.pdf`), DOCX (`.docx`), dan XLSX (`.xlsx`)**.

### Aturan Status & Akses
- **Hanya dokumen berstatus `Published`** yang diproses menjadi chunk aktif dan dapat dijawab oleh chatbot. Dokumen berstatus `Draft`, `Archived`, atau `Inactive` tetap tercatat pada inventaris admin, tetapi dikecualikan dari indeks RAG.
- Dokumen `modeAkses: "internal"` **wajib** diletakkan di bawah `knowledge-base/internal/`.
- Dokumen `modeAkses: "public"` **wajib** diletakkan di bawah `knowledge-base/public/`.

### Alur Pembaruan Dokumen
1. Tambahkan/perbarui file dokumen di `knowledge-base/public/...` atau `knowledge-base/internal/...`.
2. Perbarui metadata pada `knowledge-base/manifest.json` (`documentId`, `namaDokumen`, `kategori`, `modeAkses`, `nomorDokumen`, `versi`, `tanggalBerlaku`, `status`, `unitKerja`, `filePath`, `format`, `updatedAt`).
3. *(Khusus PDF hasil scan)* Jalankan OCR offline terlebih dahulu:
   ```bash
   npm run kb:ocr -- public/regulasi/dokumen-scan.pdf
   ```
   *(Membutuhkan Poppler `pdftoppm` pada PATH atau gambar halaman PNG di folder `<nama-file>.pdf.pages/`. Hasil OCR disimpan ke `<nama-file>.pdf.ocr.txt` untuk dibaca oleh parser.)*
4. Jalankan ekstraksi pratinjau (opsional) dan validasi:
   ```bash
   npm run kb:extract
   npm run kb:validate
   ```
5. Bangun ulang indeks embedding Gemini (`gemini-embedding-001`, 768 dimensi, chunk ~700 token, overlap ~100 token):
   ```bash
   npm run kb:build
   ```
6. Validasi akhir, commit ke Git, dan deploy ulang ke Vercel:
   ```bash
   npm run kb:validate
   npm run typecheck
   npm run lint
   npm test
   ```

> **Catatan:** Aplikasi sengaja **tidak** menyediakan fitur unggah dokumen melalui web UI karena deployment Vercel bersifat read-only serverless tanpa database atau object storage eksternal.

---

## Panduan Deployment Vercel

1. Hubungkan repository Git proyek ini ke Vercel.
2. Konfigurasikan **Environment Variables** di Vercel Project Settings:
   - `GEMINI_API_KEY` *(wajib, server-only)*
   - `AUTH_SECRET` *(wajib, min. 32 karakter acak)*
   - `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ASN_USERNAME`, `ASN_PASSWORD`
   - `ENABLE_INTERNAL_KNOWLEDGE=true` *(ubah ke `false` jika ingin menonaktifkan seluruh akses internal pada deployment khusus publik)*
   - **Jangan pernah** memakai prefix `NEXT_PUBLIC_` untuk variabel rahasia apa pun.
3. Pastikan `src/generated/kb-index.json` sudah ter-generate dengan status `embeddingStatus: "ready"` dan ter-commit di Git sebelum deploy (`npm run kb:build -- --require-api-key`).
4. `.vercelignore` dan `next.config.ts` (`outputFileTracingExcludes`) mengecualikan berkas sumber `knowledge-base/internal/**` dan `scripts/**` dari bundel serverless publik.
5. **Keterbatasan teknis yang perlu diketahui**:
   - Rate limiter (`lib/security/rate-limit.ts`) menggunakan memori per-instance serverless; untuk pembatasan laju terdistribusi lintas edge/region di produksi berskala besar, tambahkan Vercel WAF Rate Limiting.
   - Jika deployment publik tidak boleh memuat teks indeks internal sama sekali di bundel server, pisahkan indeks publik atau set `ENABLE_INTERNAL_KNOWLEDGE=false` dan bangun indeks publik terpisah.
