
import { NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import { getAdminDb } from "@/lib/supabase";
import {
  DAYS,
  type CourseInput,
  type Day,
  type MemberRole,
} from "@/lib/types";

type ScheduleCourse = {
  courseName: string;
  days: Day[];
  startTime: string;
  endTime: string;
};

const VALID_ROLES: MemberRole[] = [
  "volunteer",
  "lead_volunteer",
  "executive",
];

// Generate a random 4-digit PIN.
// Example: 2564 or 0831.
function generatePin(): string {
  return String(randomInt(0, 10000)).padStart(4, "0");
}

// Convert HH:MM into minutes.
function minutes(time: string): number {
  if (!/^\d{2}:\d{2}$/.test(time)) return NaN;

  const [hours, mins] = time.split(":").map(Number);

  if (hours > 23 || mins > 59) return NaN;

  return hours * 60 + mins;
}

// Validate all courses, days, times and overlapping classes.
function validateSchedule(courses: CourseInput[]): string | null {
  if (!Array.isArray(courses) || courses.length === 0) {
    return "At least one course is required.";
  }

  if (courses.length > 20) {
    return "You can add a maximum of 20 courses.";
  }

  const byDay = new Map<
    Day,
    { start: number; end: number; course: string }[]
  >();

  for (const course of courses) {
    if (!course.courseName?.trim()) {
      return "Every course needs a course name.";
    }

    if (!Array.isArray(course.days) || course.days.length === 0) {
      return `Select at least one day for ${course.courseName}.`;
    }

    if (course.days.some((day) => !DAYS.includes(day))) {
      return `Invalid class day for ${course.courseName}.`;
    }

    const start = minutes(course.startTime);
    const end = minutes(course.endTime);

    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 480 ||
      end > 1020 ||
      start >= end
    ) {
      return `Invalid time for ${course.courseName}. Classes must be between 08:00 AM and 05:00 PM, and start time must be before end time.`;
    }

    for (const day of new Set(course.days)) {
      const rows = byDay.get(day) || [];

      rows.push({
        start,
        end,
        course: course.courseName.trim(),
      });

      byDay.set(day, rows);
    }
  }

  for (const [day, rows] of byDay) {
    rows.sort((a, b) => a.start - b.start);

    for (let i = 1; i < rows.length; i++) {
      if (rows[i].start < rows[i - 1].end) {
        return `Overlapping classes found on ${day}: ${rows[i - 1].course} and ${rows[i].course}.`;
      }
    }
  }

  return null;
}

// Validate student information.
function validateStudent(
  name: string,
  studentId: string,
  role: string
): string | null {
  if (!name || !studentId) {
    return "Name and Student ID are required.";
  }

  if (name.length > 100 || studentId.length > 50) {
    return "Name or Student ID is too long.";
  }

  if (!VALID_ROLES.includes(role as MemberRole)) {
    return "Invalid role.";
  }

  return null;
}

// Save courses and their selected class days.
async function saveCourses(
  db: ReturnType<typeof getAdminDb>,
  studentDatabaseId: string,
  courses: CourseInput[]
) {
  for (const course of courses) {
    const { data: savedCourse, error: courseError } = await db
      .from("courses")
      .insert({
        student_id: studentDatabaseId,
        course_name: course.courseName.trim(),
      })
      .select("id")
      .single();

    if (courseError) throw courseError;

    const schedules = [...new Set(course.days)].map((day) => ({
      course_id: savedCourse.id,
      day,
      start_time: course.startTime,
      end_time: course.endTime,
    }));

    const { error: scheduleError } = await db
      .from("course_schedules")
      .insert(schedules);

    if (scheduleError) throw scheduleError;
  }
}


