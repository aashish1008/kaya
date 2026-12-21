import sys
X = [64, 424, 784, 1144, 1504]
W, H = 200, 96
M = {1: 304, 2: 624, 3: 944, 4: 1264, 5: 1584}
S = {k: v + 160 for k, v in M.items()}
ARROW = "#6B7178"

nodes = []   # (id, x, top, h, designed, title, sub)
arrows = []  # (kind, from_id, to_id, label)

def n(i, x, top, d, t, s, h=H): nodes.append((i, x, top, h, d, t, s))

n("onb", X[0], 144, False, "Onboarding", "Profile · body · goals · targets")
n("tab", X[0], 304, True, "Tab bar", "Today · Plan · Food · Progress · Me", h=M[5] + H - 304)
# Row 1 Today
n("today", X[1], M[1], True, "Today", "Workout card · calories · weight")
n("workout", X[2], M[1], True, "Workout session", "Log sets · rest timer")
n("summary", X[3], M[1], False, "Workout summary", "Time · volume · new PRs")
n("nextw", X[4], M[1], False, "Next session ready", "New weights pre-filled")
n("weigh", X[1], S[1], False, "Weigh-in sheet", "Morning weight · trend updates")
n("swap", X[2], S[1], False, "Swap exercise sheet", "Easier / harder variants")
# Row 2 Plan
n("plan", X[1], M[2], True, "Weekly plan", "Full-body week / split week")
n("all", X[2], M[2], True, "All workouts", "Every exercise, set and rep")
n("exd", X[3], M[2], False, "Exercise detail", "How-to · history · strength chart")
n("day", X[1], S[2], False, "Day detail", "Start, skip or move to Sunday")
n("replace", X[3], S[2], False, "Replace exercise", "Pick from the same muscle")
# Row 3 Food
n("food", X[1], M[3], True, "Food log", "Meals · macro totals")
n("add", X[2], M[3], False, "Add food", "Search · recents · also from Today")
n("portion", X[3], M[3], False, "Portion", "g · roti · katori · tsp · raw/cooked")
n("added", X[4], M[3], False, "Added to meal", "Totals and ring update")
n("meals", X[1], S[3], False, "Saved meals", "One tap: my usual breakfast")
n("custom", X[2], S[3], False, "Create custom food", "Per 100 g or per serving")
# Row 4 Progress
n("prog", X[1], M[4], True, "Progress", "Weight · waist · body fat")
n("meas", X[2], M[4], False, "Add measurement", "Waist, neck, chest, arm, thigh")
n("charts", X[3], M[4], False, "Charts update", "Trend + body-fat estimate")
n("photos", X[1], S[4], False, "Progress photos", "Front · side · back")
n("compare", X[2], S[4], False, "Compare photos", "Two dates side by side")
# Row 5 Me
n("goals", X[1], M[5], True, "Goals", "Targets · goals · level-up")
n("checkin", X[2], M[5], False, "Weekly check-in", "Trend · avg kcal · logging")
n("targets", X[3], M[5], False, "New targets", "kcal ± 150, or keep")
n("settings", X[1], S[5], False, "Settings", "Days · reminders · export")

A = arrows.append
A(("v", "onb", "tab", "Finish setup"))
for k, i in zip(range(1, 6), ["today", "plan", "food", "prog", "goals"]):
    A(("tabh", "tab", i, ["Today", "Plan", "Food", "Progress", "Me"][k - 1]))
A(("h", "today", "workout", "Start workout")); A(("h", "workout", "summary", "Finish")); A(("h", "summary", "nextw", "Save"))
A(("v", "today", "weigh", "+ Weigh in")); A(("v", "workout", "swap", "Variant chip"))
A(("h", "plan", "all", "See every exercise")); A(("h", "all", "exd", "Tap exercise"))
A(("v", "plan", "day", "Tap a day")); A(("v", "exd", "replace", "Replace"))
A(("h", "food", "add", "+ Add food")); A(("h", "add", "portion", "Pick a food")); A(("h", "portion", "added", "Add"))
A(("v", "food", "meals", "My meals")); A(("v", "add", "custom", "Not found"))
A(("h", "prog", "meas", "+ Measure")); A(("h", "meas", "charts", "Save"))
A(("v", "prog", "photos", "Photos")); A(("h", "photos", "compare", "Pick 2 dates"))
A(("h", "goals", "checkin", "Sunday banner")); A(("h", "checkin", "targets", "Accept"))
A(("v", "goals", "settings", "Settings"))

