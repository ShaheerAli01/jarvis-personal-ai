let state = null;
let activeView = "briefing";

const view = document.getElementById("view");
const viewTitle = document.getElementById("viewTitle");
const chatDialog = document.getElementById("chatDialog");

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) }
  });
  if (!response.ok) throw new Error((await response.json()).error || "Request failed");
  return response.json();
}

async function refresh() {
  state = await api("/api/state");
  syncPause();
  render();
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[char]);
}

function syncPause() {
  const paused = state.settings.pause;
  document.getElementById("pauseLabel").textContent = paused ? "Autonomy paused" : "Autonomy active";
  document.querySelector(".pause-button .status-dot").style.background = paused ? "#a8adb2" : "#79b49d";
  syncMicrophoneButton();
  if (window.jarvisWakeControls) {
    if (!state.settings.wakeWord) window.jarvisWakeControls.disable();
    else if (paused) window.jarvisWakeControls.stop();
    else window.jarvisWakeControls.start();
  }
}

function syncMicrophoneButton() {
  const enabled = state.settings.wakeWord;
  const button = document.getElementById("microphoneButton");
  button.setAttribute("aria-pressed", String(enabled));
  button.classList.toggle("muted", !enabled);
  button.title = enabled ? "Turn microphone off" : "Turn microphone on";
  document.getElementById("microphoneLabel").textContent = enabled ? "Microphone on" : "Microphone off";
}

async function setMicrophoneEnabled(enabled) {
  if (!enabled) {
    state.settings.wakeWord = false;
    syncMicrophoneButton();
    window.jarvisWakeControls?.disable();
  }
  const settings = await api("/api/settings", {
    method: "PATCH",
    body: JSON.stringify({ wakeWord: enabled })
  });
  state.settings = { ...state.settings, ...settings };
  syncPause();
}

function isMicrophoneOffCommand(phrase) {
  const normalized = String(phrase || "").toLowerCase().replace(/[^\w\s]/g, " ").replace(/\s+/g, " ").trim();
  return /^(please )?(stop listening|mute( the microphone)?|turn off( the)? microphone|disable( the)? microphone|go quiet|stop hearing me)( please)?$/.test(normalized);
}

async function handleMicrophoneOffCommand(phrase) {
  if (window.jarvisDesktop?.showWindow) window.jarvisDesktop.showWindow();
  if (!chatDialog.open) openChat();
  appendMessage("user", phrase);
  try {
    await setMicrophoneEnabled(false);
    appendMessage("assistant", "Microphone off. I won’t listen for wake words until you turn it back on with the sidebar button.");
  } catch (error) {
    appendMessage("assistant", `Voice capture is stopped, but I couldn't save the microphone setting: ${error.message}`);
  }
}

function render() {
  document.querySelectorAll(".nav-item[data-view]").forEach(button => button.classList.toggle("active", button.dataset.view === activeView));
  const titles = { briefing: "Good morning, Alex.", tasks: "Tasks", career: "Career opportunities", memory: "Personal memory", approvals: "Approvals", settings: "Settings" };
  viewTitle.textContent = titles[activeView];
  if (activeView === "briefing") renderBriefing();
  if (activeView === "tasks") renderTasks();
  if (activeView === "career") renderCareer();
  if (activeView === "memory") renderMemory();
  if (activeView === "approvals") renderApprovals();
  if (activeView === "settings") renderSettings();
}

function renderBriefing() {
  const urgent = state.tasks.filter(task => task.status !== "done");
  view.innerHTML = `
    <div class="grid">
      <section class="card brief-card">
        <h2>Your day, organized</h2>
        <p>Finish the highest-impact work early. JARVIS has checked your schedule and filtered the noise.</p>
        <ul>
          <li>${escapeHtml(urgent[0]?.title || "No urgent work")} is the next priority.</li>
          <li>${state.calendar.length} commitments are on your calendar.</li>
          <li>${state.opportunities.length} verified career matches need review.</li>
        </ul>
      </section>
      <section class="card focus-card">
        <h3>System status</h3>
        <div class="metric-row">
          <div class="metric"><strong>${urgent.length}</strong><span>Open tasks</span></div>
          <div class="metric"><strong>${state.calendar.length}</strong><span>Events</span></div>
          <div class="metric"><strong>${state.approvals.filter(a => a.status === "pending").length}</strong><span>Approvals</span></div>
        </div>
      </section>
      ${taskCard()}
      <section class="card side-card">
        <h3>Top opportunity</h3>
        ${state.opportunities[0] ? `<strong>${escapeHtml(state.opportunities[0].title)}</strong><p class="task-meta">${escapeHtml(state.opportunities[0].organization)}</p><p>${escapeHtml(state.opportunities[0].why)}</p>` : "<p>No verified opportunities.</p>"}
      </section>
    </div>`;
  bindTaskChecks();
}

