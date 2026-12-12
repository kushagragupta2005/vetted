# Unstop submission: AI BuildFest 2026, Build & Submit

Paste each block into the matching field. Only one item is still open: the video link (field 9).

---

**1. Team Name**
Heckers

**2. Project Title**
Vetted: an AI safety kit that checks job posts, recruiter chats and offer letters for scams, shows exactly why, and helps you act

**3. Problem Statement / Challenge**
Track 01, AI for Trust & Security. PS-01: Intelligent Detection of Fraudulent Job & Internship Opportunities.

Students and first-time job seekers in India are the main targets of recruitment fraud: "registration fee" internships, work-from-home task scams ("like videos, rate hotels, pay to unlock the next task"), fake MNC offer letters sent from Gmail addresses, "direct recruitment" railway jobs, and money-mule "payment processor" roles. I4C named work-from-home and part-time job scams the leading cybercrime category in India, and 93% of Indian job seekers in an Indeed survey had seen a fake offer.

Existing detectors are trained on EMSCAD, a dataset of US job ads from 2012-2014, and they answer only yes or no. We measured the gap: our EMSCAD-trained classifier scores F1 0.78 on EMSCAD, but it caught only 2 of 20 modern Indian scams, and only 20% of scams in an independent 300-posting test set made with Adaption. A student also can't act on a bare "fraud: 0.83". They need to know which line is the problem and what to do next.

**4. Project Description**
Vetted is a web app. You paste a job post, an offer letter, or a recruiter's WhatsApp or Telegram message, and within a second it shows:
- a 0-100 risk score and a verdict: likely scam, suspicious, or looks legit;
- the exact lines that are red flags, highlighted in your text, for example "pay the documentation and verification charges of Rs 3,850";
- a plain-English reason for each flag. Flags cover upfront fees, pay-to-earn task schemes, unrealistic pay, moving the chat to WhatsApp or Telegram, Gmail recruiters, early requests for Aadhaar, bank or OTP details, instant hiring, pressure tactics, vague roles, and money-mule work;
- signs of a real offer, such as a company email domain, concrete duties, and a structured interview process;
- next steps written for this posting.

Most scam checkers stop at the verdict. Vetted keeps going, because a verdict alone doesn't protect anyone:
- **Recruiter chat mode.** Paste a WhatsApp or Telegram conversation and Vetted reads it message by message. It shows where the chat turned ("message 6 of 7: asks for ₹5,000 to a UPI ID") and names each stage of the scam: the hook, small paid tasks to win trust, moving off-platform, asking for money, pressure.
- **Money and identity trail.** Vetted pulls out UPI IDs, bank accounts and IFSC codes, phone numbers, Telegram handles, short links, crypto wallets, APK downloads and remote-access apps like AnyDesk.
- **Impersonation check.** If a message claims to be from TCS, Amazon, Infosys or one of 20 other often-faked brands, Vetted checks whether the email and links are really on that company's domains. It catches lookalikes like amazon-recruitment-hr.in.
- **Pay reality check.** "₹1,500–3,000 a day for 2–3 hours" becomes "about ₹78,000 a month for part-time work with no experience". Vetted compares that with real entry-level pay.
- **Verify kit.** A checklist written for this message, plus a polite reply to send the recruiter that asks for proof (official email, job ID, written confirmation that no fee is ever charged) and reveals nothing about the student.
- **Report kit.** A complaint draft for cybercrime.gov.in and the 1930 helpline, with every identifier already filled in. You can download it as an evidence file. If you've already paid, it shows golden-hour steps: call 1930, call your bank, and never pay a "refund fee". There's also a ready-to-share warning for college WhatsApp groups.
- **Bulk mode for placement cells and job boards.** Paste or upload many postings (.txt or .csv). Vetted ranks them by risk and flags contacts that repeat across postings, such as one UPI ID behind five "different" job ads. Results download as CSV.

