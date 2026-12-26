# Shared settings. Everything is built in $WORK and the result goes to dist/.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="${WORK:-$ROOT/work}"
DIST="${DIST:-$ROOT/dist}"
JOBS="${JOBS:-2}"
export EMCC_CORES="$JOBS" BINARYEN_CORES="$JOBS"
EMSDK_VERSION=4.0.10
SRC="$WORK/src"
mkdir -p "$SRC"
