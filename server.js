const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIR, "jarvis.json");

fs.mkdirSync(DATA_DIR, { recursive: true });

const seed = {
  profile: {
    name: "Alex",
    goals: ["Graduate with a strong portfolio", "Secure a meaningful internship"],
    preferences: { communication: "concise", focusHours: "9:00 AM–12:00 PM" },
    relationships: [{ name: "Taylor", relation: "mentor", context: "career guidance" }]
  },
  memory: [
    { id: "mem-1", category: "goal", fact: "Alex is preparing for software engineering interviews.", confidence: 0.95, updatedAt: new Date().toISOString() },
    { id: "mem-2", category: "preference", fact: "Prefers morning deep-work sessions.", confidence: 0.9, updatedAt: new Date().toISOString() }
  ],
  tasks: [
    { id: "task-1", title: "Finish distributed systems assignment", domain: "education", priority: "high", status: "in_progress", due: "2026-12-18", source: "Canvas" },
    { id: "task-2", title: "Review internship applications", domain: "career", priority: "medium", status: "pending", due: "2026-12-19", source: "JARVIS" },
    { id: "task-3", title: "Complete upper-body workout", domain: "fitness", priority: "medium", status: "pending", due: "2026-12-17", source: "Fitness plan" }
  ],
  calendar: [
    { id: "event-1", title: "Algorithms lecture", startsAt: "2026-12-18T10:00:00", endsAt: "2026-12-18T11:15:00", domain: "education" },
    { id: "event-2", title: "Mentor call", startsAt: "2026-12-18T15:00:00", endsAt: "2026-12-18T15:30:00", domain: "career" }
  ],
  opportunities: [
    { id: "opp-1", title: "Software Engineering Intern", organization: "Northstar Labs", source: "Verified career board", status: "open", qualityScore: 92, why: "Matches your systems interests and early-career profile.", verified: true, expires: "2026-12-31" },
    { id: "opp-2", title: "Research Assistant — Human-Centered AI", organization: "State University", source: "University careers", status: "open", qualityScore: 88, why: "Uses your course work and matches your portfolio goals.", verified: true, expires: "2027-01-15" }
  ],
  approvals: [],
  actionLog: [
    { id: "log-1", action: "Synchronized Canvas assignments", result: "success", at: new Date().toISOString(), consequential: false }
  ],
  settings: { autonomy: "guided", pause: false, wakeWord: true }
};

function loadState() {
  if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, JSON.stringify(seed, null, 2));
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
}

let state = loadState();

function saveState() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2));
}

function id(prefix) {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function json(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 1_000_000) req.destroy();
    });
    req.on("end", () => {
      if (!body) return resolve({});
      try { resolve(JSON.parse(body)); } catch { reject(new Error("Invalid JSON")); }
    });
  });
}

function generateBriefing() {
  const urgent = state.tasks.filter(task => task.priority === "high" && task.status !== "done");
  const pendingApprovals = state.approvals.filter(item => item.status === "pending");
  return {
    headline: "Your day is focused on school and preparation.",
    summary: `${urgent.length} high-priority task needs attention. ${state.calendar.length} commitments are on your calendar.`,
    highlights: [
      urgent[0] ? `${urgent[0].title} is due soon.` : "No urgent task is currently due.",
      `${state.opportunities.length} verified opportunities match your profile.`,
      pendingApprovals.length ? `${pendingApprovals.length} actions are awaiting your approval.` : "Nothing consequential is pending."
    ],
    taskIds: urgent.map(task => task.id)
  };
}

