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
  name: string;
  email: string;
  allowed_roles: string[];
  can_view_schedules: boolean;
  can_view_activity: boolean;
  is_active: boolean;
};

type RouteActor =
  | { type: "admin" }
  | { type: "access-user"; user: AccessUser };

/**
 * Authenticate either the original Supabase Admin or a delegated Access User.
 * The delegated user's latest permissions are always loaded from the database.
 */
async function getRouteActor(req: Request, db: ReturnType<typeof getAdminDb>) {
  // Keep the original Supabase Admin authentication working.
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

  // If there is no valid Admin session, check the custom Access User cookie.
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
    .select(
      "id,name,email,allowed_roles,can_view_schedules,can_view_activity,is_active",
    )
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
    const authResult = await getRouteActor(req, db);

    if ("response" in authResult) return authResult.response;
    const actor = authResult.actor;

    // The member list is shared by both tabs. An Access User needs at least
    // one of these permissions to load it; the UI controls which tab is shown.
    if (
      actor.type === "access-user" &&
      !actor.user.can_view_schedules &&
      !actor.user.can_view_activity
    ) {
      return NextResponse.json(
        { error: "You do not have permission to view member data." },
        { status: 403 },
      );
    }

    const url = new URL(req.url);
    const search = url.searchParams.get("search") || "";
    const requestedRole = url.searchParams.get("role") || "all";

    // Activity-only users need the member picker, not schedule/course details.
    // Do not send schedule data to them from the API.
    const canViewSchedules =
      actor.type === "admin" || actor.user.can_view_schedules;

    let query = db
      .from("students")
      .select(
        canViewSchedules
          ? "id,name,student_id,role,created_at,courses(id,course_name,course_schedules(id,day,start_time,end_time))"
          : "id,name,student_id,role,created_at",
      )
      .order("name");

    // Enforce allowed roles on the server before applying user-selected filters.
    if (actor.type === "access-user") {
      const allowedRoles = actor.user.allowed_roles.filter((role): role is AllowedRole =>
        VALID_ROLES.includes(role as AllowedRole),
      );

      if (allowedRoles.length === 0) {
        return NextResponse.json({
          students: [],
          summary: { total: 0, volunteer: 0, lead: 0, executive: 0 },
        });
      }

      query = query.in("role", allowedRoles);
    }

    if (search) {
      query = query.or(`name.ilike.%${search}%,student_id.ilike.%${search}%`);
    }

    if (VALID_ROLES.includes(requestedRole as AllowedRole)) {
      query = query.eq("role", requestedRole);
    }

    const { data, error } = await query;
    if (error) throw error;

    // Summary counts are also restricted to the Access User's allowed roles.
    const countForRole = async (role?: AllowedRole) => {
      let countQuery = db
        .from("students")
        .select("id", { count: "exact", head: true });

      if (actor.type === "access-user") {
        const allowedRoles = actor.user.allowed_roles.filter((item): item is AllowedRole =>
          VALID_ROLES.includes(item as AllowedRole),
        );
        if (allowedRoles.length === 0) return 0;
        countQuery = countQuery.in("role", allowedRoles);
      }

      if (role) countQuery = countQuery.eq("role", role);
      const { count, error: countError } = await countQuery;
      if (countError) throw countError;
      return count || 0;
    };

    const [total, volunteers, leads, executives] = await Promise.all([
      countForRole(),
      countForRole("volunteer"),
      countForRole("lead_volunteer"),
      countForRole("executive"),
    ]);

    return NextResponse.json({
      students: data || [],
      summary: {
        total,
        volunteer: volunteers,
        lead: leads,
        executive: executives,
      },
    });
  } catch (error) {
    console.error("Admin student fetch error:", error);
    return NextResponse.json(
      { error: "Could not load admin data." },
      { status: 500 },
    );
  }
}
