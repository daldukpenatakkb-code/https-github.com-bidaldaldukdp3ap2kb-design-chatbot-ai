"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Cpu,
  Lock,
  ScanText,
} from "lucide-react";
import type { ProcessingReport } from "@/types/knowledge";

interface StatusApiResponse {
  available: boolean;
  canViewInternal: boolean;
  indexSummary: {
    generatedAt: string;
    embeddingModel: string;
    embeddingDimensions: number;
    embeddingStatus: "ready" | "pending_api_key";
    chunkSizeTokens: number;
    chunkOverlapTokens: number;
  };
  report: ProcessingReport | null;
}

export function StatusDashboardClient() {
  const [data, setData] = useState<StatusApiResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/kb/status", { cache: "no-store" })
      .then((res) => res.json())
      .then((json: StatusApiResponse) => setData(json))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="rounded-3xl bg-white border border-pink-100 p-8 text-center text-sm text-slate-500">
        Memuat status pemrosesan Knowledge Base...
      </div>
    );
  }

  const report = data?.report;

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white border border-sky-100 p-6 shadow-sm">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-pink-100 text-rose-900">
          <Activity className="w-3.5 h-3.5" />
          Pipeline Ekstraksi, Chunking &amp; Gemini Embedding
        </span>
        <h1 className="text-2xl font-bold text-slate-900 mt-2">
          Status Pemrosesan Knowledge Base
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Laporan hasil pemrosesan dokumen lokal oleh script{" "}
          <code className="px-1.5 py-0.5 rounded bg-slate-100">
            build-knowledge-base.ts
          </code>{" "}
          sebelum deployment.
        </p>
      </div>

      {/* Config Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-pink-100 p-4">
          <div className="text-xs text-slate-500">Model &amp; Dimensi</div>
          <div className="text-sm font-bold text-slate-900 mt-1 flex items-center gap-1.5">
            <Cpu className="w-4 h-4 text-sky-700" />
            <span>{data?.indexSummary.embeddingModel}</span>
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Output: {data?.indexSummary.embeddingDimensions} dimensi
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-sky-100 p-4">
          <div className="text-xs text-slate-500">Parameter Chunking</div>
          <div className="text-sm font-bold text-slate-900 mt-1">
            ~{data?.indexSummary.chunkSizeTokens} token / chunk
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Overlap: ~{data?.indexSummary.chunkOverlapTokens} token
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-pink-100 p-4">
          <div className="text-xs text-slate-500">Dokumen Diproses</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">
            {report?.processedCount ?? 0}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Dilewati: {report?.skippedCount ?? 0} • Gagal:{" "}
            {report?.failedCount ?? 0}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-sky-100 p-4">
          <div className="text-xs text-slate-500">Perlu OCR Offline</div>
          <div className="text-2xl font-bold text-amber-700 mt-1 flex items-center gap-2">
            <ScanText className="w-5 h-5" />
            <span>{report?.needsOcrCount ?? 0}</span>
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Total Chunks: {report?.totalChunks ?? 0}
          </div>
        </div>
      </div>

      {!data?.canViewInternal && (
        <div className="rounded-2xl bg-pink-50 border border-pink-200 px-4 py-3 text-xs text-rose-900 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0" />
            Status dokumen internal, Draft, dan dokumen gagal tidak ditampilkan kepada pengguna publik.
          </span>
          <Link
            href="/login"
            className="px-3 py-1 rounded-xl bg-white border border-pink-200 font-semibold"
          >
            Login ASN
          </Link>
        </div>
      )}

      {!report ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-6 text-sm text-slate-600">
          Laporan pemrosesan belum tersedia. Jalankan{" "}
          <code className="px-1.5 py-0.5 rounded bg-slate-100">
            npm run kb:build
          </code>{" "}
          secara lokal.
        </div>
      ) : (
        <div className="rounded-3xl bg-white border border-pink-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-gradient-to-r from-pink-50 to-sky-50 border-b border-pink-100 text-slate-600">
                  <th className="py-3 px-4 font-semibold">Document ID</th>
                  <th className="py-3 px-4 font-semibold">Nama Dokumen</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Hasil Proses</th>
                  <th className="py-3 px-4 font-semibold">Chunks / Token</th>
                  <th className="py-3 px-4 font-semibold">Catatan / Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.documents.map((item) => (
                  <tr key={item.documentId} className="hover:bg-sky-50/40">
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-700">
                      {item.documentId}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">
                        {item.namaDokumen}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        v{item.versi} • {item.modeAkses}
                      </div>
                    </td>
                    <td className="py-3 px-4">{item.statusDokumen}</td>
                    <td className="py-3 px-4">
                      {item.result === "processed" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Sukses
                        </span>
                      ) : item.result === "skipped_non_published" ? (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                          Dilewati
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-900 font-semibold">
                          <AlertCircle className="w-3.5 h-3.5" /> {item.result}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {item.chunkCount} chunks (~{item.totalTokens} tok)
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {item.error || item.warnings.join(" ") || "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
