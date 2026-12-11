"""Print one line whenever any watched Adaption dataset changes status; exit when all are terminal."""
import sys, time
sys.path.insert(0, __file__.rsplit("/", 1)[0])
import adaption_run as A
ids = sys.argv[1:]
c = A.client()
last = {}
while True:
    done = 0
    for d in ids:
        try:
            s = c.datasets.get_status(d)
            st = s.status
            info = f"{d[:8]} {st} rows={s.row_count} pct={(s.progress.percent if s.progress else None)}"
            if st == "failed":
                info += f" error={(s.error_data.message if s.error_data else '')}"
        except Exception as e:
            st, info = "error", f"{d[:8]} poll-error {e}"
        if last.get(d) != st:
            print(info, flush=True)
            last[d] = st
        done += st in ("succeeded", "failed", "awaiting_input")
    if done == len(ids):
        break
    time.sleep(45)
