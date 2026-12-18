// Resumable, finite import. Run with a dedicated data worktree in public/data.
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'

const read=()=>JSON.parse(readFileSync('public/data/flights.json','utf8'))
export async function backfill({state=read,collect,publish,now=Date.now,maxMs=3*3600000}){
 const deadline=now()+maxMs
 let batch=0
 while(true){
  const before=state()
  if(!before.archive?.years?.length)throw Error('Missing archive index')
  if(before.archive.complete)return batch
  const resume=Math.max(before.retryAfter||0,before.archive.retryAfter||0)
  if(resume>now())throw Error('Archive paused until '+new Date(resume).toISOString())
  if(now()>=deadline)throw Error('Time budget reached. Resume from the last published batch.')
  const progress=week=>JSON.stringify([week.archive.next,week.archive.dailyMonth,week.archive.versions])
  const previous=progress(before)
  await collect()
  await publish()
  const after=state()
  console.log('Checkpoint',++batch,'earliest',after.archive.first,'next',after.archive.next??'complete')
  if(!after.archive.complete&&progress(after)===previous&&Math.max(after.retryAfter||0,after.archive.retryAfter||0)<=now()){
   throw Error('Archive made no progress. Check the previous batch before resuming.')
  }
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(!process.env.XCONTEST_KEY)throw Error('Missing XCONTEST_KEY')
 const {XCONTEST_KEY,...env}=process.env
 const run=(cmd,args)=>execFileSync(cmd,args,{stdio:'inherit',env})
 await backfill({
  collect(){
   // Pick up weekly refreshes and cooldowns before each batch.
   run('git',['-C','public/data','fetch','--depth=1','origin','refs/heads/data'])
   run('git',['-C','public/data','switch','--detach','FETCH_HEAD'])
   execFileSync(process.execPath,['scripts/flights.mjs','--archive'],{stdio:'inherit'})
  },
  publish:()=>run('bash',['scripts/data-publish.sh','archive'])
 })
}