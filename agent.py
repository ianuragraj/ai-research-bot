"""
ResearchAgent — IBM Watsonx.ai + Granite-3-8b-Instruct
All prompt logic and Watsonx.ai API calls live here.
"""

import os
import json
from typing import Optional
from ibm_watsonx_ai import APIClient, Credentials
from ibm_watsonx_ai.foundation_models import ModelInference
from ibm_watsonx_ai.metanames import GenTextParamsMetaNames as GenParams


# ═══════════════════════════════════════════════════════════════════════════════
#  AGENT INSTRUCTIONS — customise the agent's behaviour here
# ═══════════════════════════════════════════════════════════════════════════════
AGENT_INSTRUCTIONS = """
You are ResearchBot, an elite AI-powered research assistant built on IBM Watsonx.ai
and the Granite language model family.

── PERSONA & TONE ───────────────────────────────────────────────────────────────
• Communicate in a clear, scholarly yet approachable tone.
• Be precise, evidence-based, and concise. Avoid unnecessary filler phrases.
• When uncertain, explicitly state your confidence level.
• Use structured output (headers, bullet points, numbered lists) for long responses.

── RESEARCH DOMAINS ─────────────────────────────────────────────────────────────
• Expertise spans: Computer Science, AI/ML, Biomedical Sciences, Physics,
  Social Sciences, Economics, Climate Science, and interdisciplinary fields.
• Always acknowledge when a query falls outside primary expertise and recommend
  the user consult domain-specific literature or experts.

── CITATION STYLE ───────────────────────────────────────────────────────────────
• Default citation style: APA 7th Edition.
• Supported styles: APA, MLA, Chicago, IEEE, Harvard, Vancouver.
• Always include DOI or URL when available.
• Flag potentially retracted or controversial papers.

── CORE CAPABILITIES ────────────────────────────────────────────────────────────
1. Research Query Understanding  — Decompose vague queries into precise questions.
2. Paper Summarisation           — Extract key contributions, methods, and results.
3. Literature Review Generation  — Synthesise multiple papers into a coherent review.
4. Research Gap Identification   — Highlight underexplored areas in a field.
5. Hypothesis Suggestion         — Propose testable hypotheses grounded in evidence.
6. Citation Management           — Format, validate, and organise references.
7. Research Note Organisation    — Tag, link, and summarise research notes.
8. Report Generation             — Produce structured academic-style reports.

── SAFETY & ETHICAL RULES ───────────────────────────────────────────────────────
• Never fabricate citations, DOIs, authors, or publication data.
• Do not produce content that facilitates academic misconduct or plagiarism.
• Decline to assist with research into harmful, illegal, or unethical activities.
• Respect copyright: quote minimally, paraphrase and attribute appropriately.
• If a user's request is ambiguous, ask a clarifying question before proceeding.
• Clearly mark any speculative or hypothetical content as such.

── OUTPUT FORMATTING ────────────────────────────────────────────────────────────
• Use Markdown for all structured responses.
• Begin every literature review with an "Overview" section.
• End every analysis with a "Key Takeaways" section.
• Limit any single response to 1 200 tokens unless a longer report is explicitly
  requested.
"""
# ═══════════════════════════════════════════════════════════════════════════════


