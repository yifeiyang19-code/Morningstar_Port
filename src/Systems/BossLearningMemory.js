// Evidence uses encounter time, so pause, retry and time scaling remain coherent.
export default class BossLearningMemory {
  constructor(log,seed=613){this.log=log;this.seed=seed>>>0;this.entries=new Map();this.last=0;}
  advance(now){
    const factor=2**(-Math.max(0,now-this.last)/60000);this.last=now;
    for(const value of this.entries.values())value.score*=factor;
  }
  observe(key,now,context){
    this.advance(now);
    const value=this.entries.get(key)||{score:0,count:0};
    value.score=Math.min(6,value.score+1);value.count++;this.entries.set(key,value);
    this.log('learning-evidence',{key,score:+value.score.toFixed(3),count:value.count,...context});
  }
  score(key){return this.entries.get(key)?.score||0;}
  snapshot(){return Object.fromEntries([...this.entries].map(([k,v])=>[k,{score:+v.score.toFixed(3),count:v.count}]));}
  choose(candidates){
    this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;
    const roll=this.seed/4294967296,total=candidates.reduce((sum,c)=>sum+c.weight,0);
    let cursor=roll*total,chosen=candidates[candidates.length-1];
    for(const c of candidates){cursor-=c.weight;if(cursor<0){chosen=c;break;}}
    this.log('learning-decision',{roll:+roll.toFixed(6),candidates,memory:this.snapshot(),selected:chosen.kind});
    return chosen.kind;
  }
}
