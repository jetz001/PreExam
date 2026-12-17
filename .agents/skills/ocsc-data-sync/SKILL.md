---
name: ocsc-data-sync
description: Fetch, parse, and sync Thai OCSC (สำนักงาน ก.พ.) government jobs, press releases, and scholarship PDF announcements (SCHOLARRegisterApi & UISRegisterApi) into PreExam's Cloudflare D1 database (`news` and `scholarships` tables), including legacy Thai PDF font decoding and qualification matching rules.
---

# OCSC Data Sync & PDF Extraction Skill

Use this skill whenever you need to fetch, inspect, update, or troubleshoot **งานราชการ (OCSC Jobs)**, **e-Accreditation matching**, or **ทุนรัฐบาล ก.พ. (Scholarships & UIS)** in PreExam.

---

## 1. Live OCSC APIs (No Auth / No Browser Required)

All endpoints below respond directly to standard `fetch()` with `User-Agent: Mozilla/5.0`:

### A. Government Jobs & Press Releases (`jobapp.ocsc.go.th`)
- **Jobs List:** `GET https://jobapp.ocsc.go.th/jobapi/portal/jobs`
- **Job Detail:** `GET https://jobapp.ocsc.go.th/jobapi/portal/jobs/{id}`
- **Press Releases:** `GET https://jobapp.ocsc.go.th/jobapi/portal/pressreleases`
- **e-Accreditation Levels:** `GET https://accreditation.ocsc.go.th/accreditationapi/educationlevels`
- **e-Accreditation Search:** `POST https://accreditation.ocsc.go.th/accreditationapi/curriculums/search`
- **e-Accreditation Detail:** `GET https://accreditation.ocsc.go.th/accreditationapi/curriculums/{id}`

**Key Fields & Pitfalls:**
- `jobCategoryId`:
  - `1` = `ข้าราชการพลเรือน`
  - `2` = `พนักงานราชการ`
  - `99` = Other categories — always read `item.jobCategoryOther` (e.g. `พนักงานสถาบัน`, `ข้าราชการธุรการ`, `ข้าราชการศาลยุติธรรม`, `ลูกจ้างชั่วคราว`) and fallback to `อื่นๆ`. Never lump `99` into `พนักงานราชการ`.
- `civilJobEducation` / `employeeJobSpecification`: ~78% of Bachelor's jobs say `"ตามไฟล์แนบ"` or `"ตามประกาศ"`. Note that job announcement PDFs on `job.ocsc.go.th/upload2/job-*.pdf` are often **image-only scans** (no text layer).
- Worker scraper & matching logic live in `worker/src/index.ts` (`runOcscScraperJob`, `extractJobEducation`, `evaluateJobMatch`, `SPECIALIZED_TITLE_PATTERNS`).
- Keep `Cache-Control: no-store` on `/api/public/accreditation/match-jobs`.

---

### B. Government Scholarships (`scholar.ocsc.go.th` & `uis.ocsc.go.th`)
- **General Degree Scholarships (`ทุนปริญญาบุคคลทั่วไป`):**
  - Base URL: `https://scholar.ocsc.go.th/SCHOLARRegisterApi`
  - Active test types: `GET /Master/ExamTypeHomes` (`TEST_TYPE_ID = 1`)
  - Announcements: `GET /News/1`
  - Sub-announcements & PDF links: `GET /News/1/Details/{NEWS_ID}` (e.g. `1010000`, `1090000`, `1020000`)
  - Schedules: `GET /Master/1/Schedules/-1`
- **UIS Scholarships (`ทุนดึงดูดผู้มีศักยภาพสูงฯ`):**
  - Base URL: `https://uis.ocsc.go.th/UISRegisterApi`
  - Same path structure: `/Master/ExamTypeHomes`, `/News/1`, `/News/1/Details/{NEWS_ID}`, `/Master/1/Schedules/-1`
  - **Note:** On cold web load before `TEST_TYPE_ID` is resolved, the frontend may fire `NaN` URLs (`.../News/NaN`) returning `400`. Always use `TEST_TYPE_ID` (`1`) from `/Master/ExamTypeHomes`.

---