It has two stages:
- **Vetted-Lite** and the whole safety kit run in the browser, so the pasted text never leaves the device. It is a TF-IDF classifier trained on EMSCAD plus the Indian data we generated with Adaption. Its score is combined with a 10-pattern red-flag taxonomy through learned stacking.
- **Vetted-LM** is Qwen3-4B fine-tuned with Adaption AutoScientist. It writes a structured verdict and quotes its evidence from the posting. Every quote is checked against the text and marked if it can't be verified, so the explanation stays faithful to the posting.

**Who it helps:** students and freshers before they pay a fee or share an ID; placement cells screening "opportunities" forwarded in college WhatsApp groups; and job portals, which can call the API to hold suspicious listings for review.

**5. Adaption Platform Workflow**
Every Adaption call is scripted in `pipeline/adaption_run.py` and logged in `results/adaption_log.jsonl` in the repository.

1. **Prepare the seed data.** We deduplicated EMSCAD and made a leak-free 70/15/15 split. We then turned 2,392 training postings (1 scam : 3 legit) into prompt/completion pairs. Each completion is a JSON verdict with red flags and evidence quotes.
2. **Adaptive Data.** We uploaded the pairs in 4 chunks of about 600 rows and ran Adaptive Data with a blueprint. The blueprint keeps the verdict and quotes and rewrites each reason in clear, specific English. Prompt rephrasing was off so the postings stay word for word, and deduplication was on. Adaption's quality score rose from 7.0-8.0 to 8.7-8.9 on every chunk, a 10-27% improvement.
3. **Invent-a-Dataset.** In the `career_workplace` domain (job_search and remote_hybrid_work subdomains), we generated:
   - 1,500 Indian scam postings covering ten scam types, several channels, Hinglish, and subtle single-signal cases;
   - 1,200 real postings, including hard negatives such as genuine work-from-home roles, walk-in drives, unpaid NGO internships, and WhatsApp used only for interview reminders;
   - in a separate run, 300 more postings kept aside as a test set.
4. **Quality control.** We downloaded every dataset and kept a row only if:
   - every evidence quote appears verbatim in the posting (97.3-98.9% passed);
   - it is not a near-duplicate;
   - its label matches the original human label. This check matters: Adaptive Data had changed the verdict on 616 of 2,392 EMSCAD rows (26%), and we dropped those rows rather than train on wrong labels.

   The final set has 4,471 rows: 1,773 adapted EMSCAD, 1,498 invented scam and 1,200 invented real postings. None of the 300 test postings overlap it.
5. **AutoScientist.** We combined the 8 uploaded parts with `datasets.combine` and trained **Qwen/Qwen3-4B-Base** with instruction SFT and a 75% target win rate. AutoScientist chose LoRA (r=32, alpha=64, all attention and MLP projections, 3 epochs, lr 1.5e-4, cosine schedule). It reached a **best win rate of 87.4% against the base model after 2 iterations**, then stopped once past the target (run `cf64bc1c-b361-4260-8a9c-f36d9100f1a3`). We published the adapter on Hugging Face (`downieda/vetted-lm`) and serve it with our own FastAPI server.
6. **Leaderboard run.** A second AutoScientist run on the same data adds 15,500 domain-augmented rows, growing the set to about 20K (run `ef36c4fd-2d10-4725-ac46-199559a8efad`, task win rate 83.4%). As of 12 Dec 2026 this run is **#1 of 10 on the Adaption AutoScientist leaderboard for Career & workplace**: normalised score +1.66, 95th percentile, ahead of two Llama-3.3-70B runs (+1.12, +1.09) with a 4B model (https://adaptionlabs.ai/auto-scientist-leaderboard?domain=career-workplace).
7. **Continued training.** A third run follows Adaption's recommended recipe: our 4,471 rows plus 15,529 domain and 13,334 general augmented rows (about 33K in total), with a 95% target and up to 5 rounds. It finished all 5 rounds at a **93.3% win rate against the base model, our highest** (run `7ca4c091-7379-4518-9fef-b7a3f839d486`).

**6. Dataset / Data Source**
- **EMSCAD** (Employment Scam Aegean Dataset; Vidros et al., *Future Internet* 9(1):6, 2017; CC0 licence): 17,880 real job ads, 866 of them fraudulent.
  - We rebuilt each posting's text from its fields, replaced the dataset's #URL#, #EMAIL# and #PHONE# tokens, and repaired words that had been joined together.
  - We removed reposts (17,880 → 17,375) and made a stratified 70/15/15 split with no text shared across splits.
  - We dropped the "has company logo" feature, because a model reading pasted text can't see a logo.
