# Unstop submission: AI BuildFest 2026, Build & Submit

Paste each block into the matching field. Fill the `⟨…⟩` placeholders when the runs finish.

---

**1. Team Name**
Heckers

_Members: Kushagra Gupta (lead) and Tisha Jain. Fill the member details on Unstop as registered._

**2. Project Title**
Vetted: an AI that checks job and internship offers for scams and shows you exactly why

**3. Problem Statement / Challenge**
Track 01, AI for Trust & Security. PS 01: Intelligent Detection of Fraudulent Job & Internship Opportunities.

Students and first-time job seekers in India are the main targets of recruitment fraud: "registration fee" internships, work-from-home task scams ("like videos, rate hotels, pay to unlock tasks"), fake MNC offer letters from gmail addresses, railway "direct recruitment", and money-mule "payment processing" jobs. I4C named work-from-home and part-time job scams the leading cybercrime category in India, and 93% of Indian job seekers in an Indeed survey had met a fake offer. Existing detectors are trained on EMSCAD, a 2012-2014 dataset of US job ads. We measured the effect: a strong EMSCAD model scores F1 0.78 on EMSCAD but catches only 2 of 20 modern Indian scams. It also gives a bare yes or no, with no reason a student can act on.

**4. Project Description**
Vetted is a web app. You paste a job post, offer letter or recruiter's WhatsApp or Telegram message, and in seconds it gives you:
- a 0-100 risk score with a verdict (likely scam, suspicious, or looks legit);
- the exact lines that are red flags, highlighted in your text, such as "pay the documentation and verification charges of Rs 3,850";
- a plain-English reason for each flag (misleading pay, upfront fees, off-platform contact, ID, bank or OTP harvesting, task schemes, money-mule roles, instant hiring, pressure tactics, free-email recruiters, and more);
- next steps, including cybercrime.gov.in and the 1930 helpline when money or ID was asked for.

It works in two stages. **Vetted-Lite**, a classifier we trained on 17,375 deduplicated EMSCAD postings, runs privately in the browser and is fused with a 10-pattern red-flag taxonomy drawn from research and Indian cybercrime advisories. **Vetted-LM**, a language model we fine-tuned with Adaption AutoScientist, produces a structured verdict that quotes its evidence from the posting. Every quote is checked against the text, and unverified quotes are labelled, so the explanation is faithful as well as plausible.

Who it helps: students, freshers, placement cells and job portals. A placement cell can screen the "opportunities" forwarded in college WhatsApp groups, and a portal can use the API to flag listings before students see them.

**5. Adaption Platform Workflow**
Every call is scripted in `pipeline/adaption_run.py` and logged in `results/adaption_log.jsonl`.
1. **Seed data (Adaptive Data).** We cleaned and deduplicated EMSCAD, made leak-free train/val/test splits, and converted ⟨2,392⟩ training postings (1 scam : 3 legit) into prompt/completion pairs. The completion is a JSON verdict with flags and evidence quotes seeded from our red-flag taxonomy and EMSCAD's structural signals. We uploaded it and ran **Adaptive Data** with a blueprint that keeps the verdict and quotes fixed while rewriting the reasons and advice into clear, specific English. Prompt rephrasing was off so postings stay verbatim and quotes stay checkable. Deduplication was on. Quality: ⟨grade before → after⟩.
2. **India 2026 data (Invent-a-Dataset).** In the `career_workplace` domain (job_search and remote_hybrid_work), we generated ⟨1,500⟩ scam postings covering ten scam types, channels, Hinglish and subtle one-signal cases, plus ⟨1,200⟩ real postings including hard negatives (real WFH jobs, walk-ins, unpaid NGO internships, WhatsApp used only for reminders).
3. **Quality filter.** We downloaded every dataset and kept only rows whose evidence quotes appear verbatim in the posting (LIMA-style curation). Grounding rate of the generated data: ⟨x%⟩. Kept ⟨n⟩ of ⟨m⟩ rows.
4. **Combine.** We merged the three datasets with `datasets.combine`.
5. **AutoScientist.** Training on ⟨model⟩ with instruction SFT. AutoScientist chose the recipe and iterated toward the target win rate. Best win rate vs base: ⟨x%⟩ after ⟨k⟩ iterations. We downloaded the best checkpoint with `autoscientist.download`.
6. **Evaluation.** Base model vs Vetted-LM on held-out EMSCAD test postings and a 40-posting modern India set: verdict F1, JSON validity, and evidence-grounding rate (`pipeline/eval_llm.py`).