function taskCard() {
  const tasks = state.tasks.slice(0, 5);
  return `<section class="card wide-card"><h3>Priority queue</h3>${tasks.map(task => `
    <div class="task-row">
      <button class="task-check ${task.status === "done" ? "done" : ""}" data-task-id="${task.id}" aria-label="Toggle task"></button>
      <div><div class="task-title">${escapeHtml(task.title)}</div><div class="task-meta">${escapeHtml(task.domain)} · ${task.due ? escapeHtml(task.due) : "No due date"}</div></div>
      <span class="pill ${task.priority}">${escapeHtml(task.priority)}</span>
    </div>`).join("")}</section>`;
}

function bindTaskChecks() {
  document.querySelectorAll("[data-task-id]").forEach(button => button.addEventListener("click", async () => {
    const task = state.tasks.find(item => item.id === button.dataset.taskId);
    await api(`/api/tasks/${encodeURIComponent(task.id)}`, { method: "PATCH", body: JSON.stringify({ status: task.status === "done" ? "pending" : "done" }) });
    await refresh();
  }));
}

function renderTasks() {
  view.innerHTML = `
    <div class="grid"><section class="card list-card">
      <h2>Add a task</h2>
      <form id="taskForm" class="form-row">
        <input name="title" required placeholder="What needs to be done?" />
        <select name="domain"><option>personal</option><option>education</option><option>career</option><option>fitness</option><option>nutrition</option></select>
        <select name="priority"><option>medium</option><option>high</option><option>low</option></select>
        <button class="primary-button">Add task</button>
      </form>
      ${taskCard().replace('class="card wide-card"', 'class=""')}
    </section></div>`;
  document.getElementById("taskForm").addEventListener("submit", async event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await api("/api/tasks", { method: "POST", body: JSON.stringify({ title: data.get("title"), domain: data.get("domain"), priority: data.get("priority") }) });
    await refresh();
  });
  bindTaskChecks();
}

function renderCareer() {
  view.innerHTML = `<div class="grid"><section class="card list-card"><h2>Verified opportunities</h2>
    ${state.opportunities.map(op => `<div class="opportunity"><div><strong>${escapeHtml(op.title)}</strong><div class="task-meta">${escapeHtml(op.organization)} · ${escapeHtml(op.source)} · expires ${escapeHtml(op.expires)}</div><p>${escapeHtml(op.why)}</p></div><div class="score">${op.qualityScore}</div></div>`).join("")}
  </section></div>`;
}

function renderMemory() {
  view.innerHTML = `<div class="grid"><section class="card list-card"><h2>Structured memory</h2>
    ${state.memory.map(item => `<div class="memory-row"><div><strong>${escapeHtml(item.fact)}</strong><small>${escapeHtml(item.category)} · confidence ${Math.round(item.confidence * 100)}%</small></div><button class="danger-button" data-delete-memory="${item.id}">Delete</button></div>`).join("") || "<p>No memories saved.</p>"}
  </section></div>`;
  document.querySelectorAll("[data-delete-memory]").forEach(button => button.addEventListener("click", async () => {
    await api(`/api/memory/${encodeURIComponent(button.dataset.deleteMemory)}`, { method: "DELETE" });
    await refresh();
  }));
}

function renderApprovals() {
  const pending = state.approvals.filter(item => item.status === "pending");
  view.innerHTML = `<div class="grid"><section class="card list-card"><h2>Action approval queue</h2>
    ${pending.map(item => `<div class="approval-row"><div><strong>${escapeHtml(item.action)}</strong><div class="task-meta">${escapeHtml(item.details || "Consequential action")}</div></div><div class="approval-actions"><button class="danger-button" data-approval="${item.id}" data-status="declined">Decline</button><button class="primary-button" data-approval="${item.id}" data-status="approved">Approve</button></div></div>`).join("") || "<p>Nothing is awaiting approval.</p>"}
  </section></div>`;
  document.querySelectorAll("[data-approval]").forEach(button => button.addEventListener("click", async () => {
    await api(`/api/approvals/${encodeURIComponent(button.dataset.approval)}`, { method: "POST", body: JSON.stringify({ status: button.dataset.status }) });
    await refresh();
  }));
}

