/* Vetted safety kit: everything after the verdict.
   - Trace: pulls the scammer's money trail and identity out of the text (UPI IDs, bank accounts, phones,
     emails, links, Telegram handles, amounts, crypto wallets, APKs and remote-access apps).
   - Impersonation: checks whether a big-brand offer really comes from that brand's domain.
   - Pay check: turns "Rs 1,500 per day for 2 hours" into a monthly figure and compares it with reality.
   - Conversation mode: reads a WhatsApp / Telegram chat message by message and finds where it turned.
   - Verify: a checklist and a ready-to-send reply that asks the recruiter to prove they are real.
   - Report: a complaint draft for cybercrime.gov.in / 1930, an evidence file, and a warning for friends.
   - Bulk: placement cells paste or upload many postings, get a ranked table and repeat-offender contacts.
   Everything runs in the browser; nothing is uploaded. */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const uniq = (xs) => [...new Map(xs.map((x) => [x.toLowerCase(), x])).values()];
  const SITE = "https://kushagragupta2005.github.io/vetted/";

  // ---------------------------------------------------------------- Trace: identifiers and money trail
  const UPI_HANDLES = "okaxis|oksbi|okhdfcbank|okicici|okbizaxis|ybl|ibl|axl|paytm|pthdfc|ptsbi|ptyes|ptaxis|upi|apl|yapl|fbl|axisbank|icici|hdfcbank|sbi|kotak|indus|federal|idfcbank|rbl|jio|airtel|freecharge|waicici|wahdfcbank|waaxis|wasbi|abfspay|naviaxis|superyes|ikwik|timecosmos|yesbank|barodampay|unionbank|cnrb|pnb|boi|aubank|dbs|hsbc|sc|citi";
  const FREE_MAIL = /^(gmail|googlemail|yahoo|ymail|outlook|hotmail|live|rediffmail|rediff|protonmail|proton|aol|zoho|gmx|icloud|mail|yandex)\./i;
  const SHORTENERS = /^(bit\.ly|tinyurl\.com|rb\.gy|cutt\.ly|shorturl\.at|is\.gd|t\.ly|tiny\.cc|ow\.ly|rebrand\.ly|goo\.gl|s\.id|shorturl\.gg)$/i;
  const CHAT_LINKS = /^(t\.me|telegram\.me|wa\.me|chat\.whatsapp\.com|api\.whatsapp\.com|discord\.gg)$/i;
  const FORM_HOSTS = /^(forms\.gle|docs\.google\.com|form\.jotform\.com|forms\.office\.com)$/i;
  const RISKY_TLDS = /\.(xyz|top|site|online|live|shop|club|work|click|buzz|icu|rest|fun|vip|cc|tk|ml|ga|cf|gq)$/i;
  const TLDS = "com|in|co\\.in|org|net|io|xyz|top|site|online|info|live|shop|club|app|work|jobs|careers|co|me|gl|ly|gy|at|gd|cc|vip|icu|biz|tech|ai";

  const RE = {
    email: /\b[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\b/gi,
    upi: new RegExp(`\\b[a-z0-9._-]{2,64}@(?:${UPI_HANDLES})\\b(?!\\.)`, "gi"),
    url: new RegExp(`\\b(?:https?:\\/\\/[^\\s<>()"']+|www\\.[^\\s<>()"']+|t\\.me\\/[^\\s<>()"']+|(?:[a-z0-9-]{2,}\\.)+(?:${TLDS})(?![a-z0-9-])(?:\\/[^\\s<>()"']*)?)`, "gi"),
    phone: /(?:\+?91[\s-]?)?(?<!\d)[6-9]\d{4}[\s-]?\d{5}(?!\d)/g,
    handle: /(?:^|[\s(])(@[a-z][a-z0-9_]{4,31})\b/gi,
    ifsc: /\b[A-Z]{4}0[A-Z0-9]{6}\b/g,
    account: /\b(?:a\/c|acct|account|bank account)(?:\s*(?:no\.?|number|#))?\s*[:\-]?\s*(\d[\d ]{8,20}\d)\b/gi,
    amount: /(?:₹|\brs\.?|\binr)\s?(\d[\d,]*(?:\.\d+)?)\s?(k|lakh|lac|l\b)?/gi,
    crypto: /\b(?:T[1-9A-HJ-NP-Za-km-z]{33}|0x[a-fA-F0-9]{40}|bc1[a-z0-9]{25,59})\b/g,
    cryptoWord: /\b(usdt|crypto(?:currency)?|bitcoin|btc|binance|trc-?20)\b/i,
    apk: /\b[\w-]+\.apk\b|download (?:our|the) app from (?:this|the) link/i,
    remote: /\b(anydesk|teamviewer|quick ?support|rustdesk|airdroid|screen ?share)\b/i,
    cin: /\b[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}\b/,
    gstin: /\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/,
  };

  // Brands most often impersonated in Indian job scams, with domains they really hire from.
  const BRANDS = [
    ["TCS", /\b(tcs|tata consultancy)\b/i, ["tcs.com"], "tcs"],
    ["Infosys", /\binfosys\b/i, ["infosys.com"], "infosys"],
    ["Wipro", /\bwipro\b/i, ["wipro.com"], "wipro"],
    ["HCLTech", /\bhcl(tech)?\b/i, ["hcltech.com", "hcl.com"], "hcl"],
    ["Tech Mahindra", /\btech ?mahindra\b/i, ["techmahindra.com"], "techmahindra"],
    ["Accenture", /\baccenture\b/i, ["accenture.com"], "accenture"],
    ["Cognizant", /\bcognizant\b/i, ["cognizant.com"], "cognizant"],
    ["Capgemini", /\bcapgemini\b/i, ["capgemini.com"], "capgemini"],
    ["Deloitte", /\bdeloitte\b/i, ["deloitte.com"], "deloitte"],
    ["IBM", /\bibm\b/i, ["ibm.com"], "ibm"],
    ["Amazon", /\bamazon\b/i, ["amazon.com", "amazon.jobs", "amazon.in"], "amazon", "amazon.jobs"],
    ["Flipkart", /\bflipkart\b/i, ["flipkart.com", "flipkartcareers.com"], "flipkart"],
    ["Google", /\bgoogle\b/i, ["google.com"], "google"],
    ["Microsoft", /\bmicrosoft\b/i, ["microsoft.com"], "microsoft"],
    ["Meesho", /\bmeesho\b/i, ["meesho.com"], "meesho"],
    ["Myntra", /\bmyntra\b/i, ["myntra.com"], "myntra"],
    ["Zomato", /\bzomato\b/i, ["zomato.com"], "zomato"],
    ["Swiggy", /\bswiggy\b/i, ["swiggy.in", "swiggy.com"], "swiggy"],
    ["Paytm", /\bpaytm\b/i, ["paytm.com"], "paytm"],
    ["Reliance", /\breliance\b/i, ["ril.com", "relianceretail.com", "jio.com"], "reliance"],
    ["Airtel", /\bairtel\b/i, ["airtel.com", "airtel.in"], "airtel"],
    ["HDFC Bank", /\bhdfc\b/i, ["hdfcbank.com"], "hdfc"],
    ["ICICI Bank", /\bicici\b/i, ["icicibank.com"], "icici"],
  ];
  const deleet = (s) => s.toLowerCase().replace(/0/g, "o").replace(/1/g, "l").replace(/3/g, "e").replace(/5/g, "s").replace(/rn/g, "m").replace(/vv/g, "w");
  const hostOf = (u) => { try { return new URL(/^https?:/i.test(u) ? u : "http://" + u).hostname.replace(/^www\./, "").toLowerCase(); } catch (e) { return ""; } };
  const isOfficial = (host, domains) => domains.some((d) => host === d || host.endsWith("." + d));

  function blank(text, re) { return text.replace(re, (m) => " ".repeat(m.length)); }

  function extract(text) {
    const out = { upi: [], email: [], phone: [], url: [], handle: [], ifsc: [], account: [], crypto: [], amounts: [], apk: false, remote: null, cin: null, gstin: null, brands: [], issues: [] };
    out.upi = uniq(text.match(RE.upi) || []);
    let rest = blank(text, RE.upi);
    out.email = uniq(rest.match(RE.email) || []);
    rest = blank(rest, RE.email);
    out.url = uniq((rest.match(RE.url) || []).map((u) => u.replace(/[.,;:!?]+$/, ""))).filter((u) => !/^\d/.test(u));
    rest = blank(rest, RE.url);
    out.phone = uniq((rest.match(RE.phone) || []).map((p) => p.replace(/[\s-]/g, "").replace(/^\+?91(?=\d{10}$)/, "")));
    let m; RE.handle.lastIndex = 0;
    while ((m = RE.handle.exec(rest)) !== null) out.handle.push(m[1]);
    out.handle = uniq(out.handle);
    out.ifsc = uniq(text.match(RE.ifsc) || []);
    RE.account.lastIndex = 0;
    while ((m = RE.account.exec(text)) !== null) out.account.push(m[1].replace(/\s/g, ""));
    out.account = uniq(out.account);
    out.crypto = uniq(text.match(RE.crypto) || []);
    if (!out.crypto.length && RE.cryptoWord.test(text)) out.crypto = [text.match(RE.cryptoWord)[0].toUpperCase() + " mentioned"];
    RE.amount.lastIndex = 0;
    while ((m = RE.amount.exec(text)) !== null) {
      let v = parseFloat(m[1].replace(/,/g, "")); const unit = (m[2] || "").toLowerCase();
      if (unit === "k") v *= 1e3; else if (unit) v *= 1e5;
      if (v >= 10) out.amounts.push({ raw: m[0].trim(), value: v, index: m.index });
    }
    out.apk = RE.apk.test(text);
    const rm = text.match(RE.remote); out.remote = rm ? rm[0] : null;
    const cin = text.match(RE.cin); out.cin = cin ? cin[0] : null;
    const gst = text.match(RE.gstin); out.gstin = gst ? gst[0] : null;

    // Impersonation: which brands does the text claim, and do the contact domains belong to them?
    const hosts = [...out.email.map((e) => e.split("@")[1].toLowerCase()), ...out.url.map(hostOf)].filter(Boolean);
    const claimText = text.replace(/\b(google (maps|pay|forms?|reviews?|play|meet|drive|docs)|amazon (pay|products?|reviews?|prime)|paytm (wallet|upi)|flipkart (products?|reviews?)|youtube)\b/gi, " ");
    BRANDS.forEach(([name, re, domains, token, careers]) => {
      const claimed = re.test(claimText);
      const lookalikes = hosts.filter((h) => deleet(h).includes(token) && !isOfficial(h, domains));
      if (!claimed && !lookalikes.length) return;
      const official = hosts.filter((h) => isOfficial(h, domains));
      const freeMail = out.email.filter((e) => FREE_MAIL.test(e.split("@")[1]));
      out.brands.push({ name, domains, careers: careers || domains[0], official, lookalikes: uniq(lookalikes), freeMail });
      lookalikes.forEach((h) => out.issues.push({ sev: 3, text: `<strong>${esc(h)}</strong> looks like ${esc(name)} but is not one of its domains (${domains.map(esc).join(", ")}).` }));
      if (claimed && freeMail.length) out.issues.push({ sev: 3, text: `Claims to be <strong>${esc(name)}</strong> but writes from a free mailbox (${freeMail.map(esc).join(", ")}). ${esc(name)} recruiters use ${esc(domains[0])}.` });
      else if (claimed && hosts.length && !official.length && !lookalikes.length) out.issues.push({ sev: 2, text: `Mentions <strong>${esc(name)}</strong>, but none of the contacts or links are on ${esc(name)}'s domains (${domains.map(esc).join(", ")}).` });
    });
    out.email.forEach((e) => { const d = e.split("@")[1].toLowerCase(); if (RISKY_TLDS.test(d)) out.issues.push({ sev: 2, text: `The email domain <strong>${esc(d)}</strong> uses a cheap throwaway ending that real employers rarely use.` }); });
    out.url.forEach((u) => {
      const h = hostOf(u);
      if (SHORTENERS.test(h)) out.issues.push({ sev: 2, text: `<strong>${esc(u)}</strong> is a short link that hides where it really goes.` });
      else if (CHAT_LINKS.test(h)) out.issues.push({ sev: 2, text: `<strong>${esc(u)}</strong> pulls you into a private chat or group, outside any job portal.` });
      else if (FORM_HOSTS.test(h)) out.issues.push({ sev: 1, text: `<strong>${esc(u)}</strong> is a free form. Real companies collect applications on their own careers portal.` });
      else if (RISKY_TLDS.test(h)) out.issues.push({ sev: 2, text: `<strong>${esc(h)}</strong> uses a cheap throwaway domain ending.` });
    });
    if (out.upi.length) out.issues.push({ sev: 3, text: `Gives a personal UPI ID (${out.upi.map(esc).join(", ")}). Companies never collect money from candidates over UPI.` });
    if (out.account.length || out.ifsc.length) out.issues.push({ sev: 3, text: `Gives bank account details for you to send money to.` });
    if (out.crypto.length) out.issues.push({ sev: 3, text: `Mentions crypto (${out.crypto.map(esc).join(", ")}). Task and investment scams move money through USDT.` });
    if (out.apk) out.issues.push({ sev: 3, text: `Asks you to install an app from a link (APK). These can read your SMS and OTPs.` });
    if (out.remote) out.issues.push({ sev: 3, text: `Mentions <strong>${esc(out.remote)}</strong>. Remote-access apps let a stranger control your phone and bank apps.` });
    out.issues.sort((a, b) => b.sev - a.sev);
    out.pay = payCheck(text);
    return out;
  }

  // ---------------------------------------------------------------- Pay check
  function payCheck(text) {
    const t = text.toLowerCase().replace(/,/g, "");
    const re = /(?:₹|\brs\.?|\binr)\s?(\d+(?:\.\d+)?)(?:\s*(?:-|to)\s*(?:₹|rs\.?|inr)?\s?(\d+(?:\.\d+)?))?\s*(?:\/-)?\s*(?:per|a|\/|every|each|daily)?\s*(day|daily|hour|hr|week|month|task|order|review|like)/g;
    let m, best = null;
    while ((m = re.exec(t)) !== null) {
      const v = parseFloat(m[2] || m[1]); const unit = m[3];
      const factor = { day: 26, daily: 26, hour: 4 * 26, hr: 4 * 26, week: 4.3, month: 1 }[unit];
      if (!factor) continue;
      const monthly = v * factor;
      if (!best || monthly > best.monthly) best = { monthly, quote: m[0].trim(), unit };
    }
    if (!best) return null;
    const hm = t.match(/(\d+)\s*(?:-|to)?\s*(\d+)?\s*(?:hours?|hrs?)\s*(?:a |per |daily|every|\/)?\s*(?:day)?/);
    const hours = hm ? parseFloat(hm[2] || hm[1]) : null;
    const partTime = (hours && hours <= 4) || /part[- ]?time|from home|wfh|spare time|ghar baithe/.test(t);
    const noExp = /no (prior )?experience|fresher|students?|any qualification|10th|12th pass/.test(t);
    const fmt = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
    let verdict = null;
    if (partTime && best.monthly >= 40000) verdict = `That is about <strong>${fmt(best.monthly)} a month</strong> for part-time work${noExp ? " with no experience" : ""}. A typical paid internship in India pays ₹10,000–25,000 a month for full-time work.`;
    else if (noExp && best.monthly >= 60000) verdict = `That is about <strong>${fmt(best.monthly)} a month</strong> for a role that needs no experience, far above typical entry-level pay.`;
    return { ...best, hours, monthlyText: fmt(best.monthly), verdict };
  }

  // ---------------------------------------------------------------- Conversation mode
  const LINE = /^\s*(?:\[?\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4},?\s+\d{1,2}[:.]\d{2}(?:[:.]\d{2})?\s*(?:[ap]\.?m\.?)?\]?\s*(?:-\s*)?)?([^:\n]{1,40}?):\s+(.*)$/i;
  function parseChat(text) {
    const msgs = [];
    text.split(/\r?\n/).forEach((raw) => {
      const line = raw.trim(); if (!line) return;
      const m = line.match(LINE);
      if (m && !/^https?$/i.test(m[1])) msgs.push({ who: m[1].trim(), text: m[2] });
      else if (msgs.length && !/^\[?\d/.test(line)) msgs[msgs.length - 1].text += " " + line;
      else msgs.push({ who: "", text: line });
    });
    return msgs;
  }
  const STAGES = [
    ["hook", "The hook", (a) => a.flags.some((f) => ["unrealistic_pay", "instant_hire", "vague_role"].includes(f.id))],
    ["task", "Small paid tasks to win trust", (a) => a.flags.some((f) => f.id === "pay_to_earn_tasks")],
    ["move", "Moves off-platform", (a, x) => a.flags.some((f) => f.id === "off_platform_contact") || x.url.some((u) => CHAT_LINKS.test(hostOf(u))) || x.handle.length],
    ["data", "Asks for your details", (a) => a.flags.some((f) => f.id === "sensitive_data_early")],
    ["ask", "Asks for money", (a, x) => a.flags.some((f) => ["upfront_payment", "money_handling"].includes(f.id)) || x.upi.length || x.account.length || x.crypto.length || /\b(pay|send|transfer|deposit)\b[^.]{0,30}(₹|\brs\.?|\binr)\s?\d/i.test(a.text || "")],
    ["press", "Pressure", (a) => a.flags.some((f) => f.id === "urgency_pressure")],
  ];
  function timeline(text) {
    const V = window.__vetted; const msgs = parseChat(text);
    if (msgs.length < 3) return null;
    const people = uniq(msgs.map((m) => m.who).filter(Boolean));
    const seen = new Set(); let turn = null;
    const rows = msgs.map((m, i) => {
      const a = { ...V.assess(m.text), text: m.text }, x = extract(m.text);
      const stages = STAGES.filter(([id, , test]) => test(a, x)).map(([id, label]) => ({ id, label, first: !seen.has(id) }));
      stages.forEach((s) => seen.add(s.id));
      if (!turn && stages.some((s) => s.id === "ask" || s.id === "data")) turn = i;
      return { ...m, i, risk: a.risk, stages };
    });
    return { rows, turn, people, stagesSeen: STAGES.filter(([id]) => seen.has(id)).map(([, label]) => label) };
  }
  function timelineHtml(t) {
    if (!t) return "";
    const head = t.turn !== null
      ? `<p class="tl-head">The conversation turned at <strong>message ${t.turn + 1} of ${t.rows.length}</strong>${t.rows[t.turn].who ? ` (${esc(t.rows[t.turn].who)})` : ""}. Everything before it was there to win your trust.</p>`
      : `<p class="tl-head">${t.rows.length} messages read. No message asked for money or personal documents.</p>`;
    return `<h3 class="sec">Conversation timeline</h3>${head}
      <ol class="timeline">${t.rows.map((r) => `<li class="${r.risk >= 0.7 ? "bad" : r.risk >= 0.4 ? "warn" : "good"}${r.i === t.turn ? " turn" : ""}">
        <span class="tl-dot"></span><div><p class="tl-meta">${r.who ? esc(r.who) + " · " : ""}message ${r.i + 1} · risk ${Math.round(r.risk * 100)}</p>
        <p class="tl-text">${esc(r.text.length > 220 ? r.text.slice(0, 220) + "…" : r.text)}</p>
        ${r.stages.filter((s) => s.first).map((s) => `<span class="stage ${s.id}">${esc(s.label)}</span>`).join(" ")}</div></li>`).join("")}</ol>
      ${t.stagesSeen.length >= 3 ? `<p class="mini">This follows the usual job-scam script: ${t.stagesSeen.map(esc).join(" → ")}.</p>` : ""}`;
  }

  // ---------------------------------------------------------------- Verify kit and safe reply
  function verifyKit(a, x, mode) {
    const has = (id) => a.flags.some((f) => f.id === id);
    const steps = [];
    x.brands.forEach((b) => steps.push(`Open <strong>${esc(b.careers)}</strong> yourself (type it, don't click a link) and search its careers page for this exact role. If it isn't listed there, ${esc(b.name)} isn't hiring for it.`));
    if (!x.brands.length) steps.push(`Search the company name with the words <em>scam</em>, <em>fraud</em> and <em>reviews</em>, and check it has a real website and a LinkedIn page with employees.`);
    if (x.cin) steps.push(`The text gives a company registration number (CIN <code>${esc(x.cin)}</code>). Look it up on the Ministry of Corporate Affairs site (mca.gov.in) and check the name and address match.`);
    else if (mode === "letter") steps.push(`Real Indian offer letters usually carry the company's registered name, address and CIN. This one shows no CIN, so check the company on mca.gov.in by name.`);
    if (x.email.length) steps.push(`Reply to the company's official HR address from its website, not the address in this message, and ask whether ${esc(x.email[0])} works there.`);
    if (x.phone.length) steps.push(`Search the number ${esc(x.phone[0])} online and on caller-ID apps. Scam numbers are often already reported.`);
    if (x.upi.length) steps.push(`Don't pay to test it. The name a UPI app shows for ${esc(x.upi[0])} is a person, not a company, which tells you enough.`);
    if (has("instant_hire")) steps.push(`Ask for a scheduled interview on a video call, with an invite from a company email address.`);
    if (has("pay_to_earn_tasks")) steps.push(`Task jobs pay small amounts first, then ask for a "prepaid task" deposit that never comes back. Leave the group before that step.`);
    steps.push(`Never share OTPs, your UPI PIN, or Aadhaar/PAN photos before a signed offer through an official portal.`);

    const role = (a.roleGuess || "this role");
    const lines = ["Hello,", "", `Thank you for reaching out about ${role}. Before I go further, could you help me with a few details?`, ""];
    let n = 1;
    if (x.brands.length) lines.push(`${n++}. Please send the offer from your official @${x.brands[0].domains[0]} email address and share the job ID listed on ${x.brands[0].careers}.`);
    else if (has("free_email_recruiter") || x.email.some((e) => FREE_MAIL.test(e.split("@")[1]))) lines.push(`${n++}. Please write to me from your official company email address and share the company website.`);
    else lines.push(`${n++}. Please share the company's website and the careers page where this role is listed.`);
    if (has("upfront_payment") || x.upi.length || x.account.length) lines.push(`${n++}. Please confirm in writing that no payment of any kind (registration, training, documents, deposit) is required at any stage. I understand genuine employers don't charge candidates.`);
    if (has("instant_hire")) lines.push(`${n++}. I'd like to schedule a formal interview before accepting any offer.`);
    if (has("sensitive_data_early")) lines.push(`${n++}. I will share identity and bank documents only through the company's onboarding portal after receiving a signed offer.`);
    if (has("off_platform_contact") || has("pay_to_earn_tasks")) lines.push(`${n++}. I'd prefer to continue over official email rather than WhatsApp or Telegram groups.`);
    lines.push(`${n++}. Could you share the name and designation of the hiring manager I would report to?`, "", "Thank you,");
    return { steps, reply: lines.join("\n") };
  }

  // ---------------------------------------------------------------- Report kit
  function reportText(text, a, x, mode) {
    const today = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
    const list = (label, xs) => (xs.length ? `- ${label}: ${xs.join(", ")}\n` : "");
    const asks = a.flags.map((f) => f.label.toLowerCase());
    return `Complaint: online job / internship fraud attempt
Date noticed: ${today}
Where I saw it: [portal / WhatsApp / Telegram / email: fill in]
Kind of message: ${mode === "chat" ? "recruiter conversation" : mode === "letter" ? "offer letter / email" : "job posting"}

What happened:
I received a job/internship offer that shows signs of fraud: ${asks.join("; ") || "see the evidence below"}.
${x.amounts.length ? `Amounts mentioned: ${uniq(x.amounts.map((m) => m.raw)).join(", ")}.\n` : ""}Money lost: [₹0, or the amount, date and UPI/bank transaction ID]

Identifiers used by the sender:
${list("UPI IDs", x.upi)}${list("Bank accounts", x.account)}${list("IFSC codes", x.ifsc)}${list("Phone numbers", x.phone)}${list("Email addresses", x.email)}${list("Links", x.url)}${list("Telegram / social handles", x.handle)}${list("Crypto", x.crypto)}${x.brands.length ? `- Company claimed: ${x.brands.map((b) => b.name).join(", ")}\n` : ""}
Full text of the message (evidence):
"""
${text}
"""

Screenshots attached: [yes / no]
Checked with Vetted (${SITE}): risk ${Math.round(a.risk * 100)}/100.`;
  }
  function warnText(a, x) {
    const what = a.flags[0] ? a.flags[0].label.toLowerCase() : "suspicious signs";
    const ids = [...x.upi, ...x.phone.slice(0, 1), ...x.handle.slice(0, 1), ...x.email.slice(0, 1)].slice(0, 3);
    return `⚠️ Job scam alert. A "job offer" going around ${what}${ids.length ? ` (contact: ${ids.join(", ")})` : ""}. Real employers never charge fees or ask for OTPs. Don't pay or share documents. Check any offer free at ${SITE}`;
  }

  // ---------------------------------------------------------------- Render everything after the verdict
  function traceHtml(x) {
    const rows = [["UPI IDs", x.upi], ["Bank accounts", x.account], ["IFSC", x.ifsc], ["Crypto", x.crypto], ["Phone numbers", x.phone], ["Emails", x.email], ["Links", x.url], ["Handles", x.handle], ["Amounts", uniq(x.amounts.map((m) => m.raw))]].filter(([, v]) => v.length);
    if (!rows.length && !x.issues.length) return `<h3 class="sec">Money and identity trail</h3><p class="mini">No payment IDs, phone numbers, emails or links found in the text.</p>`;
    return `<h3 class="sec">Money and identity trail</h3>
      ${x.issues.length ? `<ul class="issues">${x.issues.map((i) => `<li class="sev${i.sev}">${i.text}</li>`).join("")}</ul>` : ""}
      ${rows.length ? `<table class="trace"><tbody>${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v.map((s) => `<code>${esc(s)}</code>`).join(" ")}</td></tr>`).join("")}</tbody></table>` : ""}`;
  }
  function payHtml(p) {
    if (!p || !p.verdict) return "";
    return `<h3 class="sec">Pay reality check</h3><div class="paycheck"><p>“${esc(p.quote)}”${p.hours ? ` for ${p.hours} hours a day` : ""}</p><p>${p.verdict}</p></div>`;
  }

  let MODE = "post";
  function augment(text, a) {
    const box = $("#result"); if (!box) return;
    const body = MODE === "chat" ? text.replace(/\nContact: .*$/, "") : text;
    const x = extract(text);
    const t = MODE === "chat" ? timeline(body) : null;
    // Hard evidence the classifier can miss (a personal UPI ID, a lookalike domain, an APK) lifts the verdict.
    const hard = x.issues.filter((i) => i.sev === 3).length;
    if (hard && a.risk < 0.7) {
      const v = box.querySelector(".verdict");
      if (v) v.insertAdjacentHTML("afterend", `<p class="upgrade">The text model scored this ${Math.round(a.risk * 100)}/100, but the trail below holds ${hard} hard warning sign${hard > 1 ? "s" : ""}. Treat it as a likely scam.</p>`);
    }
    const anchor = box.querySelector("h3.sec");
    const kit = verifyKit(a, x, MODE);
    const risky = a.verdict !== "looks_legit" || hard > 0;
    anchor.insertAdjacentHTML("beforebegin", timelineHtml(t) + traceHtml(x) + payHtml(x.pay));
    box.insertAdjacentHTML("beforeend", `
      <h3 class="sec">Verify before you reply</h3>
      <ol class="verify">${kit.steps.map((s) => `<li>${s}</li>`).join("")}</ol>
      <details class="tool" ${risky ? "open" : ""}><summary>A safe reply that makes them prove it</summary>
        <p class="mini">Real recruiters answer these easily. Scammers go quiet or push harder. It asks for proof and gives away nothing about you.</p>
        <textarea class="out" rows="11" readonly>${esc(kit.reply)}</textarea>
        <button class="btn small" data-copy>Copy reply</button></details>
      ${risky ? `<details class="tool"><summary>Report it: complaint draft for cybercrime.gov.in / 1930</summary>
        <label class="paid"><input type="checkbox" id="paid"> I have already paid money or shared an OTP</label>
        <div id="golden" class="golden" hidden><strong>Act within the hour.</strong><ol>
          <li>Call <a href="tel:1930">1930</a> now. Reporting fast gives the best chance of freezing the money before it moves.</li>
          <li>Call your bank's helpline to block the card/UPI and dispute the transaction.</li>
          <li>Don't pay any "refund", "release" or "tax" fee. That is the second half of the same scam.</li>
          <li>If you shared an OTP or installed an app, uninstall it and change your banking and email passwords.</li></ol></div>
        <textarea class="out" rows="12" readonly>${esc(reportText(body, a, x, MODE))}</textarea>
        <div class="row"><button class="btn small" data-copy>Copy complaint</button><button class="btn small" data-dl>Download evidence file</button>
        <a class="btn small" href="https://cybercrime.gov.in" target="_blank" rel="noopener">Open cybercrime.gov.in</a></div></details>
      <details class="tool"><summary>Warn your friends and college group</summary>
        <textarea class="out" rows="4" readonly>${esc(warnText(a, x))}</textarea>
        <button class="btn small" data-copy>Copy warning</button></details>` : ""}`);
    box.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", () => {
      b.dataset.label = b.dataset.label || b.textContent;
      const ta = b.closest("details").querySelector("textarea.out");
      navigator.clipboard.writeText(ta.value).then(() => { b.textContent = "Copied"; setTimeout(() => (b.textContent = b.dataset.label || "Copy"), 1500); }, () => { ta.select(); });
    }));
    const dl = box.querySelector("[data-dl]");
    if (dl) dl.addEventListener("click", () => download(`vetted-evidence-${new Date().toISOString().slice(0, 10)}.txt`, dl.closest("details").querySelector("textarea.out").value, "text/plain"));
    const paid = $("#paid");
    if (paid) paid.addEventListener("change", () => { $("#golden").hidden = !paid.checked; });
  }

  function download(name, body, type) {
    const url = URL.createObjectURL(new Blob([body], { type }));
    const link = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ---------------------------------------------------------------- Bulk mode for placement cells
  function splitPostings(raw, filename) {
    raw = raw.replace(/^﻿/, "");
    if (/\.csv$/i.test(filename || "") || /^[^\n]*,[^\n]*\n/.test(raw) && /(description|posting|text|message|title)/i.test(raw.split("\n")[0])) {
      const rows = parseCSV(raw); const head = rows.shift().map((h) => h.toLowerCase().trim());
      const cols = ["title", "company", "company_profile", "description", "requirements", "benefits", "posting", "text", "message"].map((c) => head.indexOf(c)).filter((i) => i >= 0);
      const use = cols.length ? cols : [head.length - 1];
      return rows.map((r) => use.map((i) => r[i] || "").join("\n").trim()).filter(Boolean);
    }
    const parts = raw.split(/\n\s*-{3,}\s*\n|\n\s*\n\s*\n/).map((s) => s.trim()).filter((s) => s.length > 20);
    return parts.length ? parts : [raw.trim()];
  }
  function parseCSV(s) {
    const rows = []; let row = [], f = "", q = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ",") { row.push(f); f = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
      else f += c;
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    return rows.filter((r) => r.some((x) => x.trim()));
  }
  let BULK = [];
  function runBulk(raw, filename) {
    const V = window.__vetted;
    const posts = splitPostings(raw, filename).slice(0, 2000);
    BULK = posts.map((p, i) => {
      const a = V.assess(p), x = extract(p);
      const hard = x.issues.filter((s) => s.sev === 3).length;
      const risk = hard && a.risk < 0.7 ? Math.max(a.risk, 0.7) : a.risk;
      const ids = [...x.upi, ...x.phone, ...x.email.filter((e) => FREE_MAIL.test(e.split("@")[1])), ...x.handle, ...x.url.filter((u) => CHAT_LINKS.test(hostOf(u)) || SHORTENERS.test(hostOf(u)))];
      return { i: i + 1, text: p, risk, verdict: risk >= 0.7 ? "Likely scam" : risk >= 0.4 ? "Suspicious" : "Looks legit", top: (a.flags[0] && a.flags[0].label) || (x.issues[0] && x.issues[0].text.replace(/<[^>]+>/g, "")) || "", ids };
    });
    const byId = new Map();
    BULK.forEach((r) => r.ids.forEach((id) => { const k = id.toLowerCase(); if (!byId.has(k)) byId.set(k, { id, rows: new Set() }); byId.get(k).rows.add(r.i); }));
    const repeat = [...byId.values()].filter((v) => v.rows.size > 1).sort((a, b) => b.rows.size - a.rows.size);
    const counts = { s: BULK.filter((r) => r.risk >= 0.7).length, w: BULK.filter((r) => r.risk >= 0.4 && r.risk < 0.7).length };
    const sorted = [...BULK].sort((a, b) => b.risk - a.risk);
    $("#bulk-out").innerHTML = `
      <div class="bulk-sum"><div><span class="num">${BULK.length}</span><span class="of">checked</span></div><div class="bad"><span class="num">${counts.s}</span><span class="of">likely scams</span></div><div class="warn"><span class="num">${counts.w}</span><span class="of">suspicious</span></div><div class="good"><span class="num">${BULK.length - counts.s - counts.w}</span><span class="of">look legit</span></div></div>
      ${repeat.length ? `<h3 class="sec">Same contact across postings</h3><ul class="issues">${repeat.slice(0, 8).map((r) => `<li class="sev3"><code>${esc(r.id)}</code> appears in postings ${[...r.rows].map((n) => "#" + n).join(", ")}. One operator is likely behind all of them.</li>`).join("")}</ul>` : ""}
      <table class="bulk"><thead><tr><th>#</th><th>Risk</th><th>Verdict</th><th>Posting</th><th>Main reason</th></tr></thead><tbody>
      ${sorted.slice(0, 300).map((r) => `<tr class="${r.risk >= 0.7 ? "bad" : r.risk >= 0.4 ? "warn" : "good"}"><td>${r.i}</td><td><strong>${Math.round(r.risk * 100)}</strong></td><td>${r.verdict}</td><td>${esc(r.text.slice(0, 110))}${r.text.length > 110 ? "…" : ""}</td><td class="mini">${esc(r.top)}</td></tr>`).join("")}</tbody></table>
      ${sorted.length > 300 ? `<p class="mini">Showing the 300 riskiest of ${sorted.length}. The download has all of them.</p>` : ""}
      <div class="row"><button class="btn small" id="bulk-dl">Download results (CSV)</button></div>`;
    $("#bulk-dl").addEventListener("click", () => {
      const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
      const csv = ["row,risk,verdict,main_reason,contacts,posting", ...BULK.map((r) => [r.i, Math.round(r.risk * 100), r.verdict, q(r.top), q(r.ids.join(" ")), q(r.text)].join(","))].join("\n");
      download("vetted-bulk-results.csv", csv, "text/csv");
    });
  }

  const BULK_SAMPLE = [
    "Data Analyst Intern, Pune. 6-month internship with our analytics team. Work with SQL, Excel and Python on sales data. Selection: online test and one interview. Stipend Rs 20,000 per month. Apply on our careers page; we never charge any fee.",
    "URGENT!! Work from home typing job. Earn Rs 2000 per day, 2 hours daily. No experience. Pay Rs 350 registration fee to UPI jobs.helpdesk@ybl and WhatsApp 98765 43210 for your ID.",
    "Amazon Work From Home Customer Support. Selected candidates get laptop. Training kit fee Rs 1,999 refundable. Contact HR at amazon.hiring.desk@gmail.com or WhatsApp 98765 43210.",
    "Graduate Engineer Trainee, Chennai plant. B.E. Mechanical 2026 batch. Aptitude test, technical interview and HR round on campus. CTC 4.2 LPA. Apply via the placement cell portal.",
    "Part-time job: like YouTube videos and earn Rs 50 per like. Daily payout. Join t.me/likeandearn_official and message @tasks_manager_hr. Prepaid tasks pay 30% more.",
    "Telecaller (Hindi/English), Noida office. Outbound calls for a broadband company. Salary Rs 15,000 + incentives, PF and ESI. Walk-in interview Mon–Fri 10am–4pm with resume.",
    "Congratulations, you are shortlisted for TCS Digital without interview. Send Aadhaar, PAN and bank details and pay Rs 2,500 verification charges to jobs.helpdesk@ybl within 24 hours to get your offer letter.",
  ].join("\n---\n");

  // ---------------------------------------------------------------- Modes and samples
  const MODES = {
    post: { label: "The posting or message", ph: "Paste the full job description or recruiter message here…", btn: "Check this posting" },
    chat: { label: "The recruiter conversation", ph: "Paste a WhatsApp or Telegram chat here, one message per line, like:\nHR Priya: Hi, you are shortlisted…\nMe: Thank you!", btn: "Check this conversation" },
    letter: { label: "The offer letter or email", ph: "Paste the offer letter or email text here, including the sender address and signature…", btn: "Check this offer" },
  };
  const NEW_SAMPLES = {
    chat: `[11/12/26, 10:02 AM] HR Ananya: Hello! Your profile on Naukri is shortlisted for a part-time online job with a reputed digital marketing agency 😊
[11/12/26, 10:03 AM] Me: Hi, what is the work?
[11/12/26, 10:05 AM] HR Ananya: Very simple. Like YouTube videos and give hotel ratings on Google Maps. Rs 150 per task, 2-3 hours daily, daily payout to your UPI.
[11/12/26, 10:07 AM] HR Ananya: Please join our Telegram group for training: t.me/digital_task_hub and message receptionist @ritu_task_desk
[11/12/26, 10:40 AM] Ritu: Welcome! You completed 3 tasks, Rs 450 credited to your UPI ✅
[11/12/26, 11:15 AM] Ritu: Now you are eligible for VIP prepaid tasks with 30% commission. Pay Rs 5,000 to UPI taskdesk.pay@okaxis and get Rs 6,500 back in 30 minutes.
[11/12/26, 11:16 AM] Ritu: Offer valid only for today, limited slots. Complete fast otherwise your earnings will be frozen.`,
    letter: `From: careers.amazon.india@amazon-recruitment-hr.in
Subject: Offer of Employment – Customer Service Associate (Work From Home)

Dear Candidate,
We are pleased to inform you that you have been selected for the post of Customer Service Associate at Amazon India based on your online profile. Your CTC will be Rs 4.8 LPA. A company laptop will be couriered to your address.
To complete onboarding, please pay a refundable laptop security deposit of Rs 4,500 to A/c No 50100234567891, IFSC HDFC0001234, and email scanned copies of your Aadhaar card, PAN card and a cancelled cheque within 48 hours, failing which the offer stands cancelled.
Regards,
HR Manager, Amazon India Pvt Ltd`,
  };

  function setMode(mode) {
    MODE = mode;
    document.querySelectorAll(".mode").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.mode === mode)));
    const m = MODES[mode] || MODES.post;
    if (mode === "bulk") { $("#bulk").scrollIntoView({ behavior: "smooth" }); MODE = "post"; return setMode("post"); }
    $("label[for=posting]").textContent = m.label; $("#posting").placeholder = m.ph; $("#analyze").textContent = m.btn;
  }

  function init() {
    document.querySelectorAll(".mode").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
    document.querySelectorAll("[data-kit-sample]").forEach((b) => b.addEventListener("click", () => {
      const k = b.dataset.kitSample; setMode(k);
      $("#posting").value = NEW_SAMPLES[k]; $("#contact").value = ""; $("#analyze").click();
    }));
    $("#bulk-run").addEventListener("click", async () => { await window.__vetted.ready; const v = $("#bulk-text").value.trim(); if (v) runBulk(v, ""); else $("#bulk-text").focus(); });
    $("#bulk-sample").addEventListener("click", async () => { await window.__vetted.ready; $("#bulk-text").value = BULK_SAMPLE; runBulk(BULK_SAMPLE, ""); });
    $("#bulk-file").addEventListener("change", async (e) => {
      const f = e.target.files[0]; if (!f) return; await window.__vetted.ready;
      const raw = await f.text(); $("#bulk-text").value = raw.slice(0, 20000); runBulk(raw, f.name);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.VettedKit = { setMode, augment, extract, timeline, payCheck, verifyKit, splitPostings, runBulk, get mode() { return MODE; } };
})();
