
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/supabase";

// ============================================
// ADMIN AUTHORIZATION TYPE
// Explicit return type fixes TypeScript narrowing
// ============================================

type AdminAuthResult =
  | {
      authorized: true;
      db: ReturnType<typeof getAdminDb>;
    }
  | {
      authorized: false;
      status: number;
      error: string;
    };

// ============================================
// ADMIN AUTHORIZATION
// Only original Supabase Admin can manage users
// ============================================

async function verifyAdmin(
  req: Request
): Promise<AdminAuthResult> {
  const authHeader = req.headers.get("authorization") || "";

  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7)
    : "";

  if (!token) {
    return {
      authorized: false,
      status: 401,
      error: "Admin login required.",
    };
  }

  const db = getAdminDb();

  const {
    data: { user },
    error,
  } = await db.auth.getUser(token);

  if (error || !user) {
    return {
      authorized: false,
      status: 401,
      error: "Invalid admin session.",
    };
  }

  // Check whether the logged-in email belongs to an Admin
  const allowedEmails = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

  if (
    !user.email ||
    !allowedEmails.includes(user.email.toLowerCase())
  ) {
    return {
      authorized: false,
      status: 403,
      error: "Only Admin can manage access users.",
    };
  }

  return {
    authorized: true,
    db,
  };
}

// ============================================
// ALLOWED MEMBER ROLES
// ============================================

const VALID_ROLES = [
  "volunteer",
  "lead_volunteer",
  "executive",
];

// ============================================
// GET: FETCH ALL ACCESS USERS
// ============================================

export async function GET(req: Request) {
  try {
    // Verify original Admin authentication
    const auth = await verifyAdmin(req);

    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    // TypeScript now knows auth.db is available here
    const { data, error } = await auth.db
      .from("admin_access_users")
      .select(`
        id,
        name,
        email,
        allowed_roles,
        can_view_schedules,
        can_view_activity,
        is_active,
        created_at,
        updated_at
      `)
      .order("created_at", { ascending: false });

    if (error) throw error;

    return NextResponse.json({
      users: data || [],
      total: data?.length || 0,
    });
  } catch (error) {
    console.error("Access users fetch error:", error);

    return NextResponse.json(
      { error: "Could not load access users." },
      { status: 500 }
    );
  }
}

// ============================================
// POST: CREATE NEW ACCESS USER
// ============================================

