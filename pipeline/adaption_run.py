"""Vetted <-> Adaption pipeline. Every step that touches Adaption goes through here so the run log
(results/adaption_log.jsonl) doubles as training evidence for the submission.

Set ADAPTION_API_KEY in vetted/.env (Adaption dashboard -> Settings -> API keys), then:

  python3 adaption_run.py upload  ../data/processed/vetted_emscad_instruct_train.jsonl vetted-emscad-seed
  python3 adaption_run.py adapt   <emscad_dataset_id> --estimate      # price it first
  python3 adaption_run.py adapt   <emscad_dataset_id>
  python3 adaption_run.py invent  scam  --rows 1200 --estimate
  python3 adaption_run.py invent  scam  --rows 1200
  python3 adaption_run.py invent  legit --rows 1200
  python3 adaption_run.py status  <dataset_id>                          # repeat until succeeded
  python3 adaption_run.py pull    <dataset_id> invented_scam           # -> data/processed/invented_scam.jsonl
  python3 adaption_run.py combine vetted-train-v1 <id1> <id2> <id3>
  python3 adaption_run.py models
  python3 adaption_run.py train   <combined_id> [--model <id>] [--estimate]
  python3 adaption_run.py run     <run_id>                              # poll training
  python3 adaption_run.py export  <run_id>                              # -> models/vetted-lm.tar.gz
"""
import argparse
import hashlib
import json
import os
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).parent))
from common import INSTRUCTION, find_flags  # noqa: E402

LOG = ROOT / "results" / "adaption_log.jsonl"


def client():
    env = ROOT / ".env"
    if env.exists():
        for line in env.read_text().splitlines():
            if "=" in line and not line.startswith("#"):
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"'))
    if not os.environ.get("ADAPTION_API_KEY"):
        sys.exit("Set ADAPTION_API_KEY in vetted/.env (Adaption -> Settings -> API keys).")
    from adaption import Adaption
    return Adaption(timeout=120)


def log(step, payload):
    LOG.parent.mkdir(exist_ok=True)
    rec = {"t": time.strftime("%Y-%m-%dT%H:%M:%S"), "step": step, **payload}
    with open(LOG, "a") as fh:
        fh.write(json.dumps(rec, default=str) + "\n")
    print(json.dumps(rec, indent=2, default=str))


def dump(obj):
    return obj.to_dict() if hasattr(obj, "to_dict") else obj


# ---------------------------------------------------------------- datasets
BLUEPRINT = (
    "You are writing the target answers for Vetted, a recruitment-fraud detector for students and job "
    "seekers. Each completion must stay a single valid JSON object with keys verdict, risk_score, red_flags, "
    "safe_signals, advice. NEVER change the verdict, and keep risk_score in the same band (likely_scam 60-99, "
    "looks_legit 2-35); these come from human labels. Keep existing red_flags. For likely_scam postings, ADD "
    "up to three more red_flags that you can support with an EXACT, verbatim quote copied from the posting "
    "(e.g. vague duties, pay that does not match the role, no verifiable company details, unusual application "
    "steps, requests for personal data, pressure). Use flag ids from: upfront_payment, pay_to_earn_tasks, "
    "unrealistic_pay, off_platform_contact, free_email_recruiter, sensitive_data_early, urgency_pressure, "
    "instant_hire, vague_role, money_handling, no_company_profile, no_requirements, unverifiable_employer. "
    "If you cannot quote it verbatim, do not add it. Rewrite every 'why' to explain in plain English (under 30 "
    "words) why THAT quote is risky in THIS posting. For looks_legit postings, list 2-4 concrete safe_signals "
    "found in the text and keep red_flags empty. Advice: one or two practical sentences."
)

