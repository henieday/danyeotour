'use strict';
window.DanyeoPlaces = (() => {
  const keySlot='danyeo.places.browser-key', meter='danyeo.places.usage', resolverSlot='danyeo.places.resolver';
  const fields=['displayName','displayNameLanguageCode','addressComponents','formattedAddress','location','primaryType','primaryTypeDisplayName','regularOpeningHours','currentOpeningHours','rating','userRatingCount','internationalPhoneNumber','websiteURI','attributions','businessStatus'];
  const jobs=new WeakMap(), generated=new WeakMap(), linkLabels=new WeakMap();
  let loading,loadedKey;
  const sessionHours=new Map();
  function diagnostics(id,weekday){
    const record=sessionHours.get(id);
    if(!record||Date.now()-record.time>15*60*1000)return '';
    return record.days.find(day=>day.startsWith(weekday+'요일'))||'';
  }
  function commonKey(){return String(window.DANYEO_MAPS_CONFIG?.browserKey||'').trim();}
  function limit(){return Math.min(500,Math.max(1,Number(window.DANYEO_MAPS_CONFIG?.dailyLookupLimit)||30));}
  function resolver(){try{return String(window.DANYEO_MAPS_CONFIG?.resolverUrl||'').trim()||localStorage.getItem(resolverSlot)||'';}catch{return '';}}
  function key(){if(commonKey())return commonKey();try{return localStorage.getItem(keySlot)||'';}catch{return '';}}
  function usage(){
    const today=new Date().toLocaleDateString('sv-SE'),month=today.slice(0,7);
    const old=JSON.parse(localStorage.getItem(meter)||'{}');
    return {today,month,dayCount:old.today===today?old.dayCount:0,monthCount:old.month===month?old.monthCount:0};
  }
  async function reserve(){
    function count(){const u=usage();if(u.dayCount>=limit())throw Error('limit');u.dayCount++;u.monthCount++;localStorage.setItem(meter,JSON.stringify(u));}
    if(navigator.locks)await navigator.locks.request(meter,count);else count();
  }
  function settings(){
    let count='사용량 확인 불가';try{const u=usage();count='오늘 '+u.dayCount+'/'+limit()+'회 · 이번 달 '+u.monthCount+'회';}catch{}
    if(commonKey())return '<section class="panel v556-places"><h2 class="heading">Google 지도 공통 연결</h2><p class="hint">공통 키 등록됨 · 기기마다 입력할 필요 없어요.</p><button type="button" class="btn soft" data-maps-test>장소·경로 연결 테스트</button><p class="hint" data-key-status role="status">'+count+' · 테스트는 장소 1회와 경로 1회를 사용해요.</p><p class="hint">단축 링크 서버: '+(resolver()?'등록됨':'미등록 · 장소명 검색으로 대체')+'</p><details><summary>단축 링크 자동 해석 (선택)</summary><label>직접 배포한 해석 서버 URL<input type="url" data-resolver-url value="'+E(resolver())+'" placeholder="https://…"></label><button type="button" class="btn ghost" data-resolver-save>저장</button><p class="hint">서버가 미등록이면 긴 지도 링크 또는 장소 검색으로 연결해 주세요.</p></details></section>';
    return '<section class="panel v556-places"><h2 class="heading">장소 자동 조회</h2><p class="hint">구글 지도 장소 정보를 자동으로 가져올 때만 필요해요. 키는 현재 브라우저에 저장되며 여행 데이터와 공유되지 않아요.</p><label>웹사이트 제한 API 키 <input data-places-key type="password" autocomplete="off" placeholder="'+(key()?'등록됨':'API 키 입력')+'"></label> <button class="btn" type="button" data-key-save>키 저장</button> <button class="btn ghost v556-danger" type="button" data-key-remove>키 삭제</button> <button type="button" class="btn soft" data-maps-test>장소·경로 연결 테스트</button><p class="hint" role="status" data-key-status>'+count+' · 테스트는 장소 1회와 경로 1회를 사용해요.</p><details><summary>단축 링크 자동 해석 (선택)</summary><label>직접 배포한 링크 해석 서버 URL<input type="url" data-resolver-url value="'+E(resolver())+'" placeholder="https://…"></label><button class="btn" type="button" data-resolver-save>저장</button><p class="hint">미등록 시 단축 링크는 지도에서 열거나 장소명으로 검색해 주세요. 단축 링크 주소만 설정한 서버로 전송하며 API 키나 여행 데이터는 전송하지 않아요.</p></details><p class="hint"><a href="https://www.google.com/intl/ko/policies/terms/" target="_blank" rel="noopener">Google 이용약관</a> · <a href="https://www.google.com/intl/ko/policies/privacy/" target="_blank" rel="noopener">Google 개인정보처리방침</a></p></section>';
  }
  function googleError(error,fallback='google'){
    const message=String(error?.message||error?.status||error?.code||fallback).replace(/AIza[\w-]+/g,'[키 숨김]');
    if(/ApiNotActivatedMapError|REQUEST_DENIED|not authorized|not enabled|permission/i.test(message))return Object.assign(Error('api-disabled'),{cause:error,detail:message});
    if(/RefererNotAllowedMapError|referer|referrer/i.test(message))return Object.assign(Error('referrer'),{cause:error,detail:message});
    if(/InvalidKeyMapError|ExpiredKeyMapError|invalid.*key/i.test(message))return Object.assign(Error('invalid-key'),{cause:error,detail:message});
    if(/BillingNotEnabledMapError|billing/i.test(message))return Object.assign(Error('billing'),{cause:error,detail:message});
    return Object.assign(Error(fallback),{cause:error,detail:message});
  }
  function sdk(){
    if(loadedKey&&loadedKey!==key())throw Error('reload');
    loadedKey=key();
    if(window.google?.maps?.importLibrary)return google.maps.importLibrary('places');
    if(!loading)loading=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      const timer=setTimeout(fail,15000);
      function fail(){clearTimeout(timer);script.remove();loading=null;reject(Error('sdk'));}
      window.danyeoMapsReady=()=>{clearTimeout(timer);resolve(google.maps.importLibrary('places'));};
      script.onerror=fail;script.async=true;script.referrerPolicy='origin';
      script.src='https://maps.googleapis.com/maps/api/js?'+new URLSearchParams({key:key(),loading:'async',callback:'danyeoMapsReady',language:'ko',region:'KR',v:'weekly',auth_referrer_policy:'origin'});
      document.head.append(script);
    });
    return loading;
  }
  function editor(id){
    return '<input type="hidden" name="googlePlaceId" value="'+E(id||'')+'"><div class="places-inline-actions"><button type="button" class="btn ghost" data-place-retry>다시 조회</button>'+ (id?'<button type="button" class="btn ghost" data-place-refresh>연결된 장소 새로 조회</button>':'')+'</div><div data-place-panel aria-live="polite"></div>';
  }
  function detailEditor(id){return id?'<div class="google-live-detail" data-google-detail-id="'+E(id)+'"><button type="button" class="btn ghost" data-place-view>Google 상세정보 조회</button><div data-place-panel aria-live="polite"></div></div>':'';}
  function shortLink(raw){try{const u=new URL(raw);return u.protocol==='https:'&&(u.hostname==='maps.app.goo.gl'||(u.hostname==='goo.gl'&&u.pathname.startsWith('/maps/')));}catch{return false;}}
  async function expandShort(raw){
    if(!resolver())throw Error('short');
    const endpoint=new URL(resolver());if(endpoint.protocol!=='https:')throw Error('short');
    endpoint.searchParams.set('url',raw);
    let payload;try{const response=await fetch(endpoint.href,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error('short');payload=await response.json();}catch{throw Error('short');}
    if(typeof payload?.url!=='string'||shortLink(payload.url)||!smartMapInfo(payload.url).mapLink)throw Error('short');return payload.url;
  }
  function writeField(form,name,value,replaceGenerated=false){
    if(value==null||value==='')return;
    const control=form.elements.namedItem(name);
    if(!control||control.length||control.dataset.placeTouched==='1')return;
    const earlier=generated.get(form)?.get(name);
    if(String(control.value||'').trim()&&!(replaceGenerated&&earlier&&control.value===earlier.value))return;
    let record=generated.get(form);if(!record){record=new Map();generated.set(form,record);}
    record.set(name,{before:earlier?.before??control.value??'',value:String(value)});control.value=String(value);
  }
  function categoryFor(place){
    const type=String(place.primaryType||'').toLowerCase();
    if(/bakery|dessert|ice_cream|confectionery/.test(type))return '카페';
    if(/cafe|coffee/.test(type))return '카페';
    if(/hotel|lodging|hostel|resort|guest_house/.test(type))return '숙소';
    if(/restaurant|food|meal|bar/.test(type))return '식당';
    if(/store|shopping|market|mall/.test(type))return '쇼핑';
    if(/airport|station|transit|bus_stop/.test(type))return '교통';
    if(/museum|park|tourist|temple/.test(type))return '관광';
    return '기타';
  }
  function button(parent,label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;parent.append(b);}
  function line(parent,value){const p=document.createElement('p');p.textContent=value;parent.append(p);}
  function credit(panel,p){
    line(panel,'Google Maps');
    for(const a of p.attributions||[]){
      if(a.providerURI&&/^https?:\/\//i.test(a.providerURI)){const link=document.createElement('a');link.href=a.providerURI;link.textContent=a.provider||a.providerURI;link.target='_blank';link.rel='noopener noreferrer';panel.append(link);}
      else if(a.provider)line(panel,a.provider);
    }
  }
  function liveFields(panel,p){
    const title=document.createElement('h3');title.textContent='Google 장소 정보';panel.append(title);credit(panel,p);
    function field(label,value,multi=false){const group=document.createElement('label');const caption=document.createElement('span');caption.textContent=label;group.append(caption);const control=document.createElement(multi?'textarea':'input');control.readOnly=true;control.value=value==null||value===''?'정보 없음':String(value);if(multi)control.rows=Math.min(8,Math.max(2,control.value.split('\n').length));group.append(control);panel.append(group);}
    const country=p.addressComponents?.find(part=>part.types?.includes('country'))?.shortText;
    const localLanguage={JP:'ja',KR:'ko'}[country];
    field('장소명',p.displayName);field('현지어 이름',localLanguage&&p.displayNameLanguageCode?.split('-')[0]===localLanguage?p.displayName:null);
    field('주소',p.formattedAddress);field('카테고리',p.primaryTypeDisplayName||categoryFor(p));
    field('요일별 정규 영업시간',p.regularOpeningHours?.weekdayDescriptions?.join('\n'),true);
    const descriptions=p.regularOpeningHours?.weekdayDescriptions;
    field('정기 휴무일',descriptions?.length===7?(descriptions.filter(d=>/휴무|closed|定休日|営業時間外/i.test(d)).map(d=>d.split(/[:：]/)[0]).join(', ')||'정규 휴무 표시 없음'):null);
    field('향후 7일 영업시간 (특별 영업 포함)',p.currentOpeningHours?.weekdayDescriptions?.join('\n'),true);
    field('평점 / 리뷰 수',p.rating==null?null:`${p.rating} / 5${p.userRatingCount==null?'':' · '+p.userRatingCount+'개'}`);
    field('전화번호',p.internationalPhoneNumber);field('공식 홈페이지',p.websiteURI);
    if(p.websiteURI&&/^https?:\/\//i.test(p.websiteURI)){const a=document.createElement('a');a.href=p.websiteURI;a.target='_blank';a.rel='noopener noreferrer';a.textContent='공식 홈페이지 열기 ↗';panel.append(a);}
    const lat=typeof p.location?.lat==='function'?p.location.lat():p.location?.lat, lng=typeof p.location?.lng==='function'?p.location.lng():p.location?.lng;
    field('좌표',Number.isFinite(lat)&&Number.isFinite(lng)?`${lat}, ${lng}`:null);field('영업 상태',({OPERATIONAL:'운영 중',CLOSED_TEMPORARILY:'임시 휴업',CLOSED_PERMANENTLY:'폐업',FUTURE_OPENING:'오픈 예정'})[p.businessStatus]||null);
    line(panel,'Google 조회값은 현재 화면에서만 표시됩니다. 저장 후 상세정보 조회로 다시 확인할 수 있어요. 특별 휴무는 방문일에 맞춰 재확인해 주세요.');
  }
  function clearGenerated(form){const record=generated.get(form);if(!record)return;for(const [name,item] of record){const c=form.elements.namedItem(name);if(c&&c.value===item.value&&c.dataset?.placeTouched!=='1'&&!(name==='category'&&form.dataset.categoryTouched))c.value=item.before;}generated.delete(form);}
  function savedLabel(raw,id){const supplied=smartMapInfo(raw||'').name;return supplied&&!/^place_id:/i.test(supplied)?supplied:'지도 장소 · '+id.slice(-8);}
  function prepareSave(form,obj){
    if(!String(obj.name||'').trim()&&obj.googlePlaceId){const resolved=linkLabels.get(form);obj.name=savedLabel(resolved?.raw===obj.mapLink?resolved.expanded:obj.mapLink,obj.googlePlaceId);}
    return obj;
  }
  function schedule(input,mode,force=false,manualQuery=''){
    const box=input.closest('.v51-map-field');if(!box||cloudReadOnly)return;
    const link=box.querySelector('[data-map-autofill]'),saved=box.querySelector('[name=googlePlaceId]'),panel=box.querySelector('[data-place-panel]');
    const raw=link.value.trim(),stamp=mode+'|'+raw+'|'+manualQuery;
    if(mode==='link'&&linkLabels.get(link.form)?.raw!==raw)linkLabels.delete(link.form);
    const old=jobs.get(box);if(!force&&old?.stamp===stamp)return;
    if(old&&(old.raw!==raw||old.stamp!==stamp||force))clearGenerated(link.form);
    clearTimeout(old?.timer);const job={stamp,raw};jobs.set(box,job);panel.replaceChildren();
    const active=()=>box.isConnected&&!cloudReadOnly&&jobs.get(box)===job;
    let info=smartMapInfo(raw);
    let id=mode==='saved'?saved.value:'';
    function idFrom(info){if(!info.mapLink)return '';const u=new URL(info.mapLink);return u.searchParams.get('query_place_id')||u.searchParams.get('place_id')||u.searchParams.get('q')?.match(/^place_id:([\w-]+)$/)?.[1]||u.href.match(/!1s(ChI[\w-]+)/)?.[1]||'';}
    if(mode==='link'){id=idFrom(info);saved.value=raw===link.defaultValue?saved.defaultValue:'';if(!id&&saved.value)id=saved.value;}
    const typedSearch=!info.mapLink&&raw&&!/^https?:\/\//i.test(raw);
    let query=manualQuery||info.name||(typedSearch?raw:'');if(/^place_id:/i.test(query))query='';
    const isShort=shortLink(raw)&&!manualQuery&&!id;
    function fallback(){panel.replaceChildren();line(panel,'Google 단축 링크에는 장소 정보가 없어 바로 읽을 수 없어요. 장소명과 도시를 입력하면 이 화면에서 자동 연결할 수 있어요.');const actions=document.createElement('div');actions.className='places-short-actions';const open=document.createElement('a');open.className='btn ghost';open.href=raw;open.target='_blank';open.rel='noopener noreferrer';open.textContent='Google 지도에서 장소 확인 ↗';actions.append(open);panel.append(actions);const label=document.createElement('label');label.textContent='장소명 · 도시';const search=document.createElement('input');search.type='search';search.placeholder='예: 야키니쿠 토라지 텐진 후쿠오카';label.append(search);panel.append(label);button(panel,'이 이름으로 자동입력',()=>{if(search.value.trim())schedule(input,'search',true,search.value.trim());});line(panel,'단축 링크까지 자동 처리하려면 설정의 링크 해석 서버 주소가 필요해요.');}
    if(!raw&&!manualQuery&&mode!=='saved')return;
    if(!info.mapLink&&!manualQuery&&!typedSearch&&mode!=='saved'){if(raw)line(panel,'Google 지도 링크 형식을 확인하거나 장소명과 도시를 입력해 주세요.');return;}
    if(!id&&!query&&!isShort){fallback();return;}
    if(!key()){line(panel,'실제 장소 조회는 설정에서 Google Places 키를 등록한 뒤 사용할 수 있어요.');return;}
    const error=e=>{if(active()){job.stamp=null;if(e.message==='short'){fallback();return;}panel.textContent=e.message==='reload'?'변경한 키를 적용하려면 새로고침해 주세요.':e.message==='limit'?'오늘 이 브라우저의 조회 한도 '+limit()+'회에 도달했어요.':e.message==='api-disabled'?'Google Cloud에서 Places API (New)를 사용 설정해 주세요.':e.message==='referrer'?'현재 사이트 주소가 API 키의 웹사이트 제한에 등록되어 있지 않아요.':e.message==='billing'?'Google Cloud 결제 계정 연결을 확인해 주세요.':'장소를 조회하지 못했어요. API 키와 연결 상태를 확인한 뒤 다시 조회해 주세요.';}};
    async function details(Place,placeId){
      if(!active())return;panel.textContent='상세 정보를 조회하고 있어요…';
      await reserve();if(!active())return;
      const p=new Place({id:placeId});await p.fetchFields({fields});if(!active())return;
      panel.replaceChildren();liveFields(panel,p);
      const form=link.form;
      if(manualQuery){const c=form.elements.namedItem('name');if(c&&!c.value.trim())c.value=manualQuery;}
      const country=p.addressComponents?.find(part=>part.types?.includes('country'))?.shortText;
      const localLanguage={JP:'ja',KR:'ko'}[country];
      const localName=localLanguage&&p.displayNameLanguageCode?.split('-')[0]===localLanguage?p.displayName:null;
      writeField(form,'name',p.displayName);writeField(form,'place',p.displayName);writeField(form,'localName',localName);writeField(form,'localAddress',p.formattedAddress);writeField(form,'phone',p.internationalPhoneNumber);
      const categoryControl=form.elements.namedItem('category');
      if(categoryControl&&!form.dataset.categoryTouched&&['기타','관광',''].includes(categoryControl.value)){
        let cat=categoryFor(p);if(categoryControl.tagName==='SELECT'&&['식당','카페','빵·디저트'].includes(cat))cat='식비';
        const choices=categoryControl.tagName==='SELECT'?Array.from(categoryControl.options):Array.from(form.querySelectorAll('input[name=category]'));
        if(choices.some(o=>o.value===cat)&&cat!==categoryControl.value){let record=generated.get(form);if(!record){record=new Map();generated.set(form,record);}record.set('category',{before:categoryControl.value,value:cat});categoryControl.value=cat;}
      }
      const address=form.elements.namedItem('localAddress');const details=address?.closest?.('details');if(details)details.open=true;
      saved.value=placeId;
      if(typedSearch&&!manualQuery){link.value='';line(panel,'장소명 검색으로 연결했어요. Google 장소 ID는 함께 저장됩니다.');}
      if(p.regularOpeningHours?.weekdayDescriptions)sessionHours.set(placeId,{time:Date.now(),days:p.regularOpeningHours.weekdayDescriptions});
      if(generated.get(form)?.has('name'))line(panel,'자동 입력된 이름과 주소가 입력칸에 적용됐어요. 저장 전에 한 번 확인해 주세요.');
      line(panel,'연결 ID도 함께 저장되어 일정 상세에서 최신 영업시간과 전화번호를 다시 확인할 수 있어요.');
      if(form.elements.namedItem('koreanName')){
        const lang={JP:'ja',KR:'ko',US:'en',GB:'en',FR:'fr',DE:'de',IT:'it',TH:'th',TW:'zh-TW',CN:'zh-CN',ES:'es',VN:'vi'}[country];
        const loadName=async(language,field,label)=>{try{await reserve();if(!active())return;const localized=new Place({id:placeId,requestedLanguage:language});await localized.fetchFields({fields:['displayName','displayNameLanguageCode','attributions']});if(!active())return;const value=localized.displayName;if(!value){line(panel,'해당 언어의 이름 정보가 없어요.');return;}line(panel,label+': '+value);credit(panel,localized);if(field==='koreanName'){if(localized.displayNameLanguageCode?.split('-')[0]==='ko'||/[가-힣]/.test(value))writeField(form,field,value);else line(panel,'한국어 이름이 제공되지 않아 한글 별칭을 직접 입력할 수 있어요.');}else {writeField(form,'name',value,true);writeField(form,'place',value,true);writeField(form,'localName',value,true);}}catch{if(active())line(panel,'이름을 조회하지 못했어요. 직접 입력해 주세요.');}};
        const needsLocal=lang&&lang!=='ko'&&p.displayNameLanguageCode?.split('-')[0]!==lang;
        if(needsLocal)await loadName(lang,'name','현지어 이름');
        if(!active())return;
        if(p.displayNameLanguageCode?.split('-')[0]==='ko'||/[가-힣]/.test(p.displayName||''))writeField(form,'koreanName',p.displayName);
        else if(!String(form.elements.namedItem('koreanName')?.value||'').trim())await loadName('ko','koreanName','한글 이름 추천');
        if(!active())return;
        if(needsLocal)button(panel,'현지어 이름 다시 조회',()=>loadName(lang,'name','현지어 이름'));
        button(panel,'한글 이름 다시 조회',()=>loadName('ko','koreanName','한글 이름 추천'));
        line(panel,'한글 별칭도 입력칸에 적용되며 저장 전에 직접 수정할 수 있어요.');
      }
    }
    job.timer=setTimeout(async()=>{try{
      if(!active())return;
      if(isShort){if(!resolver()){fallback();return;}panel.textContent='단축 링크를 해석하고 있어요…';const expanded=await expandShort(raw);if(!active())return;info=smartMapInfo(expanded);linkLabels.set(link.form,{raw,expanded});id=idFrom(info);query=info.name||'';if(!id&&!query){fallback();return;}}
      panel.textContent='Google Maps에서 조회하고 있어요…';
      let Place;try{({Place}=await sdk());}catch(e){throw googleError(e,'sdk');}if(!active())return;
      if(id){await details(Place,id);return;}
      await reserve();if(!active())return;
      const request={textQuery:query,fields:['id','displayName','formattedAddress','attributions'],maxResultCount:5};
      if(info.latitude!=null)request.locationBias={center:{lat:info.latitude,lng:info.longitude},radius:500};
      let places;try{({places}=await Place.searchByText(request));}catch(e){throw googleError(e,'places');}if(!active())return;
      panel.replaceChildren();
      if(places.length===1){await details(Place,places[0].id);return;}
      line(panel,places.length?'검색 후보가 여러 곳이에요. 주소를 확인하고 지점을 선택해 주세요.':'검색 결과가 없어요. 지점명이나 도시를 포함한 긴 링크를 붙여넣어 주세요.');
      for(const p of places){credit(panel,p);button(panel,[p.displayName,p.formattedAddress].filter(Boolean).join(' · '),()=>details(Place,p.id).catch(error));}
    }catch(e){error(e);}},500);
  }
  function viewDetails(button){
    const box=button.closest('[data-google-detail-id]'),panel=box.querySelector('[data-place-panel]');
    if(!key()){panel.textContent='설정에서 Google Places 키를 등록해 주세요.';return;}
    if(button.disabled||cloudReadOnly)return;button.disabled=true;panel.textContent='조회 중…';
    (async()=>{try{const {Place}=await sdk();if(!box.isConnected||cloudReadOnly)return;await reserve();const p=new Place({id:box.dataset.googleDetailId});await p.fetchFields({fields});if(box.isConnected&&!cloudReadOnly){panel.replaceChildren();liveFields(panel,p);if(p.regularOpeningHours?.weekdayDescriptions)sessionHours.set(p.id||box.dataset.googleDetailId,{time:Date.now(),days:p.regularOpeningHours.weekdayDescriptions});}}catch(e){if(box.isConnected)panel.textContent=e.message==='limit'?'오늘 조회 한도 '+limit()+'회에 도달했어요.':'조회 실패 · API 설정과 연결 상태를 확인해 주세요.';}finally{button.disabled=false;}})();
  }
  function onUserOpen(kind){if(!key()||cloudReadOnly)return;if(kind==='details'){const b=document.querySelector('[data-place-view]');if(b)viewDetails(b);}else{const b=document.querySelector('[data-place-refresh]');if(b){const link=b.closest('.v51-map-field').querySelector('[data-map-autofill]');schedule(link,'saved');}}}
  document.addEventListener('input',e=>{
    if(e.target.matches('[data-map-autofill]'))schedule(e.target,'link');
    else if(e.target.form?.querySelector('[data-map-autofill]')){e.target.dataset.placeTouched='1';if(e.target.name==='category')e.target.form.dataset.categoryTouched='1';}
  });
  document.addEventListener('click',async e=>{
    if(cloudReadOnly)return;
    if(e.target.matches('[data-place-view]')){viewDetails(e.target);return;}
    if(e.target.matches('[data-place-retry],[data-place-refresh]')){const link=e.target.closest('.v51-map-field').querySelector('[data-map-autofill]');schedule(link,e.target.hasAttribute('data-place-refresh')?'saved':'link',true);return;}
    if(e.target.matches('[data-resolver-save]')){const panel=e.target.closest('.panel'),value=panel.querySelector('[data-resolver-url]').value.trim(),status=panel.querySelector('[data-key-status]');try{if(value&&new URL(value).protocol!=='https:')throw Error();if(value)localStorage.setItem(resolverSlot,value);else localStorage.removeItem(resolverSlot);status.textContent='단축 링크 해석 설정을 저장했어요.';}catch{status.textContent='HTTPS 서버 주소를 확인해 주세요.';}return;}
    if(e.target.matches('[data-maps-test]')){const panel=e.target.closest('.panel'),status=panel.querySelector('[data-key-status]'),button=e.target;if(button.disabled)return;button.disabled=true;status.textContent='Google 장소와 경로 연결을 확인하고 있어요…';try{const candidates=await routeCandidates('Tokyo Station Japan');if(!candidates.length)throw Error('places');const result=await route('Tokyo Station Japan','Ginza Station Japan','WALKING');status.textContent='연결 정상 · 장소 검색과 경로 조회가 모두 작동해요. 테스트 경로 '+(result.meters/1000).toLocaleString('ko-KR',{maximumFractionDigits:1})+'km · 약 '+result.minutes+'분';}catch(error){status.textContent=error.message==='api-disabled'?'연결 실패 · Maps JavaScript API, Places API (New), Routes API를 사용 설정해 주세요.':error.message==='referrer'?'연결 실패 · 현재 사이트 주소를 API 키의 웹사이트 제한에 추가해 주세요.':error.message==='billing'?'연결 실패 · Google Cloud 결제 계정을 확인해 주세요.':error.message==='invalid-key'?'연결 실패 · API 키가 올바른지 확인해 주세요.':error.message==='limit'?'오늘 기기 조회 한도에 도달했어요.':'연결 실패 · '+String(error.detail||error.message||'Google API 설정을 확인해 주세요.').slice(0,180);}finally{button.disabled=false;}return;}
    if(e.target.matches('[data-key-save],[data-key-remove]')){
      const panel=e.target.closest('.panel'),input=panel.querySelector('[data-places-key]'),status=panel.querySelector('[data-key-status]');
      try{if(e.target.hasAttribute('data-key-remove'))localStorage.removeItem(keySlot);
        else {if(!input.value.trim()){status.textContent='저장할 키를 입력해 주세요.';return;}localStorage.setItem(keySlot,input.value.trim());}
        input.value='';input.placeholder=key()?'등록됨':'API 키 입력';const badge=panel.closest('.v556-settings-disclosure')?.querySelector('summary small');if(badge)badge.textContent=key()?'키 등록됨':'미등록';status.textContent='변경했어요.'+(loading?' 새 키 적용을 위해 새로고침해 주세요.':'');
      }catch{status.textContent='이 브라우저에 키를 저장할 수 없어요.';}
    }

  });
  async function routeCandidates(query,rawLink=''){
    if(cloudReadOnly||!key())throw Error('key');
    let info=smartMapInfo(rawLink),link=info.mapLink||'';
    if(shortLink(link)&&resolver()){try{link=await expandShort(link);info=smartMapInfo(link);}catch{/* use precise query fallback */}}
    let id='';try{const u=new URL(link);id=u.searchParams.get('query_place_id')||u.searchParams.get('place_id')||u.searchParams.get('q')?.match(/^place_id:([\w-]+)$/)?.[1]||u.href.match(/!1s(ChI[\w-]+)/)?.[1]||'';}catch{}
    let Place;try{({Place}=await sdk());}catch(error){throw googleError(error,'sdk');}if(cloudReadOnly)throw Error('key');await reserve();
    if(id){const p=new Place({id});try{await p.fetchFields({fields:['displayName','formattedAddress','attributions']});}catch(error){throw googleError(error,'places');}return [{id,name:p.displayName,address:p.formattedAddress,exact:true}];}
    const textQuery=String(query||info.name||'').trim();if(!textQuery)return [];
    const request={textQuery,fields:['id','displayName','formattedAddress','attributions'],maxResultCount:5};
    if(Number.isFinite(info.latitude)&&Number.isFinite(info.longitude))request.locationBias={center:{lat:info.latitude,lng:info.longitude},radius:1000};
    let places;try{({places}=await Place.searchByText(request));}catch(error){throw googleError(error,'places');}const normalize=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
    const needle=normalize(textQuery),rank=p=>{const name=normalize(p.displayName);return name===needle?0:name.includes(needle)?1:2;};
    return (places||[]).filter(p=>p.id).sort((a,b)=>rank(a)-rank(b)).map((p,index)=>({id:p.id,name:p.displayName,address:p.formattedAddress,exact:index===0&&rank(p)===0}));
  }
  async function routePointInfo(id){
    if(cloudReadOnly||!key())throw Error('key');
    const {Place}=await sdk();if(cloudReadOnly)throw Error('key');await reserve();
    const p=new Place({id});await p.fetchFields({fields:['displayName','formattedAddress','attributions']});
    return {id,name:p.displayName,address:p.formattedAddress,attributions:p.attributions||[]};
  }
  async function legacyRoute(origin,destination,mode,transitMode){
    const DirectionsService=google.maps.DirectionsService;if(!DirectionsService)throw Error('legacy-unavailable');
    const request={origin:origin.startsWith('place_id:')?{placeId:origin.slice(9)}:origin,destination:destination.startsWith('place_id:')?{placeId:destination.slice(9)}:destination,travelMode:google.maps.TravelMode?.[mode]||mode};
    if(mode==='TRANSIT'&&transitMode&&google.maps.TransitMode?.[transitMode])request.transitOptions={modes:[google.maps.TransitMode[transitMode]]};
    const response=await new DirectionsService().route(request),legs=response?.routes?.[0]?.legs||[];
    const meters=legs.reduce((sum,leg)=>sum+(leg.distance?.value||0),0),seconds=legs.reduce((sum,leg)=>sum+(leg.duration?.value||0),0);
    if(!legs.length||!Number.isFinite(meters)||!Number.isFinite(seconds)||meters<0||seconds<0)throw Error('route-empty');
    return {meters,minutes:Math.ceil(seconds/60),provider:'legacy'};
  }
  async function route(origin,destination,mode,transitMode){
    if(cloudReadOnly||!key())throw Error('key');
    if(!origin||!destination||!['WALKING','DRIVING','TRANSIT'].includes(mode))throw Error('route-input');
    let Place;try{({Place}=await sdk());}catch(error){throw googleError(error,'sdk');}if(cloudReadOnly)throw Error('key');
    const endpoint=value=>value.startsWith('place_id:')?new Place({id:value.slice(9)}):value;
    await reserve();if(cloudReadOnly)throw Error('key');
    let modernError;
    try{
      const {Route}=await google.maps.importLibrary('routes');
      if(!Route?.computeRoutes)throw Error('modern-unavailable');
      const {routes}=await Route.computeRoutes({origin:endpoint(origin),destination:endpoint(destination),travelMode:mode,...(mode==='DRIVING'?{routingPreference:'TRAFFIC_UNAWARE'}:{}),fields:['distanceMeters','durationMillis'],...(mode==='TRANSIT'&&['BUS','SUBWAY','TRAIN'].includes(transitMode)?{transitPreference:{allowedTransitModes:[transitMode]}}:{})});
      const r=routes?.[0];if(!r||!Number.isFinite(r.distanceMeters)||!Number.isFinite(r.durationMillis)||r.distanceMeters<0||r.durationMillis<0)throw Error('route-empty');
      return {meters:r.distanceMeters,minutes:Math.ceil(r.durationMillis/60000),provider:'routes'};
    }catch(error){modernError=error;}
    try{return await legacyRoute(origin,destination,mode,transitMode);}catch(error){
      if(modernError?.message==='route-empty'||error?.message==='route-empty')throw Error('route-empty');
      throw googleError(modernError,'routes');
    }
  }
  return {route,routeCandidates,routePointInfo,settings,configured:()=>Boolean(key()),editor,detailEditor,diagnostics,prepareSave,onUserOpen};
})();
