import { createRequire } from "module";
import fs from "fs";
const require = createRequire(import.meta.url);
const pdfParse = require("d:/DEV/PreExam/node_modules/pdf-parse");

function decodePageText(raw, isUis = false) {
  let s = String(raw || "");
  if (/[\u0E3C\u0E3D\u0E3E\u0E5B\u0E8B\u0E8C\u0E8F]/.test(s)) {
    const charMap = {
      "\u0E3C": "เ", "\u0E3D": "แ", "\u0E3E": "โ", "\u0E3F": "ใ",
      "\u0E40": "ไ", "\u0E44": "่", "\u0E45": "้", "\u0E5B": " ",
      "\u0E8B": "่", "\u0E8C": "้", "\u0E8D": "๊", "\u0E8E": "๋",
      "\u0E8F": "์", "\u0E83": "ี", "\u0E82": "ิ", "\u0E84": "ื",
      "\u0E93": "ั", "\u0E4E": "๒", "\u0E4F": "๓", "\u0E50": "๔",
      "\u0E51": "๕", "\u0E52": "๖", "\u0E53": "๗", "\u0E54": "๘",
      "\u0E55": "๙", "\u0E4C": "๐",
    };
    let out = "";
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === "\u0E4D") {
        if (s[i + 1] === "\u0E32") { out += "ำ"; i++; }
        else { out += "๑"; }
      } else {
        out += charMap[ch] ?? ch;
      }
    }
    s = out;
    s = s.replace(/([\u0E01-\u0E2E])๑า/g, "$1ำ");
    s = s.replace(/เปัน/g, "เป็น").replace(/เหใน/g, "เห็น").replace(/สำเรใจ/g, "สำเร็จ");
  }
  s = s.replace(/\u0E4D\u0E32/g, "ำ");
  s = s.replace(/ไม่\s*ต\s*่?\s*[ำํ]า?\s*กว่า/g, "ไม่ต่ำกว่า").replace(/ไม่ต่\s*ำกว่\s*ำ/g, "ไม่ต่ำกว่า");
  if (isUis) {
    // UIS PDF uses 'ำ' (U+0E33) as 'า' in almost every Thai word (e.g. กำร -> การ, ข้ำรำชกำร -> ข้าราชการ, ศึกษำ -> ศึกษา)
    s = s
      .replace(/ส\s+ำนักงำน/g, "สำนักงาน")
      .replace(/ตำ\s*แหน่ง/g, "ตำแหน่ง")
      .replace(/ต\s+ำแหน่ง/g, "ตำแหน่ง")
      .replace(/จ\s+ำนวน/g, "จำนวน")
      .replace(/ก\s+ำลัง/g, "กำลัง")
      .replace(/ไม่ต่\s*ำกว่\s*ำ/g, "ไม่ต่ำกว่า")
      .replace(/ต่ำกว่ำ/g, "ต่ำกว่า")
      .replace(/ส\s+ำขำ/g, "สาขา")
      .replace(/สำขำวิชำ/g, "สาขาวิชา")
      .replace(/ศึกษำ/g, "ศึกษา")
      .replace(/ข้ำรำชกำร/g, "ข้าราชการ")
      .replace(/ปฏิบัติกำร/g, "ปฏิบัติการ")
      .replace(/มหำวิทยำลัย/g, "มหาวิทยาลัย")
      .replace(/สถำบัน/g, "สถาบัน")
      .replace(/รำชกำร/g, "ราชการ")
      .replace(/พัฒนำ/g, "พัฒนา")
      .replace(/วิชำ/g, "วิชา")
      .replace(/ภำษำ/g, "ภาษา")
      .replace(/ศำสตร์/g, "ศาสตร์")
      .replace(/รัฐศำสตร์/g, "รัฐศาสตร์")
      .replace(/นิติศำสตร์/g, "นิติศาสตร์")
      .replace(/วิศวกรรมศำสตร์/g, "วิศวกรรมศาสตร์")
      .replace(/วิทยำศำสตร์/g, "วิทยาศาสตร์")
      .replace(/เศรษฐศำสตร์/g, "เศรษฐศาสตร์")
      .replace(/บริหำร/g, "บริหาร")
      .replace(/จัดกำร/g, "จัดการ")
      .replace(/สำธำรณ/g, "สาธารณ")
      .replace(/กลำง/g, "กลาง")
      .replace(/ด้ำน/g, "ด้าน")
      .replace(/อย่ำง/g, "อย่าง")
      .replace(/ต่ำง/g, "ต่าง")
      .replace(/ร่ำง/g, "ร่าง")
      .replace(/ว่ำ/g, "ว่า")
      .replace(/มำก/g, "มาก")
      .replace(/ตำม/g, "ตาม")
      .replace(/ภำย/g, "ภาย")
      .replace(/กำร/g, "การ")
      .replace(/อำ/g, "อา")
      .replace(/บ้ำง/g, "บ้าง")
      .replace(/ท้ำย/g, "ท้าย")
      .replace(/รำย/g, "ราย")
      .replace(/งำน/g, "งาน")
      .replace(/นำน/g, "นาน")
      .replace(/บ้ำน/g, "บ้าน")
      .replace(/คำด/g, "คาด")
      .replace(/ถำม/g, "ถาม")
      .replace(/หำก/g, "หาก")
      .replace(/ทำง/g, "ทาง")
      .replace(/สำมำรถ/g, "สามารถ");
  }
  const thDigits = "๐๑๒๓๔๕๖๗๘๙";
  s = s.replace(/[๐-๙]/g, (d) => String(thDigits.indexOf(d)));
  s = s.replace(/(\d{5,7})\s+(\d{1,3})\b/g, "$1$2");
  s = s.replace(/(\d)\s*\.\s*(\d{2})/g, "$1.$2");
  s = s.replace(/\s+/g, " ").trim();
  return s;
}