function renderSettings() {
  view.innerHTML = `<div class="grid"><section class="card settings-grid">
    <div class="card settings-card"><h2>Autonomy</h2><label>Permission level<select id="autonomy"><option value="observe" ${state.settings.autonomy === "observe" ? "selected" : ""}>Observe only</option><option value="guided" ${state.settings.autonomy === "guided" ? "selected" : ""}>Approve consequential actions</option><option value="routine" ${state.settings.autonomy === "routine" ? "selected" : ""}>Routine actions only</option></select></label><label><input type="checkbox" id="wakeWord" ${state.settings.wakeWord ? "checked" : ""}> Enable wake word</label><button id="saveSettings" class="primary-button">Save settings</button></div>
  </section></div>`;
  document.getElementById("saveSettings").addEventListener("click", async () => {
    await api("/api/settings", { method: "PATCH", body: JSON.stringify({ autonomy: document.getElementById("autonomy").value, wakeWord: document.getElementById("wakeWord").checked }) });
    await refresh();
  });
}

document.querySelectorAll("[data-view]").forEach(button => button.addEventListener("click", () => { activeView = button.dataset.view; render(); }));
document.getElementById("pauseButton").addEventListener("click", async () => {
  await api("/api/settings", { method: "PATCH", body: JSON.stringify({ pause: !state.settings.pause }) });
  await refresh();
});
document.getElementById("microphoneButton").addEventListener("click", async () => {
  await setMicrophoneEnabled(!state.settings.wakeWord);
});
document.getElementById("exportButton").addEventListener("click", () => window.open("/api/export"));

function openChat() {
  chatDialog.showModal();
  document.getElementById("chatInput").focus();
}
document.getElementById("voiceButton").addEventListener("click", openChat);
document.getElementById("voiceHeader").addEventListener("click", openChat);
document.getElementById("closeChat").addEventListener("click", () => chatDialog.close());

document.getElementById("chatForm").addEventListener("submit", async event => {
  event.preventDefault();
  const input = document.getElementById("chatInput");
  const text = input.value.trim();
  if (!text) return;
  appendMessage("user", text);
  input.value = "";
  const data = await api("/api/chat", { method: "POST", body: JSON.stringify({ message: text }) });
  appendMessage("assistant", data.assistant.text);
});

function appendMessage(role, text) {
  const messages = document.getElementById("chatMessages");
  const node = document.createElement("div");
  node.className = `message ${role}`;
  node.textContent = text;
  messages.appendChild(node);
  messages.scrollTop = messages.scrollHeight;
}

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

