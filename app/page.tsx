
"use client";

import { useState } from "react";
import Header from "@/components/Header";
import {
  DAYS,
  type Day,
  type MemberRole,
  type CourseInput,
} from "@/lib/types";
import {
  Plus,
  Trash2,
  CalendarDays,
  CheckCircle2,
  Search,
  RefreshCw,
} from "lucide-react";

type Mode = "submit" | "update";

const emptyCourse = (): CourseInput => ({
  courseName: "",
  days: [],
  startTime: "08:00",
  endTime: "09:00",
});

function minutes(time: string): number {
  const [hours, mins] = time.split(":").map(Number);
  return hours * 60 + mins;
}

function validateCourses(courses: CourseInput[]): string {
  if (!courses.length) {
    return "Please add at least one course.";
  }

  if (courses.length > 20) {
    return "You can add a maximum of 20 courses.";
  }

  const classesByDay = new Map<
    Day,
    { start: number; end: number; course: string }[]
  >();

  for (const course of courses) {
    if (!course.courseName.trim()) {
      return "Every course needs a course name.";
    }

    if (!course.days.length) {
      return `Please select at least one day for ${course.courseName}.`;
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

    for (const day of course.days) {
      const existing = classesByDay.get(day) || [];

      existing.push({
        start,
        end,
        course: course.courseName,
      });

      classesByDay.set(day, existing);
    }
  }

  for (const [day, classes] of classesByDay) {
    classes.sort((a, b) => a.start - b.start);

    for (let i = 1; i < classes.length; i++) {
      if (classes[i].start < classes[i - 1].end) {
        return `Overlapping classes found on ${day}: ${classes[i - 1].course} and ${classes[i].course}.`;
      }
    }
  }

  return "";
}

export default function Home() {
  const [mode, setMode] = useState<Mode>("submit");

  const [name, setName] = useState("");
  const [studentId, setStudentId] = useState("");
  const [role, setRole] = useState<MemberRole>("volunteer");

  const [courses, setCourses] = useState<CourseInput[]>([
    emptyCourse(),
  ]);

  const [searchId, setSearchId] = useState("");
  const [searchPin, setSearchPin] = useState(""); // PIN entered to verify an existing student
  const [generatedPin, setGeneratedPin] = useState(""); // PIN returned after a successful new submission
  const [loadedStudent, setLoadedStudent] = useState(false);

  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const update = (
    index: number,
    patch: Partial<CourseInput>
  ) => {
    setCourses((old) =>
      old.map((course, i) =>
        i === index ? { ...course, ...patch } : course
      )
    );
  };

  const toggleDay = (index: number, day: Day) => {
    const course = courses[index];

    update(index, {
      days: course.days.includes(day)
        ? course.days.filter((d) => d !== day)
        : [...course.days, day],
    });
  };

  const resetForm = () => {
    setName("");
    setStudentId("");
    setRole("volunteer");
    setCourses([emptyCourse()]);
    setSearchId("");
    setSearchPin("");
    setGeneratedPin("");
    setLoadedStudent(false);
    setError("");
    setMessage("");
  };

  const changeMode = (newMode: Mode) => {
    setMode(newMode);
    resetForm();
  };

  const addCourse = () => {
    setError("");
    setMessage("");

    if (courses.length >= 20) {
      setError("You can add a maximum of 20 courses.");
      return;
    }

    const validation = validateCourses(courses);

    if (validation) {
      setError(validation);
      return;
    }

    setCourses((old) => [...old, emptyCourse()]);
  };

  const removeCourse = (index: number) => {
    setCourses((old) =>
      old.filter((_, i) => i !== index)
    );

    setError("");
    setMessage("");
  };

  // UPDATE FLOW: GET /api/schedules must verify both studentId and pin before returning data.
  async function findSchedule(e: React.FormEvent) {
    e.preventDefault();

    setError("");
    setMessage("");

    if (!searchId.trim() || !/^\d{4}$/.test(searchPin)) {
      setError("Please enter your Student ID and 4-digit PIN.");
      return;
    }

    setSearching(true);
    setLoadedStudent(false);

    try {
      const res = await fetch(
        `/api/schedules?studentId=${encodeURIComponent(
          searchId.trim()
        )}&pin=${encodeURIComponent(searchPin)}`
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(
          data.error || "Unable to find your schedule."
        );
      }

      if (!data.student || !Array.isArray(data.courses)) {
        throw new Error("Invalid schedule data received.");
      }

      setName(data.student.name || "");
      setStudentId(data.student.studentId || searchId.trim());
      setRole(data.student.role as MemberRole);

      const savedCourses: CourseInput[] = data.courses.map(
        (course: {
          courseName: string;
          course_schedules?: {
            day: Day;
            start_time: string;
            end_time: string;
          }[];
          schedules?: {
            day: Day;
            start_time: string;
            end_time: string;
          }[];
        }) => {
          const schedules =
            course.course_schedules || course.schedules || [];

          return {
            courseName: course.courseName,
            days: schedules.map((schedule) => schedule.day),
            startTime:
              schedules[0]?.start_time?.slice(0, 5) || "08:00",
            endTime:
              schedules[0]?.end_time?.slice(0, 5) || "09:00",
          };
        }
      );

      setCourses(
        savedCourses.length ? savedCourses : [emptyCourse()]
      );

      setLoadedStudent(true);
      setMessage("Schedule found! You can now update your information.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setSearching(false);
    }
  }

  // SUBMIT FLOW: POST returns { ok: true, pin: "2564" }; PUT verifies the supplied pin.
  async function submit(e: React.FormEvent) {
    e.preventDefault();

    setError("");
    setMessage("");

    if (!name.trim() || !studentId.trim()) {
      setError("Please enter your name and Student ID.");
      return;
    }

    const validation = validateCourses(courses);

    if (validation) {
      setError(validation);
      return;
    }

    if (mode === "update" && !loadedStudent) {
      setError("Please find your schedule using your Student ID first.");
      return;
    }

    setBusy(true);

    try {
      const res = await fetch("/api/schedules", {
        method: mode === "submit" ? "POST" : "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          studentId,
          pin: mode === "update" ? searchPin : undefined, // PIN is required only when updating
          role,
          courses,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(
          data.error || "Could not save your schedule."
        );
      }

      if (mode === "submit") {
        // API must return the newly generated PIN as data.pin. Show it once to the student.
        if (!/^\d{4}$/.test(String(data.pin || ""))) {
          throw new Error("Schedule saved, but the API did not return a valid 4-digit PIN.");
        }
        setGeneratedPin(String(data.pin));
        setMessage(
          "Your schedule has been submitted successfully. Save your PIN for future updates."
        );

        setName("");
        setStudentId("");
        setRole("volunteer");
        setCourses([emptyCourse()]);
        // Keep generatedPin visible after resetting the form.
      } else {
        setMessage(
          "Your schedule has been updated successfully!"
        );

        setLoadedStudent(true);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Header />

      <main className="container mx-auto max-w-7xl px-3 py-6 sm:px-5 sm:py-8">

        {/* Page Heading */}
        <div className="mb-6">
          <div className="eyebrow mb-2">
            WEEKLY AVAILABILITY PORTAL
          </div>

          <h1 className="text-2xl font-black leading-tight text-[#092c45] sm:text-3xl">
            Share your class schedule.
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Submit your weekly class schedule or update your existing information.
          </p>
        </div>

        {/* Mode Selection */}
        <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => changeMode("submit")}
            className={`rounded-lg px-3 py-3 text-sm font-bold transition ${
              mode === "submit"
                ? "bg-white text-[#00629b] shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Submit Schedule
          </button>

          <button
            type="button"
            onClick={() => changeMode("update")}
            className={`rounded-lg px-3 py-3 text-sm font-bold transition ${
              mode === "update"
                ? "bg-white text-[#00629b] shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Update Schedule
          </button>
        </div>

        {/* Update Search */}
        {mode === "update" && (
          <section className="panel mb-5 p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-3">
              <div className="rounded-xl bg-[#eaf4f9] p-3 text-[#00629b]">
                <Search size={22} />
              </div>

              <div>
                <h2 className="text-lg font-extrabold text-[#092c45]">
                  Find Your Schedule
                </h2>

                <p className="text-xs text-slate-500">
                  Enter your Student ID and 4-digit PIN to access your schedule.
                </p>
              </div>
            </div>

            <form
              onSubmit={findSchedule}
              className="flex flex-col gap-3 sm:flex-row"
            >
              <input
                className="field flex-1"
                placeholder="Enter your Student ID"
                value={searchId}
                onChange={(e) => setSearchId(e.target.value)}
                required
              />

              <input
                className="field flex-1 sm:max-w-40"
                placeholder="4-digit PIN"
                inputMode="numeric"
                maxLength={4}
                value={searchPin}
                onChange={(e) => setSearchPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                required
              />

              <button
                type="submit"
                disabled={searching}
                className="btn btn-primary justify-center disabled:opacity-60"
              >
                {searching ? (
                  <>
                    <RefreshCw size={16} className="animate-spin" />
                    Searching...
                  </>
                ) : (
                  <>
                    <Search size={16} />
                    Find Schedule
                  </>
                )}
              </button>
            </form>

            {loadedStudent && (
              <div className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
                <CheckCircle2
                  size={16}
                  className="mr-2 inline"
                />
                Schedule loaded. You can edit the information below.
              </div>
            )}
          </section>
        )}

        {/* Main Form */}
        <form
          onSubmit={submit}
          className="space-y-5"
        >

          {/* Personal Information */}
          <section className="panel p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-3">
              <div className="rounded-xl bg-[#eaf4f9] p-3 text-[#00629b]">
                <CalendarDays size={22} />
              </div>

              <div>
                <h2 className="text-lg font-extrabold text-[#092c45]">
                  Personal Information
                </h2>

                <p className="text-xs text-slate-500">
                  Enter your basic information
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">

              {/* Full Name */}
              <label className="block text-sm font-bold text-[#23445a]">
                Full Name

                <input
                  className="field mt-2"
                  placeholder="Enter your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  disabled={mode === "update" && !loadedStudent}
                />
              </label>

              {/* Student ID */}
              <label className="block text-sm font-bold text-[#23445a]">
                Student ID

                <input
                  className="field mt-2"
                  placeholder="Enter your ID"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  required
                  disabled={mode === "update"}
                />
              </label>

              {/* Role */}
              <label className="block text-sm font-bold text-[#23445a]">
                Role

                <select
                  className="field mt-2"
                  value={role}
                  onChange={(e) =>
                    setRole(e.target.value as MemberRole)
                  }
                  disabled={mode === "update" && !loadedStudent}
                >
                  <option value="volunteer">Volunteer</option>
                  <option value="lead_volunteer">
                    Lead Volunteer
                  </option>
                  <option value="executive">Executive</option>
                </select>
              </label>

            </div>
          </section>

          {/* Course Schedule */}
          <section className="panel p-4 sm:p-5">

            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#092c45]">
                  Course Schedule
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Add your courses and select class days and times.
                </p>
              </div>

              <span className="pill">
                08:00 AM – 05:00 PM
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">

              {courses.map((c, i) => (
                <div
                  key={i}
                  className="relative rounded-xl border border-[#dce7ee] bg-[#fbfdfe] p-3 transition hover:border-[#9fc6da] hover:shadow-sm sm:p-4"
                >

                  {/* Course Header */}
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-sm font-extrabold text-[#23445a]">
                      COURSE {i + 1}
                    </span>

                    {courses.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeCourse(i)}
                        disabled={mode === "update" && !loadedStudent}
                        className="rounded-lg p-2 text-rose-500 transition hover:bg-rose-50 disabled:opacity-40"
                        aria-label="Remove course"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>

                  {/* Course Name */}
                  <label className="block text-sm font-bold text-[#23445a]">
                    Course Name

                    <input
                      className="field mt-2"
                      placeholder="Enter course name"
                      value={c.courseName}
                      onChange={(e) =>
                        update(i, {
                          courseName: e.target.value,
                        })
                      }
                      required
                      disabled={mode === "update" && !loadedStudent}
                    />
                  </label>

                  {/* Class Days */}
                  <div className="mt-3">
                    <div className="mb-2 text-sm font-bold text-[#23445a]">
                      Class Days
                    </div>

                    <div className="relative">
                      <details className="group">
                        <summary
                          className={`flex cursor-pointer list-none items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-3 text-sm text-slate-700 transition hover:border-sky-400 ${
                            mode === "update" && !loadedStudent
                              ? "pointer-events-none opacity-50"
                              : ""
                          }`}
                        >
                          <span className="truncate pr-2">
                            {c.days.length > 0
                              ? c.days.join(", ")
                              : "Select Days"}
                          </span>

                          <span className="shrink-0 text-slate-400">
                            ▼
                          </span>
                        </summary>

                        <div className="absolute left-0 right-0 z-20 mt-2 max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-white p-3 shadow-lg">
                          {DAYS.map((day) => (
                            <label
                              key={day}
                              className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm text-slate-700 hover:bg-slate-50"
                            >
                              <input
                                type="checkbox"
                                checked={c.days.includes(day)}
                                disabled={
                                  mode === "update" && !loadedStudent
                                }
                                onChange={() => toggleDay(i, day)}
                                className="h-4 w-4 accent-[#00629b]"
                              />

                              {day}
                            </label>
                          ))}
                        </div>
                      </details>
                    </div>
                  </div>

                  {/* Start Time & End Time */}
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:gap-3">

                    <label className="min-w-0 text-sm font-bold text-[#23445a]">
                      Start Time

                      <input
                        type="time"
                        className="field mt-2 w-full min-w-0 px-2"
                        min="08:00"
                        max="17:00"
                        value={c.startTime}
                        onChange={(e) =>
                          update(i, {
                            startTime: e.target.value,
                          })
                        }
                        disabled={mode === "update" && !loadedStudent}
                      />
                    </label>

                    <label className="min-w-0 text-sm font-bold text-[#23445a]">
                      End Time

                      <input
                        type="time"
                        className="field mt-2 w-full min-w-0 px-2"
                        min="08:00"
                        max="17:00"
                        value={c.endTime}
                        onChange={(e) =>
                          update(i, {
                            endTime: e.target.value,
                          })
                        }
                        disabled={mode === "update" && !loadedStudent}
                      />
                    </label>

                  </div>
                </div>
              ))}

            </div>

            {/* Add Another Course */}
            <button
              type="button"
              onClick={addCourse}
              disabled={
                (mode === "update" && !loadedStudent) ||
                courses.length >= 20
              }
              className="btn btn-light mt-4 w-full border border-dashed border-[#9fc6da] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus size={17} />
              Add Another Course
            </button>

          </section>

          {/* Error Message */}
          {error && (
            <div className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          {/* Newly generated PIN: shown after a successful first-time submission. */}
          {generatedPin && mode === "submit" && (
            <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:p-5">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                Your 4-digit update PIN
              </div>
              <div className="mt-2 text-3xl font-black tracking-[0.3em] text-emerald-900">
                {generatedPin}
              </div>
              <p className="mt-2 text-sm text-emerald-800">
                Save this PIN safely. You will need both your Student ID and this PIN to view or update your schedule.
              </p>
            </section>
          )}

          {/* Success Message */}
          {message && (
            <div className="flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
              <CheckCircle2 size={18} className="shrink-0" />
              {message}
            </div>
          )}

          {/* Submit / Update Button */}
          <button
            type="submit"
            disabled={
              busy ||
              (mode === "update" && !loadedStudent)
            }
            className="btn btn-primary w-full disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy
              ? mode === "submit"
                ? "Saving Schedule..."
                : "Updating Schedule..."
              : mode === "submit"
                ? "Save My Schedule"
                : "Update My Schedule"}
          </button>

        </form>

        {/* Footer */}
        <footer className="py-8 text-center text-xs text-slate-500">
          IEEE AIUB Student Branch · FreeTime Finder
        </footer>

      </main>
    </>
  );
}