async function fetchPdfPages(url, isUis = false) {
  const res = await fetch(url);
  const buf = Buffer.from(await res.arrayBuffer());
  const pages = [];
  await pdfParse(buf, {
    pagerender: async (pageData) => {
      const tc = await pageData.getTextContent();
      const str = tc.items.map((it) => it.str).join(" ");
      pages.push(decodePageText(str, isUis));
      return str;
    },
  });
  return pages;
}

function parseQualifications(block, programType) {
  const b = String(block || "");
  const gpaMatch = b.match(/ไม่ต่ำกว่า\s*(\d+\.\d{2})/) || b.match(/(\d\.\d{2})\s*(?:หรือเทียบได้|ขึ้นไป)/);
  const min_gpax = gpaMatch ? parseFloat(gpaMatch[1]) : 0;

  const ageMatch = b.match(/อายุไม่เกิน\s*(\d+)\s*ปี/);
  const max_age = ageMatch ? parseInt(ageMatch[1], 10) : 0;

  let accepts_studying = /กำลังศึกษา|ที่จะศึกษาในชั้นปีสุดท้าย/.test(b) ? 1 : 0;
  let accepts_graduated = /สำเร็จการศึกษา|ได้รับปริญญา|ได้รับวุฒิ/.test(b) ? 1 : 0;
  if (programType === "uis") {
    accepts_studying = 1;
    accepts_graduated = 0;
  } else if (!accepts_studying && !accepts_graduated) {
    accepts_graduated = 1;
  }

  let accepts_bachelor = /ปริญญาตรี/.test(b) ? 1 : 0;
  let accepts_master = /ปริญญาโท/.test(b) ? 1 : 0;
  if (!accepts_bachelor && !accepts_master) accepts_bachelor = 1;

  const reqIdx = b.search(/(?:-\s*)?(?:1\.\s*)?(?:เป็นผู้|กำลังศึกษา|ได้รับปริญญา|สำเร็จการศึกษา)/);
  const head = reqIdx !== -1 ? b.slice(0, reqIdx) : b;
  const qualPart = reqIdx !== -1 ? b.slice(reqIdx) : b;

  let study_level = "ป.โท";
  if (programType === "uis") {
    study_level = "ป.โท";
  } else if (/โท\s*-\s*เอก|โท-เอก|ปริญญาโท\s*-\s*เอก/.test(head)) {
    study_level = "ป.โท-เอก";
  } else if (/\sเอก\s|ระดับปริญญาเอก/.test(head)) {
    study_level = "ป.เอก";
  } else if (/สำเร็จการศึกษาระดับปริญญาโท|ได้รับปริญญาโท/.test(qualPart) && !/ปริญญาตรี/.test(qualPart)) {
    study_level = "ป.เอก";
  }

  const majorSet = new Set();
  if (/ทุกสาขาวิชา|ไม่จำกัดสาขา/.test(qualPart)) {
    majorSet.add("ทุกสาขาวิชา");
  }
  const majorRe = /(?:สาขาวิชา|สาขา|ทาง)([^\s,.;()]+(?:\s+(?!หรือ|และ|ตาม|ใน|ที่|ของ|ระดับ|ไม่|ต้อง|ซึ่ง|คะแนน|อายุ|และต้อง)[^\s,.;()]+){0,2})/g;
  let m;
  while ((m = majorRe.exec(qualPart)) !== null) {
    const cleaned = m[0].replace(/(หรือ|และ|ฯลฯ)$/g, "").trim();
    if (cleaned.length >= 5 && !/ที่จะไปศึกษา|หลัก/.test(cleaned)) {
      majorSet.add(cleaned);
    }
  }

  const requires_license = /ใบอนุญาต.*ประกอบวิชาชีพ/.test(b) ? 1 : 0;

  return {
    min_gpax,
    max_age,
    accepts_studying,
    accepts_graduated,
    accepts_bachelor,
    accepts_master,
    study_level,
    accepted_majors: [...majorSet].slice(0, 12).join(", "),
    requires_license,
    required_education: qualPart.slice(0, 600).trim(),
  };
}

