#!/bin/zsh
# Builds scripts/cars/models/car_<type>.glb, the garage's parked cars, modeled by script in Blender (build_cars.py).
# The results are committed, so this only needs to run when the cars change; `npm run props` then turns them into
# kit pieces (scripts/kit/cars.mts). Needs Blender 4.2+ on the PATH (plain Blender, no add-ons).
#
#   scripts/cars/build.sh                       all six
#   ONLY=sedan,van scripts/cars/build.sh        some of them
#   PREVIEW=<dir> scripts/cars/build.sh         also renders four views of each car into <dir>
set -e
cd "$(dirname "$0")/../.."
ARGS=(scripts/cars/models)
[[ -n "$ONLY" ]] && ARGS+=(--only "$ONLY")
[[ -n "$PREVIEW" ]] && ARGS+=(--preview "$PREVIEW")
blender -b --python scripts/cars/build_cars.py -- "${ARGS[@]}" | grep -E "^car |Error|Traceback|line [0-9]" || true
ls -la scripts/cars/models
