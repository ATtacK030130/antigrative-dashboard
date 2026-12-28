import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {quotaMetrics} from '../metrics.mjs';
const createI18n=createRequire(import.meta.url)('../../../compat/i18n.cjs');
const gemini={id:'gemini',name:'Gemini'},argon={id:'opaque-premium',name:'Gemini 4 Argon'},third={id:'3p',name:'Claude / GPT'};

test('quota labels and selection agree across IDs, display names and order in all languages',()=>{
 for(const locale of ['en','zh-CN','zh-TW']){
  const ui=createI18n(locale);
  for(const group of [argon,{id:'gemini-argon',name:'Premium quota'},{id:'group-1',name:'Gemini 4 Argon'}]){
   assert.equal(ui.quotaGroupLabel(group),'Gemini (Argon)');
   for(const groups of [[gemini,group,third],[group,third,gemini]]){
    assert.equal(ui.chooseQuotaGroup(groups,'Gemini 4 Argon').id,group.id);
    assert.equal(ui.chooseQuotaGroup(groups,'Gemini Flash').id,'gemini');
    assert.equal(ui.chooseQuotaGroup(groups,'Gemini 4 Hydrogen (XHigh)').id,'gemini');
    assert.equal(ui.chooseQuotaGroup(groups,'Gemini 4 Neon (High)').id,'gemini');
    assert.equal(ui.chooseQuotaGroup(groups,'Gemini Neon (High)').id,'gemini');
    assert.equal(ui.chooseQuotaGroup(groups,'Gemini Helium (High)').id,'gemini');
    assert.equal(ui.chooseQuotaGroup(groups,'Helium (High)').id,'gemini');
    assert.equal(ui.chooseQuotaGroup(groups,'Neon (High)').id,'gemini');
    assert.equal(ui.chooseQuotaGroup(groups,'Orchestrator (Carbon)').id,'gemini');
    assert.equal(ui.chooseQuotaGroup(groups,'GPT-5').id,'3p');
    assert.equal(ui.chooseQuotaGroup(groups,'Claude Sonnet').id,'3p');
    assert.equal(ui.chooseQuotaGroup(groups,'Claude Sonnet 4.5').id,'3p');
    assert.equal(ui.chooseQuotaGroup(groups,'Opus 4.6').id,'3p');
    assert.equal(ui.chooseQuotaGroup(groups,'Haiku 4.5').id,'3p');
    assert.equal(ui.chooseQuotaGroup(groups,'o3').id,'3p');
   }
  }
 }
});

test('an opaque quota group from the real normalizer is selected using its display name',()=>{
 const groups=quotaMetrics({groups:[{displayName:'Gemini',buckets:[{bucketId:'gemini-5h',remainingFraction:.8,window:'5h'}]},
  {displayName:'Gemini 4 Argon',buckets:[{window:'5h',remainingFraction:.2}]}]});
 const selected=createI18n('en').chooseQuotaGroup(groups,'Gemini 4 Argon');
 assert.equal(selected.id,'group-1');assert.equal(selected.windows['5h'].remaining,.2);
});

test('shared Gemini remains shared without an Argon bucket, manual selection is retained and models recompute',()=>{
 const ui=createI18n('en'),groups=[gemini,argon,third];
 assert.equal(ui.chooseQuotaGroup([gemini],'Gemini 4 Argon'),gemini);
 assert.equal(ui.quotaGroupLabel(ui.chooseQuotaGroup([gemini],'Gemini 4 Argon')),'Gemini');
 assert.equal(ui.chooseQuotaGroup([{id:'unknown',name:'Other'}],'Gemini 4 Argon'),null);
 assert.equal(ui.chooseQuotaGroup([argon],'Gemini Flash'),null);
 assert.equal(ui.chooseQuotaGroup(groups,'Gemini 4 Argon','gemini'),gemini);
 assert.equal(ui.chooseQuotaGroup(groups,'Gemini 4 Argon','deleted'),argon);
 assert.equal(ui.chooseQuotaGroup(groups,['Choose model','Gemini 4 Argon','Gemini Flash']),argon);
 assert.equal(ui.chooseQuotaGroup(groups,['Choose model','Select','Claude Sonnet']),third);
 assert.equal(ui.chooseQuotaGroup(groups,'Gemini Flash'),gemini);
 assert.equal(ui.chooseQuotaGroup([],'Gemini 4 Argon'),null);
});

