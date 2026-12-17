"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookMarked,
  Bot,
  FileText,
  Loader2,
  Lock,
  PhoneCall,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import type { SessionPayloadResponse } from "@/types/auth";
import type { ChatHistoryItem, ChatMode, ChatReference, ChatResponseBody } from "@/types/chat";

interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode: ChatMode;
  found?: boolean;
  references?: ChatReference[];
  conflictDetected?: boolean;
  disclaimer?: string;
  model?: string;
  timestamp: string;
}

const PUBLIC_SUGGESTIONS = [
  "Berapa biaya layanan pendampingan dan konseling di Sahabat PPA?",
  "Bagaimana alur pengaduan korban kekerasan di UPTD PPA?",
  "Apa saja persyaratan pengaduan jika korban tidak membawa KTP?",
  "Berapa nomor hotline darurat dan jam operasional Sahabat PPA?",
];

const INTERNAL_SUGGESTIONS = [
  "Bagaimana klasifikasi tingkat risiko pengaduan Merah, Kuning, dan Hijau?",
  "Apa kriteria penempatan korban ke Rumah Aman (Shelter)?",
  "Kapan batas waktu penyerahan laporan bulanan kasus PPA bagi ASN?",
  "Apa saja unsur wajib dalam Surat Tugas pendampingan lapangan ASN?",
];

function renderFormattedText(text: string) {
  const lines = text.split("\n");
  return lines.map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={idx} className="h-2" />;
    }
    if (trimmed.startsWith("### ")) {
      return (
        <h4
          key={idx}
          className="text-sm font-bold text-sky-900 mt-3 mb-1.5 border-b border-pink-100 pb-1"
        >
          {trimmed.slice(4)}
        </h4>
      );
    }
    if (trimmed.startsWith("## ")) {
      return (
        <h3 key={idx} className="text-base font-bold text-slate-900 mt-3 mb-1.5">
          {trimmed.slice(3)}
        </h3>
      );
    }

    const parts = trimmed.split(/(\*\*[^*]+\*\*)/g);
    const renderedParts = parts.map((part, pIdx) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return (
          <strong key={pIdx} className="font-semibold text-slate-900">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <span key={pIdx}>{part}</span>;
    });

    if (trimmed.startsWith("- ") || /^\d+\.\s/.test(trimmed)) {
      return (
        <p key={idx} className="text-sm leading-relaxed text-slate-700 pl-3">
          {renderedParts}
        </p>
      );
    }

    return (
      <p key={idx} className="text-sm leading-relaxed text-slate-700">
        {renderedParts}
      </p>
    );
  });
}

