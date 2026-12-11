# Vetted: vet the offer before you apply

**AI BuildFest 2026 · Track 01, AI for Trust & Security · PS 01: Intelligent Detection of Fraudulent Job & Internship Opportunities · Team Heckers**

Vetted checks a job or internship posting, or a recruiter's WhatsApp or Telegram message, and tells a student three things:
1. **How risky it is** (0-100, with a verdict of *likely scam*, *suspicious* or *looks legit*).
2. **Exactly which lines are the problem**, quoted and highlighted, such as "pay the documentation and verification charges of Rs 3,850".
3. **Why each line matters, and what to do next**, including the 1930 helpline and cybercrime.gov.in when money or ID was asked for.

## Why it's needed
Models trained on the standard benchmark (EMSCAD, 2012-2014 US ads) look accurate in-distribution but miss today's scams. Our EMSCAD baseline scores **F1 0.78 on EMSCAD and catches 2 of 20 modern Indian scams**. See [RESEARCH.md](RESEARCH.md).

## How it works
```
 posting ─► Vetted-Lite (in browser) ──┐
            TF-IDF + logistic reg.     ├─► risk score + highlighted evidence
 posting ─► 10 red-flag rules ─────────┘
 posting ─► Vetted-LM (trained with Adaption AutoScientist) ─► verdict + quoted evidence + reasons + advice
```

| Part | What it is | Where |
|---|---|---|
| Red-flag taxonomy | 10 fraud patterns plus EMSCAD structural signals, shared by the data pipeline and the web app | `rules/redflags.json` |
| Data prep | Clean and dedupe EMSCAD, make leak-free splits, write the prompt/completion training set | `pipeline/prepare_emscad.py` |
| Adaption pipeline | Upload → Adaptive Data → Invent-a-Dataset → combine → AutoScientist → export, with every call logged | `pipeline/adaption_run.py`, `results/adaption_log.jsonl` |
| Vetted-Lite | Fast classifier, exported to JSON and run in the browser | `pipeline/train_lite.py`, `web/model/lite.json` |
| Vetted-LM | Fine-tuned LM that outputs grounded JSON verdicts | trained on Adaption, served by `server/` |
| Evaluation | Verdict F1, JSON validity and evidence-grounding rate, base model vs trained | `pipeline/eval_llm.py`, `results/` |
| Web app | Static site, works offline. Optional deep analysis through the API | `web/` |

## Run it
```bash
# 1. data + baseline
python3 -m venv .venv && .venv/bin/pip install adaption scikit-learn pandas httpx
cd pipeline && ../.venv/bin/python prepare_emscad.py && ../.venv/bin/python train_lite.py

# 2. Adaption (needs ADAPTION_API_KEY in .env), see the docstring in adaption_run.py for the full sequence
../.venv/bin/python adaption_run.py upload ../data/processed/vetted_emscad_instruct_train.jsonl vetted-emscad-seed

# 3. web app
cd ../web && python3 -m http.server 8000      # open http://localhost:8000

# 4. Vetted-LM API (optional)
VETTED_LM_MODEL=<model id> ../.venv/bin/uvicorn server.app:app --port 8001
```

## Data
- **EMSCAD**: Employment Scam Aegean Dataset, 17,880 ads (866 fraudulent), CC0. Mirror: [HF victor/real-or-fake-fake-jobposting-prediction](https://huggingface.co/datasets/victor/real-or-fake-fake-jobposting-prediction). The original dataset was published with Vidros et al., 2017.
- **India 2026 synthetic set**: generated with Adaption Invent-a-Dataset from the prompts in `pipeline/adaption_run.py`. Scam postings plus hard-negative real postings.
- **Modern India set**: 40 hand-written postings in 2026 scam and real styles, used only for testing (`data/challenge/`).

## Limitations
Vetted gives a risk signal, not a legal finding. Explanations for EMSCAD rows are silver labels. The modern India set was written by the team that wrote the rules, so the rules' score on it is optimistic. See RESEARCH.md.
