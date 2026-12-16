#!/usr/bin/env node
/**
 * PreExam Admin MCP Server (Stdio JSON-RPC 2.0)
 * Admin-only access enforced via verified JWT (role === "admin") on preexam-api.
 */
import readline from "node:readline";

const API_BASE = (process.env.PREEXAM_API_BASE || "https://preexam.pages.dev/api").replace(/\/+$/, "");
let cachedToken = process.env.PREEXAM_ADMIN_TOKEN || "";
let verifiedAdminUser = null;

async function ensureAdminAuth() {
  if (cachedToken && verifiedAdminUser?.role === "admin") {
    return cachedToken;
  }

  if (cachedToken) {
    const meRes = await fetch(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${cachedToken}` },
    });
    const meData = await meRes.json().catch(() => ({}));
    const user = meData?.user || meData?.data || meData;
    if (!meRes.ok || user?.role !== "admin") {
      cachedToken = "";
      verifiedAdminUser = null;
      throw new Error("FORBIDDEN: Admin role required (provided PREEXAM_ADMIN_TOKEN is invalid or not admin).");
    }
    verifiedAdminUser = user;
    return cachedToken;
  }

  const email = process.env.PREEXAM_ADMIN_EMAIL || "";
  const password = process.env.PREEXAM_ADMIN_PASSWORD || "";
  if (!email || !password) {
    throw new Error(
      "ADMIN_AUTH_REQUIRED: Set PREEXAM_ADMIN_TOKEN or (PREEXAM_ADMIN_EMAIL + PREEXAM_ADMIN_PASSWORD) in MCP env."
    );
  }

  const loginRes = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const loginData = await loginRes.json().catch(() => ({}));
  const token = loginData?.token || loginData?.data?.token;
  const user = loginData?.user || loginData?.data?.user;

  if (!loginRes.ok || !token) {
    throw new Error(`ADMIN_LOGIN_FAILED (${loginRes.status}): ${loginData?.message || "Invalid credentials"}`);
  }
  if (user?.role !== "admin") {
    throw new Error(`FORBIDDEN: User "${email}" has role "${user?.role || "unknown"}", admin role required.`);
  }

  cachedToken = token;
  verifiedAdminUser = user;
  return cachedToken;
}

async function apiCall(method, path, body = undefined) {
  const token = await ensureAdminAuth();
  const headers = {
    Authorization: `Bearer ${token}`,
  };
  const opts = { method, headers };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(`${API_BASE}${path}`, opts);
  const text = await res.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = text;
  }
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      cachedToken = "";
      verifiedAdminUser = null;
    }
    throw new Error(`HTTP ${res.status} on ${method} ${path}: ${typeof parsed === "string" ? parsed : JSON.stringify(parsed)}`);
  }
  return parsed;
}

const TOOLS = [
  // 1. Dashboard & Reports
  {
    name: "admin_get_dashboard_stats",
    description: "Get Admin dashboard overview statistics (users, questions, revenue, rooms).",
    inputSchema: { type: "object", properties: {} },
    handler: () => apiCall("GET", "/admin/stats"),
  },
  {
    name: "admin_get_reports",
    description: "Get reported content / moderation reports queue.",
    inputSchema: { type: "object", properties: {} },
    handler: () => apiCall("GET", "/admin/reports"),
  },

  // 2. Users
  {
    name: "admin_list_users",
    description: "List all registered users with roles, plans, and statuses.",
    inputSchema: { type: "object", properties: {} },
    handler: () => apiCall("GET", "/admin/users"),
  },
  {
    name: "admin_update_user",
    description: "Update user fields (role, plan_type, display_name, etc.).",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "User ID" },
        data: { type: "object", description: "Fields to update (e.g. { role, plan_type })" },
      },
      required: ["id", "data"],
    },
    handler: ({ id, data }) => apiCall("PUT", `/admin/users/${encodeURIComponent(id)}`, data),
  },
  {
    name: "admin_update_user_status",
    description: "Ban, suspend, or activate a user.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        status: { type: "string", description: "e.g. active | banned | suspended" },
      },
      required: ["id", "status"],
    },
    handler: ({ id, status }) => apiCall("PUT", `/admin/users/${encodeURIComponent(id)}/status`, { status }),
  },
  {
    name: "admin_update_user_permissions",
    description: "Update granular permissions array/object for a user.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        permissions: { type: "array", items: { type: "string" } },
      },
      required: ["id", "permissions"],
    },
    handler: ({ id, permissions }) => apiCall("PUT", `/admin/users/${encodeURIComponent(id)}/permissions`, { permissions }),
  },
  {
    name: "admin_get_user_history",
    description: "Get exam history and activity logs for a specific user.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    },
    handler: async ({ id }) => ({
      history: await apiCall("GET", `/admin/users/${encodeURIComponent(id)}/history`),
      logs: await apiCall("GET", `/admin/users/${encodeURIComponent(id)}/logs`),
    }),
  },

  // 3. Questions & Exam Sets
  {
    name: "admin_list_questions",
    description: "List questions from the question bank with optional filters.",
    inputSchema: {
      type: "object",
      properties: {
        subject: { type: "string" },
        category: { type: "string" },
        limit: { type: "number" },
      },
    },
    handler: ({ subject, category, limit = 50 }) => {
      const p = new URLSearchParams({ orderBy: "id", limit: String(limit) });
      if (subject) p.set("subject", subject);
      if (category) p.set("category", category);
      return apiCall("GET", `/questions?${p.toString()}`);
    },
  },
  {
    name: "admin_create_question",
    description: "Create a new exam question in D1.",
    inputSchema: {
      type: "object",
      properties: {
        question_text: { type: "string" },
        choice_a: { type: "string" },
        choice_b: { type: "string" },
        choice_c: { type: "string" },
        choice_d: { type: "string" },
        correct_answer: { type: "string", enum: ["A", "B", "C", "D"] },
        subject: { type: "string" },
        explanation: { type: "string" },
        catalogs: { type: "array", items: { type: "string" } },
      },
      required: ["question_text", "choice_a", "choice_b", "choice_c", "choice_d", "correct_answer", "subject"],
    },
    handler: (args) => apiCall("POST", "/questions", args),
  },
  {
    name: "admin_update_question",
    description: "Update an existing exam question by ID.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        data: { type: "object" },
      },
      required: ["id", "data"],
    },
    handler: ({ id, data }) => apiCall("PUT", `/questions/${encodeURIComponent(id)}`, data),
  },
  {
    name: "admin_delete_question",
    description: "Delete a question by ID.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string" } },
      required: ["id"],
    },
    handler: ({ id }) => apiCall("DELETE", `/questions/${encodeURIComponent(id)}`),
  },
  {
    name: "admin_list_user_questions",
    description: "List user-submitted questions for moderation.",
    inputSchema: { type: "object", properties: {} },
    handler: () => apiCall("GET", "/admin/user-questions"),
  },
  {
    name: "admin_manage_exam_sets",
    description: "List, create, update, or delete exam sets.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["list", "create", "update", "delete", "catalogs", "catalog_counts"] },
        id: { type: "string" },
        data: { type: "object" },
      },
      required: ["action"],
    },
    handler: ({ action, id, data }) => {
      if (action === "list") return apiCall("GET", "/admin/exam-sets");
      if (action === "catalogs") return apiCall("GET", "/admin/catalogs");
      if (action === "catalog_counts") return apiCall("GET", "/admin/catalogs/counts");
      if (action === "create") return apiCall("POST", "/admin/exam-sets", data || {});
      if (action === "update") return apiCall("PUT", `/admin/exam-sets/${encodeURIComponent(id)}`, data || {});
      if (action === "delete") return apiCall("DELETE", `/admin/exam-sets/${encodeURIComponent(id)}`);
      throw new Error("Invalid action");
    },
  },

  // 4. Payments & Plans
  {
    name: "admin_list_payments",
    description: "List all user payment submissions (pending & history).",
    inputSchema: { type: "object", properties: {} },
    handler: () => apiCall("GET", "/admin/payments"),
  },
  {
    name: "admin_review_payment",
    description: "Approve or reject a pending user payment.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        decision: { type: "string", enum: ["approve", "reject"] },
        type: { type: "string" },
        reason: { type: "string" },
      },
      required: ["id", "decision"],
    },
    handler: ({ id, decision, type, reason }) =>
      decision === "approve"
        ? apiCall("POST", `/admin/payments/${encodeURIComponent(id)}/approve`, { type })
        : apiCall("POST", `/admin/payments/${encodeURIComponent(id)}/reject`, { reason: reason || "", type }),
  },
  {
    name: "admin_manage_payment_plans",
    description: "List, create, update, or delete subscription payment plans.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["list", "create", "update", "delete"] },
        id: { type: "string" },
        data: { type: "object" },
      },
      required: ["action"],
    },
    handler: ({ action, id, data }) => {
      if (action === "list") return apiCall("GET", "/admin/payments/plans");
      if (action === "create") return apiCall("POST", "/admin/payments/plans", data || {});
      if (action === "update") return apiCall("PUT", `/admin/payments/plans/${encodeURIComponent(id)}`, data || {});
      if (action === "delete") return apiCall("DELETE", `/admin/payments/plans/${encodeURIComponent(id)}`);
      throw new Error("Invalid action");
    },
  },

  // 5. News, Scraper & Hero Portraits
  {
    name: "admin_manage_news",
    description: "List, create, update, delete, or toggle feature on news/government job items.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["list", "create", "update", "delete", "toggle_feature"] },
        id: { type: "string" },
        data: { type: "object" },
      },
      required: ["action"],
    },
    handler: ({ action, id, data }) => {
      if (action === "list") return apiCall("GET", "/news?limit=100");
      if (action === "create") return apiCall("POST", "/news", data || {});
      if (action === "update") return apiCall("PUT", `/news/${encodeURIComponent(id)}`, data || {});
      if (action === "delete") return apiCall("DELETE", `/news/${encodeURIComponent(id)}`);
      if (action === "toggle_feature") return apiCall("PUT", `/news/${encodeURIComponent(id)}/feature`);
      throw new Error("Invalid action");
    },
  },
  {
    name: "admin_manage_hero_portraits",
    description: "List, AI-generate prompt, AI-generate image (auto R2/D1), update, or delete Hero Portraits.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["list", "top5", "generate_prompt", "generate_image", "update", "delete"] },
        id: { type: "string" },
        data: { type: "object" },
      },
      required: ["action"],
    },
    handler: ({ action, id, data }) => {
      if (action === "list") return apiCall("GET", "/admin/hero-portraits");
      if (action === "top5") return apiCall("GET", "/news/hero-top5");
      if (action === "generate_prompt") return apiCall("POST", "/admin/hero-portraits/prompt", data || {});
      if (action === "generate_image") return apiCall("POST", "/admin/hero-portraits/generate", data || {});
      if (action === "update") return apiCall("PUT", `/admin/hero-portraits/${encodeURIComponent(id)}`, data || {});
      if (action === "delete") return apiCall("DELETE", `/admin/hero-portraits/${encodeURIComponent(id)}`);
      throw new Error("Invalid action");
    },
  },
  {
    name: "admin_scraper_and_generator",
    description: "Trigger or inspect OCSC Scraper (jobs + General News press releases), expired-job cleanup, or AI Question Generator.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["scraper_start", "scraper_status", "cleanup_jobs", "generator_start", "generator_status"],
        },
      },
      required: ["action"],
    },
    handler: ({ action }) => {
      if (action === "scraper_start") return apiCall("POST", "/admin/scraper/start");
      if (action === "scraper_status") return apiCall("GET", "/admin/scraper/status");
      if (action === "cleanup_jobs") return apiCall("POST", "/admin/jobs/cleanup");
      if (action === "generator_start") return apiCall("POST", "/admin/generator/start");
      if (action === "generator_status") return apiCall("GET", "/admin/generator/status");
      throw new Error("Invalid action");
    },
  },

  // 6. Arcade, Rooms & Seasons
  {
    name: "admin_manage_arcade",
    description: "List or update Arcade games configuration.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["list", "save"] },
        data: { type: "object" },
      },
      required: ["action"],
    },
    handler: ({ action, data }) =>
      action === "list" ? apiCall("GET", "/admin/arcade") : apiCall("POST", "/admin/arcade", data || {}),
  },
  {
    name: "admin_manage_rooms",
    description: "List active multiplayer/arcade rooms or force-close a room by ID.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["list", "close"] },
        id: { type: "string" },
      },
      required: ["action"],
    },
    handler: ({ action, id }) =>
      action === "list" ? apiCall("GET", "/rooms?limit=100") : apiCall("DELETE", `/rooms/${encodeURIComponent(id)}`),
  },
  {
    name: "admin_manage_seasons",
    description: "List, create, or update leaderboard seasons.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["list", "create", "update"] },
        id: { type: "string" },
        data: { type: "object" },
      },
      required: ["action"],
    },
    handler: ({ action, id, data }) => {
      if (action === "list") return apiCall("GET", "/admin/seasons");
      if (action === "create") return apiCall("POST", "/admin/seasons", data || {});
      if (action === "update") return apiCall("PUT", `/admin/seasons/${encodeURIComponent(id)}`, data || {});
      throw new Error("Invalid action");
    },
  },

  // 7. Business, Community, Ads & Inbox
  {
    name: "admin_list_businesses",
    description: "List all registered business pages (Business Manager).",
    inputSchema: { type: "object", properties: {} },
    handler: () => apiCall("GET", "/admin/businesses"),
  },
  {
    name: "admin_list_community_threads",
    description: "List community threads for Admin moderation.",
    inputSchema: { type: "object", properties: {} },
    handler: () => apiCall("GET", "/admin/threads"),
  },
  {
    name: "admin_manage_ads",
    description: "List pending ads or approve/reject an ad.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["list_pending", "approve", "reject"] },
        id: { type: "string" },
      },
      required: ["action"],
    },
    handler: ({ action, id }) => {
      if (action === "list_pending") return apiCall("GET", "/admin/ads/pending");
      if (action === "approve") return apiCall("POST", `/admin/ads/${encodeURIComponent(id)}/approve`);
      if (action === "reject") return apiCall("POST", `/admin/ads/${encodeURIComponent(id)}/reject`);
      throw new Error("Invalid action");
    },
  },
  {
    name: "admin_manage_inbox",
    description: "Read admin inbox messages or broadcast a message to users.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["list", "broadcast"] },
        data: { type: "object" },
      },
      required: ["action"],
    },
    handler: ({ action, data }) =>
      action === "list"
        ? apiCall("GET", "/admin/messages")
        : apiCall("POST", "/admin/messages/broadcast", data || {}),
  },

  // 8. System Settings, Legal, Backups & E-Books
  {
    name: "admin_manage_settings_and_legal",
    description: "Get or update system settings or PDPA/Privacy Policy.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["get_settings", "update_settings", "get_policy", "update_policy"] },
        data: { type: "object" },
      },
      required: ["action"],
    },
    handler: ({ action, data }) => {
      if (action === "get_settings") return apiCall("GET", "/admin/settings");
      if (action === "update_settings") return apiCall("PUT", "/admin/settings", data || {});
      if (action === "get_policy") return apiCall("GET", "/legal/policy");
      if (action === "update_policy") return apiCall("PUT", "/legal/policy", data || {});
      throw new Error("Invalid action");
    },
  },
  {
    name: "admin_get_backups",
    description: "List database backups and backup logs.",
    inputSchema: { type: "object", properties: {} },
    handler: async () => ({
      backups: await apiCall("GET", "/admin/backups"),
      logs: await apiCall("GET", "/admin/backups/logs"),
    }),
  },
  {
    name: "admin_ebooks_support",
    description: "Recover a paid E-Book order by email or resend delivery email by orderId.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["recover_by_email", "resend_email"] },
        email: { type: "string" },
        orderId: { type: "string" },
      },
      required: ["action"],
    },
    handler: ({ action, email, orderId }) =>
      action === "recover_by_email"
        ? apiCall("POST", "/ebooks/recover-order", { email })
        : apiCall("POST", "/ebooks/resend-email", { orderId }),
  },
];

const toolMap = new Map(TOOLS.map((t) => [t.name, t]));

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;

  let req;
  try {
    req = JSON.parse(trimmed);
  } catch {
    return;
  }

  const { id, method, params } = req;
  if (id === undefined) {
    // Notification (no response expected)
    return;
  }

  try {
    if (method === "initialize") {
      return send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "preexam-admin-mcp", version: "1.0.0" },
        },
      });
    }

    if (method === "ping") {
      return send({ jsonrpc: "2.0", id, result: {} });
    }

    if (method === "tools/list") {
      return send({
        jsonrpc: "2.0",
        id,
        result: {
          tools: TOOLS.map(({ name, description, inputSchema }) => ({
            name,
            description,
            inputSchema,
          })),
        },
      });
    }

    if (method === "tools/call") {
      const toolName = params?.name;
      const tool = toolMap.get(toolName);
      if (!tool) {
        return send({
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: `Unknown tool: ${toolName}` },
        });
      }
      const data = await tool.handler(params?.arguments || {});
      return send({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        },
      });
    }

    return send({
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    });
  } catch (err) {
    return send({
      jsonrpc: "2.0",
      id,
      result: {
        isError: true,
        content: [{ type: "text", text: String(err?.message || err) }],
      },
    });
  }
});
