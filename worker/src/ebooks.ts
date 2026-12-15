import Stripe from "stripe";
import type { Env } from "./realtime";

export type EbookFileItem = {
  id: string;
  key: string;
  filename: string;
  label: string;
  contentType: string;
};

export type EbookProduct = {
  id: string;
  title: string;
  subtitle: string;
  priceBaht: number;
  amountSatang: number;
  sampleUrl: string;
  files: EbookFileItem[];
};

export const EBOOK_CATALOG: Record<string, EbookProduct> = {
  "law-summary-2570": {
    id: "law-summary-2570",
    title: "ชุดสรุปกฎหมาย ก.พ. 2570 ครบ 6 ฉบับ + แผนภาพ + ข้อสอบจริง 60 ข้อ",
    subtitle: "อัปเดตตามประกาศ ก.พ. e-Exam 2570 พร้อมของแถมคำศัพท์ 1,691 คำ และต้นฉบับกฎหมาย 6 ฉบับ (คลีน ไม่มีลายน้ำ)",
    priceBaht: 89,
    amountSatang: 8900,
    sampleUrl: "/api/media/public%2Febooks%2FPreExam-Law-Summary-2570-SAMPLE.pdf",
    files: [
      {
        id: "summary",
        key: "private/ebooks/law-summary-2570/PreExam-Law-Summary-2570-FULL.pdf",
        filename: "PreExam-Law-Summary-2570-FULL.pdf",
        label: "เล่มหลัก: สรุปกฎหมาย ก.พ. 2570 ครบ 6 ฉบับ + แผนภาพ + ข้อสอบจริง 60 ข้อ (54 หน้า)",
        contentType: "application/pdf",
      },
      {
        id: "vocab",
        key: "private/ebooks/law-summary-2570/PreExam-Vocab-1000-2570-BONUS.pdf",
        filename: "PreExam-Vocab-1000-2570-BONUS.pdf",
        label: "ของแถม 1: คลังคำศัพท์อังกฤษออกสอบ ก.พ. 1,691 คำ A–Z พร้อมคำแปลไทย (59 หน้า)",
        contentType: "application/pdf",
      },
      {
        id: "laws",
        key: "private/ebooks/law-summary-2570/PreExam-Official-Laws-6-Acts-Clean.zip",
        filename: "PreExam-Official-Laws-6-Acts-Clean.zip",
        label: "ของแถม 2: ต้นฉบับกฎหมายเต็ม 6 ฉบับ (ไฟล์ PDF คลีน ไม่มีลายน้ำ รวมเป็น .zip)",
        contentType: "application/zip",
      },
    ],
  },
};

const jsonCors = (data: unknown, statusOrInit: number | { status?: number } = 200) => {
  const status = typeof statusOrInit === "number" ? statusOrInit : statusOrInit.status ?? 200;
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    },
  });
};

