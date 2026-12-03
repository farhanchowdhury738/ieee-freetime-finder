export const DAYS = ["Saturday","Sunday","Monday","Tuesday","Wednesday","Thursday","Friday"] as const;
export type Day = typeof DAYS[number];
export type MemberRole = "volunteer" | "lead_volunteer" | "executive";
export type CourseInput = { courseName: string; days: Day[]; startTime: string; endTime: string };
export type FreeSlot = { start: string; end: string; durationMinutes: number };
export type ScheduleRow = { id: string; day: Day; start_time: string; end_time: string; course: { course_name: string } | null };
export type StudentRow = { id: string; name: string; student_id: string; role: MemberRole; created_at: string; courses: { id: string; course_name: string; course_schedules: { id: string; day: Day; start_time: string; end_time: string }[] }[] };
