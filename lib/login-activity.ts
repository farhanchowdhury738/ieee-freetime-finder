import type { getAdminDb } from "@/lib/supabase";

type Db = ReturnType<typeof getAdminDb>;

export function getRequestInfo(req: Request) {
  const forwardedFor = req.headers.get("x-forwarded-for");
  const ipAddress = forwardedFor?.split(",")[0]?.trim()
    || req.headers.get("x-real-ip")
    || null;
  const userAgent = req.headers.get("user-agent") || "";
  const browser = /Edg\//.test(userAgent) ? "Microsoft Edge"
    : /Chrome\//.test(userAgent) ? "Google Chrome"
    : /Firefox\//.test(userAgent) ? "Mozilla Firefox"
    : /Safari\//.test(userAgent) ? "Safari"
    : userAgent ? "Unknown browser" : null;
  const device = /iPhone|iPad|iPod/.test(userAgent) ? "iOS device"
    : /Android/.test(userAgent) ? "Android device"
    : /Windows/.test(userAgent) ? "Windows"
    : /Macintosh/.test(userAgent) ? "macOS"
    : /Linux/.test(userAgent) ? "Linux"
    : userAgent ? "Unknown device" : null;

  return { ipAddress, browser, device, userAgent: userAgent || null };
}

/** Marks a still-open login exactly once. Safe to call on every expired request. */
export async function closeLoginActivity(
  db: Db,
  loginActivityId: string | undefined,
  reason: "manual" | "automatic",
) {
  if (!loginActivityId) return;
  const { error } = await db
    .from("admin_access_user_login_activity")
    .update({ logout_time: new Date().toISOString(), logout_reason: reason })
    .eq("id", loginActivityId)
    .is("logout_time", null);
  if (error) throw error;
}
