import json, sys, os

out = sys.argv[1]
os.makedirs(out, exist_ok=True)

# id, name, primary, secondary, equipment, mechanic, easier, harder
E = [
 ("knee_pushup","Knee push-up","chest",["triceps","front_delts"],"bodyweight","compound",None,"pushup"),
 ("pushup","Push-up","chest",["triceps","front_delts"],"bodyweight","compound","knee_pushup","machine_chest_press"),
 ("machine_chest_press","Machine chest press","chest",["triceps","front_delts"],"machine","compound","pushup","db_bench_press"),
 ("db_bench_press","Dumbbell bench press","chest",["triceps","front_delts"],"dumbbell","compound","machine_chest_press","bb_bench_press"),
 ("bb_bench_press","Barbell bench press","chest",["triceps","front_delts"],"barbell","compound","db_bench_press","paused_bench_press"),
 ("paused_bench_press","Paused bench press","chest",["triceps","front_delts"],"barbell","compound","bb_bench_press",None),
 ("incline_machine_press","Incline machine press","chest",["front_delts","triceps"],"machine","compound",None,"incline_db_press"),
 ("incline_db_press","Incline dumbbell press","chest",["front_delts","triceps"],"dumbbell","compound","incline_machine_press","incline_bb_press"),
 ("incline_bb_press","Incline barbell press","chest",["front_delts","triceps"],"barbell","compound","incline_db_press",None),
 ("pec_deck","Pec-deck","chest",[],"machine","isolation",None,"cable_fly"),
 ("cable_fly","Cable fly","chest",[],"cable","isolation","pec_deck","db_fly"),
 ("db_fly","Dumbbell fly","chest",[],"dumbbell","isolation","cable_fly",None),
 ("assisted_dip","Assisted dip","chest",["triceps"],"machine","compound",None,"dip"),
 ("dip","Dip","chest",["triceps"],"bodyweight","compound","assisted_dip","weighted_dip"),
 ("weighted_dip","Weighted dip","chest",["triceps"],"bodyweight","compound","dip",None),
 ("lat_pulldown","Lat pulldown","back",["biceps"],"cable","compound",None,"assisted_pullup"),
 ("assisted_pullup","Assisted pull-up","back",["biceps"],"machine","compound","lat_pulldown","pullup"),
 ("pullup","Pull-up / chin-up","back",["biceps"],"bodyweight","compound","assisted_pullup","weighted_pullup"),
 ("weighted_pullup","Weighted pull-up","back",["biceps"],"bodyweight","compound","pullup",None),
 ("seated_cable_row","Seated cable row","back",["biceps","rear_delts"],"cable","compound",None,"chest_supported_row"),
 ("chest_supported_row","Chest-supported row","back",["biceps","rear_delts"],"machine","compound","seated_cable_row","one_arm_db_row"),
 ("one_arm_db_row","One-arm dumbbell row","back",["biceps","rear_delts"],"dumbbell","compound","chest_supported_row","bb_row"),
 ("bb_row","Barbell row","back",["biceps","rear_delts"],"barbell","compound","one_arm_db_row",None),
 ("face_pull","Face pull","rear_delts",["back"],"cable","isolation",None,None),
 ("reverse_pec_deck","Reverse pec-deck","rear_delts",["back"],"machine","isolation",None,None),
 ("machine_shoulder_press","Machine shoulder press","front_delts",["triceps","side_delts"],"machine","compound",None,"seated_db_ohp"),
 ("seated_db_ohp","Seated dumbbell shoulder press","front_delts",["triceps","side_delts"],"dumbbell","compound","machine_shoulder_press","bb_ohp"),
 ("bb_ohp","Standing barbell overhead press","front_delts",["triceps","side_delts"],"barbell","compound","seated_db_ohp",None),
 ("db_lateral_raise","Dumbbell lateral raise","side_delts",[],"dumbbell","isolation",None,"cable_lateral_raise"),
 ("cable_lateral_raise","Cable lateral raise","side_delts",[],"cable","isolation","db_lateral_raise","leanaway_lateral_raise"),
 ("leanaway_lateral_raise","Lean-away cable lateral raise","side_delts",[],"cable","isolation","cable_lateral_raise",None),
 ("cable_curl","Cable curl","biceps",[],"cable","isolation",None,"db_curl"),
 ("db_curl","Dumbbell curl","biceps",[],"dumbbell","isolation","cable_curl","ez_curl"),
 ("ez_curl","EZ-bar curl","biceps",[],"barbell","isolation","db_curl","bb_curl"),
 ("bb_curl","Barbell curl","biceps",[],"barbell","isolation","ez_curl",None),
 ("incline_db_curl","Incline dumbbell curl","biceps",[],"dumbbell","isolation","db_curl",None),
 ("bayesian_cable_curl","Bayesian cable curl","biceps",[],"cable","isolation","cable_curl",None),
 ("hammer_curl","Hammer curl","biceps",["forearms"],"dumbbell","isolation",None,None),
 ("rope_pushdown","Rope pushdown","triceps",[],"cable","isolation",None,"overhead_cable_ext"),
 ("overhead_cable_ext","Overhead cable triceps extension","triceps",[],"cable","isolation","rope_pushdown","skull_crusher"),
 ("skull_crusher","EZ-bar skull crusher","triceps",[],"barbell","isolation","overhead_cable_ext","close_grip_bench"),
 ("close_grip_bench","Close-grip bench press","triceps",["chest"],"barbell","compound","skull_crusher",None),
 ("leg_press","Leg press","quads",["glutes"],"machine","compound",None,"smith_squat"),
 ("goblet_squat","Goblet squat","quads",["glutes"],"dumbbell","compound",None,"back_squat"),
 ("smith_squat","Smith machine squat","quads",["glutes"],"machine","compound","leg_press","back_squat"),
 ("back_squat","Barbell back squat","quads",["glutes"],"barbell","compound","smith_squat","front_squat"),
 ("front_squat","Front squat","quads",["glutes"],"barbell","compound","back_squat",None),
 ("db_rdl","Dumbbell Romanian deadlift","hamstrings",["glutes","back"],"dumbbell","compound",None,"bb_rdl"),
 ("bb_rdl","Barbell Romanian deadlift","hamstrings",["glutes","back"],"barbell","compound","db_rdl","deadlift"),
 ("deadlift","Deadlift","hamstrings",["glutes","back","quads"],"barbell","compound","bb_rdl",None),
 ("split_squat","Split squat","quads",["glutes"],"dumbbell","compound",None,"walking_lunge"),
 ("walking_lunge","Walking lunge","quads",["glutes"],"dumbbell","compound","split_squat","bulgarian_split_squat"),
 ("bulgarian_split_squat","Bulgarian split squat","quads",["glutes"],"dumbbell","compound","walking_lunge",None),
 ("leg_extension","Leg extension","quads",[],"machine","isolation",None,None),
 ("leg_curl","Seated / lying leg curl","hamstrings",[],"machine","isolation",None,None),
 ("calf_raise","Standing calf raise","calves",[],"machine","isolation",None,None),
 ("dead_bug","Dead bug","abs",[],"bodyweight","isolation",None,"plank"),
 ("plank","Plank","abs",[],"bodyweight","isolation","dead_bug","side_plank"),
 ("side_plank","Side plank","abs",[],"bodyweight","isolation","plank","long_lever_plank"),
 ("long_lever_plank","Long-lever plank","abs",[],"bodyweight","isolation","side_plank",None),
 ("crunch","Crunch","abs",[],"bodyweight","isolation",None,"reverse_crunch"),
 ("reverse_crunch","Reverse crunch","abs",[],"bodyweight","isolation","crunch","cable_crunch"),
 ("cable_crunch","Cable crunch","abs",[],"cable","isolation","reverse_crunch",None),
 ("captains_chair_knee_raise","Captain's-chair knee raise","abs",[],"machine","isolation",None,"hanging_knee_raise"),
 ("hanging_knee_raise","Hanging knee raise","abs",[],"bodyweight","isolation","captains_chair_knee_raise","hanging_leg_raise"),
 ("hanging_leg_raise","Hanging leg raise","abs",[],"bodyweight","isolation","hanging_knee_raise","toes_to_bar"),
 ("toes_to_bar","Toes-to-bar","abs",[],"bodyweight","isolation","hanging_leg_raise",None),
 ("ab_wheel_knees","Ab wheel (from knees)","abs",[],"other","isolation",None,"ab_wheel_full"),
 ("ab_wheel_full","Ab wheel (full)","abs",[],"other","isolation","ab_wheel_knees",None),
 ("pallof_press","Pallof press","abs",[],"cable","isolation",None,None),
]
ids = {e[0] for e in E}
ex = []
for i,n,p,s,eq,m,ez,hd in E:
    assert ez is None or ez in ids, ez
    assert hd is None or hd in ids, hd
    ex.append({"id":i,"name":n,"primary_muscle":p,"secondary_muscles":s,"equipment":eq,"mechanic":m,"easier_id":ez,"harder_id":hd,"is_time_based": i in ("plank","side_plank","long_lever_plank")})
