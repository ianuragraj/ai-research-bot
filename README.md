# ResearchBot 🔬 — AI-Powered Research Agent

> An intelligent research assistant powered by **IBM Watsonx.ai** (Granite models), built with **Flask** + **Bootstrap 5**.

---

## ✨ Features

| Feature | Description |
|---|---|
| 💬 **Research Chat** | Multi-turn Q&A with full paper context injection |
| 📄 **PDF Upload & Analysis** | Upload papers and auto-generate summaries, gap analyses, and hypotheses |
| 📚 **Literature Review Generator** | Synthesise multiple papers into a structured review with any citation style |
| 🔖 **Citation Manager** | Add, format (APA/MLA/Chicago/IEEE/Harvard/Vancouver), and export citations |
| 📝 **Research Notes** | Taggable, searchable notes linked to uploaded papers |
| 📊 **Research Report Generator** | Generate full academic reports with configurable sections |
| 📈 **Analytics Dashboard** | Track papers, citations, notes, and chat activity |
| 🌙 **Dark Mode UI** | Modern Bootstrap 5.3 dark theme with animations |

---

## 🗂 Project Structure

```
research-agent/
├── app.py                  # Flask application + REST API routes
├── agent.py                # ResearchAgent class + AGENT_INSTRUCTIONS
├── requirements.txt        # Python dependencies
├── .env.example            # Environment variable template
├── .gitignore
├── README.md
├── uploads/                # Uploaded PDFs (auto-created)
├── templates/
│   └── index.html          # Single-page frontend
└── static/
    ├── css/
    │   └── style.css       # Custom dark-mode styles
    └── js/
        └── app.js          # Frontend application logic
```

---

## 🚀 Quick Start

### 1 · Prerequisites

