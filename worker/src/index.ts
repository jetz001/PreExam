import Stripe from "stripe";
import { RealtimeDO, type Env } from "./realtime";
import { requireUserId, signJwtHs256 } from "./auth";
import { fulfillEbookPaymentIntent, handleEbookRoutes } from "./ebooks";
import { hashPassword, verifyPassword } from "./password";
import { aiGeneratorState, runAIGenerator } from "./generator";
import {
  createAsset,
  createComment,
  createDirectMessage,
  completeActiveSeasons,
  createExamResult,
  createExamRoom,
  createNews,
  createPaymentPlan,
  createSeason,
  createSystemLog,
  createThread,
  createTicket,
  createTicketMessage,
  createTransaction,
  createUser,
  createQuestion,
  deleteExamRoom,
  deleteNews,
  deleteQuestion,
  deleteUser,
  adminListUserQuestions,
  adminUpdateUserQuestion,
  adminDeleteUserQuestion,
  deleteAsset,
  deleteBusiness,
  deleteFriend,
  deletePaymentPlan,
  deleteThread,
  findExamRoomByCode,
  getActiveSeason,
  getBookmarkById,
  getBusinessById,
  getCommentById,
  getExamResultById,
  getExamRoomById,
  getExamRoomParticipant,
  getNewsById,
  getPaymentPlanById,
  getQuestionById,
  getQuestionsByIds,
  getRankingById,
  getSeasonById,
  getSystemConfig,
  getThreadById,
  getTicketById,
  getUserByEmail,
  getUserById,
  listAllQuestions,
  listAssets,
  listBusinesses,
  listBusinessPosts,
  listCommentsByThread,
  listDirectMessagesForUser,
  listExamRoomParticipants,
  listExamResultsByUser,
  listExamRooms,
  listFriendsByUser,
  listNotificationsByUser,
  listPaymentPlans,
  listPayments,
  activateUserPremium,
  syncUserPremiumExpiry,
  listReceivedMessages,
  listRankingsBySeason,
  listSeasons,
  listThreads,
  listThreadsByUser,
  listTicketMessages,
  listTickets,
  listUsers,
  markAllNotificationsRead,
  markMessagesRead,
  markNotificationRead,
  resetExamRoomParticipants,
  touchUserLastActive,
  updateAsset,
  updateExamRoom,
  updateFriend,
  updateComment,
  updatePaymentPlan,
  updateQuestion,
  updateSeason,
  updateTicket,
  toggleNewsFeatured,
  updateNews,
  updateUser,
  upsertSystemConfig,
  upsertRankingScore,
  upsertExamRoomParticipant,
  createFriendRequest,
  listUserQuestions,
  createUserQuestion,
  updateUserQuestion,
  deleteUserQuestion,
  getUserQuestionById,
  adminGetDashboardStats,
  adminGetPayments,
  adminApprovePayment,
  adminRejectPayment,
  adminGetUsers,
  adminUpdateUser,
  adminUpdateUserStatus,
  adminUpdateUserPermissions,
  getBusinessByOwner,
  createBusiness,
  updateBusiness,
  listBusinessAds,
  createAd,
  updateAd,
  deleteAd,
  listBusinessTransactions,
  listBookmarksByUser,
  createBookmark,
  deleteBookmark,
  createExamSet,
  updateExamSet,
  deleteExamSet,
  listExamSets,
  getUniqueCatalogs,
  getCatalogCounts,
  getArcadeGames,
  adminGetArcadeGames,
  adminCreateArcadeGame,
  adminUpdateArcadeGame,
  adminDeleteArcadeGame,
  listLobbyWorldMessages,
  getLatestLobbyWorldMessageByUser,
  createLobbyWorldMessage,
  getLobbyWorldMessageById,
  deleteLobbyWorldMessage,
} from "./d1";

export { RealtimeDO };

async function broadcastRealtimeEvent(env: Env, event: string, data: unknown, room: string) {
  try {
    const id = env.REALTIME.idFromName("global");
    const stub = env.REALTIME.get(id);
    await stub.fetch("https://realtime.internal/internal/broadcast", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ event, data, room }),
    });
  } catch {
    // Non-fatal: D1 write already succeeded; live sockets will sync on next reconnect.
  }
}

const withCors = (res: Response) => {
  const headers = new Headers(res.headers);
  headers.set("access-control-allow-origin", "*");
  headers.set("access-control-allow-methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  headers.set("access-control-allow-headers", "content-type,authorization");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
};

let mockScraperRunning = false;
let mockScraperLogs: string[] = [];

const globalCache: Record<string, { data: any, exp: number }> = {};
const CACHE_TTL = 60 * 60 * 1000; // 1 hour
function getCache(key: string) {
  const item = globalCache[key];
  if (item && item.exp > Date.now()) return item.data;
  return null;
}
function setCache(key: string, data: any, ttl = CACHE_TTL) {
  globalCache[key] = { data, exp: Date.now() + ttl };
}

function invalidateQuestionCache(questionId?: string) {
  delete globalCache["qs_subjects"];
  delete globalCache["qs_years"];
  delete globalCache["qs_sets"];
  for (const key of Object.keys(globalCache)) {
    if (key.startsWith("qs_list_") || key.startsWith("qs_cats_")) {
      delete globalCache[key];
    }
  }
  if (questionId) {
    delete globalCache[`q_${questionId}`];
  }
}

const parseCsvLines = (text: string): string[][] => {
  const cleanText = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        currentRow.push(currentCell.trim());
        currentCell = "";
      } else if (ch === "\r" && next === "\n") {
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
        currentRow = [];
        currentCell = "";
        i++;
      } else if (ch === "\n" || ch === "\r") {
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
        currentRow = [];
        currentCell = "";
      } else {
        currentCell += ch;
      }
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    rows.push(currentRow);
  }

  return rows.filter((r) => r.some((cell) => cell !== ""));
};

const parseCsvQuestions = (csvText: string): Record<string, any>[] => {
  const rows = parseCsvLines(csvText);
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase());

  const findCol = (aliases: string[]) =>
    headers.findIndex((h) => aliases.includes(h));

  const idxQ = findCol(["question", "question text", "question_text", "โจทย์"]);
  const idxA = findCol(["option a", "choice a", "choice_a", "a", "ก"]);
  const idxB = findCol(["option b", "choice b", "choice_b", "b", "ข"]);
  const idxC = findCol(["option c", "choice c", "choice_c", "c", "ค"]);
  const idxD = findCol(["option d", "choice d", "choice_d", "d", "ง"]);
  const idxAns = findCol(["correct answer", "correct_answer", "answer", "เฉลย"]);
  const idxSubj = findCol(["subject", "วิชา"]);
  const idxCat = findCol(["category", "catalogs", "หมวดหมู่"]);
  const idxExp = findCol(["explanation", "คำอธิบาย"]);
  const idxYear = findCol(["exam year", "exam_year", "ปี"]);
  const idxSet = findCol(["exam set", "exam_set", "ชุดข้อสอบ"]);
  const idxSkill = findCol(["skill", "ทักษะ"]);

  return rows.slice(1).map((cols) => {
    const get = (idx: number) => (idx >= 0 && cols[idx] !== undefined ? cols[idx] : "");
    const choiceA = get(idxA);
    const choiceB = get(idxB);
    const choiceC = get(idxC);
    const choiceD = get(idxD);
    const category = get(idxCat) || "General";
    return {
      question_text: get(idxQ),
      choices: { A: choiceA, B: choiceB, C: choiceC, D: choiceD },
      choice_a: choiceA,
      choice_b: choiceB,
      choice_c: choiceC,
      choice_d: choiceD,
      correct_answer: get(idxAns) || "A",
      subject: get(idxSubj) || "General",
      category,
      catalogs: category ? category.split(",").map((s) => s.trim()).filter(Boolean) : [],
      explanation: get(idxExp),
      exam_year: get(idxYear) || null,
      exam_set: get(idxSet) || null,
      skill: get(idxSkill) || null,
    };
  }).filter((q) => q.question_text);
};

async function bulkInsertQuestions(db: D1Database, rawItems: any[]) {
  const { results: idRows } = await db.prepare("SELECT id FROM questions").all();
  let maxId = 0;
  for (const row of (idRows || []) as any[]) {
    const num = Number(row.id);
    if (!isNaN(num) && num > maxId) maxId = num;
  }

  const now = new Date().toISOString();
  const payloads = rawItems.map((raw) => {
    maxId += 1;
    const rawCatalogs = raw.catalogs;
    let finalCatalogs: string[] = [];
    if (Array.isArray(rawCatalogs)) {
      finalCatalogs = rawCatalogs.map((c) => String(c || "").trim()).filter(Boolean);
    } else if (typeof rawCatalogs === "string" && rawCatalogs.trim()) {
      try {
        const parsed = JSON.parse(rawCatalogs);
        finalCatalogs = Array.isArray(parsed)
          ? parsed.map((c) => String(c || "").trim()).filter(Boolean)
          : [rawCatalogs.trim()];
      } catch {
        finalCatalogs = rawCatalogs.split(",").map((s) => s.trim()).filter(Boolean);
      }
    }

    const catStr = raw.category ? String(raw.category).trim() : "";
    if (catStr && !finalCatalogs.includes(catStr)) {
      finalCatalogs.push(catStr);
    }
    const finalCategory = catStr || (finalCatalogs.length > 0 ? finalCatalogs[0] : "General");

    const ansRaw = String(raw.correct_answer ?? raw.answer ?? "A").trim();
    const correctAnswer = /^[a-d]$/i.test(ansRaw) ? ansRaw.toUpperCase() : ansRaw;

    return {
      ...raw,
      id: String(maxId),
      question_text: raw.question_text ?? raw.question ?? "",
      correct_answer: correctAnswer,
      category: finalCategory,
      catalogs: finalCatalogs,
      subject: raw.subject || "General",
      skill: raw.skill || null,
      exam_year: raw.exam_year || null,
      exam_set: raw.exam_set || null,
      created_at: now,
      updated_at: now,
    };
  });

  const created: any[] = [];
  for (let i = 0; i < payloads.length; i += 10) {
    const chunk = payloads.slice(i, i + 10);
    const inserted = await Promise.all(chunk.map((item) => createQuestion(db, item)));
    for (const q of inserted) {
      if (q) created.push(normalizeQuestion(q));
    }
  }
  return created;
}

const json = (body: unknown, init?: ResponseInit) => withCors(Response.json(body, init));

const readJson = async (req: Request): Promise<any> => {
  const contentType = req.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) return null;
  try {
    return await req.json();
  } catch {
    return null;
  }
};

const notFound = () => json({ error: "not_found" }, { status: 404 });

const requireJwtSecret = (env: Env) => {
  const secret = (env as any).JWT_SECRET as string | undefined;
  if (!secret) return null;
  return secret;
};

const lastActiveUpdateCache = new Map<string, number>();

const requireAuthUserId = async (req: Request, env: Env) => {
  const secret = requireJwtSecret(env);
  if (!secret) return { error: json({ error: "missing_jwt_secret" }, { status: 500 }) };
  const userId = await requireUserId(req, secret);
  if (!userId) return { error: json({ error: "unauthorized" }, { status: 401 }) };

  const now = Date.now();
  const lastUpdated = lastActiveUpdateCache.get(userId) || 0;
  if (now - lastUpdated > 5 * 60 * 1000) {
      lastActiveUpdateCache.set(userId, now);
      try {
          await touchUserLastActive(env.DB, userId, new Date(now).toISOString());
      } catch (e) {
          console.error("Failed to update last active:", e);
      }
  }

  return { userId };
};

const requireAdmin = async (req: Request, env: Env) => {
  const auth = await requireAuthUserId(req, env);
  if ("error" in auth) return auth;
  const user = await getUserById(env.DB, auth.userId);
  if (!user || user.role !== "admin") return { error: json({ error: "forbidden" }, { status: 403 }) };
  return { userId: auth.userId };
};

const oneDayAgoIso = () => new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

const sanitizeUser = (row: any) => {
  if (!row) return null;
  const expiryDate = row.premium_expiry ? new Date(String(row.premium_expiry)) : null;
  const isExpiredPremium =
    row.plan_type === "premium" &&
    expiryDate !== null &&
    !Number.isNaN(expiryDate.getTime()) &&
    expiryDate <= new Date();

  return {
    id: row.id,
    email: row.email,
    display_name: row.display_name,
    avatar: row.avatar || null,
    role: row.role,
    plan_type: isExpiredPremium ? "free" : row.plan_type,
    premium_start_date: isExpiredPremium ? null : (row.premium_start_date || null),
    premium_expiry: isExpiredPremium ? null : (row.premium_expiry || null),
    status: row.status,
    guest_device_id: row.guest_device_id || null,
  };
};

const isGuestUser = (user: any) => {
  if (!user) return true;
  if (user.guest_device_id) return true;

  const email = typeof user.email === "string" ? user.email.toLowerCase() : "";
  return email.startsWith("guest_");
};

const isPremiumUser = (user: any) => {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (user.plan_type !== "premium") return false;

  if (!user.premium_expiry) return true;

  const expiryDate = new Date(user.premium_expiry);
  if (Number.isNaN(expiryDate.getTime())) return true;

  return expiryDate > new Date();
};

const getUserFeatures = (user: any) => {
  const featureSources = [
    user?.features,
    user?.plan_features,
    user?.package_features,
    user?.payment_plan_features,
  ];

  return featureSources.find(Array.isArray) || [];
};

const hasPackageFeature = (user: any, featureKey: string) => {
  return getUserFeatures(user).includes(featureKey);
};

const canCreateRooms = (user: any) => {
  if (!user) return false;
  if (!isGuestUser(user)) return true;

  return isPremiumUser(user) || hasPackageFeature(user, "create_rooms");
};

const win1252ToByte: Record<number, number> = {
  0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86,
  0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C,
  0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95,
  0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B,
  0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F
};

const fixMojibake = (str: any): string => {
  if (!str || typeof str !== 'string') return str || "";
  if (!str.includes('เธ') && !str.includes('เน')) return str;
  
  try {
    const bytes: number[] = [];
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if (win1252ToByte[code] !== undefined) {
        bytes.push(win1252ToByte[code]);
      } else if (code === 0x0E40) { // เ -> 0xE0
        bytes.push(0xE0);
      } else if (code === 0x0E18) { // ธ -> 0xB8
        bytes.push(0xB8);
      } else if (code === 0x0E19) { // น -> 0xB9
        bytes.push(0xB9);
      } else if (code >= 0x0E00 && code <= 0x0E5B) {
        bytes.push((code - 0x0E00) + 0xA0);
      } else if (code <= 0xFF) {
        bytes.push(code);
      } else {
        bytes.push(code & 0xFF);
      }
    }
    return Buffer.from(bytes).toString('utf8');
  } catch {
    return str;
  }
};

const cleanWatermarks = (str: any): string => {
  if (!str || typeof str !== 'string') return str || "";
  let cleaned = str;
  cleaned = cleaned.replace(/GO![\s\S]*?อนุญาต/gi, '');
  cleaned = cleaned.replace(/สงวนลิขสิทธิ์ตามกฎหมาย[\s\S]*?อนุญาต/gi, '');
  cleaned = cleaned.replace(/--\s*\d+\s*of\s*\d+\s*--/gi, '');
  cleaned = cleaned.replace(/--\s*\d+\s*--/gi, '');
  return cleaned.trim();
};

const normalizeQuestion = (q: any) => {
  if (!q) return q;
  const rawQText = cleanWatermarks(fixMojibake(q.question_text));
  const rawChoices = fixMojibake(q.choices);

  const parsedChoices =
    typeof rawChoices === "string"
      ? (() => {
          try {
            return JSON.parse(rawChoices);
          } catch {
            return null;
          }
        })()
      : rawChoices && typeof rawChoices === "object"
        ? rawChoices
        : null;

  let choicesObj: Record<string, string> = { A: "", B: "", C: "", D: "" };
  if (Array.isArray(parsedChoices)) {
    const keys = ["A", "B", "C", "D"];
    parsedChoices.forEach((item: string, idx: number) => {
      if (idx < 4 && typeof item === "string") {
        const cleaned = cleanWatermarks(fixMojibake(item.replace(/^[1-4ก-งA-D][.)]\s*/, "").trim()));
        choicesObj[keys[idx]] = cleaned;
      }
    });
  } else if (parsedChoices && typeof parsedChoices === "object") {
    choicesObj = {
      A: cleanWatermarks(fixMojibake(parsedChoices.A)),
      B: cleanWatermarks(fixMojibake(parsedChoices.B)),
      C: cleanWatermarks(fixMojibake(parsedChoices.C)),
      D: cleanWatermarks(fixMojibake(parsedChoices.D)),
    };
  }

  let choiceA = cleanWatermarks(fixMojibake((q.choice_a && String(q.choice_a).trim()) ? q.choice_a : (choicesObj.A || "")));
  let choiceB = cleanWatermarks(fixMojibake((q.choice_b && String(q.choice_b).trim()) ? q.choice_b : (choicesObj.B || "")));
  let choiceC = cleanWatermarks(fixMojibake((q.choice_c && String(q.choice_c).trim()) ? q.choice_c : (choicesObj.C || "")));
  let choiceD = cleanWatermarks(fixMojibake((q.choice_d && String(q.choice_d).trim()) ? q.choice_d : (choicesObj.D || "")));

  // If all choices are empty (e.g. numeric 1-4 choices or empty extraction), default to "1", "2", "3", "4"
  if (!choiceA && !choiceB && !choiceC && !choiceD) {
    choiceA = "1";
    choiceB = "2";
    choiceC = "3";
    choiceD = "4";
  }

  choicesObj.A = choiceA;
  choicesObj.B = choiceB;
  choicesObj.C = choiceC;
  choicesObj.D = choiceD;

  const normalized = {
    ...q,
    question_text: rawQText,
    explanation: fixMojibake(q.explanation),
    category: fixMojibake(q.category),
    choice_a: choiceA,
    choice_b: choiceB,
    choice_c: choiceC,
    choice_d: choiceD,
    choices: choicesObj,
  };

  const ans = String(normalized.correct_answer || "").trim();
  const lowerAns = ans.toLowerCase();
  if (lowerAns === "a" || lowerAns === "b" || lowerAns === "c" || lowerAns === "d") {
    return { ...normalized, correct_answer: ans.toUpperCase() };
  }

  // Map Thai letters ก/ข/ค/ง -> A/B/C/D
  const thaiToLatin: Record<string, string> = { "ก": "A", "ข": "B", "ค": "C", "ง": "D" };
  if (thaiToLatin[ans]) {
    return { ...normalized, correct_answer: thaiToLatin[ans] };
  }

  // Map numeric 1/2/3/4 -> A/B/C/D
  const numToLatin: Record<string, string> = { "1": "A", "2": "B", "3": "C", "4": "D" };
  if (numToLatin[ans]) {
    return { ...normalized, correct_answer: numToLatin[ans] };
  }
  
  let mapped = ans;
  if (lowerAns === String(normalized.choice_a || "").trim().toLowerCase()) mapped = "A";
  else if (lowerAns === String(normalized.choice_b || "").trim().toLowerCase()) mapped = "B";
  else if (lowerAns === String(normalized.choice_c || "").trim().toLowerCase()) mapped = "C";
  else if (lowerAns === String(normalized.choice_d || "").trim().toLowerCase()) mapped = "D";
  
  return { ...normalized, correct_answer: mapped.toUpperCase() };
};


const parseRoomSettings = (room: any) => {
  const raw = room?.settings;
  if (raw && typeof raw === "object") return { ...raw };
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") return parsed;
    } catch {}
  }
  return {};
};

const createEmptyAnswerCounts = () => ({ A: 0, B: 0, C: 0, D: 0 });

const createTutorState = (settings: any = {}) => ({
  current_question_index: Number(settings?.tutor_state?.current_question_index ?? 0),
  is_answer_revealed: Boolean(settings?.tutor_state?.is_answer_revealed ?? false),
  answer_counts: {
    ...createEmptyAnswerCounts(),
    ...(settings?.tutor_state?.answer_counts || {}),
  },
});