if (SpeechRecognition) {
  const wakeRecognition = new SpeechRecognition();
  wakeRecognition.continuous = true;
  wakeRecognition.interimResults = true;
  wakeRecognition.lang = document.documentElement.lang || "en-US";

  let wakeRestartTimer = null;
  let wakeListening = false;
  let suppressWakeRestart = false;
  let commandRecognition = null;

  function setWakeWordStatus(active) {
    document.getElementById("voiceButton").classList.toggle("wake-active", active);
  }

  function startWakeListening() {
    if (!state?.settings?.wakeWord || state.settings.pause || wakeListening) return;
    suppressWakeRestart = false;
    try {
      wakeRecognition.start();
    } catch {
      // Recognition is already starting or active.
    }
  }

  function stopWakeListening() {
    wakeListening = false;
    suppressWakeRestart = true;
    setWakeWordStatus(false);
    try { wakeRecognition.stop(); } catch {}
  }

  function disableMicrophone() {
    clearTimeout(wakeRestartTimer);
    stopWakeListening();
    if (commandRecognition) {
      try { commandRecognition.abort(); } catch {}
    }
    document.getElementById("chatListening").classList.remove("visible");
    document.getElementById("voiceButton").classList.remove("listening");
  }

  wakeRecognition.onstart = () => {
    wakeListening = true;
    setWakeWordStatus(true);
  };

  wakeRecognition.onend = () => {
    wakeListening = false;
    setWakeWordStatus(false);
    if (!suppressWakeRestart && state?.settings?.wakeWord && !state.settings.pause) {
      clearTimeout(wakeRestartTimer);
      wakeRestartTimer = setTimeout(startWakeListening, 350);
    }
    suppressWakeRestart = false;
  };

  wakeRecognition.onerror = event => {
    if (event.error === "not-allowed" || event.error === "service-not-allowed") {
      clearTimeout(wakeRestartTimer);
      return;
    }
    clearTimeout(wakeRestartTimer);
    wakeRestartTimer = setTimeout(startWakeListening, 1200);
  };

  wakeRecognition.onresult = event => {
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const transcript = event.results[index][0].transcript.trim();
      const normalized = transcript.toLowerCase().replace(/[^\w\s]/g, " ").replace(/\s+/g, " ").trim();
      if (isMicrophoneOffCommand(normalized)) {
        void handleMicrophoneOffCommand(transcript);
        break;
      }
      if (!/\b(hey\s+)?jarvis\b/.test(normalized)) continue;

      const wakeMatch = normalized.match(/\b(?:hey\s+)?jarvis\b(?:\s+(.+))?$/);
      const trailingCommand = wakeMatch?.[1]?.trim();
      if (isMicrophoneOffCommand(trailingCommand)) {
        void handleMicrophoneOffCommand(transcript);
        break;
      }
      activateJarvis(trailingCommand);
      break;
    }
  };

  function activateJarvis(initialCommand = "") {
    if (!state?.settings?.wakeWord) {
      openChat();
      document.getElementById("chatListening").textContent = "Microphone is off. Turn it on to use voice.";
      document.getElementById("chatListening").classList.add("visible");
      return;
    }
    stopWakeListening();
    if (window.jarvisDesktop?.showWindow) window.jarvisDesktop.showWindow();
    openChat();
    document.getElementById("chatListening").textContent = "Listening for your request...";
    document.getElementById("chatListening").classList.add("visible");
    document.getElementById("voiceButton").classList.add("listening");

    if (initialCommand) {
      document.getElementById("chatInput").value = initialCommand;
      document.getElementById("chatForm").requestSubmit();
    } else {
      startCommandRecognition();
    }
  }

  function startCommandRecognition() {
    if (commandRecognition) {
      try { commandRecognition.stop(); } catch {}
    }
    commandRecognition = new SpeechRecognition();
    commandRecognition.continuous = false;
    commandRecognition.interimResults = false;
    commandRecognition.lang = wakeRecognition.lang;

    commandRecognition.onresult = event => {
      const transcript = event.results[0][0].transcript.trim();
      if (isMicrophoneOffCommand(transcript)) {
        void handleMicrophoneOffCommand(transcript);
        return;
      }
      document.getElementById("chatInput").value = transcript;
      document.getElementById("chatForm").requestSubmit();
    };
    commandRecognition.onend = () => {
      document.getElementById("chatListening").classList.remove("visible");
      document.getElementById("voiceButton").classList.remove("listening");
    };
    commandRecognition.onerror = () => {
      document.getElementById("chatListening").textContent = "Say JARVIS to try again";
      document.getElementById("chatListening").classList.remove("visible");
      document.getElementById("voiceButton").classList.remove("listening");
    };

    try { commandRecognition.start(); } catch {}
  }

  document.getElementById("voiceButton").addEventListener("click", event => {
    event.preventDefault();
    activateJarvis();
  });
  document.getElementById("voiceHeader").addEventListener("click", event => {
    event.preventDefault();
    activateJarvis();
  });

  window.jarvisWakeControls = {
    start: startWakeListening,
    stop: stopWakeListening,
    disable: disableMicrophone,
    active: () => wakeListening
  };

  document.getElementById("chatDialog").addEventListener("close", () => {
    if (commandRecognition) {
      try { commandRecognition.stop(); } catch {}
    }
    if (state?.settings?.wakeWord && !state.settings.pause) {
      suppressWakeRestart = false;
      setTimeout(startWakeListening, 300);
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && state?.settings?.wakeWord && !state.settings.pause) startWakeListening();
  });

  refresh().then(() => startWakeListening());
} else {
  document.getElementById("chatListening").textContent = "Wake words require Chrome or Edge";
}

document.getElementById("dateLabel").textContent = new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric" }).format(new Date());

const particleCanvas = document.getElementById("particleField");
const particleContext = particleCanvas.getContext("2d");
let particles = [];

function resizeParticles() {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  particleCanvas.width = window.innerWidth * ratio;
  particleCanvas.height = window.innerHeight * ratio;
  particleCanvas.style.width = `${window.innerWidth}px`;
  particleCanvas.style.height = `${window.innerHeight}px`;
  particleContext.setTransform(ratio, 0, 0, ratio, 0, 0);
  particles = Array.from({ length: Math.min(48, Math.floor(window.innerWidth / 28)) }, () => ({
    x: Math.random() * window.innerWidth,
    y: Math.random() * window.innerHeight,
    vx: (Math.random() - .5) * .12,
    vy: (Math.random() - .5) * .12,
    radius: Math.random() * 1.2 + .35
  }));
}

function animateParticles() {
  particleContext.clearRect(0, 0, window.innerWidth, window.innerHeight);
  particleContext.fillStyle = "rgba(105, 245, 210, .28)";
  for (const particle of particles) {
    particle.x += particle.vx;
    particle.y += particle.vy;
    if (particle.x < 0) particle.x = window.innerWidth;
    if (particle.x > window.innerWidth) particle.x = 0;
    if (particle.y < 0) particle.y = window.innerHeight;
    if (particle.y > window.innerHeight) particle.y = 0;
    particleContext.beginPath();
    particleContext.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
    particleContext.fill();
  }
  requestAnimationFrame(animateParticles);
}

window.addEventListener("resize", resizeParticles);
if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  resizeParticles();
  animateParticles();
}
refresh();
