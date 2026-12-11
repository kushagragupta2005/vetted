---
title: Vetted-LM
emoji: ✅
colorFrom: green
colorTo: yellow
sdk: docker
app_port: 7860
pinned: false
---
Vetted-LM API: a recruitment-fraud model fine-tuned with Adaption AutoScientist. `POST /analyze {"posting": "..."}` returns a JSON verdict with quoted evidence. Set the `VETTED_BASE` and `VETTED_ADAPTER` variables in the Space settings.
