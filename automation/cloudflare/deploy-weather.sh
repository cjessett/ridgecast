#!/usr/bin/env bash
# Run from a local terminal with a browser available for Wrangler OAuth.
set -euo pipefail
cd "$(dirname "$0")/../.."
node -e 'if(Number(process.versions.node.split(".")[0])<22)throw Error("Use Node.js 22 or newer")'
cfg=automation/cloudflare/wrangler.jsonc
wrangler=(npx --yes wrangler@4.177.0)
node --test test/cloudflare.test.js test/weather-cache.test.js test/live-worker.test.js
if ! "${wrangler[@]}" whoami --config "$cfg" 2>&1 | grep -F 'e5dae00d807468b9ce96b5e74cca0b74' >/dev/null; then
  "${wrangler[@]}" login
fi
"${wrangler[@]}" deploy --keep-vars --config "$cfg"
node automation/cloudflare/verify-live.mjs
node --input-type=module <<'JS'
import {setTimeout as wait} from 'node:timers/promises'
const url='https://ridgecast-worker.cjessett.workers.dev/weather/forecast/sb/blend'
for(let i=0;i<5;i++){
 const r=await fetch(url,{signal:AbortSignal.timeout(20000)})
 const state=r.headers.get('X-Ridgecast-Cache')
 console.log('Santa Barbara forecast',r.status,state)
 if(r.ok&&state==='HIT'){
  const {data,at}=await r.json()
  if(data?.[0]?.daily?.time?.length===7&&Number.isFinite(at)){
   console.log('Shared cache verified. Retrieved',new Date(at).toISOString())
   process.exit(0)
  }
 }
 await wait(4000)
}
throw Error('Worker deployed but a shared forecast hit was not verified.')
JS
