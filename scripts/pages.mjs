import {mkdirSync,writeFileSync,copyFileSync} from 'node:fs'
import worker from '../worker/index.js'
mkdirSync('public',{recursive:true})
const template=await (await worker.fetch(new Request('https://localhost/'))).text()
const html=template.replace('<html lang="en">','<html lang="en" data-pages>').replace('src="/coast.webp"','src="./coast.webp"')
if(!html.includes('data-pages>')||!html.includes('./coast.webp'))throw Error('Static page not configured')
// Keep analytics out of the local development server and Cloudflare worker.
const analytics='<script src="./analytics.js?v=2" data-region="us" data-token="phc_t4ecomu3nupuv4F9cYzPM6UiEWQZX3pFB2dSBnpb5Fgr"></script>'
writeFileSync('public/index.html',html.replace('</body>',analytics+'</body>'))
copyFileSync('src/analytics.js','public/analytics.js')
copyFileSync('src/coast.webp','public/coast.webp')