async function fulfillStripeCheckoutSession(env: Env, session: any, stripe: Stripe) {
  if (!session || session.payment_status !== "paid") {
    return { fulfilled: false, paid: false };
  }

  const metadata = session.metadata || {};
  const userId = metadata.userId ? String(metadata.userId) : "";
  if (!userId) {
    return { fulfilled: false, paid: true, error: "missing_user_id" };
  }

  let receiptUrl: string | null = null;
  try {
    if (session.payment_intent) {
      const piId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent.id;
      if (piId) {
        const pi = await stripe.paymentIntents.retrieve(piId);
        if (pi.latest_charge) {
          const chargeId = typeof pi.latest_charge === "string" ? pi.latest_charge : pi.latest_charge.id;
          if (chargeId) {
            const charge = await stripe.charges.retrieve(chargeId);
            receiptUrl = charge.receipt_url || null;
          }
        }
      }
    }
  } catch (err) {
    console.error("Error fetching receipt_url:", err);
  }

  const now = new Date().toISOString();
  const updateRes = await env.DB
    .prepare("UPDATE transactions SET status = 'approved', updated_at = ?, receipt_url = COALESCE(?, receipt_url) WHERE session_id = ? AND lower(COALESCE(status, '')) != 'approved'")
    .bind(now, receiptUrl, session.id)
    .run();

  let claimed = (updateRes.meta?.changes ?? 0) > 0;

  if (!claimed) {
    const existing = await env.DB
      .prepare("SELECT id, status, receipt_url FROM transactions WHERE session_id = ? LIMIT 1")
      .bind(session.id)
      .first<{ id: string; status?: string | null; receipt_url?: string | null }>();

    if (existing) {
      if (String(existing.status || "").toLowerCase() === "approved") {
        if (receiptUrl && !existing.receipt_url) {
          await env.DB
            .prepare("UPDATE transactions SET receipt_url = ?, updated_at = ? WHERE id = ?")
            .bind(receiptUrl, now, existing.id)
            .run();
        }
        return { fulfilled: false, paid: true, duplicate: true, userId };
      }
      return { fulfilled: false, paid: true, duplicate: true, userId };
    }

    const insertRes = await env.DB
      .prepare("INSERT OR IGNORE INTO transactions (id, user_id, plan_id, amount, status, session_id, created_at, updated_at, payment_method, type, receipt_url) VALUES (?, ?, ?, ?, 'approved', ?, ?, ?, 'promptpay', ?, ?)")
      .bind(
        `stripe_${session.id}`,
        userId,
        metadata.planId ? String(metadata.planId) : null,
        Math.round((Number(session.amount_total) || 0) / 100),
        session.id,
        now,
        now,
        metadata.type ? String(metadata.type) : "PLAN_PURCHASE",
        receiptUrl
      )
      .run();

    claimed = (insertRes.meta?.changes ?? 0) > 0;
    if (!claimed) {
      return { fulfilled: false, paid: true, duplicate: true, userId };
    }
  }

  let days = parseInt(String(metadata.durationDays || ""), 10);
  if (!Number.isFinite(days) || days <= 0) {
    if (metadata.planId) {
      const planDoc: any = await getPaymentPlanById(env.DB, String(metadata.planId));
      const planDays = Number(planDoc?.duration_days);
      days = Number.isFinite(planDays) && planDays > 0 ? Math.floor(planDays) : 30;
    } else {
      days = 30;
    }
  }

  const txType = metadata.type ? String(metadata.type) : "";
  if (txType === "subscription" || txType === "PLAN_PURCHASE" || !txType) {
    await activateUserPremium(env.DB, userId, days);
    delete globalCache[`u_${userId}`];
  }

  return { fulfilled: true, paid: true, duplicate: false, userId };
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);

    
        if ((url.pathname === "/api/webhooks/stripe" || url.pathname === "/api/payments/webhook") && request.method === "POST") {
          if (!env.STRIPE_SECRET_KEY || !env.STRIPE_WEBHOOK_SECRET) {
             return new Response("Webhook error: Stripe secrets not configured", { status: 400 });
          }
          
          const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
            apiVersion: "2024-04-10" as any
          });
          
          const signature = request.headers.get("stripe-signature");
          if (!signature) {
             return new Response("Webhook error: No signature", { status: 400 });
          }

          let event;
          try {
            const bodyText = await request.text();
            event = await stripe.webhooks.constructEventAsync(bodyText, signature, env.STRIPE_WEBHOOK_SECRET);
          } catch (err: any) {
            console.error(`Webhook signature verification failed: ${err.message}`);
            return new Response(`Webhook Error: ${err.message}`, { status: 400 });
          }

          try {
            if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
              await fulfillStripeCheckoutSession(env, event.data.object as any, stripe);
            } else if (event.type === "payment_intent.succeeded") {
              const pi = event.data.object as any;
              if (pi?.metadata?.orderType === "ebook_bundle") {
                await fulfillEbookPaymentIntent(env, pi);
              }
            } else if (event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") {
              const session = event.data.object as any;
              if (session?.id) {
                await env.DB
                  .prepare("UPDATE transactions SET status = 'failed', updated_at = ? WHERE session_id = ? AND lower(COALESCE(status, '')) = 'pending'")
                  .bind(new Date().toISOString(), session.id)
                  .run();
              }
            }
          } catch (dbErr: any) {
            console.error("Stripe webhook processing error:", dbErr);
            return new Response(`Webhook Database Error: ${dbErr?.message || "unknown"}`, { status: 500 });
          }

          return new Response(JSON.stringify({ received: true }), { status: 200, headers: { "Content-Type": "application/json" } });
        }

      if (request.method === "OPTIONS") {
      return withCors(new Response(null, { status: 204 }));
    }

    if (url.pathname.startsWith("/api/ebooks/")) {
      const ebookRes = await handleEbookRoutes(request, env, url);
      if (ebookRes) return ebookRes;
    }

    if (url.pathname === "/api/health") {
      return json({
        ok: true,
        status: "healthy",
        services: {
          d1: "configured",
          jwt: env.JWT_SECRET ? "configured" : "missing_config",
        },
      });
    }

    if (url.pathname.startsWith("/api/ws") || url.pathname.startsWith("/api/realtime")) {
      if (url.pathname.includes("/internal/")) {
        return json({ error: "forbidden" }, { status: 403 });
      }
      const id = env.REALTIME.idFromName("global");
      const stub = env.REALTIME.get(id);
      return stub.fetch(request);
    }


    if (url.pathname === '/api/upload' && request.method === 'POST') {
      const auth = await requireAuthUserId(request, env);
      if ("error" in auth) return auth.error;

      if (!env.BUCKET) return json({ error: 'R2 bucket not configured' }, { status: 500 });

      try {
        const formData = await request.formData();
        const file = formData.get('file');
        if (!file || typeof file === 'string') return json({ error: 'No file provided' }, { status: 400 });

        const extension = file.name.split('.').pop() || 'bin';
        const exactName = formData.get('exactName');
        const key = exactName && typeof exactName === 'string' 
            ? `uploads/${exactName}` 
            : `uploads/${Date.now()}-${crypto.randomUUID()}.${extension}`;

        await env.BUCKET.put(key, await file.arrayBuffer(), {
          httpMetadata: { contentType: file.type || 'application/octet-stream' }
        });

        return json({ success: true, url: `/api/media/${encodeURIComponent(key)}` }, { status: 201 });
      } catch (err: any) {
        return json({ error: 'Upload failed', details: err.message }, { status: 500 });
      }
    }

    const mediaMatch = url.pathname.match(/^\/api\/media\/(.*)$/);
    if (mediaMatch && request.method === 'GET') {
      if (!env.BUCKET) return new Response('R2 bucket not configured', { status: 500 });

      const key = decodeURIComponent(mediaMatch[1]);
      if (key.startsWith('private/')) return new Response('Forbidden', { status: 403 });
      const object = await env.BUCKET.get(key);

      if (object === null) return new Response('Not Found', { status: 404 });

      const headers = new Headers();
      object.writeHttpMetadata(headers);
      headers.set('etag', object.httpEtag);
      headers.set('access-control-allow-origin', '*');

      return new Response(object.body, { headers });
    }

    if (url.pathname === "/api/auth/register" && request.method === "POST") {
      const secret = requireJwtSecret(env);
      if (!secret) return json({ error: "missing_jwt_secret" }, { status: 500 });

      const body = await readJson(request);
      if (!body) return json({ success: false, message: "invalid_body" }, { status: 400 });
      const email = String((body as any).email || "").trim().toLowerCase();
      const password = String((body as any).password || "");
      const displayName = String((body as any).display_name || (body as any).displayName || "").trim();
      if (!email || !password || password.length < 6 || !displayName) {
        return json({ success: false, message: "invalid_params" }, { status: 400 });
      }

      const existingUser = await getUserByEmail(env.DB, email);
      if (existingUser) return json({ success: false, message: "Email already in use" }, { status: 409 });

      const passwordHash = await hashPassword(password);
      const user = await createUser(env.DB, {
        email,
        password_hash: passwordHash,
        display_name: displayName,
        role: "user",
        plan_type: "free",
        status: "active",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        country: (request.cf?.country as string) || "NO",
      });

      const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30;
      const token = await signJwtHs256({ id: user.id, exp }, secret);
      return json({ success: true, token, user: sanitizeUser(user) });
    }

    // /api/auth/guest
    if (url.pathname === "/api/auth/guest" && request.method === "POST") {
      const userAgent = request.headers.get("user-agent") || "";
      if (/bot|crawler|spider|crawling|lighthouse/i.test(userAgent)) {
        return json({ success: false, message: "Bots not allowed" }, { status: 403 });
      }

      const body = (await readJson(request)) as any;
      if (!body || !body.deviceId) return json({ success: false, message: "invalid_body" }, { status: 400 });

      const deviceId = body.deviceId;
      const email = `guest_${deviceId}@preexam.com`;

      const existing = await getUserByEmail(env.DB, email);

      let user = existing;
      if (existing) {
        try { 
          await touchUserLastActive(env.DB, user.id, new Date().toISOString()); 
          user.last_active_at = new Date().toISOString(); 
        } catch(e){}
      } else {
        const shortId = deviceId.slice(-5) + Math.floor(100 + Math.random() * 900);
        user = await createUser(env.DB, {
          email,
          display_name: `Guest-${shortId}`,
          role: "user",
          plan_type: "free",
          status: "active",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          last_active_at: new Date().toISOString(),
          country: (request.cf?.country as string) || "NO",
        });
      }

      const token = await signJwtHs256({ id: user.id, email: user.email, role: user.role }, env.JWT_SECRET || "default_secret");
      
      try {
        await createSystemLog(env.DB, {
          action: existing ? "SYS_GUEST_LOGIN" : "SYS_GUEST_CREATE",
          details: {
            type: "auto",
            ip_address: request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "unknown",
            user_agent: request.headers.get("user-agent") || "unknown",
          },
          user_id: user.id,
          created_at: new Date().toISOString()
        });
      } catch (e) {}

      return json({ success: true, token, user: sanitizeUser(user) });
    }

    // /api/auth/google
    if (url.pathname === "/api/auth/google" && request.method === "POST") {
      const body = (await readJson(request)) as any;
      if (!body || !body.token) return json({ success: false, message: "invalid_body" }, { status: 400 });

      const tokenStr = body.token;

      // Verify token using Google tokeninfo endpoint
      const googleRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${tokenStr}`);
      if (!googleRes.ok) return json({ success: false, message: "Google login failed" }, { status: 400 });

      const ticket = await googleRes.json() as any;
      const { email, name, sub: googleId, picture } = ticket;

      if (!email) return json({ success: false, message: "Email not provided by Google" }, { status: 400 });

      let user = await getUserByEmail(env.DB, email);
      if (user) {
        const updates: any = { last_active_at: new Date().toISOString() };
        if (picture && user.avatar !== picture) {
          updates.avatar = picture;
        }
        try { 
          user = await updateUser(env.DB, user.id, updates); 
          user.last_active_at = updates.last_active_at; 
        } catch(e){}
        user = await syncUserPremiumExpiry(env.DB, user);
      } else {
        user = await createUser(env.DB, {
          email,
          display_name: name,
          avatar: picture,
          role: "user",
          plan_type: "free",
          status: "active",
          last_active_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          country: (request.cf?.country as string) || "NO",
        });
      }

      const token = await signJwtHs256({ id: user.id, email: user.email, role: user.role }, env.JWT_SECRET || "default_secret");
      
      try {
        await createSystemLog(env.DB, {
          action: "SYS_GOOGLE_LOGIN",
          details: {
            type: "auto",
            google_id: googleId,
            ip_address: request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "unknown",
            user_agent: request.headers.get("user-agent") || "unknown",
          },
          user_id: user.id,
          created_at: new Date().toISOString()
        });
      } catch (e) {}

      return json({ success: true, token, user: sanitizeUser(user) });
    }

    if (url.pathname === "/api/auth/login" && request.method === "POST") {
      const secret = requireJwtSecret(env);
      if (!secret) return json({ error: "missing_jwt_secret" }, { status: 500 });

      const body = await readJson(request);
      if (!body) return json({ success: false, message: "invalid_body" }, { status: 400 });
      const email = String((body as any).email || "").trim().toLowerCase();
      const password = String((body as any).password || "");
      if (!email || !password) return json({ success: false, message: "invalid_params" }, { status: 400 });

      const user = await getUserByEmail(env.DB, email);
      if (!user || !user.password_hash) return json({ success: false, message: "Invalid credentials" }, { status: 401 });
      const ok = await verifyPassword(password, String(user.password_hash));
      if (!ok) return json({ success: false, message: "Invalid credentials" }, { status: 401 });

      const syncedUser = await syncUserPremiumExpiry(env.DB, user);
      try { await touchUserLastActive(env.DB, syncedUser.id, new Date().toISOString()); syncedUser.last_active_at = new Date().toISOString(); } catch(e){}

      const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30;
      const token = await signJwtHs256({ id: syncedUser.id, exp }, secret);

      try {
        await createSystemLog(env.DB, {
          action: "SYS_EMAIL_LOGIN",
          details: {
            type: "auto",
            ip_address: request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "unknown",
            user_agent: request.headers.get("user-agent") || "unknown",
          },
          user_id: syncedUser.id,
          created_at: new Date().toISOString()
        });
      } catch (e) {}

      return json({ success: true, token, user: sanitizeUser(syncedUser) });
    }

    if (url.pathname === "/api/auth/guest" && request.method === "POST") {
      const secret = requireJwtSecret(env);
      if (!secret) return json({ error: "missing_jwt_secret" }, { status: 500 });

      const body = await readJson(request);
      if (!body) return json({ success: false, message: "invalid_body" }, { status: 400 });
      const deviceId = String((body as any).deviceId || "").trim();
      if (!deviceId) return json({ success: false, message: "invalid_params" }, { status: 400 });

      const email = `guest_${deviceId}@guest.local`;
      let user = await getUserByEmail(env.DB, email);
      if (!user) {
        const displayName = `Guest-${deviceId.slice(0, 6)}`;
        user = await createUser(env.DB, {
          email,
          password_hash: null,
          display_name: displayName,
          role: "user",
          plan_type: "free",
          status: "active",
          guest_device_id: deviceId,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          country: (request.cf?.country as string) || "NO",
        });
      }

      const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30;
      const token = await signJwtHs256({ id: user.id, exp }, secret);
      return json({ success: true, token, user: sanitizeUser(user) });
    }

    if (url.pathname === "/api/auth/me" && request.method === "GET") {
      const secret = requireJwtSecret(env);
      if (!secret) return json({ error: "missing_jwt_secret" }, { status: 500 });
      const userId = await requireUserId(request, secret);
      if (!userId) return json({ success: false, message: "Unauthorized" }, { status: 401 });

      const user = await getUserById(env.DB, userId);
      if (!user) return json({ success: false, message: "Unauthorized" }, { status: 401 });
      const syncedUser = await syncUserPremiumExpiry(env.DB, user);
      return json({ success: true, user: sanitizeUser(syncedUser) });
    }

    if (url.pathname === "/api/rooms" && request.method === "GET") {
      const auth = await requireAuthUserId(request, env);
      if ("error" in auth) return auth.error;

      const page = Math.max(1, Number(url.searchParams.get("page") || 1));
      const limit = Math.max(1, Math.min(50, Number(url.searchParams.get("limit") || 20)));

      const recentRooms = await listExamRooms(env.DB, 100);

      const oneDayAgo = oneDayAgoIso();
      const filteredRooms = recentRooms.filter((r) => {
        if (!r.created_at || r.created_at < oneDayAgo) return false;
        return r.status === "waiting" || r.status === "in_progress" || (r.status === "finished" && r.updated_at >= oneDayAgo);
      });

      const total = filteredRooms.length;
      const offset = (page - 1) * limit;
      const rooms = filteredRooms.slice(offset, offset + limit);

      if (rooms.length === 0) {
        return json({ success: true, data: [], pagination: { total, page, totalPages: Math.ceil(total / limit) } });
      }

      // Fetch participants to count
      const roomIds = rooms.map((r) => r.id);
      const participantCounts = new Map<string, number>();

      for (const rId of roomIds) {
        const participants = await listExamRoomParticipants(env.DB, rId);
        participantCounts.set(rId, participants.length);
      }

      const hostIds = Array.from(new Set(rooms.map((r) => r.host_user_id).filter(Boolean)));
      const hosts = new Map<string, string>();
      for (const hid of hostIds) {
        const u = await getUserById(env.DB, hid as string);
        if (u) {
            hosts.set(hid as string, u.display_name || u.username || 'Unknown');
        }
      }

      const data = rooms.map((r) => ({
        ...r,
        password: undefined,
        participant_count: participantCounts.get(r.id) || 0,
        host_name: r.host_name || hosts.get(r.host_user_id) || 'Unknown',
        RoomParticipants: [],
      }));

      return json({
        success: true,
        data,
        pagination: { total, page, totalPages: Math.ceil(total / limit) },
      });
    }

    if (url.pathname === "/api/rooms" && request.method === "POST") {
      const auth = await requireAuthUserId(request, env);
      if ("error" in auth) return auth.error;

      const currentUser = await getUserById(env.DB, auth.userId);
      if (!currentUser) return json({ success: false, message: "Unauthorized" }, { status: 401 });
      if (!canCreateRooms(currentUser)) {
        return json(
          { success: false, message: "กรุณาสมัครสมาชิกเพื่อสร้างห้อง" },
          { status: 403 }
        );
      }

      const body = await readJson(request);
      if (!body) return json({ success: false, message: "invalid_body" }, { status: 400 });

      const name = String((body as any).name || "").trim();
      const mode = String((body as any).mode || "").trim();
      if (!name || !["exam", "tutor", "event"].includes(mode)) {
        return json({ success: false, message: "invalid_params" }, { status: 400 });
      }

      const subject = (body as any).subject ? String((body as any).subject) : null;
      const category = (body as any).category ? String((body as any).category) : null;
      const maxParticipants = Math.min(20, Math.max(1, Number((body as any).max_participants || 20)));
      const questionCount = Math.max(1, Math.min(200, Number((body as any).question_count || 20)));
      const timeLimit = Math.max(5, Math.min(60, Number((body as any).time_limit || 60)));
      const password = (body as any).password ? String((body as any).password) : null;
      const customQuestions = (body as any).custom_questions;
      const theme = isPremiumUser(currentUser) ? (body as any).theme || null : null;

      const code = Math.random().toString(36).substring(2, 8).toUpperCase();
      const settings = JSON.stringify({ time_limit: timeLimit });

      let selectedIds: string[] = [];
      let customQuestionsPayload: any[] | null = null;
      
      if (customQuestions && Array.isArray(customQuestions) && customQuestions.length > 0) {
        customQuestionsPayload = customQuestions.map((q: any) => ({
          question_text: q.question_text || "",
          choices: q.choices || { A: "", B: "", C: "", D: "" },
          correct_answer: q.correct_answer || "A",
          explanation: q.explanation || "",
          category: "custom",
          subject: "custom",
          is_custom: true,
        }));
        selectedIds = [];
      } else {
        try {
          const whereParts: string[] = [];
          const params: any[] = [];
          if (subject) {
            whereParts.push("subject = ?");
            params.push(subject);
          }
          if (category) {
            whereParts.push("category = ?");
            params.push(category);
          }
          const whereClause = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";
          const { results } = await env.DB
            .prepare(`SELECT id FROM questions ${whereClause} ORDER BY RANDOM() LIMIT ?`)
            .bind(...params, questionCount)
            .all();
          selectedIds = (results || []).map((q: any) => String(q.id));
        } catch (e) {
          // Fallback
        }
      }

      if (selectedIds.length === 0 && !customQuestionsPayload?.length) {
        return json({ success: false, message: "No questions found." }, { status: 400 });
      }

      const room = await createExamRoom(env.DB, {
        code,
        name,
        mode,
        tutor_submode: (body as any).tutor_submode || "step",
        host_user_id: auth.userId,
        subject,
        category,
        max_participants: maxParticipants,
        question_count: customQuestionsPayload?.length ? customQuestionsPayload.length : (selectedIds.length > 0 ? selectedIds.length : questionCount),
        status: "waiting",
        settings,
        password,
        question_ids: selectedIds,
        custom_questions: customQuestionsPayload,
        theme,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      await upsertExamRoomParticipant(env.DB, room.id, auth.userId, {
        user_id: auth.userId,
        score: 0,
        status: "joined",
        current_question_index: 0,
        joined_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      return json({ success: true, data: room }, { status: 201 });
    }

    if (url.pathname === "/api/rooms/join" && request.method === "POST") {
      const auth = await requireAuthUserId(request, env);
      if ("error" in auth) return auth.error;

      const body = await readJson(request);
      if (!body) return json({ success: false, message: "invalid_body" }, { status: 400 });
      const code = String((body as any).code || "").trim().toUpperCase();
      const password = (body as any).password ? String((body as any).password) : null;
      if (!code) return json({ success: false, message: "invalid_params" }, { status: 400 });

      const room = await findExamRoomByCode(env.DB, code);
      if (!room) return json({ success: false, message: "Room not found" }, { status: 404 });

      if (room.password) {
        if (!password) return json({ success: false, message: "Password required", requirePassword: true }, { status: 403 });
        if (password !== String(room.password)) return json({ success: false, message: "Invalid password" }, { status: 403 });
      }

      if (String(room.status) !== "waiting") {
        return json({ success: false, message: "Room is already in progress or finished" }, { status: 400 });
      }

      // Check if already joined
      const existingPart = await getExamRoomParticipant(env.DB, room.id, auth.userId);

      if (!existingPart) {
        await upsertExamRoomParticipant(env.DB, room.id, auth.userId, {
          user_id: auth.userId,
          score: 0,
          status: "joined",
          current_question_index: 0,
          joined_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      }

      return json({ success: true, data: { ...room, password: undefined } });
    }

    const roomIdMatch = url.pathname.match(/^\/api\/rooms\/([a-zA-Z0-9_-]+)$/);
    if (roomIdMatch && request.method === "GET") {
      const auth = await requireAuthUserId(request, env);
      if ("error" in auth) return auth.error;

      const roomId = roomIdMatch[1];
      const room = await getExamRoomById(env.DB, roomId);
      if (!room) return json({ success: false, message: "Room not found" }, { status: 404 });

      const participants = await listExamRoomParticipants(env.DB, roomId);

      // Fetch users for participants using cache
      const userIds = participants.map((p: any) => p.user_id);
      const uniqueUserIds = Array.from(new Set(userIds));
      const usersMap = new Map();
      const missingUserIds: string[] = [];

      for (const uid of uniqueUserIds) {
        const cachedU = getCache(`u_${uid}`);
        if (cachedU) usersMap.set(String(uid), cachedU);
        else missingUserIds.push(String(uid));
      }
      
      for (let i = 0; i < missingUserIds.length; i += 30) {
        const chunk = missingUserIds.slice(i, i + 30);
        const userPromises = chunk.map((id: any) => getUserById(env.DB, String(id)));
        const users = await Promise.all(userPromises);
        for (const u of users) {
          if (u && u.id) {
            usersMap.set(String(u.id), u);
            setCache(`u_${u.id}`, u, 5 * 60 * 1000); // 5 mins cache
          }
        }
      }

      const populatedParticipants = participants.map((p: any) => ({
        ...p,
        User: usersMap.get(String(p.user_id)) ? sanitizeUser(usersMap.get(String(p.user_id))) : { display_name: "Unknown", avatar: null }
      }));

      const questionIds = Array.isArray(room.question_ids) ? room.question_ids : [];
      const questionsMap = new Map();
      const missingQIds: string[] = [];

      for (const qid of questionIds) {
        const cachedQ = getCache(`q_${qid}`);
        if (cachedQ) questionsMap.set(String(qid), normalizeQuestion(cachedQ));
        else missingQIds.push(qid);
      }

      for (let i = 0; i < missingQIds.length; i += 30) {
        const chunk = missingQIds.slice(i, i + 30);
        const qs = await getQuestionsByIds(env.DB, chunk);
        for (const q of qs) {
          if (q && q.id) {
            questionsMap.set(String(q.id), normalizeQuestion(q));
            setCache(`q_${q.id}`, q, 24 * 60 * 60 * 1000); // 24 hours cache
          }
        }
      }
      const questions = room.custom_questions?.length
        ? room.custom_questions.map((q: any, idx: number) => normalizeQuestion({ ...q, id: q.id || `custom_${idx}` }))
        : questionIds.map((id: string) => questionsMap.get(String(id))).filter(Boolean);

      return json({
        success: true,
        data: {
          ...room,
          password: undefined,
          Host: usersMap.get(String(room.host_user_id)) ? sanitizeUser(usersMap.get(String(room.host_user_id))) : { id: room.host_user_id, display_name: null },
          RoomParticipants: populatedParticipants,
          questions: questions,
        },
      });
    }

    const roomStartMatch = url.pathname.match(/^\/api\/rooms\/([a-zA-Z0-9_-]+)\/start$/);
    if (roomStartMatch && request.method === "POST") {
      const auth = await requireAuthUserId(request, env);
      if ("error" in auth) return auth.error;

      const roomId = roomStartMatch[1];
      const room = await getExamRoomById(env.DB, roomId);
      if (!room) return json({ success: false, message: "Room not found" }, { status: 404 });
      if (String(room.host_user_id) !== auth.userId) {
        return json({ success: false, message: "Not authorized to start this room" }, { status: 403 });
      }

      const settings = parseRoomSettings(room);

      const updated = await updateExamRoom(env.DB, roomId, {
        status: "in_progress",
        settings: {
          ...settings,
          tutor_state: {
            current_question_index: 0,
            is_answer_revealed: false,
            answer_counts: createEmptyAnswerCounts(),
          },
        },
        updated_at: new Date().toISOString(),
      });
      return json({ success: true, data: updated });
    }

    const roomFinishMatch = url.pathname.match(/^\/api\/rooms\/([a-zA-Z0-9_-]+)\/finish$/);
    if (roomFinishMatch && request.method === "POST") {
      const auth = await requireAuthUserId(request, env);
      if ("error" in auth) return auth.error;

      const roomId = roomFinishMatch[1];
      const room = await getExamRoomById(env.DB, roomId);
      if (!room) return json({ success: false, message: "Room not found" }, { status: 404 });

      const body = await readJson(request);
      if (!body) return json({ success: false, message: "invalid_body" }, { status: 400 });

      const score = Number((body as any).score || 0);
      const timeTaken = Number((body as any).timeTaken || 0);
      const answers = (body as any).answers && typeof (body as any).answers === "object" ? (body as any).answers : {};
      const totalScore = Array.isArray(room.question_ids) && room.question_ids.length
        ? room.question_ids.length
        : (Array.isArray(room.custom_questions) ? room.custom_questions.length : Number(room.question_count || 0));

      await upsertExamRoomParticipant(env.DB, roomId, auth.userId, {
        user_id: auth.userId,
        score,
        time_taken: timeTaken,
        status: "finished",
        current_question_index: totalScore,
        answers,
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      await createExamResult(env.DB, {
        user_id: auth.userId,
        classroom_id: roomId,
        score,
        total_score: totalScore,
        mode: room.mode || "exam",
        questions: answers,
        time_taken: timeTaken,
        taken_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      const participants = await listExamRoomParticipants(env.DB, roomId);
      const unfinished = participants.some((participant: any) => String(participant.status) !== "finished");
      const nextStatus = unfinished ? "in_progress" : "finished";

      const updated = await updateExamRoom(env.DB, roomId, {
        status: nextStatus,
        updated_at: new Date().toISOString(),
      });

      return json({ success: true, data: updated });
    }

    const roomScoreMatch = url.pathname.match(/^\/api\/rooms\/([a-zA-Z0-9_-]+)\/score$/);
    if (roomScoreMatch && request.method === "POST") {
      const auth = await requireAuthUserId(request, env);
      if ("error" in auth) return auth.error;

      const roomId = roomScoreMatch[1];
      const room = await getExamRoomById(env.DB, roomId);
      if (!room) return json({ success: false, message: "Room not found" }, { status: 404 });
      const body = await readJson(request);
      if (!body) return json({ success: false, message: "invalid_body" }, { status: 400 });

      await upsertExamRoomParticipant(env.DB, roomId, auth.userId, {
        user_id: auth.userId,
        score: Number((body as any).score || 0),
        status: (body as any).status || undefined,
        updated_at: new Date().toISOString(),
      });

      return json({ success: true });
    }

    const roomProgressMatch = url.pathname.match(/^\/api\/rooms\/([a-zA-Z0-9_-]+)\/progress$/);
    if (roomProgressMatch && request.method === "POST") {
      const auth = await requireAuthUserId(request, env);
      if ("error" in auth) return auth.error;

      const roomId = roomProgressMatch[1];
      const room = await getExamRoomById(env.DB, roomId);
      if (!room) return json({ success: false, message: "Room not found" }, { status: 404 });
      const body = await readJson(request);
      if (!body) return json({ success: false, message: "invalid_body" }, { status: 400 });

      await upsertExamRoomParticipant(env.DB, roomId, auth.userId, {
        user_id: auth.userId,
        current_question_index: Number((body as any).questionIndex || 0),
        updated_at: new Date().toISOString(),
      });

      return json({ success: true });
    }

    const roomNicknameMatch = url.pathname.match(/^\/api\/rooms\/([a-zA-Z0-9_-]+)\/nickname$/);
    if (roomNicknameMatch && request.method === "POST") {
      const auth = await requireAuthUserId(request, env);
      if ("error" in auth) return auth.error;

      const roomId = roomNicknameMatch[1];
      const room = await getExamRoomById(env.DB, roomId);
      if (!room) return json({ success: false, message: "Room not found" }, { status: 404 });
      const body = await readJson(request);
      const nickname = String((body as any)?.nickname || "").trim();
      if (!nickname) return json({ success: false, message: "invalid_nickname" }, { status: 400 });

      await upsertExamRoomParticipant(env.DB, roomId, auth.userId, {
        user_id: auth.userId,
        nickname,
        updated_at: new Date().toISOString(),
      });

      return json({ success: true });
    }

    const roomChatMatch = url.pathname.match(/^\/api\/rooms\/([a-zA-Z0-9_-]+)\/chat$/);
    if (roomChatMatch && request.method === "POST") {
      const auth = await requireAuthUserId(request, env);
      if ("error" in auth) return auth.error;

      const roomId = roomChatMatch[1];
      const room = await getExamRoomById(env.DB, roomId);
      if (!room) return json({ success: false, message: "Room not found" }, { status: 404 });
      const body = await readJson(request);
      const message = String((body as any)?.message || "").trim();
      const displayName = String((body as any)?.displayName || "").trim();
      if (!message) return json({ success: false, message: "invalid_message" }, { status: 400 });

      const settings = parseRoomSettings(room);
      const nextMessages = Array.isArray(settings.chat_messages) ? [...settings.chat_messages] : [];
      nextMessages.push({
        id: crypto.randomUUID(),
        userId: auth.userId,
        displayName: displayName || "ผู้ใช้",
        message,
        timestamp: new Date().toISOString(),
      });

      await updateExamRoom(env.DB, roomId, {
        settings: {
          ...settings,
          chat_messages: nextMessages.slice(-50),
        },
        updated_at: new Date().toISOString(),
      });

      return json({ success: true });
    }

    if (url.pathname === "/api/lobby/world-chat" && request.method === "GET") {
      try {
        const limit = Math.max(1, Math.min(100, Number(url.searchParams.get("limit") || 60)));
        const messages = await listLobbyWorldMessages(env.DB, limit);
        return json({ success: true, data: messages });
      } catch (err: any) {
        return json({ success: false, message: "ไม่สามารถโหลดข้อความแชทเวิลด์ได้", details: err?.message }, { status: 500 });
      }
    }

    if (url.pathname === "/api/lobby/world-chat" && request.method === "POST") {
      const auth = await requireAuthUserId(request, env);
      if ("error" in auth) return auth.error;

      const body = await readJson(request);
      const rawMessage = typeof (body as any)?.message === "string" ? (body as any).message.trim() : "";
      if (!rawMessage || rawMessage.length > 300) {
        return json({ success: false, message: "ข้อความต้องยาว 1–300 ตัวอักษร" }, { status: 400 });
      }

      const latest = await getLatestLobbyWorldMessageByUser(env.DB, auth.userId);
      if (latest?.created_at) {
        const elapsedMs = Date.now() - Date.parse(latest.created_at);
        if (Number.isFinite(elapsedMs) && elapsedMs >= 0 && elapsedMs < 1500) {
          return json({ success: false, message: "ส่งข้อความเร็วเกินไป กรุณารอสักครู่" }, { status: 429 });
        }
      }

      const user: any = await getUserById(env.DB, auth.userId);
      const displayName = String(user?.display_name || user?.username || "ผู้เข้าสอบ").trim();
      const avatar = user?.avatar ? String(user.avatar) : null;
      const role = user?.role ? String(user.role) : "user";
      const xpTotal = Number(user?.xp_points ?? user?.xp ?? 0);
      const level = Math.max(1, Number(user?.level) || (Math.floor(xpTotal / 1000) + 1));

      let roomCode: string | null = null;
      let roomName: string | null = null;
      const rawRoomCode = typeof (body as any)?.roomCode === "string" ? (body as any).roomCode.trim().toUpperCase() : "";
      if (rawRoomCode) {
        const targetRoom: any = await findExamRoomByCode(env.DB, rawRoomCode);
        if (targetRoom && String(targetRoom.status) === "waiting") {
          roomCode = String(targetRoom.code);
          roomName = String(targetRoom.name || targetRoom.code);
        }
      }

      const saved = await createLobbyWorldMessage(env.DB, {
        user_id: auth.userId,
        display_name: displayName,
        avatar,
        level,
        role,
        message: rawMessage,
        room_code: roomCode,
        room_name: roomName,
      });

      await broadcastRealtimeEvent(env, "world_chat_message", saved, "world:lobby");
      return json({ success: true, data: saved }, { status: 201 });
    }

    const worldChatDeleteMatch = url.pathname.match(/^\/api\/lobby\/world-chat\/([a-zA-Z0-9_-]+)$/);
    if (worldChatDeleteMatch && request.method === "DELETE") {
      const auth = await requireAuthUserId(request, env);
      if ("error" in auth) return auth.error;

      const msgId = worldChatDeleteMatch[1];
      const existing = await getLobbyWorldMessageById(env.DB, msgId);
      if (!existing) {
        return json({ success: false, message: "ไม่พบข้อความ" }, { status: 404 });
      }

      const user: any = await getUserById(env.DB, auth.userId);
      const isAdmin = String(user?.role || "").toLowerCase() === "admin";
      if (existing.user_id !== auth.userId && !isAdmin) {
        return json({ success: false, message: "ไม่มีสิทธิ์ลบข้อความนี้" }, { status: 403 });
      }

      await deleteLobbyWorldMessage(env.DB, msgId);
      await broadcastRealtimeEvent(env, "world_chat_deleted", { id: msgId }, "world:lobby");
      return json({ success: true, id: msgId });
    }

    const roomTutorNavigateMatch = url.pathname.match(/^\/api\/rooms\/([a-zA-Z0-9_-]+)\/tutor\/navigate$/);
    if (roomTutorNavigateMatch && request.method === "POST") {
      const auth = await requireAuthUserId(request, env);
      if ("error" in auth) return auth.error;

      const roomId = roomTutorNavigateMatch[1];
      const room = await getExamRoomById(env.DB, roomId);
      if (!room) return json({ success: false, message: "Room not found" }, { status: 404 });
      if (String(room.host_user_id) !== auth.userId) {
        return json({ success: false, message: "Not authorized" }, { status: 403 });
      }
      const body = await readJson(request);
      const settings = parseRoomSettings(room);
      const tutorState = createTutorState(settings);
      tutorState.current_question_index = Number((body as any)?.questionIndex || 0);
      tutorState.is_answer_revealed = false;
      tutorState.answer_counts = createEmptyAnswerCounts();

      await updateExamRoom(env.DB, roomId, {
        settings: {
          ...settings,
          tutor_state: tutorState,
        },
        updated_at: new Date().toISOString(),
      });

      return json({ success: true });
    }

    const roomTutorRevealMatch = url.pathname.match(/^\/api\/rooms\/([a-zA-Z0-9_-]+)\/tutor\/reveal$/);
    if (roomTutorRevealMatch && request.method === "POST") {
      const auth = await requireAuthUserId(request, env);
      if ("error" in auth) return auth.error;

      const roomId = roomTutorRevealMatch[1];
      const room = await getExamRoomById(env.DB, roomId);
      if (!room) return json({ success: false, message: "Room not found" }, { status: 404 });
      if (String(room.host_user_id) !== auth.userId) {
        return json({ success: false, message: "Not authorized" }, { status: 403 });
      }

      const settings = parseRoomSettings(room);
      const tutorState = createTutorState(settings);
      tutorState.is_answer_revealed = true;

      await updateExamRoom(env.DB, roomId, {
        settings: {
          ...settings,
          tutor_state: tutorState,
        },
        updated_at: new Date().toISOString(),
      });

      return json({ success: true });
    }

    const roomTutorAnswerMatch = url.pathname.match(/^\/api\/rooms\/([a-zA-Z0-9_-]+)\/tutor\/answer$/);
    if (roomTutorAnswerMatch && request.method === "POST") {
      const auth = await requireAuthUserId(request, env);
      if ("error" in auth) return auth.error;

      const roomId = roomTutorAnswerMatch[1];
      const room = await getExamRoomById(env.DB, roomId);
      if (!room) return json({ success: false, message: "Room not found" }, { status: 404 });
      const body = await readJson(request);
      const choice = String((body as any)?.choice || "").trim().toUpperCase();
      if (!["A", "B", "C", "D"].includes(choice)) {
        return json({ success: false, message: "invalid_choice" }, { status: 400 });
      }

      const settings = parseRoomSettings(room);
      const tutorState = createTutorState(settings);
      tutorState.answer_counts = {
        ...createEmptyAnswerCounts(),
        ...tutorState.answer_counts,
        [choice]: Number(tutorState.answer_counts?.[choice] || 0) + 1,
      };

      await updateExamRoom(env.DB, roomId, {
        settings: {
          ...settings,
          tutor_state: tutorState,
        },
        updated_at: new Date().toISOString(),
      });

      return json({ success: true });
    }

    const roomCloseMatch = url.pathname.match(/^\/api\/rooms\/([a-zA-Z0-9_-]+)\/close$/);
    if (roomCloseMatch && request.method === "POST") {
      const auth = await requireAuthUserId(request, env);
      if ("error" in auth) return auth.error;

      const roomId = roomCloseMatch[1];
      const room = await getExamRoomById(env.DB, roomId);
      if (!room) return json({ success: false, message: "Room not found" }, { status: 404 });
      if (String(room.host_user_id) !== auth.userId) {
        return json({ success: false, message: "Not authorized" }, { status: 403 });
      }

      const updated = await updateExamRoom(env.DB, roomId, {
        status: "finished",
        updated_at: new Date().toISOString(),
      });

      return json({ success: true, data: updated });
    }

    const roomResetMatch = url.pathname.match(/^\/api\/rooms\/([a-zA-Z0-9_-]+)\/reset$/);
    if (roomResetMatch && request.method === "POST") {
      const auth = await requireAuthUserId(request, env);
      if ("error" in auth) return auth.error;

      const roomId = roomResetMatch[1];
      const room = await getExamRoomById(env.DB, roomId);
      if (!room) return json({ success: false, message: "Room not found" }, { status: 404 });
      if (String(room.host_user_id) !== auth.userId) {
        return json({ success: false, message: "Not authorized" }, { status: 403 });
      }

      const settings = parseRoomSettings(room);
      await resetExamRoomParticipants(env.DB, roomId);
      const updated = await updateExamRoom(env.DB, roomId, {
        status: "waiting",
        settings: {
          ...settings,
          tutor_state: {
            current_question_index: 0,
            is_answer_revealed: false,
            answer_counts: createEmptyAnswerCounts(),
          },
        },
        updated_at: new Date().toISOString(),
      });

      return json({ success: true, data: updated });
    }

    if (roomIdMatch && request.method === "DELETE") {
      const auth = await requireAuthUserId(request, env);
      if ("error" in auth) return auth.error;

      const roomId = roomIdMatch[1];
      const room = await getExamRoomById(env.DB, roomId);
      if (!room) return json({ success: true, message: "Room already deleted or not found" });

      if (String(room.host_user_id) !== auth.userId) {
        return json({ success: false, message: "Not authorized to delete this room" }, { status: 403 });
      }

      await deleteExamRoom(env.DB, roomId);
      return json({ success: true, message: "Room deleted successfully" });
    }

    if (url.pathname.startsWith("/api/")) {
      try {
        if (url.pathname.startsWith("/api/admin/")) {
          const admin = await requireAdmin(request, env);
          if ("error" in admin) return admin.error;
        }

        // /api/public/log
        if (url.pathname === "/api/public/log" && request.method === "POST") {
          const body = await readJson(request);
          if (!body || !(body as any).action) return json({ success: false, message: "Action required" }, { status: 400 });

          const action = String((body as any).action);
          const details = (body as any).details || {};
          
          let userId = null;
          const authHeader = request.headers.get("authorization") || "";
          const secret = requireJwtSecret(env) || "default_secret";
          try {
            const id = await requireUserId(request, secret);
            if (id) userId = id;
          } catch (e) {}

          let created: any = null;
          try {
            created = await createSystemLog(env.DB, {
              action,
              details: {
                ...(typeof details === "object" && details ? details as Record<string, unknown> : { value: details }),
                ip_address: request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "unknown",
                user_agent: request.headers.get("user-agent") || "unknown",
              },
              user_id: userId,
              created_at: new Date().toISOString()
            });
          } catch (e: any) {
            const msg = e?.message ? String(e.message) : "firestore_write_failed";
            return json(
              {
                success: false,
                stored: false,
                error: msg.slice(0, 200),
                auth_present: Boolean(authHeader),
                user_id: userId
              },
              { status: 500 }
            );
          }

          return json({
            success: true,
            stored: true,
            doc_id: created?.id || null,
            auth_present: Boolean(authHeader),
            user_id: userId
          });
        }

        // /api/questions/subjects
        if (url.pathname === "/api/questions/subjects" && request.method === "GET") {
          const cacheKey = "qs_subjects";
          let cached = getCache(cacheKey);
          if (!cached) {
            const qs = await listAllQuestions(env.DB);
            const subjects = new Set<string>();
            for (const q of qs) if (q.subject) subjects.add(q.subject);
            cached = Array.from(subjects).sort();
            setCache(cacheKey, cached);
          }
          return json({ success: true, data: cached });
        }

        // /api/questions/years
        if (url.pathname === "/api/questions/years" && request.method === "GET") {
          const cacheKey = "qs_years";
          let cached = getCache(cacheKey);
          if (!cached) {
            const qs = await listAllQuestions(env.DB);
            const years = new Set<string>();
            for (const q of qs) if (q.exam_year) years.add(String(q.exam_year));
            cached = Array.from(years).sort((a: any, b: any) => b.localeCompare(a));
            setCache(cacheKey, cached);
          }
          return json({ success: true, data: cached });
        }

        // /api/questions/sets
        if (url.pathname === "/api/questions/sets" && request.method === "GET") {
          const cacheKey = "qs_sets";
          let cached = getCache(cacheKey);
          if (!cached) {
            const qs = await listAllQuestions(env.DB);
            const sets = new Set<string>();
            for (const q of qs) if (q.exam_set) sets.add(q.exam_set);
            cached = Array.from(sets).sort();
            setCache(cacheKey, cached);
          }
          return json({ success: true, data: cached });
        }

        // /api/questions/categories
        if (url.pathname === "/api/questions/categories" && request.method === "GET") {
          const subject = url.searchParams.get("subject");
          const cacheKey = `qs_cats_${subject || 'all'}`;
          let cached = getCache(cacheKey);
          if (!cached) {
            let qs = await listAllQuestions(env.DB);
            if (subject && subject !== "undefined" && subject !== "null") qs = qs.filter((q: any) => q.subject === subject);
            const allTags = new Set<string>();
            const categoryMap: Record<string, string> = {
              "พ.ร.ฎ.กิจการบ้านเมืองที่ดี": "พ.ร.ฎ.การบริหารกิจการบ้านเมืองที่ดี",
              "พ.ร.บ.ความรับผิดทางละเมิดของเจ้าหน้าที่ พ.ศ. 2539": "พ.ร.บ.ความรับผิดทางละเมิดของเจ้าหน้าที่",
              "พ.ร.บ.บริหารราชการแผ่นดิน": "พ.ร.บ.ระเบียบบริหารราชการแผ่นดิน",
              "พ.ร.บ.ระเบียบบริหารราชการแผ่นดิน พ.ศ. 2534": "พ.ร.บ.ระเบียบบริหารราชการแผ่นดิน",
              "มาตรฐานจริยธรรม": "พ.ร.บ.มาตรฐานทางจริยธรรม"
            };

            const processTag = (tag: string) => {
              const t = tag.trim();
              if (t) {
                allTags.add(categoryMap[t] || t);
              }
            };

            for (const q of qs) {
              if (q.category) {
                q.category.split(",").forEach(processTag);
              }
              if (q.catalogs && Array.isArray(q.catalogs)) {
                q.catalogs.forEach((tag: string) => {
                  if (tag) processTag(tag);
                });
              }
            }
            cached = Array.from(allTags).sort();
            setCache(cacheKey, cached);
          }
          return json({ success: true, data: cached });
        }

        // /api/questions/:id
        const qIdMatch = url.pathname.match(/^\/api\/questions\/([a-zA-Z0-9_-]+)$/);
        if (qIdMatch && request.method === "GET") {
          const q = await getQuestionById(env.DB, qIdMatch[1]);
          if (!q) return json({ success: false, message: "Question not found" }, { status: 404 });
          return json({ success: true, data: normalizeQuestion(q) });
        }

        // /api/questions (List)
        if (url.pathname === "/api/questions" && request.method === "GET") {
          const category = url.searchParams.get("category");
          const subject = url.searchParams.get("subject");
          const exam_year = url.searchParams.get("exam_year");
          const exam_set = url.searchParams.get("exam_set");
          const limitStr = url.searchParams.get("limit") || "50";
          const pageStr = url.searchParams.get("page") || "1";
          const orderBy = url.searchParams.get("orderBy");
          const search = url.searchParams.get("search");
          const orderDir = url.searchParams.get("orderDir") || "desc";

          const limit = parseInt(limitStr, 10);
          const page = parseInt(pageStr, 10);
          const offset = (page - 1) * limit;

          const cacheKey = `qs_list_${JSON.stringify({ subject, exam_year, exam_set })}`;
          let allQs = getCache(cacheKey);
          if (!allQs) {
            allQs = await listAllQuestions(env.DB);
            if (subject && subject !== "undefined" && subject !== "null") allQs = allQs.filter((q: any) => q.subject === subject);
            if (exam_year && exam_year !== "undefined" && exam_year !== "null") allQs = allQs.filter((q: any) => String(q.exam_year) === String(exam_year));
            let isDynamicSet = false;
            if (exam_set && exam_set !== "undefined" && exam_set !== "null") {
              const examSetsMeta = await listExamSets(env.DB);
              const dynamicSet = examSetsMeta.find((s: any) => String(s.name) === String(exam_set));
              
              if (dynamicSet && dynamicSet.rules) {
                let rulesStr = dynamicSet.rules;
                let rulesObj: any = null;
                try {
                  rulesObj = typeof rulesStr === 'string' ? JSON.parse(rulesStr) : rulesStr;
                } catch (e) { }

                if (rulesObj && rulesObj.catalogs && Array.isArray(rulesObj.catalogs)) {
                  isDynamicSet = true;
                  let dynamicQs: any[] = [];
                  for (const catalog of rulesObj.catalogs) {
                    const count = parseInt(rulesObj.catalog_counts?.[catalog] || "0", 10);
                    if (count > 0) {
                      const catStr = catalog.toLowerCase();
                      const availableQs = allQs.filter((q: any) => {
                        const qCat = (q.category || "").toLowerCase();
                        const qCatalogs = Array.isArray(q.catalogs) ? q.catalogs.join(",").toLowerCase() : (q.catalogs || "").toLowerCase();
                        return qCat === catStr || qCat.includes(catStr) || qCatalogs.includes(catStr);
                      });
                      
                      const shuffled = [...availableQs].sort(() => Math.random() - 0.5);
                      dynamicQs.push(...shuffled.slice(0, count));
                    }
                  }
                  allQs = dynamicQs;
                } else {
                  allQs = allQs.filter((q: any) => String(q.exam_set) === String(exam_set));
                }
              } else {
                allQs = allQs.filter((q: any) => String(q.exam_set) === String(exam_set));
              }
            }
            setCache(cacheKey, allQs, isDynamicSet ? 1000 : 60 * 1000); // 1 sec cache for dynamic sets, 1 min for static
          }

          let rows: any[] = [];

          for (const data of allQs) {
            let match = true;
            if (search) {
              const searchStr = search.toLowerCase();
              const qText = (data.question_text || "").toLowerCase();
              if (!qText.includes(searchStr)) match = false;
            }
            if (match && category && category !== "undefined" && category !== "null") {
              const catMapReversed: Record<string, string[]> = {
                "พ.ร.ฎ.การบริหารกิจการบ้านเมืองที่ดี": ["พ.ร.ฎ.การบริหารกิจการบ้านเมืองที่ดี", "พ.ร.ฎ.กิจการบ้านเมืองที่ดี"],
                "พ.ร.บ.ความรับผิดทางละเมิดของเจ้าหน้าที่": ["พ.ร.บ.ความรับผิดทางละเมิดของเจ้าหน้าที่", "พ.ร.บ.ความรับผิดทางละเมิดของเจ้าหน้าที่ พ.ศ. 2539"],
                "พ.ร.บ.ระเบียบบริหารราชการแผ่นดิน": ["พ.ร.บ.ระเบียบบริหารราชการแผ่นดิน", "พ.ร.บ.บริหารราชการแผ่นดิน", "พ.ร.บ.ระเบียบบริหารราชการแผ่นดิน พ.ศ. 2534"],
                "พ.ร.บ.มาตรฐานทางจริยธรรม": ["พ.ร.บ.มาตรฐานทางจริยธรรม", "มาตรฐานจริยธรรม"]
              };
              const searchCats = catMapReversed[category] || [category];

              const qCat = (data.category || "").toLowerCase();
              const qCatalogs = Array.isArray(data.catalogs) ? data.catalogs.join(",").toLowerCase() : (data.catalogs || "").toLowerCase();
              
              let foundCatMatch = false;
              for (const c of searchCats) {
                const catStr = c.toLowerCase();
                if (qCat.includes(catStr) || qCatalogs.includes(catStr)) {
                  foundCatMatch = true;
                  break;
                }
              }
              if (!foundCatMatch) match = false;
            }
            if (match) rows.push(normalizeQuestion(data));
          }

          if (orderBy === "random") {
            rows.sort(() => Math.random() - 0.5);
          } else {
            rows.sort((a, b) => {
              const numA = Number(a.id);
              const numB = Number(b.id);
              const isNumA = !isNaN(numA);
              const isNumB = !isNaN(numB);
              
              if (isNumA && isNumB) {
                return orderDir === "desc" ? numB - numA : numA - numB;
              }
              if (isNumA && !isNumB) return orderDir === "desc" ? 1 : -1;
              if (!isNumA && isNumB) return orderDir === "desc" ? -1 : 1;
              
              const strCompare = String(a.id).localeCompare(String(b.id));
              return orderDir === "desc" ? -strCompare : strCompare;
            });
          }

          const count = rows.length;
          let actualLimit = limit;
          if (exam_set && !url.searchParams.has("limit")) {
            actualLimit = count; // Bypass default 50 limit for exam sets
          }
          rows = rows.slice(offset, offset + actualLimit);

          return json({
            success: true,
            data: {
              rows,
              total: count,
              page,
              totalPages: Math.ceil(count / limit) || 1,
            },
          });
        }

        // /api/questions (Create)
        if (url.pathname === "/api/questions" && request.method === "POST") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const userDoc = await getUserById(env.DB, auth.userId);
          if (!userDoc || userDoc.role !== "admin") return json({ success: false, message: "Forbidden: Admin access required" }, { status: 403 });
          
          const body: any = await readJson(request);
          if (!body) return json({ success: false, message: "invalid_body" }, { status: 400 });
          
          const { catalogs, category, skill, exam_year, exam_set, ...rest } = body;
          
          let finalCatalogs = catalogs || [];
          if (category && !finalCatalogs.includes(category)) {
              finalCatalogs.push(category);
          }
          if (typeof finalCatalogs === "string") {
              try { finalCatalogs = JSON.parse(finalCatalogs); } catch (e) { finalCatalogs = [finalCatalogs]; }
          }
          
          let maxId = 0;
          try {
             const allDocs = await listAllQuestions(env.DB);
             for (const doc of allDocs) {
                 const num = Number(doc.id);
                 if (!isNaN(num) && num > maxId) {
                     maxId = num;
                 }
             }
          } catch(e) {
             console.error("Failed to fetch max ID", e);
          }
          
          const newDocRef = (maxId + 1).toString();
          
          const newQuestion = {
              id: newDocRef,
              ...rest,
              category: category || (finalCatalogs.length > 0 ? finalCatalogs[0] : 'General'),
              catalogs: finalCatalogs,
              skill: skill || null,
              exam_year: exam_year || null,
              exam_set: exam_set || null,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
          };
          
          const createdQuestion = await createQuestion(env.DB, newQuestion);
          invalidateQuestionCache();
          return json({ success: true, data: normalizeQuestion(createdQuestion) }, { status: 201 });
        }

        // /api/questions/bulk (Admin Bulk Create)
        if (url.pathname === "/api/questions/bulk" && request.method === "POST") {
          const auth = await requireAdmin(request, env);
          if ("error" in auth) return auth.error;

          const body: any = await readJson(request);
          const items = Array.isArray(body) ? body : Array.isArray(body?.questions) ? body.questions : null;
          if (!items || items.length === 0) {
            return json({ success: false, message: "questions array is required" }, { status: 400 });
          }

          const created = await bulkInsertQuestions(env.DB, items);
          invalidateQuestionCache();
          return json({ success: true, count: created.length, data: created }, { status: 201 });
        }

        // /api/questions/import (Admin Import JSON or CSV)
        if (url.pathname === "/api/questions/import" && request.method === "POST") {
          const auth = await requireAdmin(request, env);
          if ("error" in auth) return auth.error;

          const contentType = request.headers.get("content-type") || "";
          let items: any[] | null = null;

          if (contentType.includes("multipart/form-data")) {
            const formData = await request.formData();
            const file = formData.get("file");
            if (!file || typeof file === "string") {
              return json({ success: false, message: "No file provided" }, { status: 400 });
            }
            const lowerName = (file.name || "").toLowerCase();
            if (lowerName.endsWith(".json")) {
              try {
                const parsed = JSON.parse(await file.text());
                items = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.questions) ? parsed.questions : null;
              } catch {
                return json({ success: false, message: "Invalid JSON file" }, { status: 400 });
              }
            } else if (lowerName.endsWith(".csv")) {
              items = parseCsvQuestions(await file.text());
            } else {
              return json(
                { success: false, message: "Supported file formats: .csv or .json" },
                { status: 400 }
              );
            }
          } else {
            const body: any = await readJson(request);
            items = Array.isArray(body) ? body : Array.isArray(body?.questions) ? body.questions : null;
          }

          if (!items || items.length === 0) {
            return json({ success: false, message: "No valid questions found to import" }, { status: 400 });
          }

          const created = await bulkInsertQuestions(env.DB, items);
          invalidateQuestionCache();
          return json({ success: true, count: created.length, data: created }, { status: 201 });
        }

        // /api/questions/:id (Update)
        if (qIdMatch && request.method === "PUT") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const userDoc = await getUserById(env.DB, auth.userId);
          if (!userDoc || userDoc.role !== "admin") return json({ success: false, message: "Forbidden: Admin access required" }, { status: 403 });
          
          const body: any = await readJson(request);
          if (!body) return json({ success: false, message: "invalid_body" }, { status: 400 });
          
          const doc = await getQuestionById(env.DB, qIdMatch[1]);
          if (!doc) return json({ success: false, message: "Question not found" }, { status: 404 });
          
          const updateData = { ...body, updated_at: new Date().toISOString() };
          const updated = await updateQuestion(env.DB, qIdMatch[1], updateData);
          invalidateQuestionCache(qIdMatch[1]);
          return json({ success: true, data: normalizeQuestion(updated) });
        }

        // /api/questions/:id (Delete)
        if (qIdMatch && request.method === "DELETE") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const userDoc = await getUserById(env.DB, auth.userId);
          if (!userDoc || userDoc.role !== "admin") return json({ success: false, message: "Forbidden: Admin access required" }, { status: 403 });
          
          const doc = await getQuestionById(env.DB, qIdMatch[1]);
          if (!doc) return json({ success: false, message: "Question not found" }, { status: 404 });
          
          await deleteQuestion(env.DB, qIdMatch[1]);
          invalidateQuestionCache(qIdMatch[1]);
          return json({ success: true, message: "Question deleted" });
        }

        // =======================
        // ADMIN DASHBOARD ROUTES
        // =======================

        
        // /api/exam-sets
        if (url.pathname === "/api/exam-sets" && request.method === "GET") {
          const sets = await listExamSets(env.DB);
          return json({ success: true, data: sets });
        }
        
if (url.pathname === "/api/admin/reports" && request.method === "GET") {
          const auth = await requireAdmin(request, env);
          if ("error" in auth) return auth.error;
          const { results } = await env.DB.prepare("SELECT * FROM reported_content ORDER BY created_at DESC").all();
          return json(results || []);
        }

        const resolveReportMatch = url.pathname.match(/^\/api\/admin\/reports\/([^/]+)\/resolve$/);
        if (resolveReportMatch && request.method === "POST") {
          const auth = await requireAdmin(request, env);
          if ("error" in auth) return auth.error;
          const reportId = resolveReportMatch[1];
          await env.DB.prepare("UPDATE reported_content SET status = 'resolved', updated_at = CURRENT_TIMESTAMP WHERE id = ?").bind(reportId).run();
          return json({ success: true, message: "Report resolved" });
        }

        if (url.pathname === "/api/admin/stats" && request.method === "GET") {
          const auth = await requireAdmin(request, env);
          if ("error" in auth) return auth.error;
          const stats = await adminGetDashboardStats(env.DB);
          return json(stats);
        }

        // =======================
        // ADMIN USER ROUTES
        // =======================

        
        // /api/admin/exam-sets
        if (url.pathname === "/api/admin/exam-sets" && request.method === "GET") {
          const sets = await listExamSets(env.DB);
          return json({ success: true, data: sets });
        }
        if (url.pathname === "/api/admin/catalogs" && request.method === "GET") {
          const catalogs = await getUniqueCatalogs(env.DB);
          return json({ success: true, data: catalogs });
        }
        if (url.pathname === "/api/admin/catalogs/counts" && request.method === "GET") {
          const counts = await getCatalogCounts(env.DB);
          return json({ success: true, data: counts });
        }
        if (url.pathname === "/api/admin/exam-sets" && request.method === "POST") {
          const body = await request.json();
          const result = await createExamSet(env.DB, body);
          invalidateQuestionCache();
          return json({ success: true, data: result }, { status: 201 });
        }
        if (url.pathname.startsWith("/api/admin/exam-sets/")) {
          const setId = url.pathname.split("/")[4];
          if (request.method === "PUT") {
            const body = await request.json();
            const result = await updateExamSet(env.DB, setId, body);
            invalidateQuestionCache();
            return json({ success: true, data: result });
          }
          if (request.method === "DELETE") {
            await deleteExamSet(env.DB, setId);
            invalidateQuestionCache();
            return json({ success: true });
          }
        }
        
if (url.pathname === "/api/admin/users" && request.method === "GET") {
          const auth = await requireAdmin(request, env);
          if ("error" in auth) return auth.error;
          const users = await adminGetUsers(env.DB);
          return json(users);
        }

        const adminUserIdMatch = url.pathname.match(/^\/api\/admin\/users\/([^\/]+)$/);
        if (adminUserIdMatch && request.method === "PUT") {
          const auth = await requireAdmin(request, env);
          if ("error" in auth) return auth.error;
          const reqBody = await readJson(request);
          await adminUpdateUser(env.DB, adminUserIdMatch[1], reqBody || {});
          delete globalCache[`u_${adminUserIdMatch[1]}`];
          return json({ success: true, message: "User updated" });
        }

        const adminUserStatusMatch = url.pathname.match(/^\/api\/admin\/users\/([^\/]+)\/status$/);
        if (adminUserStatusMatch && request.method === "PUT") {
          const auth = await requireAdmin(request, env);
          if ("error" in auth) return auth.error;
          const reqBody = await readJson(request);
          if (reqBody?.status) await adminUpdateUserStatus(env.DB, adminUserStatusMatch[1], reqBody.status);
          return json({ success: true, message: "User status updated" });
        }

        const adminUserPermissionsMatch = url.pathname.match(/^\/api\/admin\/users\/([^\/]+)\/permissions$/);
        if (adminUserPermissionsMatch && request.method === "PUT") {
          const auth = await requireAdmin(request, env);
          if ("error" in auth) return auth.error;
          const reqBody = await readJson(request);
          if (reqBody?.permissions) await adminUpdateUserPermissions(env.DB, adminUserPermissionsMatch[1], reqBody.permissions);
          return json({ success: true, message: "User permissions updated" });
        }

        // =======================
        // ADMIN PAYMENT ROUTES
        // =======================

        if (url.pathname === "/api/admin/payments" && request.method === "GET") {
          const auth = await requireAdmin(request, env);
          if ("error" in auth) return auth.error;
          const payments = await adminGetPayments(env.DB);
          return json(payments);
        }

        const adminApprovePaymentMatch = url.pathname.match(/^\/api\/admin\/payments\/([^\/]+)\/approve$/);
        if (adminApprovePaymentMatch && request.method === "POST") {
          const auth = await requireAdmin(request, env);
          if ("error" in auth) return auth.error;
          const reqBody = await readJson(request);
          const result = await adminApprovePayment(env.DB, adminApprovePaymentMatch[1], reqBody?.type);
          if (!result || result.notFound) {
            return json({ success: false, message: "Payment not found" }, { status: 404 });
          }
          if (result.userId) {
            delete globalCache[`u_${result.userId}`];
          }
          return json({ success: true, message: "Payment approved" });
        }

        const adminRejectPaymentMatch = url.pathname.match(/^\/api\/admin\/payments\/([^\/]+)\/reject$/);
        if (adminRejectPaymentMatch && request.method === "POST") {
          const auth = await requireAdmin(request, env);
          if ("error" in auth) return auth.error;
          const reqBody = await readJson(request);
          const result = await adminRejectPayment(env.DB, adminRejectPaymentMatch[1], reqBody?.reason);
          if (!result || result.notFound) {
            return json({ success: false, message: "Payment not found" }, { status: 404 });
          }
          return json({ success: true, message: "Payment rejected" });
        }

        // =======================
        // ADMIN ARCADE ROUTES
        // =======================
        if (url.pathname === "/api/admin/arcade" && request.method === "GET") {
          const auth = await requireAdmin(request, env);
          if ("error" in auth) return auth.error;
          const games = await adminGetArcadeGames(env.DB);
          return json({ success: true, data: games });
        }

        if (url.pathname === "/api/admin/arcade" && request.method === "POST") {
          const auth = await requireAdmin(request, env);
          if ("error" in auth) return auth.error;
          const reqBody = await readJson(request);
          const game = await adminCreateArcadeGame(env.DB, reqBody || {});
          return json({ success: true, game });
        }

        const adminArcadeIdMatch = url.pathname.match(/^\/api\/admin\/arcade\/([^\/]+)$/);
        if (adminArcadeIdMatch && request.method === "PUT") {
          const auth = await requireAdmin(request, env);
          if ("error" in auth) return auth.error;
          const reqBody = await readJson(request);
          await adminUpdateArcadeGame(env.DB, adminArcadeIdMatch[1], reqBody || {});
          return json({ success: true });
        }

        if (adminArcadeIdMatch && request.method === "DELETE") {
          const auth = await requireAdmin(request, env);
          if ("error" in auth) return auth.error;
          await adminDeleteArcadeGame(env.DB, adminArcadeIdMatch[1]);
          return json({ success: true });
        }

        // =======================
        // ADMIN USER QUESTIONS ROUTES
        // =======================

        const adminUqIdMatch = url.pathname.match(/^\/api\/admin\/user-questions\/([^\/]+)$/);

        // /api/admin/user-questions (List)
        if (url.pathname === "/api/admin/user-questions" && request.method === "GET") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const userDoc = await getUserById(env.DB, auth.userId);
          if (!userDoc || userDoc.role !== "admin") return json({ success: false, message: "Forbidden: Admin access required" }, { status: 403 });
          
          const userQs = await adminListUserQuestions(env.DB, 500);
          return json({
            success: true,
            data: userQs.map((q: any) => ({
              ...normalizeQuestion(q),
              user_display_name: q?.user_display_name,
              user_email: q?.user_email,
            })),
          });
        }

        // /api/admin/user-questions/:id (Update)
        if (adminUqIdMatch && request.method === "PUT") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const userDoc = await getUserById(env.DB, auth.userId);
          if (!userDoc || userDoc.role !== "admin") return json({ success: false, message: "Forbidden: Admin access required" }, { status: 403 });
          
          const body: any = await readJson(request);
          if (!body) return json({ success: false, message: "invalid_body" }, { status: 400 });
          
          const updated = await adminUpdateUserQuestion(env.DB, adminUqIdMatch[1], body);
          if (!updated) return json({ success: false, message: "Not found" }, { status: 404 });
          invalidateQuestionCache(adminUqIdMatch[1]);
          return json({
            success: true,
            data: {
              ...normalizeQuestion(updated),
              user_display_name: (updated as any)?.user_display_name,
              user_email: (updated as any)?.user_email,
            },
          });
        }

        // /api/admin/user-questions/:id (Delete)
        if (adminUqIdMatch && request.method === "DELETE") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const userDoc = await getUserById(env.DB, auth.userId);
          if (!userDoc || userDoc.role !== "admin") return json({ success: false, message: "Forbidden: Admin access required" }, { status: 403 });
          
          await adminDeleteUserQuestion(env.DB, adminUqIdMatch[1]);
          invalidateQuestionCache(adminUqIdMatch[1]);
          return json({ success: true, message: "Deleted" });
        }

        // =======================
        // USER QUESTIONS ROUTES
        // =======================

        const uqIdMatch = url.pathname.match(/^\/api\/user\/questions\/([^\/]+)$/);

        // /api/user/questions (List)
        if (url.pathname === "/api/user/questions" && request.method === "GET") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const userQs = await listUserQuestions(env.DB, auth.userId);
          return json({ success: true, data: userQs.map(normalizeQuestion) });
        }

        // /api/user/questions/bulk (Create Multiple)
        if (url.pathname === "/api/user/questions/bulk" && request.method === "POST") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const body = await readJson(request);
          if (!body || !Array.isArray((body as any).questions)) return json({ success: false, message: "Invalid payload" }, { status: 400 });
          const questions = (body as any).questions;
          const created = [];
          for (const q of questions) {
            const newQ = await createUserQuestion(env.DB, { ...q, user_id: auth.userId, host_user_id: auth.userId, is_custom: 1 });
            created.push(normalizeQuestion(newQ));
          }
          return json({ success: true, data: created });
        }

        // /api/user/questions (Create Single)
        if (url.pathname === "/api/user/questions" && request.method === "POST") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const body = await readJson(request);
          if (!body) return json({ success: false, message: "Invalid payload" }, { status: 400 });
          const newQ = await createUserQuestion(env.DB, { ...(body as any), user_id: auth.userId, host_user_id: auth.userId, is_custom: 1 });
          return json({ success: true, data: normalizeQuestion(newQ) });
        }

        // /api/user/questions/:id (Get Single)
        if (uqIdMatch && request.method === "GET") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const doc = await getUserQuestionById(env.DB, uqIdMatch[1], auth.userId);
          if (!doc) return json({ success: false, message: "Not found" }, { status: 404 });
          return json({ success: true, data: normalizeQuestion(doc) });
        }

        // /api/user/questions/:id (Update)
        if (uqIdMatch && request.method === "PUT") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const body = await readJson(request);
          if (!body) return json({ success: false, message: "invalid_body" }, { status: 400 });
          const updated = await updateUserQuestion(env.DB, uqIdMatch[1], auth.userId, body as any);
          return json({ success: true, data: normalizeQuestion(updated) });
        }

        // /api/user/questions/:id (Delete)
        if (uqIdMatch && request.method === "DELETE") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const doc = await getUserQuestionById(env.DB, uqIdMatch[1], auth.userId);
          if (!doc) return json({ success: false, message: "Not found" }, { status: 404 });
          await deleteUserQuestion(env.DB, uqIdMatch[1], auth.userId);
          return json({ success: true, message: "Deleted" });
        }

        // /api/exams/submit
        if (url.pathname === "/api/exams/submit" && request.method === "POST") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;

          const body = await readJson(request);
          if (!body) return json({ success: false, message: "invalid_body" }, { status: 400 });

          const { answers, mode, classroom_id, total_time } = body as any;
          if (!answers || typeof answers !== "object") return json({ success: false, message: "invalid_params" }, { status: 400 });

          const questionIds = Object.keys(answers);
          if (questionIds.length === 0) return json({ success: false, message: "No answers provided" }, { status: 400 });

          // Fetch questions. Check cache first.
          const questionsMap = new Map();
          const missingIds: string[] = [];
          for (const id of questionIds) {
            const cachedQ = getCache(`q_${id}`);
            if (cachedQ) questionsMap.set(String(id), cachedQ);
            else missingIds.push(String(id));
          }

          for (let i = 0; i < missingIds.length; i += 30) {
            const chunk = missingIds.slice(i, i + 30);
            const qs = await getQuestionsByIds(env.DB, chunk);
            for (const q of qs) {
              if (q && q.id) {
                questionsMap.set(String(q.id), q);
                setCache(`q_${q.id}`, q, 24 * 60 * 60 * 1000); // cache for 24h
              }
            }
          }

          let score = 0;
          let total_score = 0;
          const subject_scores: Record<string, any> = {};
          const skill_scores: Record<string, any> = {};
          const questionsDetail: any[] = [];

          for (const qId of questionIds) {
            const rawQ = questionsMap.get(String(qId));
            if (!rawQ) continue;
            const q = normalizeQuestion(rawQ);

            total_score++;
            const userAnswer = answers[qId];
            const correctNormalized = q.correct_answer ? String(q.correct_answer).trim().toLowerCase() : "";
            const userNormalized = userAnswer ? String(userAnswer).trim().toLowerCase() : "";
            const isCorrect = userNormalized === correctNormalized;

            if (isCorrect) score++;

            if (q.subject) {
              if (!subject_scores[q.subject]) subject_scores[q.subject] = { score: 0, total: 0 };
              subject_scores[q.subject].total++;
              if (isCorrect) subject_scores[q.subject].score++;
            }

            if (q.skill) {
              if (!skill_scores[q.skill]) skill_scores[q.skill] = { score: 0, total: 0 };
              skill_scores[q.skill].total++;
              if (isCorrect) skill_scores[q.skill].score++;
            }

            questionsDetail.push({
              question_id: q.id,
              question_text: q.question_text,
              user_answer: userAnswer,
              correct_answer: q.correct_answer,
              is_correct: isCorrect,
              explanation: q.explanation,
              choice_a: q.choice_a,
              choice_b: q.choice_b,
              choice_c: q.choice_c,
              choice_d: q.choice_d,
              category: q.category,
              subject: q.subject,
              skill: q.skill,
              catalogs: q.catalogs
            });
          }

          const examResult = await createExamResult(env.DB, {
            user_id: auth.userId,
            classroom_id: classroom_id || null,
            score,
            total_score,
            mode: mode || "solo",
            subject_scores: subject_scores,
            skill_scores: skill_scores,
            questions: questionsDetail,
            time_taken: total_time || 0,
            taken_at: new Date().toISOString()
          });

          // Update ranking
          try {
            const activeSeason = await getActiveSeason(env.DB);
            if (activeSeason) {
              await upsertRankingScore(env.DB, activeSeason.id, auth.userId, score);
            }
          } catch(e) {
            console.error("Failed to update ranking:", e);
          }

          // XP System Calculation
          const xpGained = (total_score * 10) + 50;
          try {
            const userDoc = await getUserById(env.DB, auth.userId);
            if (userDoc) {
              const currentXp = (Number(userDoc.xp) || 0) + xpGained;
              
              // Progressive Level Calculation
              const currentLevel = userDoc.level || 1;
              const newLevel = Math.floor((1 + Math.sqrt(1 + 4 * (currentXp / 1000))) / 2);

              const updates: any = { xp: currentXp };
              if (newLevel > currentLevel) {
                updates.level = newLevel;
              }
              await updateUser(env.DB, auth.userId, updates);
              
              // Add to examResult for frontend display
              examResult.xpGained = xpGained;
              examResult.newTotalXp = currentXp;
              examResult.levelUp = newLevel > currentLevel ? newLevel : null;
            }
          } catch(e) {
            console.error("Failed to update user XP:", e);
          }

          return json({ success: true, data: examResult }, { status: 201 });
        }

        // /api/rankings/me
        if (url.pathname === "/api/rankings/me" && request.method === "GET") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;

          const activeSeason = await getActiveSeason(env.DB);
          if (!activeSeason) return json({ success: true, data: { total_score: 0, exams_taken: 0 } });
          
          const rankingId = `${activeSeason.id}_${auth.userId}`;
          const ranking = await getRankingById(env.DB, rankingId);
          return json({ success: true, data: ranking || { total_score: 0, exams_taken: 0 } });
        }

        // /api/rankings
        if (url.pathname === "/api/rankings" && request.method === "GET") {
          const activeSeason = await getActiveSeason(env.DB);
          if (!activeSeason) return json({ success: true, data: [] });
          const activeSeasonId = activeSeason.id;
          
          const cacheKey = `rankings_${activeSeasonId}`;
          let rankings = getCache(cacheKey);
          if (!rankings) {
            rankings = await listRankingsBySeason(env.DB, activeSeasonId, 50);
            // Fetch users for rankings
            for (const r of rankings) {
              const u = await getUserById(env.DB, String(r.user_id));
              if (u) {
                r.user_name = u.display_name;
                r.user_avatar = u.avatar;
              }
            }
            setCache(cacheKey, rankings, 5 * 60 * 1000); // cache 5 min
          }
          return json({ success: true, data: rankings });
        }

        // /api/exams/history
        if (url.pathname === "/api/exams/history" && request.method === "GET") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;

          try {
            const results = await listExamResultsByUser(env.DB, auth.userId);
            return json({ success: true, data: results });
          } catch (e) {
            return json({ success: false, data: [] });
          }
        }

        // Handled below in catch-all stats section
        // if (url.pathname === "/api/users/stats/radar") return json({ success: true, data: [] });
        // if (url.pathname === "/api/users/stats/heatmap") return json({ success: true, data: [] });
        if (url.pathname === "/api/reports" && request.method === "POST") {
            try {
                const body = await readJson(request) as any;
                const auth = await requireAuthUserId(request, env);
                const userId = ("error" in auth) ? 'anonymous' : auth.userId;
                
                const ticket_id = Math.floor(Math.random() * 1000000).toString().padStart(6, '0');
                const ticketData = {
                    id: ticket_id,
                    ticket_id: ticket_id,
                    subject: `แจ้งปัญหาข้อสอบ: ${body?.question_id}`,
                    description: body?.reason || 'No reason provided',
                    category: 'content',
                    status: 'open',
                    user_id: userId,
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString()
                };
                
                await createTicket(env.DB, ticketData);
                return json({ success: true, message: "Report submitted successfully" });
            } catch (e) {
                return json({ success: false, message: "Failed to submit report" }, { status: 500 });
            }
        }

        const bookmarksMatch = url.pathname.match(/^\/api\/bookmarks(?:\/([a-zA-Z0-9_-]+))?$/);
        if (bookmarksMatch) {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;

            if (request.method === "GET") {
                const bookmarks = await listBookmarksByUser(env.DB, auth.userId);
                return json({ success: true, data: bookmarks });
            }

            if (request.method === "POST") {
                try {
                    const body = await request.json() as any;
                    const { target_type, target_id, title } = body;
                    
                    if (!target_type || !target_id) {
                        return json({ success: false, message: "Missing required fields" }, { status: 400 });
                    }

                    const existing = await listBookmarksByUser(env.DB, auth.userId);

                    if (existing && existing.some((b: any) => String(b.target_id) === String(target_id) && b.target_type === target_type)) {
                        return json({ success: false, message: "Already bookmarked" }, { status: 400 });
                    }

                    const bookmark = await createBookmark(env.DB, {
                        user_id: auth.userId,
                        target_type,
                        target_id: String(target_id),
                        title: title ? String(title).substring(0, 200) : 'Untitled',
                        created_at: new Date().toISOString()
                    });

                    return json({ success: true, data: bookmark });
                } catch (e: any) {
                    return json({ success: false, message: e.message || "Internal Error", stack: e.stack }, { status: 500 });
                }
            }

            if (request.method === "DELETE" && bookmarksMatch[1]) {
                const bookmarkId = bookmarksMatch[1];
                const bookmark = await getBookmarkById(env.DB, bookmarkId);
                if (!bookmark) return notFound();
                if (bookmark.user_id !== auth.userId) {
                    return json({ success: false, message: "Unauthorized" }, { status: 403 });
                }
                
                await deleteBookmark(env.DB, bookmarkId);
                return json({ success: true });
            }
        }

        if (url.pathname.startsWith("/api/chat")) {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const myId = auth.userId;

          if (url.pathname === "/api/chat/unread-count" && request.method === "GET") {
              const received = await listReceivedMessages(env.DB, myId);
              const unreadCount = received.filter((m: any) => !m.is_read).length;
              return json({ success: true, data: { unread: unreadCount } });
          }

          if (url.pathname === "/api/chat/inbox/conversations" && request.method === "GET") {
              const allMsgs = await listDirectMessagesForUser(env.DB, myId);
              const convsMap = new Map();
              for (const m of allMsgs) {
                  const friendId = m.sender_id === myId ? m.receiver_id : m.sender_id;
                  const current = convsMap.get(friendId);
                  const mDate = new Date(m.created_at).getTime();
                  if (!current || mDate > new Date(current.created_at).getTime()) {
                      convsMap.set(friendId, m);
                  }
              }

              const conversations = await Promise.all(Array.from(convsMap.entries()).map(async ([friendId, lastMessage]) => {
                  const friendDoc = await getUserById(env.DB, friendId);
                  const isRead = lastMessage.sender_id === myId || lastMessage.is_read;
                  return {
                      friend: friendDoc ? { id: friendId, display_name: friendDoc.display_name, avatar: friendDoc.avatar } : { id: friendId, display_name: 'Unknown User' },
                      lastMessage,
                      isRead
                  };
              }));

              conversations.sort((a, b) => new Date(b.lastMessage.created_at).getTime() - new Date(a.lastMessage.created_at).getTime());
              return json({ success: true, data: conversations });
          }
          
          if (url.pathname === "/api/chat/send" && request.method === "POST") {
              const body = await readJson(request) as any;
              if (!body.friendId || !body.message) return json({ success: false, message: "Missing fields" }, { status: 400 });
              
              const newMsg = await createDirectMessage(env.DB, {
                  sender_id: myId,
                  receiver_id: body.friendId,
                  content: body.message,
                  is_read: false,
                  created_at: new Date().toISOString()
              });
              return json({ success: true, data: newMsg });
          }
          
          if (url.pathname === "/api/chat/read" && request.method === "POST") {
              const body = await readJson(request) as any;
              const friendId = body.friendId;
              await markMessagesRead(env.DB, myId, friendId);
              return json({ success: true });
          }

          const chatMatch = url.pathname.match(/^\/api\/chat\/([a-zA-Z0-9_-]+)$/);
          if (chatMatch && request.method === "GET") {
              const friendId = chatMatch[1];
              const allMsgs = await listDirectMessagesForUser(env.DB, myId);
              const chatHistory = allMsgs.filter((m: any) => (m.sender_id === myId && m.receiver_id === friendId) || (m.sender_id === friendId && m.receiver_id === myId));
              chatHistory.sort((a: any, b: any) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
              
              return json({ success: true, data: chatHistory });
          }
        }

        // Notifications
        if (url.pathname.startsWith("/api/notifications")) {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            const myId = auth.userId;

            if (url.pathname === "/api/notifications" && request.method === "GET") {
                const limitStr = url.searchParams.get("limit") || "50";
                const notifications = await listNotificationsByUser(env.DB, myId, parseInt(limitStr, 10));
                return json({ success: true, data: notifications });
            }

            if (url.pathname === "/api/notifications/unread-count" && request.method === "GET") {
                const notifications = await listNotificationsByUser(env.DB, myId, 1000);
                const unreadCount = notifications.filter((n: any) => !n.is_read).length;
                return json({ success: true, data: { unread: unreadCount } });
            }

            if (url.pathname === "/api/notifications/read" && request.method === "POST") {
                const body = await readJson(request) as any;
                if (body.id) {
                    await markNotificationRead(env.DB, body.id);
                } else {
                    await markAllNotificationsRead(env.DB, myId);
                }
                return json({ success: true });
            }
        }

        // /api/community/threads (GET)
        if (url.pathname === "/api/community/threads" && request.method === "GET") {
          const category = url.searchParams.get("category");
          const search = url.searchParams.get("search");
          const limitStr = url.searchParams.get("limit") || "10";
          const limit = parseInt(limitStr, 10);
          
          let query: any = { 
            from: [{ collectionId: "threads" }],
            orderBy: [{ field: { fieldPath: "created_at" }, direction: "DESCENDING" }],
            limit: { value: limit } // FirestoreREST limit expects integer or object? The struct is usually { value: limit } for Protobuf Int32Value. 
            // Wait, firestore REST API `limit` is just an integer in the query object!
          };
          query.limit = limit;

          const filters: any[] = [];
          if (category && category !== "all" && category !== "undefined" && category !== "null") {
            filters.push({ fieldFilter: { field: { fieldPath: "category" }, op: "EQUAL", value: { stringValue: category } } });
          }
          if (filters.length === 1) {
            query.where = filters[0];
          } else if (filters.length > 1) {
            query.where = { compositeFilter: { op: "AND", filters } };
          }

          let allThreads = await listThreads(env.DB, 200);
          if (category && category !== "all" && category !== "undefined" && category !== "null") {
            allThreads = allThreads.filter((t: any) => t.category === category);
          }
          
          // Client-side search filtering
          if (search && search !== "undefined") {
             const searchLower = search.toLowerCase();
             allThreads = allThreads.filter((t: any) => {
               if (t.title && t.title.toLowerCase().includes(searchLower)) return true;
               if (t.tags && Array.isArray(t.tags) && t.tags.some((tag: string) => tag.toLowerCase().includes(searchLower))) return true;
               return false;
             });
          }

          // Fetch authors for threads
          const userIds = [...new Set(allThreads.map((t: any) => t.user_id).filter(Boolean))];
          const usersMap = new Map();
          for (let i = 0; i < userIds.length; i += 30) {
            const chunk = userIds.slice(i, i + 30);
            const users = await Promise.all(chunk.map(id => getUserById(env.DB, String(id))));
            for (const u of users) {
              if (u && u.id) usersMap.set(String(u.id), u);
            }
          }

          allThreads = allThreads.map((t: any) => {
            const u = usersMap.get(String(t.user_id));
            if (u) {
              const authorIsPremium = isPremiumUser(u);
              t.User = {
                id: u.id,
                display_name: u.display_name || "Unknown User",
                avatar: u.avatar || null,
                plan_type: authorIsPremium ? "premium" : "free",
                premium_expiry: authorIsPremium ? (u.premium_expiry || null) : null
              };
            } else {
              t.User = { id: t.user_id, display_name: "Unknown User" };
            }
            if (!t.stats) {
              t.stats = { views: t.views || 0, likes: t.likes || 0, comments_count: 0 };
            }
            return t;
          });

          let nextCursor = null;
          if (allThreads.length > 0) {
             nextCursor = allThreads[allThreads.length - 1].id;
          }

          return json({ success: true, threads: allThreads, nextCursor });
        }

        // /api/community/threads (POST)
        if (url.pathname === "/api/community/threads" && request.method === "POST") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;

          const body: any = await readJson(request);
          if (!body || !body.title) {
            return json({ success: false, error: "Title is required" }, { status: 400 });
          }

          const threadData = {
            user_id: auth.userId,
            title: body.title,
            content: body.content || "",
            category: body.category || "general",
            background_style: body.background_style || null,
            tags: body.tags || [],
            image_url: body.image_url || body.image_base64 || null,
            likes: 0,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            deleted_at: null,
          };

          const created = await createThread(env.DB, threadData);
          return json({ success: true, data: created }, { status: 201 });
        }

        // /api/exams/:id
        const examIdMatch = url.pathname.match(/^\/api\/exams\/([a-zA-Z0-9_-]+)$/);
        if (examIdMatch && request.method === "GET") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;

          const result = await getExamResultById(env.DB, examIdMatch[1]);
          if (!result) return json({ success: false, message: "Result not found" }, { status: 404 });

          return json({ success: true, data: result });
        }

        // /api/community/threads/:id (GET)
        const threadIdMatch = url.pathname.match(/^\/api\/community\/threads\/([a-zA-Z0-9_-]+)$/);
        if (threadIdMatch && request.method === "GET") {
          const threadDoc = await getThreadById(env.DB, threadIdMatch[1]);
          if (!threadDoc) return notFound();
          
          if (!threadDoc.stats) threadDoc.stats = { views: threadDoc.views || 0, likes: threadDoc.likes || 0, comments_count: 0 };
          
          const u = await getUserById(env.DB, String(threadDoc.user_id));
          if (u) {
            const authorIsPremium = isPremiumUser(u);
            threadDoc.User = {
              id: u.id,
              display_name: u.display_name || "Unknown User",
              avatar: u.avatar || null,
              plan_type: authorIsPremium ? "premium" : "free",
              premium_expiry: authorIsPremium ? (u.premium_expiry || null) : null
            };
          }
          
          return json(threadDoc); // Note: frontend expects raw thread data here
        }

        // /api/community/threads/user/:userId (GET)
        const userThreadsMatch = url.pathname.match(/^\/api\/community\/threads\/user\/([a-zA-Z0-9_-]+)$/);
        if (userThreadsMatch && request.method === "GET") {
          const userId = userThreadsMatch[1];
          const threads = await listThreadsByUser(env.DB, userId);
          threads.sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
          return json({ success: true, data: threads });
        }

        // /api/community/threads/:id (DELETE)
        if (threadIdMatch && request.method === "DELETE") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          
          const threadDoc = await getThreadById(env.DB, threadIdMatch[1]);
          if (!threadDoc) return notFound();
          
          if (threadDoc.user_id !== auth.userId) {
              return json({ success: false, message: "Unauthorized" }, { status: 403 });
          }
          
          await deleteThread(env.DB, threadIdMatch[1]);
          return json({ success: true });
        }

        // /api/community/comments/:threadId (GET)
        const commentsMatch = url.pathname.match(/^\/api\/community\/comments\/([a-zA-Z0-9_-]+)$/);
        if (commentsMatch && request.method === "GET") {
          const threadId = commentsMatch[1];
          // Fetch comments
          let comments = await listCommentsByThread(env.DB, threadId);
          
          // Fetch users for comments
          const userIds = [...new Set(comments.map((c: any) => c.user_id).filter(Boolean))];
          const usersMap = new Map();
          for (let i = 0; i < userIds.length; i += 30) {
            const chunk = userIds.slice(i, i + 30);
            const users = await Promise.all(chunk.map(id => getUserById(env.DB, String(id))));
            for (const u of users) {
              if (u && u.id) usersMap.set(String(u.id), u);
            }
          }
          
          comments = comments.map((c: any) => {
            const u = usersMap.get(String(c.user_id));
            if (u) {
              const authorIsPremium = isPremiumUser(u);
              c.User = {
                id: u.id,
                display_name: u.display_name || "Unknown User",
                avatar: u.avatar || null,
                plan_type: authorIsPremium ? "premium" : "free",
                premium_expiry: authorIsPremium ? (u.premium_expiry || null) : null
              };
            } else {
              c.User = { id: c.user_id, display_name: "Unknown User" };
            }
            c.likes = c.likes || 0;
            return c;
          });
          
          return json(comments); // Raw array
        }

        // /api/community/comments (POST)
        if (url.pathname === "/api/community/comments" && request.method === "POST") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          
          const body = (await request.json()) as any;
          const commentData = {
             thread_id: body.thread_id,
             content: body.content,
             parent_id: body.parent_id || null,
             user_id: auth.userId,
             likes: 0,
             created_at: new Date().toISOString(),
             updated_at: new Date().toISOString()
          };
          
          const created = await createComment(env.DB, commentData);
          
          return json({ success: true, data: created });
        }
        
        // /api/community/comments/:id/like (POST)
        const commentLikeMatch = url.pathname.match(/^\/api\/community\/comments\/([a-zA-Z0-9_-]+)\/like$/);
        if (commentLikeMatch && request.method === "POST") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          
          const commentId = commentLikeMatch[1];
          const comment = await getCommentById(env.DB, commentId);
          if (!comment) return notFound();
          
          const currentLikes = comment.likes || 0;
          await updateComment(env.DB, commentId, { likes: currentLikes + 1 });
          
          return json({ success: true, likes: currentLikes + 1 });
        }

        // /api/arcade
        if (url.pathname === "/api/arcade" && request.method === "GET") {
          const mode = url.searchParams.get("mode") || undefined;
          const games = await getArcadeGames(env.DB, mode);
          return json({ success: true, data: games });
        }

        // /api/arcade/rooms (Unified Live Lobby: list, create, join, bots, start, heartbeat, finish/delete)
        if (url.pathname === "/api/arcade/rooms" && request.method === "GET") {
          try {
            const playingCutoff = new Date(Date.now() - 75 * 1000).toISOString();
            const waitingCutoff = new Date(Date.now() - 10 * 60 * 1000).toISOString();
            await env.DB.prepare(
              "DELETE FROM arcade_rooms WHERE (status = 'playing' AND updated_at < ?) OR (status = 'waiting' AND updated_at < ?)"
            ).bind(playingCutoff, waitingCutoff).run();
            const { results } = await env.DB.prepare(
              "SELECT * FROM arcade_rooms ORDER BY CASE status WHEN 'waiting' THEN 0 ELSE 1 END, created_at DESC LIMIT 30"
            ).all();
            const rooms = (results || []).map((r: any) => ({
              ...r,
              players: (() => { try { return JSON.parse(r.players_json || "[]"); } catch { return []; } })(),
            }));
            return json({ success: true, data: rooms });
          } catch (e: any) {
            return json({ success: true, data: [] });
          }
        }

        if (url.pathname === "/api/arcade/rooms" && request.method === "POST") {
          const body = (await readJson(request)) as any;
          if (!body || !body.game_type || !body.map_id) {
            return json({ success: false, message: "Invalid room parameters" }, { status: 400 });
          }
          const id = globalThis.crypto.randomUUID().slice(0, 8).toUpperCase();
          const now = new Date().toISOString();
          const hostId = String(body.host_id || globalThis.crypto.randomUUID());
          const hostName = String(body.host_name || "ผู้เล่น").slice(0, 24);
          const maxPlayers = Math.max(2, Math.min(4, Number(body.max_players) || 4));
          const botCount = Math.max(0, Math.min(maxPlayers - 1, Number(body.bot_count) || 0));
          const botNames = ["MILO", "LUNA", "BRUNO"];
          const players: any[] = [{ id: hostId, name: hostName, is_bot: false, is_host: true }];
          for (let i = 0; i < botCount; i++) {
            players.push({ id: `bot-${i + 1}`, name: botNames[i % botNames.length], is_bot: true, is_host: false });
          }
          await env.DB.prepare(
            "INSERT INTO arcade_rooms (id, game_type, game_title, map_id, map_label, host_id, host_name, status, max_players, players_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'waiting', ?, ?, ?, ?)"
          ).bind(
            id,
            String(body.game_type),
            String(body.game_title || body.game_type),
            String(body.map_id),
            String(body.map_label || body.map_id),
            hostId,
            hostName,
            maxPlayers,
            JSON.stringify(players),
            now,
            now
          ).run();
          return json({
            success: true,
            data: {
              id,
              game_type: String(body.game_type),
              game_title: String(body.game_title || body.game_type),
              map_id: String(body.map_id),
              map_label: String(body.map_label || body.map_id),
              host_id: hostId,
              host_name: hostName,
              status: "waiting",
              max_players: maxPlayers,
              players,
              created_at: now,
              updated_at: now,
            },
          });
        }

        const roomActionMatch = url.pathname.match(/^\/api\/arcade\/rooms\/([a-zA-Z0-9_-]+)(?:\/(join|bots|start|finish))?$/);
        if (roomActionMatch) {
          const roomId = roomActionMatch[1];
          const action = roomActionMatch[2] || "";
          const row = await env.DB.prepare("SELECT * FROM arcade_rooms WHERE id = ?").bind(roomId).first<any>();

          if (request.method === "DELETE" || (request.method === "POST" && action === "finish")) {
            await env.DB.prepare("DELETE FROM arcade_rooms WHERE id = ?").bind(roomId).run();
            return json({ success: true, deleted: true });
          }
          if (!row) {
            return json({ success: false, message: "Room not found" }, { status: 404 });
          }
          let players: any[] = [];
          try { players = JSON.parse(row.players_json || "[]"); } catch { players = []; }
          const now = new Date().toISOString();

          if (request.method === "GET" && action === "") {
            return json({ success: true, data: { ...row, players } });
          }
          if (request.method === "POST" && action === "join") {
            if (row.status !== "waiting") {
              return json({ success: false, message: "เกมเริ่มไปแล้ว" }, { status: 409 });
            }
            const body = (await readJson(request)) as any;
            const pid = String(body?.player_id || globalThis.crypto.randomUUID());
            const pname = String(body?.player_name || "ผู้เล่น").slice(0, 24);
            if (!players.some((p: any) => p.id === pid)) {
              if (players.length >= Number(row.max_players || 4)) {
                const botIdx = players.findIndex((p: any) => p.is_bot);
                if (botIdx >= 0) players.splice(botIdx, 1);
                else return json({ success: false, message: "ห้องเต็มแล้ว" }, { status: 409 });
              }
              players.push({ id: pid, name: pname, is_bot: false, is_host: false });
              await env.DB.prepare("UPDATE arcade_rooms SET players_json = ?, updated_at = ? WHERE id = ?")
                .bind(JSON.stringify(players), now, roomId).run();
            }
            return json({ success: true, data: { ...row, players, updated_at: now } });
          }
          if (request.method === "POST" && action === "bots") {
            const body = (await readJson(request)) as any;
            const botNames = ["MILO", "LUNA", "BRUNO"];
            if (body?.op === "remove") {
              const idx = players.map((p: any) => p.is_bot).lastIndexOf(true);
              if (idx >= 0) players.splice(idx, 1);
            } else if (players.length < Number(row.max_players || 4)) {
              const botNum = players.filter((p: any) => p.is_bot).length;
              players.push({ id: `bot-${Date.now()}-${botNum}`, name: botNames[botNum % botNames.length], is_bot: true, is_host: false });
            }
            await env.DB.prepare("UPDATE arcade_rooms SET players_json = ?, updated_at = ? WHERE id = ?")
              .bind(JSON.stringify(players), now, roomId).run();
            return json({ success: true, data: { ...row, players, updated_at: now } });
          }
          if (request.method === "POST" && action === "start") {
            await env.DB.prepare("UPDATE arcade_rooms SET status = 'playing', updated_at = ? WHERE id = ?")
              .bind(now, roomId).run();
            return json({ success: true, data: { ...row, status: "playing", players, updated_at: now } });
          }
          if (request.method === "POST" && action === "heartbeat") {
            await env.DB.prepare("UPDATE arcade_rooms SET updated_at = ? WHERE id = ?")
              .bind(now, roomId).run();
            return json({ success: true, updated_at: now });
          }
        }

        // /api/arcade/series-questions (GET) - fetch parsed number series questions from D1
        if (url.pathname === "/api/arcade/series-questions" && request.method === "GET") {
          const limit = Math.max(1, Math.min(50, Number(url.searchParams.get("limit")) || 10));
          const { results } = await env.DB.prepare(
            `SELECT id, question_text, choices, correct_answer, explanation
             FROM questions
             WHERE catalogs LIKE '%อนุกรม%'
             ORDER BY RANDOM()
             LIMIT 160`
          ).all();

          const parseNumOrFraction = (raw: string): { value: number; isFraction: boolean; num?: number; den?: number } | null => {
            const cleaned = String(raw || "").trim().replace(/,/g, "");
            const fracMatch = cleaned.match(/^(-?\d+)\s*\/\s*(-?\d+)$/);
            if (fracMatch) {
              const num = Number(fracMatch[1]);
              const den = Number(fracMatch[2]);
              if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return null;
              return { value: num / den, isFraction: true, num, den };
            }
            if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) return null;
            const n = Number(cleaned);
            return Number.isFinite(n) ? { value: n, isFraction: false } : null;
          };

          const parsed: any[] = [];
          for (const row of (results || []) as any[]) {
            const qText = String(row.question_text || "").trim();
            if (!qText || /[\u0E00-\u0E7F]/.test(qText)) continue; // skip Thai word problems
            const rawTokens = qText
              .replace(/\.\.\.|…|\?/g, "")
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean);
            if (rawTokens.length < 4 || rawTokens.length > 10) continue;

            const nums: number[] = [];
            const fractions: { num: number; den: number }[] = [];
            let hasFraction = false;
            let validSeq = true;
            for (const tok of rawTokens) {
              const p = parseNumOrFraction(tok);
              if (!p) { validSeq = false; break; }
              nums.push(p.value);
              if (p.isFraction) {
                hasFraction = true;
                fractions.push({ num: p.num!, den: p.den! });
              }
            }
            if (!validSeq) continue;

            let choices: string[] = [];
            try {
              const c = JSON.parse(row.choices || "[]");
              if (Array.isArray(c)) choices = c.map((x: any) => String(x).trim());
            } catch {}
            if (choices.length < 2) continue;

            const ansIdx = Number(row.correct_answer) - 1;
            const correctRaw = Number.isInteger(ansIdx) && ansIdx >= 0 && ansIdx < choices.length
              ? choices[ansIdx]
              : String(row.correct_answer || "");
            const ansParsed = parseNumOrFraction(correctRaw);
            if (!ansParsed) continue;

            const isFractionSeries = hasFraction && fractions.length === nums.length && ansParsed.isFraction;
            if (hasFraction && !isFractionSeries) continue;

            parsed.push({
              id: row.id,
              isFraction: isFractionSeries,
              sequence: nums,
              fractions: isFractionSeries ? fractions : undefined,
              displaySequence: rawTokens,
              answer: ansParsed.value,
              answerFraction: isFractionSeries ? { num: ansParsed.num!, den: ansParsed.den! } : undefined,
              displayAnswer: correctRaw,
              choices,
              explanation: String(row.explanation || "").trim(),
            });
            if (parsed.length >= limit) break;
          }

          return json({ success: true, data: parsed, count: parsed.length });
        }

        // /api/arcade/score (POST)
        if (url.pathname === "/api/arcade/score" && request.method === "POST") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;

          const body = await readJson(request) as any;
          if (!body || !body.game_id || typeof body.score !== "number") {
            return json({ success: false, message: "Invalid parameters" }, { status: 400 });
          }

          const existingScore = await env.DB.prepare("SELECT score FROM arcade_scores WHERE user_id = ? AND game_id = ?")
            .bind(auth.userId, body.game_id).first<{ score: number }>();
          
          if (!existingScore) {
             const newId = globalThis.crypto.randomUUID();
             await env.DB.prepare("INSERT INTO arcade_scores (id, user_id, game_id, score, created_at) VALUES (?, ?, ?, ?, ?)")
                .bind(newId, auth.userId, body.game_id, body.score, new Date().toISOString())
                .run();
          } else if (body.score > existingScore.score) {
             await env.DB.prepare("UPDATE arcade_scores SET score = ?, created_at = ? WHERE user_id = ? AND game_id = ?")
                .bind(body.score, new Date().toISOString(), auth.userId, body.game_id)
                .run();
          }
          return json({ success: true, message: "Score saved" });
        }

        // /api/arcade/:game_id/leaderboard (GET)
        const leaderboardMatch = url.pathname.match(/^\/api\/arcade\/([a-zA-Z0-9_-]+)\/leaderboard$/);
        if (leaderboardMatch && request.method === "GET") {
          const gameId = leaderboardMatch[1];
          const { results } = await env.DB.prepare(`
             SELECT s.score, s.created_at, u.display_name, u.avatar 
             FROM arcade_scores s 
             JOIN users u ON s.user_id = u.id 
             WHERE s.game_id = ? 
             ORDER BY s.score DESC 
             LIMIT 10
          `).bind(gameId).all();
          return json({ success: true, data: results });
        }

        // /api/news
        if (url.pathname === "/api/news" && request.method === "GET") {
          try {
            const agency = url.searchParams.get("agency");
            const search = url.searchParams.get("search");
            const { results } = await env.DB.prepare("SELECT * FROM news ORDER BY created_at DESC LIMIT 100").all();
            const news = results.map((r: any) => {
              const metadata = r.metadata ? JSON.parse(r.metadata) : {};
              return {
                ...r,
                metadata,
                image_url: r.image_url || metadata?.image_url || null,
                summary: metadata?.summary || null,
                is_featured: !!metadata?.is_featured,
                recruitment_type: metadata?.recruitment_type || null,
                published_date: metadata?.published_date || null,
                views: metadata?.views || 0,
              };
            });
            const category = url.searchParams.get("category");
            let filteredNews = news.filter((n: any) => n.status !== 'expired');
            if (category && category !== 'undefined') {
                if (category === '!งานราชการ') {
                    filteredNews = filteredNews.filter((n: any) => n.category !== 'งานราชการ');
                } else {
                    filteredNews = filteredNews.filter((n: any) => n.category === category);
                }
            }
            const ministry = url.searchParams.get('ministry');
            if (ministry && ministry !== 'undefined') {
                filteredNews = filteredNews.filter((n: any) => ((n.metadata && n.metadata.ministry) || "ไม่ระบุกระทรวง") === ministry);
            }
            if (agency && agency !== 'undefined') {
                filteredNews = filteredNews.filter((n: any) => ((n.metadata && n.metadata.department) || n.agency || "ไม่ระบุกรม") === agency);
            }
            if (search && search !== 'undefined') {
                const sLower = search.toLowerCase();
                filteredNews = filteredNews.filter((n: any) => n.title?.toLowerCase().includes(sLower) || n.summary?.toLowerCase().includes(sLower));
            }
            filteredNews.sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
            return json({ success: true, data: filteredNews });
          } catch(e) {
            return json({ success: true, data: [] });
          }
        }

        if (url.pathname === "/api/news" && request.method === "POST") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            const body = await readJson(request) as any;
            if (!body) return json({ success: false, message: "invalid_body" }, { status: 400 });
            body.created_at = new Date().toISOString();
            body.updated_at = new Date().toISOString();
            body.views = 0;
            
            const created = await createNews(env.DB, body);
            return json({ success: true, data: created });
        }

        // /api/news/agency-stats
        if (url.pathname === "/api/news/agency-stats" && request.method === "GET") {
            try {
                const typeFilter = url.searchParams.get("type");
                const { results } = await env.DB.prepare("SELECT * FROM news ORDER BY created_at DESC LIMIT 100").all();
                const news = results.map((r: any) => {
                    const metadata = r.metadata ? JSON.parse(r.metadata) : {};
                    return {
                      ...r,
                      metadata,
                      recruitment_type: metadata?.recruitment_type || null,
                      published_date: metadata?.published_date || null,
                    };
                });
                const govNews = news.filter((n: any) => n.category === "งานราชการ" && n.status !== "expired");
                const statsMap: any = {};
                
                let countCivil = 0;
                let countEmployee = 0;
                let countOther = 0;
                
                govNews.forEach((job: any) => {
                    const ministry = (job.metadata && job.metadata.ministry) || "ไม่ระบุกระทรวง";
                    const department = (job.metadata && job.metadata.department) || job.agency || "ไม่ระบุกรม";
                    
                    let jobCount = (job.metadata && job.metadata.vacancy_count) ? parseInt(job.metadata.vacancy_count) : 1;
                    if (isNaN(jobCount)) jobCount = 1;
                    const pType = (job.metadata && job.metadata.position_type) || job.recruitment_type || "";
                    const isCivil = pType.includes("ข้าราชการ");
                    const isEmployee = pType.includes("พนักงานราชการ");
                    const isOther = !isCivil && !isEmployee;

                    if (isCivil) countCivil += jobCount;
                    else if (isEmployee) countEmployee += jobCount;
                    else countOther += jobCount;

                    if (typeFilter === 'civil' && !isCivil) return;
                    if (typeFilter === 'employee' && !isEmployee) return;
                    if (typeFilter === 'other' && !isOther) return;
                    
                    if (!statsMap[ministry]) {
                        statsMap[ministry] = { ministry, departments: {} };
                    }
                    
                    const jobDate = job.published_date || job.created_at || new Date().toISOString();
                    
                    if (!statsMap[ministry].departments[department]) {
                        statsMap[ministry].departments[department] = { department, count: 0, logo: (job.metadata && job.metadata.agency_logo) || null, lastUpdated: jobDate };
                    } else {
                        const currDate = statsMap[ministry].departments[department].lastUpdated;
                        if (new Date(jobDate) > new Date(currDate)) {
                            statsMap[ministry].departments[department].lastUpdated = jobDate;
                        }
                    }
                    statsMap[ministry].departments[department].count += jobCount;
                });
                
                const formattedStats = Object.values(statsMap).map((m: any) => {
                    const depts = Object.values(m.departments) as any[];
                    const latestDate = depts.reduce((latest, d) => {
                        return (!latest || new Date(d.lastUpdated) > new Date(latest)) ? d.lastUpdated : latest;
                    }, null);
                    return {
                        ministry: m.ministry,
                        logo: depts.find((d: any) => d.logo)?.logo || null,
                        totalCount: depts.reduce((sum: any, d: any) => sum + d.count, 0),
                        lastUpdated: latestDate,
                        departments: depts.sort((a: any, b: any) => b.count - a.count)
                    };
                }).sort((a: any, b: any) => new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime());
                
                return json({ 
                    success: true, 
                    data: formattedStats,
                    jobTypes: { civil: countCivil, employee: countEmployee, other: countOther }
                });
            } catch (e) {
                return json({ success: false, data: [] });
            }
        }

        const ocscJobMatch = url.pathname.match(/^\/api\/news\/ocsc-job\/(\d+)$/);
        if (ocscJobMatch && request.method === "GET") {
            try {
                const id = ocscJobMatch[1];
                const response = await fetch(`https://jobapp.ocsc.go.th/jobapi/portal/jobs/${id}`);
                if (!response.ok) {
                    return json({ success: false, message: "failed_to_fetch_ocsc" }, { status: response.status });
                }
                const data = await response.json();
                return json({ success: true, data });
            } catch (e) {
                return json({ success: false, message: "error" }, { status: 500 });
            }
        }

        const newsIdMatch = url.pathname.match(/^\/api\/news\/([a-zA-Z0-9_-]+)$/);
        const isReservedNewsPath = newsIdMatch ? ["hero-top5", "agency-stats", "popular-keywords", "sources", "scrape"].includes(newsIdMatch[1]) : false;
        if (newsIdMatch && !isReservedNewsPath && request.method === "GET") {
            try {
                const id = newsIdMatch[1];
                const doc = await getNewsById(env.DB, id);
                if (!doc) return json({ success: false, message: "not_found" }, { status: 404 });
                return json({ success: true, data: doc });
            } catch (e) {
                return json({ success: false, message: "error" }, { status: 500 });
            }
        }

        if (newsIdMatch && request.method === "PUT") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            const id = newsIdMatch[1];
            const body = await readJson(request) as any;
            body.updated_at = new Date().toISOString();
            const updated = await updateNews(env.DB, id, body);
            if (!updated) return json({ success: false, message: "not_found" }, { status: 404 });
            return json({ success: true, data: updated });
        }

        if (newsIdMatch && request.method === "DELETE") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            const id = newsIdMatch[1];
            await deleteNews(env.DB, id);
            return json({ success: true, message: "Deleted" });
        }

        const newsFeatureMatch = url.pathname.match(/^\/api\/news\/([a-zA-Z0-9_-]+)\/feature$/);
        if (newsFeatureMatch && request.method === "PUT") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            const id = newsFeatureMatch[1];
            const updated = await toggleNewsFeatured(env.DB, id);
            if (!updated) return json({ success: false, message: "Not found" }, { status: 404 });
            return json({ success: true, data: updated });
        }

        if (url.pathname === "/api/news/scrape" && request.method === "POST") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            const body = await readJson(request) as any;
            const targetUrl = body?.url || "";
            
            let scrapeData: any = {
                title: "ข้อมูลดึงอัตโนมัติ",
                summary: "ดึงเนื้อหาจาก " + targetUrl,
                agency: "อ้างอิงจาก URL",
                external_link: targetUrl,
                metadata: {
                    announcement_url: targetUrl
                }
            };
            
            const ocscNewsMatch = targetUrl.match(/job\.ocsc\.go\.th\/portal\/news\/(\d+)/);
            if (ocscNewsMatch) {
                try {
                    const id = ocscNewsMatch[1];
                    const response = await fetch(`https://jobapp.ocsc.go.th/jobapi/portal/pressreleases/${id}`);
                    if (response.ok) {
                        const data = await response.json() as any;
                        if (data.headline) scrapeData.title = data.headline;
                        if (data.text1 || data.text2) {
                             const rawHtml = (data.text1 || "") + "\n" + (data.text2 || "");
                             scrapeData.summary = rawHtml
                                 .replace(/<br\s*[\/]?>/gi, '\n')
                                 .replace(/<\/p>/gi, '\n\n')
                                 .replace(/<\/h[1-6]>/gi, '\n\n')
                                 .replace(/<\/li>/gi, '\n')
                                 .replace(/<li>/gi, '- ')
                                 .replace(/<[^>]+>/g, '')
                                 .replace(/\n\s*\n/g, '\n\n')
                                 .trim();
                        }
                        scrapeData.agency = "สำนักงาน ก.พ.";
                        
                        if (data.image1) {
                             scrapeData.image_url = data.image1.startsWith("http") ? data.image1 : `https://job.ocsc.go.th/upload2/${data.image1}`;
                        } else if (data.banner) {
                             scrapeData.image_url = data.banner.startsWith("http") ? data.banner : `https://job.ocsc.go.th/upload2/${data.banner}`;
                        }
                    }
                } catch (e) {
                    // Ignore errors, return default
                }
            }

            return json({ success: true, data: scrapeData });
        }


        // /api/news/agency-stats (duplicate route, updated)
        if (url.pathname === "/api/news/agency-stats" && request.method === "GET") {
          try {
            const { results } = await env.DB.prepare("SELECT * FROM news ORDER BY created_at DESC LIMIT 50").all();
            const news = results.map((r: any) => ({ ...r, metadata: r.metadata ? JSON.parse(r.metadata) : null }));
            const agencies = new Map();
            news.forEach((item: any) => {
              const agency = item.agency || (item.metadata && item.metadata.organization);
              if (agency) {
                  agencies.set(agency, (agencies.get(agency) || 0) + 1);
              }
            });
            const stats = Array.from(agencies.entries()).map(([name, count]) => ({ name, job_count: count }));
            return json({ success: true, data: stats });
          } catch(e) {
            return json({ success: true, data: [] });
          }
        }

        // /api/news/hero-top5 (Automated non-expired Top 5 agencies + paired hero portraits)
        if (url.pathname === "/api/news/hero-top5" && request.method === "GET") {
            try {
                await ensureHeroPortraitsTable(env.DB);
                const now = new Date();
                const { results } = await env.DB.prepare(
                    "SELECT * FROM news WHERE category = ? AND (status IS NULL OR status != ?) ORDER BY created_at DESC LIMIT 200"
                ).bind("งานราชการ", "expired").all();

                const deptMap = new Map<string, any>();
                for (const r of (results || []) as any[]) {
                    const endDate = parseThaiDeadline(r.application_end || "");
                    if (endDate && endDate < now) continue;

                    const metadata = r.metadata ? JSON.parse(r.metadata) : {};
                    const ministry = metadata.ministry || "ส่วนราชการ";
                    const department = metadata.department || r.agency || "ไม่ระบุกรม";
                    let jobCount = metadata.vacancy_count ? parseInt(metadata.vacancy_count, 10) : 1;
                    if (isNaN(jobCount) || jobCount <= 0) jobCount = 1;
                    const jobDate = metadata.published_date || r.created_at || new Date().toISOString();
                    const positionType = metadata.position_type || r.recruitment_type || "";

                    const key = `${ministry}::${department}`;
                    const existing = deptMap.get(key);
                    if (!existing) {
                        deptMap.set(key, {
                            department,
                            ministry,
                            count: jobCount,
                            lastUpdated: jobDate,
                            positionType,
                            applicationEnd: r.application_end || null,
                        });
                    } else {
                        existing.count += jobCount;
                        if (new Date(jobDate).getTime() > new Date(existing.lastUpdated).getTime()) {
                            existing.lastUpdated = jobDate;
                            if (positionType) existing.positionType = positionType;
                            if (r.application_end) existing.applicationEnd = r.application_end;
                        }
                    }
                }

                await ensureLandingHeroCardsTable(env.DB);
                const { results: customJobCards } = await env.DB.prepare(
                    `SELECT c.*, n.agency AS news_agency, n.metadata AS news_metadata
                     FROM landing_hero_cards c
                     LEFT JOIN news n ON c.news_id = n.id
                     WHERE c.section = 'jobs'
                     ORDER BY c.is_pinned DESC, c.sort_order ASC, datetime(c.created_at) DESC`
                ).all();

                const customByDept = new Map<string, any>();
                for (const card of (customJobCards || []) as any[]) {
                    let meta: any = {};
                    if (typeof card.news_metadata === "string") {
                        try { meta = JSON.parse(card.news_metadata); } catch {}
                    }
                    const dept = meta?.department || card.news_agency || "";
                    if (dept && !customByDept.has(dept)) {
                        customByDept.set(dept, card);
                    }
                }

                const allDepts = Array.from(deptMap.values());
                // Promote pinned agencies first (even if outside automatic top 5), then sort remaining by vacancy count
                allDepts.sort((a, b) => {
                    const pinA = Number(customByDept.get(a.department)?.is_pinned) === 1 ? 1 : 0;
                    const pinB = Number(customByDept.get(b.department)?.is_pinned) === 1 ? 1 : 0;
                    if (pinB !== pinA) return pinB - pinA;
                    if (b.count !== a.count) return b.count - a.count;
                    return new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime();
                });
                const top5 = allDepts.slice(0, 5);

                const { results: portraitRows } = await env.DB.prepare(
                    "SELECT * FROM hero_portraits WHERE is_active = 1 AND (asset_type IS NULL OR asset_type != 'background') ORDER BY sort_order ASC, created_at ASC"
                ).all();
                const portraits = (portraitRows || []) as any[];
                const usedIds = new Set<string>();

                const paired = top5.map((ag, idx) => {
                    const custom = customByDept.get(ag.department);
                    if (custom) {
                        return {
                            ...ag,
                            portrait_url: custom.portrait_url || null,
                            portrait_id: null,
                            bg_image_url: custom.bg_image_url || "",
                            is_pinned: Number(custom.is_pinned) === 1,
                            hero_card_id: custom.id,
                        };
                    }
                    const text = `${ag.ministry} ${ag.department} ${ag.positionType}`;
                    let match = portraits.find(
                        (p) => !usedIds.has(p.id) && p.ministry_tag && new RegExp(p.ministry_tag, "i").test(text)
                    );
                    if (!match) {
                        match = portraits.find((p) => !usedIds.has(p.id)) || portraits[idx % Math.max(portraits.length, 1)];
                    }
                    if (match?.id) usedIds.add(match.id);
                    return {
                        ...ag,
                        portrait_url: match?.image_url || null,
                        portrait_id: match?.id || null,
                        bg_image_url: "",
                        is_pinned: false,
                        hero_card_id: null,
                    };
                });

                return json({ success: true, data: paired, portraits });
            } catch (e) {
                return json({ success: false, data: [], portraits: [], message: String(e) }, { status: 500 });
            }
        }

        // Admin Hero Portraits AI Prompt Generator (unique pose, Thai female officer, hourglass figure, pure white bg)
        if (url.pathname === "/api/admin/hero-portraits/prompt" && request.method === "POST") {
            const auth = await requireAdmin(request, env);
            if ("error" in auth) return auth.error;
            const body = await readJson(request);
            const label = String(body?.label || "").trim();
            const ministryTag = String(body?.ministry_tag || "").trim();
            const hint = String(body?.hint || "").trim();

            const poses = [
                "walking forward confidently in mid-stride while holding a neat official document folder",
                "sitting gracefully on a sleek modern minimalist studio stool, legs crossed neatly, holding a laptop on her lap with a warm confident smile",
                "leaning casually and stylishly against a clean minimalist white podium with a stack of hardcover law books and a tablet",
                "sitting poised on a contemporary white office chair, reviewing an open notebook with a pen and smiling toward the camera",
                "standing in a slight three-quarter turn with one hand resting lightly on her hip and holding a leather briefcase",
                "holding a ceramic coffee mug in one hand and a sleek tablet in the other, relaxed cheerful studio pose",
                "standing gracefully with one hand gesturing lightly toward the side as if presenting, beside a neat rolling briefcase",
                "adjusting her stylish thin-framed glasses with one hand while cradling an official legal binder in the other",
                "standing in a dynamic diagonal angle, looking back slightly over her shoulder with a bright friendly smile",
                "sitting casually on the edge of a clean minimalist studio block, holding an open exam guide book and smiling warmly",
                "giving an encouraging thumbs-up with one hand while holding a sleek folder in the other with an energetic smile",
                "standing with arms lightly folded and a warm welcoming smile, poised upright studio posture",
                "holding a sleek silver tablet with both hands at waist height, smiling warmly toward the camera",
                "stepping lightly sideways while looking at the camera with a radiant smile and holding a leather planner",
                "leaning slightly forward with both hands clasped neatly in front and a polite approachable smile",
                "resting one hand lightly in her trouser pocket while holding a sleek smartphone in the other",
                "sitting tall on a high minimalist white barstool with one foot on the footrest, holding a clipboard",
                "holding a slim silver laptop against one arm with a confident warm smile",
                "gesturing politely with an open palm toward the right as if welcoming exam candidates",
                "holding a stack of color-coded official folders against her chest with a cheerful smile",
                "standing gracefully with hands resting lightly on a minimalist white lectern",
                "adjusting her wristwatch with a gentle composed smile, wearing a bright pastel blazer",
                "holding a rolled official certificate tube with a proud gentle smile",
                "holding an open textbook and pointing gently upward with one finger as if sharing an exam tip",
                "typing lightly on a sleek tablet with a bright modern smile",
                "standing beside a sleek white pedestal with a laptop and a small notebook, relaxed smile",
                "holding a neat tote folder and smiling warmly in a three-quarter studio angle",
                "holding a ceramic coffee cup in one hand and a small notebook in the other, cheerful posture",
                "standing with a sleek leather portfolio tucked neatly under one arm, confident smile",
                "cradling a bound legal code book and holding a fountain pen, poised friendly expression",
                "holding a digital tablet and smiling warmly with a stethoscope draped neatly over a white coat",
                "holding rolled architectural blueprints under one arm and a white safety helmet in the other hand",
                "standing in a relaxed editorial pose with a subtle silk scarf accent and warm diplomatic smile",
                "holding a sleek stylus and tablet while tilting her head slightly with a smart modern smile",
                "walking smoothly forward carrying a tan leather briefcase, hair styled in a neat low bun",
                "standing neatly with both hands holding an open official folder, bright welcoming expression",
                "sitting gracefully on a white minimalist cube bench, holding a tablet and smiling at the camera",
                "standing in a lively mid-turn pose with a bright smile and holding an exam prep binder",
                "resting one hand lightly on a tall white studio block while holding a coffee mug",
                "holding a sleek black tablet in one hand and gesturing softly with the other as if explaining",
                "standing upright in a crisp tailored cream blazer with hands clasped gracefully in front",
                "holding a neat clipboard and pen with a poised, attentive, and friendly studio expression",
                "standing with one foot slightly forward in a confident stride, holding an official document folder",
                "sitting poised on a modern studio chair with a laptop open on a small side stand beside her",
                "holding a hardcover reference book open with both hands and smiling warmly toward the viewer",
                "standing with a bright welcoming smile, holding a sleek tablet and wearing thin gold-rimmed glasses",
                "walking gracefully at a slight angle with a slim document case and cheerful expression",
                "standing relaxed with one hand touching her collar lightly and holding a binder in the other",
                "posing cheerfully with a neat folder and pen, bright studio lighting and crisp focus",
                "standing gracefully in a modern bright pastel suit, welcoming smile and open posture",
            ];
            const randomPose = poses[Math.floor(Math.random() * poses.length)];
            const contextHint = [label, ministryTag, hint].filter(Boolean).join(" | ");
            const fallbackPrompt = `Full-body studio portrait of a pretty young Thai female government officer${contextHint ? ` (${contextHint})` : ""} with a graceful hourglass figure, wearing a smart tailored official Thai civil servant uniform, ${randomPose}, no background, isolated on a seamless pure clean white studio background, soft commercial studio lighting, sharp focus, photorealistic, no text, no watermark`;

            if (env.AI) {
                try {
                    const aiRes: any = await env.AI.run("@cf/meta/llama-3.1-8b-instruct", {
                        messages: [
                            {
                                role: "system",
                                content:
                                    "You write concise, photorealistic English image-generation prompts for FLUX.1-schnell. Output ONLY the single English prompt sentence, no quotes, no explanation. Always include: pretty young Thai female government officer, graceful hourglass figure, smart tailored official Thai civil servant uniform (translate any Thai agency/outfit clue naturally into English), the given varied pose/props (sitting, leaning, walking, or standing with props), no background, isolated on a seamless pure clean white studio background, soft studio lighting, no text, no watermark.",
                            },
                            {
                                role: "user",
                                content: `Create a fresh studio portrait prompt.\nAgency/Outfit clue (may be Thai): ${contextHint || "General Thai civil servant"}\nRequired unique pose & props: ${randomPose}`,
                            },
                        ],
                        max_tokens: 150,
                        temperature: 0.85,
                    });
                    const generated = String(aiRes?.response || "").trim().replace(/^["']|["']$/g, "");
                    if (generated && generated.length > 35) {
                        return json({ success: true, prompt: generated, provider: "cloudflare_llama" });
                    }
                } catch (err) {
                    console.error("Prompt AI error:", err);
                }
            }

            return json({ success: true, prompt: fallbackPrompt, provider: "template" });
        }

        // Admin Hero Portraits AI Auto-Generate (Hugging Face -> Cloudflare Workers AI fallback) + R2 & D1
        if (url.pathname === "/api/admin/hero-portraits/generate" && request.method === "POST") {
            const auth = await requireAdmin(request, env);
            if ("error" in auth) return auth.error;
            await ensureHeroPortraitsTable(env.DB);

            const body = await readJson(request);
            const label = String(body?.label || "").trim() || "ข้าราชการหญิง AI";
            const ministry_tag = String(body?.ministry_tag || "").trim();
            const sort_order = parseInt(String(body?.sort_order || "0"), 10) || 0;
            const customPrompt = String(body?.prompt || "").trim();

            const outfitHint = /กากี|khaki/i.test(label)
                ? "wearing official Thai civil servant khaki uniform"
                : /สูท|blazer|เทา|navy|ขาว/i.test(label)
                    ? "wearing smart tailored navy-blue blazer and formal skirt"
                    : "wearing smart Thai civil servant formal office uniform or tailored blazer";
            const finalPrompt =
                customPrompt ||
                `Full-body studio portrait of a friendly young Thai female government officer with a graceful hourglass figure, ${outfitHint}, standing neatly with a confident warm smile, holding a sleek tablet, isolated on a pure clean white studio background, soft studio lighting, crisp photorealistic commercial photography, no text, no watermark`;

            let imgBytes: Uint8Array | null = null;
            let contentType = "image/jpeg";
            let ext = "jpg";
            let provider = "";
            const errors: string[] = [];

            // 1) Try Hugging Face Inference API (free with HF_TOKEN) across active provider routes
            if (env.HF_TOKEN) {
                const hfUrls = [
                    "https://router.huggingface.co/hf-inference/models/stabilityai/stable-diffusion-xl-base-1.0",
                    "https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-dev",
                    "https://router.huggingface.co/hf-inference/models/stabilityai/stable-diffusion-3.5-large-turbo",
                ];
                for (const hfUrl of hfUrls) {
                    if (imgBytes) break;
                    try {
                        const hfRes = await fetch(hfUrl, {
                            method: "POST",
                            headers: {
                                Authorization: `Bearer ${env.HF_TOKEN}`,
                                "Content-Type": "application/json",
                            },
                            body: JSON.stringify({ inputs: finalPrompt }),
                        });
                        const ct = hfRes.headers.get("content-type") || "";
                        if (hfRes.ok && ct.startsWith("image/")) {
                            imgBytes = new Uint8Array(await hfRes.arrayBuffer());
                            contentType = ct.split(";")[0];
                            ext = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : "jpg";
                            provider = `huggingface:${hfUrl.split("/").pop()}`;
                        } else {
                            const errTxt = await hfRes.text();
                            errors.push(`hf_${hfUrl.split("/").pop()}_${hfRes.status}: ${errTxt.slice(0, 120)}`);
                        }
                    } catch (err: any) {
                        errors.push(`hf_err: ${err?.message || "failed"}`);
                    }
                }
            }

            // 2) Fallback / Default: Cloudflare Workers AI (Free tier built-in, no external key needed)
            if (!imgBytes && env.AI) {
                const cfModels = [
                    "@cf/black-forest-labs/flux-1-schnell",
                    "@cf/leonardo/lucid-origin",
                ];
                for (const modelId of cfModels) {
                    if (imgBytes) break;
                    try {
                        const aiInput = modelId.includes("flux")
                            ? { prompt: finalPrompt, steps: 6 }
                            : { prompt: finalPrompt };
                        const aiRes: any = await env.AI.run(modelId as any, aiInput);
                        if (aiRes instanceof ReadableStream) {
                            imgBytes = new Uint8Array(await new Response(aiRes).arrayBuffer());
                            contentType = "image/png";
                            ext = "png";
                            provider = `cloudflare_workers_ai:${modelId.split("/").pop()}`;
                        } else if (aiRes instanceof Uint8Array) {
                            imgBytes = aiRes;
                            contentType = "image/png";
                            ext = "png";
                            provider = `cloudflare_workers_ai:${modelId.split("/").pop()}`;
                        } else if (aiRes?.image) {
                            const binStr = atob(aiRes.image);
                            const arr = new Uint8Array(binStr.length);
                            for (let i = 0; i < binStr.length; i++) arr[i] = binStr.charCodeAt(i);
                            imgBytes = arr;
                            contentType = "image/jpeg";
                            ext = "jpg";
                            provider = `cloudflare_workers_ai:${modelId.split("/").pop()}`;
                        } else {
                            errors.push(`${modelId.split("/").pop()}: empty`);
                        }
                    } catch (err: any) {
                        errors.push(`${modelId.split("/").pop()}: ${err?.message || "failed"}`);
                    }
                }
            }

            if (!imgBytes) {
                return json(
                    {
                        success: false,
                        message: "ไม่สามารถเจนรูปได้ในขณะนี้ (" + (errors.join(" | ") || "no AI provider") + ")",
                    },
                    { status: 502 }
                );
            }

            const assetType = body?.asset_type === "background" ? "background" : "portrait";
            const keyPrefix = assetType === "background" ? "hero-backgrounds" : "hero-portraits";
            const key = `${keyPrefix}/ai-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
            await env.BUCKET.put(key, imgBytes, {
                httpMetadata: { contentType },
            });
            const image_url = `/api/media/${key}`;

            const id = (assetType === "background" ? "hb_" : "hp_") + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
            const now = new Date().toISOString();
            await env.DB.prepare(
                "INSERT INTO hero_portraits (id, label, ministry_tag, image_url, is_active, sort_order, asset_type, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)"
            )
                .bind(id, label, ministry_tag, image_url, sort_order, assetType, now, now)
                .run();

            return json({
                success: true,
                provider,
                data: { id, label, ministry_tag, image_url, is_active: 1, sort_order, asset_type: assetType, created_at: now, updated_at: now },
            });
        }

        // Admin Hero Portraits CRUD
        if (url.pathname === "/api/admin/hero-portraits" && request.method === "GET") {
            const auth = await requireAdmin(request, env);
            if ("error" in auth) return auth.error;
            await ensureHeroPortraitsTable(env.DB);
            const { results } = await env.DB.prepare(
                "SELECT * FROM hero_portraits ORDER BY sort_order ASC, created_at ASC"
            ).all();
            return json({ success: true, data: results || [] });
        }

        if (url.pathname === "/api/admin/hero-portraits" && request.method === "POST") {
            const auth = await requireAdmin(request, env);
            if ("error" in auth) return auth.error;
            await ensureHeroPortraitsTable(env.DB);

            let label = "";
            let ministry_tag = "";
            let image_url = "";
            let sort_order = 0;
            let is_active = 1;

            const contentType = request.headers.get("content-type") || "";
            if (contentType.includes("multipart/form-data")) {
                const form = await request.formData();
                label = String(form.get("label") || "").trim();
                ministry_tag = String(form.get("ministry_tag") || "").trim();
                sort_order = parseInt(String(form.get("sort_order") || "0"), 10) || 0;
                is_active = String(form.get("is_active") ?? "1") === "0" ? 0 : 1;
                const file = form.get("file") as File | null;
                if (file && file.size > 0) {
                    const ext = (file.name.split(".").pop() || "png").toLowerCase();
                    const key = `hero-portraits/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
                    await env.BUCKET.put(key, await file.arrayBuffer(), {
                        httpMetadata: { contentType: file.type || "image/png" },
                    });
                    image_url = `/api/media/${key}`;
                } else {
                    image_url = String(form.get("image_url") || "").trim();
                }
            } else {
                const body = await readJson(request);
                label = String(body?.label || "").trim();
                ministry_tag = String(body?.ministry_tag || "").trim();
                image_url = String(body?.image_url || "").trim();
                sort_order = parseInt(String(body?.sort_order || "0"), 10) || 0;
                is_active = body?.is_active === 0 || body?.is_active === false ? 0 : 1;
            }

            if (!image_url) {
                return json({ success: false, message: "image_url or file is required" }, { status: 400 });
            }

            const id = "hp_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
            const now = new Date().toISOString();
            await env.DB.prepare(
                "INSERT INTO hero_portraits (id, label, ministry_tag, image_url, is_active, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
            ).bind(id, label || "ข้าราชการหญิง", ministry_tag, image_url, is_active, sort_order, now, now).run();

            return json({
                success: true,
                data: { id, label: label || "ข้าราชการหญิง", ministry_tag, image_url, is_active, sort_order, created_at: now, updated_at: now },
            });
        }

        const heroPortraitMatch = url.pathname.match(/^\/api\/admin\/hero-portraits\/([a-zA-Z0-9_-]+)$/);
        if (heroPortraitMatch && request.method === "PUT") {
            const auth = await requireAdmin(request, env);
            if ("error" in auth) return auth.error;
            await ensureHeroPortraitsTable(env.DB);
            const id = heroPortraitMatch[1];
            const existing = await env.DB.prepare("SELECT * FROM hero_portraits WHERE id = ?").bind(id).first<any>();
            if (!existing) return json({ success: false, message: "Not found" }, { status: 404 });

            let label = existing.label;
            let ministry_tag = existing.ministry_tag || "";
            let image_url = existing.image_url;
            let sort_order = existing.sort_order ?? 0;
            let is_active = existing.is_active ?? 1;

            const contentType = request.headers.get("content-type") || "";
            if (contentType.includes("multipart/form-data")) {
                const form = await request.formData();
                if (form.has("label")) label = String(form.get("label") || "").trim();
                if (form.has("ministry_tag")) ministry_tag = String(form.get("ministry_tag") || "").trim();
                if (form.has("sort_order")) sort_order = parseInt(String(form.get("sort_order") || "0"), 10) || 0;
                if (form.has("is_active")) is_active = String(form.get("is_active")) === "0" ? 0 : 1;
                const file = form.get("file") as File | null;
                if (file && file.size > 0) {
                    const ext = (file.name.split(".").pop() || "png").toLowerCase();
                    const key = `hero-portraits/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
                    await env.BUCKET.put(key, await file.arrayBuffer(), {
                        httpMetadata: { contentType: file.type || "image/png" },
                    });
                    image_url = `/api/media/${key}`;
                } else if (form.has("image_url") && String(form.get("image_url") || "").trim()) {
                    image_url = String(form.get("image_url")).trim();
                }
            } else {
                const body = await readJson(request);
                if (body?.label !== undefined) label = String(body.label).trim();
                if (body?.ministry_tag !== undefined) ministry_tag = String(body.ministry_tag).trim();
                if (body?.image_url !== undefined && String(body.image_url).trim()) image_url = String(body.image_url).trim();
                if (body?.sort_order !== undefined) sort_order = parseInt(String(body.sort_order), 10) || 0;
                if (body?.is_active !== undefined) is_active = body.is_active === 0 || body.is_active === false ? 0 : 1;
            }

            const now = new Date().toISOString();
            await env.DB.prepare(
                "UPDATE hero_portraits SET label = ?, ministry_tag = ?, image_url = ?, is_active = ?, sort_order = ?, updated_at = ? WHERE id = ?"
            ).bind(label, ministry_tag, image_url, is_active, sort_order, now, id).run();

            return json({ success: true, data: { id, label, ministry_tag, image_url, is_active, sort_order, updated_at: now } });
        }

        if (heroPortraitMatch && request.method === "DELETE") {
            const auth = await requireAdmin(request, env);
            if ("error" in auth) return auth.error;
            await ensureHeroPortraitsTable(env.DB);
            const id = heroPortraitMatch[1];
            await env.DB.prepare("DELETE FROM hero_portraits WHERE id = ?").bind(id).run();
            return json({ success: true, message: "Deleted" });
        }

        // /api/public/landing-hero-cards
        if (url.pathname === "/api/public/landing-hero-cards" && request.method === "GET") {
            await ensureLandingHeroCardsTable(env.DB);
            await ensureHeroPortraitsTable(env.DB);
            const { results: cardRows } = await env.DB.prepare(
                `SELECT c.*, n.title AS news_title, n.content AS news_content, n.category AS news_category,
                        n.agency AS news_agency, n.external_link AS news_external_link, n.metadata AS news_metadata,
                        n.application_start AS news_application_start, n.created_at AS news_created_at
                 FROM landing_hero_cards c
                 LEFT JOIN news n ON c.news_id = n.id
                 ORDER BY c.is_pinned DESC, c.sort_order ASC, datetime(c.created_at) DESC`
            ).all();

            const formatCard = (r: any) => {
                let meta: any = {};
                if (typeof r.news_metadata === "string") {
                    try { meta = JSON.parse(r.news_metadata); } catch {}
                } else if (r.news_metadata && typeof r.news_metadata === "object") {
                    meta = r.news_metadata;
                }
                return {
                    id: r.id,
                    section: r.section,
                    news_id: r.news_id,
                    portrait_url: r.portrait_url || "",
                    bg_image_url: r.bg_image_url || "",
                    is_pinned: Number(r.is_pinned) === 1,
                    sort_order: Number(r.sort_order) || 0,
                    created_at: r.created_at,
                    news: r.news_title ? {
                        id: r.news_id,
                        title: r.news_title,
                        content: r.news_content || "",
                        category: r.news_category || "",
                        agency: r.news_agency || "",
                        external_link: r.news_external_link || "",
                        image_url: meta?.image_url || "",
                        metadata: meta,
                        published_date: r.news_created_at || r.news_application_start || r.created_at,
                        created_at: r.news_created_at || r.created_at,
                    } : null,
                };
            };

            const cards = (cardRows || []).map(formatCard).filter((c: any) => c.news !== null);
            return json({
                success: true,
                data: {
                    general: cards.filter((c: any) => c.section === "general"),
                    scholarship: cards.filter((c: any) => c.section === "scholarship"),
                    jobs: cards.filter((c: any) => c.section === "jobs"),
                },
            });
        }

        // /api/public/accreditation/levels
        if (url.pathname === "/api/public/accreditation/levels" && request.method === "GET") {
            try {
                const res = await fetch("https://accreditation.ocsc.go.th/accreditationapi/educationlevels", {
                    headers: { "Accept": "application/json" },
                });
                if (res.ok) {
                    const data = await res.json();
                    return json({ success: true, data });
                }
            } catch {}
            return json({
                success: true,
                data: Object.entries(OCSC_EDU_LEVEL_MAP).map(([id, level]) => ({ id: Number(id), level })),
            });
        }

        // /api/public/accreditation/search
        if (url.pathname === "/api/public/accreditation/search" && request.method === "POST") {
            const body = await readJson(request);
            const levelId = Number(body?.level) || 8;
            const university = String(body?.university || "").trim();
            const faculty = String(body?.faculty || "").trim();
            const degree = String(body?.degree || "").trim();
            const branch = String(body?.branch || "").trim();
            const isGov = body?.isGov !== false;
            const isPrivate = body?.isPrivate !== false;

            const basePayload = {
                isGov,
                isPrivate,
                level: levelId,
                university,
                faculty,
                degree,
                branch,
            };
            const fetchOcsc = async (isLetter: boolean) => {
                const res = await fetch("https://accreditation.ocsc.go.th/accreditationapi/curriculums/search", {
                    method: "POST",
                    headers: { "Content-Type": "application/json", "Accept": "application/json" },
                    body: JSON.stringify({ ...basePayload, isLetter }),
                });
                if (!res.ok) {
                    throw new Error(`OCSC API returned ${res.status}`);
                }
                const text = await res.text();
                if (!text || !text.trim()) return [];
                const data: any = JSON.parse(text);
                return Array.isArray(data) ? data : (Array.isArray(data?.value) ? data.value : []);
            };

            const fetchD1Cache = async () => {
                try {
                    const clauses: string[] = ["level_id = ?"];
                    const params: any[] = [levelId];
                    if (isGov && !isPrivate) {
                        clauses.push("category = 'รัฐ'");
                    } else if (!isGov && isPrivate) {
                        clauses.push("category = 'เอกชน'");
                    }
                    if (university) {
                        clauses.push("university LIKE ?");
                        params.push(`%${university}%`);
                    }
                    if (faculty) {
                        clauses.push("faculty LIKE ?");
                        params.push(`%${faculty}%`);
                    }
                    if (degree) {
                        clauses.push("degree LIKE ?");
                        params.push(`%${degree}%`);
                    }
                    if (branch) {
                        clauses.push("(branch LIKE ? OR degree LIKE ? OR faculty LIKE ? OR accreditation1 LIKE ?)");
                        params.push(`%${branch}%`, `%${branch}%`, `%${branch}%`, `%${branch}%`);
                    }
                    const sql = `SELECT raw_json FROM accreditation_curriculums WHERE ${clauses.join(" AND ")} ORDER BY is_letter DESC, id ASC LIMIT 500`;
                    const stmt = env.DB.prepare(sql);
                    const { results } = await (params.length ? stmt.bind(...params) : stmt).all();
                    return (results || [])
                        .map((r: any) => {
                            try { return JSON.parse(r.raw_json); } catch { return null; }
                        })
                        .filter(Boolean);
                } catch {
                    return [];
                }
            };

            try {
                // Combine D1 cache (bypasses OCSC's 50-item cap for synced universities like STOU)
                // with live OCSC results for both isLetter=true (approved) and isLetter=false (pending).
                const [d1List, letterSettled, pendingSettled] = await Promise.all([
                    fetchD1Cache(),
                    fetchOcsc(true).then((v) => ({ ok: true as const, v }), (e) => ({ ok: false as const, e })),
                    fetchOcsc(false).then((v) => ({ ok: true as const, v }), (e) => ({ ok: false as const, e })),
                ]);

                if (!d1List.length && !letterSettled.ok && !pendingSettled.ok) {
                    const msg = String(letterSettled.e?.message || pendingSettled.e?.message || "OCSC API error");
                    return json({ success: false, message: msg }, { status: 502 });
                }

                const letterList = letterSettled.ok ? letterSettled.v : [];
                const pendingList = pendingSettled.ok ? pendingSettled.v : [];

                const seenIds = new Set<any>();
                const merged: any[] = [];
                // Prioritize approved (cert/letterNo) items first
                const allApproved = [
                    ...d1List.filter((i: any) => i?.cert || i?.letterNo),
                    ...letterList,
                ];
                const allPending = [
                    ...d1List.filter((i: any) => !i?.cert && !i?.letterNo),
                    ...pendingList,
                ];
                for (const item of [...allApproved, ...allPending]) {
                    const key = item?.id ?? `${item?.university}|${item?.degree}|${item?.branch}|${item?.letterNo}`;
                    if (seenIds.has(key)) continue;
                    seenIds.add(key);
                    merged.push(item);
                }

                return json({ success: true, data: merged, count: merged.length });
            } catch (err: any) {
                return json({ success: false, message: err?.message || "Failed to connect to OCSC API" }, { status: 502 });
            }
        }

        // /api/public/accreditation/detail/:id
        const accDetailMatch = url.pathname.match(/^\/api\/public\/accreditation\/detail\/(\d+)$/);
        if (accDetailMatch && request.method === "GET") {
            const accId = accDetailMatch[1];
            try {
                const res = await fetch(`https://accreditation.ocsc.go.th/accreditationapi/curriculums/${accId}`, {
                    headers: { "Accept": "application/json" },
                });
                if (!res.ok) {
                    return json({ success: false, message: `OCSC API returned ${res.status}` }, { status: 502 });
                }
                const item: any = await res.json();
                const rawAcc3 = String(item?.accreditation3 || "").trim();
                const parts = rawAcc3 ? rawAcc3.split("|").map((s: string) => s.trim()).filter(Boolean) : [];
                const majorField = parts.find((p: string) => p.startsWith("สาขาวิชา")) || parts[0] || "";
                const tracks = parts.filter((p: string) => p !== majorField);
                return json({
                    success: true,
                    data: {
                        ...item,
                        majorField,
                        tracks,
                    },
                });
            } catch (err: any) {
                return json({ success: false, message: err?.message || "Failed to fetch curriculum detail" }, { status: 502 });
            }
        }

        // /api/public/accreditation/match-jobs
        if (url.pathname === "/api/public/accreditation/match-jobs" && request.method === "GET") {
            const hasLicenseParam = url.searchParams.get("has_license");
            const respectLicense = hasLicenseParam === "0" || hasLicenseParam === "false";
            const qual = {
                level: String(url.searchParams.get("level") || "").trim(),
                majorField: String(url.searchParams.get("major") || "").trim(),
                tracks: String(url.searchParams.get("tracks") || "")
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                branch: String(url.searchParams.get("branch") || "").trim(),
                has_license: !respectLicense,
            };
            const matched = await findMatchingJobsForQualification(env.DB, qual, respectLicense);
            return new Response(JSON.stringify({ success: true, data: matched.slice(0, 50) }), {
                headers: {
                    "Content-Type": "application/json; charset=utf-8",
                    "Cache-Control": "no-store",
                    "Access-Control-Allow-Origin": "*",
                },
            });
        }

        // /api/admin/landing-hero-cards
        if (url.pathname === "/api/admin/landing-hero-cards" && request.method === "GET") {
            const auth = await requireAdmin(request, env);
            if ("error" in auth) return auth.error;
            await ensureLandingHeroCardsTable(env.DB);
            const { results: cardRows } = await env.DB.prepare(
                `SELECT c.*, n.title AS news_title, n.category AS news_category, n.agency AS news_agency,
                        n.metadata AS news_metadata, n.application_start AS news_application_start, n.created_at AS news_created_at
                 FROM landing_hero_cards c
                 LEFT JOIN news n ON c.news_id = n.id
                 ORDER BY c.is_pinned DESC, c.sort_order ASC, datetime(c.created_at) DESC`
            ).all();

            const list = (cardRows || []).map((r: any) => {
                let meta: any = {};
                if (typeof r.news_metadata === "string") {
                    try { meta = JSON.parse(r.news_metadata); } catch {}
                } else if (r.news_metadata && typeof r.news_metadata === "object") {
                    meta = r.news_metadata;
                }
                return {
                    id: r.id,
                    section: r.section,
                    news_id: r.news_id,
                    portrait_url: r.portrait_url || "",
                    bg_image_url: r.bg_image_url || "",
                    is_pinned: Number(r.is_pinned) === 1 ? 1 : 0,
                    sort_order: Number(r.sort_order) || 0,
                    created_at: r.created_at,
                    updated_at: r.updated_at,
                    news_title: r.news_title || "",
                    news_category: r.news_category || "",
                    news_agency: r.news_agency || "",
                    news_image_url: meta?.image_url || "",
                    news_date: r.news_created_at || r.news_application_start || "",
                };
            });
            return json({ success: true, data: list });
        }

        if (url.pathname === "/api/admin/landing-hero-cards" && request.method === "POST") {
            const auth = await requireAdmin(request, env);
            if ("error" in auth) return auth.error;
            await ensureLandingHeroCardsTable(env.DB);
            const body = await readJson(request);
            const section = body?.section === "scholarship" ? "scholarship" : (body?.section === "jobs" ? "jobs" : "general");
            const news_id = String(body?.news_id || "").trim();
            const portrait_url = String(body?.portrait_url || "").trim();
            const bg_image_url = String(body?.bg_image_url || "").trim();
            const is_pinned = body?.is_pinned ? 1 : 0;
            const sort_order = parseInt(String(body?.sort_order ?? "0"), 10) || 0;

            if (!news_id) {
                return json({ success: false, message: "news_id is required" }, { status: 400 });
            }

            const id = `lhc_${crypto.randomUUID().slice(0, 12)}`;
            const now = new Date().toISOString();
            await env.DB.prepare(
                `INSERT INTO landing_hero_cards (id, section, news_id, portrait_url, bg_image_url, is_pinned, sort_order, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
            ).bind(id, section, news_id, portrait_url, bg_image_url, is_pinned, sort_order, now, now).run();

            return json({
                success: true,
                data: { id, section, news_id, portrait_url, bg_image_url, is_pinned, sort_order, created_at: now, updated_at: now },
            }, { status: 201 });
        }

        const landingHeroCardMatch = url.pathname.match(/^\/api\/admin\/landing-hero-cards\/([^/]+)$/);
        if (landingHeroCardMatch && request.method === "PUT") {
            const auth = await requireAdmin(request, env);
            if ("error" in auth) return auth.error;
            await ensureLandingHeroCardsTable(env.DB);
            const id = landingHeroCardMatch[1];
            const existing = await env.DB.prepare("SELECT * FROM landing_hero_cards WHERE id = ?").bind(id).first<any>();
            if (!existing) {
                return json({ success: false, message: "Not found" }, { status: 404 });
            }

            const body = await readJson(request);
            const section = body?.section !== undefined
                ? (body.section === "scholarship" ? "scholarship" : (body.section === "jobs" ? "jobs" : "general"))
                : existing.section;
            const news_id = body?.news_id !== undefined ? String(body.news_id).trim() : existing.news_id;
            const portrait_url = body?.portrait_url !== undefined ? String(body.portrait_url).trim() : (existing.portrait_url || "");
            const bg_image_url = body?.bg_image_url !== undefined ? String(body.bg_image_url).trim() : (existing.bg_image_url || "");
            const is_pinned = body?.is_pinned !== undefined ? (body.is_pinned ? 1 : 0) : (Number(existing.is_pinned) ? 1 : 0);
            const sort_order = body?.sort_order !== undefined ? (parseInt(String(body.sort_order), 10) || 0) : (Number(existing.sort_order) || 0);
            const now = new Date().toISOString();

            await env.DB.prepare(
                `UPDATE landing_hero_cards SET section = ?, news_id = ?, portrait_url = ?, bg_image_url = ?, is_pinned = ?, sort_order = ?, updated_at = ? WHERE id = ?`
            ).bind(section, news_id, portrait_url, bg_image_url, is_pinned, sort_order, now, id).run();

            return json({
                success: true,
                data: { id, section, news_id, portrait_url, bg_image_url, is_pinned, sort_order, updated_at: now },
            });
        }

        if (landingHeroCardMatch && request.method === "DELETE") {
            const auth = await requireAdmin(request, env);
            if ("error" in auth) return auth.error;
            await ensureLandingHeroCardsTable(env.DB);
            const id = landingHeroCardMatch[1];
            await env.DB.prepare("DELETE FROM landing_hero_cards WHERE id = ?").bind(id).run();
            return json({ success: true, message: "Deleted" });
        }

        // /api/news/popular-keywords
        if (url.pathname === "/api/news/popular-keywords" && request.method === "GET") {
            return json({ success: true, data: [] });
        }

        // /api/news/sources/all
        if (url.pathname === "/api/news/sources/all" && request.method === "GET") {
            try {
              const { results: sources } = await env.DB.prepare("SELECT * FROM news_sources ORDER BY name ASC").all();
              return json({ success: true, data: sources });
            } catch(e) {
              return json({ success: true, data: [] });
            }
        }

        // /api/news/sources
        if (url.pathname === "/api/news/sources" && request.method === "POST") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            const body = await readJson(request);
            if (!body || !body.name) return json({ success: false, message: "name is required" }, { status: 400 });
            
            const id = "src_" + Date.now() + Math.random().toString(36).substr(2, 5);
            const name = String(body.name).trim();
            const url_str = String(body.url || "").trim();
            const created_at = new Date().toISOString();

            try {
                await env.DB.prepare(
                    "INSERT INTO news_sources (id, name, url, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
                ).bind(id, name, url_str, 1, created_at, created_at).run();
                return json({ success: true, data: { id, name, url: url_str, is_active: 1, created_at, updated_at: created_at } });
            } catch (e) {
                return json({ success: false, message: "failed to create source" }, { status: 500 });
            }
        }

        const newsSourceIdMatch = url.pathname.match(/^\/api\/news\/sources\/([a-zA-Z0-9_-]+)$/);
        if (newsSourceIdMatch && request.method === "DELETE") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            const id = newsSourceIdMatch[1];
            try {
                await env.DB.prepare("DELETE FROM news_sources WHERE id = ?").bind(id).run();
                return json({ success: true, message: "Deleted" });
            } catch (e) {
                return json({ success: false, message: "failed to delete source" }, { status: 500 });
            }
        }



        // /api/scraper/jobs
        if (url.pathname === "/api/scraper/jobs" && request.method === "POST") {
            const body = await readJson(request);
            if (!body) return json({ success: false, message: "invalid_body" }, { status: 400 });
            
            // Check API Key
            const apiKey = request.headers.get("x-api-key");
            if (apiKey !== "dev_scraper_key") {
                return json({ success: false, message: "Unauthorized" }, { status: 401 });
            }

            const jobData: any = body;
            jobData.created_at = new Date().toISOString();
            jobData.published_at = new Date().toISOString();
            const created = await createNews(env.DB, jobData);
            return json({ success: true, data: created });
        }

        // /api/ads/serve
        const adsServeMatch = url.pathname.match(/^\/api\/ads\/serve/);
        if (adsServeMatch && request.method === "GET") {
            // We just return served: false to force fallback House Ads on frontend
            return json({ success: true, served: false });
        }

        // /api/ads/admin/config
        if (url.pathname === "/api/ads/admin/config" && request.method === "GET") {
            return json({ 
                success: true, 
                houseAdTitle: "เตรียมสอบ ก.พ. ผ่านฉลุย",
                houseAdDescription: "เข้ากลุ่มติวฟรี แจกข้อสอบแม่นๆ ติวเตอร์อันดับ 1",
                houseAdImage: "https://images.unsplash.com/photo-1557804506-669a67965ba0?ixlib=rb-1.2.1&auto=format&fit=crop&w=500&q=60",
                houseAdUrl: "/lobby"
            });
        }

        // User Profile & Settings
        if (url.pathname === "/api/users/profile" && request.method === "GET") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            const user = await getUserById(env.DB, auth.userId);
            const syncedUser = await syncUserPremiumExpiry(env.DB, user);
            return json({ success: true, data: sanitizeUser(syncedUser) });
        }

        if (url.pathname === "/api/users/profile" && request.method === "PUT") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;

            const contentType = request.headers.get("content-type") || "";
            const updates: Record<string, any> = {
                updated_at: new Date().toISOString()
            };

            if (contentType.includes("multipart/form-data")) {
                const formData = await request.formData();
                const nameRaw = formData.get("display_name") ?? formData.get("username");
                if (typeof nameRaw === "string" && nameRaw.trim()) {
                    updates.display_name = nameRaw.trim();
                }

                const avatarFile = formData.get("avatar");
                if (avatarFile && typeof avatarFile !== "string") {
                    if (!env.BUCKET) {
                        return json({ success: false, error: "R2 bucket not configured" }, { status: 500 });
                    }
                    const fileName = avatarFile.name || "avatar.png";
                    const ext = fileName.includes(".") ? (fileName.split(".").pop() || "png").toLowerCase() : "png";
                    const key = `uploads/avatars/${auth.userId}-${Date.now()}.${ext}`;
                    await env.BUCKET.put(key, await avatarFile.arrayBuffer(), {
                        httpMetadata: { contentType: avatarFile.type || "image/png" }
                    });
                    updates.avatar = `/api/media/${encodeURIComponent(key)}`;
                }

                if (updates.display_name === undefined && updates.avatar === undefined) {
                    return json({ success: false, message: "No profile updates provided" }, { status: 400 });
                }
            } else {
                const body = await readJson(request) as any;
                const rawName = body?.display_name ?? body?.username;
                if (typeof rawName === "string" && rawName.trim()) {
                    updates.display_name = rawName.trim();
                }
                if (typeof body?.avatar === "string" && body.avatar.trim()) {
                    updates.avatar = body.avatar.trim();
                }

                if (updates.display_name === undefined && updates.avatar === undefined) {
                    return json({ success: false, message: "Username or avatar is required" }, { status: 400 });
                }
            }

            await updateUser(env.DB, auth.userId, updates);
            delete globalCache[`u_${auth.userId}`];

            const updatedUser = await getUserById(env.DB, auth.userId);
            return json({ success: true, data: sanitizeUser(updatedUser) });
        }

        if (url.pathname === "/api/users/profile" && request.method === "DELETE") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            
            await deleteUser(env.DB, auth.userId);
            return json({ success: true, message: "Account deleted successfully" });
        }

        if (url.pathname === "/api/users/qualification" && request.method === "GET") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            const row = await env.DB.prepare("SELECT qualification_json, has_license, license_type FROM users WHERE id = ?")
                .bind(String(auth.userId))
                .first<{ qualification_json?: string | null; has_license?: number | null; license_type?: string | null }>();
            const quals = parseQualificationsList(row?.qualification_json, row?.has_license, row?.license_type);
            const has_license = Boolean(Number(row?.has_license ?? quals[0]?.has_license ?? 0));
            const license_type = String(row?.license_type ?? quals[0]?.license_type ?? "");
            return json({ success: true, data: quals[0] || null, qualifications: quals, has_license, license_type });
        }

        if (url.pathname === "/api/users/license" && request.method === "PUT") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            const body = (await readJson(request)) as any;
            const has_license = Boolean(body?.has_license);
            const license_type = has_license ? String(body?.license_type || "").trim() : "";

            const row = await env.DB.prepare("SELECT qualification_json FROM users WHERE id = ?")
                .bind(String(auth.userId))
                .first<{ qualification_json?: string | null }>();
            let nextQualJson = row?.qualification_json || null;
            if (nextQualJson) {
                const quals = parseQualificationsList(nextQualJson, has_license, license_type);
                nextQualJson = quals.length > 0 ? JSON.stringify(quals) : null;
            }

            await env.DB.prepare(
                "UPDATE users SET has_license = ?, license_type = ?, qualification_json = ?, updated_at = ? WHERE id = ?"
            )
                .bind(has_license ? 1 : 0, license_type, nextQualJson, new Date().toISOString(), String(auth.userId))
                .run();

            return json({ success: true, data: { has_license, license_type } });
        }

        if (url.pathname === "/api/users/qualification" && (request.method === "PUT" || request.method === "POST")) {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            const body = (await readJson(request)) as any;
            if (!body || (!body.branch && !body.majorField && !body.degree)) {
                return json({ success: false, message: "Qualification data is required" }, { status: 400 });
            }
            const existingRow = await env.DB.prepare("SELECT qualification_json, has_license, license_type FROM users WHERE id = ?")
                .bind(String(auth.userId))
                .first<{ qualification_json?: string | null; has_license?: number | null; license_type?: string | null }>();
            const existingQuals = parseQualificationsList(existingRow?.qualification_json, existingRow?.has_license, existingRow?.license_type);
            const has_license =
                body.has_license !== undefined
                    ? Boolean(body.has_license)
                    : Boolean(Number(existingRow?.has_license ?? existingQuals[0]?.has_license ?? 0));
            const license_type =
                body.license_type !== undefined
                    ? String(body.license_type || "").trim()
                    : String(existingRow?.license_type ?? existingQuals[0]?.license_type ?? "");
            const qual = normalizeQualificationItem(
                {
                    ...body,
                    uid: body.uid || (body.id ? String(body.id) : crypto.randomUUID()),
                    saved_at: new Date().toISOString(),
                },
                has_license,
                license_type
            );
            const newKey = getQualificationDedupeKey(qual);
            const nextQuals = [...existingQuals];
            const matchIdx = nextQuals.findIndex(
                (q) => (qual.uid && q.uid === qual.uid) || getQualificationDedupeKey(q) === newKey
            );
            if (matchIdx >= 0) {
                nextQuals[matchIdx] = { ...nextQuals[matchIdx], ...qual, uid: nextQuals[matchIdx].uid || qual.uid };
            } else {
                nextQuals.push(qual);
            }
            await env.DB.prepare(
                "UPDATE users SET qualification_json = ?, has_license = ?, license_type = ?, notify_news_update = COALESCE(notify_news_update, 1), updated_at = ? WHERE id = ?"
            )
                .bind(JSON.stringify(nextQuals), has_license ? 1 : 0, license_type, new Date().toISOString(), String(auth.userId))
                .run();
            return json({ success: true, data: qual, qualifications: nextQuals });
        }

        if (url.pathname === "/api/users/qualification" && request.method === "DELETE") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            const targetId = String(url.searchParams.get("id") || url.searchParams.get("uid") || "").trim();
            if (targetId) {
                const existingRow = await env.DB.prepare("SELECT qualification_json, has_license, license_type FROM users WHERE id = ?")
                    .bind(String(auth.userId))
                    .first<{ qualification_json?: string | null; has_license?: number | null; license_type?: string | null }>();
                const existingQuals = parseQualificationsList(existingRow?.qualification_json, existingRow?.has_license, existingRow?.license_type);
                const remaining = existingQuals.filter(
                    (q) => String(q.uid || "") !== targetId && String(q.id || "") !== targetId
                );
                const nextJson = remaining.length > 0 ? JSON.stringify(remaining) : null;
                await env.DB.prepare("UPDATE users SET qualification_json = ?, updated_at = ? WHERE id = ?")
                    .bind(nextJson, new Date().toISOString(), String(auth.userId))
                    .run();
                return json({ success: true, message: "Qualification removed", qualifications: remaining });
            }
            await env.DB.prepare("UPDATE users SET qualification_json = NULL, updated_at = ? WHERE id = ?")
                .bind(new Date().toISOString(), String(auth.userId))
                .run();
            return json({ success: true, message: "Qualification cleared", qualifications: [] });
        }

        if (url.pathname === "/api/users/eligible-jobs" && request.method === "GET") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            const row = await env.DB.prepare("SELECT qualification_json, has_license, license_type FROM users WHERE id = ?")
                .bind(String(auth.userId))
                .first<{ qualification_json?: string | null; has_license?: number | null; license_type?: string | null }>();
            const quals = parseQualificationsList(row?.qualification_json, row?.has_license, row?.license_type);
            const has_license = Boolean(Number(row?.has_license ?? quals[0]?.has_license ?? 0));
            const license_type = String(row?.license_type ?? quals[0]?.license_type ?? "");
            if (quals.length === 0) {
                return json({ success: true, qualification: null, qualifications: [], has_license, license_type, data: [] });
            }
            const matched = await findMatchingJobsForQualifications(env.DB, quals, true);
            return json({
                success: true,
                qualification: quals[0],
                qualifications: quals,
                has_license,
                license_type,
                data: matched.slice(0, 80),
            });
        }

        // /api/users/scholarship-profile (GET & PUT)
        if (url.pathname === "/api/users/scholarship-profile" && request.method === "GET") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            await ensureScholarshipSchema(env.DB);
            const row = await env.DB.prepare(
                "SELECT scholarship_profile_json, qualification_json, has_license, license_type FROM users WHERE id = ?"
            )
                .bind(String(auth.userId))
                .first<{
                    scholarship_profile_json?: string | null;
                    qualification_json?: string | null;
                    has_license?: number | null;
                    license_type?: string | null;
                }>();
            let profile: any = null;
            if (row?.scholarship_profile_json) {
                try { profile = JSON.parse(row.scholarship_profile_json); } catch {}
            }
            const quals = parseQualificationsList(row?.qualification_json, row?.has_license, row?.license_type);
            const qual = quals.find((q) => normalizeEducationLevel(q.level || "") === "ป.ตรี") || quals[0] || null;
            return json({
                success: true,
                data: profile,
                qualification_prefill: qual
                    ? {
                        level: qual.level || "",
                        degree: qual.degree || "",
                        branch: qual.branch || "",
                        majorField: qual.majorField || "",
                        tracks: Array.isArray(qual.tracks) ? qual.tracks : [],
                    }
                    : null,
                has_license: Boolean(Number(row?.has_license ?? 0)),
                license_type: String(row?.license_type ?? ""),
            });
        }

        if (url.pathname === "/api/users/scholarship-profile" && request.method === "PUT") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            await ensureScholarshipSchema(env.DB);
            const body = (await readJson(request)) as any;
            if (!body) return json({ success: false, message: "Invalid payload" }, { status: 400 });

            const ageNum = Number(body.age);
            const gpaxNum = Number(body.gpax);
            const masterGpaxNum = Number(body.master_gpax);
            const profile = {
                bachelor_major: String(body.bachelor_major || "").trim(),
                bachelor_degree: String(body.bachelor_degree || "").trim(),
                has_master: Boolean(body.has_master),
                master_major: body.has_master ? String(body.master_major || "").trim() : "",
                master_gpax:
                    body.has_master && Number.isFinite(masterGpaxNum) && masterGpaxNum > 0
                        ? Math.min(4, Math.round(masterGpaxNum * 100) / 100)
                        : null,
                is_studying: Boolean(body.is_studying),
                studying_level: body.is_studying ? String(body.studying_level || "ป.ตรี ปีสุดท้าย").trim() : "",
                age: Number.isFinite(ageNum) && ageNum > 0 ? Math.round(ageNum) : null,
                gpax: Number.isFinite(gpaxNum) && gpaxNum > 0 ? Math.min(4, Math.round(gpaxNum * 100) / 100) : null,
                updated_at: new Date().toISOString(),
            };

            await env.DB.prepare("UPDATE users SET scholarship_profile_json = ?, updated_at = ? WHERE id = ?")
                .bind(JSON.stringify(profile), new Date().toISOString(), String(auth.userId))
                .run();

            return json({ success: true, data: profile });
        }

        // /api/users/eligible-scholarships (GET)
        if (url.pathname === "/api/users/eligible-scholarships" && request.method === "GET") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            await ensureScholarshipSchema(env.DB);

            const row = await env.DB.prepare(
                "SELECT scholarship_profile_json, qualification_json, has_license, license_type FROM users WHERE id = ?"
            )
                .bind(String(auth.userId))
                .first<{
                    scholarship_profile_json?: string | null;
                    qualification_json?: string | null;
                    has_license?: number | null;
                    license_type?: string | null;
                }>();

            let profile: any = null;
            if (row?.scholarship_profile_json) {
                try { profile = JSON.parse(row.scholarship_profile_json); } catch {}
            }
            const quals = parseQualificationsList(row?.qualification_json, row?.has_license, row?.license_type);
            const qual = quals.find((q) => normalizeEducationLevel(q.level || "") === "ป.ตรี") || quals[0] || null;

            const { results: scholarshipRows } = await env.DB.prepare(
                "SELECT * FROM scholarships WHERE status = 'published' ORDER BY program_type ASC, unit_code ASC"
            ).all();

            const list = (scholarshipRows || []) as any[];
            if (!profile) {
                return json({
                    success: true,
                    profile: null,
                    qualification_prefill: qual
                        ? { level: qual.level || "", degree: qual.degree || "", branch: qual.branch || "", majorField: qual.majorField || "" }
                        : null,
                    total_in_db: list.length,
                    data: [],
                });
            }

            const hasLicense = Boolean(Number(row?.has_license ?? 0));
            const matched = matchScholarshipsForProfile(list, profile, qual, hasLicense);
            return json({
                success: true,
                profile,
                total_in_db: list.length,
                data: matched,
            });
        }

        if (url.pathname === "/api/users/settings" && request.method === "PUT") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            const body = await readJson(request) as any;
            if (!body) return json({ success: false, message: "Invalid payload" }, { status: 400 });

            const updates = {
                settings_friends_online: !!body.friends_online,
                settings_streak_reminder: !!body.streak_reminder,
                settings_new_message: !!body.new_message,
                updated_at: new Date().toISOString()
            };
            await updateUser(env.DB, auth.userId, updates);
            
            const updatedUser = await getUserById(env.DB, auth.userId);
            return json({ success: true, data: sanitizeUser(updatedUser) });
        }

        // Stub missing routes to prevent 404 crashes
        if (url.pathname === "/api/users/stats" && request.method === "GET") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;

          try {
            const results = await listExamResultsByUser(env.DB, auth.userId);

            const totalExams = results.length;
            const totalScore = results.reduce((acc: number, curr: any) => acc + (Number(curr.score) || 0), 0);
            const totalQuestions = results.reduce((acc: number, curr: any) => acc + (Number(curr.total_score) || 0), 0);
            const timeTaken = results.reduce((acc: number, curr: any) => acc + (Number(curr.time_taken) || 0), 0);

            const gamesWon = results.filter((r: any) => {
              const sc = Number(r.score) || 0;
              const ts = Number(r.total_score) || 10;
              return sc >= ts * 0.8;
            }).length;

            const accuracy = totalQuestions > 0 ? Math.round((totalScore / totalQuestions) * 100) : 0;
            const avgAnswerTime = totalQuestions > 0 ? (timeTaken / totalQuestions).toFixed(1) : "0";
            
            const uniqueDays = new Set(results.map((r: any) => r.taken_at?.split('T')[0]).filter(Boolean)).size;

            return json({
              success: true,
              data: {
                totalExams,
                totalQuestions,
                totalScore,
                timeTaken,
                gamesWon,
                accuracy,
                avgAnswerTime,
                badgesEarned: 0,
                friendsCount: 0,
                daysActive: uniqueDays
              }
            });
          } catch (e) {
            return json({ success: false, message: "Server error" }, { status: 500 });
          }
        }

        // /api/users/stats/heatmap
        if (url.pathname === "/api/users/stats/heatmap" && request.method === "GET") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const urlObj = new URL(request.url);
          const periodStr = urlObj.searchParams.get("period");
          const period = periodStr === "all" ? 9999 : parseInt(periodStr || "7", 10);
          
          try {
            const results = await listExamResultsByUser(env.DB, auth.userId);
            
            const now = new Date();
            const cutoff = new Date(now.getTime() - period * 24 * 60 * 60 * 1000);
            
            // Map dates to counts
            const dateCounts: Record<string, number> = {};
            
            results.forEach((r: any) => {
              if (r.taken_at) {
                const dateObj = new Date(r.taken_at);
                if (dateObj >= cutoff) {
                  const dateStr = r.taken_at.split('T')[0];
                  dateCounts[dateStr] = (dateCounts[dateStr] || 0) + 1;
                }
              }
            });
            
            // Generate array for the last X days to fill missing dates with 0
            const heatmapData = [];
            const daysToGenerate = period === 9999 ? 365 : period; // Max 1 year for 'all'
            
            for (let i = daysToGenerate - 1; i >= 0; i--) {
              const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
              const dateStr = d.toISOString().split('T')[0];
              heatmapData.push({
                date: dateStr,
                value: dateCounts[dateStr] || 0
              });
            }

            return json({ success: true, data: heatmapData });
          } catch (e) {
            return json({ success: false, message: "Server error" }, { status: 500 });
          }
        }

        // /api/users/stats/radar
        if (url.pathname === "/api/users/stats/radar" && request.method === "GET") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          
          try {
            const results = await listExamResultsByUser(env.DB, auth.userId);
            
            const skillStats: Record<string, { score: number, full: number }> = {
              "ความสามารถทั่วไป": { score: 0, full: 0 },
              "ภาษาอังกฤษ": { score: 0, full: 0 },
              "กฎหมาย": { score: 0, full: 0 }
            };
            
            results.forEach((r: any) => {
              try {
                let sScores = r.skill_scores;
                if (typeof sScores === 'string') {
                  try { sScores = JSON.parse(sScores); } catch (e) {}
                }
                
                if (sScores && typeof sScores === 'object') {
                  Object.keys(sScores).forEach(sk => {
                    if (!skillStats[sk]) skillStats[sk] = { score: 0, full: 0 };
                    const item = sScores[sk];
                    if (typeof item === 'object' && item !== null) {
                      skillStats[sk].score += Number(item.score) || 0;
                      skillStats[sk].full += Number(item.total) || 0;
                    } else {
                      skillStats[sk].score += Number(item) || 0;
                      skillStats[sk].full += 1;
                    }
                  });
                } else if (r.subject_scores && typeof r.subject_scores === 'object') {
                  Object.keys(r.subject_scores).forEach(subj => {
                    if (!skillStats[subj]) skillStats[subj] = { score: 0, full: 0 };
                    const item = r.subject_scores[subj];
                    if (typeof item === 'object' && item !== null) {
                      skillStats[subj].score += Number(item.score) || 0;
                      skillStats[subj].full += Number(item.total) || 0;
                    } else {
                      skillStats[subj].score += Number(item) || 0;
                      skillStats[subj].full += 1;
                    }
                  });
                } else if (r.questions && Array.isArray(r.questions)) {
                  r.questions.forEach((q: any) => {
                    const sk = q.skill || q.category || q.subject || "ความสามารถทั่วไป";
                    if (!skillStats[sk]) skillStats[sk] = { score: 0, full: 0 };
                    skillStats[sk].full += 1;
                    if (q.is_correct) skillStats[sk].score += 1;
                  });
                }
              } catch (innerError) {
                console.error("Radar aggregation error for result", r, innerError);
              }
            });
            
            const radarData = Object.keys(skillStats).map(sk => {
              const stat = skillStats[sk];
              const fullMark = Math.max(stat.full, 1);
              const percentage = stat.full > 0 ? Math.round((stat.score / fullMark) * 100) : 0;
              return {
                subject: sk,
                score: percentage,
                fullMark: 100
              };
            });

            return json({ success: true, data: radarData });
          } catch (e) {
            return json({ success: false, message: "Server error" }, { status: 500 });
          }
        }
        // --- FRIENDS API ---
        if (url.pathname.startsWith("/api/friends")) {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const myId = auth.userId;
          

          if (url.pathname === "/api/friends/request" && request.method === "POST") {
             const body = await readJson(request) as any;
             const friendId = body.friendId;
             if (!friendId || friendId === myId) return json({ success: false, message: "Invalid friend ID" }, { status: 400 });
             
             const relations = await listFriendsByUser(env.DB, myId);
             
             const exists = relations.find((r: any) => (r.requester_id === myId && r.target_id === friendId) || (r.target_id === myId && r.requester_id === friendId));
             
             if (exists) return json({ success: false, message: "Request already exists or already friends" }, { status: 400 });
             
             const newReq = await createFriendRequest(env.DB, myId, friendId);
             return json({ success: true, data: newReq });
          }
          
          if (url.pathname === "/api/friends/accept" && request.method === "POST") {
             const body = await readJson(request) as any;
             const friendId = body.friendId;
             
             const tgts = await listFriendsByUser(env.DB, myId);
             const req = tgts.find((r: any) => r.requester_id === friendId && r.status === "pending");
             
             if (!req) return json({ success: false, message: "Request not found" }, { status: 404 });
             
             await updateFriend(env.DB, req.id, { status: "accepted" });
             return json({ success: true });
          }
          
          const removeMatch = url.pathname.match(/^\/api\/friends\/remove\/(.+)$/);
          if (removeMatch && request.method === "DELETE") {
             const friendId = removeMatch[1];
             const relations = await listFriendsByUser(env.DB, myId);
             
             const toDelete = [
                 ...relations.filter((r: any) => r.target_id === friendId || r.requester_id === friendId)
             ];
             
             for (const doc of toDelete) {
                 await deleteFriend(env.DB, doc.id);
             }
             return json({ success: true });
          }
          
          if (url.pathname === "/api/friends/list" && request.method === "GET") {
             const relations = await listFriendsByUser(env.DB, myId);
             
             const friendsList = [
                 ...relations.filter((r: any) => r.status === "accepted")
             ];
             const friendIds = friendsList.map((f: any) => f.requester_id === myId ? f.target_id : f.requester_id);
             
             const friendProfiles = await Promise.all(friendIds.map(async (fid: string) => {
                 const doc = await getUserById(env.DB, fid);
                 if (!doc) return null;
                 return { id: fid, display_name: doc.display_name, avatar: doc.avatar, level: doc.level };
             }));
             
             return json({ success: true, data: friendProfiles.filter(Boolean) });
          }
          
          if (url.pathname === "/api/friends/pending" && request.method === "GET") {
             const tgts = await listFriendsByUser(env.DB, myId);
             const pendingList = tgts.filter((r: any) => r.status === "pending");
             
             const pendingProfiles = await Promise.all(pendingList.map(async (f: any) => {
                 const doc = await getUserById(env.DB, f.requester_id);
                 if (!doc) return null;
                 return { id: f.requester_id, display_name: doc.display_name, avatar: doc.avatar, level: doc.level, request_id: f.id };
             }));
             
             return json({ success: true, data: pendingProfiles.filter(Boolean) });
          }
          
          const checkMatch = url.pathname.match(/^\/api\/friends\/check\/(.+)$/);
          if (checkMatch && request.method === "GET") {
             const friendId = checkMatch[1];
             const relations = await listFriendsByUser(env.DB, myId);
             
             const r1 = relations.find((r: any) => r.requester_id === myId && r.target_id === friendId);
             const r2 = relations.find((r: any) => r.target_id === myId && r.requester_id === friendId);
             
             if (r1) {
                 return json({ success: true, status: r1.status === "accepted" ? "friends" : "sent" });
             } else if (r2) {
                 return json({ success: true, status: r2.status === "accepted" ? "friends" : "received" });
             } else {
                 return json({ success: true, status: "none" });
             }
          }
          
          return json({ success: false, message: "Not found in friends API" }, { status: 404 });
        }

        // /api/users/claim-streak
        if (url.pathname === "/api/users/claim-streak" && request.method === "POST") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;

          try {
            const userDoc = await getUserById(env.DB, auth.userId);
            if (!userDoc) return json({ success: false, message: "User not found" }, { status: 404 });

            const now = new Date();
            const todayStr = now.toISOString().split("T")[0];
            
            const lastClaimDateStr = userDoc.last_claim_date;
            
            if (lastClaimDateStr === todayStr) {
              return json({ success: false, message: "Already claimed today", data: { xpGained: 0 } });
            }

            let newStreak = 1;
            if (lastClaimDateStr) {
              const yesterday = new Date(now);
              yesterday.setDate(yesterday.getDate() - 1);
              const yesterdayStr = yesterday.toISOString().split("T")[0];
              
              if (lastClaimDateStr === yesterdayStr) {
                newStreak = (Number(userDoc.streak_count) || 0) + 1;
              }
            }

            const xpGained = (newStreak % 7 === 0) ? 100 : 10;
            const currentXp = (Number(userDoc.xp) || 0) + xpGained;
            const currentLevel = userDoc.level || 1;
            const newLevel = Math.floor((1 + Math.sqrt(1 + 4 * (currentXp / 1000))) / 2);

            const updates: any = {
              streak_count: newStreak,
              last_claim_date: todayStr,
              xp: currentXp
            };

            if (newLevel > currentLevel) {
              updates.level = newLevel;
            }

            await updateUser(env.DB, auth.userId, updates);

            return json({
              success: true,
              data: {
                xpGained,
                newStreak,
                newTotalXp: currentXp,
                levelUp: newLevel > currentLevel ? newLevel : null
              }
            });
          } catch (e) {
            return json({ success: false, message: "Server error" }, { status: 500 });
          }
        }
        
        if (url.pathname === "/api/payments/plans" && request.method === "GET") {
          try {
            const results = await listPaymentPlans(env.DB);
            results.sort((a: any, b: any) => (a.price || 0) - (b.price || 0));
            return json({ success: true, plans: results });
          } catch (e) {
            return json({ success: false, plans: [] });
          }
        }

        
        if (url.pathname === "/api/payments/create-checkout-session" && request.method === "POST") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          
          if (!env.STRIPE_SECRET_KEY) {
             return json({ success: false, message: "Stripe not configured" }, { status: 500 });
          }

          try {
            const body = await request.json() as any;
            const { planId, amount, type } = body;

            // Optional: verify plan
            const planDoc: any = await getPaymentPlanById(env.DB, planId);
            if (!planDoc) {
              return json({ success: false, message: "Plan not found" }, { status: 404 });
            }

            const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
              apiVersion: "2024-04-10" as any
            });

            // Calculate duration
            const durationDays = planDoc.duration_days || 30; // Default to 30 if missing

            // Fetch user for email autofill
            const userDoc: any = await getUserById(env.DB, auth.userId);
            let userEmail = userDoc?.email;
            if (!userEmail || !userEmail.includes('@') || !userEmail.includes('.')) {
                userEmail = `user_${auth.userId}@preexam.online`;
            }

            const reqOrigin = request.headers.get("origin");
            const safeOrigin = (reqOrigin && /^https?:\/\//i.test(reqOrigin) ? reqOrigin : url.origin).replace(/\/+$/, "");

            const session = await stripe.checkout.sessions.create({
              customer_email: userEmail,
              payment_method_types: ['promptpay'],
              line_items: [
                {
                  price_data: {
                    currency: 'thb',
                    product_data: {
                      name: planDoc.name,
                      description: `Subscription for ${durationDays} days`,
                    },
                    unit_amount: Math.round(planDoc.price * 100), // Stripe expects amount in smallest currency unit (satang)
                  },
                  quantity: 1,
                },
              ],
              mode: 'payment',
              success_url: `${safeOrigin}/pricing?success=true&session_id={CHECKOUT_SESSION_ID}`,
              cancel_url: `${safeOrigin}/pricing?canceled=true`,
              metadata: {
                userId: auth.userId,
                planId: planId,
                durationDays: String(durationDays),
                type: type || 'subscription'
              }
            });

            // Create pending transaction to track
            const transactionData = {
              id: crypto.randomUUID(),
              user_id: auth.userId,
              plan_id: planId,
              amount: planDoc.price,
              payment_method: 'promptpay',
              status: 'pending',
              type: type || 'subscription',
              session_id: session.id,
              created_at: new Date().toISOString()
            };
            await createTransaction(env.DB, transactionData);

            return json({ url: session.url });
          } catch (e: any) {
            console.error("Stripe error:", e);
            return json({ success: false, message: e.message }, { status: 500 });
          }
        }

        if (url.pathname === "/api/payments/verify-session" && request.method === "POST") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;

          if (!env.STRIPE_SECRET_KEY) {
            return json({ success: false, message: "Stripe not configured" }, { status: 500 });
          }

          try {
            const body = await readJson(request) as any;
            const sessionId = String(body?.sessionId || body?.session_id || "").trim();
            if (!sessionId || !sessionId.startsWith("cs_")) {
              return json({ success: false, message: "Invalid sessionId" }, { status: 400 });
            }

            const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
              apiVersion: "2024-04-10" as any
            });

            const session = await stripe.checkout.sessions.retrieve(sessionId);
            const sessionUserId = String(session?.metadata?.userId || "");
            if (!sessionUserId || sessionUserId !== String(auth.userId)) {
              return json({ success: false, message: "Forbidden" }, { status: 403 });
            }

            if (session.payment_status === "paid") {
              await fulfillStripeCheckoutSession(env, session, stripe);
              const freshUser = await getUserById(env.DB, auth.userId);
              const syncedUser = await syncUserPremiumExpiry(env.DB, freshUser);
              return json({ success: true, paid: true, user: sanitizeUser(syncedUser) });
            }

            return json({ success: true, paid: false, payment_status: session.payment_status });
          } catch (e: any) {
            console.error("Verify session error:", e);
            return json({ success: false, message: e.message || "Failed to verify session" }, { status: 500 });
          }
        }

        if (url.pathname === "/api/payments/history" && request.method === "GET") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          try {
             const history = await listPayments(env.DB, auth.userId, 50);
             return json({ success: true, history });
          } catch (e: any) {
             return json({ success: false, message: e.message }, { status: 500 });
          }
        }

        if (url.pathname === "/api/payments/checkout" && request.method === "POST") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          
          try {
            const body = await request.json();
            const { plan_id, payment_method } = body as any;
            
            const planDoc: any = await getPaymentPlanById(env.DB, plan_id);
            if (!planDoc) {
              return json({ success: false, message: "Plan not found" }, { status: 404 });
            }

            const transactionData = {
              id: crypto.randomUUID(),
              user_id: auth.userId,
              plan_id,
              amount: planDoc.price,
              payment_method: payment_method || 'transfer_slip',
              status: 'pending',
              type: 'subscription',
              created_at: new Date().toISOString()
            };

            await createTransaction(env.DB, transactionData);

            return json({ success: true, transaction: transactionData });
          } catch (e: any) {
            return json({ success: false, message: e.message }, { status: 500 });
          }
        }

        if (url.pathname === "/api/payments/upload-slip" && request.method === "POST") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          if (!env.BUCKET) return json({ success: false, error: "R2 bucket not configured" }, { status: 500 });

          try {
            const formData = await request.formData();
            const slip = formData.get("slip");
            const transactionId = String(formData.get("transaction_id") || "").trim();

            if (!slip || typeof slip === "string") {
              return json({ success: false, message: "Slip file is required" }, { status: 400 });
            }
            if (!transactionId) {
              return json({ success: false, message: "transaction_id is required" }, { status: 400 });
            }

            const existingTx = await env.DB
              .prepare("SELECT id, user_id, session_id FROM transactions WHERE id = ? LIMIT 1")
              .bind(transactionId)
              .first<{ id: string; user_id?: string | null; session_id?: string | null }>();

            if (existingTx?.user_id && String(existingTx.user_id) !== String(auth.userId)) {
              return json({ success: false, message: "Forbidden" }, { status: 403 });
            }

            const rawName = slip.name || "slip.png";
            const ext = rawName.includes(".") ? (rawName.split(".").pop() || "png").toLowerCase() : "png";
            const key = `uploads/slips/${transactionId}-${Date.now()}.${ext}`;
            await env.BUCKET.put(key, await slip.arrayBuffer(), {
              httpMetadata: { contentType: slip.type || "image/png" }
            });

            const slipUrl = `/api/media/${encodeURIComponent(key)}`;
            const updatedAt = new Date().toISOString();

            try {
              await env.DB
                .prepare("UPDATE transactions SET slip_url = ?, updated_at = ? WHERE id = ?")
                .bind(slipUrl, updatedAt, transactionId)
                .run();
            } catch {
              try {
                await env.DB
                  .prepare("UPDATE transactions SET receipt_url = ?, updated_at = ? WHERE id = ?")
                  .bind(slipUrl, updatedAt, transactionId)
                  .run();
              } catch {
                let meta: Record<string, any> = {};
                try {
                  if (existingTx?.session_id) meta = JSON.parse(String(existingTx.session_id));
                } catch {}
                meta.slip_url = slipUrl;
                await env.DB
                  .prepare("UPDATE transactions SET session_id = ?, updated_at = ? WHERE id = ?")
                  .bind(JSON.stringify(meta), updatedAt, transactionId)
                  .run();
              }
            }

            return json({
              success: true,
              url: slipUrl,
              transaction: { id: transactionId, slip_url: slipUrl },
            });
          } catch (e: any) {
            return json({ success: false, message: e.message || "Slip upload failed" }, { status: 500 });
          }
        }

        const adminPlanMatch = url.pathname.match(/^\/api\/admin\/payments\/plans\/([^\/]+)$/);
        if (adminPlanMatch) {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          
          const id = decodeURIComponent(adminPlanMatch[1]);
          if (request.method === "PUT") {
            const body = await request.json();
            await updatePaymentPlan(env.DB, id, { ...(body as any), updated_at: new Date().toISOString() });
            return json({ success: true });
          }
          if (request.method === "DELETE") {
            await deletePaymentPlan(env.DB, id);
            return json({ success: true });
          }
        } else if (url.pathname === "/api/admin/payments/plans") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;

          if (request.method === "GET") {
            try {
              const results = await listPaymentPlans(env.DB);
              return json({ success: true, plans: results });
            } catch(e) {
              return json({ success: true, plans: [] });
            }
          }
          if (request.method === "POST") {
            const body = await request.json() as any;
            const planData = await createPaymentPlan(env.DB, { ...body, id: crypto.randomUUID(), created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
            return json({ success: true, plan: planData });
          }
        }

const assetMatch = url.pathname.match(/^\/api\/assets\/([^\/]+)$/);
if (assetMatch) {
  const id = decodeURIComponent(assetMatch[1]);
  if (request.method === "DELETE") {
    const auth = await requireAuthUserId(request, env);
    if ("error" in auth) return auth.error;
    await deleteAsset(env.DB, id);
    return json({ success: true });
  }
  if (request.method === "PUT") {
    const auth = await requireAuthUserId(request, env);
    if ("error" in auth) return auth.error;
    const body = await request.json() as any;
    const assetData = await updateAsset(env.DB, id, body);
    return json({ success: true, data: assetData });
  }
} else if (url.pathname === "/api/assets") {
  if (request.method === "GET") {
    try {
      const results = await listAssets(env.DB);
      return json({ success: true, data: results });
    } catch(e) {
      return json({ success: true, data: [] });
    }
  }
  if (request.method === "POST") {
    const auth = await requireAuthUserId(request, env);
    if ("error" in auth) return auth.error;
    const body = await request.json() as any;
    const assetData = await createAsset(env.DB, { ...body, id: crypto.randomUUID(), created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
    return json({ success: true, data: assetData });
  }
}

if (url.pathname === "/api/proxy") {
  if (request.method === "GET") {
    const targetUrl = url.searchParams.get("url");
    if (!targetUrl) return json({ error: "Missing URL" }, { status: 400 });
    
    try {
      const response = await fetch(targetUrl);
      const data = await response.text();
      return new Response(data, {
        headers: {
          "Content-Type": response.headers.get("Content-Type") || "application/json",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Access-Control-Allow-Headers": "*"
        }
      });
    } catch (e) {
      return json({ error: "Failed to fetch" }, { status: 500 });
    }
  }
}


if (url.pathname === "/api/admin/settings") {
  const auth = await requireAuthUserId(request, env);
  if ("error" in auth) return auth.error;
  if (request.method === "GET") {
    try {
      const settings = await getSystemConfig(env.DB, "general_settings");
      return json({ success: true, settings: settings || {} });
    } catch (e) {
      return json({ success: true, settings: {} });
    }
  }
  if (request.method === "PUT") {
    const body = await request.json() as any;
    await upsertSystemConfig(env.DB, "general_settings", body);
    return json({ success: true, settings: body });
  }
}

if (url.pathname === "/api/public/settings") {
  if (request.method === "GET") {
    try {
      const settings = await getSystemConfig(env.DB, "general_settings");
      return json({ success: true, settings: settings || {} });
    } catch (e) {
      return json({ success: true, settings: {} });
    }
  }
}

if (url.pathname === "/api/legal/policy") {
  if (request.method === "GET") {
    try {
      const policy = await getSystemConfig(env.DB, "privacy_policy");
      return json({ success: true, content: policy?.content || "" });
    } catch (e: any) {
      return json({ success: false, error: e.message || String(e) }, { status: 500 });
    }
  }
  if (request.method === "PUT" || request.method === "POST") {
    try {
      const auth = await requireAuthUserId(request, env);
      if ("error" in auth) return auth.error;
      const body: any = await request.json();
      await upsertSystemConfig(env.DB, "privacy_policy", { content: body.content });
      return json({ success: true, message: "Policy updated" });
    } catch (e: any) {
      return json({ success: false, error: e.message || String(e) }, { status: 500 });
    }
  }
}
        if (url.pathname === "/api/groups") return json({ success: true, groups: [] });
        if (url.pathname === "/api/community/tags/trending") return json([]);
        const cleanPathname = url.pathname.replace(/\/$/, "");
        if (cleanPathname === "/api/business" && request.method === "GET") {
            try {
                const search = url.searchParams.get("search");
                const category = url.searchParams.get("category");

                let businesses = await listBusinesses(env.DB, 50);

                if (category) {
                    businesses = businesses.filter((b: any) => b.category === category);
                }
                if (search) {
                    const searchLower = search.toLowerCase();
                    businesses = businesses.filter((b: any) => 
                        (b.name && b.name.toLowerCase().includes(searchLower)) || 
                        (b.tagline && b.tagline.toLowerCase().includes(searchLower))
                    );
                }

                return json({ success: true, businesses });
            } catch (err) {
                return json({ success: false, message: 'Error fetching businesses.', error: String(err) }, { status: 500 });
            }
        }
        
        if (cleanPathname === "/api/business" && (request.method === "POST" || request.method === "PUT")) {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            
            try {
                const body: any = await request.json();
                
                // Check if user already has a business page
                const business = await getBusinessByOwner(env.DB, auth.userId);
                
                if (request.method === "POST") {
                    if (business) {
                        return json({ success: false, message: 'User already has a business page.' }, { status: 400 });
                    }
                    
                    const businessData: any = {
                        owner_uid: auth.userId,
                        name: body.name || '',
                        tagline: body.tagline || null,
                        category: body.category || null,
                        contact_link: body.contact_link || null,
                        contact_line_id: body.contact_line_id || null,
                        contact_facebook_url: body.contact_facebook_url || null,
                        status: 'approved',
                        stats: { followers: 0, views: 0, rating_avg: 0, rating_count: 0 },
                        created_at: new Date().toISOString(),
                        updated_at: new Date().toISOString()
                    };
                    
                    const createdBusiness = await createBusiness(env.DB, businessData);
                    return json({ success: true, business: createdBusiness }, { status: 201 });
                } else {
                    // PUT request
                    if (!business) {
                        return json({ success: false, message: 'Business not found.' }, { status: 404 });
                    }
                    
                    const docId = business.id;
                    const updateData: any = { updated_at: new Date().toISOString() };
                    if (body.name !== undefined) updateData.name = body.name;
                    if (body.tagline !== undefined) updateData.tagline = body.tagline;
                    if (body.about !== undefined) updateData.about = body.about;
                    if (body.category !== undefined) updateData.category = body.category;
                    if (body.contact_link !== undefined) updateData.contact_link = body.contact_link;
                    if (body.contact_line_id !== undefined) updateData.contact_line_id = body.contact_line_id;
                    if (body.contact_facebook_url !== undefined) updateData.contact_facebook_url = body.contact_facebook_url;
                    if (body.logo_image !== undefined) updateData.logo_image = body.logo_image;
                    if (body.cover_image !== undefined) updateData.cover_image = body.cover_image;
                    
                    const updated = await updateBusiness(env.DB, docId, updateData);
                    return json({ success: true, message: "Business updated successfully", business: updated });
                }
            } catch (err) {
                return json({ success: false, message: "Error processing business.", error: String(err) }, { status: 500 });
            }
        }

        if (url.pathname === "/api/business/feed" && request.method === "GET") {
            try {
                // Fetch recent posts
                const posts = await listBusinessPosts(env.DB, undefined, 50);

                // Attach business details (name, logo_image)
                const businessIds = Array.from(new Set(posts.map((p: any) => p.business_id).filter(Boolean)));
                const businessesMap = new Map();
                for (const bid of businessIds) {
                    const b = await getBusinessById(env.DB, String(bid));
                    if (b) businessesMap.set(String(bid), b);
                }

                const feed = posts.map((p: any) => {
                    const b = businessesMap.get(p.business_id);
                    return {
                        ...p,
                        business_name: b ? b.name : 'Unknown Business',
                        business_logo: b ? b.logo_image : null
                    };
                });

                return json({ success: true, feed });
            } catch (err) {
                return json({ success: true, feed: [] }); // Fallback to empty if table missing
            }
        }

        if (url.pathname === "/api/business/my-business" && request.method === "GET") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            
            try {
                const business = await getBusinessByOwner(env.DB, auth.userId);
                if (!business) {
                    return json({ success: false, message: 'Business not found.' }, { status: 404 });
                }
                
                return json({ success: true, business });
            } catch (err) {
                return json({ success: false, message: "Error fetching business.", error: String(err) }, { status: 500 });
            }
        }
        if (url.pathname === "/api/business/my-business" && request.method === "DELETE") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            
            try {
                // Find the business owned by the user
                const business = await getBusinessByOwner(env.DB, auth.userId);
                if (business) await deleteBusiness(env.DB, business.id);
                return json({ success: true, message: "Business page deleted" });
            } catch (err) {
                return json({ success: false, message: "Error deleting business", error: String(err) }, { status: 500 });
            }
        }
        if (url.pathname === "/api/ads/stats/daily-burn" && request.method === "GET") {
            return json([]);
        }
        if (url.pathname === "/api/ads/dashboard" && request.method === "GET") {
            return json({ activeAds: 0, totalViews: 0, totalClicks: 0, totalSpent: 0, dailyStats: [] });
        }
        if (url.pathname === "/api/ads/wallet" && request.method === "GET") {
            return json({ balance: 0, currency: 'THB', businessName: 'Business Name' });
        }
        if (url.pathname === "/api/business/inbox" && request.method === "GET") {
            return json({ success: true, conversations: [] }); // Inbox was new api shape
        }
        if (url.pathname === "/api/ads/my-ads" && request.method === "GET") {
            return json([]);
        }
        if (url.pathname === "/api/ads/wallet/transactions" && request.method === "GET") {
            return json([]);
        }

        if (url.pathname === "/api/business/posts" && request.method === "GET") {
            try {
                const businessId = url.searchParams.get("business_id");
                if (!businessId) return json({ success: false, message: 'business_id is required' }, { status: 400 });

                // Try fetching from business_posts collection, fallback to empty
                const posts = await listBusinessPosts(env.DB, businessId, 50);

                return json({ success: true, posts });
            } catch (err) {
                // If collection doesn't exist or fails, return empty array
                return json({ success: true, posts: [] });
            }
        }

        const businessMatch = url.pathname.match(/^\/api\/business\/([a-zA-Z0-9_:-]+)$/);
        if (businessMatch && request.method === "GET") {
            try {
                const id = businessMatch[1];
                const business = await getBusinessById(env.DB, id);
                if (!business) {
                    return json({ success: false, message: 'Business not found.' }, { status: 404 });
                }
                return json({ success: true, business });
            } catch (err) {
                return json({ success: false, message: 'Error fetching business.', error: String(err) }, { status: 500 });
            }
        }

        if (url.pathname === "/api/users/leaderboard") return json({ success: true, leaderboard: [] });
                                        
        if (url.pathname === "/api/ads/admin/stats" && request.method === "GET") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            
            try {
                // Total revenue from ad_transactions
                const { results: revRes } = await env.DB.prepare("SELECT SUM(amount) as total FROM ad_transactions WHERE type='topup'").all();
                const totalRevenue = revRes[0]?.total || 0;
                
                // Active sponsors
                const { results: sponsorRes } = await env.DB.prepare("SELECT COUNT(*) as count FROM businesses WHERE status='approved'").all();
                const activeSponsors = sponsorRes[0]?.count || 0;
                
                // Total views
                const { results: viewRes } = await env.DB.prepare("SELECT SUM(views) as total FROM ads").all();
                const totalViews = viewRes[0]?.total || 0;
                
                // Revenue trend (mocking daily trend based on last 7 days of transactions if possible, or fallback)
                const revenueTrend = [
                    { date: 'Mon', revenue: 0 },
                    { date: 'Tue', revenue: 0 },
                    { date: 'Wed', revenue: 0 },
                    { date: 'Thu', revenue: 0 },
                    { date: 'Fri', revenue: 0 },
                    { date: 'Sat', revenue: 0 },
                    { date: 'Sun', revenue: totalRevenue }
                ];
                
                return json({ success: true, totalRevenue, activeSponsors, totalViews, revenueTrend });
            } catch(e) {
                return json({ success: false, error: String(e) }, { status: 500 });
            }
        }

        if (url.pathname === "/api/ads/admin/sponsors" && request.method === "GET") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            
            try {
                const { results } = await env.DB.prepare(`
                    SELECT b.id, b.name as businessName, b.contact_line_id as contact, b.balance, b.total_spent as totalSpent, b.status, b.created_at as joinDate,
                    (SELECT COUNT(*) FROM ads WHERE business_id = b.id AND status='active') as activeAds
                    FROM businesses b ORDER BY b.created_at DESC
                `).all();
                return json(results);
            } catch(e) {
                return json({ success: false, error: String(e) }, { status: 500 });
            }
        }

        if (url.pathname === "/api/ads/admin/pending" && request.method === "GET") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            
            try {
                const { results } = await env.DB.prepare(`
                    SELECT a.id, b.name as sponsorName, a.title, a.content, a.target_url as targetUrl, a.placement as type, a.budget, a.cpc, a.max_views as maxViews, a.created_at as submittedAt, a.status 
                    FROM ads a
                    LEFT JOIN businesses b ON a.business_id = b.id
                    WHERE a.status = 'pending'
                `).all();
                return json(results);
            } catch(e) {
                return json({ success: false, error: String(e) }, { status: 500 });
            }
        }

        if (url.pathname === "/api/ads/admin/config" && request.method === "GET") {
            try {
                const { results } = await env.DB.prepare("SELECT value FROM system_config WHERE key = 'ads_config'").all();
                if (results.length > 0 && results[0].value) {
                    return json(JSON.parse(String(results[0].value)));
                }
                return json({ communityViewCost: 0.1, communityClickCost: 5.0, newsViewCost: 0.15, newsClickCost: 6.0, resultViewCost: 0.2, resultClickCost: 8.0, inFeedFrequency: 10, adSenseBackupId: '', examResultSlotId: '', homeSlotId: '' });
            } catch(e) {
                return json({ success: false, error: String(e) }, { status: 500 });
            }
        }

        if (url.pathname === "/api/support/admin/tickets") {
            try {
                const results = await listTickets(env.DB);
                return json({ success: true, data: results });
            } catch (e) {
                return json({ success: false, data: [] });
            }
        }
        if (url.pathname === "/api/admin/backups") return json([]);
        if (url.pathname === "/api/admin/backups/logs") return json([]);
        if (url.pathname === "/api/support/tickets" && request.method === "POST") {
            try {
                const body = await readJson(request) as any;
                const auth = await requireAuthUserId(request, env);
                const userId = ("error" in auth) ? 'anonymous' : auth.userId;
                
                const ticket_id = Math.floor(Math.random() * 1000000).toString().padStart(6, '0');
                const ticketData = {
                    id: ticket_id,
                    ticket_id: ticket_id,
                    subject: body?.subject || 'แจ้งปัญหา',
                    description: body?.description || 'ไม่มีรายละเอียด',
                    category: body?.category || 'general',
                    attachment_url: body?.attachment_url || null,
                    status: 'open',
                    user_id: userId,
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString()
                };
                
                const created = await createTicket(env.DB, ticketData);
                return json({ success: true, data: created });
            } catch (e) {
                return json({ success: false, message: "Failed to create ticket" }, { status: 500 });
            }
        }

        if (url.pathname === "/api/support/tickets/my" && request.method === "GET") {
            try {
                const auth = await requireAuthUserId(request, env);
                if ("error" in auth) return auth.error;
                
                const results = await listTickets(env.DB, auth.userId);
                
                results.sort((a: any, b: any) => {
                  const tA = a.created_at ? new Date(a.created_at).getTime() : 0;
                  const tB = b.created_at ? new Date(b.created_at).getTime() : 0;
                  return tB - tA;
                });
                
                return json({ success: true, data: results });
            } catch (e) {
                return json({ success: false, data: [] });
            }
        }

        const ticketMatch = url.pathname.match(/^\/api\/support\/tickets\/([a-zA-Z0-9_-]+)$/);
        if (ticketMatch && request.method === "GET") {
            try {
                const ticketId = ticketMatch[1];
                const ticket = await getTicketById(env.DB, ticketId);
                if (!ticket) return json({ success: false, message: "Ticket not found" }, { status: 404 });
                
                const messages = await listTicketMessages(env.DB, ticketId);
                
                ticket.messages = messages || [];
                return json({ success: true, data: ticket });
            } catch (e) {
                return json({ success: false, message: "Server error" }, { status: 500 });
            }
        }

        const ticketStatusMatch = url.pathname.match(/^\/api\/support\/tickets\/([a-zA-Z0-9_-]+)\/status$/);
        if (ticketStatusMatch && request.method === "PATCH") {
            try {
                const auth = await requireAuthUserId(request, env);
                if ("error" in auth) return auth.error;
                
                const ticketId = ticketStatusMatch[1];
                const body = await readJson(request) as any;
                
                await updateTicket(env.DB, ticketId, {
                    status: body.status,
                    updated_at: new Date().toISOString()
                });
                
                return json({ success: true, message: "Status updated" });
            } catch (e) {
                return json({ success: false, message: "Failed to update status" }, { status: 500 });
            }
        }

        const ticketMessageMatch = url.pathname.match(/^\/api\/support\/tickets\/([a-zA-Z0-9_-]+)\/messages$/);
        if (ticketMessageMatch && request.method === "POST") {
            try {
                const auth = await requireAuthUserId(request, env);
                const userId = ("error" in auth) ? 'anonymous' : auth.userId;
                const ticketId = ticketMessageMatch[1];
                const body = await readJson(request) as any;
                
                const messageData = {
                    message: body.message,
                    user_id: userId,
                    is_admin: body.is_admin || body.is_internal_note || false,
                    is_internal_note: body.is_internal_note || false,
                    created_at: new Date().toISOString()
                };
                
                const created = await createTicketMessage(env.DB, ticketId, messageData);
                
                // Update ticket updated_at
                await updateTicket(env.DB, ticketId, {
                    updated_at: new Date().toISOString()
                });
                
                return json({ success: true, data: created });
            } catch (e) {
                console.error("Add message error:", e);
                return json({ success: false, message: "Failed to add message" }, { status: 500 });
            }
        }
        if (url.pathname === "/api/admin/ads/pending") return json([]);
        if (url.pathname === "/api/news/sources/all") {
            const { results } = await env.DB.prepare("SELECT * FROM news_sources ORDER BY name ASC").all();
            return json({ success: true, data: results || [] });
        }


        const adminUserLogsMatch = url.pathname.match(/^\/api\/admin\/users\/([a-zA-Z0-9_-]+)\/logs$/);
        if (adminUserLogsMatch && request.method === "GET") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const userId = adminUserLogsMatch[1];

          const fetchLogs = async (value: any) => {
            const rawUserId = value?.stringValue ?? value?.integerValue ?? value;
            const { results: results1 } = await env.DB
              .prepare("SELECT * FROM system_logs WHERE user_id = ? ORDER BY datetime(created_at) DESC LIMIT 10")
              .bind(String(rawUserId))
              .all();
              
            const { results: results2 } = await env.DB
              .prepare("SELECT doc_id as id, json_extract(data, '$.action') as action, json_extract(data, '$.user_id') as user_id, json_extract(data, '$.details') as details, json_extract(data, '$.created_at') as created_at FROM firestore_documents WHERE collection_path = 'system_logs' AND json_extract(data, '$.user_id') = ? ORDER BY datetime(created_at) DESC LIMIT 10")
              .bind(String(rawUserId))
              .all();

            const combined = [...(results1 || []), ...(results2 || [])].sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()).slice(0, 10);
            return combined;
          };

          const logsA = await fetchLogs({ stringValue: userId });
          const numericId = /^[0-9]+$/.test(userId) ? userId : null;
          const logsB = numericId ? await fetchLogs({ integerValue: numericId }) : [];

          const merged = new Map<string, any>();
          for (const l of [...logsA, ...logsB]) {
            const key = String((l as any).doc_id || (l as any).id || "");
            if (!key) continue;
            merged.set(key, l);
          }
          const logs = Array.from(merged.values()).sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()).slice(0, 10);
          
          return json({ success: true, logs });
        }

        const adminUserHistoryMatch = url.pathname.match(/^\/api\/admin\/users\/([a-zA-Z0-9_-]+)\/history$/);
        if (adminUserHistoryMatch && request.method === "GET") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const id = adminUserHistoryMatch[1];
          const userDoc = await getUserById(env.DB, id);
          if (!userDoc) return json({ message: "User not found" }, { status: 404 });
          const examHistory = await listExamResultsByUser(env.DB, id, 20);
          const paymentHistory = await listPayments(env.DB, id, 10);
          return json({ success: true, user: userDoc, examHistory, paymentHistory });
        }

        const adminUserStatusMatch2 = url.pathname.match(/^\/api\/admin\/users\/([a-zA-Z0-9_-]+)\/status$/);
        if (adminUserStatusMatch2 && request.method === "PUT") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const body = await request.json() as any;
          await updateUser(env.DB, adminUserStatusMatch2[1], { status: body.status });
          return json({ success: true });
        }

        const adminUserPermMatch = url.pathname.match(/^\/api\/admin\/users\/([a-zA-Z0-9_-]+)\/permissions$/);
        if (adminUserPermMatch && request.method === "PUT") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const body = await request.json() as any;
          await updateUser(env.DB, adminUserPermMatch[1], { admin_permissions: body.permissions });
          return json({ success: true });
        }

        const adminUserUpdateMatch = url.pathname.match(/^\/api\/admin\/users\/([a-zA-Z0-9_-]+)$/);
        if (adminUserUpdateMatch && request.method === "PUT") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const body = await request.json() as any;
          await updateUser(env.DB, adminUserUpdateMatch[1], body);
          return json({ success: true });
        }

        if (url.pathname === "/api/admin/messages" && request.method === "GET") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            try {
                const { results: messages } = await env.DB.prepare("SELECT * FROM contact_messages ORDER BY datetime(created_at) DESC LIMIT 50").all();
                
                const formattedMessages = messages.map((doc: any) => ({
                    id: doc.id,
                    type: doc.type || (doc.user_id ? 'User' : 'Visitor'),
                    subject: doc.subject || 'No Subject',
                    from: doc.email || doc.name || 'Unknown',
                    content: doc.message || doc.content || '',
                    is_read: doc.is_read || false,
                    created_at: doc.created_at
                }));
                return json(formattedMessages);
            } catch (e: any) {
                // If missing index, fetch without order
                try {
                    const { results: messages } = await env.DB.prepare("SELECT * FROM contact_messages LIMIT 50").all();
                    const formattedMessages = messages.map((doc: any) => ({
                        id: doc.id,
                        type: doc.type || (doc.user_id ? 'User' : 'Visitor'),
                        subject: doc.subject || 'No Subject',
                        from: doc.email || doc.name || 'Unknown',
                        content: doc.message || doc.content || '',
                        is_read: doc.is_read || false,
                        created_at: doc.created_at
                    }));
                    return json(formattedMessages.sort((a: any, b: any) => {
                        const aSec = a.created_at?._seconds || 0;
                        const bSec = b.created_at?._seconds || 0;
                        return bSec - aSec;
                    }));
                } catch (err) {
                    return json({ error: "failed to fetch messages" }, { status: 500 });
                }
            }
        }

        if (url.pathname === "/api/admin/messages/broadcast" && request.method === "POST") {
            const auth = await requireAuthUserId(request, env);
            if ("error" in auth) return auth.error;
            return json({ success: true, message: 'Broadcast sent' });
        }

        if (url.pathname === "/api/admin/users" && request.method === "GET") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;

          const users = await listUsers(env.DB, 10000);
          return json(users);
        }

        if (url.pathname === "/api/admin/seasons" && request.method === "GET") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          try {
            const seasons = await listSeasons(env.DB);
            return json({ success: true, data: seasons });
          } catch(e) {
            // If the collection doesn't exist or missing index, return empty array
            return json({ success: true, data: [] });
          }
        }

        if (url.pathname === "/api/admin/seasons" && request.method === "POST") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const body = (await readJson(request)) as any;
          
          // Deactivate all old seasons
          await completeActiveSeasons(env.DB, new Date().toISOString());

          const id = body.id || String(new Date().getFullYear());
          const newSeason = await createSeason(env.DB, {
            id,
            name: body.name || `Season ${id}`,
            start_date: new Date().toISOString(),
            status: "active",
            responsible_admin_id: body.responsible_admin_id || auth.userId,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          });
          
          return json({ success: true, data: newSeason });
        }

        const seasonMatch = url.pathname.match(/^\/api\/admin\/seasons\/([a-zA-Z0-9_-]+)$/);
        if (seasonMatch && request.method === "PUT") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const id = seasonMatch[1];
          const body = (await readJson(request)) as any;
          const season = await getSeasonById(env.DB, id);
          if (!season) return json({ success: false, message: "Season not found" }, { status: 404 });
          await updateSeason(env.DB, id, { ...body, updated_at: new Date().toISOString() });
          return json({ success: true });
        }
        if (url.pathname === "/api/admin/businesses" && request.method === "GET") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const businesses = await listBusinesses(env.DB, 100);
          businesses.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
          return json(businesses);
        }
        if (url.pathname === "/api/admin/threads" && request.method === "GET") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const threads = await listThreads(env.DB, 100);
          return json({ threads, pagination: { page: 1, totalPages: 1, total: threads.length } });
        }
        if (url.pathname === "/api/admin/migrate-news" && request.method === "POST") {
            const auth = await requireAdmin(request, env);
            if ("error" in auth) return auth.error;
            return json({ success: true, message: "News already runs on D1." });
        }
        if (url.pathname === "/api/admin/scraper/start" && request.method === "POST") {
            mockScraperRunning = true;
            const addLog = (msg: string) => {
                const now = new Date().toLocaleString("en-GB", { timeZone: "Asia/Bangkok" });
                mockScraperLogs.push(`[${now}] ${msg}`);
            };
            mockScraperLogs = [];
            addLog('[System] Initiating Real OCSC Scraper job...');
            addLog('[System] Connecting to data source (job.ocsc.go.th)...');

            const runScraper = async () => {
                try {
                    await runOcscScraperJob(env, addLog);
                } finally {
                    mockScraperRunning = false;
                }
            };

            ctx.waitUntil(runScraper());

            return json({ success: true, message: "Scraper started" });
        }
        if (url.pathname === "/api/admin/scraper/status") {
            return json({ success: true, data: { isRunning: mockScraperRunning, logs: mockScraperLogs } });
        }
        if (url.pathname === "/api/admin/scraper/schedule" && request.method === "POST") {
            const body = await request.json() as any;
            return json({ success: true, message: 'Schedule updated to ' + (body.frequency || 'unknown') });
        }
        
        if (url.pathname === "/api/admin/generator/start" && request.method === "POST") {
            if (aiGeneratorState.isRunning) {
                return json({ success: false, message: "Generator is already running" }, { status: 400 });
            }
            
            const prompt = "สร้างข้อสอบแบบสุ่ม 10 ข้อ"; // Default prompt for the generic start button
            ctx.waitUntil(runAIGenerator(prompt, env));
            return json({ success: true, message: "Generator started" });
        }
        if (url.pathname === "/api/admin/generator/status") {
            let statusDoc = { isRunning: aiGeneratorState.isRunning, logs: aiGeneratorState.logs };
            try {
                const doc = await getSystemConfig(env.DB, "generator_status");
                if (doc) statusDoc = doc;
            } catch (e) {}
            return json({ success: true, data: statusDoc });
        }
        if (url.pathname === "/api/terminal/status") return json({ status: 'online' });
        if (url.pathname === "/api/terminal/command" && request.method === "POST") {
            const body = await request.json() as any;
            const cmd = body.command?.trim() || "";
            
            if (cmd === "status") {
                return json({ message: ">>> Status: Ready (Active Provider: Google Gemini)" });
            }
            
            if (cmd.startsWith("gen ")) {
                if (aiGeneratorState.isRunning) {
                    return json({ message: ">>> Error: Generator is already running. Please wait." });
                }
                const prompt = cmd.substring(4).trim();
                ctx.waitUntil(runAIGenerator(prompt, env));
                return json({ message: `>>> Initiating AI generation for prompt: "${prompt}"... Check the status panel for progress.` });
            }
            
            return json({ message: `>>> Unknown command: ${cmd}` });
        }

        if (url.pathname === "/api/admin/jobs/cleanup" && request.method === "POST") {
            const result = await cleanupExpiredJobs(env);
            return json({ success: true, count: result });
        }

        // =======================
        // BOOKMARK ROUTES
        // =======================

        if (url.pathname === "/api/bookmarks" && request.method === "GET") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const bookmarks = await listBookmarksByUser(env.DB, auth.userId);
          return json(bookmarks);
        }

        if (url.pathname === "/api/bookmarks" && request.method === "POST") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const reqBody = await readJson(request);
          const bm = await createBookmark(env.DB, { user_id: auth.userId, ...reqBody });
          return json(bm);
        }

        const bookmarkMatch = url.pathname.match(/^\/api\/bookmarks\/([^\/]+)$/);
        if (bookmarkMatch && request.method === "DELETE") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          await deleteBookmark(env.DB, bookmarkMatch[1]);
          return json({ success: true });
        }

        // =======================
        // BUSINESS & ADS ROUTES
        // =======================

        if (url.pathname === "/api/business/my-business" && request.method === "GET") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const business = await getBusinessByOwner(env.DB, auth.userId);
          return json(business || { success: false, message: "No business profile" }, { status: business ? 200 : 404 });
        }

        if (url.pathname === "/api/business" && request.method === "POST") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const reqBody = await readJson(request);
          const business = await createBusiness(env.DB, { owner_uid: auth.userId, ...reqBody });
          return json({ success: true, business });
        }

        if (url.pathname === "/api/business" && request.method === "PUT") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const reqBody = await readJson(request);
          const existing = await getBusinessByOwner(env.DB, auth.userId);
          if (!existing) return json({ success: false, message: "Business not found" }, { status: 404 });
          await updateBusiness(env.DB, existing.id, reqBody);
          return json({ success: true });
        }

        if (url.pathname === "/api/business/ads" && request.method === "GET") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const existing = await getBusinessByOwner(env.DB, auth.userId);
          if (!existing) return json([]);
          const ads = await listBusinessAds(env.DB, existing.id);
          return json(ads);
        }

        if (url.pathname === "/api/business/ads" && request.method === "POST") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const existing = await getBusinessByOwner(env.DB, auth.userId);
          if (!existing) return json({ success: false, message: "Business not found" }, { status: 404 });
          const reqBody = await readJson(request);
          const ad = await createAd(env.DB, existing.id, reqBody);
          return json({ success: true, ad });
        }

        const businessAdMatch = url.pathname.match(/^\/api\/business\/ads\/([^\/]+)$/);
        if (businessAdMatch && request.method === "PUT") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const reqBody = await readJson(request);
          await updateAd(env.DB, businessAdMatch[1], reqBody);
          return json({ success: true });
        }
        if (businessAdMatch && request.method === "DELETE") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          await deleteAd(env.DB, businessAdMatch[1]);
          return json({ success: true });
        }

        if (url.pathname === "/api/business/transactions" && request.method === "GET") {
          const auth = await requireAuthUserId(request, env);
          if ("error" in auth) return auth.error;
          const existing = await getBusinessByOwner(env.DB, auth.userId);
          if (!existing) return json([]);
          const txs = await listBusinessTransactions(env.DB, existing.id);
          return json(txs);
        }

      } catch (err: any) {
        return json({ success: false, message: err.message }, { status: 500 });
      }
    }

    return fetch(request);
  },
  
  async scheduled(event: any, env: Env, ctx: ExecutionContext) {
    console.log("Running scheduled OCSC scraper + cleanup at", new Date().toISOString());
    await runOcscScraperJob(env);
    await cleanupExpiredJobs(env);
    await cleanupExpiredRooms(env);
    await cleanupExpiredPremium(env);
  }
};

function cleanOcscHtml(rawHtml: string): string {
    return String(rawHtml || "")
        .replace(/<a\s+[^>]*href=["']([^"']+)["'][^>]*>(.*?)<\/a>/gi, "$2 ($1)")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/p>/gi, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&nbsp;/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

function normalizeOcscImageUrl(imageUrl: string): string {
    if (!imageUrl) return "";
    return imageUrl.startsWith("http")
        ? imageUrl
        : `https://job.ocsc.go.th${imageUrl.startsWith("/") ? "" : "/"}${imageUrl}`;
}

const OCSC_EDU_LEVEL_MAP: Record<number, string> = {
    1: "ปวช.",
    2: "ปวท.",
    3: "ปวส.",
    4: "ประกาศนียบัตร",
    5: "ประกาศนียบัตรบัณฑิต",
    6: "ประกาศนียบัตรบัณฑิตชั้นสูง",
    7: "อนุปริญญา",
    8: "ป.ตรี",
    9: "ป.โท",
    10: "ป.เอก",
    11: "วุฒิบัตร/หนังสือ",
    99: "วุฒิอื่น ๆ",
};

function detectProfessionalLicense(item: any, eduReq: string) {
    const pos = String(item?.position || item?.title || "").trim();
    const combined = `${pos} ${eduReq} ${item?.civilJobSkill || ""} ${item?.employeeJobSkill1 || ""} ${item?.employeeJobSkill2 || ""}`;

    const explicitMatch = combined.match(
        /(ใบอนุญาต(?:เป็นผู้)?ประกอบวิชาชีพ[^\s,.;()]*|ใบประกอบวิชาชีพ[^\s,.;()]*|ใบอนุญาตประกอบโรคศิลปะ[^\s,.;()]*)/i
    );
    if (explicitMatch) {
        return { requires_license: 1, license_name: explicitMatch[1].trim() };
    }

    const rules: Array<[RegExp, string]> = [
        [/วิศวกร(โยธา|ไฟฟ้า|เครื่องกล|สิ่งแวดล้อม|เคมี|เหมืองแร่|อุตสาหการ)/i, "ใบอนุญาตประกอบวิชาชีพวิศวกรรมควบคุม (กว.)"],
        [/สถาปนิก/i, "ใบอนุญาตประกอบวิชาชีพสถาปัตยกรรมควบคุม"],
        [/นายแพทย์|แพทย์ปฏิบัติการ|ทันตแพทย์/i, "ใบอนุญาตประกอบวิชาชีพเวชกรรม/ทันตกรรม"],
        [/พยาบาล/i, "ใบอนุญาตประกอบวิชาชีพการพยาบาลและการผดุงครรภ์"],
        [/เภสัชกร/i, "ใบอนุญาตประกอบวิชาชีพเภสัชกรรม"],
        [/สัตวแพทย์/i, "ใบอนุญาตประกอบวิชาชีพการสัตวแพทย์"],
        [/เทคนิคการแพทย์/i, "ใบอนุญาตประกอบวิชาชีพเทคนิคการแพทย์"],
        [/รังสีการแพทย์/i, "ใบอนุญาตประกอบวิชาชีพรังสีเทคนิค"],
        [/กายภาพบำบัด/i, "ใบอนุญาตประกอบวิชาชีพกายภาพบำบัด"],
        [/จิตวิทยาคลินิก/i, "ใบอนุญาตประกอบโรคศิลปะ สาขาจิตวิทยาคลินิก"],
        [/ครู|อาจารย์/i, "ใบอนุญาตประกอบวิชาชีพครู"],
    ];

    for (const [re, name] of rules) {
        if (re.test(pos)) {
            return { requires_license: 1, license_name: name };
        }
    }
    return { requires_license: 0, license_name: "" };
}

function resolveOcscPositionType(item: any): { position_type: string; job_category_id: number } {
    const catId = Number(item?.jobCategoryId) || 0;
    if (catId === 1) {
        return { position_type: "ข้าราชการพลเรือน", job_category_id: 1 };
    }
    if (catId === 2) {
        return { position_type: "พนักงานราชการ", job_category_id: 2 };
    }
    const other = String(item?.jobCategoryOther || "").trim();
    return { position_type: other || "อื่นๆ", job_category_id: catId || 99 };
}

function inferEducationLevelsFromText(text: string): string[] {
    const t = String(text || "");
    const found: string[] = [];
    if (/ปริญญาเอก|ป\.เอก/i.test(t)) found.push("ป.เอก");
    if (/ปริญญาโท|ป\.โท/i.test(t)) found.push("ป.โท");
    if (/ปริญญาตรี|ป\.ตรี/i.test(t)) found.push("ป.ตรี");
    if (/อนุปริญญา/i.test(t)) found.push("อนุปริญญา");
    if (/ประกาศนียบัตรวิชาชีพชั้นสูง|ปวส\./i.test(t)) found.push("ปวส.");
    if (/ประกาศนียบัตรวิชาชีพเทคนิค|ปวท\./i.test(t)) found.push("ปวท.");
    if (/ประกาศนียบัตรวิชาชีพ(?!ชั้นสูง|เทคนิค)|ปวช\./i.test(t)) found.push("ปวช.");
    return found;
}

function extractJobEducation(item: any) {
    const levelIds = Array.isArray(item?.educationLevelIds)
        ? item.educationLevelIds.map((id: any) => Number(id)).filter((id: number) => !Number.isNaN(id))
        : [];
    let levelNames = levelIds
        .map((id: number) => OCSC_EDU_LEVEL_MAP[id])
        .filter(Boolean);

    const rawTexts = [
        item?.civilJobEducation,
        item?.employeeJobSpecification,
        item?.educationLevelOther,
    ]
        .map((t) => cleanOcscHtml(String(t || "")).trim())
        .filter((t) => t && t !== "-");
    const education_requirement = rawTexts.join(" | ");

    // If OCSC only tagged 99 ("วุฒิอื่น ๆ") or left educationLevelIds empty, infer standard levels from text
    if (levelNames.length === 0 || (levelNames.length === 1 && levelNames[0] === "วุฒิอื่น ๆ")) {
        const inferred = inferEducationLevelsFromText(education_requirement);
        if (inferred.length > 0) {
            levelNames = Array.from(new Set([...levelNames.filter((x: string) => x !== "วุฒิอื่น ๆ"), ...inferred]));
        }
    }
    const education_levels = levelNames.join(", ");

    // Extract "สาขาวิชา..." and "ทาง..." tags (skip non-track phrases like ทางด้าน/ทางการ/ทางเลือก)
    const majorMatches = new Set<string>();
    const combinedText = `${education_requirement}`;
    const regex = /(สาขาวิชา[^\s,.;()]+(?:\s+(?!หรือ|และ|ตาม|ใน|ที่|ของ|ระดับ|ไม่|ต้อง|ซึ่ง)[^\s,.;()]+){0,2}|ทาง(?!ด้าน|เลือก|ราชการ|กฎหมาย|ปกครอง|ออนไลน์|อินเทอร์เน็ต)[^\s,.;()]+)/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(combinedText)) !== null) {
        const cleaned = m[1].replace(/(หรือ|และ|ฯลฯ)$/g, "").trim();
        if (cleaned.length >= 4 && cleaned !== "สาขาวิชา" && cleaned !== "ทาง" && cleaned !== "สาขาวิชาใดสาขาวิชาหนึ่ง") {
            majorMatches.add(cleaned);
        }
    }
    const accepted_majors = Array.from(majorMatches).join(", ");
    const license = detectProfessionalLicense(item, education_requirement);

    return {
        levelIds,
        education_levels,
        education_requirement,
        accepted_majors,
        requires_license: license.requires_license,
        license_name: license.license_name,
    };
}