// Collect basic request information and save CREATE / UPDATE activity.
// IP and device details depend on headers provided by the hosting platform.
function getRequestInfo(req: Request) {
  const forwardedFor = req.headers.get("x-forwarded-for");
  const realIp = req.headers.get("x-real-ip");

  const ipAddress =
    forwardedFor?.split(",")[0]?.trim() ||
    realIp?.trim() ||
    null;

  const userAgent = req.headers.get("user-agent") || "";
  let browser = "Unknown";

  if (/Edg\//i.test(userAgent)) browser = "Edge";
  else if (/Chrome\//i.test(userAgent)) browser = "Chrome";
  else if (/Firefox\//i.test(userAgent)) browser = "Firefox";
  else if (/Safari\//i.test(userAgent)) browser = "Safari";

  let device = "Desktop";

  if (/iPad|Tablet/i.test(userAgent)) {
    device = "Tablet";
  } else if (/Mobile|Android|iPhone|iPod/i.test(userAgent)) {
    device = "Mobile";
  }

  return { ipAddress, browser, device, userAgent };
}

async function saveUserActivity(
  db: ReturnType<typeof getAdminDb>,
  req: Request,
  studentDatabaseId: string,
  activityType: "CREATE" | "UPDATE",
  activityDetails?: Record<string, unknown>
) {
  const requestInfo = getRequestInfo(req);

  const { error } = await db.from("user_activities").insert({
    student_id: studentDatabaseId,
    activity_type: activityType,
    ip_address: requestInfo.ipAddress,
    browser: requestInfo.browser,
    device: requestInfo.device,
    user_agent: requestInfo.userAgent,
    activity_details: activityDetails || null,
    success: true,
  });

  // Activity logging should not turn a successfully saved schedule into an API failure.
  if (error) {
    console.error("User activity logging error:", error);
  }
}

// Check whether a PIN contains exactly four digits.
function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

// ----------------------------------------------------
// GET: Find a student's schedule using Student ID + PIN.
// ----------------------------------------------------
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);

    const studentId = searchParams.get("studentId")?.trim() || "";
    const pin = searchParams.get("pin")?.trim() || "";

    if (!studentId || !pin) {
      return NextResponse.json(
        { error: "Student ID and 4-digit PIN are required." },
        { status: 400 }
      );
    }

    if (!isValidPin(pin)) {
      return NextResponse.json(
        { error: "Please enter a valid 4-digit PIN." },
        { status: 400 }
      );
    }

    const db = getAdminDb();

    // Find student and verify the PIN.
    const { data: student, error } = await db
      .from("students")
      .select("id, name, student_id, role, pin_hash")
      .eq("student_id", studentId)
      .maybeSingle();

    if (error) throw error;

    if (!student || student.pin_hash !== pin) {
      return NextResponse.json(
        { error: "Invalid Student ID or PIN." },
        { status: 401 }
      );
    }

    // Get all courses belonging to this student.
    const { data: courses, error: coursesError } = await db
      .from("courses")
      .select(`
        id,
        course_name,
        course_schedules (
          day,
          start_time,
          end_time
        )
      `)
      .eq("student_id", student.id);

    if (coursesError) throw coursesError;

    const formattedCourses: ScheduleCourse[] = (courses || []).map(
      (course: any) => {
        const schedules = course.course_schedules || [];

        return {
          courseName: course.course_name,
          days: schedules.map((s: any) => s.day),
          startTime: schedules[0]?.start_time?.slice(0, 5) || "08:00",
          endTime: schedules[0]?.end_time?.slice(0, 5) || "09:00",
        };
      }
    );

    // Do not return the stored PIN.
    return NextResponse.json({
      student: {
        name: student.name,
        studentId: student.student_id,
        role: student.role,
      },
      courses: formattedCourses,
    });
  } catch (error) {
    console.error("Schedule search error:", error);

    return NextResponse.json(
      { error: "Unable to find schedule. Please try again." },
      { status: 500 }
    );
  }
}

// ----------------------------------------------------
// POST: Submit a new schedule and generate a 4-digit PIN.
// ----------------------------------------------------
export async function POST(req: Request) {
  try {
    const body = await req.json();

    const name = String(body.name || "").trim();
    const studentId = String(body.studentId || "").trim();
    const role = String(body.role || "");
    const courses = body.courses as CourseInput[];

    const studentError = validateStudent(name, studentId, role);

    if (studentError) {
      return NextResponse.json(
        { error: studentError },
        { status: 400 }
      );
    }

    const scheduleError = validateSchedule(courses);

    if (scheduleError) {
      return NextResponse.json(
        { error: scheduleError },
        { status: 400 }
      );
    }

    const db = getAdminDb();

    // Check whether this Student ID already exists.
    const { data: existing, error: searchError } = await db
      .from("students")
      .select("id")
      .eq("student_id", studentId)
      .maybeSingle();

    if (searchError) throw searchError;

    if (existing) {
      return NextResponse.json(
        {
          error:
            "This Student ID already exists. Please use Update Schedule.",
        },
        { status: 409 }
      );
    }

    // Generate a unique PIN for this submission.
    const pin = generatePin();

    // Save the student and PIN.
    // Testing version: PIN is stored as plain text in pin_hash.
    const { data: student, error: insertError } = await db
      .from("students")
      .insert({
        name,
        student_id: studentId,
        role,
        pin_hash: pin,
      })
      .select("id")
      .single();

    if (insertError) throw insertError;

    // Save courses after student creation.
    await saveCourses(db, student.id, courses);

    // Record the successful CREATE activity.
    await saveUserActivity(db, req, student.id, "CREATE", {
      name,
      role,
      courseCount: courses.length,
    });

    // Return the PIN once so the student can save it.
    return NextResponse.json({
      ok: true,
      message: "Schedule submitted successfully.",
      pin,
    });
  } catch (error) {
    console.error("Schedule submit error:", error);

    return NextResponse.json(
      {
        error:
          "Unable to save schedule. Please check your Supabase setup.",
      },
      { status: 500 }
    );
  }
}

// ----------------------------------------------------
// PUT: Verify Student ID + PIN before updating schedule.
// ----------------------------------------------------
export async function PUT(req: Request) {
  try {
    const body = await req.json();

    const name = String(body.name || "").trim();
    const studentId = String(body.studentId || "").trim();
    const role = String(body.role || "");
    const pin = String(body.pin || "").trim();
    const courses = body.courses as CourseInput[];

    const studentError = validateStudent(name, studentId, role);

    if (studentError) {
      return NextResponse.json(
        { error: studentError },
        { status: 400 }
      );
    }

    // PIN is mandatory for updates.
    if (!isValidPin(pin)) {
      return NextResponse.json(
        { error: "A valid 4-digit PIN is required to update your schedule." },
        { status: 400 }
      );
    }

    const scheduleError = validateSchedule(courses);

    if (scheduleError) {
      return NextResponse.json(
        { error: scheduleError },
        { status: 400 }
      );
    }

    const db = getAdminDb();

    // Find student and verify PIN before changing anything.
    const { data: student, error: searchError } = await db
      .from("students")
      .select("id, pin_hash")
      .eq("student_id", studentId)
      .maybeSingle();

    if (searchError) throw searchError;

    if (!student || student.pin_hash !== pin) {
      return NextResponse.json(
        { error: "Invalid Student ID or PIN." },
        { status: 401 }
      );
    }

    // Update personal information.
    const { error: updateError } = await db
      .from("students")
      .update({
        name,
        role,
      })
      .eq("id", student.id);

    if (updateError) throw updateError;

    // Find existing courses.
    const { data: oldCourses, error: oldCoursesError } = await db
      .from("courses")
      .select("id")
      .eq("student_id", student.id);

    if (oldCoursesError) throw oldCoursesError;

    const oldCourseIds = (oldCourses || []).map((c) => c.id);

    // Delete old schedules first.
    if (oldCourseIds.length > 0) {
      const { error: deleteSchedulesError } = await db
        .from("course_schedules")
        .delete()
        .in("course_id", oldCourseIds);

      if (deleteSchedulesError) throw deleteSchedulesError;
    }

    // Delete old courses.
    const { error: deleteCoursesError } = await db
      .from("courses")
      .delete()
      .eq("student_id", student.id);

    if (deleteCoursesError) throw deleteCoursesError;

    // Insert updated courses.
    await saveCourses(db, student.id, courses);

    // Record the successful UPDATE activity.
    await saveUserActivity(db, req, student.id, "UPDATE", {
      name,
      role,
      courseCount: courses.length,
    });

    return NextResponse.json({
      ok: true,
      message: "Schedule updated successfully.",
    });
  } catch (error) {
    console.error("Schedule update error:", error);

    return NextResponse.json(
      {
        error: "Unable to update schedule. Please try again.",
      },
      { status: 500 }
    );
  }
}