json.dump({"version":1,"exercises":ex}, open(f"{out}/exercises.json","w"), indent=1)

def X(eid, sets, rmin, rmax, rir, rest, prog="double"):
    assert eid in ids, eid
    return {"exercise_id":eid,"sets":sets,"rep_min":rmin,"rep_max":rmax,"target_rir":rir,"rest_sec":rest,"progression":prog}

programs = [
 {"id":"beginner_alt","name":"Beginner: alternating full-body / two-body-part weeks","level":"beginner","days_per_week":6,
  "notes":"Mon-Sat, Sunday rest. Odd weeks = full-body week, even weeks = split week. Weeks 1-4 RIR 3-4; weeks 5-12 RIR 1-3. Full-body weeks alternate A-B-A then B-A-B.",
  "week_pattern":[
   {"week":"odd","label":"Full-body week","schedule":{"mon":"fb_a|fb_b","tue":"cardio_core","wed":"fb_b|fb_a","thu":"cardio_core","fri":"fb_a|fb_b","sat":"arms_abs_light","sun":"rest"},
    "rule":"first option on full-body weeks 1,5,9...; second option on weeks 3,7,11..."},
   {"week":"even","label":"Split week","schedule":{"mon":"split_chest_tri","tue":"split_back_bi","wed":"split_legs_abs","thu":"split_shoulders_abs","fri":"split_chest_tri_2","sat":"split_back_bi_2","sun":"rest"}}],
  "days":[
   {"id":"cardio_core","name":"Cardio + core","exercises":[X("dead_bug",3,8,12,3,45),X("side_plank",3,20,40,3,45)],"cardio":{"kind":"liss","minutes":[30,40],"modes":["incline walk","bike"]}},
   {"id":"arms_abs_light","name":"Arms + abs (light)","exercises":[X("cable_curl",3,12,15,3,60),X("rope_pushdown",3,12,15,3,60),X("hammer_curl",2,10,15,3,60),X("cable_crunch",3,10,15,2,60)]},
   {"id":"split_chest_tri","name":"Chest + Triceps","exercises":[X("machine_chest_press",3,8,12,2,120,"linear"),X("incline_db_press",3,8,12,2,120),X("pec_deck",3,12,15,2,75),X("rope_pushdown",3,10,15,2,75),X("overhead_cable_ext",2,10,15,2,75)]},
   {"id":"split_back_bi","name":"Back + Biceps","exercises":[X("lat_pulldown",3,8,12,2,120,"linear"),X("seated_cable_row",3,8,12,2,120),X("one_arm_db_row",2,10,12,2,90),X("cable_curl",3,10,15,2,75),X("hammer_curl",2,10,15,2,75)]},
   {"id":"split_legs_abs","name":"Legs + Abs","exercises":[X("leg_press",3,8,12,2,150,"linear"),X("db_rdl",3,8,12,2,150),X("leg_extension",2,12,15,2,75),X("leg_curl",2,12,15,2,75),X("calf_raise",3,10,15,2,60),X("captains_chair_knee_raise",3,8,15,2,60)]},
   {"id":"split_shoulders_abs","name":"Shoulders + Abs","exercises":[X("seated_db_ohp",3,8,12,2,120,"linear"),X("db_lateral_raise",3,12,20,2,60),X("face_pull",3,15,20,2,60),X("cable_crunch",3,10,15,2,60),X("plank",3,20,40,2,60)]},
   {"id":"split_chest_tri_2","name":"Chest + Triceps (2)","exercises":[X("db_bench_press",3,8,12,2,120),X("incline_machine_press",3,8,12,2,120),X("cable_fly",3,12,15,2,75),X("assisted_dip",2,8,12,2,90),X("overhead_cable_ext",2,10,15,2,75)]},
   {"id":"split_back_bi_2","name":"Back + Biceps (2)","exercises":[X("assisted_pullup",3,6,10,2,120),X("chest_supported_row",3,8,12,2,120),X("reverse_pec_deck",2,15,20,2,60),X("incline_db_curl",3,10,15,2,75),X("ez_curl",2,8,12,2,75)]},
   {"id":"fb_a","name":"Full Body A","exercises":[X("machine_chest_press",3,8,12,3,120,"linear"),X("lat_pulldown",3,8,12,3,120,"linear"),X("leg_press",3,8,12,3,150,"linear"),X("seated_db_ohp",2,8,12,3,90),X("cable_curl",2,10,15,2,75),X("rope_pushdown",2,10,15,2,75),X("plank",3,20,40,2,60)]},
   {"id":"fb_b","name":"Full Body B","exercises":[X("incline_db_press",3,8,12,3,120,"linear"),X("seated_cable_row",3,8,12,3,120,"linear"),X("db_rdl",3,8,12,3,150,"linear"),X("pec_deck",2,12,15,2,75),X("incline_db_curl",2,10,15,2,75),X("overhead_cable_ext",2,10,15,2,75),X("captains_chair_knee_raise",3,8,15,2,60)]}]},
 {"id":"intermediate_ul","name":"Upper / Lower","level":"intermediate","days_per_week":4,
  "notes":"Optional 5th day Arms+Abs. Deload every 5-6 weeks.",
  "days":[
   {"id":"ul_us","name":"Upper - Strength","exercises":[X("bb_bench_press",4,5,8,2,180),X("chest_supported_row",4,6,10,2,150),X("seated_db_ohp",3,6,10,2,120),X("pullup",3,6,10,2,150),X("ez_curl",3,8,12,1,90),X("close_grip_bench",3,6,10,2,120)]},
   {"id":"ul_ls","name":"Lower - Strength","exercises":[X("back_squat",4,5,8,2,180),X("bb_rdl",3,6,10,2,150),X("leg_curl",3,10,15,1,90),X("calf_raise",3,10,15,1,75),X("cable_crunch",3,10,15,1,75)]},
   {"id":"ul_uv","name":"Upper - Volume","exercises":[X("incline_db_press",3,8,12,2,120),X("cable_fly",3,12,15,1,75),X("lat_pulldown",3,10,12,2,120),X("one_arm_db_row",3,10,12,2,90),X("cable_lateral_raise",3,12,20,1,60),X("incline_db_curl",3,10,15,1,75),X("overhead_cable_ext",3,10,15,1,75)]},
   {"id":"ul_lv","name":"Lower - Volume","exercises":[X("leg_press",3,10,15,2,150),X("bulgarian_split_squat",3,8,12,2,120),X("leg_extension",3,12,15,1,75),X("leg_curl",3,12,15,1,75),X("hanging_leg_raise",3,8,15,1,75)]},
   {"id":"ul_arms","name":"Arms + Abs (optional)","exercises":[X("dip",3,8,12,1,120),X("bayesian_cable_curl",3,12,15,1,75),X("rope_pushdown",3,12,15,1,75),X("hammer_curl",2,10,15,1,75),X("ab_wheel_knees",3,8,12,1,75)]}]},
 {"id":"advanced_ppl","name":"Push / Pull / Legs x2","level":"advanced","days_per_week":6,
  "notes":"4-6 week blocks; add 1-2 sets/week to chest, arms, abs; RIR 3 -> 0; then deload.",
  "days":[
   {"id":"ppl_push_a","name":"Push A","exercises":[X("bb_bench_press",4,5,8,2,180),X("incline_db_press",3,8,12,2,120),X("pec_deck",3,12,15,1,75),X("cable_lateral_raise",4,12,20,1,60),X("overhead_cable_ext",3,10,15,1,75)]},
   {"id":"ppl_pull_a","name":"Pull A","exercises":[X("deadlift",3,4,6,2,180),X("weighted_pullup",3,6,10,2,150),X("chest_supported_row",3,8,12,2,120),X("face_pull",3,15,20,1,60),X("bb_curl",3,8,12,1,90)]},
   {"id":"ppl_legs_a","name":"Legs A","exercises":[X("back_squat",4,5,8,2,180),X("bb_rdl",3,8,10,2,150),X("leg_extension",3,12,15,1,75),X("calf_raise",4,10,15,1,75),X("ab_wheel_full",3,8,12,1,75)]},
   {"id":"ppl_push_b","name":"Push B","exercises":[X("seated_db_ohp",4,6,10,2,150),X("db_bench_press",3,8,12,2,120),X("weighted_dip",3,8,12,1,120),X("leanaway_lateral_raise",3,12,20,1,60),X("rope_pushdown",3,12,15,1,75)]},
   {"id":"ppl_pull_b","name":"Pull B","exercises":[X("lat_pulldown",4,10,12,2,120),X("one_arm_db_row",3,10,12,2,90),X("reverse_pec_deck",3,15,20,1,60),X("incline_db_curl",3,10,15,1,75),X("hammer_curl",3,10,15,1,75)]},
   {"id":"ppl_legs_b","name":"Legs B","exercises":[X("leg_press",4,10,15,2,150),X("bulgarian_split_squat",3,8,12,2,120),X("leg_curl",3,10,15,1,75),X("hanging_leg_raise",3,8,15,1,75),X("cable_crunch",3,10,15,1,75)]}]},
]
json.dump({"version":1,"programs":programs}, open(f"{out}/programs.json","w"), indent=1)

