#!/bin/sh
# Builds src/assets/island.js from island.js. Needs: npm i three@0.188 esbuild (anywhere; pass that folder as $1)
D=${1:-.}
NODE_PATH="$D/node_modules" "$D/node_modules/.bin/esbuild" "$(dirname "$0")/island.js" --bundle --minify --format=iife --global-name=SalimIsland --target=es2020 --legal-comments=none --outfile="$(dirname "$0")/../src/assets/island.js"
