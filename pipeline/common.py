"""Shared helpers for the Vetted pipeline: red-flag extraction, posting formatting,
and the prompt/completion contract the fine-tuned model is trained on."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RULES = json.loads((ROOT / "rules" / "redflags.json").read_text())
FREE_MAIL = re.compile(
    r"@(gmail|yahoo|ymail|outlook|hotmail|rediffmail|rediff|protonmail|proton|aol|zoho|gmx|icloud|mail)\.", re.I
)

_COMPILED = [
    (f, [re.compile(p, re.I) for p in f["patterns"]]) for f in RULES["flags"]
]
_SAFE = [
    (s, [re.compile(p, re.I) for p in s["patterns"]]) for s in RULES["safe_signals"]
]
META = {m["id"]: m for m in RULES["metadata_flags"]}

# The instruction every training row and every inference call uses. Keep in sync with web/app.js.
INSTRUCTION = (
    "You are Vetted, an analyst who protects students and job seekers from recruitment fraud. "
    "Read the job or internship posting below and decide whether it is likely a scam. "
    "Reply with JSON only, using this schema: "
    '{"verdict": "likely_scam" | "suspicious" | "looks_legit", "risk_score": 0-100, '
    '"red_flags": [{"flag": "<flag id>", "evidence": "<exact quote from the posting>", "why": "<one sentence>"}], '
    '"safe_signals": ["<short phrase>"], "advice": "<one or two sentences of next steps>"}. '
    "Quote evidence verbatim from the posting; never invent details that are not in it."
)


def _snippet(text, m, pad=40):
    """Return the sentence-ish window around a regex match, verbatim from the text."""
    start = max(0, m.start() - pad)
    end = min(len(text), m.end() + pad)
    # snap to word boundaries so the quote stays verbatim and readable
    while start > 0 and text[start - 1] not in " \n.,;:!?":
        start -= 1
    while end < len(text) and text[end] not in " \n.,;:!?":
        end += 1
    return text[start:end].strip(" .,;:\n")


def find_flags(text):
    """Return a list of {flag, label, weight, evidence, why} for text-pattern red flags."""
    out = []
    for f, pats in _COMPILED:
        for p in pats:
            m = p.search(text)
            if not m:
                continue
            if f["id"] == "free_email_recruiter" and not FREE_MAIL.search(m.group(0)):
                continue
            out.append({
                "flag": f["id"], "label": f["label"], "weight": f["weight"],
                "evidence": _snippet(text, m), "match": m.group(0), "why": f["why"],
            })
            break
    return out


def find_safe(text):
    hits = []
    for s, pats in _SAFE:
        for p in pats:
            m = p.search(text)
            if m and not (s["id"] == "company_domain_email" and FREE_MAIL.search(m.group(0))):
                hits.append(s["label"])
                break
    return hits


def meta_flags(row):
    """EMSCAD structural flags (Vidros et al. 2017 found these strongly separate fraud)."""
    out = []
    def missing(col):
        v = row.get(col)
        return v is None or (isinstance(v, float) and v != v) or str(v).strip() == ""
    if missing("company_profile"):
        out.append("no_company_profile")
    # has_company_logo is deliberately NOT used: the model never sees the logo, so citing it would
    # train the model to give evidence it cannot observe.
    if missing("requirements"):
        out.append("no_requirements")
    return out


def format_posting(row, max_chars=2400):
    """Turn an EMSCAD-style row (or a dict with 'text') into the posting block shown to the model."""
    if "text" in row and row.get("text"):
        body = str(row["text"])
    else:
        parts = []
        for col, name in [("title", "Title"), ("location", "Location"), ("salary_range", "Salary"),
                          ("employment_type", "Employment type"), ("company_profile", "Company profile"),
                          ("description", "Description"), ("requirements", "Requirements"),
                          ("benefits", "Benefits")]:
            v = row.get(col)
            if v is None or (isinstance(v, float) and v != v) or str(v).strip() == "":
                if col == "company_profile":
                    parts.append("Company profile: (none provided)")
                continue
            parts.append(f"{name}: {clean(str(v))}")
        body = "\n".join(parts)
    return body[:max_chars]


_URL = re.compile(r"#URL_[0-9a-f]+#")
_EMAIL = re.compile(r"#EMAIL_[0-9a-f]+#")
_PHONE = re.compile(r"#PHONE_[0-9a-f]+#")


def clean(s):
    s = _URL.sub("[link]", s)
    s = _EMAIL.sub("[email]", s)
    s = _PHONE.sub("[phone]", s)
    s = re.sub(r"([a-z])([A-Z])", r"\1 \2", s)  # EMSCAD strips newlines: "duties.ResponsibilitiesYou"
    s = re.sub(r"\s+", " ", s)
    return s.strip()


def build_completion(label, flags, metas, safe):
    """Silver-label target the model learns from. Adaptive Data later rewrites the 'why' and
    'advice' text for fluency while the verdict, flags and quotes stay fixed."""
    text_w = [f["weight"] for f in flags]
    meta_w = [META[m]["weight"] for m in metas]
    noisy_or = 1.0
    for w in text_w + meta_w:
        noisy_or *= (1 - w)
    signal = 1 - noisy_or
    if label == 1:
        score = int(round(70 + 28 * signal))
        red = [{"flag": f["flag"], "evidence": f["evidence"], "why": f["why"]} for f in flags]
        red += [{"flag": m, "evidence": "(not provided in the posting)", "why": META[m]["why"]} for m in metas]
        if not red:
            red = [{"flag": "unverifiable_employer", "evidence": "(no specific red-flag phrase)",
                    "why": "The overall pattern matches known fraudulent ads; verify the employer independently before applying."}]
        advice = ("Do not pay anything or share ID, bank or OTP details. Verify the company on its official "
                  "website and LinkedIn page, and report the posting on the platform and at cybercrime.gov.in "
                  "(helpline 1930) if money was requested.")
        return {"verdict": "likely_scam", "risk_score": min(score, 98), "red_flags": red[:5],
                "safe_signals": safe[:3], "advice": advice}
    score = int(round(5 + 25 * signal))
    advice = ("This reads like a normal posting. Still apply only through the company's official channel, "
              "and never pay a fee or share OTPs at any stage.")
    return {"verdict": "looks_legit", "risk_score": score, "red_flags": [],
            "safe_signals": safe[:4] or ["Specific role description"], "advice": advice}