## 2. Extracting Scholarship Units from OCSC PDFs

Unlike job announcements, OCSC scholarship announcement PDFs (hosted on `s3-bkk.nipa.cloud/scholar-ocsc-pub/Doc/*.pdf` and `s3-bkk.nipa.cloud/uis-ocsc-pub/*.pdf`) **have selectable text layers**, but require **per-page decoding** because front pages and appendix tables may use different legacy Thai font CMaps:

1. **Legacy Sarabun Shifted CMap** (detected by `\u0E3C`, `\u0E3D`, `\u0E3E`, `\u0E5B`, `\u0E8B`, `\u0E8C`, `\u0E8F`):
   - `\u0E3C`→`เ`, `\u0E3D`→`แ`, `\u0E3E`→`โ`, `\u0E3F`→`ใ`, `\u0E40`→`ไ`, `\u0E44`→`่`, `\u0E45`→`้`, `\u0E5B`→` `
   - `\u0E8B`→`่`, `\u0E8C`→`้`, `\u0E8D`→`๊`, `\u0E8E`→`๋`, `\u0E8F`→`์`, `\u0E83`→`ี`, `\u0E82`→`ิ`, `\u0E84`→`ื`, `\u0E93`→`ั`
   - `\u0E4D` followed by `\u0E32` → `ำ`, otherwise Thai digit `๑`
   - `\u0E4E`→`๒`, `\u0E4F`→`๓`, `\u0E50`→`๔`, `\u0E51`→`๕`, `\u0E52`→`๖`, `\u0E53`→`๗`, `\u0E54`→`๘`, `\u0E55`→`๙`, `\u0E4C`→`๐`
2. **UIS CMap:** uses `ำ` (`\u0E33`) in place of `า` (`\u0E32`) in many words (e.g. `กำร` → `การ`, `ศึกษำ` → `ศึกษา`).
3. **Important:** Always decode **per page** using `pdf-parse`'s `pagerender` callback—never apply CMap A across the whole PDF if later pages use standard Unicode Thai.
4. **Appendix boundaries:** Parse unit codes only between `เอกสารหมายเลข 1` / `เอกสารแนบท้าย 1` and `เอกสารหมายเลข 2` / `เอกสารแนบท้าย 2` so mission descriptions in Appendix 2 do not pollute qualification fields.

---

## 3. Syncing Scholarships into Cloudflare D1

The project includes a ready-to-run extractor script at `scripts/sync_scholarships_d1.mjs`:

1. Update PDF URLs or `codeRegex` patterns in `scripts/sync_scholarships_d1.mjs` if a new fiscal year (e.g. `2571`) is released (check `News/1/Details/{id}` from `SCHOLARRegisterApi` and `UISRegisterApi`).
2. Run the script to extract all units and generate SQL:
   ```bash
   node scripts/sync_scholarships_d1.mjs
   ```
3. Verify the extracted counts (`scholar_general`, `scholar_regional`, `scholar_scitech`, `uis`) and apply to remote D1 from `worker/`:
   ```bash
   cd worker
   npx wrangler d1 execute preexam --remote --file="<path-to-generated-sql>"
   ```

---

## 4. D1 Tables & Per-User Profile Schema

- **`scholarships` table (shared catalog):**
  - `id`, `unit_code`, `program_type`, `program_label`, `title`, `agency`, `study_level`
  - `required_education`, `accepted_majors`
  - `accepts_bachelor`, `accepts_master`, `accepts_studying`, `accepts_graduated`
  - `min_gpax`, `max_age`, `requires_license`, `quota_count`, `application_end`, `pdf_url`, `source_url`, `status`
- **`users` table (per-user D1 isolation):**
  - `qualification_json`, `has_license`, `license_type` — used by `/profile/eligible-jobs`
  - `scholarship_profile_json` — JSON `{ bachelor_major, bachelor_degree, has_master, master_major, is_studying, studying_level, age, gpax, updated_at }` used by `/profile/eligible-scholarships`
- **API Endpoints in `worker/src/index.ts`:**
  - `GET / PUT /api/users/scholarship-profile`
  - `GET /api/users/eligible-scholarships`
