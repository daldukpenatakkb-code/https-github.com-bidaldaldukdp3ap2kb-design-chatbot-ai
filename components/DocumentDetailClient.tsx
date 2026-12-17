"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, FileText, Layers, Lock } from "lucide-react";
import type { IndexedDocumentSummary } from "@/types/knowledge";

interface ChunkPreview {
  chunkId: string;
  chunkIndex: number;
  halaman?: number;
  bagianAtauPasal?: string;
  tokenCount: number;
  hasEmbedding: boolean;
  content: string;
}

interface DocumentDetailResponse {
  document?: IndexedDocumentSummary;
  chunks?: ChunkPreview[];
  error?: string;
}

export function DocumentDetailClient({ documentId }: { documentId: string }) {
  const [data, setData] = useState<DocumentDetailResponse | null>(null);
  const [statusCode, setStatusCode] = useState<number>(200);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/kb/documents/${encodeURIComponent(documentId)}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        setStatusCode(res.status);
        const json = (await res.json()) as DocumentDetailResponse;
        setData(json);
      })
      .finally(() => setLoading(false));
  }, [documentId]);

  if (loading) {
    return (
      <div className="rounded-3xl bg-white border border-pink-100 p-8 text-center text-sm text-slate-500">
        Memuat detail dokumen...
      </div>
    );
  }

  if (statusCode === 403 || statusCode === 401) {
    return (
      <div className="rounded-3xl bg-white border border-pink-200 p-8 text-center space-y-3">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-pink-100 flex items-center justify-center">
          <Lock className="w-6 h-6 text-rose-800" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">Akses Terbatas</h1>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          {data?.error ??
            "Dokumen ini bersifat internal atau belum dipublikasikan. Silakan login sebagai ASN/Admin untuk melihatnya."}
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Link
            href="/kb"
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Kembali ke Dashboard
          </Link>
          <Link
            href="/login"
            className="px-4 py-2 rounded-xl bg-sky-100 border border-sky-200 text-xs font-semibold text-sky-900 hover:bg-sky-200"
          >
            Login ASN
          </Link>
        </div>
      </div>
    );
  }

  if (!data?.document) {
    return (
      <div className="rounded-3xl bg-white border border-slate-200 p-8 text-center space-y-3">
        <h1 className="text-lg font-bold text-slate-900">
          Dokumen Tidak Ditemukan
        </h1>
        <Link
          href="/kb"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-800 hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Knowledge Base
        </Link>
      </div>
    );
  }

  const doc = data.document;
  const chunks = data.chunks ?? [];

  return (
    <div className="space-y-6">
      <Link
        href="/kb"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-800 hover:underline"
      >
        <ArrowLeft className="w-4 h-4" /> Kembali ke Inventaris Knowledge Base
      </Link>

      <div className="rounded-3xl bg-white border border-pink-100 p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                {doc.documentId}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  doc.modeAkses === "internal"
                    ? "bg-pink-100 text-rose-900"
                    : "bg-sky-100 text-sky-900"
                }`}
              >
                Mode: {doc.modeAkses}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  doc.status === "Published"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {doc.status}
              </span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900">
              {doc.namaDokumen}
            </h1>
            {doc.ringkasan && (
              <p className="text-sm text-slate-600 mt-1">{doc.ringkasan}</p>
            )}
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-slate-100 text-xs">
          <div>
            <dt className="text-slate-500">Nomor Dokumen</dt>
            <dd className="font-semibold text-slate-900 mt-0.5">
              {doc.nomorDokumen}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Versi &amp; Tanggal Berlaku</dt>
            <dd className="font-semibold text-slate-900 mt-0.5">
              v{doc.versi} ({doc.tanggalBerlaku})
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Unit Kerja</dt>
            <dd className="font-semibold text-slate-900 mt-0.5">
              {doc.unitKerja}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Kategori &amp; Format</dt>
            <dd className="font-semibold text-slate-900 mt-0.5 capitalize">
              {doc.kategori} (.{doc.format})
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Lokasi Sumber</dt>
            <dd className="font-mono text-[11px] text-slate-700 mt-0.5 break-all">
              {doc.filePath}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Jumlah Chunks &amp; Token</dt>
            <dd className="font-semibold text-slate-900 mt-0.5">
              {doc.chunkCount} chunks (~{doc.totalTokens} tokens)
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Status Embedding</dt>
            <dd className="font-semibold text-slate-900 mt-0.5">
              {doc.hasEmbeddings ? "Tersedia (768d)" : "Belum / Dilewati"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Pembaruan Terakhir</dt>
            <dd className="font-semibold text-slate-900 mt-0.5">
              {new Date(doc.updatedAt).toLocaleString("id-ID")}
            </dd>
          </div>
        </dl>

        {doc.processingNotes && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
            Catatan pemrosesan: {doc.processingNotes}
          </div>
        )}
      </div>

      {/* Chunks */}
      <div className="space-y-3">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Layers className="w-4 h-4 text-sky-700" />
          <span>Daftar Chunks ({chunks.length})</span>
        </h2>

        {chunks.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-6 text-xs text-slate-500">
            Dokumen ini tidak memiliki chunk aktif pada indeks RAG (status non-Published atau gagal diproses).
          </div>
        ) : (
          <div className="space-y-3">
            {chunks.map((chunk) => (
              <div
                key={chunk.chunkId}
                className="rounded-2xl bg-white border border-sky-100 p-4 shadow-2xs space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-sky-900">
                    <FileText className="w-3.5 h-3.5" />
                    <span>{chunk.chunkId}</span>
                    {chunk.bagianAtauPasal && (
                      <span className="px-2 py-0.5 rounded-full bg-pink-50 border border-pink-200 text-rose-900 text-[11px]">
                        {chunk.bagianAtauPasal}
                      </span>
                    )}
                    {chunk.halaman !== undefined && (
                      <span className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-900 text-[11px]">
                        Halaman {chunk.halaman}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    ~{chunk.tokenCount} token •{" "}
                    {chunk.hasEmbedding ? "Vektor siap" : "Tanpa vektor"}
                  </div>
                </div>
                <pre className="text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed bg-slate-50/70 rounded-xl p-3 border border-slate-100">
                  {chunk.content}
                </pre>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