- **Adaption Invent-a-Dataset:** 1,500 Indian scam postings and 1,200 real ones for training, plus a separate 300-posting set for testing only (see 5).
- **Modern India test set:** 40 postings the team wrote in 2026 scam and real-posting styles. Used only for testing.
- **Data cleaning:** every row passed three checks (verbatim quotes, near-duplicate removal, matching human labels). Final training set: 4,471 rows. Every row uses one format: an instruction plus the posting, answered by JSON with `verdict`, `risk_score`, `red_flags[{flag, evidence, why}]`, `safe_signals` and `advice`.

**7. Source Code Repository**
https://github.com/kushagragupta2005/vetted

**8. Working Demo**
https://kushagragupta2005.github.io/vetted/

**9. Demo Video**
⟨Google Drive link, with access set to "Anyone with the link"⟩

**10. Model / Training Evidence**
- **Trained model (Hugging Face):** https://huggingface.co/downieda/vetted-lm
- **Product run:** AutoScientist run `cf64bc1c-b361-4260-8a9c-f36d9100f1a3`. Qwen/Qwen3-4B-Base with a LoRA adapter, best win rate 87.4% against the base model (target 75%), 2 iterations. Hyperparameters and every API call are in `results/adaption_log.jsonl`.
- **Adaptive Data quality:** score 7.0-8.0 → 8.7-8.9 on all 4 chunks (+10% to +27%).
- **Vetted-Lite F1, before → after adding the Adaption data** (from `results/lite_metrics_*.json`):

| Test set | Before | After |
|---|---|---|
| EMSCAD held-out (2,607 real ads) | 0.773 | 0.814 (precision 0.89, ROC-AUC 0.99) |
| Modern India set (40) | 0.857 | 0.974 (text model recall 0.10 → 0.95) |
| Separate Adaption test set (300) | 0.741 | 0.993 (same generator as training, so optimistic) |

- **Vetted-LM vs base model:** AutoScientist's held-out evaluation judged Vetted-LM's answers better than the untrained Qwen3-4B-Base's **87.4%** of the time. Training loss fell from 1.48 to 0.54 over 66 steps (3 epochs), with a held-out loss of 0.62 (`trainer_state.json` on Hugging Face).
- **Best run:** recipe run `7ca4c091-7379-4518-9fef-b7a3f839d486` (about 33K rows after augmentation), 93.3% win rate against the base model after 5 iterations.
- **Leaderboard:** the 20K-row run `ef36c4fd` is **#1 of 10 in Career & workplace** on the Adaption AutoScientist leaderboard (normalised score +1.66, 95th percentile). Screenshots with timestamps are in `docs/`.

---

## Results, limitations and real-world usefulness (for the description or video)
**Results.** AutoScientist's Vetted-LM beats the base model 87.4% of the time, and our longest run reached 93.3%. Our 4B model is #1 of 10 on Adaption's Career & workplace leaderboard, ahead of two 70B models. Adding the Adaption data raised Vetted-Lite from F1 0.857 to 0.974 on modern Indian postings and from 0.773 to 0.814 on real EMSCAD ads. Before it, the EMSCAD-only text model caught 2 of 20 modern Indian scams; after it, 19 of 20.
**Limitations.** Vetted gives a risk signal, not proof. The EMSCAD explanations are silver labels. The synthetic Indian data may miss brand-new scam scripts, which is why the taxonomy and retraining loop are built to be refreshed. The modern India set is small (40) and was written by the team. The 300-posting Adaption test set comes from the same generator as the training data, so its scores are optimistic.
**Usefulness.** Students can check a forwarded offer before paying a fee or sharing Aadhaar, bank or OTP details. Placement cells can screen opportunities shared in college groups. Job portals can call the API to hold suspicious listings for review. Every flag comes with a quote, so a person can check the reason in seconds.
