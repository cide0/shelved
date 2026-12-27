#!/bin/bash
# board.sh out/name.png:width:height...  See board.mjs.
here=$(cd "$(dirname "$0")" && pwd)
docker run --rm --user "$(id -u):$(id -g)" -v "$here:/w" -v "$here/../../frontend/src/assets:/a:ro" shelved-dev node /w/board.mjs "$@"