function respondToMessage(message) {
  const text = String(message || "").trim();
  const lower = text.toLowerCase();
  if (!text) return "What would you like to handle?";
  if (lower.includes("brief") || lower.includes("today")) {
    const b = generateBriefing();
    return `${b.headline} ${b.summary} ${b.highlights.join(" ")}`;
  }
  if (lower.includes("task") || lower.includes("todo")) {
    const open = state.tasks.filter(task => task.status !== "done");
    return open.length
      ? `Open tasks: ${open.map(task => `${task.title} (${task.priority})`).join("; ")}.`
      : "There are no open tasks.";
  }
  if (lower.includes("opportunit") || lower.includes("job") || lower.includes("intern")) {
    return `The strongest verified match is ${state.opportunities[0].title} at ${state.opportunities[0].organization}, with a quality score of ${state.opportunities[0].qualityScore}.`;
  }
  if (lower.includes("pause")) {
    state.settings.pause = true;
    saveState();
    return "Autonomous activity is paused. Your approval queue remains available.";
  }
  if (lower.includes("resume")) {
    state.settings.pause = false;
    saveState();
    return "Autonomous activity has resumed.";
  }
  if (lower.includes("remember") || lower.includes("my ") && lower.includes(" is ")) {
    const fact = text.replace(/^jarvis,?\s*/i, "").replace(/^remember\s*/i, "").trim();
    const memory = { id: id("mem"), category: "fact", fact, confidence: 0.85, updatedAt: new Date().toISOString() };
    state.memory.push(memory);
    saveState();
    return `I've saved that: ${fact}`;
  }
  if (lower.includes("workout") || lower.includes("fitness")) {
    return "Your planned upper-body workout is next. I’ll adjust it later if your recovery or schedule changes.";
  }
  if (lower.includes("add task") || lower.includes("create task")) {
    const title = text.replace(/^(jarvis,?\s*)?(add|create)\s*(a\s*)?task\s*(to\s*)?/i, "").trim() || "New task";
    const task = { id: id("task"), title, domain: "personal", priority: "medium", status: "pending", due: null, source: "Voice" };
    state.tasks.push(task);
    saveState();
    return `I added “${title}” to your tasks.`;
  }
  return "I understand. I’ve kept this in context and can help organize it, but this prototype needs a connected provider for the final action.";
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (req.method === "GET" && url.pathname === "/api/state") return json(res, 200, state);
    if (req.method === "GET" && url.pathname === "/api/briefing") return json(res, 200, generateBriefing());

    if (req.method === "POST" && url.pathname === "/api/chat") {
      const body = await readBody(req);
      const reply = respondToMessage(body.message);
      const entry = { id: id("chat"), role: "user", text: body.message, at: new Date().toISOString() };
      const response = { id: id("chat"), role: "assistant", text: reply, at: new Date().toISOString() };
      state.actionLog.unshift({ id: id("log"), action: "Processed voice/text instruction", result: "success", at: new Date().toISOString(), consequential: false });
      saveState();
      return json(res, 200, { user: entry, assistant: response });
    }

    if (req.method === "POST" && url.pathname === "/api/tasks") {
      const body = await readBody(req);
      if (!body.title) return json(res, 400, { error: "title is required" });
      const task = { id: id("task"), title: body.title, domain: body.domain || "personal", priority: body.priority || "medium", status: "pending", due: body.due || null, source: "User" };
      state.tasks.push(task);
      saveState();
      return json(res, 201, task);
    }

    if (req.method === "PATCH" && url.pathname.startsWith("/api/tasks/")) {
      const taskId = decodeURIComponent(url.pathname.split("/").pop());
      const task = state.tasks.find(item => item.id === taskId);
      if (!task) return json(res, 404, { error: "Task not found" });
      const body = await readBody(req);
      Object.assign(task, body);
      saveState();
      return json(res, 200, task);
    }

    if (req.method === "POST" && url.pathname === "/api/approvals") {
      const body = await readBody(req);
      if (!body.action) return json(res, 400, { error: "action is required" });
      const approval = { id: id("approval"), action: body.action, details: body.details || "", status: "pending", at: new Date().toISOString() };
      state.approvals.unshift(approval);
      saveState();
      return json(res, 201, approval);
    }

    if (req.method === "POST" && url.pathname.startsWith("/api/approvals/")) {
      const approvalId = decodeURIComponent(url.pathname.split("/").pop());
      const approval = state.approvals.find(item => item.id === approvalId);
      if (!approval) return json(res, 404, { error: "Approval not found" });
      const body = await readBody(req);
      if (!["approved", "declined"].includes(body.status)) return json(res, 400, { error: "Invalid status" });
      approval.status = body.status;
      state.actionLog.unshift({ id: id("log"), action: approval.action, result: body.status, at: new Date().toISOString(), consequential: true });
      saveState();
      return json(res, 200, approval);
    }

    if (req.method === "PATCH" && url.pathname === "/api/settings") {
      const body = await readBody(req);
      state.settings = { ...state.settings, ...body };
      saveState();
      return json(res, 200, state.settings);
    }

    if (req.method === "DELETE" && url.pathname.startsWith("/api/memory/")) {
      const memoryId = decodeURIComponent(url.pathname.split("/").pop());
      state.memory = state.memory.filter(item => item.id !== memoryId);
      saveState();
      return json(res, 200, { deleted: memoryId });
    }

    if (req.method === "GET" && url.pathname === "/api/export") {
      res.writeHead(200, { "Content-Type": "application/json", "Content-Disposition": "attachment; filename=jarvis-export.json" });
      return res.end(JSON.stringify(state, null, 2));
    }

    if (req.method === "GET") {
      let pathname = url.pathname === "/" ? "/index.html" : url.pathname;
      pathname = path.normalize(pathname).replace(/^(\.\.[/\\])+/, "");
      const file = path.join(PUBLIC_DIR, pathname);
      if (!file.startsWith(PUBLIC_DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        return json(res, 404, { error: "Not found" });
      }
      res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
      return fs.createReadStream(file).pipe(res);
    }

    json(res, 405, { error: "Method not allowed" });
  } catch (error) {
    json(res, 500, { error: error.message || "Internal server error" });
  }
});

const port = Number(process.env.PORT) || 3000;
server.listen(port, () => console.log(`JARVIS is running at http://localhost:${port}`));
