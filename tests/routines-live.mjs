// Synthetic conversations, no user data. Stop on service/auth errors, never retry a paid turn.
const scenarios=[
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
const base='https://moj-planer-api.yd7ynvj864.workers.dev';
const info=await (await fetch(base+'/api-info',{redirect:'error'})).json();
if (info.buildId!=='972ec6628b0cb53d')throw Error('Different Worker, stop');
const send=async payload=>{
  const result=await fetch(base+'/routines',{method:'POST',redirect:'error',signal:AbortSignal.timeout(70000),
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+process.env.PLANNER_ACCESS_TOKEN},body:JSON.stringify(payload)});
  if(!result.ok)throw Error('Worker HTTP '+result.status);
  return result.json();
};
let total=0;
for(const [id,lines] of scenarios){
  let draft=null,recent=[];
  for(const text of lines){
    if (++total>8)throw Error('Budget');
    const start=Date.now();
    const res=await send({text,draft,recent,routineVersion:2,timeZone:'Europe/Warsaw'});
    draft=res.draft;
    const {reply,repeat,issues,items,conflicts,mode}=draft;
    const rows=items.map(({id,name,start,timing,minutes,after,immediateAfter,repeat,dayOffset,calculated})=>[id,name,start,timing,minutes,after,immediateAfter,repeat,dayOffset,calculated]);
    console.log('ROUTINE_QA '+JSON.stringify({id,total,ms:Date.now()-start,reply,mode,repeat,rows,issues,conflicts,metrics:res.metrics}));
    recent.push({user:text,reply});
    while(recent.length>4||JSON.stringify(recent).length>12000)recent.shift();
  }
}