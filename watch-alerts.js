/* GOD'S WILL: observation/confirmed/withdrawn alert journal. No order submission. */
(function(root,factory){var api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GWWatchAlerts=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  var VERSION='2027-01-01-alerts-v1', COOLDOWN=600000;
  function finite(x){return typeof x==='number'&&isFinite(x)}
  function usable(r,now){return !!(r&&r.code&&(r.kind==="sector"?finite(r.metric):finite(r.price)&&r.price>0)&&finite(r.stamp)&&now-r.stamp>=-3000&&now-r.stamp<=20000)}
  function Tracker(saved){
    this.day=saved&&saved.day||'';this.events=saved&&Array.isArray(saved.events)?saved.events.slice(0,160):[];
    this.records=saved&&saved.records&&typeof saved.records==='object'?saved.records:Object.create(null);this.pending=Object.create(null);
  }
  Tracker.prototype.snapshot=function(){return {version:VERSION,day:this.day,events:this.events,records:this.records}};
  Tracker.prototype.step=function(input){
    var self=this, now=input.now, fresh=[], codeRows=Object.create(null);
    if(this.day!==input.day){this.day=input.day;this.events=[];this.records=Object.create(null);this.pending=Object.create(null);}
    if(!input.live||!finite(now)){this.pending=Object.create(null);return fresh;}
    function rowFor(code){return self.records[code]||(self.records[code]={state:'none',lastYellow:0,redOnce:false,invalidOnce:false});}
    function event(r,type,why,eventAt,notify){
      var e={day:input.day,time:Math.round(eventAt||now),observedAt:now,code:String(r.code),name:String(r.name||r.code),price:finite(r.price)?r.price:null,sourceTimestamp:finite(r.stamp)?r.stamp:null,kind:r.kind||"stock",metric:finite(r.metric)?r.metric:null,level:type,reason:String(why||r.reason||''),notify:notify!==false};
      self.events.unshift(e);self.events=self.events.slice(0,160);fresh.push(e);
    }
    // Invalidations are from existing locked recommendations, not a missing quote.
    var invalidCodes=Object.create(null);
    (input.invalid||[]).forEach(function(r){
      if(!r||!r.code||!finite(r.invalidAt)||r.invalidAt>now)return;
      invalidCodes[r.code]=1;var rec=rowFor(r.code);
      if(rec.invalidOnce)return;rec.invalidOnce=true;rec.state='invalid';
      event(r,'invalid',r.reason||'原策略已判失效',r.invalidAt,now-r.invalidAt<=20000);
    });
    (input.red||[]).forEach(function(r){
      if(invalidCodes[r.code]||!usable(r,now))return;
      var rec=rowFor(r.code);if(rec.invalidOnce)return;
      if(!rec.redOnce){rec.redOnce=true;event(r,'red',r.reason||'原策略正式通过，当前红卡已显示');}
      rec.state='red';delete self.pending[r.code];
    });
    (input.rows||[]).forEach(function(r){if(usable(r,now))codeRows[r.code]=r;});
    // Current eligibility is observed twice, with different source timestamps.
    Object.keys(codeRows).forEach(function(code){
      var r=codeRows[code],rec=rowFor(code);
      if(rec.redOnce||rec.invalidOnce||invalidCodes[code])return;
      var selected=!!r.selected,target=selected?'yellow':'none';
      if(target===rec.state){delete self.pending[code];return;}
      if(!selected&&rec.state!=='yellow'){delete self.pending[code];return;}
      var pin=self.pending[code];
      if(!pin||pin.target!==target||now-pin.at>20000){self.pending[code]={target:target,stamp:r.stamp,at:now};return;}
      if(r.stamp<=pin.stamp)return; // duplicate/out-of-order frames are not extra evidence
      if(selected){
        if(rec.lastYellow&&now-rec.lastYellow<COOLDOWN)return;
        rec.state='yellow';rec.lastYellow=now;event(r,'yellow',r.reason||'接近原策略候选，仅观察，尚非推荐');
      }else{
        rec.state='none';event(r,'withdraw',r.reason||'移出观察候选，非正式失效');
      }
      delete self.pending[code];
    });
    Object.keys(this.pending).forEach(function(code){if(!codeRows[code])delete self.pending[code];});
    return fresh;
  };
  var labels={yellow:'🟡 提前观察',red:'🔴 正式确认',withdraw:'⚪ 撤出观察',invalid:'⚪ 原策略失效'};
  function formatTime(t){return new Date(t).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})}
  function mount(container,opts){
    if(!container||container.dataset.gwMounted)return null;container.dataset.gwMounted='1';
    var status=container.querySelector('[data-a-status]'),counts=container.querySelector('[data-a-counts]'),rowsEl=container.querySelector('[data-a-rows]'),eventsEl=container.querySelector('[data-a-events]'),test=container.querySelector('[data-a-test]'),exportBtn=container.querySelector('[data-a-export]');
    var tracker=new Tracker(), currentDay='',storageKey='gw-watch-alert-v1:'+String(opts.scope||'index')+':',lastSignature='',lastAt=0,panelInput=null;
    function text(el,s){if(el&&el.textContent!==s)el.textContent=s;}
    function loadDay(day){if(day===currentDay)return;currentDay=day;var saved=null;try{saved=JSON.parse(localStorage.getItem(storageKey+day)||'null')}catch(e){}tracker=new Tracker(saved&&saved.day===day?saved:{day:day});lastSignature='';}
    function save(){try{localStorage.setItem(storageKey+currentDay,JSON.stringify(tracker.snapshot()));}catch(e){text(status,'本地记录保存失败，请导出');}}
    function render(input){
      var st=(input.live?'行情有效 · 观察不等于买入':input.status||'数据不足/非交易时段 · 不新增提醒');
      text(status,st);
      text(counts,input.funnel||'等待筛选统计');
      var sig=JSON.stringify([input.live,(input.rows||[]).filter(function(r){return r.selected}).map(function(r){return [r.code,r.price,r.metric,r.reason]}),tracker.events.slice(0,8).map(function(e){return [e.time,e.level,e.code,e.price,e.reason]})]);
      if(sig===lastSignature)return;lastSignature=sig;
      if(rowsEl){rowsEl.replaceChildren();var rr=input.live?(input.rows||[]).filter(function(r){return r.selected}).slice(0,6):[];
        if(!rr.length)text(rowsEl,input.live?'目前没有充分的提前观察候选。':'暂停观察，旧行情不触发提示。');
        rr.forEach(function(r){var d=document.createElement('div');d.className='gwa-row';d.textContent='🟡 '+r.name+(r.kind==='sector'?'（板块观察）':' '+r.code+' '+r.price.toFixed(2))+'　'+r.reason;rowsEl.append(d);});}
      if(eventsEl){eventsEl.replaceChildren();if(!tracker.events.length)text(eventsEl,'暂无事件，绝不凑数。');tracker.events.slice(0,8).forEach(function(e){var d=document.createElement('div');d.className='gwa-event gwa-'+e.level;d.textContent=formatTime(e.time)+' '+labels[e.level]+' '+e.name+' '+e.code+(e.price!==null?' @'+e.price.toFixed(2):'')+' · '+e.reason;eventsEl.append(d);});}
    }
    if(test)test.addEventListener('click',function(){if(opts.onTest)opts.onTest();});
    if(exportBtn)exportBtn.addEventListener('click',function(){
      var a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(tracker.snapshot(),null,2)],{type:'application/json'}));a.href=url;a.download='盯盘提示-'+currentDay+'-'+(opts.scope||'index')+'.json';a.click();setTimeout(function(){URL.revokeObjectURL(url)},1000);
    });
    return {update:function(input){
      if(!input||!input.day)return;loadDay(input.day);panelInput=input;lastAt=Date.now();
      var ev=tracker.step(input);if(ev.length){save();ev.forEach(function(e){if(e.notify&&opts.onAlert)try{opts.onAlert(e,labels[e.level]);}catch(err){}});}
      render(input);
    },pause:function(reason){if(!panelInput)return;var i=Object.assign({},panelInput,{live:false,now:Date.now(),status:reason||'行情暂停/过期 · 不新增提醒'});tracker.step(i);render(i);},lastUpdate:function(){return lastAt;}};
  }
  return {VERSION:VERSION,Tracker:Tracker,usable:usable,mount:mount};
});