**6. Dataset / Data Source**
- **EMSCAD** (Employment Scam Aegean Dataset; Vidros et al., *Future Internet* 9(1):6, 2017; CC0): 17,880 real job ads, 866 fraudulent. Preprocessing: rebuilt text from the title, company profile, description, requirements and benefits fields; replaced the dataset's #URL/#EMAIL/#PHONE tokens; repaired the missing whitespace in the original text; deduplicated reposts (17,880 → 17,375); stratified 70/15/15 split with no text shared across splits; balanced 1:3 for the LM.
- **Adaption Invent-a-Dataset**: India-specific scam and real postings (see 5).
- **Modern India test set**: 40 postings we wrote in 2026 scam and real styles. Used only for testing, never for training.
- All rows are converted to one contract: an instruction plus the posting, answered by JSON with `verdict`, `risk_score`, `red_flags[{flag, evidence, why}]`, `safe_signals` and `advice`.

**7. Source Code Repository**
⟨https://github.com/kushagragupta2005/vetted⟩

**8. Working Demo**
⟨https://kushagragupta2005.github.io/vetted/⟩

**9. Demo Video**
⟨YouTube / Drive link⟩

**10. Model / Training Evidence**
- Trained model (Hugging Face): https://huggingface.co/downieda/vetted-lm
- AutoScientist run id ⟨id⟩, base ⟨model⟩, best win rate ⟨x%⟩. Log: `results/adaption_log.jsonl`
- Vetted-LM vs base model (`results/llm_eval_*.json`): ⟨table⟩
- Vetted-Lite (`results/lite_metrics_*.json`): EMSCAD held-out F1 0.778, PR-AUC 0.897, ROC-AUC 0.99. Modern India set: EMSCAD-only recall 0.10 → ⟨after India data⟩.

---

## Compliance checklist (from the AI BuildFest brief)
- [x] Dataset prepared with **Adaptive Data** (EMSCAD seed) and generated with **Invent-a-Dataset** (India 2026 scams and real postings)
- [x] Model trained with **AutoScientist**. No third-party AI API is used for predictions. Vetted-LM is our own trained model.
- [x] Working app that uses the trained model (`web/` + `server/`)
- [x] Repository with run instructions (README.md)
- [ ] Demo link + recorded walkthrough
- [ ] Model weights / training evidence (Hugging Face link + `results/adaption_log.jsonl`)
- [x] Results, limitations, real-world usefulness (below; copy into the description or video)

## Results, limitations and real-world usefulness (for the description or video)
**Results.** ⟨Vetted-LM vs base: verdict F1, grounding rate⟩. Vetted-Lite: F1 0.778 / PR-AUC 0.897 on EMSCAD held-out. The EMSCAD-only baseline caught 2/20 modern Indian scams, and adding Adaption data raised that to ⟨x/20⟩.
**Limitations.** It gives a risk signal, not proof. EMSCAD explanations are silver labels. Synthetic Indian data may miss brand-new scam scripts, which is why the taxonomy and retraining loop are built to be refreshed. The modern India test set is small (40) and was written by the team.
**Usefulness.** Students can check a forward before paying or sharing Aadhaar, bank or OTP details. Placement cells can screen opportunities shared in college groups. Job portals can call the API to hold suspicious listings for review. Every flag comes with a quote, so a human can check the reason in seconds.
