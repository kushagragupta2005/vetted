"""Tiny API the web app calls for the Vetted-LM deep analysis.

  pip install fastapi uvicorn adaption       (add transformers peft torch for VETTED_BACKEND=hf)
  VETTED_LM_MODEL=<model id> uvicorn server.app:app --port 8000
Then set window.VETTED_LM_URL = "http://localhost:8000/analyze" in web/config.js.
"""
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

import os
os.environ.setdefault("VETTED_BACKEND", "hf")
from vetted_lm import analyze

app = FastAPI(title="Vetted-LM")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["POST"], allow_headers=["*"])


class Req(BaseModel):
    posting: str


@app.post("/analyze")
def run(req: Req):
    if len(req.posting.strip()) < 20:
        raise HTTPException(400, "Paste the full posting (at least a sentence).")
    out = analyze(req.posting)
    if not out.get("valid_json"):
        raise HTTPException(502, "The model returned an unreadable answer. Try again.")
    return out


@app.get("/health")
def health():
    return {"ok": True}
