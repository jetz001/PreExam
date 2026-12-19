import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const FACULTIES = [
  // Job 1
  "สาขาวิชาคหกรรมศาสตร์",
  "สาขาวิชานิติศาสตร์",
  "สาขาวิชานิเทศศาสตร์",
  // Job 2
  "สาขาวิชามนุษยนิเวศศาสตร์",
  "สาขาวิชารัฐศาสตร์",
  "สาขาวิชาวิทยาการจัดการ",
  // Job 3
  "สาขาวิชาวิทยาศาสตร์สุขภาพ",
  "สาขาวิชาวิทยาศาสตร์และเทคโนโลยี",
  "สาขาวิชาศิลปศาสตร์",
  // Job 4
  "สาขาวิชาศึกษาศาสตร์",
  "สาขาวิชาเกษตรศาสตร์และสหกรณ์",
  "สาขาวิชาเศรษฐศาสตร์",
];

const jobNum = Number(process.argv[2] || "1");
if (jobNum < 1 || jobNum > 4) {
  console.error("Usage: node scripts/sync_stou_accreditation.mjs <1|2|3|4>");
  process.exit(1);
}

const batchFaculties = FACULTIES.slice((jobNum - 1) * 3, jobNum * 3);
const sqlEscape = (v) => (v == null ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);

async function fetchByFaculty(faculty, isLetter) {
  const res = await fetch("https://accreditation.ocsc.go.th/accreditationapi/curriculums/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({
      isGov: true,
      isPrivate: true,
      level: 8,
      university: "สุโข",
      faculty,
      degree: "",
      branch: "",
      isLetter,
    }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${faculty} (isLetter=${isLetter})`);
  const text = await res.text();
  if (!text || !text.trim()) return [];
  const data = JSON.parse(text);
  return Array.isArray(data) ? data : (Array.isArray(data?.value) ? data.value : []);
}

(async () => {
  console.log(`[Job ${jobNum}/4] Syncing STOU faculties:`, batchFaculties.join(", "));
  const dedup = new Map();

  for (const faculty of batchFaculties) {
    const [letterList, pendingList] = await Promise.all([
      fetchByFaculty(faculty, true),
      fetchByFaculty(faculty, false),
    ]);
    console.log(`  - ${faculty}: approved=${letterList.length}, pending=${pendingList.length}`);
    for (const item of letterList) {
      if (item?.id != null) dedup.set(item.id, { ...item, _isLetter: 1 });
    }
    for (const item of pendingList) {
      if (item?.id != null && !dedup.has(item.id)) dedup.set(item.id, { ...item, _isLetter: 0 });
    }
    // Small polite pause between faculties
    await new Promise((r) => setTimeout(r, 400));
  }

  const now = new Date().toISOString();
  const lines = [];
  for (const item of dedup.values()) {
    lines.push(
      `INSERT INTO accreditation_curriculums (id, university, degree, branch, faculty, level, level_id, category, accreditation1, accreditation2, note, letter_no, letter_date, cert, is_letter, is_job_matched, raw_json, updated_at) VALUES (` +
      [
        Number(item.id),
        sqlEscape(item.university || ""),
        sqlEscape(item.degree || ""),
        sqlEscape(item.branch || ""),
        sqlEscape(item.faculty || ""),
        sqlEscape(item.level || "ป.ตรี"),
        8,
        sqlEscape(item.category || "รัฐ"),
        sqlEscape(item.accreditation1 || ""),
        sqlEscape(item.accreditation2 || ""),
        sqlEscape(item.note || ""),
        sqlEscape(item.letterNo || ""),
        sqlEscape(item.letterDate || ""),
        item.cert ? 1 : 0,
        item._isLetter ? 1 : 0,
        item.isJobMatched ? 1 : 0,
        sqlEscape(JSON.stringify(item)),
        sqlEscape(now),
      ].join(", ") +
      `) ON CONFLICT(id) DO UPDATE SET university=excluded.university, degree=excluded.degree, branch=excluded.branch, faculty=excluded.faculty, level=excluded.level, category=excluded.category, accreditation1=excluded.accreditation1, accreditation2=excluded.accreditation2, note=excluded.note, letter_no=excluded.letter_no, letter_date=excluded.letter_date, cert=excluded.cert, is_letter=excluded.is_letter, is_job_matched=excluded.is_job_matched, raw_json=excluded.raw_json, updated_at=excluded.updated_at;`
    );
  }

  const sqlPath = path.resolve(process.cwd(), `tmp_stou_job${jobNum}.sql`);
  fs.writeFileSync(sqlPath, lines.join("\n"), "utf8");
  console.log(`[Job ${jobNum}/4] Upserting ${dedup.size} unique curriculums into remote D1...`);

  if (dedup.size > 0) {
    execSync(`npx wrangler d1 execute preexam --remote --file="${sqlPath}"`, {
      cwd: path.resolve(process.cwd(), "worker"),
      stdio: "inherit",
    });
  }
  try { fs.unlinkSync(sqlPath); } catch {}
  console.log(`[Job ${jobNum}/4] DONE! (${dedup.size} records synced)`);
})();