const THAIJOB_MSOCIETY_AGENCIES = [
    {
        alias: "m-society",
        agency: "สำนักงานปลัดกระทรวงการพัฒนาสังคมและความมั่นคงของมนุษย์",
        ministry: "กระทรวงการพัฒนาสังคมและความมั่นคงของมนุษย์",
        agency_logo: "https://job.ocsc.go.th/content/accreditation/departments/054.png",
    },
    {
        alias: "dsdw",
        agency: "กรมพัฒนาสังคมและสวัสดิการ",
        ministry: "กระทรวงการพัฒนาสังคมและความมั่นคงของมนุษย์",
        agency_logo: "https://job.ocsc.go.th/content/accreditation/departments/058.png",
    },
    {
        alias: "dcy",
        agency: "กรมกิจการเด็กและเยาวชน",
        ministry: "กระทรวงการพัฒนาสังคมและความมั่นคงของมนุษย์",
        agency_logo: "https://job.ocsc.go.th/content/accreditation/departments/055.png",
    },
    {
        alias: "dwf",
        agency: "กรมกิจการสตรีและสถาบันครอบครัว",
        ministry: "กระทรวงการพัฒนาสังคมและความมั่นคงของมนุษย์",
        agency_logo: "https://job.ocsc.go.th/content/accreditation/departments/057.png",
    },
    {
        alias: "dop",
        agency: "กรมกิจการผู้สูงอายุ",
        ministry: "กระทรวงการพัฒนาสังคมและความมั่นคงของมนุษย์",
        agency_logo: "https://job.ocsc.go.th/content/accreditation/departments/056.png",
    },
    {
        alias: "dep",
        agency: "กรมส่งเสริมและพัฒนาคุณภาพชีวิตคนพิการ",
        ministry: "กระทรวงการพัฒนาสังคมและความมั่นคงของมนุษย์",
        agency_logo: "https://job.ocsc.go.th/content/accreditation/departments/059.png",
    },
];

