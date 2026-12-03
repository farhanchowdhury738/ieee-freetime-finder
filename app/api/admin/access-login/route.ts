
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/supabase";
import {
  ACCESS_SESSION_COOKIE,
  createAccessSession,
} from "@/lib/access-auth";

// ============================================
// ACCESS USER CUSTOM LOGIN API
// ============================================

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    // Validate required fields
    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const db = getAdminDb();

    // Find access user by email
    const { data: accessUser, error } = await db
      .from("admin_access_users")
      .select(`
        id,
        name,
        email,
        password_hash,
        allowed_roles,
        can_view_schedules,
        can_view_activity,
        is_active
      `)
      .eq("email", email)
      .maybeSingle();

    if (error) throw error;

    // User does not exist
    if (!accessUser) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    // Check account status
    if (!accessUser.is_active) {
      return NextResponse.json(
        { error: "Your account is inactive. Contact Admin." },
        { status: 403 }
      );
    }

    // TEMPORARY DEVELOPMENT CHECK:
    // Currently password_hash contains plain-text passwords.
    // Before production, replace this with bcrypt/Argon2 verification.
    if (password !== accessUser.password_hash) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    // Create signed custom session
    const session = createAccessSession(String(accessUser.id));

    const response = NextResponse.json({
      success: true,
      message: "Login successful.",
      user: {
        id: accessUser.id,
        name: accessUser.name,
        email: accessUser.email,
        allowed_roles: accessUser.allowed_roles,
        can_view_schedules: accessUser.can_view_schedules,
        can_view_activity: accessUser.can_view_activity,
      },
    });

    // Store session in an HttpOnly cookie
    response.cookies.set({
      name: ACCESS_SESSION_COOKIE,
      value: session.token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });

    return response;
  } catch (error) {
    console.error("Access user login error:", error);

    return NextResponse.json(
      { error: "Could not complete login." },
      { status: 500 }
    );
  }
}