test('real Argon weekly bucket renders one window and does not invent a five-hour allowance',()=>{
 const groups=quotaMetrics({response:{groups:[{displayName:'Gemini 4 Argon',buckets:[{
  bucketId:'gemini-argon-wtu-weekly',window:'weekly',remainingFraction:.17,resetTime:'2026-11-08T00:00:00Z'}]}]}});
 for(const locale of ['en','zh-CN','zh-TW']){
  const ui=createI18n(locale),group=ui.chooseQuotaGroup(groups,'Gemini 4 Argon');
  assert.equal(group.id,'gemini-argon-wtu');assert.equal(group.windows.weekly.remaining,.17);
  assert.deepEqual(ui.quotaWindows(group),['weekly']);assert.equal(group.windows['5h'].available,false);
  assert.match(ui.t('argonWeek'),/Argon/);
  assert.deepEqual(ui.quotaWindows(null),['5h','weekly']);
 }
});

test('unknown families keep their host labels and generic/no-model state can show account quota',()=>{
 const ui=createI18n('en'),unknown={id:'custom-vendor',name:'Custom model quota'};
 assert.equal(ui.quotaGroupLabel(unknown),'Custom model quota');
 assert.equal(ui.quotaGroupKind({id:'argonish',name:'ArgonDB'}),null);
 assert.equal(ui.chooseQuotaGroup([unknown,gemini],''),unknown);
 assert.equal(ui.quotaGroupLabel(null),'—');
});

test('disabled and unknown quota never become spendable balances; exhausted remains zero',()=>{
 const ui=createI18n('en');
 assert.equal(ui.quotaRemaining({available:true,remaining:0}),0);
 assert.equal(ui.quotaRemaining({available:true,disabled:true,remaining:1}),null);
 for(const remaining of [null,undefined,'1',NaN,-1,2])assert.equal(ui.quotaRemaining({available:true,remaining}),null);
});

