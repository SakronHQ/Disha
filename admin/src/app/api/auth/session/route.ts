import { NextRequest, NextResponse } from "next/server";
import { getAdminApp, SESSION_COOKIE } from "@/lib/firebase-admin";

export async function POST(req: NextRequest) {
  try {
    const { idToken } = await req.json();
    if (!idToken || typeof idToken !== "string") {
      return NextResponse.json({ error: "Missing idToken" }, { status: 400 });
    }
    const auth = getAdminApp().auth();
    const decoded = await auth.verifyIdToken(idToken);
    if (decoded.admin !== true) {
      return NextResponse.json({ error: "Admin claim required" }, { status: 403 });
    }

    const expiresIn = 5 * 24 * 60 * 60 * 1000;
    const cookie = await auth.createSessionCookie(idToken, { expiresIn });
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, cookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: expiresIn / 1000,
    });
    return res;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Server auth error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
