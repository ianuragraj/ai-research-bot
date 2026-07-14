"""
AI-Powered Research Agent — Flask Backend
IBM Watsonx.ai + Granite Models
"""

import os
import json
import uuid
import re
from datetime import datetime
from pathlib import Path

from flask import (
    Flask, request, jsonify, render_template,
    session, send_from_directory
)
from flask_cors import CORS
from dotenv import load_dotenv
import fitz  # PyMuPDF

from agent import ResearchAgent

# ─── Bootstrap ───────────────────────────────────────────────────────────────
load_dotenv()

app = Flask(__name__)
app.secret_key = os.getenv("FLASK_SECRET_KEY", os.urandom(32).hex())
CORS(app)

UPLOAD_FOLDER = Path("uploads")
UPLOAD_FOLDER.mkdir(exist_ok=True)
app.config["UPLOAD_FOLDER"] = str(UPLOAD_FOLDER)
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024 * 1024  # 16 MB

agent = ResearchAgent()

# ─── In-memory stores (replace with DB for production) ───────────────────────
papers_store: dict[str, dict] = {}
citations_store: dict[str, dict] = {}
notes_store: dict[str, dict] = {}
chat_history: list[dict] = []


# ─── Helpers ─────────────────────────────────────────────────────────────────
def extract_pdf_text(filepath: str) -> str:
    """Extract plain text from a PDF using PyMuPDF."""
    doc = fitz.open(filepath)
    pages = [page.get_text("text") for page in doc]
    doc.close()
    return "\n".join(pages)


def make_paper_record(filename: str, text: str, meta: dict) -> dict:
    return {
        "id": str(uuid.uuid4()),
        "filename": filename,
        "text": text[:50_000],          # cap stored text
        "meta": meta,
        "uploaded_at": datetime.utcnow().isoformat(),
        "summary": None,
        "gaps": None,
    }


# ─── Routes ──────────────────────────────────────────────────────────────────

@app.route("/")
def index():
    return render_template("index.html")


# ── Chat ──────────────────────────────────────────────────────────────────────
@app.route("/api/chat", methods=["POST"])
def chat():
    data = request.get_json(force=True)
    user_message: str = data.get("message", "").strip()
    if not user_message:
        return jsonify({"error": "Empty message"}), 400

    # Attach any paper context the user references
    paper_context = ""
    for pid, paper in papers_store.items():
        paper_context += f"\n[Paper: {paper['filename']}]\n{paper['text'][:3000]}\n"

    history_snapshot = chat_history[-20:]  # last 20 turns
    response_text = agent.chat(user_message, history_snapshot, paper_context)

    turn = {
        "id": str(uuid.uuid4()),
        "role": "user",
        "content": user_message,
        "timestamp": datetime.utcnow().isoformat(),
    }
    assistant_turn = {
        "id": str(uuid.uuid4()),
        "role": "assistant",
        "content": response_text,
        "timestamp": datetime.utcnow().isoformat(),
    }
    chat_history.append(turn)
    chat_history.append(assistant_turn)

    return jsonify({"response": response_text, "message_id": assistant_turn["id"]})


@app.route("/api/chat/history", methods=["GET"])
def get_history():
    return jsonify(chat_history[-100:])


@app.route("/api/chat/clear", methods=["POST"])
def clear_history():
    chat_history.clear()
    return jsonify({"status": "cleared"})


# ── PDF Upload & Analysis ──────────────────────────────────────────────────────
@app.route("/api/papers/upload", methods=["POST"])
def upload_paper():
    if "file" not in request.files:
        return jsonify({"error": "No file part"}), 400
    file = request.files["file"]
    if file.filename == "":
        return jsonify({"error": "No selected file"}), 400
    if not file.filename.lower().endswith(".pdf"):
        return jsonify({"error": "Only PDF files are accepted"}), 400

    save_path = UPLOAD_FOLDER / file.filename
    file.save(str(save_path))

    try:
        text = extract_pdf_text(str(save_path))
    except Exception as exc:
        return jsonify({"error": f"PDF extraction failed: {exc}"}), 500

    meta = {
        "title": request.form.get("title", file.filename),
        "authors": request.form.get("authors", "Unknown"),
        "year": request.form.get("year", ""),
        "journal": request.form.get("journal", ""),
    }

    paper = make_paper_record(file.filename, text, meta)
    papers_store[paper["id"]] = paper

    # Auto-generate summary
    summary = agent.summarize_paper(text[:8000], meta)
    papers_store[paper["id"]]["summary"] = summary

    return jsonify({
        "paper_id": paper["id"],
        "filename": file.filename,
        "summary": summary,
        "char_count": len(text),
    })


@app.route("/api/papers", methods=["GET"])
def list_papers():
    return jsonify([
        {k: v for k, v in p.items() if k != "text"}
        for p in papers_store.values()
    ])


@app.route("/api/papers/<paper_id>", methods=["GET"])
def get_paper(paper_id: str):
    paper = papers_store.get(paper_id)
    if not paper:
        return jsonify({"error": "Not found"}), 404
    return jsonify({k: v for k, v in paper.items() if k != "text"})


