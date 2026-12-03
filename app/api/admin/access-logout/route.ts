
import { NextResponse } from "next/server";
import { ACCESS_SESSION_COOKIE } from "@/lib/access-auth";

// ============================================
// ACCESS USER CUSTOM LOGOUT API
// ============================================

export async function POST() {
  try {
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