const THAI_MONTH_FULL_TO_ABBR: Array<[RegExp, string]> = [
    [/มกราคม/g, "ม.ค."],
    [/กุมภาพันธ์/g, "ก.พ."],
    [/มีนาคม/g, "มี.ค."],
    [/เมษายน/g, "เม.ย."],
    [/พฤษภาคม/g, "พ.ค."],
    [/มิถุนายน/g, "มิ.ย."],
    [/กรกฎาคม/g, "ก.ค."],
    [/สิงหาคม/g, "ส.ค."],
    [/กันยายน/g, "ก.ย."],
    [/ตุลาคม/g, "ต.ค."],
    [/พฤศจิกายน/g, "พ.ย."],
    [/ธันวาคม/g, "ธ.ค."],
];

function normalizeThaiJobDate(raw: string): string {
    const thaiDigits = "๐๑๒๓๔๕๖๗๘๙";
    let out = String(raw || "")
        .replace(/[๐-๙]/g, (ch) => String(thaiDigits.indexOf(ch)))
        .replace(/\s+/g, " ")
        .trim();
    for (const [pattern, abbr] of THAI_MONTH_FULL_TO_ABBR) {
        out = out.replace(pattern, abbr);
    }
    return out;
}

function inferThaiJobPositionType(title: string): { position_type: string; job_category_id: number } {
    if (/พนักงานราชการ/.test(title)) {
        return { position_type: "พนักงานราชการ", job_category_id: 2 };
    }
    if (/ข้าราชการ|สอบแข่งขันเพื่อบรรจุ|คัดเลือกเพื่อบรรจุ/.test(title)) {
        return { position_type: "ข้าราชการพลเรือน", job_category_id: 1 };
    }
    if (/ลูกจ้างชั่วคราว/.test(title)) {
        return { position_type: "ลูกจ้างชั่วคราว", job_category_id: 99 };
    }
    return { position_type: "อื่นๆ", job_category_id: 99 };
}

