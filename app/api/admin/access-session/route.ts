
import { NextRequest, NextResponse } from "next/server";
import { getAdminDb } from "@/lib/supabase";
import {
  ACCESS_SESSION_COOKIE,
  readAccessSession,
  verifyAccessSession,
} from "@/lib/access-auth";
import { closeLoginActivity } from "@/lib/login-activity";

// ============================================
// GET CURRENT ACCESS USER SESSION
// ============================================

export async function GET(req: NextRequest) {
  try {
    // Read custom session cookie
    const token = req.cookies.get(ACCESS_SESSION_COOKIE)?.value;

    if (!token) {
      return NextResponse.json(
        { authenticated: false },
        { status: 401 }
      );
    }

    // Verify session signature and expiry
    const signedSession = readAccessSession(token);
    const session = verifyAccessSession(token);

    if (!session) {
      // Lazy expiry records automatic sign-out even when the browser was closed.
      if (signedSession) {
        await closeLoginActivity(getAdminDb(), signedSession.loginActivityId, "automatic");
      }
      const response = NextResponse.json(
        { authenticated: false, error: "Invalid or expired session." },
        { status: 401 }
      );

      response.cookies.delete(ACCESS_SESSION_COOKIE);
      return response;
    }

    const db = getAdminDb();

    // Fetch latest user data from database.
    // This ensures updated permissions and account status
    // take effect without requiring the user to log in again.
    const { data: accessUser, error } = await db
      .from("admin_access_users")
      .select(`
        id,
        name,
        email,
        allowed_roles,
        can_view_schedules,
        can_view_activity,
        is_active
      `)
      .eq("id", session.userId)
      .maybeSingle();

    if (error) throw error;

    // Account deleted or deactivated
    if (!accessUser || !accessUser.is_active) {
      const response = NextResponse.json(
        { authenticated: false, error: "Account is inactive or unavailable." },
        { status: 401 }
      );

      response.cookies.delete(ACCESS_SESSION_COOKIE);
      return response;
    }

    // Return current user information
    return NextResponse.json({
      authenticated: true,
      user: {
        id: accessUser.id,
        name: accessUser.name,
        email: accessUser.email,
        allowed_roles: accessUser.allowed_roles,
        can_view_schedules: accessUser.can_view_schedules,
        can_view_activity: accessUser.can_view_activity,
      },
    });
  } catch (error) {
    console.error("Access session verification error:", error);

    return NextResponse.json(
      { error: "Could not verify access session." },
      { status: 500 }
    );
  }
}
