import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getAdminDb } from "@/lib/supabase";
import {
  ACCESS_SESSION_COOKIE,
  readAccessSession,
  verifyAccessSession,
} from "@/lib/access-auth";
import { closeLoginActivity } from "@/lib/login-activity";

const VALID_ROLES = ["volunteer", "lead_volunteer", "executive"] as const;
type AllowedRole = (typeof VALID_ROLES)[number];

type AccessUser = {
  id: number;
  allowed_roles: string[];
  can_view_activity: boolean;
  is_active: boolean;
};

type RouteActor =
  | { type: "admin" }
  | { type: "access-user"; user: AccessUser };

async function resolveActor(req: Request, db: ReturnType<typeof getAdminDb>) {
  const authorization = req.headers.get("authorization") || "";
  const bearerToken = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (bearerToken) {
    const {
      data: { user },
      error,
    } = await db.auth.getUser(bearerToken);

    if (!error && user?.email) {
      const adminEmails = (process.env.ADMIN_EMAILS || "")
        .split(",")
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean);

      if (adminEmails.includes(user.email.toLowerCase())) {
        return { actor: { type: "admin" } as RouteActor };
      }
    }
  }

  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(ACCESS_SESSION_COOKIE)?.value;
  if (!sessionToken) {
    return {
      response: NextResponse.json(
        { error: "Login required." },
        { status: 401 },
      ),
    };
  }

  const signedSession = verifyAccessSession(sessionToken)
    || readAccessSession(sessionToken);
  const session = verifyAccessSession(sessionToken);
  if (!session?.userId) {
    if (signedSession) {
      await closeLoginActivity(db, signedSession.loginActivityId, "automatic");
    }
    return {
      response: NextResponse.json(
        { error: "Invalid session." },
        { status: 401 },
      ),
    };
  }

  const { data: accessUser, error } = await db
    .from("admin_access_users")
    .select("id,allowed_roles,can_view_activity,is_active")
    .eq("id", session.userId)
    .maybeSingle();

  if (error) throw error;
  if (!accessUser || !accessUser.is_active) {
    return {
      response: NextResponse.json(
        { error: "Access user is inactive or no longer exists." },
        { status: 403 },
      ),
    };
  }

  return {
    actor: { type: "access-user", user: accessUser as AccessUser } as RouteActor,
  };
}

export async function GET(req: Request) {
  try {
    const db = getAdminDb();
    const authResult = await resolveActor(req, db);

    if ("response" in authResult) return authResult.response;
    const actor = authResult.actor;

    // Delegated users must have the separate Activity permission enabled.
    if (actor.type === "access-user" && !actor.user.can_view_activity) {
      return NextResponse.json(
        { error: "You do not have permission to view member activity." },
        { status: 403 },
      );
    }

    const url = new URL(req.url);
    const studentId = url.searchParams.get("studentId") || "";

    if (!studentId) {
      return NextResponse.json(
        { error: "Student ID is required." },
        { status: 400 },
      );
    }

    // Confirm the selected member exists and enforce role access server-side.
    const { data: student, error: studentError } = await db
      .from("students")
      .select("id,role")
      .eq("id", studentId)
      .maybeSingle();

    if (studentError) throw studentError;
    if (!student) {
      return NextResponse.json(
        { error: "Member not found." },
        { status: 404 },
      );
    }

    if (actor.type === "access-user") {
      const allowedRoles = actor.user.allowed_roles.filter((role): role is AllowedRole =>
        VALID_ROLES.includes(role as AllowedRole),
      );

      if (!allowedRoles.includes(student.role as AllowedRole)) {
        return NextResponse.json(
          { error: "You do not have access to this member's activity." },
          { status: 403 },
        );
      }
    }

    const { data, error } = await db
      .from("user_activities")
      .select(`
        activity_id,
        activity_type,
        ip_address,
        browser,
        device,
        activity_details,
        success,
        created_at
      `)
      .eq("student_id", studentId)
      .order("created_at", { ascending: false });

    if (error) throw error;

    return NextResponse.json({
      activities: data || [],
      total: data?.length || 0,
    });
  } catch (error) {
    console.error("Admin activity fetch error:", error);
    return NextResponse.json(
      { error: "Could not load activity history." },
      { status: 500 },
    );
  }
}
