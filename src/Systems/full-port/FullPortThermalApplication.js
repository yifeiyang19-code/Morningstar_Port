/** One thermal application/ledger owner, with no scene writes.
 * Inject the v3 engine model and the real global-heat source. World ms only.
 */
const EPS_MS = 1e-7, THRESHOLD = .65, DOT_MS = 250;
const clamp = n => Math.max(0, Math.min(1, Number(n) || 0));
const copyBody = b => {
    if (!b || !Number.isFinite(b.x) || !Number.isFinite(b.y)) throw new TypeError('finite body x/y required');
    const width = b.width ?? 0, height = b.height ?? 0;
    if (![width,height].every(n => Number.isFinite(n) && n >= 0)) throw new TypeError('nonnegative finite body size required');
    return {x:b.x,y:b.y,width,height,enable:b.enable!==false};
};
const cutsSorted = cuts => cuts.sort((a,b)=>a-b).filter((v,i,rows)=>!i||v-rows[i-1]>1e-8);
const addRoot = (cuts,a,b,fa,fb,target=0) => {
    if (fa===fb) return;
    const f=(target-fa)/(fb-fa); if(f>1e-12&&f<1-1e-12) cuts.push(a+(b-a)*f);
};
const center = b => ({x:b.x+b.width/2,y:b.y+b.height/2});

/** Explicit map-owned global coverage: same center test as existing console heat.
 * These inputs are read-only data, not newly authored geometry.
 */
export function globalHeatScope({width,height,underground=[]}) {
    if (![width,height].every(n=>Number.isFinite(n)&&n>0)||!underground.every(r=>Array.isArray(r)&&r.length===4&&r.every(Number.isFinite))) throw new TypeError('valid world/underground bounds required');
    const excluded=underground.map(r=>[...r]);
    return {
        covers(body) {
            if(body.enable===false)return false;
            const p=center(body);
            return p.x>=0&&p.x<=width&&p.y>=0&&p.y<=height&&
                !excluded.some(([x,y,w,h])=>p.x>=x&&p.x<=x+w&&p.y>=y&&p.y<=y+h);
        },
        cuts(track,from,to) {
            const result=[], a=center(track.from), b=center(track.to);
            for(const [x,y,w,h] of [[0,0,width,height],...excluded]) {
                for(const edge of [x,x+w])addRoot(result,from,to,a.x,b.x,edge);
                for(const edge of [y,y+h])addRoot(result,from,to,a.y,b.y,edge);
            }
            return result;
        }
    };
}

/** Freeze the *current real device recipe* for one tick; do not invent a clock. */
export function globalHeatSource(heat,scope) {
    if(!scope||typeof scope.covers!=='function'||typeof scope.cuts!=='function')throw new TypeError('real global coverage/cuts required');
    const h=heat?{...heat}:null;
    if(h&&(![h.startedAt,h.riseMs,h.holdMs,h.coolMs,h.peak].every(Number.isFinite)||h.riseMs<=0||h.holdMs<0||h.coolMs<=0||h.peak<0||h.peak>1))throw new TypeError('valid current global heat recipe required');
    const temperatureAt=(body,time)=>{
        if(!h||!scope.covers(body))return 0;
        const age=time-h.startedAt;
        if(age<0)return 0;
        if(age<h.riseMs)return h.peak*age/h.riseMs;
        if(age<h.riseMs+h.holdMs)return h.peak;
        return clamp(h.peak*(1-(age-h.riseMs-h.holdMs)/h.coolMs));
    };
    return {
        temperatureAt,
        cuts(track,from,to) {
            const times=scope.cuts(track,from,to);
            if(h) {
                const relative=[0,h.riseMs,h.riseMs+h.holdMs,h.riseMs+h.holdMs+h.coolMs];
                if(h.peak>=THRESHOLD)relative.push(h.riseMs*THRESHOLD/h.peak,h.riseMs+h.holdMs+h.coolMs*(1-THRESHOLD/h.peak));
                for(const age of relative){const time=h.startedAt+age;if(time>from&&time<to)times.push(time);}
            }
            return times;
        }
    };
}

/** Recommended arbitration: higher local normalized q, engine wins exact ties.
 * One chosen source owns slowdown, damage and Boss cadence. S2 airflow is the
 * independent approved engine property, even while global is dominant.
 */