@app.route("/api/papers/<paper_id>/analyze", methods=["POST"])
def analyze_paper(paper_id: str):
    paper = papers_store.get(paper_id)
    if not paper:
        return jsonify({"error": "Not found"}), 404
    task = request.get_json(force=True).get("task", "summarize")
    text = paper["text"][:8000]
    meta = paper["meta"]

    if task == "summarize":
        result = agent.summarize_paper(text, meta)
        papers_store[paper_id]["summary"] = result
    elif task == "gaps":
        result = agent.identify_research_gaps(text, meta)
        papers_store[paper_id]["gaps"] = result
    elif task == "hypotheses":
        result = agent.suggest_hypotheses(text, meta)
    elif task == "extract_citations":
        result = agent.extract_citations(text)
    else:
        return jsonify({"error": f"Unknown task: {task}"}), 400

    return jsonify({"task": task, "result": result})


# ── Literature Review ─────────────────────────────────────────────────────────
@app.route("/api/literature-review", methods=["POST"])
def literature_review():
    data = request.get_json(force=True)
    topic = data.get("topic", "").strip()
    style = data.get("citation_style", "APA")
    if not topic:
        return jsonify({"error": "Topic is required"}), 400

    papers_summary = []
    for paper in list(papers_store.values())[:10]:
        papers_summary.append({
            "title": paper["meta"].get("title", paper["filename"]),
            "authors": paper["meta"].get("authors", ""),
            "year": paper["meta"].get("year", ""),
            "summary": paper.get("summary") or paper["text"][:1000],
        })

    review = agent.generate_literature_review(topic, papers_summary, style)
    return jsonify({"review": review})


# ── Research Report ────────────────────────────────────────────────────────────
@app.route("/api/report", methods=["POST"])
def generate_report():
    data = request.get_json(force=True)
    topic = data.get("topic", "Research Report")
    sections = data.get("sections", ["introduction", "methodology", "findings", "conclusion"])

    papers_context = [
        {"title": p["meta"].get("title", p["filename"]),
         "summary": p.get("summary") or p["text"][:500]}
        for p in list(papers_store.values())[:8]
    ]
    notes_context = [n["content"] for n in list(notes_store.values())[:20]]

    report = agent.generate_report(topic, sections, papers_context, notes_context)
    return jsonify({"report": report})


# ── Citations ─────────────────────────────────────────────────────────────────
@app.route("/api/citations", methods=["GET"])
def list_citations():
    return jsonify(list(citations_store.values()))


@app.route("/api/citations", methods=["POST"])
def add_citation():
    data = request.get_json(force=True)
    cid = str(uuid.uuid4())
    citation = {
        "id": cid,
        "title": data.get("title", ""),
        "authors": data.get("authors", ""),
        "year": data.get("year", ""),
        "journal": data.get("journal", ""),
        "doi": data.get("doi", ""),
        "url": data.get("url", ""),
        "style": data.get("style", "APA"),
        "formatted": "",
        "added_at": datetime.utcnow().isoformat(),
    }
    citation["formatted"] = agent.format_citation(citation, citation["style"])
    citations_store[cid] = citation
    return jsonify(citation), 201


@app.route("/api/citations/<cid>", methods=["DELETE"])
def delete_citation(cid: str):
    if cid not in citations_store:
        return jsonify({"error": "Not found"}), 404
    del citations_store[cid]
    return jsonify({"status": "deleted"})


# ── Notes ──────────────────────────────────────────────────────────────────────
@app.route("/api/notes", methods=["GET"])
def list_notes():
    return jsonify(list(notes_store.values()))


@app.route("/api/notes", methods=["POST"])
def add_note():
    data = request.get_json(force=True)
    nid = str(uuid.uuid4())
    note = {
        "id": nid,
        "title": data.get("title", "Untitled"),
        "content": data.get("content", ""),
        "tags": data.get("tags", []),
        "paper_id": data.get("paper_id"),
        "created_at": datetime.utcnow().isoformat(),
    }
    notes_store[nid] = note
    return jsonify(note), 201


@app.route("/api/notes/<nid>", methods=["DELETE"])
def delete_note(nid: str):
    if nid not in notes_store:
        return jsonify({"error": "Not found"}), 404
    del notes_store[nid]
    return jsonify({"status": "deleted"})


# ── Analytics ─────────────────────────────────────────────────────────────────
@app.route("/api/analytics", methods=["GET"])
def analytics():
    years: dict[str, int] = {}
    for p in papers_store.values():
        y = p["meta"].get("year", "Unknown")
        years[y] = years.get(y, 0) + 1

    return jsonify({
        "total_papers": len(papers_store),
        "total_citations": len(citations_store),
        "total_notes": len(notes_store),
        "total_chat_turns": len(chat_history),
        "papers_by_year": years,
        "recent_papers": [
            {"id": p["id"], "title": p["meta"].get("title", p["filename"]),
             "uploaded_at": p["uploaded_at"]}
            for p in list(papers_store.values())[-5:]
        ],
    })


# ── Static Uploads ────────────────────────────────────────────────────────────
@app.route("/uploads/<path:filename>")
def uploaded_file(filename):
    return send_from_directory(app.config["UPLOAD_FOLDER"], filename)


# ─── Entry Point ──────────────────────────────────────────────────────────────
if __name__ == "__main__":
    debug = os.getenv("FLASK_DEBUG", "false").lower() == "true"
    port  = int(os.getenv("PORT", 5000))
    app.run(debug=debug, host="0.0.0.0", port=port)
