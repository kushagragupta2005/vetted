# Research notes: what we read and the gap Vetted fills

## The problem in numbers
- **India.** I4C reported in 2023 that work-from-home and part-time job scams had become the leading category of cybercrime complaints, ahead of illegal lending apps ([Editorji](https://www.editorji.com/business-news/work-from-home-and-part-time-job-scams-leading-cyber-crimes-in-india-1704352904930)). An Indeed survey of 1,161 Indian job seekers found 93% had seen suspicious or fake job offers ([Business Today, 2026](https://www.businesstoday.in/jobs/story/more-than-9-in-10-job-seekers-encounter-fake-job-offers-542006-2026-07-09)). A 2025 LocalCircles survey found 42% of WhatsApp users had received fake job offers asking for money or personal data ([the420.in](https://the420.in/india-digital-job-scams-data-loss/)).
- **The scam has changed.** The FTC counts task scams ("like videos, rate hotels, pay to unlock tasks") rising from almost zero in 2020 to about 20,000 reports in the first half of 2024 alone, 38.8% of all job-scam reports. Reported job-scam losses topped $220M in H1 2024 ([FTC Data Spotlight, Dec 2024](https://ftc.gov/news-events/data-visualizations/data-spotlight/2024/12/paying-get-paid-gamified-job-scams-drive-record-losses)). Full-year 2024: over 105,000 reports and over $513M lost ([FTC, Sep 2025](https://search.ftc.gov/business-guidance/blog/2025/09/ftc-takes-steps-stop-deceptive-unfair-labor-market-practices)).

## Prior work
| Work | What it did | What it leaves open |
|---|---|---|
| Vidros, Kolias, Kambourakis, Akoglu. *Automatic Detection of Online Recruitment Frauds: Characteristics, Methods, and a Public Dataset.* Future Internet 9(1):6, 2017 ([MDPI](https://www.mdpi.com/1999-5903/9/1/6)) | Defined online recruitment fraud and released **EMSCAD**: 17,880 real ads (866 fraudulent) from 2012-2014. Found strong structural signals (no company profile, no logo, no screening questions). Bag-of-words + classical ML. | US ads from more than ten years ago. No WhatsApp/Telegram, UPI, task scams or Indian fee scams. |
| *Fraud-BERT: transformer based context aware online recruitment fraud detection.* Discover Computing, 2025 ([Springer](https://link.springer.com/article/10.1007/s10791-025-09502-8)) | Fine-tuned BERT on imbalanced EMSCAD; F1 0.93. | A binary label with no explanation, and trained on the same old distribution. |
| Explainable DistilBERT for Real / Fake / Invalid job offers (Research Square preprint, [link](https://www.researchsquare.com/article/rs-11679641)) | Three-class scheme plus SHAP token attributions in a web app. | SHAP highlights tokens, not reasons. A student still has to work out *why* a word matters. |
| *Detecting Fake Job Postings Using Bidirectional LSTM* (arXiv [2304.02019](https://arxiv.org/abs/2304.02019)) | Bi-LSTM on EMSCAD text + metadata. | Same dataset and era. No explanation. |
| FTC task-scam spotlight 2024 ([PDF](https://ftc.gov/system/files/ftc_gov/pdf/task-scams-spotlight-2024.pdf)) | Documents the modern "pay to get paid" playbook: unsolicited WhatsApp/text contact, tasks, deposits, crypto. | Consumer guidance, not a model. |

## The gap, measured
We trained a strong classical baseline on EMSCAD (TF-IDF + logistic regression, `pipeline/train_lite.py`) and tested it two ways:

| Test set | F1 | Recall | PR-AUC |
|---|---|---|---|
| EMSCAD held-out (2,607 ads, 128 scams) | 0.778 | 0.836 | 0.897 |
| Modern India set (40 postings in 2026 scam styles, 20 scams) | **0.182** | **0.10** | 0.793 |

On today's Indian scams, the EMSCAD model catches **2 of 20**. Its strongest "scam" features are artefacts of the old dataset: `none provided` (missing company profile), `below link`, `subsea`, `offshore`. These are the shortcuts the literature warns about, and the reason a model trained only on EMSCAD will not protect a student in 2026.

## Design choices taken from the ML literature
| Paper | Finding | How Vetted uses it |
|---|---|---|
| Hsieh et al., *Distilling Step-by-Step!* (ACL Findings 2023, [arXiv 2305.02301](https://arxiv.org/abs/2305.02301)) | Small models trained on **labels plus rationales** beat larger models trained on labels alone, using less data. | Every training target holds the verdict *and* a reason for each flag, so the small Vetted-LM learns why as well as what. |
| Zhou et al., *LIMA: Less Is More for Alignment* (NeurIPS 2023, [arXiv 2305.11206](https://arxiv.org/abs/2305.11206)) | A small set of carefully curated examples can beat a large noisy one. | We filter instead of maximising rows: `pull` drops generated rows whose evidence quotes are not verbatim in the posting, and drops "scams" with no grounded evidence. |
| Geirhos et al., *Shortcut Learning in Deep Neural Networks* (Nature MI 2020, [arXiv 2004.07780](https://arxiv.org/abs/2004.07780)) | Models exploit dataset artefacts and fail out of distribution. | We test across eras. The EMSCAD model leans on artefacts like `none provided`, `subsea` and `offshore`, and drops to 0.10 recall on 2026 scams. India-specific data and hard negatives target that failure directly. |
| Wang et al., *Self-Instruct* (ACL 2023, [arXiv 2212.10560](https://arxiv.org/abs/2212.10560)) | LLM-generated instruction data can teach a model a new task if it is diverse and filtered. | Invent-a-Dataset prompts list scam *types*, channels, languages and lengths to force diversity, and the grounding filter removes bad rows. |
| Jacovi & Goldberg, *Towards Faithfully Interpretable NLP Systems* (ACL 2020, [arXiv 2004.03685](https://arxiv.org/abs/2004.03685)) | A plausible explanation is not necessarily a faithful one, so faithfulness must be checked. | Each quote the model gives is checked against the posting at inference time, and unverified quotes are labelled in the UI. We report the *evidence-grounding rate* as a headline metric. |
| Vidros et al. 2017; Fraud-BERT 2025 | Class imbalance (about 5% fraud) biases models toward "legit". | The training mix is 1 scam : 3 legit, and Lite uses class-balanced weights. |

## Ablation: a hard rule floor
We tried forcing any posting with a money, OTP/ID or mule red flag to at least 60% risk. With the Adaption-trained text model it added false alarms on hard negatives (precision on the independent Adaption test set fell from 0.99 to 0.78; EMSCAD F1 fell from 0.814 to 0.780) and caught no extra scams, so the product uses only the learned fusion. Numbers: `results/lite_metrics_with_invented.json`.

## What Vetted adds
1. **Grounded explanations as the training target.** Vetted-LM is trained to output a verdict *and* the exact quotes that triggered it, plus a one-line reason for each. Every quote is checked against the posting, both when the data is filtered and when the model runs. We report the share of quotes found verbatim as the *grounding rate*.
2. **India 2026 coverage via Invent-a-Dataset.** Synthetic scams and hard-negative real postings: registration and kit fees, task scams, fake MNC offer letters from gmail, railway "direct recruitment", money-mule "payment processing" roles, OTP and Aadhaar harvesting, and real jobs that also use WhatsApp.
3. **A two-stage system.** A screen in the browser (private and instant) and a trained LM for the written verdict.
4. **Cross-era evaluation** on EMSCAD and on modern postings, so in-distribution accuracy can't hide the gap.

## Honest limitations
- The modern India set (`data/challenge/`) and the red-flag rules were written by the same team, so the rules' perfect score on that set is optimistic. Use the Adaption-invented held-out split and EMSCAD for the unbiased numbers.
- EMSCAD explanations are seeded from structural signals and regex flags, then refined by Adaptive Data. They are silver labels, not expert annotations.
- Vetted gives a risk signal, not a verdict on a company. It should never be the only check before someone reports or accuses anyone.
