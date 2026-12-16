# PreExam Admin MCP Server (`preexam-admin-mcp`)

MCP Server แบบ Stdio (JSON-RPC 2.0) สำหรับสั่งงาน **ทุกโมดูลและทุกฟังก์ชันของแอดมิน PreExam** โดยบังคับสิทธิ์ **เฉพาะบัญชีที่มี `role === "admin"` เท่านั้น**

## การตั้งค่าใน Antigravity (`mcp_config.json`)
เปิดเมนู **`...` (Additional Options) ➔ MCP Servers ➔ Manage MCP Servers ➔ View raw config** แล้วเพิ่มบล็อกนี้ใน `"mcpServers"`:

```json
"preexam-admin": {
  "command": "node",
  "args": ["D:\\DEV\\PreExamV2\\mcp\\preexam-admin-mcp.mjs"],
  "env": {
    "PREEXAM_API_BASE": "https://preexam.pages.dev/api",
    "PREEXAM_ADMIN_EMAIL": "อีเมลแอดมินของคุณ",
    "PREEXAM_ADMIN_PASSWORD": "รหัสผ่านแอดมินของคุณ"
  }
}
```
*(หรือใช้ `"PREEXAM_ADMIN_TOKEN": "<JWT แอดมิน>"` แทนอีเมล/รหัสผ่านได้)*

## โมดูลแอดมินที่รองรับครบทั้งหมด (22 Tools)
1. **ภาพรวม & รายงาน**: `admin_get_dashboard_stats`, `admin_get_reports`
2. **จัดการสมาชิก**: `admin_list_users`, `admin_update_user`, `admin_update_user_status`, `admin_update_user_permissions`, `admin_get_user_history`
3. **คลังข้อสอบ & ชุดข้อสอบ**: `admin_list_questions`, `admin_create_question`, `admin_update_question`, `admin_delete_question`, `admin_list_user_questions`, `admin_manage_exam_sets`
4. **การเงิน & แพ็กเกจ**: `admin_list_payments`, `admin_review_payment`, `admin_manage_payment_plans`
5. **ข่าวสาร, Scraper & Hero Portraits AI**: `admin_manage_news`, `admin_manage_hero_portraits`, `admin_scraper_and_generator`
6. **อาเขต, ห้องสอบ & ซีซัน**: `admin_manage_arcade`, `admin_manage_rooms`, `admin_manage_seasons`
7. **เพจธุรกิจ, ชุมชน, โฆษณา & กล่องข้อความ**: `admin_list_businesses`, `admin_list_community_threads`, `admin_manage_ads`, `admin_manage_inbox`
8. **ตั้งค่าระบบ, PDPA, Backup & E-Book**: `admin_manage_settings_and_legal`, `admin_get_backups`, `admin_ebooks_support`
