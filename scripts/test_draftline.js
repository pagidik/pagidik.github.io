'use strict';
const assert = require('node:assert/strict');
const {Race,track,dmax} = require('../portfolio/drive/circuit.js');

// Sample lane choices every 180 ms and drive using only drag, brake and
// boost. The same corner advisory is visible to a player on either route.
function driver(race) {
    const {cars,you,charge,firing} = race;
    const cue = race.cue();
    const traffic = cars.filter(c=>c!==you && Math.abs(c.s-you.s)<33);
    let best=Infinity, target=you.lane;
    for(let lane=-5;lane<=5;lane+=.5){
        let score=Math.abs(lane-you.lane)*.58+Math.abs(lane)*.075
            -Math.sign(race.track.curvature(you.s+8))*lane*.01;
        for(const c of traffic){
            const gap=c.s-you.s, offset=Math.abs(lane-c.lane);
            if(gap>0&&gap<20&&offset<2.9)score+=(20-gap)*.63*(c.speed>you.speed+1?.35:1);
            if(gap>-7&&gap<=0&&offset<2.9)score+=7;
            if(gap>18&&offset<1.56&&charge<.65)score-=1.3;
        }
        if(score<best){best=score;target=lane}
    }
    const blocked=traffic.some(c=>c.s>you.s&&c.s-you.s<15&&Math.abs(c.lane-you.lane)<2.55);
    const brake=!!cue?.slow;
    const boost=!brake&&(!cue||cue.distance<10)&&!blocked&&charge>(firing?.007:.18);
    return {target,brake,boost};
}
function lap(reverse,controls,interval=1) {
    const race=new Race(reverse);
    let input={}, rivalBraked=false;
    for(let i=0;i<6600&&!race.you.end;i++){
        if(i%interval===0)input=controls(race);
        const previous=race.you.s;
        race.step(.01,input);
        assert.ok(race.you.s>=previous);
        assert.ok(race.charge>=0&&race.charge<=1);
        if(race.cars[11].braking)rivalBraked=true;
        for(const c of race.cars){
            assert.ok(Number.isFinite(c.s)&&Math.abs(c.lane)<=dmax);
            for(let j=0;j<c.i;j++){
                const other=race.cars[j];
                if(Math.abs(c.lane-other.lane)<2.54-1e-7){
                    assert.ok(Math.abs(c.s-other.s)>=5.28-1e-7,'cars overlap');
                }
            }
        }
    }
    assert.ok(race.you.end>0&&rivalBraked);
    assert.equal(race.splits.length,3);
    assert.equal(race.splits[2],race.time);
    const finish=race.time;
    race.step(.01,{boost:true});
    assert.equal(race.time,finish);
    return race;
}
for(const reverse of [false,true]){
    const road=track(reverse);
    assert.equal(road.corners.length,6);
    assert.deepEqual(road.point(0),road.point(road.length));
    for(const corner of road.corners){
        assert.ok(corner.speed>=95&&corner.speed<=180);
        assert.equal(corner.side,Math.sign(road.curvature(corner.apex)));
    }
    const idle=lap(reverse,()=>({}));
    const weave=lap(reverse,r=>({steer:r.time%1.88<.94?1:-1,boost:r.time%4<2.8}));
    const skilled=lap(reverse,driver,18);
    assert.ok(weave.position>1&&idle.position>1);
    assert.equal(skilled.position,1);
    assert.ok(skilled.boostTime>1&&skilled.towTime>1&&skilled.brakeTime>1);
    assert.ok(skilled.time<weave.time);
    console.log(reverse?'Reverse':'Forward','idle',idle.position,'weaving',weave.position,
                'braking and passing',skilled.position,'in',skilled.time.toFixed(2),'seconds');
    skilled.reset();
    assert.equal(skilled.position,12);
    assert.equal(skilled.time,0);
    assert.equal(skilled.contacts,0);
    assert.equal(skilled.charge,.52);
    assert.ok(!skilled.lock&&!skilled.firing&&!skilled.draft);
}
for(let seed=1;seed<=50;seed++){
    let state=seed,until=0,input;
    const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
    lap(seed%2===0,r=>{
        if(r.time>=until){
            until+=.01+Math.floor(rand()*85)/100;
            input={steer:Math.floor(rand()*3)-1,boost:rand()<.48,brake:rand()<.1,target:rand()<.35?rand()*12-6:null};
        }
        return input;
    });
}
console.log('PASS: both routes, close racing, collisions, restart and finish times.');
