/* ═══════════════════════════════════════════════════════════════════════
   ResearchBot — Frontend Application
   Production-grade, all tools wired, non-blocking AI calls
   ═══════════════════════════════════════════════════════════════════════ */
"use strict";

// ── Markdown renderer ─────────────────────────────────────────────────────────
marked.setOptions({ breaks: true, gfm: true });
const md = (t) => marked.parse(t || "");

// ── Panel metadata ────────────────────────────────────────────────────────────
const PANELS = {
  chat:      { title: "Research Chat",        subtitle: "Ask questions, analyse papers, generate insights" },
  papers:    { title: "Paper Management",     subtitle: "Upload PDFs and run AI-powered analyses" },
  review:    { title: "Literature Review",    subtitle: "AI-synthesised review from your uploaded papers" },
  citations: { title: "Citation Manager",     subtitle: "Add, format and export academic references" },
  notes:     { title: "Research Notes",       subtitle: "Capture and organise your research insights" },
  report:    { title: "Report Generator",     subtitle: "Generate structured academic research reports" },
  analytics: { title: "Analytics Dashboard",  subtitle: "Overview of your research workspace" },
};

// ── State ─────────────────────────────────────────────────────────────────────
let activePanel = "chat";
let isSending   = false;

// ═════════════════════════════════════════════════════════════════════════════
//  NAVIGATION
// ═════════════════════════════════════════════════════════════════════════════
function switchPanel(e, panelId) {
  e.preventDefault();
  if (panelId === activePanel) return;

  document.querySelectorAll(".panel").forEach(p => p.classList.remove("active"));
  document.querySelectorAll(".sidebar-link").forEach(l => l.classList.remove("active"));

  document.getElementById(`panel-${panelId}`).classList.add("active");
  e.currentTarget.classList.add("active");

  document.getElementById("panelTitle").textContent    = PANELS[panelId].title;
  document.getElementById("panelSubtitle").textContent = PANELS[panelId].subtitle;

  // Show/hide clear button (only relevant for chat)
  document.getElementById("clearBtn").style.display = panelId === "chat" ? "" : "none";

  activePanel = panelId;

  // Lazy data load
  if (panelId === "papers")    loadPapers();
  if (panelId === "citations") loadCitations();
  if (panelId === "notes")     loadNotes();
  if (panelId === "analytics") loadAnalytics();
  if (panelId === "review")    updateReviewPapersInfo();
}

function toggleSidebar() {
  document.getElementById("sidebar").classList.toggle("collapsed");
}

// ═════════════════════════════════════════════════════════════════════════════
//  TOAST NOTIFICATIONS
// ═════════════════════════════════════════════════════════════════════════════
const TOAST_ICONS = {
  success: "bi-check-circle-fill",
  error:   "bi-x-circle-fill",
  info:    "bi-info-circle-fill",
  warn:    "bi-exclamation-triangle-fill",
};

function showToast(message, type = "info", duration = 4000) {
  const container = document.getElementById("toastContainer");
  const id = `t${Date.now()}`;
  const div = document.createElement("div");
  div.id = id;
  div.className = `toast-item toast-${type}`;
  div.innerHTML = `<i class="bi ${TOAST_ICONS[type] || "bi-info-circle-fill"} toast-icon"></i><span>${message}</span>`;
  container.appendChild(div);
  setTimeout(() => {
    div.classList.add("out");
    setTimeout(() => div.remove(), 300);
  }, duration);
}

// ═════════════════════════════════════════════════════════════════════════════
//  TASK PROGRESS (non-blocking bottom bar)
// ═════════════════════════════════════════════════════════════════════════════
function showProgress(text) {
  document.getElementById("taskProgressText").textContent = text;
  document.getElementById("taskProgress").classList.remove("d-none");
}

function hideProgress() {
  document.getElementById("taskProgress").classList.add("d-none");
}

