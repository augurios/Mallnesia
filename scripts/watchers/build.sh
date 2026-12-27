#!/bin/zsh
# Builds public/models/watchers/<look>.glb: the four watchers (MPFB + MakeHuman system assets, CC0, with blank faces,
# and the hoodie's hood modeled by script), each with its held poses (stand, sit45, sit50) authored over Quaternius'
# Universal Animation Library idle (CC0). The results are committed, so this only needs to run when they change.
#
#   scripts/watchers/build.sh [look ...]      (default: all four: shopper jacket hoodie guardlike)
#
# Needs what the guard's build needs (see scripts/guard/README.md): Blender 4.2+ with MPFB and the
# makehuman_system_assets pack, and the library at $UAL. Set KEEP=<dir> to keep the intermediate .blend and .glb files.
set -e
cd "$(dirname "$0")/../.."
UAL=${UAL:-"$HOME/Downloads/ual/ual1/Animation Library[Standard]/Godot/AnimationLibrary_Godot_Standard.glb"}
TMP=${KEEP:-$(mktemp -d)}
LOOKS=("$@")
(( $#LOOKS )) || LOOKS=(shopper jacket hoodie guardlike)
mkdir -p public/models/watchers
for look in $LOOKS; do
  if [[ $look == guardlike ]]; then
    # the guard himself, with the blank face
    blender -b --python scripts/guard/build_guard.py -- "$TMP/$look.glb" "$TMP/$look.blend" --faceless | grep -E "lifted|blank face|hidden|cap fitted|exported|Error|Traceback|line [0-9]" || true
    rig=guard
  else
    blender -b --python scripts/watchers/build_watcher.py -- $look "$TMP/$look.glb" "$TMP/$look.blend" | grep -E "lifted|blank face|hidden|hood:|cloth|exported|Error|Traceback|line [0-9]" || true
    rig=$look
  fi
  blender -b "$TMP/$look.blend" --python scripts/guard/retarget.py -- "$UAL" "$TMP/${look}_anim.glb" --rig $rig --clips Idle_Loop:idle --post scripts/watchers/poses.py | grep -E "baked|sit|stand|poses|exported|unmapped|Error|Traceback|line [0-9]" || true
  node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/guard/finish.mts "$TMP/${look}_anim.glb" public/models/watchers/$look.glb
done
ls -la public/models/watchers
[[ -z "$KEEP" ]] && rm -rf "$TMP"
true
