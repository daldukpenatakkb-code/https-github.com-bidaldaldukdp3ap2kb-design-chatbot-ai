"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  FileCode2,
  GitBranch,
  Lock,
  Search,
  ShieldAlert,
} from "lucide-react";
import type { IndexedDocumentSummary } from "@/types/knowledge";

interface KbDocumentsResponse {
  canViewInternal: boolean;
  metadata: {
    schemaVersion: string;
    generatedAt: string;
    embeddingModel: string;
    embeddingDimensions: number;
    embeddingStatus: "ready" | "pending_api_key";
    chunkSizeTokens: number;
    chunkOverlapTokens: number;
  };
  totalVisibleDocuments: number;
  documents: IndexedDocumentSummary[];
}

export function KbDashboardClient() {
  const [data, setData] = useState<KbDocumentsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [kategori, setKategori] = useState("");
  const [modeAkses, setModeAkses] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (kategori) params.set("kategori", kategori);
    if (modeAkses) params.set("modeAkses", modeAkses);
    if (status) params.set("status", status);

    setLoading(true);
    fetch(`/api/kb/documents?${params.toString()}`, { cache: "no-store" })
      .then((res) => res.json())
      .then((json: KbDocumentsResponse) => setData(json))
      .finally(() => setLoading(false));
  }, [query, kategori, modeAkses, status]);

  const docs = data?.documents ?? [];
  const totalChunks = docs.reduce((sum, d) => sum + d.chunkCount, 0);
  const publishedCount = docs.filter((d) => d.status === "Published").length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl bg-white/90 border border-pink-100 p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-100 text-sky-900">
            <BookOpen className="w-3.5 h-3.5" />
            Knowledge Management (File-Based JSON)
          </span>
          <h1 className="text-2xl font-bold text-slate-900 mt-2">
            Dashboard Inventaris Dokumen
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Daftar dokumen sumber, versi, status aktif, jumlah chunks, serta waktu pembaruan indeks Sahabat PPA.
          </p>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-pink-50 to-sky-50 border border-pink-200/80 p-3.5 text-xs text-slate-700 max-w-sm">
          <div className="flex items-center gap-1.5 font-bold text-slate-900">
            <GitBranch className="w-4 h-4 text-sky-700" />
            <span>Pembaruan Melalui Git &amp; Script Lokal</span>
          </div>
          <p className="mt-1 leading-relaxed">
            Demi keamanan dan kompatibilitas Vercel serverless, dokumen diperbarui secara lokal melalui{" "}
            <code className="px-1 py-0.5 rounded bg-white border border-slate-200">
              npm run kb:build
            </code>{" "}
            lalu di-commit ke Git dan di-deploy ulang.
          </p>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-pink-100 p-4 shadow-2xs">
          <div className="text-xs text-slate-500">Dokumen Terlihat</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {docs.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Published aktif: {publishedCount}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-sky-100 p-4 shadow-2xs">
          <div className="text-xs text-slate-500">Total Chunks Terindeks</div>
          <div className="text-2xl font-bold text-sky-900 mt-1">
            {totalChunks}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Ukuran ~{data?.metadata.chunkSizeTokens ?? 700} token / overlap{" "}
            {data?.metadata.chunkOverlapTokens ?? 100}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-pink-100 p-4 shadow-2xs">
          <div className="text-xs text-slate-500">Status Embedding</div>
          <div className="mt-1 flex items-center gap-1.5">
            {data?.metadata.embeddingStatus === "ready" ? (
              <span className="inline-flex items-center gap-1 text-sm font-bold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" /> Ready ({data.metadata.embeddingDimensions}d)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-sm font-bold text-amber-700">
                <ShieldAlert className="w-4 h-4" /> Pending API Key
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Model: {data?.metadata.embeddingModel ?? "gemini-embedding-001"}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-sky-100 p-4 shadow-2xs">
          <div className="text-xs text-slate-500">Pembaruan Indeks</div>
          <div className="text-sm font-bold text-slate-900 mt-1 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-sky-700 shrink-0" />
            <span>
              {data?.metadata.generatedAt &&
              new Date(data.metadata.generatedAt).getTime() > 0
                ? new Date(data.metadata.generatedAt).toLocaleString("id-ID")
                : "Belum dibuild"}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Hak akses: {data?.canViewInternal ? "ASN / Admin (Penuh)" : "Publik"}
          </div>
        </div>
      </div>

      {!data?.canViewInternal && (
        <div className="rounded-2xl bg-pink-50 border border-pink-200 px-4 py-3 text-xs text-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              Mode Publik hanya menampilkan dokumen <strong>Public &amp; Published</strong>. Masuk sebagai ASN/Admin untuk mengelola inventaris dokumen internal, Draft, dan Archived.
            </span>
          </div>
          <Link
            href="/login"
            className="shrink-0 px-3 py-1.5 rounded-xl bg-white border border-pink-200 font-semibold hover:bg-pink-100"
          >
            Login ASN
          </Link>
        </div>
      )}

      {/* Filters */}
      <div className="rounded-2xl bg-white border border-slate-200/80 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari judul, ID, nomor..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-sky-300"
          />
        </div>

        <select
          value={kategori}
          onChange={(e) => setKategori(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white focus:outline-none focus:border-sky-300"
        >
          <option value="">Semua Kategori</option>
          <option value="pelayanan">Pelayanan</option>
          <option value="regulasi">Regulasi</option>
          <option value="faq">FAQ</option>
          <option value="sop">SOP</option>
          <option value="administrasi">Administrasi</option>
          <option value="template">Template</option>
        </select>

        <select
          value={modeAkses}
          onChange={(e) => setModeAkses(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white focus:outline-none focus:border-sky-300"
        >
          <option value="">Semua Mode Akses</option>
          <option value="public">Public</option>
          {data?.canViewInternal && <option value="internal">Internal</option>}
        </select>

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white focus:outline-none focus:border-sky-300"
        >
          <option value="">Semua Status</option>
          <option value="Published">Published</option>
          {data?.canViewInternal && (
            <>
              <option value="Draft">Draft</option>
              <option value="Archived">Archived</option>
              <option value="Inactive">Inactive</option>
            </>
          )}
        </select>
      </div>

      {/* Table */}
      <div className="rounded-3xl bg-white border border-pink-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gradient-to-r from-pink-50 to-sky-50 border-b border-pink-100 text-slate-600">
                <th className="py-3 px-4 font-semibold">Dokumen</th>
                <th className="py-3 px-4 font-semibold">Nomor &amp; Unit</th>
                <th className="py-3 px-4 font-semibold">Kategori / Akses</th>
                <th className="py-3 px-4 font-semibold">Versi</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold">Chunks</th>
                <th className="py-3 px-4 font-semibold">Pembaruan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    Memuat inventaris Knowledge Base...
                  </td>
                </tr>
              ) : docs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    Tidak ada dokumen yang sesuai filter.
                  </td>
                </tr>
              ) : (
                docs.map((doc) => (
                  <tr
                    key={doc.documentId}
                    className="hover:bg-sky-50/40 transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <Link
                        href={`/kb/${doc.documentId}`}
                        className="font-semibold text-sky-900 hover:underline block"
                      >
                        {doc.namaDokumen}
                      </Link>
                      <span className="text-[11px] text-slate-500 inline-flex items-center gap-1 mt-0.5">
                        <FileCode2 className="w-3 h-3" />
                        {doc.documentId} • .{doc.format}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">
                      <div className="font-medium">{doc.nomorDokumen}</div>
                      <div className="text-[11px] text-slate-500">
                        {doc.unitKerja}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 capitalize">
                          {doc.kategori}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold ${
                            doc.modeAkses === "internal"
                              ? "bg-pink-100 text-rose-900"
                              : "bg-sky-100 text-sky-900"
                          }`}
                        >
                          {doc.modeAkses}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">
                      <div className="font-medium">v{doc.versi}</div>
                      <div className="text-[11px] text-slate-500">
                        {doc.tanggalBerlaku}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-semibold ${
                          doc.status === "Published"
                            ? "bg-emerald-100 text-emerald-800"
                            : doc.status === "Draft"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {doc.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-800">
                      {doc.chunkCount}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500">
                      {new Date(doc.updatedAt).toLocaleDateString("id-ID")}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
