// วางโค้ดนี้ใน https://script.google.com/ (New project)
// แล้วกด Deploy -> New deployment -> Type: Web app
// Execute as: Me | Who has access: Anyone
// จากนั้นนำ Web app URL (ลงท้ายด้วย /exec) มาตั้งเป็น Secret ชื่อ GMAIL_WEBHOOK_URL บน Cloudflare Worker

const SECRET = ""; // (ไม่บังคับ) ถ้าตั้งค่า ให้ตั้ง GMAIL_WEBHOOK_SECRET ให้ตรงกัน

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    if (SECRET && data.secret !== SECRET) {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: "unauthorized" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var options = {
      name: "PreExam Official",
      htmlBody: data.htmlBody || ""
    };

    if (data.attachmentBase64 && data.attachmentFilename) {
      var bytes = Utilities.base64Decode(data.attachmentBase64);
      var blob = Utilities.newBlob(bytes, data.attachmentMimeType || "application/pdf", data.attachmentFilename);
      options.attachments = [blob];
    }

    GmailApp.sendEmail(data.to, data.subject, "กรุณาเปิดดูอีเมลในโหมด HTML", options);

    return ContentService.createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
