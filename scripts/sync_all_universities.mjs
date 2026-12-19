import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const DEGREE_SPLITS = [
  "วิทยาศาสตรบัณฑิต",
  "ศิลปศาสตรบัณฑิต",
  "บริหารธุรกิจบัณฑิต",
  "วิศวกรรมศาสตรบัณฑิต",
  "ศึกษาศาสตรบัณฑิต",
  "ครุศาสตรบัณฑิต",
  "นิติศาสตรบัณฑิต",
  "รัฐศาสตรบัณฑิต",
  "รัฐประศาสนศาสตรบัณฑิต",
  "บัญชีบัณฑิต",
  "เศรษฐศาสตรบัณฑิต",
  "พยาบาลศาสตรบัณฑิต",
  "สาธารณสุขศาสตรบัณฑิต",
  "เกษตรศาสตรบัณฑิต",
  "เทคโนโลยีบัณฑิต",
  "นิเทศศาสตรบัณฑิต",
  "สถาปัตยกรรมศาสตรบัณฑิต",
  "เภสัชศาสตรบัณฑิต",
  "แพทยศาสตรบัณฑิต",
  "ทันตแพทยศาสตรบัณฑิต",
  "สัตวแพทยศาสตรบัณฑิต",
  "สังคมสงเคราะห์ศาสตรบัณฑิต",
  "ศิลปกรรมศาสตรบัณฑิต",
  "อักษรศาสตรบัณฑิต",
  "มนุษยศาสตรบัณฑิต",
  "อุตสาหกรรมศาสตรบัณฑิต",
  "สหเวชศาสตรบัณฑิต",
  "ดุริยางคศาสตรบัณฑิต",
  "ทัศนมาตรศาสตรบัณฑิต",
  "การแพทย์แผนไทยบัณฑิต",
];

// 10 polite batches covering major Thai public, autonomous, Rajabhat, Rajamangala & private universities
// (STOU / มสธ. was already synced in full via scripts/sync_stou_accreditation.mjs)
export const JOBS = {
  1: ["รามคำแหง", "จุฬาลงกรณ์", "ธรรมศาสตร์"],
  2: ["เกษตรศาสตร์", "มหิดล", "เชียงใหม่"],
  3: ["ขอนแก่น", "สงขลานครินทร์", "ศรีนครินทรวิโรฒ"],
  4: ["ศิลปากร", "บูรพา", "นเรศวร"],
  5: ["มหาสารคาม", "อุบลราชธานี", "แม่ฟ้าหลวง", "แม่โจ้"],
  6: ["ทักษิณ", "วลัยลักษณ์", "พะเยา", "นราธิวาสราชนครินทร์", "นครพนม"],
  7: ["ลาดกระบัง", "พระจอมเกล้าธนบุรี", "พระจอมเกล้าพระนครเหนือ", "เทคโนโลยีสุรนารี"],
  8: ["สวนดุสิต", "ราชภัฏ", "เทคโนโลยีราชมงคล"],
  9: ["มหาวิทยาลัยกรุงเทพ", "หอการค้าไทย", "รังสิต", "ศรีปทุม", "อัสสัมชัญ"],
  10: ["ธุรกิจบัณฑิตย์", "มหาวิทยาลัยสยาม", "เกษมบัณฑิต", "หัวเฉียวเฉลิมพระเกียรติ", "พายัพ", "เวสเทิร์น", "ปทุมธานี", "กรุงเทพธนบุรี"],
};

const jobNum = Number(process.argv[2] || "0");
if (!JOBS[jobNum]) {
  console.error(`Usage: node scripts/sync_all_universities.mjs <1..${Object.keys(JOBS).length}>`);
  process.exit(1);
}

const sqlEscape = (v) => (v == null ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchOcsc(university, degree, isLetter) {
  const res = await fetch("https://accreditation.ocsc.go.th/accreditationapi/curriculums/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({
      isGov: true,
      isPrivate: true,
      level: 8,
      university,
      faculty: "",
      degree,
      branch: "",
      isLetter,
    }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${university}/${degree} (isLetter=${isLetter})`);
  const text = await res.text();
  if (!text || !text.trim()) return [];
  const data = JSON.parse(text);
  return Array.isArray(data) ? data : (Array.isArray(data?.value) ? data.value : []);
}

async function syncUniversity(university, dedup) {
  let uniCount = 0;
  for (const isLetter of [true, false]) {
    const initial = await fetchOcsc(university, "", isLetter);
    let added = 0;
    for (const item of initial) {
      if (item?.id != null && !dedup.has(item.id)) {
        dedup.set(item.id, { ...item, _isLetter: isLetter ? 1 : 0 });
        added++;
      } else if (item?.id != null && isLetter) {
        dedup.set(item.id, { ...item, _isLetter: 1 });
      }
    }
    uniCount += added;

    // If OCSC hit its 50-item cap, split automatically by degree name
    if (initial.length >= 50) {
      console.log(`    ↳ [${university}] isLetter=${isLetter} hit 50-item cap — splitting by degree...`);
      for (const deg of DEGREE_SPLITS) {
        try {
          const part = await fetchOcsc(university, deg, isLetter);
          for (const item of part) {
            if (item?.id != null && (!dedup.has(item.id) || isLetter)) {
              if (!dedup.has(item.id)) uniCount++;
              dedup.set(item.id, { ...item, _isLetter: isLetter ? 1 : 0 });
            }
          }
          await sleep(120);
        } catch (err) {
          console.log(`      [warn] ${university}/${deg}: ${err.message}`);
        }
      }
    }
    await sleep(250);
  }
  console.log(`  - ${university}: +${uniCount} new unique records`);
}

(async () => {
  const targets = JOBS[jobNum];
  console.log(`[Job ${jobNum}/${Object.keys(JOBS).length}] Syncing:`, targets.join(", "));
  const dedup = new Map();

  for (const uni of targets) {
    try {
      await syncUniversity(uni, dedup);
    } catch (err) {
      console.log(`  [ERROR] ${uni}: ${err.message}`);
    }
    await sleep(400);
  }

  console.log(`[Job ${jobNum}] Preparing D1 upsert for ${dedup.size} unique curriculums...`);
  if (dedup.size === 0) {
    console.log(`[Job ${jobNum}] Nothing to insert.`);
    return;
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

  // Split SQL into chunks of 200 statements to stay fast & well under D1 upload limits
  const chunkSize = 200;
  for (let i = 0; i < lines.length; i += chunkSize) {
    const chunk = lines.slice(i, i + chunkSize);
    const sqlPath = path.resolve(process.cwd(), `tmp_uni_job${jobNum}_${i}.sql`);
    fs.writeFileSync(sqlPath, chunk.join("\n"), "utf8");
    try {
      execSync(`npx wrangler d1 execute preexam --remote --file="${sqlPath}"`, {
        cwd: path.resolve(process.cwd(), "worker"),
        stdio: "pipe",
      });
      console.log(`  ↳ Upserted chunk ${Math.floor(i / chunkSize) + 1}/${Math.ceil(lines.length / chunkSize)} (${chunk.length} rows)`);
    } finally {
      try { fs.unlinkSync(sqlPath); } catch {}
    }
  }
  console.log(`[Job ${jobNum}] DONE! (${dedup.size} unique curriculums synced)`);
})();