INVENT = {
    "scam": (
        "Fraudulent job and internship postings aimed at students and freshers in India in 2025-2026, each "
        "paired with an expert fraud analysis. Prompt: the instruction below followed by 'POSTING:' and one "
        "realistic posting (40-220 words) as it would appear on WhatsApp, Telegram, LinkedIn, Instagram, "
        "Internshala-style portals, college groups or email. Cover varied scam types: registration, training "
        "kit or security-deposit fees; task scams (like videos, rate hotels, prepaid merchant tasks, VIP levels, "
        "USDT); fake offer letters impersonating MNCs from gmail/outlook addresses; government or railway "
        "'direct recruitment'; money mule 'payment processing' roles; parcel reshipping; fake work-from-home "
        "data entry/form filling; certificate-selling 'internships'; OTP/Aadhaar/bank detail harvesting; fake "
        "cheque-for-equipment. Vary tone, length, Hinglish, salary formats (Rs, ₹, LPA, per day) and include "
        "subtle cases with only one or two signals. Completion: ONLY a JSON object "
        '{"verdict":"likely_scam"|"suspicious","risk_score":int 55-99,"red_flags":[{"flag":one of '
        "upfront_payment,pay_to_earn_tasks,unrealistic_pay,off_platform_contact,free_email_recruiter,"
        'sensitive_data_early,urgency_pressure,instant_hire,vague_role,money_handling,"evidence":exact quote '
        'copied from the posting,"why":one sentence}],"safe_signals":[],"advice":one or two sentences}. '
        "Instruction to put before each posting: " + INSTRUCTION
    ),
    "legit": (
        "Legitimate job and internship postings for students and freshers in India in 2025-2026, each paired "
        "with an expert fraud analysis that concludes it looks legitimate. Prompt: the instruction below followed "
        "by 'POSTING:' and one realistic posting (40-220 words). Cover software, data, design, sales, BPO, "
        "accounts, nursing, teaching, delivery partner, warehouse, NGO volunteer, research assistant and "
        "government-funded fellowship roles across Indian cities and remote. Include HARD NEGATIVES that look "
        "risky but are fine: legitimate WFH roles, walk-in interviews, unpaid NGO internships with certificates, "
        "freelance per-word pay, weekly gig payouts, WhatsApp used only for interview reminders, high but "
        "realistic stipends at top tech firms. Real postings describe concrete duties and skills, a selection "
        "process, a company domain or official portal, normal pay, and never ask for money or OTPs. Completion: "
        'ONLY a JSON object {"verdict":"looks_legit","risk_score":int 2-30,"red_flags":[],"safe_signals":[short '
        'phrases grounded in the posting],"advice":one or two sentences}. Instruction to put before each posting: '
        + INSTRUCTION
    ),
}


