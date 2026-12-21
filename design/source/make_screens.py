import sys, os
OUT = sys.argv[1]
FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap">'
MUTED = "#A3A9B0"; ACC = "#C8F65A"; SURF = "#17191D"; SURF2 = "#1A1D22"; FIELD = "#22262C"; GOOD = "#7EE2A8"
HG = "font-family: 'Space Grotesk', sans-serif"

ICONS = {
 "Today": '<path d="M3 11l9-7 9 7v9H3z"/>',
 "Plan": '<path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12"/>',
 "Food": '<path d="M7 3v8a2 2 0 0 0 4 0V3M9 11v10M17 3c-2 2-2 6 0 8v10"/>',
 "Progress": '<path d="M4 19l5-6 4 3 7-9"/>',
 "Me": '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
}
TABHREF = {"Today": "Main", "Plan": "Plan", "Food": "Food", "Progress": "Progress", "Me": "Goals"}

def nav(active):
    items = []
    for k, p in ICONS.items():
        c = ACC if k == active else MUTED
        items.append(f'<a href="{TABHREF[k]}.dc.html" style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; font-size: 11px; color: {c}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">{p}</svg>{k}</a>')
    return ('<nav style="height: 84px; flex-shrink: 0; background: #131518; border-top: 1px solid #23262B; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); padding-bottom: 20px; box-sizing: border-box">'
            + "".join(items) + "</nav>")

def back(href, label):
    return f'<a href="{href}.dc.html" aria-label="{label}" style="width: 44px; height: 44px; border-radius: 12px; background: {SURF2}; display: flex; align-items: center; justify-content: center; color: #F4F5F6; flex-shrink: 0"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></a>'

def header(bhref, blabel, sub, title, right=""):
    b = back(bhref, blabel) if bhref else ""
    return (f'<div style="display: flex; align-items: center; gap: 12px">{b}<div style="flex-grow: 1; min-width: 0">'
            f'<p style="margin: 0; font-size: 13px; color: {MUTED}">{sub}</p>'
            f'<h1 style="margin: 2px 0 0; {HG}; font-size: 26px; font-weight: 700; line-height: 1.15">{title}</h1></div>{right}</div>')

def btn(href, text, primary=True):
    bg, fg = (ACC, "#0E0F11") if primary else (SURF2, "#F4F5F6")
    return f'<a href="{href}.dc.html" style="flex: 1; height: 52px; border-radius: 14px; background: {bg}; color: {fg}; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 16px">{text}</a>'

def btnrow(*b): return f'<div style="display: flex; gap: 10px">{"".join(b)}</div>'
def card(inner, gap=10, pad="14px 16px", bg=SURF): return f'<div style="background: {bg}; border-radius: 18px; padding: {pad}; display: flex; flex-direction: column; gap: {gap}px">{inner}</div>'
def label(t): return f'<span style="font-size: 12px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; color: {MUTED}">{t}</span>'
def row(left, sub, right, rsub="", rcolor="#F4F5F6"):
    s = f'<span style="font-size: 12px; color: {MUTED}">{sub}</span>' if sub else ""
    rs = f'<span style="font-size: 12px; color: {MUTED}">{rsub}</span>' if rsub else ""
    return (f'<div style="display: flex; justify-content: space-between; align-items: center; gap: 10px"><div style="display: flex; flex-direction: column; gap: 2px; min-width: 0">'
            f'<span style="font-size: 14px; font-weight: 600">{left}</span>{s}</div><div style="display: flex; flex-direction: column; align-items: flex-end; gap: 2px; flex-shrink: 0">'
            f'<span style="font-size: 14px; font-weight: 600; color: {rcolor}">{right}</span>{rs}</div></div>')
def div(): return '<div style="height: 1px; background: #23262B"></div>'
def chips(items, active=0, small=False):
    h = 32 if small else 36
    out = []
    for i, t in enumerate(items):
        on = i == active
        out.append(f'<span style="height: {h}px; padding: 0 12px; border-radius: 999px; display: inline-flex; align-items: center; font-size: 13px; font-weight: 600; background: {"#F4F5F6" if on else SURF}; color: {"#0E0F11" if on else MUTED}; border: 1px solid {"#F4F5F6" if on else "#23262B"}">{t}</span>')
    return f'<div style="display: flex; gap: 6px; flex-wrap: wrap">{"".join(out)}</div>'
