"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Activity,
  BookOpen,
  Lock,
  LogOut,
  MessageSquareHeart,
  ShieldCheck,
} from "lucide-react";
import type { SessionPayloadResponse } from "@/types/auth";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<SessionPayloadResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SessionPayloadResponse | null) => {
        if (active && data) setSession(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setSession({
      authenticated: false,
      user: null,
      internalKnowledgeEnabled: session?.internalKnowledgeEnabled ?? true,
    });
    router.refresh();
  }

  const navItems = [
    { href: "/", label: "Chatbot", icon: MessageSquareHeart },
    { href: "/kb", label: "Knowledge Base", icon: BookOpen },
    { href: "/status", label: "Status Pemrosesan", icon: Activity },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-pink-100/90 bg-white/85 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3 shrink-0">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-pink-200 via-rose-100 to-sky-200 border border-pink-200 flex items-center justify-center shadow-xs">
            <ShieldCheck className="w-5 h-5 text-sky-900" />
          </div>
          <div className="leading-tight">
            <div className="font-bold text-slate-900 tracking-tight text-base">
              Sahabat PPA
            </div>
            <div className="text-[11px] text-slate-500 hidden sm:block">
              Asisten Layanan &amp; Administrasi ASN
            </div>
          </div>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? "bg-gradient-to-r from-pink-100 to-sky-100 text-slate-900 border border-pink-200 shadow-2xs"
                    : "text-slate-600 hover:bg-sky-50/80 hover:text-slate-900"
                }`}
              >
                <Icon className="w-4 h-4 text-sky-700" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {session?.authenticated && session.user ? (
            <div className="flex items-center gap-2">
              <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-100 text-sky-900 border border-sky-200">
                <ShieldCheck className="w-3.5 h-3.5" />
                {session.user.username} ({session.user.role.toUpperCase()})
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-pink-50 hover:bg-pink-100 text-rose-800 border border-pink-200 transition-colors cursor-pointer"
                title="Keluar dari sesi ASN/Admin"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-100 hover:bg-sky-200/80 text-sky-900 border border-sky-200 transition-colors"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Login ASN</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