async function scrapeThaiJobMSociety(
    existingMap: Map<string, any>,
    uaHeaders: Record<string, string>,
    addLog: (msg: string) => void
): Promise<any[]> {
    const foundDocs: any[] = [];
    const now = new Date();

    for (const entry of THAIJOB_MSOCIETY_AGENCIES) {
        const landingUrl = `https://${entry.alias}.thaijobjob.com/landing/landing.php?CompanyAlias=${entry.alias}&aroundType=3`;
        try {
            const res = await fetch(landingUrl, { headers: uaHeaders, redirect: "follow" });
            if (!res.ok) {
                addLog(`[Warning] ThaiJob ${entry.alias} returned ${res.status}.`);
                continue;
            }
            const html = await res.text();
            const anchorRegex = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
            let match: RegExpExecArray | null;
            let agencyAdded = 0;

            while ((match = anchorRegex.exec(html)) !== null) {
                const rawHref = match[1].trim();
                const rawText = match[2]
                    .replace(/<[^>]+>/g, " ")
                    .replace(/&nbsp;/gi, " ")
                    .replace(/\s+/g, " ")
                    .trim();

                if (!/รับสมัคร/.test(rawText) || !rawHref || rawHref.startsWith("javascript")) continue;

                const externalLink = rawHref.startsWith("http")
                    ? rawHref
                    : new URL(rawHref, `https://${entry.alias}.thaijobjob.com/`).toString();

                const dateMatch = rawText.match(/เปิดรับสมัครวันที่\s*([^-–)]+?)\s*[-–]\s*([^)]+)\)/);
                const appStart = dateMatch ? normalizeThaiJobDate(dateMatch[1]) : "";
                const appEnd = dateMatch ? normalizeThaiJobDate(dateMatch[2]) : "";

                // Only ingest currently open announcements so we don't backfill old closed rounds
                if (appEnd) {
                    const endDate = parseThaiDeadline(appEnd);
                    if (endDate && endDate < now) continue;
                } else {
                    continue;
                }

                if (existingMap.has(externalLink)) continue;
                existingMap.set(externalLink, { external_link: externalLink });

                const title = rawText.replace(/\s*\(?\s*เปิดรับสมัครวันที่[\s\S]*$/, "").trim() || rawText;
                const posInfo = inferThaiJobPositionType(title);

                // Best-effort: fetch announcement PDF link & banner image from the detail page
                let announcementPdf = "";
                let imageUrl = "";
                try {
                    const detailRes = await fetch(externalLink, { headers: uaHeaders, redirect: "follow" });
                    if (detailRes.ok) {
                        const detailHtml = await detailRes.text();
                        const pdfMatch = detailHtml.match(/href=["']([^"']*\.pdf[^"']*)["']/i);
                        if (pdfMatch && pdfMatch[1]) {
                            announcementPdf = pdfMatch[1].startsWith("http")
                                ? pdfMatch[1]
                                : new URL(pdfMatch[1], externalLink).toString();
                        }
                        const slideMatch = detailHtml.match(/src=["']([^"']*slide-one\.(?:jpg|jpeg|png)[^"']*)["']/i);
                        if (slideMatch && slideMatch[1]) {
                            imageUrl = slideMatch[1].startsWith("http")
                                ? slideMatch[1]
                                : new URL(slideMatch[1], externalLink).toString();
                        }
                    }
                } catch {}

                agencyAdded++;
                foundDocs.push({
                    id: crypto.randomUUID(),
                    title,
                    content: `${entry.agency} เปิดรับสมัคร: ${title}\nช่วงเวลารับสมัคร: ${appStart} - ${appEnd}\nดูรายละเอียดและสมัครได้ที่ ${externalLink}`,
                    category: "งานราชการ",
                    agency: entry.agency,
                    author: "ระบบอัตโนมัติ (ThaiJob พม.)",
                    external_link: externalLink,
                    status: "published",
                    application_start: appStart,
                    application_end: appEnd,
                    education_levels: "",
                    education_requirement: "ตามประกาศ",
                    accepted_majors: "",
                    requires_license: 0,
                    license_name: "",
                    metadata: {
                        ministry: entry.ministry,
                        department: entry.agency,
                        organization: entry.agency,
                        position_type: posInfo.position_type,
                        job_category_id: posInfo.job_category_id,
                        agency_logo: entry.agency_logo,
                        image_url: imageUrl,
                        location: "",
                        vacancy_count: "",
                        source: "thaijob_msociety",
                        thaijob_alias: entry.alias,
                        announcement_pdf: announcementPdf,
                    },
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                });
            }
            if (agencyAdded > 0) {
                addLog(`[ThaiJob พม.] ${entry.alias} (${entry.agency}) -> ${agencyAdded} new active job(s).`);
            }
        } catch (err) {
            addLog(`[Warning] ThaiJob ${entry.alias} scrape failed: ${String(err)}`);
        }
    }

    return foundDocs;
}