# name, category, basis, kcal, P, C, F, fibre, serving_name, serving_g, state, source, verified
F = [
 ("Chicken breast","meat","per100g",165,31,0,3.6,None,None,None,"cooked","USDA",1),
 ("Egg, whole","egg","perServing",72,6.2,0.4,4.8,None,"1 large egg",50,"cooked","USDA",1),
 ("Egg whites","egg","perServing",34,7.1,0.5,0.1,None,"2 whites",66,"cooked","USDA",1),
 ("Greek yogurt, nonfat","dairy","per100g",59,10.2,3.6,0.4,None,None,None,"na","USDA",1),
 ("Soya chunks","legume","per100g",345,52,33,0.5,None,None,None,"raw","LABEL",0),
 ("Paneer, full-fat","dairy","per100g",305,18.9,2.4,24.8,None,None,None,"na","IFCT2017",0),
 ("Moong dal","legume","per100g",348,24,60,1,None,None,None,"raw","NVIF",1),
 ("Masoor dal","legume","per100g",343,25,59,1,None,None,None,"raw","NVIF",1),
 ("Toor dal","legume","per100g",335,22,58,2,None,None,None,"raw","NVIF",1),
 ("Rajma","legume","per100g",346,23,61,1,None,None,None,"raw","NVIF",1),
 ("Roasted chana","legume","per100g",369,22,58,5,None,None,None,"na","NVIF",1),
 ("Whole wheat atta","grain","per100g",346,11.8,71.2,1.5,None,None,None,"raw","NVIF",1),
 ("Rice","grain","per100g",345,6.8,78.2,0.5,None,None,None,"raw","NVIF",1),
 ("Poha","grain","per100g",346,6.6,77.3,1.2,None,None,None,"raw","NVIF",1),
 ("Chapati / roti","grain","perServing",112,2.9,17.9,3.2,None,"1 medium",40,"cooked","LABEL",1),
 ("Milk, toned","dairy","per100g",58,3.1,4.7,3.0,None,"1 glass",200,"na","USDA",0),
 ("Curd / dahi","dairy","per100g",61,3.5,4.7,3.3,None,"1 katori",100,"na","USDA",0),
 ("Whey protein","supplement","perServing",120,24,3,1.5,None,"1 scoop",30,"na","LABEL",0),
 ("Tofu, firm","legume","per100g",144,17.3,2.8,8.7,2.3,None,None,"na","USDA",0),
 ("Fish, white (cod-type)","fish","per100g",105,22.8,0,0.9,None,None,None,"cooked","USDA",0),
 ("Oats","grain","per100g",389,16.9,66.3,6.9,10.6,None,None,"raw","USDA",0),
 ("Banana","fruit","per100g",89,1.1,22.8,0.3,2.6,"1 medium",118,"na","USDA",0),
 ("Peanut butter","fat","per100g",588,25,20,50,6,"1 tbsp",16,"na","USDA",0),
 ("Peanuts","nut","per100g",567,25.8,16.1,49.2,8.5,None,None,"raw","USDA",0),
 ("Almonds","nut","per100g",579,21.2,21.6,49.9,12.5,None,None,"raw","USDA",0),
 ("Ghee","fat","per100g",900,0,0,100,0,"1 tsp",5,"na","USDA",0),
 ("Cooking oil","fat","per100g",884,0,0,100,0,"1 tsp",5,"na","USDA",0),
 ("Besan (gram flour)","legume","per100g",387,22.4,57.8,6.7,10.8,None,None,"raw","USDA",0),
 ("Moong sprouts","legume","per100g",30,3,5.9,0.2,1.8,None,None,"raw","USDA",0),
 ("Rice, cooked","grain","per100g",130,2.7,28.2,0.3,0.4,"1 katori",150,"cooked","USDA",0),
 ("Idli","grain","perServing",58,2,12,0.2,None,"1 piece",40,"cooked","USER",0),
 ("Dosa, plain","grain","perServing",133,2.7,18.8,5.2,None,"1 medium",80,"cooked","USER",0),
]
foods = []
for (n,c,b,k,p,cb,f,fi,sn,sg,st,src,v) in F:
    calc = 4*p+4*cb+9*f
    foods.append({"name":n,"category":c,"basis":b,"kcal":k,"protein_g":p,"carbs_g":cb,"fat_g":f,"fibre_g":fi,
                  "serving_name":sn,"serving_g":sg,"state":st,"source":src,"verified":bool(v),
                  "check": None if abs(calc-k)/k<=0.12 else f"4P+4C+9F={round(calc)} vs kcal {k}"})
json.dump({"version":1,"note":"verified=false values must be checked against IFCT 2017 (nin.res.in) or USDA FoodData Central before relying on them. Dals/rice/atta/soya are RAW weights.","foods":foods}, open(f"{out}/foods.json","w"), indent=1)
print(len(ex), "exercises;", sum(len(d['exercises']) for p in programs for d in p['days']), "program slots;", len(foods), "foods")
for f in foods:
    if f["check"]: print("CHECK", f["name"], f["check"])