export function ChatInterface() {
  const [mode, setMode] = useState<ChatMode>("public");
  const [session, setSession] = useState<SessionPayloadResponse | null>(null);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fetch("/api/auth/session", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SessionPayloadResponse | null) => {
        if (data) setSession(data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const canUseInternal = Boolean(
    session?.authenticated && session?.internalKnowledgeEnabled,
  );

  function handleNewConversation() {
    setMessages([]);
    setError(null);
    setInput("");
  }

  function handleModeSwitch(targetMode: ChatMode) {
    if (targetMode === "internal" && !canUseInternal) {
      setError(
        "Mode Internal ASN memerlukan login resmi. Silakan masuk melalui halaman Login ASN.",
      );
      return;
    }
    setMode(targetMode);
    setError(null);
  }

  async function sendQuestion(questionText?: string) {
    const query = (questionText ?? input).trim();
    if (!query || loading) return;

    if (mode === "internal" && !canUseInternal) {
      setError("Sesi ASN diperlukan untuk mengirim pertanyaan pada Mode Internal.");
      return;
    }

    setError(null);
    setLoading(true);
    if (!questionText) setInput("");

    const userMsg: UiMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: query,
      mode,
      timestamp: new Date().toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    const historyPayload: ChatHistoryItem[] = messages
      .filter((m) => m.mode === mode)
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: query,
          mode,
          history: historyPayload,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Gagal memproses pertanyaan.");
        return;
      }

      const chatBody = data as ChatResponseBody;
      const assistantMsg: UiMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: chatBody.answer,
        mode: chatBody.mode,
        found: chatBody.found,
        references: chatBody.references,
        conflictDetected: chatBody.conflictDetected,
        disclaimer: chatBody.disclaimer,
        model: chatBody.model,
        timestamp: new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      setError(
        "Tidak dapat terhubung ke server Sahabat PPA. Periksa koneksi jaringan Anda.",
      );
    } finally {
      setLoading(false);
    }
  }

  const suggestions =
    mode === "internal" ? INTERNAL_SUGGESTIONS : PUBLIC_SUGGESTIONS;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Sidebar Info & Mode Switcher */}
      <aside className="lg:col-span-4 space-y-4">
        <div className="rounded-3xl bg-white/90 border border-pink-100 shadow-sm p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-pink-100 text-rose-900">
                <Sparkles className="w-3.5 h-3.5" />
                Asisten Berbasis Dokumen Resmi
              </span>
              <h1 className="text-xl font-bold text-slate-900 mt-2">
                Sahabat PPA
              </h1>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Saluran Aduan dan Bantuan Perlindungan Perempuan dan Anak.
                Seluruh jawaban bersumber langsung dari Basis Pengetahuan terverifikasi.
              </p>
            </div>
          </div>

          {/* Mode Selector */}
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Mode Asisten
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleModeSwitch("public")}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  mode === "public"
                    ? "bg-sky-100/90 border-sky-300 text-sky-950 shadow-2xs"
                    : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-sky-50"
                }`}
              >
                <div className="text-xs font-bold">Mode Publik</div>
                <div className="text-[11px] opacity-80 mt-0.5">
                  Layanan, alur, FAQ, kontak
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleModeSwitch("internal")}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  mode === "internal"
                    ? "bg-pink-100/90 border-pink-300 text-rose-950 shadow-2xs"
                    : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-pink-50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">Internal ASN</span>
                  {canUseInternal ? (
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-rose-600" />
                  )}
                </div>
                <div className="text-[11px] opacity-80 mt-0.5">
                  SOP, laporan, regulasi ASN
                </div>
              </button>
            </div>

            {!canUseInternal && (
              <div className="rounded-2xl bg-pink-50/80 border border-pink-200/80 p-3 text-xs text-rose-900 flex items-center justify-between gap-2">
                <span>Mode Internal ASN terkunci untuk keamanan data dinas.</span>
                <Link
                  href="/login"
                  className="shrink-0 px-2.5 py-1 rounded-lg bg-white border border-pink-200 font-semibold text-rose-900 hover:bg-pink-100"
                >
                  Login
                </Link>
              </div>
            )}
          </div>

          {/* Starter Prompts */}
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Contoh Pertanyaan
            </div>
            <div className="space-y-1.5">
              {suggestions.map((item) => (
                <button
                  key={item}
                  type="button"
                  disabled={loading}
                  onClick={() => sendQuestion(item)}
                  className="w-full text-left text-xs p-2.5 rounded-xl bg-gradient-to-r from-pink-50/70 to-sky-50/70 hover:from-pink-100/70 hover:to-sky-100/70 border border-slate-200/80 text-slate-700 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          {/* Emergency Banner */}
          <div className="rounded-2xl bg-gradient-to-br from-sky-50 to-pink-50 border border-sky-200 p-3.5 space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-sky-950">
              <PhoneCall className="w-4 h-4 text-rose-700" />
              <span>Saluran Pengaduan Darurat 24 Jam</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Call Center Nasional <strong>SAPA 129</strong> atau Hotline Daerah{" "}
              <strong>(061) 7950-129</strong>. Seluruh layanan pendampingan{" "}
              <strong>GRATIS (Rp 0)</strong>.
            </p>
          </div>
        </div>
      </aside>

      {/* Main Chat Area */}
      <section className="lg:col-span-8 flex flex-col rounded-3xl bg-white/95 border border-sky-100 shadow-sm overflow-hidden min-h-[580px] max-h-[78vh]">
        {/* Chat Header */}
        <div className="px-5 py-3.5 border-b border-pink-100 bg-gradient-to-r from-pink-50/90 via-white to-sky-50/90 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                mode === "internal" ? "bg-rose-400" : "bg-sky-400"
              }`}
            />
            <div>
              <div className="text-sm font-bold text-slate-900">
                {mode === "internal"
                  ? "Ruang Tanya Internal ASN"
                  : "Ruang Informasi Layanan Publik"}
              </div>
              <div className="text-[11px] text-slate-500">
                Riwayat percakapan bersifat sementara (tidak disimpan di server)
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleNewConversation}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white hover:bg-pink-50 text-slate-700 border border-slate-200 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-sky-700" />
            <span>Percakapan Baru</span>
          </button>
        </div>

        {/* Messages Scroll Container */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 py-10">
              <div className="w-14 h-14 rounded-3xl bg-gradient-to-br from-pink-100 to-sky-100 border border-pink-200 flex items-center justify-center mb-3">
                <Bot className="w-7 h-7 text-sky-900" />
              </div>
              <h2 className="text-base font-bold text-slate-900">
                Selamat datang di Asisten Sahabat PPA
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 max-w-md mt-1.5 leading-relaxed">
                Ajukan pertanyaan seputar{" "}
                {mode === "internal"
                  ? "SOP penanganan kasus, aturan kerahasiaan data, pelaporan bulanan ASN, dan template administrasi."
                  : "persyaratan pengaduan, alur pendampingan, biaya layanan, jam operasional, dan kontak resmi UPTD PPA."}
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${
                  msg.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                {msg.role === "assistant" && (
                  <div className="w-8 h-8 rounded-2xl bg-pink-100 border border-pink-200 flex items-center justify-center shrink-0 mt-1">
                    <Bot className="w-4 h-4 text-rose-900" />
                  </div>
                )}

                <div
                  className={`max-w-[88%] sm:max-w-[82%] rounded-2xl p-4 space-y-2.5 ${
                    msg.role === "user"
                      ? "bg-gradient-to-br from-sky-100 to-sky-50 border border-sky-200 text-slate-900"
                      : "bg-white border border-pink-100 shadow-2xs"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 text-[11px] text-slate-500">
                    <span className="font-semibold">
                      {msg.role === "user" ? "Anda" : "Sahabat PPA"}
                    </span>
                    <span>{msg.timestamp}</span>
                  </div>

                  {msg.role === "user" ? (
                    <p className="text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">
                      {msg.content}
                    </p>
                  ) : (
                    <>
                      {msg.conflictDetected && (
                        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>
                            Terdeteksi beberapa versi/ketentuan terkait pada dokumen rujukan.
                          </span>
                        </div>
                      )}

                      {msg.found === false && (
                        <div className="rounded-xl bg-pink-50 border border-pink-200 px-3 py-2 text-xs text-rose-900">
                          Informasi belum ditemukan pada dokumen resmi mode {msg.mode}.
                        </div>
                      )}

                      <div className="space-y-1">
                        {renderFormattedText(msg.content)}
                      </div>

                      {msg.references && msg.references.length > 0 && (
                        <div className="pt-2 border-t border-slate-100 space-y-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-sky-900">
                            <BookMarked className="w-3.5 h-3.5" />
                            <span>
                              Referensi Dokumen Resmi ({msg.references.length})
                            </span>
                          </div>
                          <div className="grid grid-cols-1 gap-2">
                            {msg.references.map((ref) => (
                              <Link
                                key={ref.chunkId}
                                href={`/kb/${ref.documentId}`}
                                className="block rounded-xl bg-sky-50/60 hover:bg-sky-100/70 border border-sky-200/80 p-2.5 transition-colors"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                                    <FileText className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                                    <span>{ref.namaDokumen}</span>
                                  </div>
                                  <span className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-sky-200 text-sky-800">
                                    Skor {(ref.similarity * 100).toFixed(0)}%
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-600 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                                  <span>No: {ref.nomorDokumen}</span>
                                  <span>Versi: {ref.versi}</span>
                                  {ref.halaman !== undefined && (
                                    <span>Halaman: {ref.halaman}</span>
                                  )}
                                  {ref.bagianAtauPasal && (
                                    <span>Bagian: {ref.bagianAtauPasal}</span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                                  {ref.excerpt}
                                </p>
                              </Link>
                            ))}
                          </div>
                        </div>
                      )}

                      {msg.disclaimer && (
                        <div className="text-[10px] text-slate-400 pt-1">
                          {msg.disclaimer}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {msg.role === "user" && (
                  <div className="w-8 h-8 rounded-2xl bg-sky-100 border border-sky-200 flex items-center justify-center shrink-0 mt-1">
                    <User className="w-4 h-4 text-sky-900" />
                  </div>
                )}
              </div>
            ))
          )}

          {loading && (
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-2xl bg-pink-100 border border-pink-200 flex items-center justify-center">
                <Loader2 className="w-4 h-4 text-rose-800 animate-spin" />
              </div>
              <div className="rounded-2xl bg-pink-50/70 border border-pink-200 px-4 py-2.5 text-xs text-slate-700">
                Mencari referensi dokumen resmi dan menyusun jawaban...
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Error Alert */}
        {error && (
          <div className="mx-4 mb-2 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs text-rose-900 flex items-center justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="font-semibold underline cursor-pointer shrink-0"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion();
          }}
          className="p-3 sm:p-4 border-t border-pink-100 bg-gradient-to-r from-pink-50/50 to-sky-50/50"
        >
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendQuestion();
                }
              }}
              placeholder={
                mode === "internal"
                  ? "Tulis pertanyaan SOP, administrasi ASN, atau regulasi internal..."
                  : "Tulis pertanyaan seputar layanan pengaduan, persyaratan, atau alur Sahabat PPA..."
              }
              maxLength={2000}
              className="flex-1 resize-none rounded-2xl bg-white border border-sky-200 focus:border-pink-300 focus:outline-none px-4 py-2.5 text-sm text-slate-800 placeholder:text-slate-400"
            />
            <button
              type="submit"
              disabled={loading || input.trim().length < 2}
              className="inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl bg-gradient-to-r from-rose-300 to-sky-300 hover:from-rose-400 hover:to-sky-400 text-slate-900 font-semibold text-sm shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span className="hidden sm:inline">Kirim</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
