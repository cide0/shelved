#!/bin/bash
# pack.sh <still> <name> <width> <height> [<frames> <part> [ms per frame] [quality]]   Width and height are the shelf pixels.
# out/<still>.png (and out/<frames>-00.png ...) become out/<name>.webp (and the animated one plus out/<name>-still.webp).
here=$(cd "$(dirname "$0")" && pwd)
docker run --rm --user "$(id -u):$(id -g)" -v "$here:/w" shelved-dev node /w/pack.mjs "$@"
