/* GOD'S WILL live concept competition. Observation only; no trade order or bypass. */
(function(root,factory){var api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.GWSectorAttack=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
var VERSION='20270101-sector-v1', MAX_BOARD_AGE=60000, MAX_STOCK_AGE=30000;
function num(x){if(x===null||x===undefined||x===''||x==='-')return null;var v=Number(x);return isFinite(v)?v:null}
function bj(t){return new Date(t+8*3600000).toISOString().slice(0,19).replace('T',' ')}
function session(now){var d=new Date(now+8*3600000),m=d.getUTCHours()*60+d.getUTCMinutes();return d.getUTCDay()>=1&&d.getUTCDay()<=5&&bj(now).slice(0,10)!=='2027-01-01'&&((m>=570&&m<=690)||(m>=780&&m<=900))}
function validTime(t,now,age){return typeof t==='number'&&isFinite(t)&&now-t>=-3000&&now-t<=age&&bj(t).slice(0,10)===bj(now).slice(0,10)}
function text(v){return String(v===null||v===undefined?'':v)}
function board(d){
 var code=text(d.f12),name=text(d.f14),pct=num(d.f3),amt=num(d.f6),up=num(d.f104),down=num(d.f105),flat=num(d.f106),sec=num(d.f124),flow=num(d.f62);
 if(!/^BK\d{4,6}$/.test(code)||!name||pct===null||amt===null||amt<0||up===null||down===null||flat===null||up<0||down<0||flat<0||up+down+flat<=0||!sec)return null;
 return {code:code,name:name,pct:pct,amt:amt,up:up,down:down,flat:flat,count:up+down+flat,breadth:up/(up+down+flat),stamp:sec*1000,flow:flow};
}
function stock(d){
 var code=text(d.f12),name=text(d.f14),p=num(d.f2),pct=num(d.f3),amt=num(d.f6),vol=num(d.f5),rat=num(d.f10),sec=num(d.f124),prev=num(d.f18),market=num(d.f13);
 if(!/^\d{6}$/.test(code)||!name||!(p>0)||pct===null||amt===null||amt<0||!sec)return null;
 return {code:code,name:name,sym:(market===1?'sh':market===0?'sz':/^[69]/.test(code)?'sh':'sz')+code,price:p,pct:pct,amt:amt,ratio:rat,stamp:sec*1000,prev:prev,vwap:vol>0&&amt>0?amt/(vol*100):null};
}
function coverage(pages,parse){
 var totals=pages.map(function(p){return num(p&&p.total)}),expected=totals[0],seen=Object.create(null),rows=[],invalid=0,duplicates=0;
 pages.forEach(function(p){(p&&Array.isArray(p.diff)?p.diff:[]).forEach(function(raw){var r=parse(raw);if(!r){invalid++;return}if(seen[r.code]){duplicates++;return}seen[r.code]=1;rows.push(r)})});
 var complete=!!(expected>0&&totals.every(function(t){return t===expected})&&rows.length===expected&&duplicates===0&&invalid===0);
 return {expected:expected,valid:rows.length,rows:rows,complete:complete,invalid:invalid,duplicates:duplicates};
}
function percentile(sorted,value){var l=0,r=sorted.length;while(l<r){var m=(l+r)>>1;if(sorted[m]<=value)l=m+1;else r=m}return sorted.length?l/sorted.length:0}
function themeName(name){return /^(网络安全|数据安全|VPN|AI安全|信息安全|抗量子密码|电子身份证)$/.test(name)?'网络与数据安全（重合主题，不累加）':name}
function rankBoards(rows,previous,index,now){
 var fresh=rows.filter(function(x){return validTime(x.stamp,now,MAX_BOARD_AGE)});
 var hist=previous||Object.create(null),pcts=fresh.map(function(x){return x.pct-index}).sort(function(a,b){return a-b}),breadths=fresh.map(function(x){return x.breadth}).sort(function(a,b){return a-b}),amounts=fresh.map(function(x){return x.amt}).sort(function(a,b){return a-b});
 var scores=fresh.map(function(r){
   var p=hist[r.code],advance=!!(p&&r.stamp>p.stamp&&r.stamp-p.stamp<=120000&&r.amt>=p.amt&&bj(r.stamp).slice(0,10)===bj(p.stamp).slice(0,10));
   var excess=r.pct-index, delta=advance?r.pct-p.pct:null, breadthDelta=advance?r.breadth-p.breadth:null, pace=advance?(r.amt-p.amt)/Math.max(1,(r.stamp-p.stamp)/1000):null;
   var score=35*percentile(pcts,excess)+30*percentile(breadths,r.breadth)+25*percentile(amounts,r.amt)+(delta===null?0:5*Math.max(0,Math.min(1,delta/0.5)))+(breadthDelta===null?0:5*Math.max(0,Math.min(1,breadthDelta/0.1)));
   var eligible=r.up>=5&&r.breadth>=.6&&excess>.25;
   return Object.assign({},r,{excess:excess,better:delta,breadthDelta:breadthDelta,pace:pace,advance:advance,score:score,eligible:eligible,theme:themeName(r.name)});
 }).sort(function(a,b){return b.score-a.score||b.amt-a.amt});
 return {ranked:scores,fresh:fresh.length,expected:rows.length};
}
function groupTop(ranked,n){
 var used=Object.create(null),groups=[];
 ranked.filter(function(x){return x.eligible}).forEach(function(x){
   var g=used[x.theme];
   if(!g){g={theme:x.theme,best:x,representative:x,related:[x]};used[x.theme]=g;groups.push(g);}
   else{g.related.push(x);if(x.amt>g.representative.amt)g.representative=x;}
 });
 return groups.slice(0,n).map(function(g){return Object.assign({},g.representative,{group:g.theme,groupScore:g.best.score,related:g.related.map(function(x){return x.name})})});
}
function rolePicks(rows,boardPct,now){
 var good=rows.filter(function(x){return validTime(x.stamp,now,MAX_STOCK_AGE)&&!/ST/.test(x.name)});
 var supported=good.filter(function(s){return /^(00|30|60|68)/.test(s.code)});
 var rank=supported.slice().sort(function(a,b){return b.pct-a.pct||b.amt-a.amt});
 var leader=rank[0]||null;
 var capacity=supported.filter(function(s){return !leader||s.code!==leader.code}).sort(function(a,b){return b.amt-a.amt})[0]||null;
 var elastic=good.filter(function(s){return (!leader||s.code!==leader.code)&&(!capacity||s.code!==capacity.code)&&/^(30[01]|688)/.test(s.code)&&s.pct>0&&s.pct>=boardPct&&s.vwap>0&&s.price>=s.vwap&&s.price/s.vwap<=1.025&&s.pct<16&&s.amt>=1e8})
 .map(function(s){var v=(s.price/s.vwap-1)*100;return Object.assign({},s,{position:v,elasticScore:Math.min(6,s.pct-boardPct)*3+Math.min(3,s.ratio||0)*3+Math.min(10,s.amt/1e9)-v*2})})
 .sort(function(a,b){return b.elasticScore-a.elasticScore||b.amt-a.amt})[0]||null;
 var linked=!!(leader&&capacity&&leader.pct>0&&capacity.pct>0&&capacity.vwap>0&&capacity.price>=capacity.vwap&&good.filter(function(s){return s.pct>0}).length>=Math.ceil(good.length*.6));
 return {fresh:good.length,leader:leader,capacity:capacity,elastic:elastic,linked:linked,up:good.filter(function(s){return s.pct>0}).length};
}
var hosts=['91.push2.eastmoney.com','82.push2.eastmoney.com'];
var B_FIELDS='f12,f14,f3,f6,f104,f105,f106,f124,f62', S_FIELDS='f12,f13,f14,f2,f3,f5,f6,f10,f15,f16,f17,f18,f21,f124';
function jsonp(host,fs,pn,fields){
 return new Promise(function(resolve,reject){
   var cb='__gw_attack_'+Date.now()+'_'+Math.random().toString(36).slice(2),sc=document.createElement('script'),done=false;
   var timer=setTimeout(function(){end(null,'超时')},6000);
   function end(d,err){if(done)return;done=true;clearTimeout(timer);sc.remove();window[cb]=function(){};setTimeout(function(){try{delete window[cb]}catch(e){}},15000);err?reject(Error(err)):resolve(d);}
   window[cb]=function(x){var d=x&&x.data;if(!d||!Array.isArray(d.diff)||!(num(d.total)>0))end(null,'返回结构不全');else end(d)};
   sc.onerror=function(){end(null,'接口失败')};
   sc.src='https://'+host+'/api/qt/clist/get?cb='+cb+'&pn='+pn+'&pz=100&po=0&np=1&ut=bd1d9ddb04089700cf9c27f6f7426281&fltt=2&invt=2&fid=f12&fs='+encodeURIComponent(fs)+'&fields='+fields+'&_='+Date.now();
   document.head.appendChild(sc);
 });
}
async function getPage(fs,p,fields){try{return await jsonp(hosts[0],fs,p,fields)}catch(e){return await jsonp(hosts[1],fs,p,fields)}}
async function getAll(fs,fields,parse){
 var p1=await getPage(fs,1,fields),pages=[p1],n=Math.ceil(num(p1.total)/100);
 if(n<1||n>80)throw Error('页数超出验证范围');
 for(var i=2;i<=n;i+=3){var rs=await Promise.all(Array.from({length:Math.min(3,n-i+1)},function(_,j){return getPage(fs,i+j,fields).catch(function(){return null})}));pages=pages.concat(rs)}
 return coverage(pages,parse);
}
function renderRows(el,rows){
 el.replaceChildren();rows.forEach(function(row){var d=document.createElement('div');d.className='gwa-row';d.textContent=row;el.append(d)});
}
function fmt(n,d){return typeof n==='number'&&isFinite(n)?n.toFixed(d==null?2:d):'—'}
function mount(el,opts){
 if(!el||el.dataset.attackMounted)return null;el.dataset.attackMounted='1';
 var status=el.querySelector('[data-s-status]'),body=el.querySelector('[data-s-rows]'),role=el.querySelector('[data-s-role]'),refresh=el.querySelector('[data-s-refresh]');
 var logEl=el.querySelector('[data-s-log]'),busy=false,prev=Object.create(null),prevDay='',pending=null,round=0,nextAt=0,ever=false, eventDay='',events=[],seenEvents=Object.create(null),activeTheme=null;
 function logDay(now){var day=bj(now).slice(0,10);if(eventDay===day)return;eventDay=day;events=[];seenEvents=Object.create(null);activeTheme=null;try{var raw=JSON.parse(localStorage.getItem('gw-sector-events-v1:'+day)||'null');if(raw&&Array.isArray(raw.events)){events=raw.events.slice(0,100);events.forEach(function(e){seenEvents[e.key]=true});}}catch(e){}}
 function noteEvent(now,key,level,group,source,why,stock){
   logDay(now);if(seenEvents[key])return;seenEvents[key]=true;
   var ev={key:key,level:level,group:group,source:source,at:now,why:why,stock:stock?{name:stock.name,code:stock.code,price:stock.price}:null};
   events.unshift(ev);events=events.slice(0,100);
   try{localStorage.setItem('gw-sector-events-v1:'+eventDay,JSON.stringify({events:events}));}catch(e){}
   if(logEl)renderRows(logEl,events.slice(0,5).map(function(x){return bj(x.at).slice(11)+' '+x.level+' · '+x.group+' · '+x.why}));
   if(opts.onObservation)try{opts.onObservation(ev)}catch(e){}
 }
 function say(e,s){e.textContent=s}
 function fallback(reason,now){
   reset();var rows=[];
   try{if(opts.fallback)rows=opts.fallback(now)||[]}catch(e){}
   if(!session(now)&&bj(now).slice(0,10)==='2027-01-01')rows.push("12/31 已核验东方财富收盘：网安7.72%，125/130上涨，概念扫描576/576（历史资料，非实时信号）");
   say(status,reason+" · 完整概念结论暂停");renderRows(body,rows);say(role,"完整行业/概念联动未确认；原策略与原主动观察栏继续验证，不凑弹性标。");
   nextAt=Date.now()+60000;
 }
 function reset(){pending=null;prev=Object.create(null);prevDay='';if(opts.onUniverse)opts.onUniverse(null);}
 async function scan(force){
   if(busy||document.hidden||(!force&&opts.enabled&&!opts.enabled()))return;
   var now=Date.now(),live=session(now);if(!live&&ever&&!force)return;
   if(!force&&now<nextAt)return;busy=true;ever=true;nextAt=now+30000;var seq=++round;
   say(status,live?'全概念竞争扫描中 · 严格分页核验':'休市快照读取中 · 不发送信号');
   try{
     var data=await getAll('m:90+t:3',B_FIELDS,board);now=Date.now();live=session(now);
     if(!data.complete){fallback('概念扫描覆盖不足 '+data.valid+'/'+(data.expected||'?'),now);return;}
     var sourceMax=Math.max.apply(null,data.rows.map(function(r){return r.stamp}));
     var index=opts.index(),day=bj(now).slice(0,10);
     // Closed-market view is labeled as a snapshot from the provider, not live or forward ranking.
     if(!live){
       reset();var sorted=data.rows.slice().sort(function(a,b){return b.pct-a.pct});
       var closeRank=sorted.slice(0,6).map(function(x){return x.name+' '+fmt(x.pct)+'% · '+x.up+'/'+x.count+'上涨 · 成交额'+fmt(x.amt/1e8,1)+'亿'});
       var net=data.rows.filter(function(x){return x.name==='网络安全'})[0];if(net&&!sorted.slice(0,6).some(function(x){return x.code===net.code}))closeRank.push('网安快照 '+fmt(net.pct)+'% · '+net.up+'/'+net.count+'上涨 · 成交额'+fmt(net.amt/1e8,1)+'亿');
       say(status,'收盘历史快照 '+bj(sourceMax)+' · 概念 '+data.valid+'/'+data.expected+' · 不发提醒');renderRows(body,closeRank);say(role,'休市不选未来主线、不给今日可买个股；开盘按最新证据竞争。');return;
     }
     if((opts.enabled&&!opts.enabled())||document.hidden||!index||!validTime(index.stamp,now,MAX_STOCK_AGE)||typeof index.pct!=="number"||!isFinite(index.pct)){
       reset();say(status,'指数数据不新鲜，禁止主线识别');renderRows(body,[]);say(role,'等待新指数。');return;
     }
     if(prevDay!==day){reset();prevDay=day}
     var ranked=rankBoards(data.rows,prev,index.pct,now),groups=groupTop(ranked.ranked,3);
     if(ranked.fresh<Math.ceil(data.expected*.9)){fallback('概念新鲜度不足 '+ranked.fresh+'/'+data.expected,now);return;}
     say(status,'完整概念 '+data.valid+'/'+data.expected+' · 新鲜 '+ranked.fresh+' · 源'+bj(sourceMax)+' · 30秒尝试一轮');
     renderRows(body,groups.map(function(g,i){return (i===0?'首位挑战者':'竞争者')+' '+g.group+' · '+g.name+' '+fmt(g.pct)+'% · '+g.up+'/'+g.count+'上涨 · 超额'+fmt(g.excess)+'pp · 估算主力净额'+fmt(g.flow===null?null:g.flow/1e8,1)+'亿'}));
     var previous=prev;prev=Object.create(null);ranked.ranked.forEach(function(r){var old=previous[r.code];prev[r.code]=!old||r.stamp>old.stamp?r:old});
     logDay(now);
     if(activeTheme){var prior=ranked.ranked.find(function(r){return r.code===activeTheme.code});if(prior&&!prior.eligible){noteEvent(now,activeTheme.code+":withdraw:"+activeTheme.stamp,"⚪ 板块撤出观察",activeTheme.group,prior.stamp,"板块广度或超额失效（非交易指令）",null);activeTheme=null;}}
     if(!groups.length){pending=null;if(opts.onUniverse)opts.onUniverse(null);say(role,'没有满足广度及超额的挑战者，不凑主线。');return;}
     var g=groups[0],old=previous[g.code],advanced=!!(old&&g.advance);
     if(!activeTheme||activeTheme.group!==g.group){activeTheme={code:g.code,group:g.group,stamp:g.stamp};noteEvent(now,g.group+":candidate:"+Math.floor(now/600000),"🟡 主线候选",g.group,g.stamp,g.name+" "+g.up+"/"+g.count+"上涨，超额"+fmt(g.excess)+"pp；尚未验证全成分联动",null);}
     if(!pending||pending.code!==g.code){pending={code:g.code,stamp:g.stamp,count:1};}
     else if(g.stamp>pending.stamp){pending.count=advanced?pending.count+1:1;pending.stamp=g.stamp;}
     var stable=pending.count>=2&&advanced&&g.pace>0;
     say(role,'首位挑战者 '+g.name+' · '+(stable?'连续证据齐，正在验证全成分联动':'等待第二个独立来源快照及成交增量')+'。');
     var members=await getAll('b:'+g.code,S_FIELDS,stock);now=Date.now();
     if(seq!==round||!session(now)||document.hidden||(opts.enabled&&!opts.enabled())){reset();return;}
     var picks=rolePicks(members.rows,g.pct,now);
     if(!members.complete||picks.fresh<Math.ceil(members.expected*.9)||!validTime(g.stamp,now,MAX_BOARD_AGE)){
       if(opts.onUniverse)opts.onUniverse(null);say(role,g.name+' 成分覆盖 '+members.valid+'/'+(members.expected||'?')+'，新鲜 '+picks.fresh+'；数据不足，不给联动确认/个股优先项。');return;
     }
     function tag(s){return s?s.name+' '+s.code+' '+fmt(s.pct)+'%（'+fmt(s.amt/1e8,1)+'亿）':'暂无'}
     var verified=stable&&picks.linked;
     var txt=(verified?'联动观察成立':'候选待验证')+' · '+g.group+' · 成分 '+picks.fresh+'/'+members.expected+'，'+picks.up+'只上涨。强势前排：'+tag(picks.leader)+'；容量：'+tag(picks.capacity)+'；弹性观察：'+tag(picks.elastic)+'。'+(picks.elastic?'候选位置距均价 '+fmt(picks.elastic.position)+'%，不是买入指令。':'没有未过热的合格弹性研究标。');
     say(role,txt);
     // Pass through only the confirmed observation to the alert panel, never loosen original buy rules.
     if(opts.onUniverse)opts.onUniverse(verified?{board:g,members:members.rows,expected:members.expected,fresh:picks.fresh,picks:picks,stamp:g.stamp}:null);
     if(verified){noteEvent(now,g.group+":linked:"+(picks.elastic?picks.elastic.code:"none"),"🟡 主线联动观察",g.group,g.stamp,txt,picks.elastic);}
   }catch(e){fallback('板块源断开/超时：'+String(e.message||e),Date.now());}
   finally{busy=false;}
 }
 if(refresh)refresh.onclick=function(){scan(true)};
 setTimeout(function(){scan(false)},1000);setInterval(function(){if(session(Date.now())&&!document.hidden)scan(false)},30000);
 return {scan:scan};
}
return {VERSION:VERSION,board:board,stock:stock,coverage:coverage,rankBoards:rankBoards,groupTop:groupTop,rolePicks:rolePicks,validTime:validTime,session:session,mount:mount};
});