// ═════════════════════════════════════════════════════════════════════════════
//  CHAT
// ═════════════════════════════════════════════════════════════════════════════
function handleEnter(e) {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
}

function autoGrow(el) {
  el.style.height = "auto";
  el.style.height = Math.min(el.scrollHeight, 160) + "px";
}

function quickPrompt(text) {
  const inp = document.getElementById("chatInput");
  inp.value = text;
  autoGrow(inp);
  sendMessage();
}

async function sendMessage() {
  if (isSending) return;
  const input = document.getElementById("chatInput");
  const text  = input.value.trim();
  if (!text) return;

  isSending = true;
  input.value = "";
  input.style.height = "auto";
  setSendState(false);

  // Collapse quick actions after first message
  const qa = document.getElementById("quickActions");
  if (qa) qa.style.display = "none";

  appendUserMsg(text);
  const typingId = appendTyping();

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text }),
    });
    const data = await res.json();
    removeTyping(typingId);
    appendBotMsg(data.error ? `⚠️ ${data.error}` : data.response);
  } catch (err) {
    removeTyping(typingId);
    appendBotMsg(`⚠️ Network error. Please check your connection and try again.`);
  } finally {
    isSending = false;
    setSendState(true);
    document.getElementById("chatInput").focus();
  }
}

function setSendState(enabled) {
  const btn = document.getElementById("sendBtn");
  const inp = document.getElementById("chatInput");
  btn.disabled = !enabled;
  inp.disabled = !enabled;
}

function appendUserMsg(text) {
  const c   = document.getElementById("chatMessages");
  const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const row = document.createElement("div");
  row.className = "msg-row user";
  row.innerHTML = `
    <div class="msg-avatar user"><i class="bi bi-person-fill"></i></div>
    <div class="msg-content">
      <div class="msg-bubble user">${escHtml(text)}</div>
      <div class="msg-meta">${now}</div>
    </div>`;
  c.appendChild(row);
  scrollChat();
}

function appendBotMsg(content) {
  const c   = document.getElementById("chatMessages");
  const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const row = document.createElement("div");
  row.className = "msg-row";
  row.innerHTML = `
    <div class="msg-avatar bot"><i class="bi bi-cpu-fill"></i></div>
    <div class="msg-content">
      <div class="msg-bubble bot">${md(content)}</div>
      <div class="msg-meta">${now}</div>
    </div>`;
  c.appendChild(row);
  scrollChat();
}

function appendTyping() {
  const id = `typing_${Date.now()}`;
  const c  = document.getElementById("chatMessages");
  const row = document.createElement("div");
  row.id = id;
  row.className = "msg-row";
  row.innerHTML = `
    <div class="msg-avatar bot"><i class="bi bi-cpu-fill"></i></div>
    <div class="msg-content">
      <div class="msg-bubble bot">
        <div class="typing-bubble"><span></span><span></span><span></span></div>
      </div>
    </div>`;
  c.appendChild(row);
  scrollChat();
  return id;
}

function removeTyping(id) { document.getElementById(id)?.remove(); }

function scrollChat() {
  const c = document.getElementById("chatMessages");
  c.scrollTop = c.scrollHeight;
}

async function clearChat() {
  try {
    await fetch("/api/chat/clear", { method: "POST" });
    document.getElementById("chatMessages").innerHTML = "";
    document.getElementById("quickActions").style.display = "";
    showWelcome();
    showToast("Conversation cleared", "info");
  } catch (e) {
    showToast("Failed to clear chat", "error");
  }
}

async function loadChatHistory() {
  try {
    const res   = await fetch("/api/chat/history");
    const turns = await res.json();
    if (!turns.length) { showWelcome(); return; }
    // Hide quick actions if there's history
    document.getElementById("quickActions").style.display = "none";
    turns.forEach(t => {
      if (t.role === "user") appendUserMsg(t.content);
      else appendBotMsg(t.content);
    });
  } catch (_) { showWelcome(); }
}