async function ensureEbookOrdersTable(db: D1Database) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS ebook_orders (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL,
        buyer_name TEXT NOT NULL,
        buyer_email TEXT NOT NULL,
        amount_baht INTEGER NOT NULL,
        stripe_payment_intent_id TEXT UNIQUE NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        download_token TEXT UNIQUE NOT NULL,
        email_sent_at TEXT,
        email_error TEXT,
        paid_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`
    )
    .run();
}

function generateSecureToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildDownloadItems(origin: string, product: EbookProduct, downloadToken: string) {
  const base = origin.replace(/\/+$/, "");
  return product.files.map((f) => ({
    id: f.id,
    label: f.label,
    filename: f.filename,
    downloadUrl: `${base}/api/ebooks/download/${encodeURIComponent(downloadToken)}/${encodeURIComponent(f.id)}`,
  }));
}

function uint8ToBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CHUNK)));
  }
  return btoa(binary);
}

async function loadMainSummaryAttachment(env: Env, product: EbookProduct): Promise<{ filename: string; contentBase64: string } | null> {
  if (!env.BUCKET) return null;
  const mainFile = product.files.find((f) => f.id === "summary");
  if (!mainFile) return null;
  try {
    const obj = await env.BUCKET.get(mainFile.key);
    if (!obj) return null;
    // Keep attachment under ~8MB to stay well within Worker memory & Gmail limits
    if (obj.size > 8 * 1024 * 1024) return null;
    const buf = new Uint8Array(await obj.arrayBuffer());
    return { filename: mainFile.filename, contentBase64: uint8ToBase64(buf) };
  } catch (err) {
    console.error("loadMainSummaryAttachment error:", err);
    return null;
  }
}

function parseFromHeader(raw: string): { name: string; email: string } {
  const m = raw.match(/^(.*?)\s*<([^>]+)>$/);
  if (m) return { name: m[1].trim() || "PreExam", email: m[2].trim() };
  return { name: "PreExam", email: raw.trim() };
}

export async function sendEbookDeliveryEmail(
  env: Env,
  order: {
    id: string;
    product_id: string;
    buyer_name: string;
    buyer_email: string;
    amount_baht: number;
    download_token: string;
  },
  origin = "https://preexam.pages.dev"
): Promise<{ sent: boolean; provider?: string; error?: string }> {
  const product = EBOOK_CATALOG[order.product_id];
  if (!product) return { sent: false, error: "unknown_product" };

  if (!env.RESEND_API_KEY && !env.BREVO_API_KEY && !env.GMAIL_WEBHOOK_URL) {
    return { sent: false, error: "NO_EMAIL_PROVIDER_CONFIGURED" };
  }

  const fromAddress = env.RESEND_FROM_EMAIL || "PreExam <noreply@preexam.online>";
  const files = buildDownloadItems(origin, product, order.download_token);
  const subject = `[PreExam] ลิงก์ดาวน์โหลดชุดสรุปกฎหมาย ก.พ. 2570 (${order.id})`;
  const attachment = await loadMainSummaryAttachment(env, product);

  const fileButtonsHtml = files
    .map(
      (f, i) => `
      <div style="margin-bottom:12px; padding:14px 16px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px;">
        <div style="font-size:14px; font-weight:700; color:#0f172a; margin-bottom:8px;">${i + 1}. ${escapeHtml(f.label)}</div>
        <a href="${f.downloadUrl}" style="display:inline-block; background:#1d4ed8; color:#ffffff; text-decoration:none; font-weight:700; font-size:14px; padding:9px 18px; border-radius:8px;">
          ⬇️ ดาวน์โหลดไฟล์ (${escapeHtml(f.filename)})
        </a>
      </div>`
    )
    .join("");

  const html = `
    <div style="font-family:'Segoe UI',Tahoma,sans-serif; max-width:600px; margin:0 auto; background:#ffffff; border:1px solid #e2e8f0; border-radius:14px; overflow:hidden;">
      <div style="background:linear-gradient(135deg,#0f172a 0%,#1d4ed8 100%); color:#ffffff; padding:24px 28px;">
        <div style="font-size:12px; letter-spacing:1px; color:#fde68a; font-weight:700; margin-bottom:6px;">PREEXAM • ยืนยันการชำระเงินสำเร็จ</div>
        <h1 style="margin:0; font-size:22px; line-height:1.3;">ขอบคุณครับคุณ ${escapeHtml(order.buyer_name)} 🎉</h1>
        <p style="margin:8px 0 0 0; font-size:14px; color:#e2e8f0;">
          ได้รับยอดชำระเงิน ${order.amount_baht} บาท (PromptPay) เรียบร้อยแล้ว ${attachment ? "แนบไฟล์เล่มหลักมาให้ในอีเมลนี้แล้ว และ" : ""}สามารถดาวน์โหลดไฟล์ทั้งหมดได้จากลิงก์ด้านล่างครับ
        </p>
      </div>
      <div style="padding:24px 28px;">
        <div style="font-size:15px; font-weight:700; color:#1e3a8a; margin-bottom:14px;">
          📚 ${escapeHtml(product.title)}
        </div>
        ${fileButtonsHtml}
        <div style="margin-top:18px; padding:14px 16px; background:#fefce8; border:1px solid #fde047; border-radius:10px; font-size:13px; color:#713f12;">
          <strong>💡 แนะนำ:</strong> กดดาวน์โหลดเก็บไว้ในเครื่อง / Google Drive / iCloud ได้เลยครับ และสามารถซ้อมทำข้อสอบจริง ก.พ. จับเวลาเพิ่มได้ที่ <a href="https://preexam.pages.dev" style="color:#1d4ed8; font-weight:700;">preexam.pages.dev</a>
        </div>
        <p style="margin-top:20px; font-size:12px; color:#64748b;">
          หมายเลขออเดอร์: ${escapeHtml(order.id)} • หากพบปัญหาในการดาวน์โหลด สามารถทักแชทเพจ Facebook: PreExam ได้ตลอดครับ
        </p>
      </div>
    </div>
  `;

  const errors: string[] = [];

  // Primary: Resend
  if (env.RESEND_API_KEY) {
    try {
      const payload: any = {
        from: fromAddress,
        to: [order.buyer_email],
        subject,
        html,
      };
      if (attachment) {
        payload.attachments = [{ filename: attachment.filename, content: attachment.contentBase64 }];
      }
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) return { sent: true, provider: "resend" };
      const errText = await res.text();
      errors.push(`resend_${res.status}: ${errText.slice(0, 180)}`);
    } catch (err: any) {
      errors.push(err?.message || "resend_fetch_failed");
    }
  }

  // Fallback: Brevo (supports Gmail sender if custom domain expires)
  if (env.BREVO_API_KEY) {
    try {
      const sender = parseFromHeader(env.BREVO_FROM_EMAIL || fromAddress);
      const brevoPayload: any = {
        sender,
        to: [{ email: order.buyer_email, name: order.buyer_name }],
        subject,
        htmlContent: html,
      };
      if (attachment) {
        brevoPayload.attachment = [{ name: attachment.filename, content: attachment.contentBase64 }];
      }
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": env.BREVO_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(brevoPayload),
      });
      if (res.ok) return { sent: true, provider: "brevo" };
      const errText = await res.text();
      errors.push(`brevo_${res.status}: ${errText.slice(0, 180)}`);
    } catch (err: any) {
      errors.push(err?.message || "brevo_fetch_failed");
    }
  }

  // Fallback 2: Google Apps Script Gmail Webhook (no custom domain needed)
  if (env.GMAIL_WEBHOOK_URL) {
    try {
      const gasPayload: any = {
        secret: env.GMAIL_WEBHOOK_SECRET || "",
        to: order.buyer_email,
        name: order.buyer_name,
        subject,
        htmlBody: html,
      };
      if (attachment) {
        gasPayload.attachmentFilename = attachment.filename;
        gasPayload.attachmentBase64 = attachment.contentBase64;
        gasPayload.attachmentMimeType = "application/pdf";
      }
      const res = await fetch(env.GMAIL_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(gasPayload),
      });
      const txt = await res.text();
      if (res.ok) {
        try {
          const parsed = JSON.parse(txt);
          if (parsed?.ok) return { sent: true, provider: "gmail_apps_script" };
          errors.push(`gas_err: ${parsed?.error || txt.slice(0, 150)}`);
        } catch {
          return { sent: true, provider: "gmail_apps_script" };
        }
      } else {
        errors.push(`gas_${res.status}: ${txt.slice(0, 180)}`);
      }
    } catch (err: any) {
      errors.push(err?.message || "gas_fetch_failed");
    }
  }

  return { sent: false, error: errors.join(" | ") || "email_send_failed" };
}

export async function fulfillEbookPaymentIntent(
  env: Env,
  paymentIntent: any,
  origin = "https://preexam.online"
): Promise<{ fulfilled: boolean; order?: any }> {
  if (!paymentIntent || paymentIntent.status !== "succeeded") {
    return { fulfilled: false };
  }

  await ensureEbookOrdersTable(env.DB);
  const piId = String(paymentIntent.id);
  const now = new Date().toISOString();

  let order: any = await env.DB
    .prepare("SELECT * FROM ebook_orders WHERE stripe_payment_intent_id = ? LIMIT 1")
    .bind(piId)
    .first();

  if (!order) {
    const meta = paymentIntent.metadata || {};
    if (meta.orderType !== "ebook_bundle") {
      return { fulfilled: false };
    }
    const orderId = String(meta.orderId || `EBK-${Date.now()}`);
    const productId = String(meta.productId || "law-summary-2570");
    const buyerName = String(meta.buyerName || "ผู้สั่งซื้อ PreExam");
    const buyerEmail = String(meta.buyerEmail || paymentIntent.receipt_email || "").trim().toLowerCase();
    const amountBaht = Math.round(Number(paymentIntent.amount || 8900) / 100);
    const token = generateSecureToken();

    await env.DB
      .prepare(
        `INSERT OR IGNORE INTO ebook_orders
         (id, product_id, buyer_name, buyer_email, amount_baht, stripe_payment_intent_id, status, download_token, paid_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'paid', ?, ?, ?, ?)`
      )
      .bind(orderId, productId, buyerName, buyerEmail, amountBaht, piId, token, now, now, now)
      .run();

    order = await env.DB
      .prepare("SELECT * FROM ebook_orders WHERE stripe_payment_intent_id = ? LIMIT 1")
      .bind(piId)
      .first();
  } else if (order.status !== "paid") {
    await env.DB
      .prepare("UPDATE ebook_orders SET status = 'paid', paid_at = COALESCE(paid_at, ?), updated_at = ? WHERE id = ?")
      .bind(now, now, order.id)
      .run();
    order.status = "paid";
    order.paid_at = order.paid_at || now;
  }

  if (order && !order.email_sent_at && order.buyer_email) {
    // Atomic claim to avoid duplicate emails if webhook + polling race
    const claim = await env.DB
      .prepare("UPDATE ebook_orders SET email_sent_at = ?, updated_at = ? WHERE id = ? AND email_sent_at IS NULL")
      .bind("sending", now, order.id)
      .run();

    if ((claim.meta?.changes || 0) > 0) {
      const mailRes = await sendEbookDeliveryEmail(env, order, origin);
      if (mailRes.sent) {
        const sentAt = new Date().toISOString();
        await env.DB
          .prepare("UPDATE ebook_orders SET email_sent_at = ?, email_error = NULL, updated_at = ? WHERE id = ?")
          .bind(sentAt, sentAt, order.id)
          .run();
        order.email_sent_at = sentAt;
      } else {
        await env.DB
          .prepare("UPDATE ebook_orders SET email_sent_at = NULL, email_error = ?, updated_at = ? WHERE id = ?")
          .bind(mailRes.error || "send_failed", new Date().toISOString(), order.id)
          .run();
        order.email_sent_at = null;
        order.email_error = mailRes.error;
      }
    }
  }

  return { fulfilled: true, order };
}

export async function handleEbookRoutes(request: Request, env: Env, url: URL): Promise<Response | null> {
  if (!url.pathname.startsWith("/api/ebooks/")) {
    return null;
  }

  if (request.method === "OPTIONS") {
    return jsonCors({ ok: true }, 204);
  }

  const resolveOrigin = (req: Request, reqUrl: URL) => {
    const hdrOrigin = req.headers.get("origin") || "";
    if (hdrOrigin.includes("preexam.pages.dev")) return "https://preexam.pages.dev";
    if (reqUrl.hostname.includes("preexam.pages.dev")) return "https://preexam.pages.dev";
    if (hdrOrigin.includes("preexam.online") || reqUrl.hostname.includes("preexam.online")) return "https://preexam.online";
    return "https://preexam.pages.dev";
  };
  const origin = resolveOrigin(request, url);

  // 1. Get product catalog info
  if (url.pathname === "/api/ebooks/products" && request.method === "GET") {
    const products = Object.values(EBOOK_CATALOG).map((p) => ({
      id: p.id,
      title: p.title,
      subtitle: p.subtitle,
      priceBaht: p.priceBaht,
      sampleUrl: p.sampleUrl,
      files: p.files.map((f) => ({ id: f.id, label: f.label, filename: f.filename })),
    }));
    return jsonCors({ success: true, products });
  }

  // 2. Create PromptPay QR PaymentIntent
  if (url.pathname === "/api/ebooks/create-promptpay" && request.method === "POST") {
    if (!env.STRIPE_SECRET_KEY) {
      return jsonCors({ success: false, message: "Stripe ยังไม่ได้ตั้งค่าในระบบ" }, { status: 500 });
    }

    let body: any = null;
    try {
      body = await request.json();
    } catch {
      return jsonCors({ success: false, message: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
    }

    const productId = String(body?.productId || "law-summary-2570");
    const product = EBOOK_CATALOG[productId];
    if (!product) {
      return jsonCors({ success: false, message: "ไม่พบสินค้าที่เลือก" }, { status: 404 });
    }

    const buyerName = String(body?.buyerName || "").trim();
    const buyerEmail = String(body?.buyerEmail || "").trim().toLowerCase();
    if (!buyerName || buyerName.length < 2) {
      return jsonCors({ success: false, message: "กรุณากรอกชื่อ-นามสกุล หรือชื่อเล่น" }, { status: 400 });
    }
    if (!buyerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
      return jsonCors({ success: false, message: "กรุณากรอกอีเมลให้ถูกต้อง (ใช้รับไฟล์ PDF)" }, { status: 400 });
    }

    await ensureEbookOrdersTable(env.DB);

    const orderId = `EBK-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const downloadToken = generateSecureToken();

    try {
      const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
        apiVersion: "2024-04-10" as any,
      });

      const pi = await stripe.paymentIntents.create({
        amount: product.amountSatang,
        currency: "thb",
        payment_method_types: ["promptpay"],
        confirm: true,
        payment_method_data: {
          type: "promptpay",
          billing_details: {
            name: buyerName,
            email: buyerEmail,
          },
        } as any,
        description: `${product.title} (${orderId})`,
        metadata: {
          orderType: "ebook_bundle",
          orderId,
          productId: product.id,
          buyerName,
          buyerEmail,
        },
      });

      const qrInfo = (pi.next_action as any)?.promptpay_display_qr_code;
      if (!qrInfo?.image_url_png && !qrInfo?.data) {
        return jsonCors(
          { success: false, message: "ไม่สามารถสร้าง QR Code PromptPay ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง" },
          { status: 502 }
        );
      }

      const now = new Date().toISOString();
      await env.DB
        .prepare(
          `INSERT INTO ebook_orders
           (id, product_id, buyer_name, buyer_email, amount_baht, stripe_payment_intent_id, status, download_token, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`
        )
        .bind(orderId, product.id, buyerName, buyerEmail, product.priceBaht, pi.id, downloadToken, now, now)
        .run();

      return jsonCors({
        success: true,
        orderId,
        paymentIntentId: pi.id,
        productId: product.id,
        amountBaht: product.priceBaht,
        buyerName,
        buyerEmail,
        status: pi.status,
        qrImageUrl: qrInfo.image_url_png || qrInfo.image_url_svg,
        qrSvgUrl: qrInfo.image_url_svg || null,
        hostedInstructionsUrl: qrInfo.hosted_instructions_url || null,
        qrData: qrInfo.data || null,
      });
    } catch (err: any) {
      console.error("create-promptpay error:", err);
      return jsonCors(
        { success: false, message: err?.message || "เกิดข้อผิดพลาดในการสร้าง QR Code" },
        { status: 500 }
      );
    }
  }

  // 3. Poll order status (also auto-verifies with Stripe if webhook hasn't arrived yet)
  if (url.pathname === "/api/ebooks/order-status" && request.method === "GET") {
    const orderId = String(url.searchParams.get("orderId") || "").trim();
    if (!orderId) {
      return jsonCors({ success: false, message: "missing orderId" }, { status: 400 });
    }

    await ensureEbookOrdersTable(env.DB);
    let order: any = await env.DB
      .prepare("SELECT * FROM ebook_orders WHERE id = ? LIMIT 1")
      .bind(orderId)
      .first();

    if (!order) {
      return jsonCors({ success: false, message: "ไม่พบคำสั่งซื้อนี้" }, { status: 404 });
    }

    if (order.status !== "paid" && env.STRIPE_SECRET_KEY) {
      try {
        const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
          apiVersion: "2024-04-10" as any,
        });
        const pi = await stripe.paymentIntents.retrieve(order.stripe_payment_intent_id);
        if (pi.status === "succeeded") {
          const res = await fulfillEbookPaymentIntent(env, pi, origin);
          if (res.order) order = res.order;
        } else if (pi.status === "canceled") {
          await env.DB
            .prepare("UPDATE ebook_orders SET status = 'canceled', updated_at = ? WHERE id = ?")
            .bind(new Date().toISOString(), order.id)
            .run();
          order.status = "canceled";
        }
      } catch (err) {
        console.error("order-status stripe check error:", err);
      }
    }

    const product = EBOOK_CATALOG[order.product_id];
    if (order.status === "paid" && product) {
      return jsonCors({
        success: true,
        status: "paid",
        orderId: order.id,
        buyerName: order.buyer_name,
        buyerEmail: order.buyer_email,
        amountBaht: order.amount_baht,
        paidAt: order.paid_at,
        emailSent: Boolean(order.email_sent_at && order.email_sent_at !== "sending"),
        emailError: order.email_error || null,
        files: buildDownloadItems(origin, product, order.download_token),
      });
    }

    return jsonCors({
      success: true,
      status: order.status,
      orderId: order.id,
      amountBaht: order.amount_baht,
    });
  }

  // 4. Resend delivery email
  if (url.pathname === "/api/ebooks/resend-email" && request.method === "POST") {
    let body: any = null;
    try {
      body = await request.json();
    } catch {
      return jsonCors({ success: false, message: "invalid body" }, { status: 400 });
    }
    const orderId = String(body?.orderId || "").trim();
    if (!orderId) return jsonCors({ success: false, message: "missing orderId" }, { status: 400 });

    await ensureEbookOrdersTable(env.DB);
    const order: any = await env.DB
      .prepare("SELECT * FROM ebook_orders WHERE id = ? AND status = 'paid' LIMIT 1")
      .bind(orderId)
      .first();

    if (!order) {
      return jsonCors({ success: false, message: "ไม่พบคำสั่งซื้อที่ชำระเงินแล้ว" }, { status: 404 });
    }

    const mailRes = await sendEbookDeliveryEmail(env, order, origin);
    const now = new Date().toISOString();
    if (mailRes.sent) {
      await env.DB
        .prepare("UPDATE ebook_orders SET email_sent_at = ?, email_error = NULL, updated_at = ? WHERE id = ?")
        .bind(now, now, order.id)
        .run();
      return jsonCors({ success: true, message: `ส่งอีเมลไปที่ ${order.buyer_email} เรียบร้อยแล้ว` });
    }
    await env.DB
      .prepare("UPDATE ebook_orders SET email_error = ?, updated_at = ? WHERE id = ?")
      .bind(mailRes.error || "send_failed", now, order.id)
      .run();
    return jsonCors({ success: false, message: "ยังส่งอีเมลไม่สำเร็จ", error: mailRes.error }, { status: 500 });
  }

  // 4b. Recover paid order by buyer email (backup if browser closed or email missed)
  if (url.pathname === "/api/ebooks/recover-order" && request.method === "POST") {
    let body: any = null;
    try {
      body = await request.json();
    } catch {
      return jsonCors({ success: false, message: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
    }
    const email = String(body?.email || "").trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonCors({ success: false, message: "กรุณากรอกอีเมลที่ใช้สั่งซื้อให้ถูกต้อง" }, { status: 400 });
    }

    await ensureEbookOrdersTable(env.DB);
    let paidOrder: any = await env.DB
      .prepare("SELECT * FROM ebook_orders WHERE lower(buyer_email) = ? AND status = 'paid' ORDER BY paid_at DESC, created_at DESC LIMIT 1")
      .bind(email)
      .first();

    // If no paid row yet, check recent pending orders directly with Stripe (webhook/polling fallback)
    if (!paidOrder && env.STRIPE_SECRET_KEY) {
      const pendingRows = await env.DB
        .prepare("SELECT * FROM ebook_orders WHERE lower(buyer_email) = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 3")
        .bind(email)
        .all();
      const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
        apiVersion: "2024-04-10" as any,
      });
      for (const row of (pendingRows.results || []) as any[]) {
        try {
          const pi = await stripe.paymentIntents.retrieve(row.stripe_payment_intent_id);
          if (pi.status === "succeeded") {
            const res = await fulfillEbookPaymentIntent(env, pi, origin);
            if (res.order) {
              paidOrder = res.order;
              break;
            }
          }
        } catch (err) {
          console.error("recover-order stripe check error:", err);
        }
      }
    }

    if (!paidOrder) {
      return jsonCors(
        { success: false, message: "ยังไม่พบรายการที่ชำระเงินสำเร็จสำหรับอีเมลนี้" },
        { status: 404 }
      );
    }

    const product = EBOOK_CATALOG[paidOrder.product_id];
    if (!product) {
      return jsonCors({ success: false, message: "ไม่พบข้อมูลสินค้าในคำสั่งซื้อ" }, { status: 404 });
    }

    return jsonCors({
      success: true,
      status: "paid",
      orderId: paidOrder.id,
      buyerName: paidOrder.buyer_name,
      buyerEmail: paidOrder.buyer_email,
      amountBaht: paidOrder.amount_baht,
      paidAt: paidOrder.paid_at,
      emailSent: Boolean(paidOrder.email_sent_at && paidOrder.email_sent_at !== "sending"),
      emailError: paidOrder.email_error || null,
      files: buildDownloadItems(origin, product, paidOrder.download_token),
    });
  }

  // 5. Secure tokenized file download from R2
  const dlMatch = url.pathname.match(/^\/api\/ebooks\/download\/([^/]+)\/([^/]+)$/);
  if (dlMatch && request.method === "GET") {
    if (!env.BUCKET) return new Response("R2 bucket not configured", { status: 500 });
    const token = decodeURIComponent(dlMatch[1]);
    const fileId = decodeURIComponent(dlMatch[2]);

    await ensureEbookOrdersTable(env.DB);
    const order: any = await env.DB
      .prepare("SELECT * FROM ebook_orders WHERE download_token = ? AND status = 'paid' LIMIT 1")
      .bind(token)
      .first();

    if (!order) {
      return new Response("Invalid or unpaid download link", { status: 403 });
    }

    const product = EBOOK_CATALOG[order.product_id];
    const fileItem = product?.files.find((f) => f.id === fileId);
    if (!fileItem) {
      return new Response("File not found", { status: 404 });
    }

    const obj = await env.BUCKET.get(fileItem.key);
    if (!obj) {
      return new Response("File not uploaded yet", { status: 404 });
    }

    const headers = new Headers();
    headers.set("Content-Type", fileItem.contentType);
    headers.set("Content-Disposition", `attachment; filename="${fileItem.filename}"`);
    headers.set("Cache-Control", "private, no-store");
    return new Response(obj.body, { headers });
  }

  return jsonCors({ success: false, message: "Not Found" }, { status: 404 });
}