test('quotaForecast and groupQuotaPace estimate depletion, pace deltas and warm-up across languages',()=>{
 const now=Date.UTC(2026,10,15,8,0,0),weekMs=604800000,fiveMs=18000000;
 for(const locale of ['en','zh-CN','zh-TW']){
  const ui=createI18n(locale);
  const overspeed={available:true,remaining:.638,resetAt:new Date(now+Math.round(weekMs*.702)).toISOString()};
  const fast=ui.quotaForecast(overspeed,'weekly',now);
  assert.equal(fast.pace,'fast');assert.ok(Math.abs(fast.paceDelta-(-.064))<1e-3);
  assert.equal(fast.forecastReady,true);assert.equal(fast.willExhaust,true);
  assert.equal(fast.projectedUsed,1);assert.equal(fast.projectedRemaining,0);assert.ok(fast.exhaustInMs>0);
  assert.equal(fast.outlook,'exhaust');
  assert.ok(Math.abs(fast.earlyByMs-(Math.round(weekMs*.702)-fast.exhaustInMs))<1000,'earlyByMs is the gap between depletion and reset');
  const comfy={available:true,remaining:.734,resetAt:new Date(now+Math.round(fiveMs*.4)).toISOString()};
  const slow=ui.quotaForecast(comfy,'5h',now);
  assert.equal(slow.pace,'slow');assert.equal(slow.forecastReady,true);assert.equal(slow.willExhaust,false);
  assert.ok(Math.abs(slow.projectedUsed-.266/.6)<1e-3);assert.ok(Math.abs(slow.projectedRemaining-(1-.266/.6))<1e-3);
  assert.equal(slow.outlook,'ok');assert.equal(slow.earlyByMs,null);
  const linear={available:true,remaining:.5,resetAt:new Date(now+Math.round(fiveMs*.5)).toISOString()};
  const steady=ui.quotaForecast(linear,'5h',now);
  assert.equal(steady.pace,'steady');assert.ok(Math.abs(steady.projectedUsed-1)<1e-3);assert.equal(steady.willExhaust,false);
  assert.equal(steady.outlook,'tight','Reaching about zero exactly at reset is tight, not comfortable');
  const warmup={available:true,remaining:.99,resetAt:new Date(now+weekMs-120000).toISOString()};
  const warm=ui.quotaForecast(warmup,'weekly',now);
  assert.equal(warm.warmingUp,true);assert.equal(warm.forecastReady,false);assert.equal(warm.outlook,null);
  const idle={available:true,remaining:1,resetAt:new Date(now+fiveMs).toISOString()};
  assert.equal(ui.quotaForecast(idle,'5h',now).pace,'idle');assert.equal(ui.quotaForecast(idle,'5h',now).outlook,'idle');
  assert.equal(ui.quotaForecast({available:true,remaining:.4,resetAt:new Date(now-1000).toISOString()},'5h',now),null);
  assert.equal(ui.quotaForecast({available:true,disabled:true,remaining:.4,resetAt:new Date(now+1000).toISOString()},'5h',now),null);
  const pace=ui.groupQuotaPace({id:'gemini',name:'Gemini',windows:{'5h':comfy,weekly:overspeed}},now);
  assert.equal(pace.pace,'exhaust');assert.equal(pace.window,'weekly');
  assert.equal(pace.label,ui.t('outlookExhaust'));
  assert.equal(ui.groupQuotaPace({id:'gemini',name:'Gemini',windows:{'5h':comfy}},now).pace,'ok');
  assert.equal(ui.groupQuotaPace({id:'gemini',name:'Gemini',windows:{'5h':linear,weekly:warmup}},now).pace,'tight');
  assert.equal(ui.groupQuotaPace({id:'gemini',name:'Gemini',windows:{weekly:warmup}},now),null,'A window still warming up has no conclusion yet');
  assert.equal(ui.groupQuotaPace({id:'gemini',name:'Gemini',windows:{'5h':idle}},now).pace,'idle');
 }
});