function showWelcome() {
  appendBotMsg(
    `## Welcome to ResearchBot 👋

I'm your AI-powered research assistant, running on **IBM Watsonx.ai** with the **Llama 3.3 70B** model.

Here's what I can help you with:
- 📄 **Summarise** uploaded research papers
- 🔍 **Identify research gaps** and future directions
- 💡 **Suggest hypotheses** based on evidence
- 📚 **Generate literature reviews** with proper citations
- 📊 **Create structured research reports**
- 🔖 **Manage citations** in APA, MLA, IEEE, and more

Upload a PDF from the **Papers** tab or use the quick actions below to get started!`
  );
}

// ═════════════════════════════════════════════════════════════════════════════
//  PAPER UPLOAD
// ═════════════════════════════════════════════════════════════════════════════
function previewFile(input) {
  const preview   = document.getElementById("filePreview");
  const nameEl    = document.getElementById("filePreviewName");
  const sizeEl    = document.getElementById("filePreviewSize");
  if (!input.files.length) { preview.classList.add("d-none"); return; }
  const f = input.files[0];
  nameEl.textContent = f.name;
  sizeEl.textContent = `(${(f.size / 1024).toFixed(1)} KB)`;
  preview.classList.remove("d-none");
  // Auto-fill title from filename
  if (!document.getElementById("paperTitle").value) {
    document.getElementById("paperTitle").value = f.name.replace(/\.pdf$/i, "").replace(/[-_]/g, " ");
  }
}

function handleDragOver(e) {
  e.preventDefault();
  document.getElementById("dropZone").classList.add("drag-over");
}
function handleDragLeave(e) {
  document.getElementById("dropZone").classList.remove("drag-over");
}

function handleDrop(e) {
  e.preventDefault();
  document.getElementById("dropZone").classList.remove("drag-over");
  const dt = e.dataTransfer;
  if (dt.files.length) {
    const fileInput = document.getElementById("pdfFile");
    fileInput.files = dt.files;
    previewFile(fileInput);
  }
}