function parseUnitsFromPages(pages, codeRegex, programMeta) {
  // Find where Appendix 1 starts and Appendix 2 starts by page
  let startPage = 0;
  let endPage = pages.length;
  for (let i = 0; i < pages.length; i++) {
    if (i > 4 && startPage === 0 && (pages[i].includes("รายละเอียดทุนรัฐบาล") || pages[i].includes("เอกสารแนบท้าย 1") || codeRegex.test(pages[i]))) {
      codeRegex.lastIndex = 0;
      startPage = i;
    }
    if (i > startPage && (pages[i].includes("เอกสารหมายเลข 2") || pages[i].includes("เอกสารแนบท้าย 2") || pages[i].includes("ภารกิจหลัก/โครงการสำคัญ"))) {
      endPage = i;
      break;
    }
  }
  const app1Text = pages.slice(startPage, endPage).join("\n");
  codeRegex.lastIndex = 0;

  const codePos = new Map();
  let m;
  while ((m = codeRegex.exec(app1Text)) !== null) {
    if (!codePos.has(m[1])) codePos.set(m[1], m.index);
  }

  const ordered = [...codePos.entries()].sort((a, b) => a[1] - b[1]);
  const units = [];
  for (let i = 0; i < ordered.length; i++) {
    const [unit_code, start] = ordered[i];
    const end = i + 1 < ordered.length ? ordered[i + 1][1] : Math.min(app1Text.length, start + 2200);
    const block = app1Text.slice(start, end).trim();

    let agency = "";
    let title = "";
    const posMatch = block.match(/ตำแหน่งที่จะบรรจุ\s+([^\n]+?)\s+(?:กลุ่มสาขาวิชา|ประเทศ)/);
    if (posMatch) title = posMatch[1].trim();

    const agMatch = block.match(new RegExp(`${unit_code}\\s+(.+?)\\s+(?:ตำแหน่งที่จะบรรจุ|กลุ่มที่|สาขา)`));
    if (agMatch) agency = agMatch[1].trim();

    if (!title && programMeta.program_type === "uis") {
      const uisHead = block.match(new RegExp(`${unit_code}\\s+(.+?)\\s+(กลุ่มที่\\s*\\d+|สาขา)`));
      if (uisHead) {
        const parts = uisHead[1].trim();
        const posSplit = parts.match(/^(.+?)\s+((?:นัก|นิติกร|วิศวกร|เศรษฐกร|เจ้าพนักงาน)[^\s]*(?:\s+ปฏิบัติการ)?)$/);
        if (posSplit) {
          agency = posSplit[1].trim();
          title = posSplit[2].trim();
        } else {
          agency = parts;
          title = parts;
        }
      }
    }

    if (!title && programMeta.program_type === "scholar_scitech") {
      const deptM = block.match(new RegExp(`${unit_code}\\s+(.+?)\\s+(?:สาขา|กรณี|ระดับ)`));
      if (deptM) agency = deptM[1].trim();
      title = `อาจารย์/นักวิจัย (${agency.slice(0, 60) || unit_code})`;
    }

    const q = parseQualifications(block, programMeta.program_type);
    let quota_count = 1;
    const qm = block.match(/\b(\d{1,2})\s+(?:-\s*กำลังศึกษา|1\.\s*เป็นผู้)/) || block.match(/\s(\d{1,2})\s*$/);
    if (qm) quota_count = parseInt(qm[1], 10) || 1;

    units.push({
      id: `${programMeta.program_type}_${unit_code}`,
      unit_code,
      program_type: programMeta.program_type,
      program_label: programMeta.program_label,
      title: title || `ทุนรัฐบาล หน่วยทุน ${unit_code}`,
      agency: agency || "สำนักงาน ก.พ.",
      study_level: q.study_level,
      required_education: q.required_education,
      accepted_majors: q.accepted_majors,
      accepts_bachelor: q.accepts_bachelor,
      accepts_master: q.accepts_master,
      accepts_studying: q.accepts_studying,
      accepts_graduated: q.accepts_graduated,
      min_gpax: q.min_gpax || programMeta.default_gpax || 0,
      max_age: q.max_age || programMeta.default_age || 0,
      requires_license: q.requires_license,
      quota_count,
      application_end: programMeta.application_end,
      pdf_url: programMeta.url,
      source_url: programMeta.source_url,
    });
  }
  return units;
}

