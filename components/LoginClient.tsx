"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, Lock, ShieldCheck } from "lucide-react";

export function LoginClient() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Login gagal.");
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Gagal menghubungi server autentikasi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto my-8 rounded-3xl bg-white border border-pink-100 shadow-sm p-6 sm:p-8 space-y-5">
      <div className="text-center space-y-2">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-pink-100 to-sky-100 border border-pink-200 flex items-center justify-center">
          <Lock className="w-6 h-6 text-sky-900" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">
          Autentikasi ASN &amp; Admin
        </h1>
        <p className="text-xs text-slate-600 leading-relaxed">
          Masuk untuk mengakses Chatbot Mode Internal ASN, SOP kedinasan, serta dashboard inventaris dokumen lengkap.
        </p>
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs text-rose-900">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-slate-700">
            Username ASN / Admin
          </label>
          <input
            type="text"
            required
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="asn.ppa atau admin.ppa"
            className="w-full rounded-xl border border-sky-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-pink-300"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-semibold text-slate-700">
            Password
          </label>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Masukkan password"
            className="w-full rounded-xl border border-sky-200 px-3.5 py-2.5 text-sm focus:outline-none focus:border-pink-300"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full inline-flex items-center justify-center gap-2 rounded-2xl py-2.5 px-4 bg-gradient-to-r from-rose-300 to-sky-300 hover:from-rose-400 hover:to-sky-400 text-slate-900 font-semibold text-sm transition-all cursor-pointer disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ShieldCheck className="w-4 h-4" />
          )}
          <span>Masuk ke Mode Internal</span>
        </button>
      </form>

      <div className="rounded-2xl bg-sky-50/70 border border-sky-200/80 p-3 text-[11px] text-slate-600 leading-relaxed">
        Sesi dikelola dengan cookie <code className="font-mono">HttpOnly</code>{" "}
        bertanda tangan HMAC-SHA256 di sisi server. Konfigurasikan kredensial pada environment variables server (<code className="font-mono">ADMIN_USERNAME</code>, <code className="font-mono">ADMIN_PASSWORD</code>, <code className="font-mono">ASN_USERNAME</code>, <code className="font-mono">ASN_PASSWORD</code>, <code className="font-mono">AUTH_SECRET</code>).
      </div>
    </div>
  );
}
