// Serves the existing formal map, adding only the new layer bootstrap in memory.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const {execFileSync}=require('node:child_process');
function startPreview(port=8012,{nativeRoot=null,nativeRef='HEAD'}={}){
  let base=root,nativeRevision=null,nativeCode=null;
  if(nativeRoot){
    base=path.resolve(nativeRoot);
    nativeRevision=execFileSync('git',['rev-parse','--verify','--end-of-options',nativeRef+'^{commit}'],{cwd:base,encoding:'utf8'}).trim();
    const tracked=execFileSync('git',['ls-tree','-r','--name-only',nativeRevision,'src','index.html'],{cwd:base,encoding:'utf8'}).trim().split(/\r?\n/);
    nativeCode=new Map(tracked.filter(name=>name==='index.html'||name.endsWith('.js')||name.endsWith('.mjs')).map(name=>[name,execFileSync('git',['show',nativeRevision+':'+name],{cwd:base,maxBuffer:8*1024*1024})]));
    if(!nativeCode.has('src/Systems/full-port/FullPortBossAPI.js'))throw Error('Native preview requires the committed public Boss API.');
  }
  const layoutRevision=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
  const dependency={layoutRoot:root,layoutRevision,nativeRoot:base,nativeRevision,committedNativeCodeOnly:!!nativeCode};
  const server=http.createServer((req,res)=>{
    if(req.method==='POST'&&req.url.startsWith('/__boss_ai_artifact/')){
      const name=decodeURIComponent(req.url.split('/').pop());
      if(!/^[a-zA-Z0-9_-]+\.(json|png|webm)$/.test(name)){res.writeHead(400).end('Invalid artifact name');return;}
      const chunks=[];let size=0;req.on('data',chunk=>{size+=chunk.length;if(size>50000000)req.destroy();else chunks.push(chunk);});
      req.on('end',()=>{const folder=path.join(root,'artifacts','boss-ai');fs.mkdirSync(folder,{recursive:true});const file=path.join(folder,name);fs.writeFileSync(file,Buffer.concat(chunks));res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({path:file}));});return;
    }
    let file;try{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);file=path.resolve(root,'.'+pathname);}catch{res.writeHead(400).end();return;}
    if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
    if(file===root)file=path.join(root,'index.html');
    const relative=path.relative(root,file).replaceAll(path.sep,'/');
    const layered=relative.startsWith('src/Systems/boss-ai/');
    const serve=(error,bytes)=>{
      if(error){res.writeHead(404).end();return;}
      let data=bytes;
      if(file===path.join(root,'src','main.js')){
        const marker='new Phaser.Game(config);',source=bytes.toString('utf8');
        if(source.split(marker).length!==2){res.writeHead(500).end('Preview bootstrap marker changed');return;}
        data=source.replace(marker,`const bossAiParams = new URLSearchParams(location.search);
const bossAiDiagnostic = bossAiParams.get('debug')==='1' && bossAiParams.get('cunningPhase')==='II';
const bossAiSinglePloy = bossAiParams.get('cunningMode')!=='core-live';
const bossAiLanguage = bossAiParams.get('lang')==='en'?'en':'zh';
if(bossAiDiagnostic)config.fps={...config.fps,forceSetTimeOut:true};
const bossAiGame = new Phaser.Game(config);
import { installCunningGame } from './Systems/boss-ai/CunningBootstrap.js';
installCunningGame(bossAiGame, bossAiDiagnostic?{phaseOverride:()=> 'II',diagnosticSinglePloy:bossAiSinglePloy,language:bossAiLanguage}:{language:bossAiLanguage});
import { installCunningPreviewControls } from './Systems/boss-ai/CunningPreviewControls.js';
window.__bossAiPreviewDependency = ${JSON.stringify(dependency)};
if(bossAiDiagnostic)bossAiGame.events.on('poststep',()=>{const s=bossAiGame.scene.getScene('FullPortScene');if(s?.ready&&s.cunning&&!s.cunningControls){s.cunningControls=true;installCunningPreviewControls(s,{diagnosticSinglePloy:bossAiSinglePloy});s.events.once('shutdown',()=>{s.cunningControls=false;});}});
window.__bossAi = { game:bossAiGame, scene:()=>bossAiGame.scene.getScene('FullPortScene') };`);
      }
      const type={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.png':'image/png','.jpg':'image/jpeg','.json':'application/json','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg','.webm':'video/webm'};
      res.writeHead(200,{'Content-Type':type[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);
    };
    if(nativeCode&&!layered&&(relative==='index.html'||relative.startsWith('src/'))){
      const bytes=nativeCode.get(relative);serve(bytes?null:Error('Not in pinned native commit'),bytes);return;
    }
    const baseFile=nativeCode&&!layered?path.join(base,relative):file;
    fs.readFile(baseFile,(error,bytes)=>{if(error&&baseFile!==file)fs.readFile(file,serve);else serve(error,bytes);});
  });
  return new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>resolve(server));});
}
module.exports={startPreview};
if(require.main===module)startPreview(Number(process.argv[2])||8012,{nativeRoot:process.argv[3]||null,nativeRef:process.argv[4]||'HEAD'}).then(s=>console.log('Formal Boss AI preview: http://127.0.0.1:'+s.address().port+'/?scene=rework&area=west')).catch(e=>{console.error(e);process.exitCode=1;});
