
import { NextRequest, NextResponse } from "next/server";
import { ACCESS_SESSION_COOKIE, readAccessSession } from "@/lib/access-auth";
import { getAdminDb } from "@/lib/supabase";
import { closeLoginActivity } from "@/lib/login-activity";

// ============================================
// ACCESS USER CUSTOM LOGOUT API
// ============================================

export async function POST(req: NextRequest) {
  try {
    const token = req.cookies.get(ACCESS_SESSION_COOKIE)?.value;
    const session = token ? readAccessSession(token) : null;
    if (session) {
      await closeLoginActivity(getAdminDb(), session.loginActivityId, "manual");
    }
    const response = NextResponse.json({
      success: true,
      message: "Logged out successfully.",
    });

    // Remove custom access-user session cookie
    response.cookies.set({
      name: ACCESS_SESSION_COOKIE,
      value: "",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
      expires: new Date(0),
    });

    return response;
  } catch (error) {
    console.error("Access user logout error:", error);

    return NextResponse.json(
      { error: "Could not complete logout." },
      { status: 500 }
    );
  }
}
