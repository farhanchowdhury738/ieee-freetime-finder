import type { FreeSlot } from "./types";
const OPEN = 8 * 60;
const CLOSE = 17 * 60;
export function toMinutes(value: string) { const [h,m] = value.split(":").map(Number); return h*60+m; }
export function formatTime(value: string) { const [h,m] = value.split(":").map(Number); const suffix = h >= 12 ? "PM" : "AM"; const hour = h % 12 || 12; return `${hour}:${String(m).padStart(2,"0")} ${suffix}`; }
export function formatDuration(minutes: number) { const h=Math.floor(minutes/60), m=minutes%60; return [h ? `${h} ${h===1?"Hour":"Hours"}` : "", m ? `${m} Min` : ""].filter(Boolean).join(" ") || "0 Min"; }
export function calculateFreeSlots(classes: {start_time:string;end_time:string}[]): FreeSlot[] {
  const sorted=[...classes].map(c=>({start:toMinutes(c.start_time),end:toMinutes(c.end_time)})).sort((a,b)=>a.start-b.start);
  const slots: FreeSlot[]=[]; let cursor=OPEN;
  for (const c of sorted) { if (c.start>cursor) slots.push({start: `${String(Math.floor(cursor/60)).padStart(2,"0")}:${String(cursor%60).padStart(2,"0")}`, end:`${String(Math.floor(c.start/60)).padStart(2,"0")}:${String(c.start%60).padStart(2,"0")}`, durationMinutes:c.start-cursor}); cursor=Math.max(cursor,c.end); }
  if (cursor<CLOSE) slots.push({start:`${String(Math.floor(cursor/60)).padStart(2,"0")}:${String(cursor%60).padStart(2,"0")}`,end:"17:00",durationMinutes:CLOSE-cursor});
  return slots;
}
export function totalClassMinutes(classes:{start_time:string;end_time:string}[]) { return classes.reduce((sum,c)=>sum+toMinutes(c.end_time)-toMinutes(c.start_time),0); }