async function extractPositionsFromPdfWithAI(
    ai: Ai | undefined,
    pdfUrl: string,
    contextTitle: string,
    uaHeaders: Record<string, string>,
    addLog: (msg: string) => void
): Promise<Array<{
    title: string;
    vacancy_count: number | string;
    education_levels: string[];
    education_requirement: string;
    accepted_majors: string[];
    requires_license: boolean;
    license_name: string;
}>> {
    if (!ai || !pdfUrl) return [];
    try {
        const pdfRes = await fetch(pdfUrl, { headers: uaHeaders, redirect: "follow" });
        if (!pdfRes.ok) {
            addLog(`[Warning] Failed to fetch PDF (${pdfRes.status}): ${pdfUrl}`);
            return [];
        }
        const contentLen = Number(pdfRes.headers.get("content-length") || "0");
        if (contentLen > 15 * 1024 * 1024) {
            addLog(`[Warning] Skipping oversized PDF (${Math.round(contentLen / 1024 / 1024)}MB): ${pdfUrl}`);
            return [];
        }
        const buf = await pdfRes.arrayBuffer();
        if (buf.byteLength < 1000) return [];

        const mdRes = await ai.toMarkdown({
            name: "announcement.pdf",
            blob: new Blob([buf], { type: "application/pdf" }),
        });

        if (mdRes.format !== "markdown" || !mdRes.data || mdRes.data.trim().length < 80) {
            addLog(`[Warning] PDF toMarkdown returned insufficient text for "${contextTitle}" (possibly scanned image).`);
            return [];
        }

        const rawMd = mdRes.data.replace(/\s+\n/g, "\n").trim();
        const trimmedMd = rawMd.length > 18000 ? rawMd.slice(0, 18000) : rawMd;

        const prompt = `คุณคือผู้เชี่ยวชาญการอ่านประกาศรับสมัครสอบราชการไทย
หัวข้อประกาศ: ${contextTitle}

จงสกัด "รายการตำแหน่งที่เปิดรับสมัครทั้งหมด" จากข้อความประกาศด้านล่างออกมาเป็น JSON Array เท่านั้น (ห้ามมีข้อความอื่นนอก JSON Array)
รูปแบบแต่ละ element:
{
  "title": "ชื่อตำแหน่ง เช่น พยาบาลวิชาชีพปฏิบัติการ",
  "vacancy_count": 60,
  "education_levels": ["ป.ตรี"],
  "education_requirement": "สรุปวุฒิการศึกษาที่รับสมัครแบบกระชับ",
  "accepted_majors": ["สาขาวิชาที่รับ"],
  "requires_license": true,
  "license_name": "ชื่อใบอนุญาตประกอบวิชาชีพ หรือสตริงว่างถ้าไม่ต้องใช้"
}

กฎ:
1. ถ้ามีหลายตำแหน่งให้แยก 1 object ต่อ 1 ตำแหน่งให้ครบทุกตำแหน่ง
2. vacancy_count ต้องเป็นตัวเลขจำนวนเต็ม (ถ้าไม่ระบุให้ใส่ 1)
3. education_levels ให้เลือกจาก ["ม.6", "ปวช.", "ปวส.", "ประกาศนียบัตร", "ป.ตรี", "ป.โท", "ป.เอก"]
4. ถ้าไม่พบรายการตำแหน่งที่ชัดเจน ให้คืนค่า []

เนื้อหาประกาศ:
${trimmedMd}`;

        const aiRes: any = await ai.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast" as any, {
            messages: [
                { role: "system", content: "Return strictly a valid JSON array. No markdown fences, no commentary." },
                { role: "user", content: prompt },
            ],
            max_tokens: 3500,
            temperature: 0.1,
        });

        const rawText = String(aiRes?.response || aiRes?.result?.response || "").trim();
        const startIdx = rawText.indexOf("[");
        const endIdx = rawText.lastIndexOf("]");
        if (startIdx === -1 || endIdx <= startIdx) return [];

        const parsed = JSON.parse(rawText.slice(startIdx, endIdx + 1));
        if (!Array.isArray(parsed)) return [];

        return parsed
            .filter((p: any) => p && typeof p.title === "string" && p.title.trim().length >= 3)
            .map((p: any) => ({
                title: p.title.trim(),
                vacancy_count: Number(p.vacancy_count) > 0 ? Number(p.vacancy_count) : 1,
                education_levels: Array.isArray(p.education_levels) ? p.education_levels.map(String) : [],
                education_requirement: typeof p.education_requirement === "string" ? p.education_requirement.trim() : "ตามประกาศ",
                accepted_majors: Array.isArray(p.accepted_majors) ? p.accepted_majors.map(String) : [],
                requires_license: Boolean(p.requires_license),
                license_name: typeof p.license_name === "string" ? p.license_name.trim() : "",
            }));
    } catch (err) {
        addLog(`[Warning] AI PDF extraction failed for "${contextTitle}": ${String(err)}`);
        return [];
    }
}