export async function POST(req: Request) {
  try {
    // Verify original Admin authentication
    const auth = await verifyAdmin(req);

    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const body = await req.json();

    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    const allowedRoles = body.allowed_roles;
    const canViewSchedules = body.can_view_schedules;
    const canViewActivity = body.can_view_activity;

    // ========================================
    // VALIDATE REQUIRED FIELDS
    // ========================================

    if (!name || !email || !password) {
      return NextResponse.json(
        { error: "Name, email and password are required." },
        { status: 400 }
      );
    }

    // Basic email validation
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    // Password validation
    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    // ========================================
    // VALIDATE ALLOWED ROLES
    // ========================================

    if (
      !Array.isArray(allowedRoles) ||
      allowedRoles.length === 0 ||
      !allowedRoles.every(
        (role: unknown) =>
          typeof role === "string" &&
          VALID_ROLES.includes(role)
      ) ||
      new Set(allowedRoles).size !== allowedRoles.length
    ) {
      return NextResponse.json(
        { error: "Select at least one valid member role." },
        { status: 400 }
      );
    }

    // ========================================
    // VALIDATE PERMISSIONS
    // ========================================

    if (
      typeof canViewSchedules !== "boolean" ||
      typeof canViewActivity !== "boolean"
    ) {
      return NextResponse.json(
        { error: "Please provide valid permission settings." },
        { status: 400 }
      );
    }

    // ========================================
    // CREATE ACCESS USER
    // ========================================

    // TEMPORARY DEVELOPMENT:
    // Password is stored as plain text for testing only.
    // Replace with bcrypt/Argon2 hashing before production.

    const { data, error } = await auth.db
      .from("admin_access_users")
      .insert({
        name,
        email,
        password_hash: password,
        allowed_roles: allowedRoles,
        can_view_schedules: canViewSchedules,
        can_view_activity: canViewActivity,
        is_active: true,
      })
      .select(`
        id,
        name,
        email,
        allowed_roles,
        can_view_schedules,
        can_view_activity,
        is_active,
        created_at,
        updated_at
      `)
      .single();

    if (error) {
      // Handle duplicate email
      if (error.code === "23505") {
        return NextResponse.json(
          {
            error: "An access user with this email already exists.",
          },
          { status: 409 }
        );
      }

      throw error;
    }

    return NextResponse.json(
      {
        success: true,
        message: "Access user created successfully.",
        user: data,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Access user creation error:", error);

    return NextResponse.json(
      { error: "Could not create access user." },
      { status: 500 }
    );
  }
}


// ============================================
// PATCH: UPDATE ACCESS USER
// Supports Edit and Activate/Deactivate
// ============================================

export async function PATCH(req: Request) {
  try {
    // Only original Admin can update access users
    const auth = await verifyAdmin(req);

    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const body = await req.json();

    const id = Number(body.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return NextResponse.json(
        { error: "Valid access user ID is required." },
        { status: 400 }
      );
    }

    // Build update object only from supplied fields
    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    // Update name
    if (body.name !== undefined) {
      const name = String(body.name).trim();

      if (!name) {
        return NextResponse.json(
          { error: "Name cannot be empty." },
          { status: 400 }
        );
      }

      updates.name = name;
    }

    // Update email
    if (body.email !== undefined) {
      const email = String(body.email).trim().toLowerCase();

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json(
          { error: "Please enter a valid email address." },
          { status: 400 }
        );
      }

      updates.email = email;
    }

    // Update password only when a new password is provided
    if (body.password !== undefined && body.password !== "") {
      const password = String(body.password);

      if (password.length < 6) {
        return NextResponse.json(
          { error: "Password must be at least 6 characters." },
          { status: 400 }
        );
      }

      // TEMPORARY DEVELOPMENT ONLY:
      // Replace with password hashing before production.
      updates.password_hash = password;
    }

    // Update allowed roles
    if (body.allowed_roles !== undefined) {
      const roles = body.allowed_roles;

      if (
        !Array.isArray(roles) ||
        roles.length === 0 ||
        !roles.every(
          (role: unknown) =>
            typeof role === "string" &&
            VALID_ROLES.includes(role)
        ) ||
        new Set(roles).size !== roles.length
      ) {
        return NextResponse.json(
          { error: "Select at least one valid member role." },
          { status: 400 }
        );
      }

      updates.allowed_roles = roles;
    }

    // Update schedule permission
    if (body.can_view_schedules !== undefined) {
      if (typeof body.can_view_schedules !== "boolean") {
        return NextResponse.json(
          { error: "Invalid schedule permission." },
          { status: 400 }
        );
      }

      updates.can_view_schedules = body.can_view_schedules;
    }

    // Update activity permission
    if (body.can_view_activity !== undefined) {
      if (typeof body.can_view_activity !== "boolean") {
        return NextResponse.json(
          { error: "Invalid activity permission." },
          { status: 400 }
        );
      }

      updates.can_view_activity = body.can_view_activity;
    }

    // Activate or deactivate account
    if (body.is_active !== undefined) {
      if (typeof body.is_active !== "boolean") {
        return NextResponse.json(
          { error: "Invalid account status." },
          { status: 400 }
        );
      }

      updates.is_active = body.is_active;
    }

    // Save changes to database
    const { data, error } = await auth.db
      .from("admin_access_users")
      .update(updates)
      .eq("id", id)
      .select(`
        id,
        name,
        email,
        allowed_roles,
        can_view_schedules,
        can_view_activity,
        is_active,
        created_at,
        updated_at
      `)
      .maybeSingle();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "An access user with this email already exists." },
          { status: 409 }
        );
      }

      throw error;
    }

    if (!data) {
      return NextResponse.json(
        { error: "Access user not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Access user updated successfully.",
      user: data,
    });
  } catch (error) {
    console.error("Access user update error:", error);

    return NextResponse.json(
      { error: "Could not update access user." },
      { status: 500 }
    );
  }
}
