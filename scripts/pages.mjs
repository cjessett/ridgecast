import {mkdirSync,writeFileSync,copyFileSync} from 'node:fs'
import worker from '../worker/index.js'
mkdirSync('public',{recursive:true})
const template=await (await worker.fetch(new Request('https://localhost/'))).text()
const html=template.replace('<html lang="en">','<html lang="en" data-pages>').replace('src="/coast.webp"','src="./coast.webp"')
if(!html.includes('data-pages>')||!html.includes('./coast.webp'))throw Error('Static page not configured')
writeFileSync('public/index.html',html)
copyFileSync('src/coast.webp','public/coast.webp')