def hint(t): return f'<div style="background: #1E2A12; border-radius: 14px; padding: 12px 14px; font-size: 13px; line-height: 1.45; color: #DCEFC0">{t}</div>'
def field(lab, val, unit="", note=""):
    n = f'<span style="font-size: 11px; color: {MUTED}">{note}</span>' if note else ""
    return (f'<div style="display: flex; flex-direction: column; gap: 6px"><span style="font-size: 12px; color: {MUTED}">{lab}</span>'
            f'<div style="height: 48px; border-radius: 12px; background: {FIELD}; display: flex; align-items: center; justify-content: space-between; padding: 0 14px; font-size: 16px; font-weight: 600">{val}<span style="font-size: 13px; color: {MUTED}; font-weight: 500">{unit}</span></div>{n}</div>')
def toggle(on): return f'<span style="width: 46px; height: 28px; border-radius: 999px; background: {ACC if on else FIELD}; display: inline-flex; align-items: center; padding: 3px; box-sizing: border-box; justify-content: {"flex-end" if on else "flex-start"}; flex-shrink: 0"><span style="width: 22px; height: 22px; border-radius: 50%; background: {"#0E0F11" if on else "#6B7178"}"></span></span>'
def stat(lab, val, note="", ncolor=MUTED):
    n = f'<span style="font-size: 12px; color: {ncolor}">{note}</span>' if note else ""
    return f'<div style="background: {SURF}; border-radius: 16px; padding: 12px 14px; display: flex; flex-direction: column; gap: 3px"><span style="font-size: 12px; color: {MUTED}">{lab}</span><span style="{HG}; font-size: 20px; font-weight: 700">{val}</span>{n}</div>'
def grid(n, *items): return f'<div style="display: grid; grid-template-columns: repeat({n}, minmax(0, 1fr)); gap: 10px">{"".join(items)}</div>'

