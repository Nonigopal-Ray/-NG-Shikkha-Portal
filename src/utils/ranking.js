import { gradeOf } from './helpers';

/**
 * Ranking algorithm (standard competition ranking):
 *   1. sort by total marks, highest first; equal totals ordered by roll
 *   2. students with equal totals share the same rank, next rank skips (1, 2, 2, 4)
 * rows: [{ id, roll, name, total, ... }]
 */
export function rankStudents(rows) {
  const sorted = [...rows].sort((a, b) => b.total - a.total || a.roll - b.roll);
  let rank = 0;
  let prev = null;
  return sorted.map((r, i) => {
    if (prev === null || r.total !== prev) { rank = i + 1; prev = r.total; }
    return { ...r, rank };
  });
}

/**
 * Build the result table for a class.
 * students: [{ id, current_roll, name }]
 * tests:    [{ id, subject, title, full_marks }]
 * marks:    [{ class_test_id, student_id, marks_obtained, is_absent }]
 * Absent / missing marks count as 0.
 */
export function buildResult(students, tests, marks) {
  const byKey = new Map(marks.map((m) => [`${m.class_test_id}|${m.student_id}`, m]));
  const fullTotal = tests.reduce((s, t) => s + Number(t.full_marks), 0);

  const rows = students.map((s) => {
    const per = tests.map((t) => {
      const m = byKey.get(`${t.id}|${s.id}`);
      return { absent: !!m?.is_absent, value: m && !m.is_absent && m.marks_obtained != null ? Number(m.marks_obtained) : null };
    });
    const total = per.reduce((sum, p) => sum + (p.value ?? 0), 0);
    const pct = fullTotal ? (total / fullTotal) * 100 : 0;
    return { id: s.id, roll: s.current_roll, name: s.name, per, total, pct, grade: gradeOf(pct).g };
  });
  return { fullTotal, rows: rankStudents(rows) };
}