test('quotaForecast, groupQuotaPace and quotaWindowDisplayTokens handle mid-cycle resets accurately (Issue #45)',()=>{
 const now=Date.UTC(2026,11,26,12,0,0),hourMs=3600000,minMs=60000;
 const ui=createI18n('zh-CN');
 // Exact Issue #45 scenario: 27.1% remaining, 14h 20m until reset, full mid-cycle reset 33h ago (anchorUsed=0.00243)
 const weeklyBucket={available:true,remaining:0.271,resetAt:new Date(now+14*hourMs+20*minMs).toISOString()};
 const anchor={
  observedTokens:474_500_000,
  effectiveObservedTokens:207_936_233,
  midCycleReset:true,
  anchorTokens:266_563_767,
  anchorUsed:0.00243,
  anchorAt:now-33*hourMs,
 };
 // Without anchor, 7-day average wrongly predicts ~20.3% remaining (ok)
 const legacy=ui.quotaForecast(weeklyBucket,'weekly',now);
 assert.equal(legacy.willExhaust,false);
 assert.equal(legacy.outlook,'ok');
 // With mid-cycle reset anchor, burn rate is ~2.20%/h -> runs out in ~12h 18m (~2h 2m early)
 const fixed=ui.quotaForecast(weeklyBucket,'weekly',now,anchor);
 assert.equal(fixed.forecastReady,true);
 assert.equal(fixed.willExhaust,true);
 assert.equal(fixed.outlook,'exhaust');
 assert.equal(fixed.pace,'fast');
 assert.ok(Math.abs(fixed.exhaustInMs-44_308_000)<60_000,`expected ~12h 18m, got ${fixed.exhaustInMs}`);
 assert.ok(Math.abs(fixed.earlyByMs-7_292_000)<60_000,`expected ~2h 2m early, got ${fixed.earlyByMs}`);

 // groupQuotaPace surfaces weekly exhaustion even when 5h window is comfortable
 const comfy5h={available:true,remaining:0.9,resetAt:new Date(now+2*hourMs).toISOString()};
 const pace=ui.groupQuotaPace({id:'gemini',name:'Gemini',windows:{'5h':comfy5h,weekly:weeklyBucket}},now,{'gemini:weekly':anchor});
 assert.equal(pace.pace,'exhaust');
 assert.equal(pace.window,'weekly');
 assert.equal(pace.critical,true);

 // Immediately after mid-cycle reset (20 min elapsed, 2% post-reset burn): warms up instead of jittering
 const freshAnchor={midCycleReset:true,anchorUsed:0.00243,anchorAt:now-20*minMs};
 const freshBucket={available:true,remaining:0.97757,resetAt:new Date(now+48*hourMs).toISOString()};
 const warming=ui.quotaForecast(freshBucket,'weekly',now,freshAnchor);
 assert.equal(warming.warmingUp,true);
 assert.equal(warming.forecastReady,false);
 assert.equal(warming.outlook,null);

 // Clock/poll skew where anchorAt >= now even with effUsed >= 0.1 must warm up, not emit a false 1m exhaustion alert
 const skewedAnchor={midCycleReset:true,anchorUsed:0,anchorAt:now+30_000};
 const skewedBucket={available:true,remaining:0.85,resetAt:new Date(now+48*hourMs).toISOString()};
 const skewed=ui.quotaForecast(skewedBucket,'weekly',now,skewedAnchor);
 assert.equal(skewed.warmingUp,true);
 assert.equal(skewed.willExhaust,false);
 assert.equal(skewed.exhaustInMs,null);

 // Partial mid-cycle top-up (anchorUsed=0.30): forecasts via post-anchor slope and displays whole-window tokens
 const partialAnchor={observedTokens:90_000_000,effectiveObservedTokens:10_000_000,midCycleReset:true,anchorTokens:80_000_000,anchorUsed:0.30,anchorAt:now-10*hourMs};
 const partialBucket={available:true,remaining:0.45,resetAt:new Date(now+20*hourMs).toISOString()}; // used=0.55, effUsed=0.25 in 10h -> 2.5%/h -> +50% in 20h -> exhausts in 18h
 const partialForecast=ui.quotaForecast(partialBucket,'weekly',now,partialAnchor);
 assert.equal(partialForecast.willExhaust,true);
 assert.ok(Math.abs(partialForecast.exhaustInMs-18*hourMs)<60_000,`expected 18h, got ${partialForecast.exhaustInMs}`);
 assert.equal(ui.quotaWindowDisplayTokens(partialAnchor,0.45),90_000_000,'partial top-up keeps whole-window observedTokens');

 // Full mid-cycle reset displays effectiveObservedTokens; idle/unconfirmed/zero hides stale pre-reset tokens
 assert.equal(ui.quotaWindowDisplayTokens(anchor,0.271),207_936_233);
 assert.equal(ui.quotaWindowDisplayTokens({...anchor,effectiveObservedTokens:0},0.99757),null);
 assert.equal(ui.quotaWindowDisplayTokens(anchor,1.0),null,'100% remaining must never display stale tokens');
 assert.equal(ui.quotaWindowDisplayTokens({observedTokens:266_000_000,bounceUnconfirmed:true},0.99),null,'unconfirmed bounce hides contradictory pre-reset tokens');
});
