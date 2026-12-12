# Vetted: demo video script (about 2:45)

**Setup**
- Record with Cmd+Shift+5 → "Record Selected Portion" (or QuickTime → New Screen Recording). Under Options, pick your microphone.
- Turn on Do Not Disturb. Close other tabs. Zoom Chrome to 125% (Cmd +) so the text is readable.
- Open these tabs in order before recording:
  1. https://kushagragupta2005.github.io/vetted/
  2. Your Adaption dashboard → dataset `vetted-train-final` → AutoScientist (the page with the 13 vs 87 win-rate chart and the loss curves)
  3. https://adaptionlabs.ai/auto-scientist-leaderboard?domain=career-workplace
- Upload to Google Drive and set sharing to "Anyone with the link". Paste the link into field 9.

Speak slowly. If you stumble, pause and say the sentence again; you can trim it later. Scores on screen may differ by a point or two from the ones written here. Read what the screen shows.

| Time | On screen | Say |
|---|---|---|
| 0:00-0:15 | Site hero | "Nine in ten Indian job seekers have seen a fake job offer, and part-time job scams are India's biggest cybercrime category. We're Team Heckers, and this is Vetted. It doesn't just say 'scam'. It shows you why, traces the scammer, and helps you act." |
| 0:15-0:40 | Click **Registration-fee internship**, scroll slowly through the result | "Here's a typical forward. Vetted scores it close to 100, likely scam, and highlights the exact lines: a registration fee, a move to WhatsApp, and pay that works out to about 78,000 rupees a month for part-time work with no experience. Every flag quotes the posting, so you can check it in seconds." |
| 0:40-1:05 | Mode **Recruiter chat** → click **WhatsApp → Telegram task chat**, show the timeline and the trace | "Most scams today happen in chats, not job posts. Paste a WhatsApp chat and Vetted reads it message by message. It shows the moment it turned: message 6, when they asked for money. It names each stage: the hook, small paid tasks to win trust, moving to Telegram, then pressure. And it pulls out the UPI ID the money was going to." |
| 1:05-1:25 | Click **Fake Amazon offer letter**, show the impersonation flag, then open the reply and report tools | "Here's a fake Amazon offer letter. Vetted checks the domain. amazon-recruitment-hr.in isn't Amazon, and it spots the bank account and IFSC code. It writes a polite reply asking for an official Amazon email and the job ID on amazon.jobs. If you've already paid, it drafts your complaint for cybercrime.gov.in and the 1930 helpline, with every detail filled in." |
| 1:25-1:35 | Click **Real job, uses WhatsApp** | "It also has to avoid false alarms. This real job uses WhatsApp only for interview reminders, and Vetted rates it low risk." |
| 1:35-1:50 | Mode **Many at once** → **Try a sample inbox of 7 postings** → **Check all** (skip Check all if results already appear) | "For placement cells, paste or upload many postings at once. Vetted ranks them by risk and catches the same UPI ID and phone number behind different 'companies'. That's one scammer posting many fake jobs." |
| 1:50-2:25 | Adaption dashboard: dataset page, then the AutoScientist win-rate chart and loss curves | "How we built it with Adaption. Models trained on the standard EMSCAD dataset caught only 2 of 20 modern Indian scams. So we used Adaptive Data to refine 2,392 EMSCAD examples into grounded explanations, and Invent-a-Dataset to generate Indian scams and tricky real jobs. We dropped every row that failed our quality checks. AutoScientist then fine-tuned Qwen3-4B into Vetted-LM. It beats the base model 87% of the time, and our longest run reached 93.3%." |
| 2:25-2:40 | Leaderboard tab, Career & workplace | "Our 4B model is number 1 on Adaption's Career & workplace leaderboard, ahead of two 70-billion-parameter models. And the Adaption data took our instant in-browser model from catching 2 of 20 Indian scams to 19 of 20." |
| 2:40-2:50 | Back to the site, 1930 note | "Vetted runs in your browser, so your messages stay private. Code, data and model are open on GitHub and Hugging Face. If someone asks you for money for a job, stop, and call 1930. Thank you." |
