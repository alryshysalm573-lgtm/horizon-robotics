#!/bin/sh
# يبني robot.js من source. يحتاج Node: npm i --no-save three@0.188 esbuild
cd "$(dirname "$0")" && rm -f robot.js scene-*.js
npx esbuild source/main.ts --bundle --splitting --format=esm --minify --target=es2022 --define:import.meta.env.DEV=false --entry-names=robot --chunk-names=scene-[hash] --outdir=. "$@"
