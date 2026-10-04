// Serves the existing formal map, adding only the new layer bootstrap in memory.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
function startPreview(port=8012){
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
    fs.readFile(file,(error,bytes)=>{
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
if(bossAiDiagnostic)bossAiGame.events.on('poststep',()=>{const s=bossAiGame.scene.getScene('FullPortScene');if(s?.ready&&s.cunning&&!s.cunningControls){s.cunningControls=true;installCunningPreviewControls(s,{diagnosticSinglePloy:bossAiSinglePloy});s.events.once('shutdown',()=>{s.cunningControls=false;});}});
window.__bossAi = { game:bossAiGame, scene:()=>bossAiGame.scene.getScene('FullPortScene') };`);
      }
      const type={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.png':'image/png','.jpg':'image/jpeg','.json':'application/json','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg','.webm':'video/webm'};
      res.writeHead(200,{'Content-Type':type[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);
    });
  });
  return new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>resolve(server));});
}
module.exports={startPreview};
if(require.main===module)startPreview(Number(process.argv[2])||8012).then(s=>console.log('Formal Boss AI preview: http://127.0.0.1:'+s.address().port+'/?scene=rework&area=west')).catch(e=>{console.error(e);process.exitCode=1;});