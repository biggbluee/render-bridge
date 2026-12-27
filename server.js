// Render Bridge: VPS menyajikan job, HP render WebCodecs, hasil upload balik ke VPS.
const http=require('http'),fs=require('fs'),path=require('path'),{execFile}=require('child_process');
const ROOT=__dirname, JOBS=path.join(ROOT,'jobs'), RESULTS=path.join(ROOT,'results'), PORT=8790;
fs.mkdirSync(RESULTS,{recursive:true});
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.mp3':'audio/mpeg','.wav':'audio/wav','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.mp4':'video/mp4'};
function send(res,code,body,type){res.writeHead(code,{'Content-Type':type||'application/json','Cache-Control':'no-store'});res.end(body);}
function listJobs(){try{return fs.readdirSync(JOBS).filter(d=>fs.existsSync(path.join(JOBS,d,'index.html'))).map(d=>{let meta={};try{meta=JSON.parse(fs.readFileSync(path.join(JOBS,d,'job.json'),'utf8'))}catch(e){}return{id:d,title:meta.title||d,desc:meta.desc||''}})}catch(e){return[]}}
function listResults(){try{return fs.readdirSync(RESULTS).filter(f=>f.endsWith('.json')).sort().reverse().map(f=>{try{return JSON.parse(fs.readFileSync(path.join(RESULTS,f),'utf8'))}catch(e){return null}}).filter(Boolean)}catch(e){return[]}}
const server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://x');
  if(u.pathname==='/api/jobs')return send(res,200,JSON.stringify(listJobs()));
  if(u.pathname==='/api/results')return send(res,200,JSON.stringify(listResults()));
  if(u.pathname==='/upload'&&req.method==='POST'){
    const job=(u.searchParams.get('job')||'job').replace(/[^a-zA-Z0-9_-]/g,'');
    const ts=new Date().toISOString().replace(/[:.]/g,'-');
    const name=`${job}-${ts}.mp4`, file=path.join(RESULTS,name);
    const out=fs.createWriteStream(file); let size=0;
    req.on('data',c=>{size+=c.length;if(size>600*1024*1024){req.destroy();out.destroy();fs.unlink(file,()=>{});}});
    req.pipe(out);
    out.on('finish',()=>{
      execFile('ffprobe',['-v','error','-show_entries','format=duration,size','-show_entries','stream=codec_name,width,height,r_frame_rate','-of','json',file],(err,stdout)=>{
        let probe=null;try{probe=JSON.parse(stdout)}catch(e){}
        const info={file:name,job,size,uploadedAt:new Date().toISOString(),probeOk:!err&&!!probe,probe};
        fs.writeFileSync(file.replace(/\.mp4$/,'.json'),JSON.stringify(info,null,2));
        console.log('UPLOAD',name,size,'probeOk',info.probeOk);
        send(res,200,JSON.stringify(info));
      });
    });
    out.on('error',e=>send(res,500,JSON.stringify({error:String(e)})));
    return;
  }
  let p=u.pathname==='/'?'/index.html':u.pathname;
  const file=path.normalize(path.join(ROOT,p));
  if(!file.startsWith(ROOT)||!fs.existsSync(file)||fs.statSync(file).isDirectory())return send(res,404,'{"error":"not found"}');
  send(res,200,fs.readFileSync(file),MIME[path.extname(file)]||'application/octet-stream');
});
server.listen(PORT,'0.0.0.0',()=>console.log('render-bridge listening',PORT));
