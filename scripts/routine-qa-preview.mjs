// CI-only smoke for the exact 33.76 build. Use an undeployed Workers Version.
// No route, binding, production code, preview setting, or credential is changed.
// Only fixed, fictional lines are evaluated. There is no arbitrary prompt input.
import {readFile} from 'node:fs/promises';
import {randomBytes,createHash} from 'node:crypto';
import {deploymentMetadata} from './deploy-worker.mjs';

const host='moj-planer-api.yd7ynvj864.workers.dev', path='/workers/scripts/moj-planer-api';
const {CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:token}=process.env;
if(!/^[a-f0-9]{32}$/i.test(account)||!token)throw Error('Missing CI configuration');
async function cf(suffix,body){
 const req=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+suffix,{redirect:'error',headers:{Authorization:'Bearer '+token},method:body?'POST':'GET',body,signal:AbortSignal.timeout(30000)});
 const resp=await req.json().catch(()=>({}));
 if(!req.ok||resp.success!==true)throw Error('Cloudflare '+req.status+' '+(resp.errors?.[0]?.code||''));
 return resp.result
}
const live=async()=>await (await fetch('https://'+host+'/api-info',{redirect:'error',cache:'no-store'})).json();
const prod=await live();
const code=await readFile('worker.js','utf8');
if(prod.buildId!=='972ec6628b0cb53d'||!prod.requiresAccess||createHash('sha256').update(code.replace(/const BUILD_ID="[^"]*";/,'const BUILD_ID="development";')).digest('hex').slice(0,16)!==prod.buildId)throw Error('Different release');
if((await cf('/workers/subdomain')).subdomain!=='yd7ynvj864')throw Error('Unexpected account');
const routing=await cf(path+'/subdomain');
if(routing.previews_enabled!==true)throw Error('No preview enabled. No settings changed.');
const safe=deploymentMetadata(await cf(path+'/settings'));
const alias='routinecheck-'+randomBytes(5).toString('hex');
const url='https://'+alias+'-'+host+'/check';
const expires=Date.now()+600000, auth=randomBytes(32).toString('hex');
const digest=createHash('sha256').update('Bearer '+auth).digest('hex');
const fixtures=[
 ['A',[
 'Wstaję o ósmej, o dziewiątej śniadanie, o dziesiątej witamina. Po śniadaniu angielski przez pół godziny. W południe pół godziny ćwiczeń, później koło trzeciej chcę przez pół godziny czytać.',
 'Jeszcze nie wiem ile trwa śniadanie, ustalmy to później. Ten plan jest tylko na dni wolne.',
 'Zmiana, zamiast pół godziny ćwiczeń chcę pływać 45 minut o dwunastej. Po pływaniu telefon do kolegi.',
 'Wracam do śniadania. Zajmuje dwadzieścia minut i zaraz potem angielski. Jednak angielski tylko kwadrans.',
 'Czytanie przenieś na siedemnastą. To już wszystko, pokaż szkic.']],
 ['B',[
 'Pracuję na zmiany, grafik poznaję z tygodnia na tydzień. Kiedy mam nockę od 22 do 6, około trzeciej chcę czytać przez kwadrans, a po powrocie do domu chcę się porozciągać.',
 'Rozciąganie dziesięć minut, bez ustalania godziny. Nie pytaj o daty. Na poranne zmiany zamiast tego chcę spacer przez pół godziny po pracy.',
 'Nie, na rannej zmianie spacer jednak przed pracą. Nocki zostają bez zmian. Pokaż plan.']]
];
// The entry point is just an expiring test runner. No production request handler or
// ability to supply prompts. Run once from this job, no retry after paid POST.
async function suite(request,env){
 const deny=()=>new Response(null,{status:404});
 if(request.url!==expectedUrl||Date.now()>expiry||!['GET','POST'].includes(request.method))return deny();
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(request.headers.get('authorization')||'')));
 let mismatch=0;
 for(let i=0;i<32;i++)mismatch|=hash[i]^parseInt(expectedDigest.slice(i*2,i*2+2),16);
 if(mismatch!==0)return deny();
 if(request.method==='GET')return Response.json({ready:BUILD_ID});
 let count=0;
 const results=[];
 for(const [id,lines] of examples){
  let draft=null,recent=[];
  for(const text of lines){
   if(Date.now()>expiry||count>=8)break;
   count++;
   try{
    const context=routineContext({text,draft,recent,routineVersion:2,timeZone:'Europe/Warsaw'});
    await quotaReserve(env);
    const res=await routineTurn(env,context,text,false);
    draft=res.draft;
    const {reply,repeat,issues,items,conflicts,mode}=draft;
    const rows=items.map(({id,name,start,timing,minutes,after,immediateAfter,repeat,dayOffset,calculated})=>[id,name,start,timing,minutes,after,immediateAfter,repeat,dayOffset,calculated]);
    results.push({id,count,reply,mode,repeat,rows,issues,conflicts,metrics:res.metrics});
    recent.push({user:text,reply});
    while(recent.length>4||JSON.stringify(recent).length>12000)recent.shift();
   }catch(e){
    results.push({id,count,error:e instanceof PlannerApiError?e.code:'test_failed'});
    if(e.code!=='routine_invalid')return Response.json(results);
    break;
   }
  }
 }
 return Response.json(results);
}
const prefix=code.slice(0,code.indexOf('export default {'));
if(!prefix.includes('async function routineTurn('))throw Error('No routine engine');
const worker=prefix+'\nconst expectedUrl='+JSON.stringify(url)+', expiry='+expires+', expectedDigest='+JSON.stringify(digest)+', examples='+JSON.stringify(fixtures)+';\n'+suite.toString()+'\nexport default {fetch:suite};';
const metadata={main_module:'worker.js',bindings:safe.bindings,keep_bindings:safe.keep_bindings,compatibility_date:safe.compatibility_date,compatibility_flags:safe.compatibility_flags||[],annotations:{'workers/alias':alias,'workers/message':'Synthetic routines QA only, expires in 10 minutes. Do not deploy.'}};
const body=new FormData();
body.append('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}));
body.append('worker.js',new Blob([worker],{type:'application/javascript+module'}),'worker.js');
const before=await cf(path+'/deployments');
await cf(path+'/versions?bindings_inherit=strict',body);
const check=async()=>{
 if((await live()).buildId!==prod.buildId||JSON.stringify(before)!==JSON.stringify(await cf(path+'/deployments')))throw Error('Deployment changed');
};
await check();
const run=method=>fetch(url,{method,headers:{Authorization:'Bearer '+auth},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(method==='GET'?10000:390000)});
let ready=false;
for(let i=0;i<7;i++){
 const r=await run('GET').catch(()=>null);
 if(r?.ok&&(await r.json()).ready===prod.buildId){ready=true;break}
 await new Promise(resolve=>setTimeout(resolve,3000));
}
if(!ready)throw Error('Authenticated preview unavailable, no model calls');
console.log('Verified isolated preview. Starting one batch.');
const r=await run('POST');
if(!r.ok)throw Error('Preview status '+r.status+', no retry');
for(const result of await r.json())console.log('ROUTINE_QA '+JSON.stringify(result));
await check();
console.log('Production deployment unchanged.');