N = {nd[0]: nd for nd in nodes}
out_arrows, out_labels = [], []
mid = [0]
def svg(left, top, w, h, path, label):
    mid[0] += 1; m = mid[0]
    return (f'<svg role="img" aria-label="{label}" width="{w}" height="{h}" viewBox="0 0 {w} {h}" preserveAspectRatio="none" '
            f'style="position: absolute; left: {left}px; top: {top}px; width: {w}px; height: {h}px; overflow: visible; fill: none; stroke: {ARROW}; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round">'
            f'<defs><marker id="dc-arrow-head-filled-{m}" orient="auto" markerWidth="5" markerHeight="5" refX="2" refY="2" overflow="visible">'
            f'<path d="M0 0 L4 2 L0 4 Z" fill="{ARROW}" stroke="none" style="stroke: none; fill: {ARROW}; fill: context-stroke"/></marker></defs>'
            f'<path d="{path}" marker-end="url(#dc-arrow-head-filled-{m})"></path></svg>')
def lab(left, top, w, text):
    return (f'<div style="position: absolute; left: {left}px; top: {top}px; width: {w}px; text-align: center; '
            f'font-size: 13px; line-height: 16px; color: #A3A9B0">{text}</div>')
for kind, a, b, text in arrows:
    fa, fb = N[a], N[b]
    name = f"From {fa[5]} to {fb[5]}, on tap {text}"
    if kind in ("h", "tabh"):
        y = fb[2] + H // 2
        x0 = fa[1] + W; x1 = fb[1] - 1; L = x1 - x0
        out_arrows.append(svg(x0, y - 4, L, 8, f"M 0 4 L {L-4} 4", name))
        lw = len(text) * 8 + 8; gm = x0 + (fb[1] - x0) // 2
        out_labels.append(lab(gm - lw // 2, y - 28, lw, text))
    else:
        x = fa[1] + W // 2; y0 = fa[2] + fa[3]; y1 = fb[2] - 1; L = y1 - y0
        out_arrows.append(svg(x - 4, y0, 8, L, f"M 4 0 L 4 {L-4}", name))
        lw = len(text) * 8 + 8
        out_labels.append(lab(x + 12, y0 + L // 2 - 8, lw, text))

cards = []
for i, x, top, h, d, t, s in nodes:
    border = "2px solid #C8F65A"
    cards.append(f'<div style="position: absolute; left: {x}px; top: {top}px; width: {W}px; height: {h}px; box-sizing: border-box; padding: 12px; '
                 f'display: flex; align-items: center; justify-content: center; text-align: center; background: #17191D; border: {border}; '
                 f'border-radius: 14px; color: #F4F5F6; font-size: 15px; line-height: 20px"><span><b>{t}</b><br>'
                 f'<span style="font-size: 12px; line-height: 16px; color: #A3A9B0">{s}</span></span></div>')

WIDTH, HEIGHT = 1768, S[5] + H + 64
legend = f'''<div style="position: absolute; left: 64px; top: 64px; font-family: 'Space Grotesk', sans-serif; font-size: 32px; font-weight: 700; color: #F4F5F6">Kaya — app flow (tap → opens)</div>
<div style="position: absolute; left: 424px; top: 160px; font-size: 14px; color: #A3A9B0; width: 560px">Arrow labels are what you tap. Each row starts from a tab.</div>
<div style="position: absolute; left: 1144px; top: 160px; width: 32px; height: 20px; box-sizing: border-box; border: 2px solid #C8F65A; border-radius: 6px; background: #17191D"></div>
<div style="position: absolute; left: 1188px; top: 161px; font-size: 13px; color: #A3A9B0">Every box has an iPhone screen on this canvas</div>
'''

html = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>App flow</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap">
<style>
body{{margin:0}}
a{{color:#C8F65A}}a:hover{{color:#E2FFA0}}
</style>
</helmet>
<div style="position: relative; width: {WIDTH}px; height: {HEIGHT}px; background: #0E0F11; font-family: Inter, system-ui, sans-serif; color: #F4F5F6">
{chr(10).join(out_arrows)}
{chr(10).join(cards)}
{chr(10).join(out_labels)}
{legend}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{WIDTH},"height":{HEIGHT}}}}}'>
class Component extends DCLogic {{
  renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''
open(sys.argv[1], "w").write(html)
print(WIDTH, HEIGHT, len(html))
