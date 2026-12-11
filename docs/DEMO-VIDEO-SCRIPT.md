# Vetted: 2-minute demo video script

Record the screen at 1080p (QuickTime → New Screen Recording), speak over it, and upload to YouTube as *Unlisted*. Keep it under 2:30.

| Time | On screen | Say |
|---|---|---|
| 0:00-0:15 | Live site hero: kushagragupta2005.github.io/vetted | "Nine in ten Indian job seekers have seen a fake job offer, and work-from-home job scams are India's top cybercrime category. We're Team Heckers, and this is Vetted: it checks an offer before you apply." |
| 0:15-0:35 | Click **Registration-fee internship** | "Here's a typical forward. Vetted scores it 9X out of 100, likely scam, and highlights exactly why: a registration fee, pay of 3,000 rupees a day for two hours, and a move to WhatsApp. Each flag quotes the posting and explains it in plain English." |
| 0:35-0:55 | Scroll to the **Vetted-LM explanation** card | "This explanation comes from Vetted-LM, the model we trained ourselves with Adaption's AutoScientist. It returns a verdict and evidence quotes, and we check every quote against the text, so it can't invent reasons." |
| 0:55-1:10 | Click **Real job, uses WhatsApp** | "It also has to avoid false alarms. This real warehouse job uses WhatsApp for interview reminders. Vetted sees the official portal, normal pay and a clear process, and rates it low risk." |
| 1:10-1:40 | GitHub repo → `results/adaption_log.jsonl`, then the Adaption dashboard showing the datasets and the AutoScientist run | "How we trained it. A model built on the standard EMSCAD benchmark looks good on old US ads but caught just 2 of 20 modern Indian scams. So we used Adaption three ways: Adaptive Data refined 2,392 EMSCAD examples into grounded explanations, Invent-a-Dataset generated Indian scams and tricky real jobs, and AutoScientist trained Vetted-LM, reaching an 87.4% win rate over the base model. Another of our runs is #1 on Adaption's Career & workplace leaderboard." |
| 1:40-2:05 | Site **Results** section, then the leaderboard screenshot in `docs/` | "On test sets it never saw, the Adaption data took our instant model from catching 2 of 20 modern Indian scams to 19 of 20, and F1 on the India set from 0.857 to 0.974. Our 4B model also ranks #1 on Adaption's Career & workplace leaderboard, ahead of two 70B models." |
| 2:05-2:20 | Site footer, 1930 helpline note | "Vetted gives a risk signal, not a verdict. If money or your ID was requested, call 1930. Code, data and model are open on GitHub and Hugging Face. Thank you." |