export function composeThermalSample(engine,globalTemperature,{airborne=false,character=true}={}) {
    const q=clamp(globalTemperature), global=q>engine.temperature;
    const source=global?'global':engine.active?'engine':null;
    const temperature=global?q:engine.temperature, active=temperature>0;
    return {
        source,zoneId:global?'GLOBAL':engine.zoneId,temperature,active,
        speed:character?(global?1-.9*q:engine.speed):1,
        damageRate:global?(q>=THRESHOLD?50:0):engine.damageRate,
        intervalMs:global?(q>=THRESHOLD?3000:0):engine.drainIntervalMs,
        bonus:global?0:engine.drainRateBonus,
        pause:active&&!global&&['S1','S4'].includes(engine.zoneId),
        upwardAcceleration:character&&airborne&&engine.active&&engine.zoneId==='S2'?120:0
    };
}

export default class FullPortThermalApplication {
    constructor(engine,{worldMs=engine?.worldMs??0}={}) {
        if(!engine?.enabled||typeof engine.sample!=='function'||typeof engine.trackCuts!=='function')throw new TypeError('enabled v3 engine required; keep legacy path separate');
        if(engine.snapshot().ledgers.length)throw new TypeError('adapter must exclusively own exposure; engine.update tracks must stay empty');
        if(!Number.isFinite(worldMs))throw new TypeError('finite initial world time required');
        this.engine=engine;this.offsetMs=worldMs-engine.worldMs;this.records=new Map();this.totalBonuses=new Map();this.destroyed=false;
    }
    sample(body,global,{airborne=false,character=true,atMs=this.engine.worldMs}={}) {
        const e=this.engine.sample(body,{atMs,airborne,character});
        return composeThermalSample(e,global.temperatureAt(body,atMs+this.offsetMs),{airborne,character});
    }
    split(track,from,to,global) {
        const at=time=>this.engine.bodyAt(track,(time-from)/(to-from));
        let cuts=cutsSorted([...this.engine.trackCuts(track,from,to),...global.cuts(track,from+this.offsetMs,to+this.offsetMs).map(t=>t-this.offsetMs)]);
        const finer=[...cuts];
        for(let i=1;i<cuts.length;i++) {
            const a=cuts[i-1],b=cuts[i],margin=(b-a)*1e-8,left=a+margin,right=b-margin;
            const difference=time=>global.temperatureAt(at(time),time+this.offsetMs)-this.engine.sample(at(time),{atMs:time}).temperature;
            addRoot(finer,left,right,difference(left),difference(right));
        }
        return cutsSorted(finer);
    }
    record(id,role) {
        if(!this.records.has(id))this.records.set(id,{id,role,remainderMs:0,totalEngineBonus:this.totalBonuses.get(id)??0,previous:null,source:null,zoneId:null});
        const row=this.records.get(id);if(row.role!==role)throw new TypeError('actor role cannot change within its ledger');return row;
    }
    consume(row,sample,ms,at,events) {
        row.source=sample.source;row.zoneId=sample.zoneId;
        const interval=row.role==='player'?(sample.damageRate?DOT_MS:0):row.role==='boss'?sample.intervalMs:0;
        if(!sample.active||!interval&&!(row.role==='boss'&&sample.pause)){row.remainderMs=0;return;}
        if(!interval)return;
        const settle=time=>{
            row.remainderMs=Math.max(0,row.remainderMs-interval);
            if(row.role==='player')events.push({kind:'thermal-player-dot',objectId:row.id,source:sample.source,zoneId:sample.zoneId,amount:sample.damageRate*interval/1000,dot:true,worldMs:time+this.offsetMs});
            else if(sample.source==='global')events.push({kind:'global-heat-environment-hit',objectId:row.id,source:'全港高温',intervalMs:interval,remainderMs:row.remainderMs,worldMs:time+this.offsetMs});
            else {
                row.totalEngineBonus+=sample.bonus;
                this.totalBonuses.set(row.id,row.totalEngineBonus);
                events.push({kind:'engine-boss-dissipation',objectId:row.id,zoneId:sample.zoneId,intervalMs:interval,addedRate:sample.bonus,totalRate:row.totalEngineBonus,remainderMs:row.remainderMs,worldMs:time+this.offsetMs,cycleId:this.engine.cycleId});
            }
        };
        while(row.remainderMs+EPS_MS>=interval)settle(at);
        let left=ms,cursor=at;
        while(left>0){const step=Math.min(left,interval-row.remainderMs);row.remainderMs+=step;cursor+=step;left=Math.max(0,left-step);if(row.remainderMs+EPS_MS>=interval)settle(cursor);}
    }
    clearTransient(){const ids=[...this.records.keys()];this.records.clear();return ids;}
    update(deltaMs,{actors=[],global,paused=false,inspection=false,combatEnabled=true}={}) {
        if(!Number.isFinite(deltaMs)||deltaMs<0)throw new TypeError('finite nonnegative world delta required');
        if(this.destroyed)return {events:[],samples:[],cleanupActorIds:[],advancedMs:0};
        if(!global||typeof global.temperatureAt!=='function'||typeof global.cuts!=='function')throw new TypeError('explicit global source required, including idle');
        const seen=new Set();
        const tracks=actors.map(actor=>{
            if(!actor||typeof actor.id!=='string'||!actor.id||seen.has(actor.id)||!['player','boss','other'].includes(actor.role))throw new TypeError('unique actor id and valid role required');
            if(this.records.has(actor.id)&&this.records.get(actor.id).role!==actor.role)throw new TypeError('actor role cannot change within its ledger');
            seen.add(actor.id);const to=copyBody(actor.to??actor.body),previous=this.records.get(actor.id)?.previous;
            const from=copyBody(actor.from??previous??to);return {...actor,from,to};
        });
        if(seen.size>64)throw new RangeError('thermal actor capacity exceeded');
        if(new Set([...this.totalBonuses.keys(),...tracks.filter(t=>t.role==='boss').map(t=>t.id)]).size>64)throw new RangeError('permanent thermal bonus capacity exceeded');
        if(paused)return {events:[],samples:[],cleanupActorIds:[...this.records.keys()],advancedMs:0};
        if(inspection||!combatEnabled){const cleanupActorIds=this.clearTransient(),events=this.engine.update(deltaMs,{tracks:[]}).map(e=>({...e,worldMs:e.worldMs+this.offsetMs}));return {events,samples:[],cleanupActorIds,advancedMs:deltaMs};}
        const from=this.engine.worldMs,to=from+deltaMs,events=[],samples=[],cleanupActorIds=[];
        for(const [id] of this.records)if(!seen.has(id)){this.records.delete(id);cleanupActorIds.push(id);}
        for(const track of tracks) {
            const row=this.record(track.id,track.role);
            if(!deltaMs)this.consume(row,this.sample(track.to,global,{airborne:track.airborne,character:track.character}),0,from,events);
            else {
                const cuts=this.split(track,from,to,global);
                for(let i=1;i<cuts.length;i++){
                    const a=cuts[i-1],b=cuts[i],middle=(a+b)/2;
                    const sample=this.sample(this.engine.bodyAt(track,(middle-from)/deltaMs),global,{airborne:track.airborne,character:track.character,atMs:middle});
                    this.consume(row,sample,b-a,a,events);
                }
                this.consume(row,this.sample(track.to,global,{airborne:track.airborne,character:track.character,atMs:to}),0,to,events);
            }
            row.previous={...track.to};samples.push({objectId:track.id,role:track.role,...this.sample(track.to,global,{airborne:track.airborne,character:track.character,atMs:to})});
        }
        const modelEvents=this.engine.update(deltaMs,{tracks:[]}).map(e=>({...e,worldMs:e.worldMs+this.offsetMs}));
        // The effective sample already clears engine carry at its real end.
        // A still-active global owner must not lose time when a weaker engine ends.
        return {events:[...events,...modelEvents].sort((a,b)=>a.worldMs-b.worldMs),samples,cleanupActorIds,advancedMs:deltaMs};
    }
    snapshot(){return {destroyed:this.destroyed,records:[...this.records.values()].sort((a,b)=>a.id.localeCompare(b.id)).map(r=>({...r,previous:r.previous?{...r.previous}:null})),totalBonuses:[...this.totalBonuses].sort((a,b)=>a[0].localeCompare(b[0])).map(([id,amount])=>({id,amount})),engine:this.engine?.snapshot()??null};}
    destroy(){if(this.destroyed)return [];const ids=this.clearTransient();this.totalBonuses.clear();this.destroyed=true;this.engine=null;return ids;}
}