const sources = [
  {
    program_type: "scholar_general",
    program_label: "ทุนรัฐบาลทั่วไป (บรรจุก่อนไปศึกษา)",
    url: "https://s3-bkk.nipa.cloud/scholar-ocsc-pub/Doc/017001_20261216_01.pdf",
    source_url: "https://scholar.ocsc.go.th/SCHOLARRegisterWeb/home",
    application_end: "29 ธ.ค. 2569",
    default_gpax: 2.75,
    default_age: 35,
    codeRegex: /\b(70015\d{4})\b/g,
  },
  {
    program_type: "scholar_regional",
    program_label: "ทุนรัฐบาลส่วนภูมิภาค (บรรจุก่อนไปศึกษา)",
    url: "https://s3-bkk.nipa.cloud/scholar-ocsc-pub/Doc/017001_20261109_02.pdf",
    source_url: "https://scholar.ocsc.go.th/SCHOLARRegisterWeb/home",
    application_end: "29 ธ.ค. 2569",
    default_gpax: 2.75,
    default_age: 35,
    codeRegex: /\b(70018\d{4})\b/g,
  },
  {
    program_type: "scholar_scitech",
    program_label: "ทุนวิทยาศาสตร์และเทคโนโลยี (อว.)",
    url: "https://s3-bkk.nipa.cloud/scholar-ocsc-pub/Doc/017001_20261110_02.pdf",
    source_url: "https://scholar.ocsc.go.th/SCHOLARRegisterWeb/home",
    application_end: "29 ธ.ค. 2569",
    default_gpax: 2.75,
    default_age: 35,
    codeRegex: /\b(700[2-9]\d{5})\b/g,
  },
  {
    program_type: "uis",
    program_label: "ทุนดึงดูดผู้มีศักยภาพสูง (UIS)",
    url: "https://s3-bkk.nipa.cloud/uis-ocsc-pub/017001_20261109_01.pdf",
    source_url: "https://uis.ocsc.go.th/UISRegisterWeb/",
    application_end: "29 ธ.ค. 2569",
    default_gpax: 3.0,
    default_age: 0,
    codeRegex: /\b(705\d{4})\b/g,
  },
];