async function uploadPaper() {
  const fileInput = document.getElementById("pdfFile");
  if (!fileInput.files.length) { showToast("Please select a PDF file", "warn"); return; }
  const file = fileInput.files[0];
  if (!file.name.toLowerCase().endsWith(".pdf")) { showToast("Only PDF files are accepted", "warn"); return; }

  const btn = document.getElementById("uploadBtn");
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>Uploading…`;

  showProgress("Uploading and analysing paper…");

  const formData = new FormData();
  formData.append("file", file);
  formData.append("title",   document.getElementById("paperTitle").value);
  formData.append("authors", document.getElementById("paperAuthors").value);
  formData.append("year",    document.getElementById("paperYear").value);
  formData.append("journal", document.getElementById("paperJournal").value);

  try {
    const res  = await fetch("/api/papers/upload", { method: "POST", body: formData });
    const data = await res.json();
    hideProgress();

    if (data.error) { showToast(data.error, "error"); return; }

    showToast(`Paper uploaded — ${data.char_count?.toLocaleString() || "?"} characters extracted`, "success");

    // Reset form
    fileInput.value = "";
    document.getElementById("filePreview").classList.add("d-none");
    ["paperTitle","paperAuthors","paperYear","paperJournal"].forEach(id =>
      document.getElementById(id).value = ""
    );

    // Show summary result
    document.getElementById("analysisTitle").textContent = "Auto-Summary";
    showResult("analysisResult", "analysisContent", data.summary);

    loadPapers();
    updateNavBadge("papers");

  } catch (err) {
    hideProgress();
    showToast("Upload failed: " + err.message, "error");
  } finally {
    btn.disabled = false;
    btn.innerHTML = `<i class="bi bi-upload me-2"></i>Upload &amp; Analyse`;
  }
}

async function loadPapers() {
  try {
    const res    = await fetch("/api/papers");
    const papers = await res.json();
    const list   = document.getElementById("papersList");
    const count  = document.getElementById("papersCount");

    count.textContent = `${papers.length} paper${papers.length !== 1 ? "s" : ""}`;
    updateNavBadge("papers", papers.length);
    updateReviewPapersInfo(papers.length);

    if (!papers.length) {
      list.innerHTML = `<div class="empty-state"><i class="bi bi-file-earmark-pdf"></i><p>No papers yet</p><span>Upload your first PDF to get started</span></div>`;
      return;
    }

    list.innerHTML = papers.map(p => `
      <div class="paper-item">
        <div class="paper-item-title">${escHtml(p.meta?.title || p.filename)}</div>
        <div class="paper-item-meta">
          ${escHtml(p.meta?.authors || "Unknown authors")}
          ${p.meta?.year ? `· ${escHtml(p.meta.year)}` : ""}
          ${p.meta?.journal ? `· ${escHtml(p.meta.journal)}` : ""}
        </div>
        <div class="paper-actions">
          <button class="action-btn" onclick="runAnalysis('${p.id}','summarize','Summary')">
            <i class="bi bi-card-text"></i>Summary
          </button>
          <button class="action-btn" onclick="runAnalysis('${p.id}','gaps','Research Gaps')">
            <i class="bi bi-search"></i>Gaps
          </button>
          <button class="action-btn" onclick="runAnalysis('${p.id}','hypotheses','Hypotheses')">
            <i class="bi bi-lightbulb"></i>Hypotheses
          </button>
          <button class="action-btn" onclick="runAnalysis('${p.id}','extract_citations','Extracted Citations')">
            <i class="bi bi-bookmark"></i>Citations
          </button>
        </div>
      </div>`).join("");

  } catch (err) {
    showToast("Failed to load papers: " + err.message, "error");
  }
}

async function runAnalysis(paperId, task, label) {
  showProgress(`Running ${label} analysis…`);
  try {
    const res  = await fetch(`/api/papers/${paperId}/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task }),
    });
    const data = await res.json();
    if (data.error) { showToast(data.error, "error"); return; }

    document.getElementById("analysisTitle").textContent = label;
    showResult("analysisResult", "analysisContent", data.result);
    document.getElementById("analysisResult").scrollIntoView({ behavior: "smooth", block: "start" });
    showToast(`${label} complete`, "success");
  } catch (err) {
    showToast("Analysis failed: " + err.message, "error");
  } finally {
    hideProgress();
  }
}

// ═════════════════════════════════════════════════════════════════════════════
//  LITERATURE REVIEW
// ═════════════════════════════════════════════════════════════════════════════
function updateReviewPapersInfo(count) {
  if (count === undefined) {
    fetch("/api/papers").then(r => r.json()).then(p => updateReviewPapersInfo(p.length)).catch(() => {});
    return;
  }
  const el = document.getElementById("reviewPapersCount");
  if (el) el.textContent = `${count} paper${count !== 1 ? "s" : ""}`;
}

