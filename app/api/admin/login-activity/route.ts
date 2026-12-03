import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/supabase";

async function verifyAdmin(req: Request) {
  const authorization = req.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return null;
  const db = getAdminDb();
  const { data: { user }, error } = await db.auth.getUser(token);
  const allowedEmails = (process.env.ADMIN_EMAILS || "")
    .split(",").map((email) => email.trim().toLowerCase()).filter(Boolean);
  if (error || !user?.email || !allowedEmails.includes(user.email.toLowerCase())) return null;
  return db;
}

export async function GET(req: Request) {
  try {
    const db = await verifyAdmin(req);
    if (!db) return NextResponse.json({ error: "Admin login required." }, { status: 401 });

    // Lazy cleanup records abandoned sessions without needing a scheduler.
    const expiry = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    const { error: expiryError } = await db.from("admin_access_user_login_activity")
      .update({ logout_time: new Date().toISOString(), logout_reason: "automatic" })
      .is("logout_time", null).lt("login_time", expiry);
    if (expiryError) throw expiryError;

    const accessUserId = new URL(req.url).searchParams.get("accessUserId");
    const { count: totalUsers, error: countError } = await db
      .from("admin_access_users").select("id", { count: "exact", head: true });
    if (countError) throw countError;
    const { data: activeRows, error: activeError } = await db
      .from("admin_access_user_login_activity").select("access_user_id").is("logout_time", null);
    if (activeError) throw activeError;
    const { data: users, error: usersError } = await db
      .from("admin_access_users").select("id,name,email,is_active").order("name");
    if (usersError) throw usersError;

    let activityQuery = db.from("admin_access_user_login_activity")
      .select("id,access_user_id,user_name,ip_address,browser,device,login_time,logout_time,logout_reason")
      .order("login_time", { ascending: false });
    if (accessUserId) activityQuery = activityQuery.eq("access_user_id", accessUserId);
    const { data: activities, error: activitiesError } = await activityQuery;
    if (activitiesError) throw activitiesError;

    const activeIds = new Set((activeRows || []).map((row) => String(row.access_user_id)));
    return NextResponse.json({
      summary: { totalUsers: totalUsers || 0, activeUsers: activeIds.size },
      users: (users || []).map((user) => ({ ...user, is_logged_in: activeIds.has(String(user.id)) })),
      activities: activities || [],
    });
  } catch (error) {
    console.error("Login activity fetch error:", error);
    return NextResponse.json({ error: "Could not load login activity." }, { status: 500 });
  }
}
