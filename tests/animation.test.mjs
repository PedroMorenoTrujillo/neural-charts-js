import test from 'node:test';
import assert from 'node:assert/strict';
import {chartMotion} from '../dist/animation.js';
test('animation shares a live media query across chart lifetimes without adding listeners',()=>{
  let queries=0,animations=0,cancels=0;
  const preference={matches:false},window={matchMedia:()=>{queries++;return preference}};
  const geometry={animate:(frames)=>{
    assert.equal(frames[0].clipPath,'inset(0 100% 0 0)');
    animations++;
    return {cancel(){cancels++;}};
  }};
  const target={animate:geometry.animate,querySelector:()=>({querySelector:()=>geometry})};
  const frame=()=>({family:'line',observations:[{}]});
  const options={animation:{enabled:true,duration:100}};
  for(let i=0;i<100;i++){const motion=chartMotion(window,target,frame);motion.apply(options,true);motion.destroy();motion.apply(options,true);}
  assert.equal(queries,1);assert.equal(animations,100);assert.equal(cancels,100);
  preference.matches=true;const next=chartMotion(window,target,frame);next.apply(options,true);assert.equal(animations,100);
  preference.matches=false;next.apply(options,true);assert.equal(animations,101);next.destroy();assert.equal(cancels,101);assert.equal(queries,1);
});

test('Gantt zoom and pan animate the plot geometry while the chart layout stays fixed', () => {
  const animations = [];
  const geometry = {animate(frames, timing) { animations.push({frames, timing}); return {cancel() {}}; }};
  const target = {animate() { throw Error('The whole chart should stay fixed'); }, querySelector() {
    return {querySelector: () => geometry};
  }};
  const window = {matchMedia: () => ({matches: false})};
  const options = {animation: {enabled: true}};
  let frame = {family: 'gantt', observations: [{}], viewport: {
    displayed: {x: [20, 80]}, reversed: {x: false}, plot: {x: 8, y: 18, width: 420, height: 220},
  }};
  const motion = chartMotion(window, target, () => frame);
  motion.apply(options, true);
  assert.equal(animations[0].frames[0].clipPath, 'inset(0 100% 0 0)');
  motion.apply(options, true, [0, 100]);
  assert.match(animations[1].frames[0].transform, /scaleX/);
  assert.deepEqual(animations[1].timing, {duration: 320, easing: 'linear'});
  motion.apply(options, true, [18, 78]);
  assert.equal(animations[2].frames[0].translate, '14px 0px');
  motion.apply(options, true, undefined, true);
  assert.equal(animations[3].frames[0].clipPath, 'inset(0 100% 0 0)');
  frame = {...frame, observations: Array(513).fill({})};
  motion.apply(options, true, [0, 100]);
  assert.equal(animations.length, 4);
});