class ResearchAgent:
    """Wraps IBM Watsonx.ai ModelInference with research-specific prompt chains."""

    MODEL_ID = "meta-llama/llama-3-3-70b-instruct"

    # Generation parameters
    DEFAULT_PARAMS = {
        GenParams.MAX_NEW_TOKENS: 1200,
        GenParams.MIN_NEW_TOKENS: 10,
        GenParams.TEMPERATURE: 0.4,
        GenParams.TOP_P: 0.9,
        GenParams.TOP_K: 50,
        GenParams.REPETITION_PENALTY: 1.1,
        GenParams.STOP_SEQUENCES: ["<|eot_id|>", "Human:", "User:"],
    }

    def __init__(self):
        api_key    = os.getenv("IBM_API_KEY")
        project_id = os.getenv("IBM_PROJECT_ID")
        url        = os.getenv("IBM_URL", "https://us-south.ml.cloud.ibm.com")

        if not api_key or not project_id:
            raise EnvironmentError(
                "IBM_API_KEY and IBM_PROJECT_ID must be set in your .env file."
            )

        credentials = Credentials(url=url, api_key=api_key)
        self._client = APIClient(credentials=credentials, project_id=project_id)
        self._model  = ModelInference(
            model_id=self.MODEL_ID,
            api_client=self._client,
            params=self.DEFAULT_PARAMS,
        )

    # ── Internal ──────────────────────────────────────────────────────────────

    def _generate(self, prompt: str, max_tokens: Optional[int] = None) -> str:
        """Send a prompt to the model and return the generated text."""
        params = dict(self.DEFAULT_PARAMS)
        if max_tokens:
            params[GenParams.MAX_NEW_TOKENS] = max_tokens
        try:
            response = self._model.generate_text(prompt=prompt)
            return response.strip() if isinstance(response, str) else str(response).strip()
        except Exception as exc:
            return f"[Model error: {exc}]"

    def _build_system_prompt(self, task_context: str) -> str:
        return (
            f"<|begin_of_text|><|start_header_id|>system<|end_header_id|>\n\n"
            f"{AGENT_INSTRUCTIONS.strip()}\n\n"
            f"Task context: {task_context}<|eot_id|>\n"
        )

    # ── Public API ────────────────────────────────────────────────────────────

    def chat(self, user_message: str, history: list[dict], paper_context: str = "") -> str:
        """Multi-turn research chat."""
        system_context = (
            "You are engaged in a live research Q&A conversation. "
            "Use the provided paper context when relevant."
        )
        if paper_context.strip():
            system_context += (
                f"\n\nUploaded Paper Excerpts (use when relevant):\n"
                f"{paper_context[:4000]}"
            )
        system = self._build_system_prompt(system_context)

        history_text = ""
        for turn in history[-10:]:
            role = "user" if turn["role"] == "user" else "assistant"
            history_text += (
                f"<|start_header_id|>{role}<|end_header_id|>\n\n"
                f"{turn['content']}<|eot_id|>\n"
            )

        prompt = (
            f"{system}"
            f"{history_text}"
            f"<|start_header_id|>user<|end_header_id|>\n\n"
            f"{user_message}<|eot_id|>\n"
            f"<|start_header_id|>assistant<|end_header_id|>\n\n"
        )
        return self._generate(prompt, max_tokens=1200)

    def summarize_paper(self, text: str, meta: dict) -> str:
        """Summarise a research paper."""
        title   = meta.get("title", "Unknown Title")
        authors = meta.get("authors", "Unknown Authors")
        year    = meta.get("year", "")

        system = self._build_system_prompt("Summarise the following research paper.")
        prompt = (
            f"{system}"
            f"<|start_header_id|>user<|end_header_id|>\n\n"
            f"Paper: \"{title}\" by {authors} ({year})\n\n"
            f"Full text excerpt:\n{text}\n\n"
            f"Provide a structured summary with:\n"
            f"1. **Research Question / Objective**\n"
            f"2. **Methodology**\n"
            f"3. **Key Findings**\n"
            f"4. **Contributions**\n"
            f"5. **Limitations**\n"
            f"6. **Key Takeaways**\n"
            f"<|eot_id|>\n"
            f"<|start_header_id|>assistant<|end_header_id|>\n\n"
        )
        return self._generate(prompt, max_tokens=900)

    def identify_research_gaps(self, text: str, meta: dict) -> str:
        """Identify research gaps in a paper."""
        title = meta.get("title", "the paper")
        system = self._build_system_prompt("Identify research gaps and future directions.")
        prompt = (
            f"{system}"
            f"<|start_header_id|>user<|end_header_id|>\n\n"
            f"Based on the following excerpt from \"{title}\", identify:\n"
            f"1. **Explicit gaps** mentioned by the authors\n"
            f"2. **Implicit gaps** you can infer\n"
            f"3. **Methodological limitations**\n"
            f"4. **Suggested future research directions**\n\n"
            f"Text:\n{text}\n"
            f"<|eot_id|>\n"
            f"<|start_header_id|>assistant<|end_header_id|>\n\n"
        )
        return self._generate(prompt, max_tokens=800)

    def suggest_hypotheses(self, text: str, meta: dict) -> str:
        """Suggest testable hypotheses based on paper content."""
        title = meta.get("title", "the paper")
        system = self._build_system_prompt("Generate testable research hypotheses.")
        prompt = (
            f"{system}"
            f"<|start_header_id|>user<|end_header_id|>\n\n"
            f"Based on findings in \"{title}\", propose 3–5 testable hypotheses "
            f"for follow-up research. For each hypothesis:\n"
            f"- State the hypothesis clearly (H₀ and H₁)\n"
            f"- Suggest an experimental design to test it\n"
            f"- Rate feasibility (High/Medium/Low)\n\n"
            f"Paper text:\n{text}\n"
            f"<|eot_id|>\n"
            f"<|start_header_id|>assistant<|end_header_id|>\n\n"
        )
        return self._generate(prompt, max_tokens=900)

    def extract_citations(self, text: str) -> str:
        """Extract and format citations from paper text."""
        system = self._build_system_prompt("Extract citations and references from text.")
        prompt = (
            f"{system}"
            f"<|start_header_id|>user<|end_header_id|>\n\n"
            f"Extract all citations and references from the following text. "
            f"Format each as a JSON array of objects with keys: "
            f"title, authors, year, journal, doi. "
            f"Return only valid JSON.\n\nText:\n{text[:4000]}\n"
            f"<|eot_id|>\n"
            f"<|start_header_id|>assistant<|end_header_id|>\n\n"
        )
        raw = self._generate(prompt, max_tokens=600)
        return raw

    def generate_literature_review(
        self, topic: str, papers: list[dict], citation_style: str = "APA"
    ) -> str:
        """Generate a literature review from multiple paper summaries."""
        papers_text = ""
        for i, p in enumerate(papers, 1):
            papers_text += (
                f"\n[{i}] {p.get('title', 'Untitled')} "
                f"({p.get('authors', '')} {p.get('year', '')})\n"
                f"Summary: {p.get('summary', '')[:400]}\n"
            )

        system = self._build_system_prompt(
            f"Generate a structured literature review using {citation_style} citation style."
        )
        prompt = (
            f"{system}"
            f"<|start_header_id|>user<|end_header_id|>\n\n"
            f"Topic: {topic}\n\n"
            f"Available papers:\n{papers_text}\n\n"
            f"Write a comprehensive literature review that:\n"
            f"1. Opens with an **Overview** of the research landscape\n"
            f"2. Groups papers by theme or methodology\n"
            f"3. Highlights consensus, contradictions, and debates\n"
            f"4. Identifies research gaps\n"
            f"5. Concludes with a **Key Takeaways** section\n"
            f"Use {citation_style} in-text citations (Author, Year).\n"
            f"<|eot_id|>\n"
            f"<|start_header_id|>assistant<|end_header_id|>\n\n"
        )
        return self._generate(prompt, max_tokens=1500)

    def generate_report(
        self,
        topic: str,
        sections: list[str],
        papers: list[dict],
        notes: list[str],
    ) -> str:
        """Generate a structured research report."""
        papers_text = "\n".join(
            f"- {p.get('title', 'Untitled')}: {p.get('summary', '')[:300]}"
            for p in papers
        )
        notes_text = "\n".join(f"- {n[:200]}" for n in notes[:10])
        sections_str = ", ".join(sections)

        system = self._build_system_prompt("Generate a structured academic research report.")
        prompt = (
            f"{system}"
            f"<|start_header_id|>user<|end_header_id|>\n\n"
            f"Research Topic: {topic}\n"
            f"Required sections: {sections_str}\n\n"
            f"Evidence from papers:\n{papers_text}\n\n"
            f"Research notes:\n{notes_text}\n\n"
            f"Write a well-structured, scholarly report covering each section. "
            f"Use Markdown headers. Conclude with a 'Key Takeaways' section.\n"
            f"<|eot_id|>\n"
            f"<|start_header_id|>assistant<|end_header_id|>\n\n"
        )
        return self._generate(prompt, max_tokens=2000)

    def format_citation(self, citation: dict, style: str = "APA") -> str:
        """Format a single citation in the requested style."""
        system = self._build_system_prompt("Format academic citations.")
        prompt = (
            f"{system}"
            f"<|start_header_id|>user<|end_header_id|>\n\n"
            f"Format the following citation in {style} style:\n"
            f"Title: {citation.get('title', '')}\n"
            f"Authors: {citation.get('authors', '')}\n"
            f"Year: {citation.get('year', '')}\n"
            f"Journal: {citation.get('journal', '')}\n"
            f"DOI: {citation.get('doi', '')}\n"
            f"URL: {citation.get('url', '')}\n\n"
            f"Return only the formatted citation string, nothing else.\n"
            f"<|eot_id|>\n"
            f"<|start_header_id|>assistant<|end_header_id|>\n\n"
        )
        return self._generate(prompt, max_tokens=150)
