import { NextRequest, NextResponse } from "next/server";
import {
  AccessControlError,
  SESSION_COOKIE_NAME,
  authenticateCredentials,
  createSessionToken,
} from "@/lib/knowledge/access-control";
import { safeLog } from "@/lib/security/logger";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { loginRequestSchema } from "@/lib/security/validation";

export const runtime = "nodejs";
export const maxDuration = 15;

export async function POST(request: NextRequest) {
  const ip = getClientIp(request.headers);
  const rate = checkRateLimit(`login:${ip}`, {
    maxRequests: 10,
    windowMs: 60_000,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan login. Silakan tunggu satu menit." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format JSON permintaan tidak valid." },
      { status: 400 },
    );
  }

  const parsed = loginRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Kredensial tidak valid." },
      { status: 400 },
    );
  }

  const auth = authenticateCredentials(
    parsed.data.username,
    parsed.data.password,
  );

  if (!auth.ok) {
    safeLog("warn", "login_failed", { ip, statusCode: auth.statusCode });
    return NextResponse.json(
      { error: auth.reason },
      { status: auth.statusCode },
    );
  }

  try {
    const token = createSessionToken(auth.user);
    const response = NextResponse.json({
      authenticated: true,
      user: auth.user,
    });

    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: token,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 8,
    });

    safeLog("info", "login_success", { role: auth.user.role });
    return response;
  } catch (error) {
    if (error instanceof AccessControlError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode },
      );
    }
    return NextResponse.json(
      { error: "Gagal membuat sesi autentikasi." },
      { status: 500 },
    );
  }
}