def cmd_upload(a):
    c = client().with_options(timeout=900, max_retries=3)
    path = Path(a.file)
    kw = {"name": a.name}
    if a.raw:  # train-ready rows: skip adaptation, go straight to AutoScientist
        kw.update(processing_mode="raw", column_mapping={"prompt": "prompt", "completion": "completion"})
    try:
        r = c.datasets.upload_file(str(path), **kw)
    except TypeError:  # older SDK without name kwarg
        kw.pop("name")
        r = c.datasets.upload_file(str(path), **kw)
    log("upload", {"file": str(path), "rows": path.read_bytes().count(b"\n"), "raw": a.raw,
                   "sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "response": dump(r)})


def cmd_adapt(a):
    c = client()
    r = c.datasets.adapt(
        a.dataset_id,
        column_mapping={"prompt": "prompt", "completion": "completion"},
        # Keep postings verbatim: the model must quote evidence from them.
        recipe_specification={"recipes": {"prompt_rephrase": False, "deduplication": True, "reasoning_traces": False}},
        brand_controls={"length": "concise", "blueprint": BLUEPRINT},
        training_type="instruction_dataset",
        estimate=a.estimate,
    )
    log("adapt" + ("_estimate" if a.estimate else ""), {"dataset_id": a.dataset_id, "response": dump(r)})


def cmd_invent(a):
    c = client()
    r = c.datasets.invent(
        name=f"vetted-india-{a.kind}{a.tag}",
        training_type="instruction_dataset",
        rows=a.rows,
        dataset_prompt=INVENT[a.kind],
        estimate=a.estimate,
        idempotency_key=None if a.estimate else f"vetted-{a.kind}{a.tag}-{a.rows}-v1",
        **({"domains": a.domains} if a.domains else {}),
        **({"subdomains": a.subdomains} if a.subdomains else {}),
    )
    log("invent" + ("_estimate" if a.estimate else ""), {"kind": a.kind, "response": dump(r)})


def cmd_domains(a):
    print(json.dumps(dump(client().datasets.invent_domains()), indent=2))


def cmd_status(a):
    c = client()
    s = c.datasets.get_status(a.dataset_id)
    out = {"status": dump(s)}
    if s.status == "succeeded":
        try:
            out["evaluation"] = dump(c.datasets.get_evaluation(a.dataset_id))
        except Exception as e:  # evaluation is not produced for every dataset type
            out["evaluation_error"] = str(e)
    log("status", {"dataset_id": a.dataset_id, **out})


def _extract_posting(prompt):
    m = re.split(r"POSTING:\s*", prompt or "", maxsplit=1)
    return (m[1] if len(m) > 1 else prompt or "").strip()


def cmd_pull(a):
    """Download a finished dataset and normalise it into Vetted's prompt/completion contract."""
    c = client()
    raw = c.datasets.download(a.dataset_id, file_format="jsonl").read().decode()
    rawp = ROOT / "data" / "adaption" / f"{a.out}.raw.jsonl"
    rawp.parent.mkdir(parents=True, exist_ok=True)
    rawp.write_text(raw)
    kept, dropped, grounded, quotes, dupes, seen, flipped = [], 0, 0, 0, 0, set(), 0
    for line in raw.splitlines():
        if not line.strip():
            continue
        r = json.loads(line)
        prompt = r.get("enhanced_prompt") or r.get("prompt") or r.get("original_prompt")
        comp = r.get("enhanced_completion") or r.get("completion") or r.get("original_completion")
        try:
            j = json.loads(re.search(r"\{.*\}", comp, re.S).group(0))
            assert j["verdict"] in ("likely_scam", "suspicious", "looks_legit")
        except Exception:
            dropped += 1
            continue
        posting = _extract_posting(prompt)
        key = re.sub(r"[^a-z0-9]+", "", posting.lower())[:160]  # near-duplicate key
        if key in seen:
            dupes += 1
            continue
        seen.add(key)
        # Grounding filter: evidence must be verbatim in the posting (or the explicit 'not provided' marker).
        good = []
        for f in j.get("red_flags", []):
            quotes += 1
            ev = (f.get("evidence") or "").strip().strip('"')
            if ev == "(not provided in the posting)" or (ev and ev.lower() in posting.lower()):
                grounded += 1
                good.append(f)
        j["red_flags"] = good
        label = 0 if j["verdict"] == "looks_legit" else 1
        # Human labels win: Adaptive Data must not flip a verdict. EMSCAD rows carry their original label;
        # Invent rows must match the kind they were generated as (--expect).
        gold = r.get("label") if r.get("label") in (0, 1) else a.expect
        if gold is not None and label != gold:
            flipped += 1
            continue
        if label == 1 and not good and not find_flags(posting):
            dropped += 1  # a 'scam' with no grounded evidence teaches hallucination; skip it
            continue
        kept.append({"prompt": f"{INSTRUCTION}\n\nPOSTING:\n{posting}", "completion": json.dumps(j, ensure_ascii=False),
                     "posting": posting, "label": label, "source": f"adaption:{a.dataset_id}"})
    outp = ROOT / "data" / "processed" / f"{a.out}.jsonl"
    with open(outp, "w") as fh:
        for k in kept:
            fh.write(json.dumps(k, ensure_ascii=False) + "\n")
    log("pull", {"dataset_id": a.dataset_id, "kept": len(kept), "dropped": dropped, "near_duplicates": dupes, "label_flips_dropped": flipped,
                 "evidence_grounding_rate": round(grounded / quotes, 3) if quotes else None, "out": str(outp)})


def cmd_stage(a):
    """Merge every cleaned file (adapted EMSCAD + Invent scam/legit) into the final training set and upload it
    as raw prompt/completion chunks (large single uploads stall on this network)."""
    import random
    P = ROOT / "data" / "processed"
    rows = []
    for f in sorted(P.glob("emscad_adapted_p*.jsonl")) + sorted(P.glob("invented_*.jsonl")):
        rows += [json.loads(l) for l in open(f)]
    random.Random(17).shuffle(rows)
    final = P / "vetted_train_final.jsonl"
    with open(final, "w") as fh:
        for r in rows:
            fh.write(json.dumps({"prompt": r["prompt"], "completion": r["completion"], "label": r["label"],
                                 "source": r["source"]}, ensure_ascii=False) + "\n")
    stats = {"rows": len(rows), "scam": sum(r["label"] for r in rows),
             "by_source": {k: sum(1 for r in rows if r["source"] == k) for k in sorted({r["source"] for r in rows})}}
    print(json.dumps(stats, indent=1))
    if a.dry_run:
        return
    c = client().with_options(timeout=300, max_retries=3)
    done_f = P / "vetted_train_final_uploaded.json"  # resumable: the network drops some uploads
    done = json.loads(done_f.read_text()) if done_f.exists() else {}
    lines = open(final).readlines()
    for i in range(0, len(rows), 600):
        name = f"vetted-train-final-part{i // 600}"
        if name in done:
            continue
        part = P / f"vetted_train_final_part{i // 600}.jsonl"
        part.write_text("".join(lines[i:i + 600]))
        for attempt in range(4):
            try:
                r = c.datasets.upload_file(str(part), name=name, processing_mode="raw",
                                           column_mapping={"prompt": "prompt", "completion": "completion"})
                break
            except Exception as e:  # noqa: BLE001
                print("retry", name, type(e).__name__, flush=True)
                time.sleep(10 * (attempt + 1))
        else:
            raise SystemExit(f"upload failed: {name}")
        done[name] = r.dataset_id
        done_f.write_text(json.dumps(done, indent=1))
        print("uploaded", name, r.dataset_id, flush=True)
    ids = [done[k] for k in sorted(done, key=lambda k: int(k.rsplit("part", 1)[1]))]
    log("stage", {"stats": stats, "dataset_ids": ids})


def cmd_combine(a):
    r = client().datasets.combine.create(dataset_ids=a.dataset_ids, name=a.name)
    log("combine", {"name": a.name, "sources": a.dataset_ids, "response": dump(r)})


def cmd_custom_eval(a):
    rubric = ("Score 1-5. 5 = completion is valid JSON with the correct verdict, every red_flags evidence is "
              "an exact quote from the posting, each 'why' is specific to that quote, advice is practical. "
              "Deduct for invented evidence, wrong verdict, generic explanations, or broken JSON.")
    r = client().datasets.custom_evals.create(a.dataset_id, judge_prompt=rubric, name="vetted-grounding-v1")
    log("custom_eval", {"dataset_id": a.dataset_id, "response": dump(r)})


# ---------------------------------------------------------------- AutoScientist
def cmd_models(a):
    print(json.dumps(dump(client().autoscientist.list_models()), indent=2))


def cmd_train(a):
    c = client()
    if a.estimate:
        r = c.autoscientist.recommend_hyperparams(dataset_id=a.dataset_id, **({"model": a.model} if a.model else {}))
        log("train_recommend", {"dataset_id": a.dataset_id, "response": dump(r)})
        return
    # Raw-uploaded and combined datasets expose our columns as original_prompt / original_completion.
    kw = dict(dataset_id=a.dataset_id, training_method="instruction",
              column_mapping={"prompt": a.prompt_col, "completion": a.completion_col},
              target_win_rate=a.target_win_rate, idempotency_key=f"vetted-train-{a.tag}-{a.dataset_id}")
    if a.aug_domain:
        kw["augmentation_domain_rows"] = a.aug_domain
    if a.aug_general:
        kw["augmentation_general_rows"] = a.aug_general
    if a.model:
        kw["model"] = a.model
    if a.max_iterations:
        kw["max_iterations"] = a.max_iterations
    r = c.autoscientist.create(**kw)
    log("train", {"request": kw, "response": dump(r)})


def cmd_run(a):
    log("run_status", {"run_id": a.run_id, "response": dump(client().autoscientist.get(a.run_id))})


def cmd_export(a):
    out = ROOT / "models" / "vetted-lm.tar.gz"
    out.parent.mkdir(exist_ok=True)
    tmp = out.with_suffix(".part")
    c = client().with_options(timeout=3600, max_retries=0)
    with c.autoscientist.with_streaming_response.download(a.run_id) as resp:  # streamed, as in the docs
        total = int(resp.headers.get("content-length") or 0)
        done = 0
        with open(tmp, "wb") as fh:
            for chunk in resp.iter_bytes(1 << 20):
                fh.write(chunk)
                done += len(chunk)
                if done % (200 << 20) < (1 << 20):
                    print(f"{done >> 20} MB / {total >> 20} MB", flush=True)
    tmp.rename(out)
    log("export", {"run_id": a.run_id, "file": str(out), "bytes": out.stat().st_size})


def main():
    p = argparse.ArgumentParser()
    s = p.add_subparsers(dest="cmd", required=True)
    x = s.add_parser("upload"); x.add_argument("file"); x.add_argument("name"); x.add_argument("--raw", action="store_true"); x.set_defaults(f=cmd_upload)
    x = s.add_parser("adapt"); x.add_argument("dataset_id"); x.add_argument("--estimate", action="store_true"); x.set_defaults(f=cmd_adapt)
    x = s.add_parser("invent"); x.add_argument("kind", choices=list(INVENT)); x.add_argument("--rows", type=int, default=1000)
    x.add_argument("--domains", nargs="*"); x.add_argument("--subdomains", nargs="*"); x.add_argument("--tag", default=""); x.add_argument("--estimate", action="store_true"); x.set_defaults(f=cmd_invent)
    x = s.add_parser("domains"); x.set_defaults(f=cmd_domains)
    x = s.add_parser("status"); x.add_argument("dataset_id"); x.set_defaults(f=cmd_status)
    x = s.add_parser("pull"); x.add_argument("dataset_id"); x.add_argument("out")
    x.add_argument("--expect", type=lambda v: {"scam": 1, "legit": 0}[v], default=None); x.set_defaults(f=cmd_pull)
    x = s.add_parser("stage"); x.add_argument("--dry-run", action="store_true"); x.set_defaults(f=cmd_stage)
    x = s.add_parser("combine"); x.add_argument("name"); x.add_argument("dataset_ids", nargs="+"); x.set_defaults(f=cmd_combine)
    x = s.add_parser("custom-eval"); x.add_argument("dataset_id"); x.set_defaults(f=cmd_custom_eval)
    x = s.add_parser("models"); x.set_defaults(f=cmd_models)
    x = s.add_parser("train"); x.add_argument("dataset_id"); x.add_argument("--model"); x.add_argument("--estimate", action="store_true")
    x.add_argument("--target-win-rate", type=float, default=0.75); x.add_argument("--max-iterations", type=int)
    x.add_argument("--aug-domain", type=int, default=0); x.add_argument("--aug-general", type=int, default=0); x.add_argument("--tag", default="product"); x.add_argument("--prompt-col", default="original_prompt"); x.add_argument("--completion-col", default="original_completion"); x.set_defaults(f=cmd_train)
    x = s.add_parser("run"); x.add_argument("run_id"); x.set_defaults(f=cmd_run)
    x = s.add_parser("export"); x.add_argument("run_id"); x.set_defaults(f=cmd_export)
    a = p.parse_args()
    a.f(a)


if __name__ == "__main__":
    main()