let allUnits = [];
for (const src of sources) {
  const pages = await fetchPdfPages(src.url, src.program_type === "uis");
  const units = parseUnitsFromPages(pages, src.codeRegex, src);
  console.log(`${src.program_type}: ${units.length} units`);
  allUnits.push(...units);
}
console.log("TOTAL UNITS:", allUnits.length);

// Generate SQL file to create & seed scholarships table in D1
const esc = (v) => `'${String(v ?? "").replace(/'/g, "''")}'`;
const lines = [
  `CREATE TABLE IF NOT EXISTS scholarships (
    id TEXT PRIMARY KEY,
    unit_code TEXT,
    program_type TEXT,
    program_label TEXT,
    title TEXT,
    agency TEXT,
    study_level TEXT,
    required_education TEXT,
    accepted_majors TEXT,
    accepts_bachelor INTEGER DEFAULT 1,
    accepts_master INTEGER DEFAULT 0,
    accepts_studying INTEGER DEFAULT 1,
    accepts_graduated INTEGER DEFAULT 1,
    min_gpax REAL DEFAULT 0,
    max_age INTEGER DEFAULT 0,
    requires_license INTEGER DEFAULT 0,
    quota_count INTEGER DEFAULT 1,
    application_end TEXT,
    pdf_url TEXT,
    source_url TEXT,
    status TEXT DEFAULT 'published',
    created_at TEXT,
    updated_at TEXT
  );`,
];

const now = new Date().toISOString();
for (const u of allUnits) {
  lines.push(
    `INSERT OR REPLACE INTO scholarships (id, unit_code, program_type, program_label, title, agency, study_level, required_education, accepted_majors, accepts_bachelor, accepts_master, accepts_studying, accepts_graduated, min_gpax, max_age, requires_license, quota_count, application_end, pdf_url, source_url, status, created_at, updated_at) VALUES (${esc(u.id)}, ${esc(u.unit_code)}, ${esc(u.program_type)}, ${esc(u.program_label)}, ${esc(u.title)}, ${esc(u.agency)}, ${esc(u.study_level)}, ${esc(u.required_education)}, ${esc(u.accepted_majors)}, ${u.accepts_bachelor}, ${u.accepts_master}, ${u.accepts_studying}, ${u.accepts_graduated}, ${u.min_gpax}, ${u.max_age}, ${u.requires_license}, ${u.quota_count}, ${esc(u.application_end)}, ${esc(u.pdf_url)}, ${esc(u.source_url)}, 'published', ${esc(now)}, ${esc(now)});`
  );
}

const sqlPath = "C:/Users/jetsa/.gemini/antigravity/brain/5b99467d-7d80-448a-ba83-165eaf1d5e73/scratch/seed_scholarships.sql";
fs.writeFileSync(sqlPath, lines.join("\n"));
console.log("Wrote SQL seed:", sqlPath);
