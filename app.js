/* Vetted front end: Vetted-Lite (TF-IDF + logistic regression, trained in pipeline/train_lite.py)
   fused with the shared red-flag rules, plus an optional call to Vetted-LM for the written verdict. */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  let LITE = null, RULES = null, RECORDED = {};

  const SAMPLES = [
    "Urgent hiring for Work From Home internship! Data entry for students. Earn Rs 1500 to 3000 per day, only 2-3 hours daily. No experience required. Limited seats. Registration fee Rs 499 only (refundable after first payout). WhatsApp HR Priya to get your joining link today.",
    "Hi! I am Neha from a digital marketing agency. We are hiring part-time online workers. Your job is simple: like YouTube videos and rate hotels on Google Maps. You earn Rs 150 per task, daily payout to UPI. Join our Telegram group t.me/earnwithtasks for training. Prepaid tasks give 30% commission.",
    "Congratulations! You have been selected for the post of Junior Software Associate at a leading MNC without any interview based on your Naukri profile. CTC 6.5 LPA. To receive your offer letter please pay the documentation and verification charges of Rs 3,850 and send your Aadhaar card, PAN card and bank details to hr.recruitment.mnc@gmail.com within 24 hours.",
    "Software Engineering Intern (Summer 2027), Bengaluru. 10-week internship on our payments platform team. You will build and test backend services in Java or Go, write unit tests and take part in code reviews. Requirements: pursuing B.Tech/BE in CS or a related field, comfortable with data structures and one OOP language. Selection: online coding assessment, followed by two technical interviews. Stipend Rs 60,000 per month. Apply through our careers page; we never charge candidates any fee.",
    "Warehouse Associate, Chakan. Picking, packing, scanning and loading shipments. 12th pass, ready to work in rotational shifts. Salary Rs 17,500 per month plus PF, ESI and canteen. Apply on our official jobs portal. Updates about the interview schedule will also be shared over WhatsApp, but we never ask for money or bank OTPs.",
  ];

  // ---------- Vetted-Lite: mirror of sklearn TfidfVectorizer(ngram 1-2, sublinear_tf, l2) + LogisticRegression
  let INDEX = null;
  function tokens(text) {
    return (text.toLowerCase().match(/[\p{L}\p{N}_]{2,}/gu) || []);
  }
  function liteScore(text) {
    if (!LITE) return null;
    if (!INDEX) { INDEX = new Map(); LITE.terms.forEach((t, i) => INDEX.set(t, i)); }
    const toks = tokens(text), counts = new Map();
    const add = (t) => { const i = INDEX.get(t); if (i !== undefined) counts.set(i, (counts.get(i) || 0) + 1); };
    toks.forEach(add);
    for (let i = 0; i + 1 < toks.length; i++) add(toks[i] + " " + toks[i + 1]);
    let norm = 0; const w = [];
    counts.forEach((c, i) => { const v = (1 + Math.log(c)) * LITE.idf[i]; w.push([i, v]); norm += v * v; });
    norm = Math.sqrt(norm) || 1;
    let z = LITE.intercept, contrib = [];
    w.forEach(([i, v]) => { const c = (v / norm) * LITE.coef[i]; z += c; contrib.push([LITE.terms[i], c]); });
    contrib.sort((a, b) => b[1] - a[1]);
    return { p: 1 / (1 + Math.exp(-z)), top: contrib.filter((c) => c[1] > 0.05).slice(0, 6).map((c) => c[0]) };
  }

  // ---------- Rules
  const FREE_MAIL = /@(gmail|yahoo|ymail|outlook|hotmail|rediffmail|rediff|protonmail|proton|aol|zoho|gmx|icloud|mail)\./i;
  function compile() {
    RULES.flags.forEach((f) => { f.re = f.patterns.map((p) => new RegExp(p, "giu")); });
    RULES.safe_signals.forEach((s) => { s.re = s.patterns.map((p) => new RegExp(p, "iu")); });
  }
  function ruleHits(text) {
    const flags = [], spans = [];
    RULES.flags.forEach((f) => {
      let first = null;
      f.re.forEach((re) => {
        re.lastIndex = 0; let m;
        while ((m = re.exec(text)) !== null) {
          if (m[0].length === 0) { re.lastIndex++; continue; }
          if (f.id === "free_email_recruiter" && !FREE_MAIL.test(m[0])) continue;
          spans.push([m.index, m.index + m[0].length, f.id]);
          if (!first || m.index < first.index) first = { index: m.index, text: m[0] };
        }
      });
      if (first) flags.push({ id: f.id, label: f.label, weight: f.weight, why: f.why, evidence: quote(text, first.index, first.text.length) });
    });
    const safe = RULES.safe_signals.filter((s) => s.re.some((re) => { const m = text.match(re); return m && !(s.id === "company_domain_email" && FREE_MAIL.test(m[0])); })).map((s) => s.label);
    flags.sort((a, b) => b.weight - a.weight);
    return { flags, spans, safe };
  }
  function quote(text, i, len) {
    let s = Math.max(0, i - 40), e = Math.min(text.length, i + len + 40);
    while (s > 0 && !/[\s.,;:!?]/.test(text[s - 1])) s--;
    while (e < text.length && !/[\s.,;:!?]/.test(text[e])) e++;
    return text.slice(s, e).trim().replace(/^[.,;:]+|[.,;:]+$/g, "");
  }

  // ---------- Fusion (same noisy-OR as pipeline/train_lite.py)
  function assess(text) {
    const lite = liteScore(text) || { p: 0.05, top: [] };
    const r = ruleHits(text);
    let risk;
    const F = LITE && LITE.fusion;
    if (F) {
      // Learned stacking (pipeline/train_lite.py): logistic regression over the Lite logit and flag indicators.
      const p = Math.min(Math.max(lite.p, 1e-6), 1 - 1e-6);
      let z = F.bias + F.w_lite_logit * Math.log(p / (1 - p));
      r.flags.forEach((f) => { z += F.w_flags[f.id] || 0; });
      risk = 1 / (1 + Math.exp(-z));
    } else {
      let keep = 1 - lite.p;
      r.flags.forEach((f) => { keep *= 1 - f.weight; });
      risk = 1 - keep;
    }
    const verdict = risk >= 0.7 ? "likely_scam" : risk >= 0.4 ? "suspicious" : "looks_legit";
    return { risk, verdict, lite, ...r };
  }

  // ---------- Rendering
  const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function highlight(text, spans) {
    spans.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    let out = "", pos = 0;
    spans.forEach(([s, e, id]) => {
      if (s < pos) return;
      out += esc(text.slice(pos, s)) + `<mark class="hl" title="${esc(RULES.flags.find((f) => f.id === id).label)}">${esc(text.slice(s, e))}</mark>`;
      pos = e;
    });
    return out + esc(text.slice(pos));
  }
  const VERDICT = {
    likely_scam: ["Likely a scam", "bad", "Do not pay anything and do not share ID, bank or OTP details."],
    suspicious: ["Suspicious, verify first", "warn", "Check the company's official site and LinkedIn page before you reply."],
    looks_legit: ["Looks legitimate", "good", "Nothing alarming found. Still apply only through official channels."],
  };

  function render(text, a) {
    const [title, tone, line] = VERDICT[a.verdict];
    const pct = Math.round(a.risk * 100);
    const flagsHtml = a.flags.length ? a.flags.map((f) => `
      <li class="flag"><div class="flag-head"><span class="dot"></span><strong>${esc(f.label)}</strong></div>
        <blockquote>“${esc(f.evidence)}”</blockquote><p>${esc(f.why)}</p></li>`).join("")
      : `<li class="flag none">No known red-flag patterns found in the text.</li>`;
    const liteNote = a.lite.top.length ? `<p class="mini">Vetted-Lite leaned on: ${a.lite.top.map((t) => `<code>${esc(t)}</code>`).join(" ")}</p>` : "";
    $("#result").innerHTML = `
      <div class="verdict ${tone}">
        <div class="score"><span class="num">${pct}</span><span class="of">/100 risk</span></div>
        <div><p class="v-title">${title}</p><p class="v-line">${line}</p></div>
      </div>
      <div class="meter" role="img" aria-label="Risk ${pct} out of 100"><span style="width:${pct}%"></span></div>
      <h3 class="sec">Red flags <span class="count">${a.flags.length}</span></h3>
      <ul class="flags">${flagsHtml}</ul>
      ${a.safe.length && a.verdict !== "likely_scam" ? `<h3 class="sec">Reassuring signs</h3><ul class="safe">${a.safe.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}
      <h3 class="sec">Your text, with evidence marked</h3>
      <div class="marked">${highlight(text, a.spans)}</div>
      ${liteNote}
      <h3 class="sec">Vetted-LM explanation</h3>
      <div class="deep" id="deep">${window.VETTED_LM_URL ? "" : RECORDED[text] ? lmHtml(RECORDED[text], true) : `<p class="mini">The live Vetted-LM server is not connected in this build. Try one of the examples to see recorded Vetted-LM output; the score above comes from the instant screen.</p>`}</div>
      ${a.verdict !== "looks_legit" ? `<div class="report"><strong>Already paid or shared details?</strong> Call <a href="tel:1930">1930</a> right away and file a complaint at <a href="https://cybercrime.gov.in" target="_blank" rel="noopener">cybercrime.gov.in</a>. Report the post on the platform where you saw it.</div>` : ""}`;
    if (window.VettedKit) window.VettedKit.augment(text, a);
    if (window.VETTED_LM_URL) deep(text);
  }

  function lmHtml(j, recorded) {
    const v = VERDICT[j.verdict] || VERDICT.suspicious;
    return `<div class="lm"><p class="lm-head"><span class="badge">Vetted-LM · trained with Adaption AutoScientist</span><br>Verdict: <strong>${v[0]}</strong> · ${j.risk_score}/100</p>
        <ul class="flags">${(j.red_flags || []).map((f) => `<li class="flag"><div class="flag-head"><span class="dot"></span><strong>${esc(String(f.flag).replace(/_/g, " "))}</strong>${f.grounded === false ? ' <span class="tag">quote not found in text</span>' : ""}</div><blockquote>“${esc(f.evidence || "")}”</blockquote><p>${esc(f.why || "")}</p></li>`).join("")}</ul>
        ${(j.safe_signals || []).length ? `<p class="mini">Safe signals: ${j.safe_signals.map(esc).join(", ")}</p>` : ""}
        <p>${esc(j.advice || "")}</p><p class="mini">${recorded ? "Recorded output from Vetted-LM for this example (the live model server is not connected in this build)." : `Live model: ${esc(j.model || "vetted-lm")}, ${j.latency_ms || "?"} ms`}</p></div>`;
  }

  async function deep(text) {
    const box = $("#deep");
    box.innerHTML = `<p class="mini">Vetted-LM is reading the posting…</p>`;
    try {
      const res = await fetch(window.VETTED_LM_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ posting: text }) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.detail || res.statusText);
      box.innerHTML = lmHtml(j, false);
    } catch (e) {
      box.innerHTML = `<p class="mini">Vetted-LM could not be reached (${esc(String(e.message || e))}). The score above still stands.</p>`;
    }
  }

  function metricsTable() {
    const m = LITE && LITE.metrics; if (!m) return;
    const row = (name, k, set) => { const x = m[set] && m[set][k]; return x ? `<tr><td>${name}</td><td>${x.precision}</td><td>${x.recall}</td><td><strong>${x.f1}</strong></td><td>${x.pr_auc ?? "–"}</td></tr>` : ""; };
    const block = (set, label) => m[set] ? `<div class="mcard"><h3>${label}</h3><p class="mini">${m[set].n} postings, ${m[set].positives} scams</p>
      <table><thead><tr><th>Model</th><th>Precision</th><th>Recall</th><th>F1</th><th>PR-AUC</th></tr></thead><tbody>
      ${row("Vetted-Lite (text model)", "lite_model", set)}${row("Red-flag rules only", "rules_only", set)}${row("Vetted-Lite + rules", "vetted_lite_fused", set)}
      </tbody></table></div>` : "";
    $("#metrics").innerHTML = block("emscad_test", "EMSCAD held-out test") + block("india_2026_challenge", "Modern India set (hand-written, 40)") +
      block("invented_heldout", "Adaption-invented held-out") +
      `<p class="mini">Training data for this build: ${m.train_rows.toLocaleString()} postings (${(m.invented_rows_used || 0).toLocaleString()} from Adaption Invent-a-Dataset). Vetted-LM results are in the project repository.</p>
      <p class="mini">Caveat: the 40-posting India set and the red-flag rules were written by the same team, so the rules' score on that set is optimistic. The Adaption-invented held-out set was generated separately and never trained on, but it comes from the same generator as the training data, so read it as an in-distribution score. EMSCAD (real ads) and the hand-written set are the harder tests.</p>`;
  }

  async function boot() {
    [LITE, RULES] = await Promise.all([fetch("model/lite.json").then((r) => r.json()), fetch("model/redflags.json").then((r) => r.json())]);
    compile(); metricsTable();
    try { const rec = await fetch("model/lm_examples.json").then((r) => (r.ok ? r.json() : [])); rec.forEach((x) => { RECORDED[x.posting] = x.output; }); } catch (e) { /* none recorded yet */ }
  }
  const ready = boot();

  $("#analyze").addEventListener("click", async () => {
    await ready;
    const text = [$("#posting").value.trim(), $("#contact").value.trim()].filter(Boolean).join("\nContact: ");
    if (!text) { $("#posting").focus(); return; }
    render(text, assess(text));
    if (window.matchMedia("(max-width: 900px)").matches) $("#result").scrollIntoView({ behavior: "smooth" });
  });
  document.querySelectorAll("[data-sample]").forEach((b) => b.addEventListener("click", () => {
    if (window.VettedKit) window.VettedKit.setMode("post");
    $("#posting").value = SAMPLES[+b.dataset.sample]; $("#contact").value = ""; $("#analyze").click();
  }));
  window.__vetted = { assess, liteScore, ready };
})();