- Python 3.10+
- An **IBM Cloud** account with **Watsonx.ai** access
- A Watsonx.ai **Project ID** (create one at [dataplatform.cloud.ibm.com](https://dataplatform.cloud.ibm.com))

### 2 · Clone and install

```bash
git clone https://github.com/your-org/researchbot.git
cd researchbot

python -m venv .venv
# Windows
.venv\Scripts\activate
# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt
```

### 3 · Configure environment

```bash
cp .env.example .env
```

Edit `.env` and fill in your credentials:

```env
IBM_API_KEY=your_ibm_cloud_api_key_here
IBM_PROJECT_ID=your_watsonx_project_id_here
IBM_URL=https://us-south.ml.cloud.ibm.com
FLASK_SECRET_KEY=<random 32-char hex string>
FLASK_DEBUG=false
PORT=5000
```

> **Tip:** Generate a secret key with  
> `python -c "import secrets; print(secrets.token_hex(32))"`

### 4 · Run

```bash
python app.py
```

Open [http://localhost:5000](http://localhost:5000) in your browser.

---

## 🔑 Getting IBM Watsonx.ai Credentials

1. Log in to [cloud.ibm.com](https://cloud.ibm.com)
2. Navigate to **Manage → Access (IAM) → API keys** → **Create**
3. Open [dataplatform.cloud.ibm.com](https://dataplatform.cloud.ibm.com) → **Projects** → your project → **Manage → General → Project ID**
4. Note the regional endpoint (default: `https://us-south.ml.cloud.ibm.com`)

---

## 🤖 Customising the Agent (`AGENT_INSTRUCTIONS`)

Open [`agent.py`](agent.py) and edit the `AGENT_INSTRUCTIONS` string at the top of the file:

```python
AGENT_INSTRUCTIONS = """
You are ResearchBot …
── PERSONA & TONE ──────
── RESEARCH DOMAINS ────
── CITATION STYLE ──────
── CORE CAPABILITIES ───
── SAFETY & ETHICAL RULES
── OUTPUT FORMATTING ───
"""
```

Key customisation options:

| Section | What to change |
|---|---|
| **PERSONA & TONE** | Adjust formality, verbosity, and communication style |
| **RESEARCH DOMAINS** | Restrict or expand the agent's area of expertise |
| **CITATION STYLE** | Change the default and supported citation formats |
| **CORE CAPABILITIES** | Enable/disable specific agent abilities |
| **SAFETY & ETHICAL RULES** | Add organisation-specific compliance rules |
| **OUTPUT FORMATTING** | Change default token limits, Markdown structure |

---

## 🌐 REST API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/chat` | Send a chat message |
| `GET` | `/api/chat/history` | Retrieve conversation history |
| `POST` | `/api/chat/clear` | Clear chat history |
| `POST` | `/api/papers/upload` | Upload a PDF paper |
| `GET` | `/api/papers` | List all uploaded papers |
| `GET` | `/api/papers/<id>` | Get paper metadata |
| `POST` | `/api/papers/<id>/analyze` | Run analysis task on a paper |
| `POST` | `/api/literature-review` | Generate a literature review |
| `POST` | `/api/report` | Generate a research report |
| `GET`/`POST` | `/api/citations` | List / add citations |
| `DELETE` | `/api/citations/<id>` | Delete a citation |
| `GET`/`POST` | `/api/notes` | List / add notes |
| `DELETE` | `/api/notes/<id>` | Delete a note |
| `GET` | `/api/analytics` | Dashboard statistics |

### Example: Chat request

```bash
curl -s -X POST http://localhost:5000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "Summarise the key findings from the uploaded papers"}' | jq .
```

### Example: Upload a PDF

```bash
curl -s -X POST http://localhost:5000/api/papers/upload \
  -F "file=@paper.pdf" \
  -F "title=Attention Is All You Need" \
  -F "authors=Vaswani et al." \
  -F "year=2017" \
  -F "journal=NeurIPS" | jq .
```

---

## 🐳 Docker Deployment

```dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 5000
CMD ["gunicorn", "--bind", "0.0.0.0:5000", "--workers", "2", "--timeout", "120", "app:app"]
```

```bash
docker build -t researchbot .
docker run -p 5000:5000 --env-file .env researchbot
```

---

## ☁️ Cloud Deployment

### IBM Code Engine (recommended)

```bash
ibmcloud ce application create \
  --name researchbot \
  --image your-registry/researchbot:latest \
  --port 5000 \
  --env-from-secret researchbot-secrets
```

### Heroku

```bash
heroku create researchbot
heroku config:set $(cat .env | grep -v "^#" | xargs)
git push heroku main
```

### Railway / Render

Set environment variables in the dashboard and deploy directly from GitHub.

---

## 🏭 Production Checklist

- [ ] Set `FLASK_DEBUG=false`
- [ ] Use a strong random `FLASK_SECRET_KEY`
- [ ] Replace in-memory stores (`papers_store`, etc.) with a database (PostgreSQL / SQLite)
- [ ] Add authentication (Flask-Login, Auth0, IBM App ID)
- [ ] Store uploaded PDFs in IBM Cloud Object Storage instead of the local filesystem
- [ ] Rate-limit the `/api/chat` endpoint
- [ ] Set `MAX_CONTENT_LENGTH` based on your Watsonx.ai token budget
- [ ] Enable HTTPS via a reverse proxy (nginx, Caddy)

---

## 🧩 Model Configuration

The agent uses `ibm/granite-3-8b-instruct` by default. To switch models, edit [`agent.py`](agent.py):

```python
MODEL_ID = "ibm/granite-3-8b-instruct"  # change this
```

Other available Granite models:
- `ibm/granite-3-2b-instruct` — faster, lower cost
- `ibm/granite-3-8b-instruct` — balanced (default)
- `ibm/granite-34b-code-instruct` — code-focused tasks

---

## 📜 License

MIT — see [LICENSE](LICENSE).

---

## 🤝 Contributing

1. Fork the repo
2. Create a feature branch: `git checkout -b feat/my-feature`
3. Commit your changes: `git commit -m "feat: add my feature"`
4. Push and open a Pull Request

---

*Built with ❤️ using IBM Watsonx.ai and Granite models.*
