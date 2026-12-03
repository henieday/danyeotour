(() => {
  if(new URLSearchParams(location.search).has('companion-preview')) return;
  const config=window.DANYEO_FIREBASE_CONFIG;
  const configured=!!(config?.apiKey&&config?.projectId&&config?.authDomain&&config?.appId);
  const adminEmail=String(config?.adminEmail||'').trim().toLowerCase();
  const app=window.DanyeoApp;
  const publicToken=new URLSearchParams(location.hash.slice(1)).get('share');
  const maxParts=40,maxShareBytes=700000;
  const utf8=new TextEncoder();
  const localMessage='이 기기에 저장했어요.';
  let services,session,authError='',queued=false,basisDB,publicUnsubscribe,publicLoading=false,publicReloadRequested=false;
  const userChoices=new Set();

  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('');
  const chunks=text=>{
    const parts=[];
    for(let start=0;start<text.length;){
      let end=Math.min(text.length,start+150000);
      if(end<text.length&&/[\uDC00-\uDFFF]/.test(text[end])) end--;
      parts.push(text.slice(start,end));start=end;
    }
    if(parts.length>maxParts||utf8.encode(text).length>4200000) throw new Error('여행 데이터가 클라우드 저장 한도를 넘었어요. 큰 첨부 이미지부터 정리해 주세요.');
    return parts;
  };
  function readCache(key) {
    try {const value=JSON.parse(localStorage.getItem(key));return typeof value?.serialized==='string'?value:null;}
    catch{return null;}
  }
  function cache(s,next) {
    const persisted={...next};
    if(next.dirty&&s.basis?.revision===next.base&&s.basis.text.length<=350000) persisted.basis=s.basis.text;
    localStorage.setItem(s.key,JSON.stringify(persisted));
    s.cache=next;
  }
  function openBasisStore() {
    if(!window.indexedDB) return Promise.resolve(null);
    if(!basisDB) basisDB=new Promise(resolve=>{
      const request=window.indexedDB.open('danyeo-sync-history',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('basis');
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>resolve(null);
      request.onblocked=()=>resolve(null);
    });
    return basisDB;
  }
  async function accessBasis(key,value){
    try{
      const db=await openBasisStore();
      if(!db) return null;
      return await new Promise(resolve=>{
        const tx=db.transaction('basis',value?'readwrite':'readonly'),store=tx.objectStore('basis');
        const request=value?store.put(value,key):store.get(key);
        tx.oncomplete=()=>resolve(request.result??null);
        tx.onerror=tx.onabort=()=>resolve(null);
      });
    }catch{return null;}
  }
  function rememberBasis(s,revision,text){
    s.basis={revision,text};
    void accessBasis(s.key,s.basis);
  }
  async function baseText(s){
    if(s.basis?.revision===s.cache.base) return s.basis.text;
    if(typeof s.cache.basis==='string') return s.cache.basis;
    const prior=await accessBasis(s.key);
    return prior?.revision===s.cache.base?prior.text:null;
  }
  function status(){
    const s=session;
    const waiting=s?.ready&&s.cache.dirty&&s.error?.startsWith('이 기기에 저장했어요.');
    const message=authError||(!s?(configured?'공개된 최신 여행을 보고 있어요.':localMessage):s.conflict?'겹치는 변경이 있어요. 설정에서 항목별로 고를 수 있어요.':
      s.error||(!s.ready?'여행을 불러오고 있어요.':s.cache.dirty?(navigator.onLine?'동기화하고 있어요.':'이 기기에 저장했어요. 연결되면 동기화해요.'):
        '동기화했어요.'));
    let badge='이 기기에 저장했어요.',tone='neutral';
    if(authError){badge='연결 확인';tone='error';}
    else if(!navigator.onLine){badge=s?.cache?.dirty?'오프라인 · 동기화 대기':'오프라인';tone='warning';}
    else if(!s){badge=configured?'공개 여행':badge;}
    else if(s.conflict){badge='겹치는 변경 확인';tone='warning';}
    else if(s.saving){badge='서버에 저장 중';tone='pending';}
    else if(waiting){badge='동기화 대기';tone='warning';}
    else if(s.error&&s.cache?.dirty){badge='서버 저장 실패';tone='error';}
    else if(!s.ready){badge=s.error?'연결 확인':'불러오는 중';tone=s.error?'error':'pending';}
    else if(s.cache.dirty){badge='동기화 대기';tone='pending';}
    else {badge=s.error?'동기화 확인':'서버 저장 완료';tone=s.error?'warning':'success';}
    return {ready:!!s?.ready,user:s?.user?.email||'',message,badge,tone,readOnly:!s};
  }
  function update(render=false){
    const ui=status();
    for(const node of document.querySelectorAll('[data-sync-status]')) node.textContent=ui.message;
    for(const node of document.querySelectorAll('[data-sync-badge]')) app.updateSyncBadge(node);
    if(render) app.rerender();
  }
  function settings(){
    const s=session,ui=status();
    const data=s?.ready&&app.browserSnapshot().trips.length;
    const button=(action,label)=>`<button class="btn ghost" type="button" data-sync-action="${action}">${label}</button>`;
    return `<section class="panel sync-panel"><h2 class="heading">공용 여행 데이터</h2>
      <p class="hint" data-sync-status role="status">${esc(ui.message)}</p>
      ${!configured?'<p>Firebase 웹 앱을 연결하면 모든 방문자가 같은 최신 여행을 볼 수 있어요.</p>':
        s?`<p>관리자 계정으로 로그인했어요.</p><div class="flexgap">
          ${s.conflict?button('resolve','겹치는 항목 확인')
            :s.ready?(data?button('import','이 브라우저의 여행 가져오기'):'')+(s.cache.dirty?button('retry','다시 동기화'):''):button('retry','다시 연결')}
          ${button('sign-out','로그아웃')}</div>`:
          `<p>여행은 공개되어 있어요. 수정은 관리자만 할 수 있어요.</p>${adminEmail?'':`<p class="form-error">firebase-config.js에 관리자 이메일을 먼저 입력해 주세요.</p>`}
          <form data-sync-login class="admin-login-form"><label>관리자 비밀번호<input name="password" type="password" autocomplete="current-password" required></label>
          <button class="btn" type="submit" ${adminEmail?'':'disabled'}>관리자 로그인</button><p data-login-error class="form-error" role="alert"></p></form>`}
    </section>`;
  }
  const doc=(...path)=>services.dbApi.doc(services.db,...path);
  const manifest=s=>doc('danyeoUsers',s.user.uid,'states','travel');
  const part=(s,index)=>doc('danyeoUsers',s.user.uid,'states','travel','parts',String(index));
  const publicDoc=id=>doc('danyeoShares',id);
  const publishedDoc=()=>doc('danyeoPublished','current');
  const publishedPart=index=>doc('danyeoPublished','current','parts',String(index));
  const empty=()=>JSON.stringify({version:6,trips:[],settings:{dateStyle:'short',timeStyle:'24'}});
  function metadata(snapshot){
    const val=snapshot.data();
    return val?{revision:val.revision,count:val.count,shares:val.shares||{},audience:val.audience}:{revision:'',count:0,shares:{}};
  }
  async function loadRemote(s,m){
    if(!m.revision) return empty();
    if(!Number.isInteger(m.count)||m.count<1||m.count>maxParts) throw new Error('클라우드 여행 데이터 형식을 확인해 주세요.');
    const {dbApi}=services;
    const parts=await Promise.all(Array.from({length:m.count},(_,index)=>dbApi.getDocFromServer(part(s,index))));
    const values=parts.map(snapshot=>snapshot.data());
    if(values.some(value=>value?.revision!==m.revision||typeof value.text!=='string')) return null;
    return values.map(value=>value.text).join('');
  }
  async function loadPublished(){
    if(publicLoading){publicReloadRequested=true;return;}
    if(!services||publicToken||session) return;
    publicLoading=true;
    try{
      const snapshot=await services.dbApi.getDocFromServer(publishedDoc());
      if(publicToken||session) return;
      if(!snapshot.exists()){
        app.setReadOnly(true);
        app.loadSnapshot(JSON.parse(empty()),false);
        authError='아직 공개된 여행이 없어요. 관리자 로그인이 필요해요.';
        return;
      }
      const meta=snapshot.data();
      if(meta.audience!=='companion-v1') throw new Error('관리자가 동행자 공개본을 갱신해야 해요.');
      if(!Number.isInteger(meta.count)||meta.count<1||meta.count>maxParts||!(/^[a-f0-9]{32}$/.test(meta.revision||''))) throw new Error('공개 여행 데이터 형식을 확인해 주세요.');
      const parts=await Promise.all(Array.from({length:meta.count},(_,index)=>services.dbApi.getDocFromServer(publishedPart(index))));
      if(publicToken||session) return;
      const values=parts.map(part=>part.data());
      if(values.some(value=>value?.audience!=='companion-v1'||value?.revision!==meta.revision||typeof value.text!=='string')) throw new Error('여행 정보를 다시 불러와 주세요.');
      const data=JSON.parse(values.map(value=>value.text).join(''));
      app.setReadOnly(true);
      app.loadSnapshot(data,false);
      authError='';
    }catch(error){
      authError=error.code==='permission-denied'?'공개본을 준비하고 있어요. 관리자 로그인과 동기화 후 다시 열어 주세요.':'최신 여행을 불러오지 못했어요. 연결을 확인해 주세요.';
    }finally{
      publicLoading=false;update(true);
      if(publicReloadRequested){publicReloadRequested=false;void loadPublished();}
    }
  }
  function watchPublished(){
    publicUnsubscribe?.();
    publicUnsubscribe=null;
    app.setReadOnly(true);
    if(!services||publicToken||session) return;
    publicUnsubscribe=services.dbApi.onSnapshot(publishedDoc(),()=>{void loadPublished();},error=>{
      authError=error.code==='permission-denied'?'공개본을 준비하고 있어요. 관리자 로그인과 동기화 후 다시 열어 주세요.':'최신 여행에 연결하지 못했어요.';
      update(true);
    });
    void loadPublished();
  }
  function applyRemote(s,m,text,data,dirty){
    const previous=s.cache,basis=s.basis;
    s.basis={revision:m.revision,text};
    try{
      cache(s,{serialized:JSON.stringify(data),base:m.revision,dirty});
      app.loadSnapshot(data,!s.ready);
    }catch(error){
      s.basis=basis;
      if(previous) cache(s,previous);
      throw error;
    }
    rememberBasis(s,m.revision,text);
    s.shares=m.shares;
    s.ready=true;
    s.conflict=null;
    s.error='';
    app.setReadOnly(false);
    if(dirty) queue();
  }
  async function receive(s,m){
    if(s!==session) return;
    if(s.loading||s.saving){s.refresh=true;return;}
    if(s.ready&&s.cache.base===m.revision){
      s.shares=m.shares;
      if(m.revision&&m.audience!=='companion-v1'){cache(s,{...s.cache,dirty:true});queue();}
      return;
    }
    if(app.editing()){s.deferred=true;return;}
    s.loading=true;
    try{
      const text=await loadRemote(s,m);
      if(s!==session) return;
      if(text===null){s.refresh=true;return;}
      if(app.editing()){s.deferred=true;return;}
      const remote=JSON.parse(text);
      if(s.cache?.dirty){
        const base=await baseText(s);
        if(s!==session) return;
        if(app.editing()){s.deferred=true;return;}
        const local=JSON.parse(s.cache.serialized);
        const ancestor=base?JSON.parse(base):null;
        const result=window.DanyeoMerge.merge(ancestor,local,remote);
        if(result.conflicts.length){
          s.conflict={m,text,remote,ancestor,entries:result.conflicts};
          return;
        }
        applyRemote(s,m,text,result.data,true);
      }else applyRemote(s,m,text,remote,!!m.revision&&m.audience!=='companion-v1');
    }catch(error){
      if(s===session) s.error=error.code==='permission-denied'?'Firestore 저장 권한을 확인해 주세요.':'여행을 불러오지 못했어요. 연결을 확인해 주세요.';
    }finally{
      s.loading=false;
      if(s===session){update(true);if(s.refresh){s.refresh=false;setTimeout(()=>refresh(s),450);}}
    }
  }
  async function refresh(s=session){
    if(!s||s!==session||s.loading||s.saving) return;
    try{
      const snapshot=await services.dbApi.getDocFromServer(manifest(s));
      if(s!==session) return;
      const m=metadata(snapshot);
      if(s.cache?.dirty&&m.revision===s.cache.base){s.shares=m.shares;s.conflict=null;await flush(s);}
      else await receive(s,m);
    }catch{if(s===session){s.error='클라우드에 연결하지 못했어요.';update(true);}}
  }
  function projection(id,prefs,allowEmpty=false){
    const result=app.exportSchedule(id,prefs.date,prefs);
    if(!result||!result.days.length&&!allowEmpty) return null;
    const payload=JSON.stringify(result);
    return utf8.encode(payload).length<=maxShareBytes?payload:null;
  }
  function queue(){
    if(queued) return;
    queued=true;
    setTimeout(()=>{queued=false;flush(session);},400);
  }
  function save(serialized){
    const s=session;
    if(!s?.ready) return false;
    cache(s,{...s.cache,serialized,dirty:true});
    s.error='';
    if(s.conflict){
      s.conflict.entries=window.DanyeoMerge.merge(s.conflict.ancestor,JSON.parse(serialized),s.conflict.remote).conflicts;
      if(!s.conflict.entries.length){s.conflict=null;s.deferred=true;}
    }
    update();
    queue();
    return true;
  }
  async function write(s,change){
    if(s!==session||!s?.ready) throw new Error('로그인하고 여행을 불러온 뒤 시도해 주세요.');
    if(s.saving||s.loading) throw new Error('저장을 마친 뒤 다시 시도해 주세요.');
    if(s.conflict) throw new Error('설정에서 동기화할 여행을 선택해 주세요.');
    if(!navigator.onLine) throw new Error('인터넷에 연결한 뒤 다시 시도해 주세요.');
    const stored=s.cache;
    const parts=chunks(stored.serialized);
    const publicParts=chunks(JSON.stringify(app.companionData(JSON.parse(stored.serialized))));
    const publicBytes=publicParts.reduce((size,text)=>size+utf8.encode(text).length,0);
    const id=token(),shares={...s.shares};
    if(change?.remove) delete shares[change.id];
    if(change?.prefs){
      if(!Object.hasOwn(shares,change.id)&&Object.keys(shares).length>=20) throw new Error('보기 전용 링크는 여행 20개까지 만들 수 있어요.');
      const shareToken=Object.hasOwn(shares,change.id)?shares[change.id].token:token();
      if(!projection(change.id,change.prefs)) throw new Error('공유할 날짜 범위를 줄이거나 선택 항목을 줄여 주세요.');
      shares[change.id]={...change.prefs,token:shareToken};
    }
    const updates=[],removals=new Set(Object.values(s.shares).map(entry=>entry.token));
    let skippedShare=false,bytes=utf8.encode(stored.serialized).length;
    const ordered=Object.entries(shares).sort(([a],[b])=>Number(b===change?.id)-Number(a===change?.id));
    for(const [tripId,prefs] of ordered){
      if(!app.exportSchedule(tripId,'all')){delete shares[tripId];continue;}
      removals.delete(prefs.token);
      const payload=projection(tripId,prefs,true);
      const size=payload?utf8.encode(payload).length:0;
      if(payload&&bytes+size+publicBytes<8000000){updates.push({token:prefs.token,payload});bytes+=size;}
      else skippedShare=true;
    }
    const dbApi=services.dbApi;
    s.saving=true;update();
    try{
      const conflict=await dbApi.runTransaction(services.db,async transaction=>{
        const prev=metadata(await transaction.get(manifest(s)));
        if(prev.revision!==stored.base) return prev;
        const publishedPrev=metadata(await transaction.get(publishedDoc()));
        parts.forEach((text,index)=>transaction.set(part(s,index),{revision:id,text}));
        for(let index=parts.length;index<prev.count;index++) transaction.delete(part(s,index));
        publicParts.forEach((text,index)=>transaction.set(publishedPart(index),{revision:id,text,audience:'companion-v1'}));
        for(let index=publicParts.length;index<publishedPrev.count;index++) transaction.delete(publishedPart(index));
        for(const update of updates) transaction.set(publicDoc(update.token),{owner:s.user.uid,payload:update.payload,updatedAt:dbApi.serverTimestamp()});
        for(const removed of removals) transaction.delete(publicDoc(removed));
        transaction.set(manifest(s),{revision:id,count:parts.length,shares,audience:'companion-v1',updatedAt:dbApi.serverTimestamp()});
        transaction.set(publishedDoc(),{revision:id,count:publicParts.length,audience:'companion-v1',updatedAt:dbApi.serverTimestamp()});
        return null;
      });
      if(s!==session) return;
      if(conflict){s.refresh=true;throw new Error('다른 기기의 변경을 확인하고 있어요.');}
      const newer=s.cache!==stored;
      rememberBasis(s,id,stored.serialized);
      cache(s,{serialized:newer?s.cache.serialized:stored.serialized,base:id,dirty:newer});
      s.shares=shares;
      s.error=skippedShare?'여행은 저장했어요. 공유할 일정이 길어서 링크는 이전 내용을 보여줘요.':'';
    }finally{
      s.saving=false;
      if(s===session){
        update(true);
        if(s.refresh){s.refresh=false;setTimeout(()=>refresh(s),0);}
        else if(s.cache?.dirty&&!s.conflict&&s.cache.base===id) queue();
      }
    }
  }
  async function flush(s=session){
    if(!s?.ready||!s.cache.dirty||s.saving||s.loading||s.conflict||!navigator.onLine) return;
    try{await write(s);}
    catch(error){
      if(s!==session) return;
      s.error=s.conflict?'':error.code==='permission-denied'?'Firestore 저장 권한을 확인해 주세요.'
        :error.code==='unavailable'?'이 기기에 저장했어요. 연결되면 다시 동기화해요.':error.message||'동기화하지 못했어요.';
      update(true);
    }
  }
  function link(id){
    const entry=session?.shares?.[id];
    if(!entry) return null;
    const url=new URL(location.pathname,location.origin);
    url.hash='share='+entry.token;
    return {...entry,url:url.href};
  }
  async function authChanged(user){
    const prior=session;
    prior?.unsubscribe?.();
    session=null;
    authError='';
    if(!user||!adminEmail||String(user.email||'').trim().toLowerCase()!==adminEmail){
      app.setReadOnly(true);
      if(prior) app.loadSnapshot(JSON.parse(empty()),true);
      document.getElementById('companion-preview-dialog')?.close();
      if(user) authError='이 계정은 관리자 계정이 아니에요.';
      watchPublished();
      update(true);return;
    }
    publicUnsubscribe?.();publicUnsubscribe=null;
    app.setReadOnly(true);
    const key='danyeo-cloud:'+config.projectId+':'+user.uid;
    const s={key,user,ready:false,cache:readCache(key),shares:{},conflict:null};
    session=s;
    if(prior?.ready&&prior.user.uid!==user.uid) app.loadSnapshot(JSON.parse(empty()),true);
    if(s.cache){
      try{
        if(!s.cache.dirty) rememberBasis(s,s.cache.base,s.cache.serialized);
        else if(s.cache.basis) s.basis={revision:s.cache.base,text:s.cache.basis};
        app.loadSnapshot(JSON.parse(s.cache.serialized),true);
        s.ready=true;
        app.setReadOnly(false);
      }
      catch{s.cache=null;}
    }
    s.unsubscribe=services.dbApi.onSnapshot(manifest(s),{includeMetadataChanges:true},snapshot=>{
      if(s!==session||snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites) return;
      const remote=metadata(snapshot);
      if(s.cache?.dirty&&s.cache.base===remote.revision){s.shares=remote.shares;flush(s);}
      else receive(s,remote);
    },()=>{
      if(s===session){s.error='Firestore에 연결하지 못했어요. 프로젝트와 저장 권한을 확인해 주세요.';update(true);}
    });
    update(true);
  }
  async function start(){
    const path='https://www.gstatic.com/firebasejs/13.4.0/';
    const [base,authApi,dbApi]=await Promise.all([import(path+'firebase-app.js'),import(path+'firebase-auth.js'),import(path+'firebase-firestore.js')]);
    const firebase=base.initializeApp(config);
    services={authApi,dbApi,auth:authApi.getAuth(firebase),db:dbApi.getFirestore(firebase)};
    if(publicToken){
      if(!/^[a-f0-9]{32}$/.test(publicToken)){
        window.DanyeoExport.showShared(null,'공유 주소를 확인해 주세요.');return;
      }
      dbApi.onSnapshot(publicDoc(publicToken),snapshot=>{
        try{
          if(!snapshot.exists()){window.DanyeoExport.showShared(null,'이 일정의 공유가 종료됐어요.');return;}
          const data=JSON.parse(snapshot.data().payload);
          if(!Array.isArray(data.days)||!data.days.every(day=>/^\d{4}-\d{2}-\d{2}$/.test(day.date)&&Array.isArray(day.rows))) throw Error();
          window.DanyeoExport.showShared(data);
        }catch{window.DanyeoExport.showShared(null,'일정을 열 수 없어요.');}
      },()=>window.DanyeoExport.showShared(null,'공유 일정을 불러오지 못했어요.'));
      return;
    }
    authApi.onAuthStateChanged(services.auth,authChanged);
    setInterval(()=>{
      const s=session;
      if(s?.deferred&&!s.loading&&!s.saving&&!app.editing()){
        s.deferred=false;
        refresh(s);
      }
      if(s?.ready&&s.cache.dirty&&!s.conflict&&navigator.onLine) flush(s);
    },8000);
  }
  function showConflicts(s){
    const c=s.conflict;
    const body=c.entries.map((entry,index)=>`<fieldset><legend>${esc(entry.topic)}</legend>
      <label><input type="radio" name="conflict-${index}" value="local" required><span><strong>이 기기</strong><small>${esc(entry.local)}</small></span></label>
      <label><input type="radio" name="conflict-${index}" value="remote" required><span><strong>다른 기기</strong><small>${esc(entry.remote)}</small></span></label>
    </fieldset>`).join('');
    let dialog=document.getElementById('sync-dialog');
    if(!dialog){
      dialog=document.createElement('dialog');
      dialog.id='sync-dialog';dialog.className='danyeo-dialog danyeo-sheet';
      document.body.append(dialog);
    }
    dialog.setAttribute('aria-labelledby','sync-dialog-title');
    dialog.innerHTML=`<form>
      <h2 id="sync-dialog-title">겹치는 변경 확인</h2>
      <p class="hint">이 항목에 남길 내용을 선택해 주세요. 겹치지 않는 변경은 모두 유지돼요.</p>
      <div class="sync-conflict-list">${body}</div>
      <p class="hint" data-conflict-note role="status"></p>
      <div class="flexgap"><button class="btn ghost" type="button" data-conflict-close>취소</button>
      <button class="btn" type="submit">선택한 내용 저장</button></div>
    </form>`;
    const form=dialog.querySelector('form');
    const button=document.querySelector('[data-sync-action=resolve]');
    dialog.onclose=()=>button?.focus({preventScroll:true});
    dialog.onclick=event=>{if(event.target.closest('[data-conflict-close]')) dialog.close();};
    form.onsubmit=event=>{
      event.preventDefault();
      const note=form.querySelector('[data-conflict-note]');
      if(s!==session||s.conflict!==c){note.textContent='겹치는 항목이 바뀌었어요. 창을 닫고 다시 확인해 주세요.';return;}
      const input=new FormData(form);
      const choices=Object.fromEntries(c.entries.map((entry,index)=>[entry.id,input.get('conflict-'+index)]));
      try{
        const result=window.DanyeoMerge.merge(c.ancestor,JSON.parse(s.cache.serialized),c.remote,choices);
        if(result.conflicts.length){note.textContent='남길 내용을 고르거나, 창을 닫고 다시 확인해 주세요.';return;}
        applyRemote(s,c.m,c.text,result.data,true);
        dialog.close();
        update(true);
      }catch{note.textContent='선택한 내용을 저장하지 못했어요. 이 기기의 저장 공간을 확인해 주세요.';}
    };
    if(!dialog.open) dialog.showModal();
  }
  const startup=configured?start().catch(()=>{
    authError='Firebase 연결을 시작하지 못했어요. 설정과 인터넷 연결을 확인해 주세요.';
    if(publicToken) window.DanyeoExport.showShared(null,authError);
    update(true);
  }):Promise.resolve();
  if(publicToken) window.DanyeoExport.showShared(null,configured?'공유 일정을 불러오고 있어요.':'이 사이트의 일정 공유가 설정되지 않았어요.');

  document.addEventListener('click',async event=>{
    const button=event.target.closest?.('[data-sync-action]');
    if(!button) return;
    const action=button.dataset.syncAction;
    if(userChoices.has(action)) return;
    userChoices.add(action);button.disabled=true;
    try{
      await startup;
      const s=session;
      if(action==='sign-in'){
        return;
      }
      if(action==='sign-out'){
        if(s?.cache?.dirty&&!confirm('아직 동기화하지 않은 변경이 있어요. 이 기기에 저장하고 로그아웃할까요?')) return;
        await services.authApi.signOut(services.auth);
      }
      if(action==='retry') await refresh();
      if(action==='import'&&s?.ready){
        const local=app.browserSnapshot(),current=app.snapshot();
        const ids=new Set(current.trips.map(trip=>trip.id));
        const added=local.trips.filter(trip=>!ids.has(trip.id));
        if(!added.length){s.error='가져올 새 여행이 없어요.';update();return;}
        if(!confirm(`이 브라우저의 여행 ${added.length}개를 이 계정에 가져올까요?`)) return;
        const merged={...current,trips:[...current.trips,...added]};
        save(JSON.stringify(merged));
        app.loadSnapshot(merged);
      }
      if(action==='resolve'&&s?.conflict) showConflicts(s);
    }catch(error){
      const message=error.code==='auth/unauthorized-domain'?'Firebase Authentication에서 이 사이트 도메인을 허용해 주세요.'
        :error.code==='auth/popup-closed-by-user'?'로그인 창을 닫았어요.':error.message||'다시 시도해 주세요.';
      if(session) session.error=message;else authError=message;
      update(true);
    }finally{
      userChoices.delete(action);button.disabled=false;
    }
  });
  document.addEventListener('submit',async event=>{
    const form=event.target.closest?.('[data-sync-login]');
    if(!form) return;
    event.preventDefault();
    const email=adminEmail,password=form.elements.password.value;
    const note=form.querySelector('[data-login-error]');
    if(!email){note.textContent='관리자 계정 설정을 확인해 주세요.';return;}
    const submit=form.querySelector('[type=submit]');submit.disabled=true;note.textContent='로그인하고 있어요.';
    try{await startup;await services.authApi.signInWithEmailAndPassword(services.auth,email,password);}
    catch(error){note.textContent=error.code==='auth/invalid-credential'||error.code==='auth/wrong-password'?'관리자 비밀번호를 확인해 주세요.':'로그인하지 못했어요. Firebase 관리자 계정 설정을 확인해 주세요.';}
    finally{submit.disabled=false;}
  });
  window.addEventListener('online',()=>{update();refresh();});
  window.addEventListener('offline',()=>update());
  window.DanyeoCloud={status,settings,save,link,
    publish:(id,prefs)=>write(session,{id,prefs}),revoke:id=>write(session,{id,remove:true})};
  if(!publicToken) update(true);
})();