async function generateReview() {
  const topic = document.getElementById("reviewTopic").value.trim();
  const style = document.getElementById("reviewStyle").value;
  if (!topic) { showToast("Please enter a research topic", "warn"); return; }

  const btn = document.getElementById("reviewBtn");
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>Generating…`;
  showProgress("Generating literature review…");

  try {
    const res  = await fetch("/api/literature-review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic, citation_style: style }),
    });
    const data = await res.json();
    if (data.error) { showToast(data.error, "error"); return; }

    showResult("reviewOutput", "reviewText", data.review);
    document.getElementById("reviewOutput").scrollIntoView({ behavior: "smooth", block: "start" });
    showToast("Literature review generated", "success");
  } catch (err) {
    showToast("Failed: " + err.message, "error");
  } finally {
    hideProgress();
    btn.disabled = false;
    btn.innerHTML = `<i class="bi bi-magic me-2"></i>Generate Literature Review`;
  }
}

// ═════════════════════════════════════════════════════════════════════════════
//  CITATIONS
// ═════════════════════════════════════════════════════════════════════════════
async function addCitation() {
  const title = document.getElementById("citTitle").value.trim();
  if (!title) { showToast("Title is required", "warn"); return; }

  const payload = {
    title,
    authors: document.getElementById("citAuthors").value.trim(),
    year:    document.getElementById("citYear").value.trim(),
    journal: document.getElementById("citJournal").value.trim(),
    doi:     document.getElementById("citDOI").value.trim(),
    url:     document.getElementById("citURL").value.trim(),
    style:   document.getElementById("citStyle").value,
  };

  showProgress("Formatting citation with AI…");
  try {
    const res = await fetch("/api/citations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.error || res.statusText); }
    showToast("Citation added and formatted", "success");
    ["citTitle","citAuthors","citYear","citJournal","citDOI","citURL"].forEach(id =>
      document.getElementById(id).value = ""
    );
    await loadCitations();
    updateNavBadge("citations");
  } catch (err) {
    showToast("Failed: " + err.message, "error");
  } finally {
    hideProgress();
  }
}

async function loadCitations() {
  try {
    const res  = await fetch("/api/citations");
    const cits = await res.json();
    const list = document.getElementById("citationsList");
    const count = document.getElementById("citationsCount");

    count.textContent = `${cits.length} citation${cits.length !== 1 ? "s" : ""}`;
    updateNavBadge("citations", cits.length);

    if (!cits.length) {
      list.innerHTML = `<div class="empty-state"><i class="bi bi-bookmark-star"></i><p>No citations yet</p><span>Add your first reference using the form</span></div>`;
      return;
    }
    list.innerHTML = cits.map(c => `
      <div class="citation-item">
        <div class="citation-item-style">${escHtml(c.style)}</div>
        <div class="citation-item-text">${escHtml(c.formatted || `${c.title} (${c.year})`)}</div>
        <div class="citation-item-actions">
          <button class="action-btn" onclick="copyText('${escAttr(c.formatted || c.title)}')">
            <i class="bi bi-copy"></i>Copy
          </button>
          <button class="action-btn danger" onclick="deleteCitation('${c.id}')">
            <i class="bi bi-trash3"></i>Delete
          </button>
        </div>
      </div>`).join("");
  } catch (err) {
    showToast("Failed to load citations: " + err.message, "error");
  }
}

async function deleteCitation(id) {
  try {
    await fetch(`/api/citations/${id}`, { method: "DELETE" });
    showToast("Citation removed", "info");
    loadCitations();
  } catch (err) {
    showToast("Delete failed", "error");
  }
}

function exportCitations() {
  fetch("/api/citations")
    .then(r => r.json())
    .then(cits => {
      if (!cits.length) { showToast("No citations to export", "warn"); return; }
      const text = cits.map((c, i) => `[${i + 1}] ${c.formatted || `${c.title} (${c.year})`}`).join("\n\n");
      downloadText(text, "citations.txt");
      showToast(`${cits.length} citations exported`, "success");
    });
}

// ═════════════════════════════════════════════════════════════════════════════
//  NOTES
// ═════════════════════════════════════════════════════════════════════════════
async function addNote() {
  const content = document.getElementById("noteContent").value.trim();
  if (!content) { showToast("Note content is required", "warn"); return; }

  const tags = document.getElementById("noteTags").value
    .split(",").map(t => t.trim()).filter(Boolean);

  const payload = {
    title:   document.getElementById("noteTitle").value.trim() || "Untitled",
    content,
    tags,
  };

  try {
    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.error || res.statusText); }
    showToast("Note saved", "success");
    ["noteTitle","noteContent","noteTags"].forEach(id =>
      document.getElementById(id).value = ""
    );
    await loadNotes();
    updateNavBadge("notes");
  } catch (err) {
    showToast("Failed: " + err.message, "error");
  }
}

async function loadNotes() {
  try {
    const res   = await fetch("/api/notes");
    const notes = await res.json();
    const list  = document.getElementById("notesList");
    const count = document.getElementById("notesCount");

    count.textContent = `${notes.length} note${notes.length !== 1 ? "s" : ""}`;
    updateNavBadge("notes", notes.length);

    if (!notes.length) {
      list.innerHTML = `<div class="empty-state"><i class="bi bi-sticky"></i><p>No notes yet</p><span>Start capturing your research insights</span></div>`;
      return;
    }
    list.innerHTML = notes.map(n => `
      <div class="note-item">
        <div class="note-item-title">${escHtml(n.title)}</div>
        <div class="note-item-content">${escHtml(n.content.length > 280 ? n.content.slice(0, 280) + "…" : n.content)}</div>
        ${n.tags.length ? `<div class="note-tags">${n.tags.map(t => `<span class="note-tag">${escHtml(t)}</span>`).join("")}</div>` : ""}
        <div style="margin-top:.5rem">
          <button class="action-btn danger" onclick="deleteNote('${n.id}')">
            <i class="bi bi-trash3"></i>Delete
          </button>
        </div>
      </div>`).join("");
  } catch (err) {
    showToast("Failed to load notes: " + err.message, "error");
  }
}

async function deleteNote(id) {
  try {
    await fetch(`/api/notes/${id}`, { method: "DELETE" });
    showToast("Note deleted", "info");
    loadNotes();
  } catch (err) {
    showToast("Delete failed", "error");
  }
}

// ═════════════════════════════════════════════════════════════════════════════
//  REPORT GENERATOR
// ═════════════════════════════════════════════════════════════════════════════
async function generateReport() {
  const topic = document.getElementById("reportTopic").value.trim();
  if (!topic) { showToast("Please enter a report topic", "warn"); return; }

  const sections = Array.from(
    document.querySelectorAll("#panel-report .section-check input:checked")
  ).map(cb => cb.value);

  if (!sections.length) { showToast("Select at least one section", "warn"); return; }

  const btn = document.getElementById("reportBtn");
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>Generating…`;
  showProgress("Generating research report…");

  try {
    const res  = await fetch("/api/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic, sections }),
    });
    const data = await res.json();
    if (data.error) { showToast(data.error, "error"); return; }

    showResult("reportOutput", "reportText", data.report);
    document.getElementById("reportOutput").scrollIntoView({ behavior: "smooth", block: "start" });
    showToast("Report generated", "success");
  } catch (err) {
    showToast("Failed: " + err.message, "error");
  } finally {
    hideProgress();
    btn.disabled = false;
    btn.innerHTML = `<i class="bi bi-magic me-2"></i>Generate Report`;
  }
}