async function scrapeBmaKsbAnnouncements(
    env: Env,
    existingMap: Map<string, any>,
    uaHeaders: Record<string, string>,
    addLog: (msg: string) => void
): Promise<any[]> {
    const foundDocs: any[] = [];
    const now = new Date();
    const baseUrl = "https://webportal.bangkok.go.th";

    try {
        const res = await fetch(`${baseUrl}/ksb`, { headers: uaHeaders, redirect: "follow" });
        if (!res.ok) {
            addLog(`[Warning] BMA KSB webportal returned ${res.status}.`);
            return foundDocs;
        }
        const html = await res.text();
        const anchorRegex = /<a[^>]+href=["']([^"']*\/ksb\/page\/main\/[^"']+\/info\/\d+[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
        const seenUrls = new Set<string>();
        let match: RegExpExecArray | null;

        while ((match = anchorRegex.exec(html)) !== null) {
            const rawHref = match[1].trim();
            const rawTitle = match[2]
                .replace(/<[^>]+>/g, " ")
                .replace(/&nbsp;/gi, " ")
                .replace(/\s+/g, " ")
                .trim();

            if (!rawTitle || !/รับสมัคร|สอบแข่งขัน|คัดเลือกเพื่อบรรจุ/.test(rawTitle)) continue;
            if (/แก้ไขเพิ่มเติม|ขยายเวลา|รายชื่อ|ผู้มีสิทธิ|ผลสอบ|ขึ้นบัญชี|ยกเลิก/.test(rawTitle)) continue;

            const externalLink = rawHref.startsWith("http") ? rawHref : `${baseUrl}${rawHref.startsWith("/") ? "" : "/"}${rawHref}`;
            if (seenUrls.has(externalLink) || existingMap.has(externalLink)) continue;
            seenUrls.add(externalLink);

            let detailText = rawTitle;
            let announcementPdf = "";
            let appStart = "";
            let appEnd = "";

            try {
                const detailRes = await fetch(externalLink, { headers: uaHeaders, redirect: "follow" });
                if (detailRes.ok) {
                    const detailHtml = await detailRes.text();
                    const pdfMatch = detailHtml.match(/href=["']([^"']*\.pdf[^"']*)["']/i);
                    if (pdfMatch && pdfMatch[1]) {
                        announcementPdf = pdfMatch[1].startsWith("http")
                            ? pdfMatch[1]
                            : new URL(pdfMatch[1], externalLink).toString();
                    }
                    const plain = detailHtml
                        .replace(/<script[\s\S]*?<\/script>/gi, " ")
                        .replace(/<style[\s\S]*?<\/style>/gi, " ")
                        .replace(/<[^>]+>/g, " ")
                        .replace(/&nbsp;/gi, " ")
                        .replace(/\s+/g, " ")
                        .trim();
                    if (plain.length > 40) detailText = plain.slice(0, 1200);

                    const dateRangeMatch = plain.match(
                        /(?:ตั้งแต่วันที่|ระหว่างวันที่|รับสมัครวันที่)\s*(\d{1,2}\s+[ก-ฮ.]+\s+\d{4}|\d{1,2})\s*(?:ถึงวันที่|ถึง|[-–])\s*(\d{1,2}\s+[ก-ฮ.]+\s+\d{4})/i
                    );
                    if (dateRangeMatch) {
                        appEnd = normalizeThaiJobDate(dateRangeMatch[2]);
                        const rawStart = normalizeThaiJobDate(dateRangeMatch[1]);
                        if (/^\d{1,2}$/.test(rawStart)) {
                            const monthYear = appEnd.replace(/^\d{1,2}\s+/, "");
                            appStart = `${rawStart} ${monthYear}`;
                        } else {
                            appStart = rawStart;
                        }
                    }
                }
            } catch {}

            if (!appEnd) continue;
            const endDate = parseThaiDeadline(appEnd);
            if (endDate && endDate < now) continue;

            existingMap.set(externalLink, { external_link: externalLink });

            // Try extracting individual positions from the announcement PDF via Workers AI (keyless)
            const aiPositions = announcementPdf
                ? await extractPositionsFromPdfWithAI(env.AI, announcementPdf, rawTitle, uaHeaders, addLog)
                : [];

            if (aiPositions.length > 0) {
                addLog(`[BMA ก.ก.] AI extracted ${aiPositions.length} positions from PDF for "${rawTitle}".`);
                aiPositions.forEach((pos, idx) => {
                    const posLink = `${externalLink}#pos=${idx + 1}`;
                    if (existingMap.has(posLink)) return;
                    existingMap.set(posLink, { external_link: posLink });

                    const fallbackEdu = inferEducationLevelsFromText(`${pos.title} ${pos.education_requirement}`);
                    const eduArr = pos.education_levels.length > 0 ? pos.education_levels : fallbackEdu;
                    const licenseInfo = detectProfessionalLicense({ title: pos.title }, pos.education_requirement);
                    const posInfo = inferThaiJobPositionType(`${rawTitle} ${pos.title}`);
                    const isCivil = posInfo.job_category_id === 1 || /กทม\.|กรุงเทพมหานคร|ข้าราชการ/.test(rawTitle);

                    foundDocs.push({
                        id: crypto.randomUUID(),
                        title: pos.title,
                        content: `สำนักงานคณะกรรมการข้าราชการกรุงเทพมหานคร (ก.ก.) ${rawTitle}\nตำแหน่ง: ${pos.title} (${pos.vacancy_count} อัตรา)\nช่วงเวลารับสมัคร: ${appStart || "-"} - ${appEnd}\nดูรายละเอียดและประกาศรับสมัครได้ที่ ${externalLink}`,
                        category: "งานราชการ",
                        agency: "สำนักงานคณะกรรมการข้าราชการกรุงเทพมหานคร (ก.ก.)",
                        author: "ระบบอัตโนมัติ (กทม. ก.ก. AI)",
                        external_link: posLink,
                        status: "published",
                        application_start: appStart,
                        application_end: appEnd,
                        education_levels: JSON.stringify(eduArr),
                        education_requirement: pos.education_requirement || "ตามประกาศ",
                        accepted_majors: JSON.stringify(pos.accepted_majors || []),
                        requires_license: pos.requires_license ? 1 : licenseInfo.requires_license,
                        license_name: pos.license_name || licenseInfo.license_name,
                        metadata: {
                            ministry: "กรุงเทพมหานคร",
                            department: "สำนักงานคณะกรรมการข้าราชการกรุงเทพมหานคร (ก.ก.)",
                            organization: "กรุงเทพมหานคร",
                            position_type: posInfo.job_category_id === 2 ? "พนักงานราชการ" : isCivil ? "ข้าราชการ กทม." : posInfo.position_type,
                            job_category_id: isCivil ? 1 : posInfo.job_category_id,
                            agency_logo: "https://preexam.online/api/media/uploads/bma_ksb_logo.png",
                            image_url: "",
                            location: "กรุงเทพมหานคร",
                            vacancy_count: pos.vacancy_count,
                            source: "bma_ksb",
                            source_url: externalLink,
                            announcement_pdf: announcementPdf,
                        },
                        created_at: new Date().toISOString(),
                        updated_at: new Date().toISOString(),
                    });
                });
                continue;
            }

            const eduLevels = inferEducationLevelsFromText(`${rawTitle} ${detailText}`).join(", ");
            const licenseInfo = detectProfessionalLicense({ title: rawTitle }, detailText);
            const posInfo = inferThaiJobPositionType(rawTitle);
            const isCivil = posInfo.job_category_id === 1 || /กทม\.|กรุงเทพมหานคร|ข้าราชการ/.test(rawTitle);

            foundDocs.push({
                id: crypto.randomUUID(),
                title: rawTitle,
                content: `กรุงเทพมหานคร (สำนักงาน ก.ก.) เปิดรับสมัคร: ${rawTitle}\nช่วงเวลารับสมัคร: ${appStart || "-"} - ${appEnd}\nดูรายละเอียดและประกาศรับสมัครได้ที่ ${externalLink}`,
                category: "งานราชการ",
                agency: "สำนักงานคณะกรรมการข้าราชการกรุงเทพมหานคร (ก.ก.)",
                author: "ระบบอัตโนมัติ (กทม. ก.ก.)",
                external_link: externalLink,
                status: "published",
                application_start: appStart,
                application_end: appEnd,
                education_levels: eduLevels,
                education_requirement: "ตามประกาศ",
                accepted_majors: "",
                requires_license: licenseInfo.requires_license,
                license_name: licenseInfo.license_name,
                metadata: {
                    ministry: "กรุงเทพมหานคร",
                    department: "สำนักงานคณะกรรมการข้าราชการกรุงเทพมหานคร (ก.ก.)",
                    organization: "กรุงเทพมหานคร",
                    position_type: posInfo.job_category_id === 2 ? "พนักงานราชการ" : isCivil ? "ข้าราชการ กทม." : posInfo.position_type,
                    job_category_id: isCivil ? 1 : posInfo.job_category_id,
                    agency_logo: "https://preexam.online/api/media/uploads/bma_ksb_logo.png",
                    image_url: "",
                    location: "กรุงเทพมหานคร",
                    vacancy_count: "",
                    source: "bma_ksb",
                    source_url: externalLink,
                    announcement_pdf: announcementPdf,
                },
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            });
        }
    } catch (err) {
        addLog(`[Warning] BMA KSB scrape failed: ${String(err)}`);
    }

    return foundDocs;
}

async function runOcscScraperJob(env: Env, logFn?: (msg: string) => void) {
    const addLog = logFn || ((msg: string) => console.log(msg));
    const uaHeaders = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    };

    try {
        const { results } = await env.DB.prepare(
            "SELECT external_link, education_levels, education_requirement, requires_license, metadata FROM news WHERE external_link IS NOT NULL AND external_link != ''"
        ).all();
        const existingMap = new Map<string, any>();
        for (const j of (results || []) as any[]) {
            if (j.external_link) {
                existingMap.set(j.external_link, j);
                const baseLink = String(j.external_link).split("#pos=")[0];
                if (baseLink && !existingMap.has(baseLink)) {
                    existingMap.set(baseLink, j);
                }
            }
            if (typeof j.metadata === "string" && j.metadata.includes("source_url")) {
                try {
                    const m = JSON.parse(j.metadata);
                    if (m?.source_url && !existingMap.has(m.source_url)) {
                        existingMap.set(m.source_url, j);
                    }
                } catch {}
            }
        }
        const newDocs: any[] = [];
        const updateEduOps: any[] = [];

        // 1) Scrape Government Jobs
        addLog('[Network] Fetching latest job announcements from OCSC...');
        const jobsRes = await fetch("https://jobapp.ocsc.go.th/jobapi/portal/jobs", { headers: uaHeaders });
        if (jobsRes.ok) {
            const jsonResponse = await jobsRes.json();
            if (Array.isArray(jsonResponse)) {
                let jobAdded = 0;
                for (const item of jsonResponse) {
                    const externalLink = "https://job.ocsc.go.th/portal/jobs/" + item.id;
                    const edu = extractJobEducation(item);
                    const posInfo = resolveOcscPositionType(item);

                    const existing = existingMap.get(externalLink);
                    if (existing) {
                        let existingMeta: any = {};
                        if (typeof existing.metadata === "string") {
                            try { existingMeta = JSON.parse(existing.metadata); } catch {}
                        } else if (existing.metadata && typeof existing.metadata === "object") {
                            existingMeta = existing.metadata;
                        }
                        const needsBackfill =
                            !existing.education_levels ||
                            existing.requires_license === null ||
                            existingMeta.position_type !== posInfo.position_type ||
                            existingMeta.job_category_id == null ||
                            (edu.education_requirement && existing.education_requirement !== edu.education_requirement);

                        if (needsBackfill) {
                            const updatedMeta = {
                                ...existingMeta,
                                position_type: posInfo.position_type,
                                job_category_id: posInfo.job_category_id,
                                education_level_ids: edu.levelIds,
                                education_levels: edu.education_levels,
                                education_requirement: edu.education_requirement,
                                accepted_majors: edu.accepted_majors,
                                requires_license: edu.requires_license,
                                license_name: edu.license_name,
                                announcement_pdf: item.fileName || existingMeta.announcement_pdf || "",
                            };
                            updateEduOps.push({
                                external_link: externalLink,
                                education_levels: edu.education_levels,
                                education_requirement: edu.education_requirement,
                                accepted_majors: edu.accepted_majors,
                                requires_license: edu.requires_license,
                                license_name: edu.license_name,
                                metadata: JSON.stringify(updatedMeta),
                            });
                        }
                        continue;
                    }
                    existingMap.set(externalLink, { external_link: externalLink });
                    jobAdded++;
                    newDocs.push({
                        id: crypto.randomUUID(),
                        title: item.position,
                        content: `รับสมัคร ${item.positionAmount ? `${item.positionAmount} อัตรา` : 'ไม่ระบุ'}`,
                        category: 'งานราชการ',
                        agency: item.department,
                        author: "ระบบอัตโนมัติ (OCSC)",
                        external_link: externalLink,
                        status: "published",
                        application_start: item.applicationStartPrint || "",
                        application_end: item.applicationEndPrint || "",
                        education_levels: edu.education_levels,
                        education_requirement: edu.education_requirement,
                        accepted_majors: edu.accepted_majors,
                        requires_license: edu.requires_license,
                        license_name: edu.license_name,
                        metadata: {
                            ministry: item.ministry,
                            department: item.department,
                            organization: item.department,
                            position_type: posInfo.position_type,
                            job_category_id: posInfo.job_category_id,
                            agency_logo: item.seal,
                            location: item.address,
                            vacancy_count: item.positionAmount,
                            education_level_ids: edu.levelIds,
                            education_levels: edu.education_levels,
                            education_requirement: edu.education_requirement,
                            accepted_majors: edu.accepted_majors,
                            requires_license: edu.requires_license,
                            license_name: edu.license_name,
                            announcement_pdf: item.fileName || "",
                        },
                        created_at: new Date().toISOString(),
                        updated_at: new Date().toISOString(),
                    });
                }
                addLog(`[Jobs] Found ${jsonResponse.length} jobs -> ${jobAdded} new, ${updateEduOps.length} backfilled.`);
            }
        } else {
            addLog(`[Warning] OCSC Jobs API returned ${jobsRes.status}.`);
        }

        // 2) Scrape OCSC Press Releases (ข่าวประชาสัมพันธ์ -> General News + images cached to R2)
        addLog('[Network] Fetching OCSC press releases (ข่าวประชาสัมพันธ์)...');
        const prRes = await fetch("https://jobapp.ocsc.go.th/jobapi/portal/pressreleases", { headers: uaHeaders });
        if (prRes.ok) {
            const prList = await prRes.json();
            if (Array.isArray(prList)) {
                let prAdded = 0;
                for (const pr of prList) {
                    const externalLink = "https://job.ocsc.go.th/portal/news/" + pr.id;
                    if (existingMap.has(externalLink)) continue;
                    existingMap.set(externalLink, { external_link: externalLink });

                    const rawBanner = pr.banner || pr.image1 || pr.image2 || "";
                    const imageUrl = normalizeOcscImageUrl(rawBanner);

                    const extraImages: string[] = [];
                    for (const k of ["image1", "image2", "image3", "image4", "image5"]) {
                        if (pr[k] && pr[k] !== rawBanner) {
                            const norm = normalizeOcscImageUrl(pr[k]);
                            if (norm) extraImages.push(norm);
                        }
                    }

                    const textParts = [pr.text1, pr.text2, pr.text3, pr.text4, pr.text5]
                        .map((t) => cleanOcscHtml(t || ""))
                        .filter(Boolean);
                    const content = textParts.join("\n\n") || pr.headline || "";
                    const title = pr.headline || "ข่าวประชาสัมพันธ์ สำนักงาน ก.พ.";
                    const isScholarship = /ทุนการศึกษา|ทุนรัฐบาล|^ทุน\b|\bทุน\b|scholarship|scholar2\.ocsc\.go\.th/i.test(`${title}\n${content}`);

                    prAdded++;
                    newDocs.push({
                        id: crypto.randomUUID(),
                        title,
                        content,
                        category: isScholarship ? "ทุนการศึกษา" : "ข่าวประชาสัมพันธ์",
                        agency: "สำนักงาน ก.พ.",
                        author: "ระบบอัตโนมัติ (OCSC)",
                        external_link: externalLink,
                        status: "published",
                        application_start: pr.createDatePrint || pr.startDate || "",
                        application_end: pr.endDate || "",
                        metadata: {
                            image_url: imageUrl,
                            extra_images: extraImages,
                            source: isScholarship ? "ocsc_scholarship" : "ocsc_pressrelease",
                            create_date_print: pr.createDatePrint || "",
                        },
                        created_at: new Date().toISOString(),
                        updated_at: new Date().toISOString(),
                    });
                }
                addLog(`[Press Releases] Found ${prList.length} news -> ${prAdded} new (with R2 images).`);
            }
        } else {
            addLog(`[Warning] OCSC Press Releases API returned ${prRes.status}.`);
        }

        // 3) Scrape ThaiJob subdomains for กระทรวงการพัฒนาสังคมและความมั่นคงของมนุษย์ (พม.)
        addLog('[Network] Fetching ThaiJob announcements for พม. agencies...');
        const mSocietyDocs = await scrapeThaiJobMSociety(existingMap, uaHeaders, addLog);
        if (mSocietyDocs.length > 0) {
            newDocs.push(...mSocietyDocs);
        }
        addLog(`[ThaiJob พม.] Completed scan of ${THAIJOB_MSOCIETY_AGENCIES.length} agencies -> ${mSocietyDocs.length} new.`);

        // 4) Scrape Bangkok Metropolitan Administration (กทม. / สำนักงาน ก.ก.)
        addLog('[Network] Fetching BMA (กทม. สำนักงาน ก.ก.) announcements...');
        const bmaDocs = await scrapeBmaKsbAnnouncements(env, existingMap, uaHeaders, addLog);
        if (bmaDocs.length > 0) {
            newDocs.push(...bmaDocs);
        }
        addLog(`[BMA ก.ก.] Completed scan -> ${bmaDocs.length} new.`);

        if (updateEduOps.length > 0) {
            addLog(`[System] Backfilling education & position_type for ${updateEduOps.length} existing jobs...`);
            const updateStmt = env.DB.prepare(`
                UPDATE news
                SET education_levels = ?, education_requirement = ?, accepted_majors = ?, requires_license = ?, license_name = ?, metadata = ?, updated_at = ?
                WHERE external_link = ?
            `);
            const nowStr = new Date().toISOString();
            const updateBatch = updateEduOps.map((op: any) =>
                updateStmt.bind(
                    op.education_levels,
                    op.education_requirement,
                    op.accepted_majors,
                    op.requires_license ? 1 : 0,
                    op.license_name || "",
                    op.metadata,
                    nowStr,
                    op.external_link
                )
            );
            await env.DB.batch(updateBatch);
        }

        if (newDocs.length > 0) {
            addLog(`[System] Batch inserting ${newDocs.length} new records into D1...`);
            const stmt = env.DB.prepare(`
                INSERT INTO news (id, title, content, category, agency, author, external_link, status, application_start, application_end, education_levels, education_requirement, accepted_majors, requires_license, license_name, metadata, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `);
            const batch = newDocs.map((doc: any) =>
                stmt.bind(
                    doc.id,
                    doc.title,
                    doc.content,
                    doc.category,
                    doc.agency,
                    doc.author,
                    doc.external_link,
                    doc.status,
                    doc.application_start,
                    doc.application_end,
                    doc.education_levels || "",
                    doc.education_requirement || "",
                    doc.accepted_majors || "",
                    doc.requires_license ? 1 : 0,
                    doc.license_name || "",
                    JSON.stringify(doc.metadata),
                    doc.created_at,
                    doc.updated_at
                )
            );
            await env.DB.batch(batch);
            const newJobs = newDocs.filter((d: any) => d.category === "งานราชการ");
            if (newJobs.length > 0) {
                await notifyUsersForNewMatchingJobs(env.DB, newJobs, addLog);
            }
        }

        addLog(`[Data] Saved ${newDocs.length} total new items.`);
        addLog('[System] Scraper job completed successfully.');
    } catch (e) {
        console.error("Scraper Error Caught:", e);
        addLog('[Error] Failed to process scraper job: ' + String(e));
    }
}

const GENERIC_QUAL_TOKENS = new Set([
    "วิศวกรรม",
    "วิศวกร",
    "วิศวกรรมศาสตร์",
    "วิทยาศาสตร์",
    "เทคโนโลยี",
    "บริหาร",
    "บริหารธุรกิจ",
    "ศึกษาศาสตร์",
    "ครุศาสตร์",
    "ศิลปศาสตร์",
    "มนุษยศาสตร์",
    "สังคมศาสตร์",
    "การจัดการ",
    "ทั่วไป",
    "ประยุกต์",
    "นานาชาติ",
]);

function normalizeEducationLevel(raw: string): string {
    const s = String(raw || "").trim();
    if (!s) return "";
    if (/ปริญญาเอก|ป\.เอก/i.test(s)) return "ป.เอก";
    if (/ปริญญาโท|ป\.โท/i.test(s)) return "ป.โท";
    if (/ปริญญาตรี|ป\.ตรี/i.test(s)) return "ป.ตรี";
    if (/อนุปริญญา/i.test(s)) return "อนุปริญญา";
    if (/ประกาศนียบัตรวิชาชีพชั้นสูง|ปวส\./i.test(s)) return "ปวส.";
    if (/ประกาศนียบัตรวิชาชีพเทคนิค|ปวท\./i.test(s)) return "ปวท.";
    if (/ประกาศนียบัตรวิชาชีพ(?!ชั้นสูง|เทคนิค)|ปวช\./i.test(s)) return "ปวช.";
    return s;
}

function buildQualificationKeywords(qual: any): { specific: Set<string>; broadMajor: string } {
    const normalizeKw = (s: string) =>
        String(s || "").replace(/^(สาขาวิชา|ทาง|แขนงวิชา|วิชาเอก)/g, "").trim().toLowerCase();
    const specific = new Set<string>();
    const rawSpecific = [
        qual?.branch || "",
        ...(Array.isArray(qual?.tracks) ? qual.tracks : []),
    ];
    const subPrefixes = ["วิศวกรรม", "วิทยาการ", "เทคโนโลยี", "การจัดการ"];
    for (const raw of rawSpecific) {
        const cleaned = normalizeKw(raw);
        if (cleaned.length >= 3 && !GENERIC_QUAL_TOKENS.has(cleaned)) {
            specific.add(cleaned);
        }
        for (const pref of subPrefixes) {
            if (cleaned.startsWith(pref) && cleaned.length > pref.length + 2) {
                const sub = cleaned.slice(pref.length).trim();
                if (sub.length >= 3 && !GENERIC_QUAL_TOKENS.has(sub)) {
                    specific.add(sub);
                }
            }
        }
    }
    const broadMajor = normalizeKw(qual?.majorField || "");
    if (specific.size === 0 && broadMajor.length >= 3 && !GENERIC_QUAL_TOKENS.has(broadMajor)) {
        specific.add(broadMajor);
    }
    return { specific, broadMajor };
}

// Specialized job titles that almost always require a specific professional degree
// Used only to filter out obviously incompatible "ตามไฟล์แนบ/ตามประกาศ" jobs
const SPECIALIZED_TITLE_PATTERNS: Array<{ re: RegExp; allowedKw: RegExp }> = [
    { re: /นิติกร|ด้านกฎหมาย/i, allowedKw: /นิติ|กฎหมาย/i },
    { re: /พยาบาล/i, allowedKw: /พยาบาล/i },
    { re: /นายแพทย์|แพทย์ปฏิบัติการ|ทันตแพทย์|ผู้ช่วยทันตแพทย์/i, allowedKw: /แพทย์|ทันต|แพทย|สาธารณสุข/i },
    { re: /เภสัชกร/i, allowedKw: /เภสัช/i },
    { re: /สัตวแพทย์|สัตวบาล/i, allowedKw: /สัตว|เกษตร/i },
    { re: /สถาปนิก/i, allowedKw: /สถาปัตย/i },
    { re: /นักจิตวิทยา/i, allowedKw: /จิตวิทยา/i },
    { re: /นักกายภาพบำบัด/i, allowedKw: /กายภาพ/i },
    { re: /เทคนิคการแพทย์|รังสีการแพทย์/i, allowedKw: /เทคนิคการแพทย์|รังสี/i },
    { re: /นักวิทยาศาสตร์การแพทย์/i, allowedKw: /วิทยาศาสตร์|ชีว|เคมี|จุลชีว|เทคนิคการแพทย์|การแพทย์|สาธารณสุข/i },
    { re: /นักวิทยาศาสตร์/i, allowedKw: /วิทยาศาสตร์|เคมี|ฟิสิกส์|ชีว|จุลชีว|สิ่งแวดล้อม|เกษตร|อาหาร|เทคโนโลยีชีวภาพ|กายภาพ/i },
    { re: /นักวิชาการเงินและบัญชี|เจ้าพนักงานการเงินและบัญชี|นักบัญชี|นักวิชาการตรวจสอบบัญชี|นักตรวจสอบภาษี/i, allowedKw: /บัญชี|การเงิน|บริหารธุรกิจ|พาณิชย|เศรษฐศาสตร์/i },
    { re: /นักวิชาการภาษี|นักวิชาการสรรพสามิต|เจ้าพนักงานสรรพสามิต/i, allowedKw: /บัญชี|การเงิน|เศรษฐศาสตร์|บริหารธุรกิจ|พาณิชย|นิติ|รัฐศาสตร์|รัฐประศาสน|การจัดการ|สถิติ|คณิตศาสตร์/i },
    { re: /เศรษฐกร/i, allowedKw: /เศรษฐศาสตร์/i },
    { re: /นักประชาสัมพันธ์|เจ้าพนักงานโสตทัศนศึกษา/i, allowedKw: /นิเทศ|วารสาร|สื่อสาร|ประชาสัมพันธ์|โสต|ศิลปศาสตร์|มนุษยศาสตร์|อักษรศาสตร์|เทคโนโลยีการศึกษา/i },
    { re: /นักวิเทศสัมพันธ์/i, allowedKw: /รัฐศาสตร์|ความสัมพันธ์ระหว่างประเทศ|นิติ|ภาษา|อักษร|ศิลปศาสตร์|มนุษยศาสตร์|บริหารธุรกิจ|เศรษฐศาสตร์|นิเทศ/i },
    { re: /นักวิชาการพัสดุ|เจ้าพนักงานพัสดุ|พนักงานพัสดุ|นักจัดการกองทุน/i, allowedKw: /บริหารธุรกิจ|บัญชี|การเงิน|เศรษฐศาสตร์|นิติ|รัฐศาสตร์|รัฐประศาสน|การจัดการ|พาณิชย/i },
    { re: /\(ครู\)|ครูผู้ช่วย|อาจารย์/i, allowedKw: /ครุ|ศึกษา|สอน/i },
    { re: /วิศวกรโยธา/i, allowedKw: /โยธา/i },
    { re: /วิศวกรไฟฟ้า/i, allowedKw: /ไฟฟ้า/i },
    { re: /วิศวกรเครื่องกล/i, allowedKw: /เครื่องกล/i },
    { re: /วิศวกรสิ่งแวดล้อม/i, allowedKw: /สิ่งแวดล้อม/i },
    { re: /วิศวกรเคมี/i, allowedKw: /เคมี/i },
    { re: /วิศวกรเหมืองแร่/i, allowedKw: /เหมือง/i },
    { re: /วิศวกรอุตสาหการ/i, allowedKw: /อุตสาหการ/i },
    { re: /วิศวกรการเกษตร/i, allowedKw: /เกษตร/i },
    { re: /วิศวกรคอมพิวเตอร์/i, allowedKw: /คอมพิวเตอร์/i },
    { re: /วิศวกรชลประทาน/i, allowedKw: /ชลประทาน|โยธา/i },
    { re: /วิศวกรสำรวจ/i, allowedKw: /สำรวจ|โยธา/i },
    { re: /วิศวกรโลหการ/i, allowedKw: /โลหการ|วัสดุ/i },
    { re: /นายช่างโยธา/i, allowedKw: /โยธา|ก่อสร้าง|สำรวจ/i },
    { re: /นายช่างไฟฟ้า/i, allowedKw: /ไฟฟ้า|อิเล็กทรอนิกส์/i },
    { re: /นายช่างเครื่องกล/i, allowedKw: /เครื่องกล|ช่างยนต์|ช่างกล/i },
    { re: /เจ้าพนักงานสื่อสาร/i, allowedKw: /สื่อสาร|โทรคมนาคม|อิเล็กทรอนิกส์|ไฟฟ้า|คอมพิวเตอร์/i },
    { re: /นักวิชาการคอมพิวเตอร์|นักเทคโนโลยีสารสนเทศ|พนักงานเครื่องคอมพิวเตอร์|เจ้าพนักงานเครื่องคอมพิวเตอร์/i, allowedKw: /คอมพิวเตอร์|สารสนเทศ|ซอฟต์แวร์|ไอที|ดิจิทัล|ข้อมูล/i },
    { re: /ด้านการคุ้มครองข้อมูลส่วนบุคคล/i, allowedKw: /นิติ|กฎหมาย|คอมพิวเตอร์|สารสนเทศ|ดิจิทัล|ความมั่นคงปลอดภัย/i },
    { re: /นักวิชาการสถิติ/i, allowedKw: /สถิติ|คณิตศาสตร์|ข้อมูล/i },
    { re: /กะลาสี|ช่างเครื่องเรือ|นายท้ายเรือ|สรั่งช่างกล/i, allowedKw: /เดินเรือ|พาณิชยนาวี|ช่างกลเรือ/i },
];

function isSeeAnnouncementPlaceholder(eduReq: string, acceptedMajors: string): boolean {
    if (acceptedMajors && acceptedMajors.trim().length > 0) return false;
    const req = String(eduReq || "").trim();
    if (!req || req === "-") return true;
    const hasExplicitMajor = /สาขาวิชา(?!ใดสาขาวิชาหนึ่ง)|ทุกสาขา|ไม่จำกัดสาขา/i.test(req);
    if (hasExplicitMajor) return false;
    return /ตาม(ประกาศ|ไฟล์แนบ|เอกสารแนบ|เอกสารที่แนบ|แนบท้าย)|รายละเอียด.*(ประกาศ|แนบ)/i.test(req);
}

function isIncompatibleSpecializedTitle(title: string, qualText: string): boolean {
    const t = String(title || "");
    const q = String(qualText || "");
    for (const rule of SPECIALIZED_TITLE_PATTERNS) {
        if (rule.re.test(t) && !rule.allowedKw.test(q)) {
            return true;
        }
    }
    return false;
}

function evaluateJobMatch(
    row: any,
    qual: any,
    keywordsObj: { specific: Set<string>; broadMajor: string },
    respectLicense = false
) {
    let meta: any = {};
    if (typeof row.metadata === "string") {
        try { meta = JSON.parse(row.metadata); } catch {}
    } else if (row.metadata && typeof row.metadata === "object") {
        meta = row.metadata;
    }

    const level = normalizeEducationLevel(String(qual?.level || ""));
    let rowLevels = String(row.education_levels || meta?.education_levels || "").trim();
    if (!rowLevels && row.education_requirement) {
        rowLevels = inferEducationLevelsFromText(row.education_requirement).join(", ");
    }
    const rowLevelList = rowLevels
        .split(",")
        .map((s) => normalizeEducationLevel(s))
        .filter(Boolean);
    const hasRowLevels = rowLevelList.length > 0;
    const levelMatched = !level || !hasRowLevels || rowLevelList.includes(level);
    if (!levelMatched) return null;

    const requiresLicense = Boolean(Number(row.requires_license ?? meta?.requires_license ?? 0));
    const licenseName = String(row.license_name || meta?.license_name || "");
    if (respectLicense && requiresLicense) {
        if (!qual?.has_license) return null;
        if (qual?.license_type && licenseName) {
            const userLic = String(qual.license_type).trim().toLowerCase();
            const jobLic = licenseName.toLowerCase();
            if (userLic && !jobLic.includes(userLic) && !userLic.includes(jobLic)) {
                const bothEng = userLic.includes("กว.") && jobLic.includes("กว.");
                if (!bothEng) return null;
            }
        }
    }

    const eduReqRaw = String(row.education_requirement || "");
    const acceptedMajorsRaw = String(row.accepted_majors || "");
    const eduReqText = `${acceptedMajorsRaw} ${eduReqRaw}`.toLowerCase();
    const searchHaystack = `${row.title || ""} ${eduReqText}`.toLowerCase();
    let keywordHits = 0;
    const hitTerms: string[] = [];
    for (const kw of keywordsObj.specific) {
        if (searchHaystack.includes(kw)) {
            keywordHits++;
            hitTerms.push(kw);
        }
    }

    // Only allow broadMajor (e.g. "วิศวกรรมศาสตร์") to match if the job does NOT restrict a specific "ทาง..."
    const jobRestrictsTrack = /(?:^|\s)ทาง(?!ด้าน|เลือก|ราชการ|กฎหมาย|ปกครอง|ออนไลน์|อินเทอร์เน็ต)[^\s,.;()]+/i.test(eduReqText);
    if (
        keywordHits === 0 &&
        !jobRestrictsTrack &&
        keywordsObj.broadMajor.length >= 3 &&
        searchHaystack.includes(keywordsObj.broadMajor)
    ) {
        keywordHits++;
        hitTerms.push(keywordsObj.broadMajor);
    }

    const isOpenAllMajors =
        /ทุกสาขา|ไม่จำกัดสาขา/i.test(eduReqRaw) && !jobRestrictsTrack;
    const isSeeAttach =
        hasRowLevels &&
        Boolean(level) &&
        rowLevelList.includes(level) &&
        isSeeAnnouncementPlaceholder(eduReqRaw, acceptedMajorsRaw);

    const qualCombined = `${qual?.branch || ""} ${qual?.majorField || ""} ${(qual?.tracks || []).join(" ")} ${qual?.degree || ""}`;
    const allowCheckAnnouncement =
        isSeeAttach && !isIncompatibleSpecializedTitle(row.title || "", qualCombined);

    let matchType: "exact" | "all_majors" | "check_announcement" | null = null;
    let baseScore = 0;
    if (keywordHits > 0) {
        matchType = "exact";
        baseScore = 100 + keywordHits * 10;
    } else if (level && hasRowLevels && rowLevelList.includes(level) && isOpenAllMajors) {
        matchType = "all_majors";
        baseScore = 50;
    } else if (allowCheckAnnouncement) {
        matchType = "check_announcement";
        baseScore = 10;
    }

    if (matchType) {
        const positionType = String(meta?.position_type || row.recruitment_type || "").trim() || "อื่นๆ";
        const jobCategoryId = Number(meta?.job_category_id) || (
            positionType === "ข้าราชการพลเรือน" ? 1 : positionType === "พนักงานราชการ" ? 2 : 99
        );
        return {
            id: row.id,
            title: row.title,
            agency: row.agency || meta?.department || "",
            ministry: meta?.ministry || "",
            position_type: positionType,
            job_category_id: jobCategoryId,
            announcement_pdf: meta?.announcement_pdf || "",
            vacancy_count: Number(meta?.vacancy_count) || 0,
            application_start: row.application_start || "",
            application_end: row.application_end || "",
            education_levels: rowLevels,
            education_requirement: eduReqRaw,
            accepted_majors: acceptedMajorsRaw,
            requires_license: requiresLicense,
            license_name: licenseName,
            match_type: matchType,
            hit_terms: hitTerms.slice(0, 4),
            score: baseScore + (Number(meta?.vacancy_count) || 0) * 0.01,
        };
    }
    return null;
}

function normalizeQualificationItem(q: any, hasLicense: boolean, licenseType: string) {
    const id = q?.id || null;
    return {
        uid: String(q?.uid || id || crypto.randomUUID()),
        id,
        level: String(q?.level || "").trim(),
        degree: String(q?.degree || "").trim(),
        branch: String(q?.branch || "").trim(),
        university: String(q?.university || "").trim(),
        faculty: String(q?.faculty || "").trim(),
        majorField: String(q?.majorField || "").trim(),
        tracks: Array.isArray(q?.tracks) ? q.tracks.map((t: any) => String(t).trim()).filter(Boolean) : [],
        letterNo: String(q?.letterNo || "").trim(),
        letterDate: String(q?.letterDate || "").trim(),
        cert: Boolean(q?.cert),
        has_license: hasLicense,
        license_type: licenseType,
        saved_at: String(q?.saved_at || new Date().toISOString()),
    };
}

function getQualificationDedupeKey(q: any): string {
    if (q?.id) return `id:${String(q.id)}`;
    return `txt:${String(q?.level || "").trim().toLowerCase()}|${String(q?.degree || "").trim().toLowerCase()}|${String(q?.branch || "").trim().toLowerCase()}|${String(q?.university || "").trim().toLowerCase()}`;
}

function parseQualificationsList(raw: string | null | undefined, hasLicenseRaw?: number | boolean | null, licenseTypeRaw?: string | null) {
    if (!raw) return [];
    let parsed: any = null;
    try { parsed = JSON.parse(raw); } catch { return []; }
    const arr = Array.isArray(parsed) ? parsed : (parsed && typeof parsed === "object" ? [parsed] : []);
    const first = arr[0];
    const has_license = Boolean(Number(hasLicenseRaw ?? first?.has_license ?? 0));
    const license_type = String(licenseTypeRaw ?? first?.license_type ?? "");
    return arr
        .filter((item: any) => item && typeof item === "object" && (item.branch || item.majorField || item.degree))
        .map((item: any) => normalizeQualificationItem(item, has_license, license_type));
}

async function findMatchingJobsForQualifications(db: D1Database, quals: any[], respectLicense = false) {
    if (!quals || quals.length === 0) return [];
    const preparedQuals = quals.map((q) => ({
        qual: q,
        keywords: buildQualificationKeywords(q),
    }));
    const { results: jobRows } = await db.prepare(
        `SELECT id, title, agency, application_start, application_end, education_levels, education_requirement, accepted_majors, requires_license, license_name, metadata, created_at
         FROM news
         WHERE category = 'งานราชการ' AND status = 'published'
         ORDER BY datetime(created_at) DESC
         LIMIT 300`
    ).all();

    const now = new Date();
    const matched: any[] = [];
    for (const row of (jobRows || []) as any[]) {
        const deadline = parseThaiDeadline(row.application_end || "");
        if (deadline && deadline < now) continue;

        let bestMatch: any = null;
        const matchedQualLabels: string[] = [];
        const allHitTerms = new Set<string>();

        for (const { qual, keywords } of preparedQuals) {
            const m = evaluateJobMatch(row, qual, keywords, respectLicense);
            if (!m) continue;
            const label = [qual.level, qual.branch || qual.degree].filter(Boolean).join(" • ");
            if (label && !matchedQualLabels.includes(label)) {
                matchedQualLabels.push(label);
            }
            for (const ht of m.hit_terms || []) {
                allHitTerms.add(ht);
            }
            if (!bestMatch || m.score > bestMatch.score) {
                bestMatch = m;
            }
        }

        if (bestMatch) {
            bestMatch.matched_qualifications = matchedQualLabels;
            bestMatch.hit_terms = Array.from(allHitTerms).slice(0, 6);
            matched.push(bestMatch);
        }
    }
    matched.sort((a, b) => b.score - a.score);
    return matched;
}

async function findMatchingJobsForQualification(db: D1Database, qual: any, respectLicense = false) {
    return findMatchingJobsForQualifications(db, [qual], respectLicense);
}

async function notifyUsersForNewMatchingJobs(db: D1Database, newJobs: any[], addLog?: (msg: string) => void) {
    try {
        const { results: userRows } = await db.prepare(
            `SELECT id, qualification_json, has_license, license_type FROM users
             WHERE qualification_json IS NOT NULL AND qualification_json != ''
               AND (notify_news_update IS NULL OR notify_news_update = 1)`
        ).all();

        if (!userRows || userRows.length === 0) return;

        const notifStmt = db.prepare(
            `INSERT INTO notifications (id, user_id, title, message, type, is_read, data, created_at)
             VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
        );
        const batch: any[] = [];
        const now = new Date().toISOString();

        for (const u of userRows as any[]) {
            const quals = parseQualificationsList(u.qualification_json, u.has_license, u.license_type);
            if (quals.length === 0) continue;
            const prepared = quals.map((q) => ({ qual: q, keywords: buildQualificationKeywords(q) }));

            const exactMatches: { match: any; qual: any }[] = [];
            const allMajorsMatches: { match: any; qual: any }[] = [];

            for (const job of newJobs) {
                let bestExact: { match: any; qual: any } | null = null;
                let bestAll: { match: any; qual: any } | null = null;
                for (const { qual, keywords } of prepared) {
                    const m = evaluateJobMatch(job, qual, keywords, true);
                    if (!m) continue;
                    if (m.match_type === "exact" && (!bestExact || m.score > bestExact.match.score)) {
                        bestExact = { match: m, qual };
                    } else if (m.match_type === "all_majors" && (!bestAll || m.score > bestAll.match.score)) {
                        bestAll = { match: m, qual };
                    }
                }
                if (bestExact) {
                    exactMatches.push(bestExact);
                } else if (bestAll) {
                    allMajorsMatches.push(bestAll);
                }
            }

            // Fallback: if no exact keyword match, check explicitly open all-majors jobs (do not spam check_announcement)
            const matchedForUser = exactMatches.length > 0 ? exactMatches : allMajorsMatches;

            for (const { match: m, qual } of matchedForUser.slice(0, 3)) {
                const msg =
                    m.match_type === "exact"
                        ? `งานใหม่ตรงวุฒิคุณ: ${m.title} (${m.agency})`
                        : `งานใหม่ระดับ ${qual.level || "ของคุณ"}: ${m.title} (${m.agency})`;
                batch.push(
                    notifStmt.bind(
                        crypto.randomUUID(),
                        String(u.id),
                        "พบงานราชการตรงวุฒิของคุณ",
                        msg,
                        "job_match",
                        JSON.stringify({ news_id: m.id, url: `/news/${m.id}`, match_type: m.match_type }),
                        now
                    )
                );
            }
        }

        if (batch.length > 0) {
            await db.batch(batch);
            addLog?.(`[Notify] Sent ${batch.length} job-match notifications to qualified members.`);
        }
    } catch (err) {
        console.error("notifyUsersForNewMatchingJobs error:", err);
    }
}

function parseThaiDeadline(dateStr: string) {
    if (!dateStr) return null;
    const thaiDigits = "๐๑๒๓๔๕๖๗๘๙";
    const trimmed = String(dateStr)
        .trim()
        .replace(/[๐-๙]/g, (ch) => String(thaiDigits.indexOf(ch)));
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
        const iso = new Date(trimmed);
        if (!Number.isNaN(iso.getTime())) {
            iso.setHours(23, 59, 59, 999);
            return iso;
        }
    }
    const parts = trimmed.split(/\s+/);
    if (parts.length < 3) return null;
    const day = parseInt(parts[0], 10);
    const months = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
    const monthIndex = months.findIndex((m) => parts[1].includes(m));
    if (monthIndex === -1 || Number.isNaN(day)) return null;
    let year = parseInt(parts[2], 10);
    if (Number.isNaN(year)) return null;
    if (year > 2500) year -= 543;

    const d = new Date();
    d.setFullYear(year, monthIndex, day);
    d.setHours(23, 59, 59, 999);
    return d;
}

let scholarshipSchemaReady = false;
async function ensureScholarshipSchema(db: D1Database) {
    if (scholarshipSchemaReady) return;
    await db.prepare(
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
        )`
    ).run();
    try {
        await db.prepare("ALTER TABLE users ADD COLUMN scholarship_profile_json TEXT").run();
    } catch {}
    scholarshipSchemaReady = true;
}

function matchScholarshipsForProfile(rows: any[], profile: any, qual: any, hasLicense: boolean) {
    const userAge = Number(profile?.age) || 0;
    const bachGpax = Number(profile?.gpax) || 0;
    const masterGpax = Number(profile?.master_gpax) || 0;
    const isStudying = Boolean(profile?.is_studying);
    const studyingLevel = String(profile?.studying_level || "");
    const hasMaster = Boolean(profile?.has_master);

    const normalizeKw = (s: string) =>
        String(s || "").replace(/^(สาขาวิชา|สาขา|ทาง|แขนงวิชา|วิชาเอก)/g, "").trim().toLowerCase();

    const userKeywords = new Set<string>();
    const rawMajors = [
        profile?.bachelor_major || "",
        profile?.master_major || "",
        qual?.branch || "",
        qual?.majorField || "",
        ...(Array.isArray(qual?.tracks) ? qual.tracks : []),
    ];
    const subPrefixes = ["วิศวกรรม", "วิทยาการ", "เทคโนโลยี", "การจัดการ"];
    for (const raw of rawMajors) {
        const c = normalizeKw(raw);
        if (c.length >= 3 && !GENERIC_QUAL_TOKENS.has(c)) userKeywords.add(c);
        for (const pref of subPrefixes) {
            if (c.startsWith(pref) && c.length > pref.length + 2) {
                const sub = c.slice(pref.length).trim();
                if (sub.length >= 3 && !GENERIC_QUAL_TOKENS.has(sub)) userKeywords.add(sub);
            }
        }
    }
    // Also add broad major if not empty (e.g. วิศวกรรมศาสตร์, นิติศาสตร์, รัฐศาสตร์)
    const broadList = [profile?.bachelor_major, profile?.master_major, qual?.majorField]
        .map((x) => normalizeKw(String(x || "")))
        .filter((x) => x.length >= 3);

    const matched: any[] = [];
    for (const r of rows) {
        const acceptsStudying = Number(r.accepts_studying) === 1;
        const acceptsGraduated = Number(r.accepts_graduated) === 1;
        const acceptsBachelor = Number(r.accepts_bachelor) === 1;
        const acceptsMaster = Number(r.accepts_master) === 1;
        const minGpax = Number(r.min_gpax) || 0;
        const maxAge = Number(r.max_age) || 0;
        const reqLicense = Number(r.requires_license) === 1;

        // 1. Studying / Graduated check
        if (isStudying) {
            if (!acceptsStudying) continue;
            // If studying Master's, they already hold a Bachelor's degree unless scholarship strictly requires studying Bachelor's final year (like UIS)
            if (r.program_type === "uis" && studyingLevel.includes("ป.โท")) continue;
        } else {
            if (!acceptsGraduated) continue;
        }

        // 2. Degree level check
        const userHasBach = !isStudying || studyingLevel.includes("ป.ตรี") || studyingLevel.includes("ป.โท");
        const levelOk = (acceptsBachelor && userHasBach) || (acceptsMaster && hasMaster);
        if (!levelOk) continue;

        // 3. Age check
        if (maxAge > 0 && userAge > 0 && userAge > maxAge) continue;

        // 4. GPAX check (use Master's GPAX for scholarships accepting Master's when user holds Master's)
        const effectiveGpax = acceptsMaster && hasMaster && masterGpax > 0 ? masterGpax : bachGpax;
        if (minGpax > 0 && effectiveGpax > 0 && effectiveGpax + 1e-9 < minGpax) continue;

        // 5. License check (soft tag if missing, or skip if strict? Keep with warning badge so user sees license requirement)
        const haystack = `${r.accepted_majors || ""} ${r.required_education || ""} ${r.title || ""}`.toLowerCase();
        const isAllMajors = /ทุกสาขา|ไม่จำกัดสาขา/i.test(`${r.accepted_majors || ""} ${r.required_education || ""}`);

        const hitTerms: string[] = [];
        for (const kw of userKeywords) {
            if (haystack.includes(kw)) hitTerms.push(kw);
        }
        if (hitTerms.length === 0) {
            for (const b of broadList) {
                if (haystack.includes(b)) hitTerms.push(b);
            }
        }

        const hasExplicitMajors = String(r.accepted_majors || "").trim().length > 0;
        if (hitTerms.length === 0 && !isAllMajors && hasExplicitMajors) {
            continue;
        }

        const matchType = hitTerms.length > 0 ? "exact" : isAllMajors ? "all_majors" : "check_announcement";
        const score = (matchType === "exact" ? 100 + hitTerms.length * 10 : matchType === "all_majors" ? 50 : 10) + (Number(r.quota_count) || 1) * 0.1;

        matched.push({
            ...r,
            requires_license: reqLicense,
            license_missing: reqLicense && !hasLicense,
            match_type: matchType,
            hit_terms: hitTerms.slice(0, 4),
            score,
        });
    }

    matched.sort((a, b) => b.score - a.score);
    return matched;
}

let landingHeroCardsTableReady = false;
async function ensureLandingHeroCardsTable(db: D1Database) {
    if (landingHeroCardsTableReady) return;
    await db.prepare(
        `CREATE TABLE IF NOT EXISTS landing_hero_cards (
            id TEXT PRIMARY KEY,
            section TEXT NOT NULL,
            news_id TEXT NOT NULL,
            portrait_url TEXT,
            bg_image_url TEXT,
            is_pinned INTEGER DEFAULT 0,
            sort_order INTEGER DEFAULT 0,
            created_at TEXT,
            updated_at TEXT
        )`
    ).run();
    try {
        await db.prepare("ALTER TABLE landing_hero_cards ADD COLUMN bg_image_url TEXT").run();
    } catch {}
    landingHeroCardsTableReady = true;
}

let heroPortraitsTableReady = false;
async function ensureHeroPortraitsTable(db: D1Database) {
    if (heroPortraitsTableReady) return;
    await db.prepare(
        `CREATE TABLE IF NOT EXISTS hero_portraits (
            id TEXT PRIMARY KEY,
            label TEXT,
            ministry_tag TEXT,
            image_url TEXT NOT NULL,
            is_active INTEGER DEFAULT 1,
            sort_order INTEGER DEFAULT 0,
            asset_type TEXT DEFAULT 'portrait',
            created_at TEXT,
            updated_at TEXT
        )`
    ).run();
    try {
        await db.prepare("ALTER TABLE hero_portraits ADD COLUMN asset_type TEXT DEFAULT 'portrait'").run();
    } catch {}

    const row = await db.prepare("SELECT COUNT(*) as cnt FROM hero_portraits").first<{ cnt: number }>();
    if (!row || Number(row.cnt) === 0) {
        const now = new Date().toISOString();
        const defaults = [
            { id: "hp_default_1", label: "ข้าราชการหญิง สูทกรมท่า", ministry_tag: "คลัง|สรรพสามิต|บัญชีกลาง", image_url: "/images/hero/officer-female-3.png", sort_order: 1 },
            { id: "hp_default_2", label: "ข้าราชการหญิง ชุดกากี 1", ministry_tag: "ข้าราชการ", image_url: "/images/hero/officer-uniform.png", sort_order: 2 },
            { id: "hp_default_3", label: "เจ้าหน้าที่หญิง เบลเซอร์ครีม 1", ministry_tag: "มหาวิทยาลัย|ศึกษา|สาธารณสุข", image_url: "/images/hero/officer-specialist.png", sort_order: 3 },
            { id: "hp_default_4", label: "ข้าราชการหญิง ชุดกากี 2", ministry_tag: "", image_url: "/images/hero/officer-female-4.png", sort_order: 4 },
            { id: "hp_default_5", label: "เจ้าหน้าที่หญิง เบลเซอร์ครีม 2", ministry_tag: "", image_url: "/images/hero/officer-female-5.png", sort_order: 5 },
        ];
        for (const d of defaults) {
            await db.prepare(
                "INSERT OR IGNORE INTO hero_portraits (id, label, ministry_tag, image_url, is_active, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?, ?)"
            ).bind(d.id, d.label, d.ministry_tag, d.image_url, d.sort_order, now, now).run();
        }
    }
    heroPortraitsTableReady = true;
}

async function cleanupExpiredJobs(env: Env) {
    try {
        const { results: news } = await env.DB.prepare(
            "SELECT id, category, status, application_end FROM news WHERE category = 'งานราชการ' AND status = 'published' LIMIT 500"
        ).all();
        const now = new Date();
        let expiredCount = 0;

        for (const job of (news || []) as any[]) {
            if (job.application_end) {
                const endD = parseThaiDeadline(job.application_end);
                if (endD && endD < now) {
                    await env.DB.prepare("UPDATE news SET status = ?, updated_at = ? WHERE id = ?")
                      .bind("expired", new Date().toISOString(), job.id)
                      .run();
                    expiredCount++;
                }
            }
        }
        console.log(`Job cleanup completed. Marked ${expiredCount} jobs as expired.`);
        return expiredCount;
    } catch (e) {
        console.error("Scheduled job cleanup failed", e);
        return 0;
    }
}

async function cleanupExpiredRooms(env: Env) {
    try {
        const rooms = await listExamRooms(env.DB, 1000);
        const now = new Date().getTime();
        let deletedCount = 0;
        const oneDayMs = 24 * 60 * 60 * 1000;
        
        for (const room of rooms) {
            const createdAt = new Date(String(room.created_at || room.updated_at || Date.now())).getTime();
            if (now - createdAt > oneDayMs) {
                await deleteExamRoom(env.DB, room.id);
                deletedCount++;
            }
        }
        console.log(`Room cleanup completed. Deleted ${deletedCount} expired rooms.`);
        return deletedCount;
    } catch (e) {
        console.error("Scheduled room cleanup failed", e);
        return 0;
    }
}


async function cleanupExpiredPremium(env: Env) {
  try {
    const now = new Date().toISOString();
    // Set users back to free if their premium_expiry has passed
    const res = await env.DB
      .prepare("UPDATE users SET plan_type = 'free', premium_expiry = NULL, premium_start_date = NULL, updated_at = ? WHERE plan_type = 'premium' AND premium_expiry IS NOT NULL AND premium_expiry != '' AND premium_expiry <= ?")
      .bind(now, now)
      .run();
    const downgradedCount = res.meta?.changes ?? 0;
    console.log(`Premium expiry cleanup completed. Downgraded ${downgradedCount} expired users.`);
    return downgradedCount;
  } catch (e) {
    console.error("Scheduled premium cleanup failed", e);
    return 0;
  }
}


