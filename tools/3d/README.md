# Building the 3D man (`public/models/man.glb`)

The exercise view uses one rigged human, built with free tools. Blender is **not** needed to
run or build the app: the output is committed. Rebuild only when changing the body or the
muscle outlines.

## What it uses

- Blender 4.2 LTS (portable Linux build from blender.org; tested with 4.2.5).
- MPFB 2 (MakeHuman Plugin for Blender, GPL-3.0; used only as a build tool, nothing of it is
  shipped), from https://github.com/makehumancommunity/mpfb2 (tested with 2.0.18).
- The MakeHuman system assets pack, **CC0** (`makehuman_system_assets_cc0.zip`):
  body, skin, eyes, eyebrows, eyelashes, short hair, trainers.

## Steps (Linux / WSL)

```bash
T=/path/to/tools   # any scratch folder
cd "$T"
curl -fLO https://download.blender.org/release/Blender4.2/blender-4.2.5-linux-x64.tar.xz
tar -xf blender-4.2.5-linux-x64.tar.xz
curl -fL -o mpfb2.zip https://github.com/makehumancommunity/mpfb2/archive/refs/heads/master.zip
curl -fL -o mh_system_assets_cc0.zip http://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip
unzip -q mpfb2.zip

# A private Blender config, so your own Blender settings are untouched.
export BLENDER_USER_RESOURCES="$T/bconf"
mkdir -p "$T/bconf/extensions/user_default"
cp -r mpfb2-master/src/mpfb "$T/bconf/extensions/user_default/"
mkdir -p "$T/bconf/extensions/.user/user_default/mpfb/data"
(cd "$T/bconf/extensions/.user/user_default/mpfb/data" && unzip -q "$T/mh_system_assets_cc0.zip")

# If Blender reports missing libSM / libICE, apt-get download libsm6 libice6, dpkg -x them
# into a folder and add its usr/lib/x86_64-linux-gnu to LD_LIBRARY_PATH.

# From the repo root:
"$T/blender-4.2.5-linux-x64/blender" -b --factory-startup -noaudio \
  --python tools/3d/build_man.py -- "$PWD/public/models/man.glb"
```

This writes `public/models/man.glb` (≤ 3 MB, checked by a test) and
`public/models/man.zones.json` (muscle outlines).

## What the script does

1. Makes a young athletic man (MakeHuman macros), the `game_engine` rig, eyes, brows,
   lashes, short hair and trainers; bakes the body shape into one mesh.
2. Paints `COLOR_0` = (front-, back-, side-facing skin, gym shorts) and `COLOR_1` = each
   vertex's rest position. The app draws muscles per pixel by testing the rest position
   against the outlines in `man.zones.json` (one per muscle in the app's list of 13).
3. Outlines are measured from skin landmarks (MakeHuman's nipple group) and the rig's joints;
   each has its anatomical basis as a comment in `build_man.py`.
4. Shrinks textures (skin 1024 px, others 512 px), exports Draco-compressed GLB.