// ═════════════════════════════════════════════════════════════════════════════
//  ANALYTICS
// ═════════════════════════════════════════════════════════════════════════════
let yearChart = null;

async function loadAnalytics() {
  try {
    const res  = await fetch("/api/analytics");
    const data = await res.json();

    // Stat cards
    document.getElementById("statPapers").textContent    = data.total_papers;
    document.getElementById("statCitations").textContent = data.total_citations;
    document.getElementById("statNotes").textContent     = data.total_notes;
    document.getElementById("statChats").textContent     = data.total_chat_turns;

    // Summary rows
    document.getElementById("sumPapers").textContent    = data.total_papers;
    document.getElementById("sumCitations").textContent = data.total_citations;
    document.getElementById("sumNotes").textContent     = data.total_notes;
    document.getElementById("sumChats").textContent     = data.total_chat_turns;

    // Year chart
    const labels = Object.keys(data.papers_by_year).sort();
    const values = labels.map(l => data.papers_by_year[l]);

    if (yearChart) { yearChart.destroy(); yearChart = null; }
    if (labels.length) {
      const ctx = document.getElementById("yearChart").getContext("2d");
      yearChart = new Chart(ctx, {
        type: "bar",
        data: {
          labels,
          datasets: [{
            label: "Papers",
            data: values,
            backgroundColor: "rgba(59,130,246,.5)",
            borderColor: "#3b82f6",
            borderWidth: 1,
            borderRadius: 6,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: {
              ticks: { color: "#64748b" },
              grid:  { color: "rgba(255,255,255,.05)" },
            },
            y: {
              ticks: { color: "#64748b", stepSize: 1, precision: 0 },
              grid:  { color: "rgba(255,255,255,.05)" },
              beginAtZero: true,
            },
          },
        },
      });
    } else {
      document.getElementById("yearChart").closest(".chart-body").innerHTML =
        `<div class="empty-state"><i class="bi bi-bar-chart"></i><p>No data yet</p></div>`;
    }

    // Recent papers
    const recent = document.getElementById("recentPapers");
    if (!data.recent_papers.length) {
      recent.innerHTML = `<div class="empty-state"><i class="bi bi-file-earmark-pdf"></i><p>No papers yet</p></div>`;
    } else {
      recent.innerHTML = data.recent_papers.reverse().map(p => `
        <div style="display:flex;align-items:center;gap:.6rem;padding:.55rem 0;border-bottom:1px solid var(--border)">
          <i class="bi bi-file-earmark-pdf-fill" style="color:#ef4444;font-size:1rem;flex-shrink:0"></i>
          <div style="min-width:0">
            <div style="font-size:.82rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escHtml(p.title)}</div>
            <div style="font-size:.7rem;color:var(--text-3)">${new Date(p.uploaded_at + "Z").toLocaleDateString()}</div>
          </div>
        </div>`).join("");
    }
  } catch (err) {
    showToast("Failed to load analytics: " + err.message, "error");
  }
}

// ═════════════════════════════════════════════════════════════════════════════
//  HELPERS
// ═════════════════════════════════════════════════════════════════════════════
function showResult(wrapperId, contentId, markdown) {
  const wrapper = document.getElementById(wrapperId);
  const content = document.getElementById(contentId);
  content.innerHTML = md(markdown);
  wrapper.classList.remove("d-none");
}

function updateNavBadge(panel, count) {
  const el = document.getElementById(`nav-badge-${panel}`);
  if (!el) return;
  if (count === undefined) {
    fetch(`/api/${panel === "papers" ? "papers" : panel}`).then(r => r.json()).then(d => {
      el.textContent = Array.isArray(d) ? d.length : "";
    }).catch(() => {});
  } else {
    el.textContent = count > 0 ? count : "";
  }
}

function copyResult(elementId) {
  const text = document.getElementById(elementId).innerText;
  copyText(text);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast("Copied to clipboard", "success", 2000);
  } catch (e) {
    showToast("Copy failed — try selecting manually", "warn");
  }
}

function exportElementText(elementId, filename) {
  const text = document.getElementById(elementId).innerText;
  downloadText(text, filename);
}

function downloadText(text, filename) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const a    = document.createElement("a");
  a.href     = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(a.href);
  showToast(`Exported as ${filename}`, "success", 2500);
}

function escHtml(str) {
  if (str == null) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escAttr(str) {
  return escHtml(str).replace(/'/g, "\\'");
}

// ═════════════════════════════════════════════════════════════════════════════
//  INIT
// ═════════════════════════════════════════════════════════════════════════════
document.addEventListener("DOMContentLoaded", () => {
  // Load chat history (or show welcome)
  loadChatHistory();

  // Load badges
  updateNavBadge("papers");
  updateNavBadge("citations");
  updateNavBadge("notes");

  // Drag events on drop zone
  const dz = document.getElementById("dropZone");
  if (dz) {
    dz.addEventListener("dragenter", e => { e.preventDefault(); dz.classList.add("drag-over"); });
  }

  // Auto-focus chat input
  document.getElementById("chatInput")?.focus();
});