def page(fname, title, body, tab=None, footer=""):
    navh = nav(tab) if tab else ""
    foot = f'<div style="padding: 12px 20px 34px; display: flex; flex-direction: column; gap: 10px; flex-shrink: 0">{footer}</div>' if footer else ""
    html = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
{FONTS}
<style>
body{{margin:0}}
a{{color:{ACC};text-decoration:none}}a:hover{{color:#E2FFA0}}
</style>
</helmet>
<div style="width: 390px; height: 844px; box-sizing: border-box; background: #0E0F11; color: #F4F5F6; font-family: Inter, system-ui, sans-serif; display: flex; flex-direction: column; overflow: hidden; position: relative">
<div style="padding: 56px 20px 16px; display: flex; flex-direction: column; gap: 14px; flex-grow: 1; min-height: 0; overflow: hidden">
{body}
</div>
{foot}{navh}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":390,"height":844}}}}'>
class Component extends DCLogic {{
  renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''
    open(os.path.join(OUT, fname + ".dc.html"), "w").write(html)

def sheet(fname, title, under, body, footer):
    # dimmed parent screen with a bottom sheet
    inner = (f'<div style="position: absolute; inset: 0; padding: 56px 20px; box-sizing: border-box; opacity: 0.35" aria-hidden="true">'
             f'<p style="margin: 0; font-size: 13px; color: {MUTED}">{under[0]}</p><p style="margin: 4px 0 0; {HG}; font-size: 30px; font-weight: 700">{under[1]}</p></div>'
             f'<div style="position: absolute; inset: 0; background: rgba(0,0,0,0.55)" aria-hidden="true"></div>'
             f'<div style="position: absolute; left: 0; right: 0; bottom: 0; background: {SURF}; border-radius: 28px 28px 0 0; padding: 10px 20px 34px; display: flex; flex-direction: column; gap: 14px">'
             f'<div style="width: 40px; height: 5px; border-radius: 3px; background: #3A3F46; align-self: center"></div>{body}{footer}</div>')
    html = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
{FONTS}
<style>
body{{margin:0}}
a{{color:{ACC};text-decoration:none}}a:hover{{color:#E2FFA0}}
</style>
</helmet>
<div style="width: 390px; height: 844px; box-sizing: border-box; background: #0E0F11; color: #F4F5F6; font-family: Inter, system-ui, sans-serif; position: relative; overflow: hidden">
{inner}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":390,"height":844}}}}'>
class Component extends DCLogic {{
  renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''
    open(os.path.join(OUT, fname + ".dc.html"), "w").write(html)

def sheethead(title, sub=""):
    s = f'<p style="margin: 2px 0 0; font-size: 13px; color: {MUTED}">{sub}</p>' if sub else ""
    return f'<div><h1 style="margin: 0; {HG}; font-size: 22px; font-weight: 700">{title}</h1>{s}</div>'

# 1 Onboarding
prog = '<div style="display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 4px">' + "".join(f'<span style="height: 4px; border-radius: 2px; background: {ACC if i < 3 else "#2A2E35"}"></span>' for i in range(6)) + '</div>'
page("Onboarding", "Onboarding — your body",
     prog + header(None, "", "Step 3 of 6", "Your body")
     + grid(2, field("Height", "175", "cm"), field("Weight", "80.0", "kg"))
     + field("Waist at belly button", "92.0", "cm", "Relaxed, tape flat on skin, after breathing out")
     + field("Neck", "38.0", "cm", "Just below the Adam's apple")
     + card(label("Starting estimate") + row("Maintenance", "Mifflin-St Jeor × activity", "≈ 2,400 kcal")
            + row("Target", "≈ 400 kcal below", "2,000 kcal", rcolor=ACC)
            + f'<span style="font-size: 12px; color: {MUTED}; line-height: 1.4">The app corrects this from your weigh-ins and food logs after 2–3 weeks.</span>'),
     footer=btnrow(btn("Main", "Back", False), btn("Main", "Continue")))

# 2 Weigh-in sheet
sheet("WeighIn", "Weigh-in", ("Mon 21/12/2026 · Week 2", "Today"),
      sheethead("Morning weigh-in", "Mon 21/12/2026 · 07:10")
      + '<div style="display: flex; align-items: center; justify-content: space-between; gap: 12px">'
      + f'<span style="width: 56px; height: 56px; border-radius: 16px; background: {FIELD}; display: flex; align-items: center; justify-content: center; font-size: 26px; font-weight: 600">−</span>'
      + f'<span style="{HG}; font-size: 56px; font-weight: 700">78.2<span style="font-size: 20px; color: {MUTED}"> kg</span></span>'
      + f'<span style="width: 56px; height: 56px; border-radius: 16px; background: {FIELD}; display: flex; align-items: center; justify-content: center; font-size: 26px; font-weight: 600">+</span></div>'
      + card(row("Trend weight", "Smoothed over ~10 days", "78.4 → 78.3 kg", rcolor=GOOD) + row("This week", "Target 0.4–0.6 kg", "▼ 0.5 kg", rcolor=GOOD), bg=FIELD)
      + hint("Weigh after the toilet, before food or water, same scale. Daily jumps of 1 kg are water — watch the trend."),
      btnrow(btn("Main", "Save weight")))

# 3 Swap sheet
opts = [("Incline machine press", "Easier · machine", False), ("Incline dumbbell press", "Current", True), ("Incline barbell press", "Harder · barbell", False), ("Low-to-high cable fly", "Same muscle · cable", False)]
ol = "".join(f'<div style="display: flex; align-items: center; justify-content: space-between; padding: 12px 14px; border-radius: 14px; background: {FIELD if not c else "#1E2A12"}; border: 1px solid {ACC if c else "transparent"}"><div style="display: flex; flex-direction: column; gap: 2px"><span style="font-size: 15px; font-weight: 600">{n}</span><span style="font-size: 12px; color: {MUTED}">{s}</span></div><span style="width: 22px; height: 22px; border-radius: 50%; border: 2px solid {ACC if c else "#4A5058"}; display: flex; align-items: center; justify-content: center"><span style="width: 10px; height: 10px; border-radius: 50%; background: {ACC if c else "transparent"}"></span></span></div>' for n, s, c in opts)
sheet("SwapSheet", "Swap exercise", ("Chest + Triceps · 2 of 5", "Incline dumbbell press"),
      sheethead("Swap exercise", "Upper chest · triceps") + ol
      + card(row("Just for today", "", toggle(True)) + div() + row("Always use this in the plan", "", toggle(False)), bg=FIELD),
      btnrow(btn("Workout", "Cancel", False), btn("Workout", "Swap")))

# 4 Workout summary
page("Summary", "Workout summary",
     header("Workout", "Back to workout", "Mon 21/12/2026 · Chest + Triceps", "Workout complete")
     + grid(3, stat("Time", "48 min"), stat("Sets", "14"), stat("Volume", "4,210", "kg lifted"))
     + card(label("New personal best") + row("Incline dumbbell press", "14 kg × 12 · est. max 19.6 kg", "PR", rcolor=ACC), bg="#1E2A12")
     + card(row("Machine chest press", "3 sets", "37.5 kg × 12, 11, 10")
            + div() + row("Incline dumbbell press", "3 sets", "14 kg × 12, 12, 11")
            + div() + row("Pec-deck", "3 sets", "30 kg × 15, 14, 13")
            + div() + row("Rope pushdown", "3 sets", "17.5 kg × 15, 13, 12")
            + div() + row("Overhead cable extension", "2 sets", "12.5 kg × 15, 14"))
     + f'<span style="font-size: 13px; color: {MUTED}">How did it feel?</span>' + chips(["Easy", "Just right", "Very hard"], 1),
     footer=btnrow(btn("NextReady", "Save workout")))

# 5 Next session ready
page("NextReady", "Next session ready",
     header("Main", "Back to Today", "Saved · next up Tue 22/12/2026", "Back + Biceps")
     + hint("Weights below are pre-filled from today's sets. Green = go heavier, grey = same weight, beat your reps.")
     + card(row("Lat pulldown", "Hit 12 reps on all sets last time", "40 → 45 kg", rcolor=GOOD)
            + div() + row("Seated cable row", "Beat 10 reps on set 3", "35 kg", rcolor=MUTED)
            + div() + row("One-arm dumbbell row", "First time · start light", "14 kg", rcolor=MUTED)
            + div() + row("Cable curl", "Hit 15 reps on all sets", "15 → 17.5 kg", rcolor=GOOD)
            + div() + row("Hammer curl", "First time · start light", "8 kg", rcolor=MUTED))
     + card(label("This week so far") + row("Chest", "split week plan ≈ 20 sets", "9 of 20") + row("Triceps", "plan ≈ 15 sets", "9.5 of 15") + row("Biceps", "plan ≈ 17 sets", "0 of 17 · tomorrow")),
     footer=btnrow(btn("Main", "Done")))

# 6 Exercise detail
chart = (f'<svg width="318" height="90" viewBox="0 0 318 90" role="img" aria-label="Estimated max rising from 16.8 to 19.6 kg over 2 sessions">'
         f'<line x1="0" y1="80" x2="318" y2="80" stroke="#23262B"/><polyline points="10,62 308,20" fill="none" stroke="{ACC}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
         + "".join(f'<circle cx="{x}" cy="{y}" r="4" fill="{ACC}"/>' for x, y in [(10, 62), (308, 20)]) + '</svg>')
page("ExerciseDetail", "Exercise detail",
     header("Program", "Back to all workouts", "Upper chest · triceps · front delts", "Incline dumbbell press")
     + chips(["Dumbbell", "Compound", "Bench at 30–45°"], -1, small=True)
     + card(label("How to") + f'<span style="font-size: 14px; line-height: 1.5">1. Shoulder blades back and down, feet flat.<br>2. Lower for 2 s until a stretch in the chest.<br>3. Press up and slightly in; stop 2 reps before failure.</span>')
     + card(label("Estimated max") + chart + row("Now", "Epley from 14 kg × 12", "19.6 kg", rcolor=ACC))
     + card(row("Mon 21/12/2026", "Chest + Triceps", "14 kg × 12, 12, 11") + div() + row("Wed 16/12/2026", "Full Body B", "12 kg × 12, 12, 12") + div() + row("First logged", "", "16/12/2026", rcolor=MUTED)),
     footer=btnrow(btn("Replace", "Replace", False), btn("Program", "Done")))

# 7 Day detail
page("DayDetail", "Day detail",
     header("Plan", "Back to plan", "Fri 25/12/2026 · Christmas · ≈ 50 min", "Chest + Triceps (2)")
     + card(row("Dumbbell bench press", "3 × 8–12 · rest 2:00", "16 kg") + div() + row("Incline machine press", "3 × 8–12 · rest 2:00", "30 kg")
            + div() + row("Cable fly", "3 × 12–15 · rest 1:15", "10 kg") + div() + row("Assisted dip", "2 × 8–12", "−30 kg assist")
            + div() + row("Overhead cable extension", "2 × 10–15", "12.5 kg"))
     + hint("Gym closed or plans on Christmas? Move this to Sunday 27/12 and the week stays complete."),
     footer=btnrow(btn("Workout", "Start now")) + btnrow(btn("Plan", "Skip", False), btn("Plan", "Move to Sunday", False)))

# 8 Replace exercise
reps = [("Incline machine press", "Machine", "Easier"), ("Incline barbell press", "Barbell", "Harder"), ("Low-to-high cable fly", "Cable", "Isolation"), ("Landmine press", "Barbell", "Shoulder-friendly"), ("Incline Smith press", "Machine", "Stable")]
page("Replace", "Replace exercise",
     header("ExerciseDetail", "Back to exercise", "Replacing incline dumbbell press", "Pick a replacement")
     + chips(["All", "Machine", "Dumbbell", "Barbell", "Cable"], 0)
     + card("".join((div() if i else "") + row(n, f"Upper chest · {e}", t, rcolor=MUTED) for i, (n, e, t) in enumerate(reps)))
     + hint("Keeps your sets and reps. Weights restart from your first logged session with the new exercise."),
     footer=btnrow(btn("ExerciseDetail", "Use incline machine press")))

# 9 Add food (full sheet style screen)
foods = [("Paneer, full-fat", "100 g · IFCT · check value", "305 kcal", "19 g P"), ("Chapati / roti", "1 medium (40 g)", "112 kcal", "3 g P"),
         ("Moong dal (raw)", "30 g ≈ 1 katori cooked", "104 kcal", "7 g P"), ("Greek yogurt, nonfat", "150 g", "89 kcal", "15 g P"),
         ("Egg whites", "2 whites", "34 kcal", "7 g P"), ("Soya chunks", "30 g dry · label · check", "104 kcal", "16 g P")]
page("AddFood", "Add food",
     header("Food", "Back to food log", "Adding to Dinner", "Add food")
     + f'<div style="height: 48px; border-radius: 12px; background: {SURF}; display: flex; align-items: center; gap: 10px; padding: 0 14px; font-size: 15px"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="{MUTED}" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>paneer</div>'
     + chips(["Recent", "Favourites", "My meals"], 0)
     + card("".join((div() if i else "") + row(n, s, k, p) for i, (n, s, k, p) in enumerate(foods)))
     + f'<div style="display: flex; justify-content: space-between; font-size: 14px; font-weight: 600"><a href="CustomFood.dc.html">Can\'t find it? Create food</a><a href="SavedMeals.dc.html">Quick add kcal</a></div>',
     footer=btnrow(btn("Portion", "Choose paneer")))

# 10 Portion
page("Portion", "Portion",
     header("AddFood", "Back to search", "Source: IFCT 2017 · value being checked", "Paneer, full-fat")
     + '<div style="display: flex; align-items: center; justify-content: space-between">'
     + f'<span style="width: 52px; height: 52px; border-radius: 14px; background: {FIELD}; display: flex; align-items: center; justify-content: center; font-size: 24px">−</span>'
     + f'<span style="{HG}; font-size: 48px; font-weight: 700">100<span style="font-size: 18px; color: {MUTED}"> g</span></span>'
     + f'<span style="width: 52px; height: 52px; border-radius: 14px; background: {FIELD}; display: flex; align-items: center; justify-content: center; font-size: 24px">+</span></div>'
     + chips(["grams", "cube (20 g)", "katori (100 g)"], 0)
     + grid(4, stat("kcal", "305"), stat("Protein", "18.9"), stat("Carbs", "2.4"), stat("Fat", "24.8"))
     + hint("Paneer is high in fat for its protein (≈ 6 g protein per 100 kcal). Low-fat paneer or soya gives more protein for the same calories.")
     + f'<span style="font-size: 13px; color: {MUTED}">Meal</span>' + chips(["Breakfast", "Lunch", "Snack", "Dinner"], 3),
     footer=btnrow(btn("Added", "Add to Dinner")))

# 11 Added to meal (Food with toast)
page("Added", "Added to meal",
     header(None, "", "Mon 21/12/2026", "Food")
     + card(row(f'<span style="{HG}; font-size: 24px">1,545</span> <span style="color: {MUTED}; font-weight: 500">/ 2,000 kcal</span>', "", "455 left", rcolor=ACC)
            + grid(4, *[f'<div style="display: flex; flex-direction: column; gap: 5px"><div style="height: 6px; background: #2A2E35; border-radius: 3px"><div style="height: 6px; border-radius: 3px; width: {w}; background: {c}"></div></div><span style="font-size: 12px; font-weight: 600">{n}</span><span style="font-size: 12px; color: {MUTED}">{v}</span></div>' for n, v, w, c in [("Protein", "111/150 g", "74%", "#5AA9FF"), ("Carbs", "120/190 g", "63%", "#FFA94D"), ("Fat", "63/60 g", "100%", "#F27BBF"), ("Fibre", "19/30 g", "63%", GOOD)]]))
     + card(row("Dinner", "", "305 kcal · 19 g P", rcolor=MUTED) + row("Paneer, full-fat", "100 g · just added", "305 kcal", "19 g P"))
     + card(row("Breakfast", "", "420 kcal · 32 g P", rcolor=MUTED) + row("Lunch", "", "610 kcal · 42 g P", rcolor=MUTED) + row("Snack", "", "210 kcal · 18 g P", rcolor=MUTED))
     + f'<div style="background: #F4F5F6; color: #0E0F11; border-radius: 14px; padding: 12px 14px; display: flex; justify-content: space-between; align-items: center; font-size: 14px; font-weight: 600">Added to Dinner · +305 kcal<a href="Portion.dc.html" style="color: #0E0F11; text-decoration: underline">Undo</a></div>',
     tab="Food")

# 12 Saved meals
meals = [("My usual breakfast", "3 eggs · 40 g oats · 200 ml milk", "420 kcal", "32 g P"), ("Post-workout", "Whey · banana", "209 kcal", "25 g P"),
         ("Dal-roti lunch", "Moong dal · 2 roti · curd · salad", "455 kcal", "20 g P"), ("Chicken dinner", "150 g chicken curry · rice 150 g · dal", "610 kcal", "45 g P")]
page("SavedMeals", "Saved meals",
     header("Food", "Back to food log", "One tap adds every item", "My meals")
     + "".join(f'<div style="background: {SURF}; border-radius: 16px; padding: 12px 14px; display: flex; align-items: center; gap: 12px"><div style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px"><span style="font-size: 15px; font-weight: 600">{n}</span><span style="font-size: 12px; color: {MUTED}">{s}</span><span style="font-size: 12px; color: #5AA9FF">{k} · {p}</span></div><a href="Added.dc.html" aria-label="Add {n}" style="width: 44px; height: 44px; border-radius: 12px; background: {ACC}; color: #0E0F11; display: flex; align-items: center; justify-content: center; font-size: 22px; font-weight: 700">+</a></div>' for n, s, k, p in meals)
     + hint("Save any meal from the food log with “Save as meal”. Edits to a saved meal don't change past days."),
     tab="Food")

# 13 Custom food
page("CustomFood", "Create custom food",
     header("AddFood", "Back to search", "Saved to your foods", "Create food")
     + field("Name", "Mom's rajma curry")
     + chips(["Per 100 g", "Per serving"], 1)
     + grid(2, field("Serving name", "1 katori"), field("Serving size", "150", "g"))
     + grid(2, field("Calories", "210", "kcal"), field("Protein", "9", "g"))
     + grid(3, field("Carbs", "28", "g"), field("Fat", "7", "g"), field("Fibre", "7", "g"))
     + f'<span style="font-size: 12px; color: {MUTED}; line-height: 1.4">Check: 4×protein + 4×carbs + 9×fat = 211 kcal ✓ (within 12%). Use a label or IFCT values where you can.</span>',
     footer=btnrow(btn("Portion", "Save food")))

# 14 Add measurement
sites = [("Waist (belly button)", "91.6", "91.4", "91.5"), ("Neck", "38.0", "38.0", "38.0"), ("Chest (nipple line)", "101.2", "100.8", "101.0"), ("Arm (flexed, right)", "34.5", "34.5", "34.5"), ("Thigh (mid, right)", "57.0", "57.2", "57.1")]
srow = "".join((div() if i else "") + f'<div style="display: grid; grid-template-columns: 1fr 58px 58px 58px; gap: 8px; align-items: center"><span style="font-size: 13px; font-weight: 600">{n}</span>' + "".join(f'<span style="height: 40px; border-radius: 10px; background: {FIELD}; display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 600">{v}</span>' for v in (a, b)) + f'<span style="text-align: right; {HG}; font-size: 15px; font-weight: 700; color: {ACC}">{m}</span></div>' for i, (n, a, b, m) in enumerate(sites))
page("AddMeasurement", "Add measurement",
     header("Progress", "Back to progress", "Sun 20/12/2026 · in cm", "Measurements")
     + card(f'<div style="display: grid; grid-template-columns: 1fr 58px 58px 58px; gap: 8px; font-size: 11px; color: {MUTED}; text-transform: uppercase; letter-spacing: 0.5px"><span>Site</span><span style="text-align: center">1st</span><span style="text-align: center">2nd</span><span style="text-align: right">Avg</span></div>' + srow)
     + hint("Measure each spot twice, tape flat but not tight, same time of day (Sunday morning). The app keeps the average."),
     footer=btnrow(btn("Charts", "Save measurements")))

# 15 Charts update / measurement saved
page("Charts", "Measurement saved",
     header("Progress", "Back to progress", "Saved · compared with your start, 14/12/2026", "Nice work")
     + grid(3, stat("Waist", "91.5", "▼ 2.5 cm", GOOD), stat("Arm", "34.5", "▲ 0.5 cm", GOOD), stat("Chest", "101.0", "± 0", MUTED))
     + card(label("Body-fat estimate") + row("US Navy tape formula", "Waist 91.5 · neck 38 · height 175", "≈ 22 %", rcolor=ACC)
            + f'<span style="font-size: 12px; color: {MUTED}; line-height: 1.4">± 3–4 %, and it usually reads low for South Asians. Use the trend, not the number.</span>')
     + card(label("Health markers") + row("Waist-to-height", "Aim under 0.50", "0.52", rcolor="#FFA94D") + row("Waist", "Aim under 90 cm", "91.5 cm", rcolor="#FFA94D"))
     + hint("Waist down and arms up while weight drops slowly = you're losing fat and building muscle."),
     footer=btnrow(btn("Progress", "View progress")))

# 16 Progress photos
def thumb(lbl): return f'<div style="aspect-ratio: 3 / 4; border-radius: 12px; background: #22262C; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; padding-bottom: 8px; gap: 6px"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#4A5058" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="6" r="3"/><path d="M7 21v-8l-2-2 3-3h8l3 3-2 2v8"/></svg><span style="font-size: 11px; color: {MUTED}">{lbl}</span></div>'
def photoset(date, sel):
    b = f"2px solid {ACC}" if sel else "2px solid transparent"
    return f'<div style="background: {SURF}; border-radius: 18px; padding: 12px; border: {b}; display: flex; flex-direction: column; gap: 8px"><div style="display: flex; justify-content: space-between; font-size: 13px"><span style="font-weight: 600">{date}</span><span style="color: {ACC if sel else MUTED}">{"Selected" if sel else "Relaxed + flexed"}</span></div>{grid(3, thumb("Front"), thumb("Side"), thumb("Back"))}</div>'
page("Photos", "Progress photos",
     header("Progress", "Back to progress", "Every 2nd Sunday · same light", "Photos",
            f'<a href="Photos.dc.html" style="height: 44px; padding: 0 14px; border-radius: 12px; background: {ACC}; color: #0E0F11; display: flex; align-items: center; font-weight: 700; font-size: 14px; white-space: nowrap; flex-shrink: 0">+ Take</a>')
     + photoset("Sun 20/12/2026", True) + photoset("Mon 14/12/2026 · start", True)
     + f'<span style="font-size: 12px; color: {MUTED}">Photos stay on this iPhone. They are never uploaded.</span>',
     footer=btnrow(btn("Compare", "Compare 2 dates")))

# 17 Compare
def big(lbl, date): return f'<div style="display: flex; flex-direction: column; gap: 6px"><div style="aspect-ratio: 3 / 4; border-radius: 16px; background: #22262C; display: flex; align-items: center; justify-content: center"><svg width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="#4A5058" stroke-width="1.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="6" r="3"/><path d="M7 21v-8l-2-2 3-3h8l3 3-2 2v8"/></svg></div><span style="font-size: 13px; font-weight: 600; text-align: center">{date}</span><span style="font-size: 12px; color: {MUTED}; text-align: center">{lbl}</span></div>'
page("Compare", "Compare photos",
     header("Photos", "Back to photos", "Front · relaxed", "Compare")
     + chips(["Front", "Side", "Back"], 0)
     + grid(2, big("80.0 kg · waist 94.0", "14/12/2026"), big("78.4 kg · waist 91.5", "20/12/2026"))
     + grid(3, stat("Weight", "−1.6", "kg", GOOD), stat("Waist", "−2.5", "cm", GOOD), stat("Days", "6"))
     + hint("Changes look small week to week. Compare 4–8 weeks apart to really see them."))

# 18 Weekly check-in
page("CheckIn", "Weekly check-in",
     header("Goals", "Back to goals", "Sun 03/01/2027 · weeks 2–3", "Weekly check-in")
     + grid(2, stat("Trend weight", "79.25 kg", "▼ 0.2 % a week", "#FFA94D"), stat("Food logged", "7 / 7 days", "avg 1,990 kcal", GOOD),
            stat("Waist", "91.5 cm", "no change", MUTED), stat("Maintenance", "≈ 2,330", "from your logs", MUTED))
     + card(label("Recommendation") + f'<span style="{HG}; font-size: 20px; font-weight: 700">Eat 150 kcal less</span>'
            + f'<span style="font-size: 14px; line-height: 1.45; color: #DCEFC0">Loss slowed to 0.2 % a week for 2 weeks while you logged every day and your waist stayed the same. Dropping to 1,850 kcal keeps you within the 500 kcal limit that protects muscle.</span>', bg="#1E2A12")
     + f'<span style="font-size: 12px; color: {MUTED}">Started creatine, been ill or eaten very salty food this week? Skip this change.</span>',
     footer=btnrow(btn("Goals", "Keep current", False), btn("Targets", "Accept")))

# 19 New targets
def tchg(n, a, b, note):
    col = ACC if a != b else MUTED
    return row(n, note, f'{a} → {b}' if a != b else a, rcolor=col)
page("Targets", "New targets",
     header("CheckIn", "Back to check-in", "From Mon 04/01/2027", "New targets")
     + card(tchg("Calories", "2,000", "1,850", "≈ 480 below maintenance") + div() + tchg("Protein", "150 g", "150 g", "≈ 2 g per kg · unchanged")
            + div() + tchg("Carbs", "190 g", "160 g", "most of the cut") + div() + tchg("Fat", "60 g", "57 g", "≥ 0.6 g per kg") + div() + tchg("Steps", "8,000", "8,000", "unchanged"))
     + hint("Deficit is now near the 500 kcal cap. If loss stalls again, the app will add steps instead of cutting more food.")
     + card(label("Next check-in") + row("Sun 10/01/2027", "Weigh daily · log at least 2 meals a day", "")),
     footer=btnrow(btn("Goals", "Done")))

# 20 Settings
def srow2(n, sub, right): return row(n, sub, right, rcolor=MUTED)
page("Settings", "Settings",
     header("Goals", "Back to goals", "Kaya", "Settings")
     + card(label("Training") + srow2("Program start", "Week 1 began", "Mon 14/12/2026") + srow2("Training days", "", "Mon–Sat") + srow2("Week pattern", "", "Alternating") + srow2("Dumbbell jump", "", "2.5 kg") + srow2("Check-in day", "", "Sunday"))
     + card(label("Reminders") + row("Workout", "06:30 on training days", toggle(True)) + row("Morning weigh-in", "07:00", toggle(True)) + row("Log meals", "21:00 if under 2 meals", toggle(False)))
     + card(label("Diet & data") + srow2("Diet type", "", "Non-veg") + srow2("Export data", "JSON + CSV", "›") + srow2("Import data", "", "›"))
     + f'<span style="font-size: 12px; color: {MUTED}; line-height: 1.4">General fitness information, not medical advice. Check with a doctor if you have a health condition.</span>',
     tab="Me")
print("ok")
