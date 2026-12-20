(() => {
  if(new URLSearchParams(location.search).has('companion-preview')&&window.parent!==window) return;
  const config=window.DANYEO_FIREBASE_CONFIG;
  const configured=!!(config?.apiKey&&config?.projectId&&config?.authDomain&&config?.appId);
  const cloudRequested=!!config?.projectId;
  const privateEntry=!!config?.privateHome||document.documentElement?.dataset?.danyeoPrivate==='1';
  const adminEmail=String(config?.adminEmail||'').trim().toLowerCase();
  const app=window.DanyeoApp;
  const publicToken=new URLSearchParams(location.hash.slice(1)).get('share');
  const maxParts=40,maxShareBytes=700000;
  const utf8=new TextEncoder();
  const localMessage='이 기기에 저장됨';
  let services,session,authError='',queued=false,basisDB,publicUnsubscribe,publicLoading=false,publicReloadRequested=false;
  let publicPhase=configured?'loading':'ready',publicLoaded=false,publicError='',authResolved=false,startup,authUnsubscribe,authTimer;
  const listTimeout=12000;
  function withDeadline(promise){
    let timer;
    return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(new Error('서버 응답 시간이 초과됐어요.'),{code:'deadline-exceeded'})),listTimeout);})]).finally(()=>clearTimeout(timer));
  }
  function serverRead(ref){return withDeadline(services.dbApi.getDocFromServer(ref));}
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
    try {const value=JSON.parse(localStorage.getItem(key));return validCache(value)?value:null;}
    catch{return null;}
  }
  function cache(s,next,{preserveRejected=false}={}) {
    const persisted={...next,checkpointAt:new Date().toISOString()};
    const disk=readCache(s.key);
    if(disk && (!s.cache||disk.serialized!==s.cache.serialized||disk.base!==s.cache.base||disk.dirty!==s.cache.dirty) && (disk.serialized!==next.serialized||disk.base!==next.base||disk.dirty!==next.dirty)) {
      s.tabConflict=true;
      if(preserveRejected){
        const record=makeArchive(s,'tab-conflict',persisted,disk);
        // Preserve the rejected draft synchronously before reporting failure. IDB is an additional copy.
        const durable=writeArchiveLocal(record);
        s.rejectedArchive=record;s.rejectedDurable=durable;
        void persistArchive(record).then(ok=>{if(s===session){s.rejectedDurable=ok||durable;update();}});
      }
      s.error=s.rejectedDurable?'다른 탭의 변경과 충돌했어요. 두 변경은 복구 기록에 보관했어요.':'다른 탭의 변경과 충돌했어요. 입력 내용을 백업한 뒤 다시 열어 주세요.';
      update();
      throw new Error(s.error);
    }
    delete persisted.basis;
    if(next.dirty){
      const baseline=s.basis?.revision===next.base?s.basis.text:(s.cache?.base===next.base?next.basis:undefined);
      if(typeof baseline==='string'&&baseline.length<=350000) persisted.basis=baseline;
    }
    try{
      try{localStorage.setItem(s.key,JSON.stringify(persisted));}
      catch(error){
        if(error.name!=='QuotaExceededError'||!persisted.basis) throw error;
        delete persisted.basis;localStorage.setItem(s.key,JSON.stringify(persisted));
      }
    }catch(error){
      if(preserveRejected&&s.cache){
        const record=makeArchive(s,'local-save-failure',persisted,s.cache);
        const durable=writeArchiveLocal(record);s.rejectedArchive=record;s.rejectedDurable=durable;
        void persistArchive(record).then(ok=>{if(s===session){s.rejectedDurable=ok||durable;update();}});
      }
      throw error;
    }
    s.cache=persisted;
    void checkpoint(s.key,persisted);
  }
  function openBasisStore() {
    if(!window.indexedDB) return Promise.resolve(null);
    if(!basisDB) basisDB=new Promise(resolve=>{
      let request;try{request=window.indexedDB.open('danyeo-sync-history',3);}catch{resolve(null);return;}
      request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains('basis')) db.createObjectStore('basis');if(!db.objectStoreNames.contains('checkpoints')) db.createObjectStore('checkpoints');if(!db.objectStoreNames.contains('archives')) db.createObjectStore('archives');};
      request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();basisDB=null;};resolve(db);};
      request.onerror=()=>resolve(null);
      request.onblocked=()=>resolve(null);
    });
    return basisDB;
  }
  async function history(key, next){
    const db=await openBasisStore();
    if(!db) return null;
    return new Promise(resolve=>{
      try{
        const tx=db.transaction('checkpoints',next?'readwrite':'readonly'),store=tx.objectStore('checkpoints');
        let records=[];
        const req=store.get(key);
        req.onsuccess=()=>{
          records=Array.isArray(req.result)?req.result:[];
          if(next){
            // Retain the latest draft, previous distinct draft, and last acknowledged server version.
            const prior=records.filter(r=>r.serialized!==next.serialized);
            const clean=prior.find(r=>!r.dirty);
            records=[next,...prior.slice(0,2)];
            if(clean&&!records.includes(clean)) records.push(clean);
            store.put(records,key);
          }
        };
        tx.oncomplete=()=>resolve(records);
        tx.onerror=tx.onabort=()=>resolve(null);
      }catch{resolve(null);}
    });
  }
  async function checkpoint(key,next){
    const records=await history(key,next);
    if(session?.key===key){session.backupOK=!!records;update();}
  }
  function validCache(value){
    try{if(typeof value?.serialized!=='string'||typeof value.base!=='string'||typeof value.dirty!=='boolean') return false;const data=JSON.parse(value.serialized);return Array.isArray(data.trips)&&(!app.validateSnapshot||app.validateSnapshot(data));}catch{return false;}
  }
  function makeArchive(s,kind,local,remote){
    return {account:s.key,id:token(),kind,createdAt:new Date().toISOString(),local:{...local},remote:{...remote}};
  }
  function archiveKey(record){return record.account+':archive:'+record.id;}
  function writeArchiveLocal(record){
    try{localStorage.setItem(archiveKey(record),JSON.stringify(record));return true;}catch{return false;}
  }
  async function persistArchive(record){
    const db=await openBasisStore();
    let durable=false;
    if(db) durable=await new Promise(resolve=>{
      try{const tx=db.transaction('archives','readwrite');tx.objectStore('archives').put(record,archiveKey(record));tx.oncomplete=()=>resolve(true);tx.onerror=tx.onabort=()=>resolve(false);}catch{resolve(false);}
    });
    if(durable){try{localStorage.removeItem(archiveKey(record));}catch{}return true;}
    return writeArchiveLocal(record);
  }
  async function listArchives(key){
    const found=new Map();
    try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith(key+':archive:')){try{const r=JSON.parse(localStorage.getItem(k));if(r.account===key) found.set(r.id,r);}catch{}}}}catch{}
    const db=await openBasisStore();
    if(db){const records=await new Promise(resolve=>{
      try{const tx=db.transaction('archives','readonly'),req=tx.objectStore('archives').getAll();tx.oncomplete=()=>resolve(req.result||[]);tx.onerror=tx.onabort=()=>resolve([]);}catch{resolve([]);}
    });for(const r of records) if(r?.account===key) found.set(r.id,r);}
    return [...found.values()].filter(r=>validCache(r.local)&&validCache(r.remote)).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  }
  function archiveConflict(s,c){
    if(c.archiveRecord?.local.serialized===s.cache.serialized&&c.archiveRecord.remote.serialized===c.text) return c.archivePromise;
    const record=makeArchive(s,'sync-conflict',s.cache,{serialized:c.text,base:c.m.revision,dirty:false});
    c.archiveRecord=record;
    // Persist immediately, even before the user chooses a resolution. The dirty draft remains independently staged.
    const localOK=writeArchiveLocal(record);
    c.archivePromise=persistArchive(record).then(ok=>{c.archiveOK=ok||localOK;if(s===session)update();return c.archiveOK;});
    return c.archivePromise;
  }
  async function archiveRestore(current,backup){
    const s=session;
    if(!s?.ready||s.tabConflict||s.conflict) return false;
    const record=makeArchive(s,'backup-restore',{serialized:JSON.stringify(current),base:s.cache.base,dirty:s.cache.dirty},{serialized:JSON.stringify(backup),base:s.cache.base,dirty:true});
    return persistArchive(record);
  }
  function downloadCheckpoint(record,side='recovery'){
    const url=URL.createObjectURL(new Blob([record.serialized],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='danyeo-'+side+'-'+new Date().toISOString().slice(0,19).replaceAll(':','-')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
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
    void accessBasis(s.key+':revision:'+revision,s.basis);
    void accessBasis(s.key,s.basis);
  }
  async function baseText(s){
    if(s.basis?.revision===s.cache.base) return s.basis.text;
    if(typeof s.cache.basis==='string') return s.cache.basis;
    const prior=await accessBasis(s.key+':revision:'+s.cache.base)||await accessBasis(s.key);
    if(prior?.revision===s.cache.base)return prior.text;
    // Only a clean checkpoint of the exact ancestor can stand in for a missing merge base.
    const clean=(await history(s.key)||[]).find(r=>!r.dirty&&r.base===s.cache.base&&validCache(r));
    return clean?.serialized??null;
  }
  function status(){
    const s=session,online=navigator.onLine,failedLocally=!!s?.ready&&app.localSaved?.()===false;
    let listState=!configured?'ready':s?s.serverPhase||'loading':publicPhase;
    if(configured&&!online&&listState!=='error') listState='error';
    const loadError=s?.loadError||publicError||authError||(!online?'인터넷에 연결되지 않았어요.':'');
    let badge=localMessage,tone='neutral',message=localMessage;
    if(!configured) return cloudRequested?{ready:false,listState:'error',loadError:'Firebase 연결 설정이 완전하지 않아요. 관리자에게 확인해 주세요.',localSaved:false,canCreate:false,canImport:false,readOnly:true,badge:'연결 실패',tone:'error',message:'Firebase 연결 설정을 확인해 주세요.'}:{ready:false,listState:'ready',localSaved:true,canCreate:true,canImport:true,readOnly:false,badge,tone,message};
    if(s?.tabConflict||s?.conflict) listState='conflict';
    if(s?.tabConflict||s?.conflict){badge='변경 충돌';tone='warning';message=s.tabConflict?(s.error||'다른 탭의 변경과 겹쳐요. 복구 기록을 확인해 주세요.'):'이 기기와 서버의 변경이 겹쳐요. 설정에서 양쪽 내용을 확인해 주세요.';}
    else if(failedLocally){badge='저장 실패';tone='error';message=app.localSaveIssue?.()||'이 기기에 저장하지 못했어요. 입력 원본을 백업해 주세요.';}
    else if(s?.saveError&&s?.cache?.dirty){badge='저장 실패';tone='error';message=s.saveError+' · 기기 저장본은 유지돼요.';}
    else if(s?.cache?.dirty){badge='동기화 대기';tone=online?'pending':'warning';message='이 기기에 저장됨 · '+(online?(s.saving?'서버 저장 중':'서버 동기화 대기'):'오프라인, 연결되면 다시 동기화해요.');}
    else if(s?.ready){
      if(listState==='ready'&&s.verifiedRevision===s.cache?.base&&s.lastSync){badge=s.verifiedRevision?'서버 저장 완료':'서버 조회 완료';tone='success';message=s.verifiedRevision?'서버에서 저장본을 확인했어요.':'서버에 저장된 여행이 아직 없어요.';}
      else{badge=localMessage;tone='warning';message=localMessage+' · '+(listState==='error'?'서버 연결 실패':'서버 확인 대기');}
    }else if(listState==='error'){badge='연결 실패';tone='error';message=loadError||'여행을 불러오지 못했어요.';}
    else if(listState==='loading'){badge='여행 불러오는 중';tone='pending';message='서버에서 여행 목록을 확인하고 있어요.';}
    else if(config.privateHome){badge='로그인 필요';message='부부 전용 여행입니다. 관리자 계정으로 로그인해 주세요.';}else{badge='공개 여행';message='서버에서 공개 여행을 확인했어요.';}
    if(s?.deferred&&!s.conflict&&!s.tabConflict&&!failedLocally&&!s.saveError&&online){
      badge='변경 반영 대기';tone='pending';
      message='다른 기기에서 수정했어요. 입력을 마치거나 창을 닫으면 변경을 합쳐요.';
    }
    if(s?.conflict&&!s.tabConflict)message='겹친 변경 '+s.conflict.entries.length+'건을 확인해 주세요. 이 기기의 변경은 아직 서버에 반영되지 않았어요.';
    if(s?.error&&!s.tabConflict&&!s.saveError&&!failedLocally) message=s.error;
    return {authenticated:!!s,authPending:!authResolved&&!s&&publicPhase!=='error',ready:!!s?.ready,listState,loadError,hasCache:!!s?.ready||publicLoaded,localSaved:!!s?.cache&&!failedLocally,dirty:!!s?.cache?.dirty,
      canCreate:!!s?.ready&&listState==='ready'&&!s.tabConflict,canImport:!!s?.ready&&listState==='ready'&&!s.tabConflict,
      revision:s?.ready&&!s.cache?.dirty&&!s.conflict&&!s.tabConflict&&listState==='ready'&&s.cache?.base===s.verifiedRevision?s.verifiedRevision||'':'',
      conflicts:s?.conflict?.entries?.length||0,waiting:!!s?.deferred,lastSync:s?.lastSync||'',backupOK:s?.backupOK,user:s?.user?.email||'',message,badge,tone,readOnly:!s||!s.ready};
  }
  function syncInfo(ui){
    const time=ui.lastSync?new Date(ui.lastSync).toLocaleString('ko-KR'):'확인 전';
    const label=ui.revision?'공용 저장본 '+ui.revision.slice(0,10).toUpperCase():ui.dirty||ui.conflicts?'아직 합쳐지지 않은 변경이 있어요':'공용 저장본 확인 대기';
    return `<strong>${esc(label)}</strong><small>마지막 서버 확인 ${esc(time)}</small><small>두 기기의 공용 저장본 번호가 같으면 같은 서버 버전을 확인한 상태예요.</small>`;
  }
  function notice(){
    const ui=status();
    if(!ui.conflicts||session?.tabConflict||!ui.ready)return '';
    return `<section class="dy-sync-alert" role="status"><div><strong>겹친 변경 ${ui.conflicts}건</strong><small>이 기기의 수정이 아직 공유되지 않았어요.</small></div><button class="btn" type="button" data-sync-action="resolve">비교하기</button></section>`;
  }
  function update(render=false){
    const ui=status();
    for(const node of document.querySelectorAll('[data-sync-status]')) node.textContent=ui.message;
    for(const node of document.querySelectorAll('[data-sync-badge]')) app.updateSyncBadge(node);
    for(const node of document.querySelectorAll('[data-pref-state]')){node.dataset.prefState=ui.tone;node.textContent=ui.badge;}
    for(const node of document.querySelectorAll('[data-pair-info]')) node.innerHTML=syncInfo(ui);
    if(render) app.rerender();
  }
  function settings(){
    const s=session,ui=status();
    if(!configured&&!cloudRequested)return '<p class="hint">이 브라우저에만 저장됩니다.</p>';
    const button=(action,label)=>`<button class="btn ghost" type="button" data-sync-action="${action}">${label}</button>`;
    const needImport=ui.canImport&&app.browserSnapshot()?.trips?.some(old=>!app.snapshot().trips.some(t=>t.id===old.id));
    const action=s?.tabConflict?button('reload','최신 기기 저장본 다시 열기')
      :s?.conflict?button('resolve','겹치는 항목 확인 · '+ui.conflicts+'건')
      :ui.listState==='error'||s?.saveError?button('retry','다시 연결'):'';
    return `<section class="panel sync-panel prefs-sync">
      <div class="prefs-status"><h2 class="heading">여행 동기화</h2><strong data-pref-state="${ui.tone}">${esc(ui.badge)}</strong></div>
      <p class="hint" data-sync-status role="status">${esc(ui.message)}</p>
      ${action}
      ${s?.ready?`<details id="pref-connection"><summary>동기화 상세</summary><p class="hint">관리자 인증 완료</p>
        <div data-pair-info class="dy-pair-info">${syncInfo(ui)}</div>
        ${ui.listState==='ready'&&!ui.dirty?button('check','서버 다시 확인'):''}
        ${s.saveError?`<p class="form-error">${esc(s.saveErrorCode||s.saveError)}</p>`:''}
        ${needImport?`<p class="hint">이 브라우저에만 있는 여행을 계정에 추가할 수 있어요.</p>${button('import','기기에만 있는 여행 추가')}`:''}
      </details>`:''}
      ${s?.backupOK===false?'<p class="form-error">기기에 복구 기록을 보관하지 못했어요. 백업 파일을 내려받아 주세요.</p>':''}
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
    if(!snapshot.exists()) return {revision:'',count:0,shares:{}};
    const val=snapshot.data();
    if(!val||!(/^[a-f0-9]{32}$/.test(val.revision||''))||!Number.isInteger(val.count)||val.count<1||val.count>maxParts) throw new Error('서버 저장본의 형식이 올바르지 않아요.');
    return {revision:val.revision,count:val.count,shares:val.shares||{},audience:val.audience};
  }
  async function loadRemote(s,m){
    if(!m.revision) return empty();
    if(!Number.isInteger(m.count)||m.count<1||m.count>maxParts) throw new Error('클라우드 여행 데이터 형식을 확인해 주세요.');
    const parts=await Promise.all(Array.from({length:m.count},(_,index)=>serverRead(part(s,index))));
    const values=parts.map(snapshot=>snapshot.data());
    if(values.some(value=>value?.revision!==m.revision||typeof value.text!=='string')) return null;
    return values.map(value=>value.text).join('');
  }
  async function loadPublished(){
    if(publicLoading){publicReloadRequested=true;return;}
    if(!services||publicToken||session||!authResolved) return;
    publicLoading=true;
    try{
      const snapshot=await serverRead(publishedDoc());
      if(publicToken||session) return;
      let data=JSON.parse(empty());
      if(snapshot.exists()){
        const meta=metadata(snapshot);
        if(meta.audience!=='companion-v1') throw new Error('관리자가 동행자 공개본을 갱신해야 해요.');
        const parts=await Promise.all(Array.from({length:meta.count},(_,index)=>serverRead(publishedPart(index))));
        if(publicToken||session) return;
        const values=parts.map(part=>part.data());
        if(values.some(value=>value?.audience!=='companion-v1'||value?.revision!==meta.revision||typeof value.text!=='string')) throw new Error('여행 정보를 다시 불러와 주세요.');
        data=JSON.parse(values.map(value=>value.text).join(''));
      }
      if(!app.validateSnapshot(data)) throw new Error('공개 여행 데이터 형식을 확인해 주세요.');
      publicPhase='ready';publicLoaded=true;publicError='';authError='';
      app.setReadOnly(true);app.loadSnapshot(data,false);
    }catch(error){
      if(session||publicToken) return;
      publicPhase='error';publicError=error.code==='permission-denied'?'공개 여행을 조회할 권한이 없어요. 관리자 로그인 또는 공개본 설정을 확인해 주세요.':'최신 여행을 불러오지 못했어요. 연결을 확인해 주세요.';
    }finally{
      publicLoading=false;update(true);
      if(publicReloadRequested){publicReloadRequested=false;void loadPublished();}
    }
  }
  function watchPublished(){
    publicUnsubscribe?.();publicUnsubscribe=null;
    app.setReadOnly(true);
    if(!services||publicToken||session||!authResolved) return;
    if(privateEntry){publicPhase="ready";publicError="";publicLoaded=false;app.loadSnapshot(JSON.parse(empty()),false);update(true);return;}
    publicUnsubscribe=services.dbApi.onSnapshot(publishedDoc(),{includeMetadataChanges:true},snapshot=>{
      if(session||snapshot.metadata?.fromCache||snapshot.metadata?.hasPendingWrites) return;
      void loadPublished();
    },error=>{
      if(session) return;
      publicPhase='error';publicError=error.code==='permission-denied'?'공개 여행을 조회할 권한이 없어요. 관리자 로그인 또는 공개본 설정을 확인해 주세요.':'최신 여행에 연결하지 못했어요.';
      update(true);
    });
    return loadPublished();
  }
  function verified(s,m,text){
    s.verifiedRevision=m.revision;s.verifiedText=text;s.serverPhase='ready';s.loadError='';s.shares=m.shares;s.lastSync=new Date().toISOString();
  }
  function missingTrips(before,after){
    const ids=new Set(after.trips.map(t=>t.id));return before.trips.filter(t=>!ids.has(t.id));
  }
  function retainTrips(data,source){
    const missing=missingTrips(source,data);return missing.length?{...data,trips:[...data.trips,...missing]}:data;
  }
  function applyRemote(s,m,text,data,dirty){
    if(!app.validateSnapshot(data)) throw new Error('여행 데이터 형식을 확인해 주세요.');
    const previous=s.cache,basis=s.basis;
    s.basis={revision:m.revision,text};
    let staged=false;
    try{
      cache(s,{serialized:JSON.stringify(data),base:m.revision,dirty});staged=true;
      app.loadSnapshot(data,!s.ready);
    }catch(error){
      s.basis=basis;
      // Do not write the old snapshot if a different tab has replaced the cache.
      if(staged&&previous&&!s.tabConflict){try{cache(s,previous);}catch{}}
      throw error;
    }
    rememberBasis(s,m.revision,text);verified(s,m,text);
    s.ready=true;s.conflict=null;s.error='';if(!dirty||!s.permissionDenied){s.saveError='';s.saveErrorCode='';}if(!dirty)s.permissionDenied=false;
    app.setReadOnly(false);
    if(dirty) queue();
  }
  async function receive(s,m){
    if(s!==session||s.tabConflict) return;
    if(s.loading||s.saving){s.refresh=true;return;}
    if(s.conflict&&s.conflict.m.revision===m.revision&&s.conflict.archiveRecord?.local.serialized===s.cache?.serialized){
      s.serverPhase='ready';s.lastSync=new Date().toISOString();s.deferred=false;update();return;
    }
    s.deferred=false;
    if(s.ready&&s.serverPhase==='ready'&&s.verifiedRevision===m.revision&&s.cache.base===m.revision&&!s.conflict){
      s.shares=m.shares;s.lastSync=new Date().toISOString();s.loadError='';
      if(m.revision&&m.audience!=='companion-v1'&&!s.cache.dirty){cache(s,{...s.cache,dirty:true});}
      if(s.cache.dirty) queue();
      update();return;
    }
    s.serverPhase='loading';update();
    if((app.syncEditing?.()??app.editing())){s.deferred=true;update();resumeAfterEdit();return;}
    s.loading=true;
    try{
      const text=await loadRemote(s,m);
      if(s!==session) return;
      if(text===null){
        s.incompleteReads=(s.incompleteReads||0)+1;
        if(s.incompleteReads>3) throw new Error('서버 저장본이 완전하지 않아요. 다시 연결해 주세요.');
        s.refresh=true;return;
      }
      s.incompleteReads=0;
      if((app.syncEditing?.()??app.editing())){s.deferred=true;update();resumeAfterEdit();return;}
      const remote=JSON.parse(text);
      if(!app.validateSnapshot(remote)) throw new Error('서버 여행 데이터 형식을 확인해 주세요.');
      // A missing manifest is not permission to discard an established local server revision.
      if(!m.revision&&s.cache?.base) throw new Error('서버에서 기존 저장본을 찾지 못했어요. 기기 저장본을 보호하고 있어요.');
      if(s.cache?.dirty){
        const base=m.revision===s.cache.base?text:await baseText(s);
        if(s!==session) return;
        if((app.syncEditing?.()??app.editing())){s.deferred=true;update();resumeAfterEdit();return;}
        const local=JSON.parse(s.cache.serialized);
        const ancestor=base?JSON.parse(base):null;
        // There is no intentional whole-trip deletion flow. A stale/empty draft must never delete server trips.
        const safeLocal=retainTrips(local,remote);
        const result=window.DanyeoMerge.merge(ancestor,safeLocal,remote,{}, {remoteWins:true});
        if(result.conflicts.length||result.automatic.length){
          const prior=s.conflict, draft=s.cache;
          const pending={m,text,remote,ancestor,entries:result.conflicts};
          if(prior?.archiveRecord?.local.serialized===draft.serialized&&prior.text===text){pending.archiveRecord=prior.archiveRecord;pending.archivePromise=prior.archivePromise;pending.archiveOK=prior.archiveOK;}
          if(result.conflicts.length){verified(s,m,text);s.conflict=pending;void archiveConflict(s,pending);return;}
          // Automatic decisions are silent only after both original drafts are durable.
          const archived=await archiveConflict(s,pending);
          if(s!==session)return;
          if(s.cache!==draft||(app.syncEditing?.()??app.editing())){s.deferred=true;update();resumeAfterEdit();return;}
          if(!archived){s.serverPhase='error';s.loadError='복구 기록을 저장하지 못해 자동 병합을 보류했어요. 기기 저장본을 백업해 주세요.';return;}
          s.conflict=null;
        }
        // Preserve every existing remote trip, regardless of legacy merge decisions.
        const merged=retainTrips(result.data,remote);
        // Do not rewrite a server revision that already contains the recovered draft.
        const unchanged=JSON.stringify({...merged,savedAt:remote.savedAt})===JSON.stringify(remote);
        applyRemote(s,m,text,unchanged?remote:merged,!unchanged||!!m.revision&&m.audience!=='companion-v1');
      }else{
        if(s.cache&&JSON.parse(s.cache.serialized).trips.length&&!remote.trips.length) throw new Error('서버 여행 목록이 비어 있어 기기 저장본을 보호하고 있어요. 복구 기록을 확인해 주세요.');
        applyRemote(s,m,text,remote,!!m.revision&&m.audience!=='companion-v1');
      }
    }catch(error){
      if(s===session){s.serverPhase='error';s.loadError=error.code==='permission-denied'?'Firestore 조회 권한을 확인해 주세요.':error.message||'여행을 불러오지 못했어요. 연결을 확인해 주세요.';}
    }finally{
      s.loading=false;
      if(s===session){update(true);if(s.refresh){s.refresh=false;setTimeout(()=>refresh(s),450);}}
    }
  }
  async function refresh(s=session){
    if(!s||s!==session||s.tabConflict)return;
    if(s.loading||s.saving||s.refreshing){s.refresh=true;return;}
    s.refreshing=true;
    try{
      const snapshot=await serverRead(manifest(s));
      if(s!==session) return;
      await receive(s,metadata(snapshot));
    }catch(error){if(s===session){s.serverPhase='error';s.loadError=error.code==='permission-denied'?'Firestore 조회 권한을 확인해 주세요.':'클라우드에 연결하지 못했어요. 다시 연결해 주세요.';update(true);}}
    finally{
      s.refreshing=false;
      if(s===session&&s.refresh&&!s.loading&&!s.saving){s.refresh=false;setTimeout(()=>refresh(s),100);}
    }
  }
  function resumeAfterEdit(){
    const s=session;
    if(!s?.deferred||s.tabConflict||s.resumeTimer||!navigator.onLine)return;
    s.resumeTimer=setTimeout(()=>{
      s.resumeTimer=null;
      if(s!==session||!s.deferred||s.loading||s.saving||s.refreshing||s.tabConflict||!navigator.onLine)return;
      if(app.syncEditing?.()??app.editing())return;
      s.deferred=false;void refresh(s);
    },100);
  }
  document.addEventListener('focusout',resumeAfterEdit);
  document.addEventListener('close',resumeAfterEdit,true);
  // Recheck suspended tabs on return. No continuous polling of the database.
  function onReturn(){
    const s=session;
    if(!s?.ready||s.tabConflict||s.permissionDenied||document.hidden||!navigator.onLine||s.returnTimer)return;
    s.returnTimer=setTimeout(()=>{
      s.returnTimer=null;
      if(s!==session||document.hidden||!navigator.onLine||s.tabConflict)return;
      if(s.listenerFailed)watchAdmin(s);
      if(!s.refocusAt||Date.now()-s.refocusAt>5000){
        s.refocusAt=Date.now();void refresh(s);
      }
    },180);
  }
  document.addEventListener('visibilitychange',onReturn);
  window.addEventListener('pageshow',onReturn);
  window.addEventListener('focus',onReturn);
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
    if(!s?.ready||s!==session) return false;
    const next=JSON.parse(serialized);
    if(!app.validateSnapshot(next)) throw new Error('저장할 여행 데이터 형식을 확인해 주세요.');
    if(missingTrips(JSON.parse(s.cache.serialized),next).length) throw new Error('기존 여행을 누락하는 저장을 차단했어요.');
    cache(s,{...s.cache,serialized,dirty:true},{preserveRejected:true});
    s.error='';if(!s.permissionDenied)s.saveError='';
    if(s.conflict){
      const c=s.conflict;
      c.entries=window.DanyeoMerge.merge(c.ancestor,retainTrips(next,c.remote),c.remote,{}, {remoteWins:true}).conflicts;
      void archiveConflict(s,c);
      if(!c.entries.length){s.conflict=null;s.deferred=true;s.serverPhase='loading';}
    }
    update();queue();return true;
  }
  async function write(s,change){
    if(s!==session||!s?.ready) throw new Error('로그인하고 여행을 불러온 뒤 시도해 주세요.');
    if(s.saving||s.loading) throw new Error('저장을 마친 뒤 다시 시도해 주세요.');
    if(s.conflict||s.tabConflict) throw new Error('설정에서 겹치는 변경을 확인해 주세요.');
    if(s.serverPhase!=='ready'||s.verifiedRevision!==s.cache?.base||typeof s.verifiedText!=='string') throw new Error('서버 기준 저장본을 확인한 뒤 저장해 주세요.');
    if(!navigator.onLine) throw new Error('인터넷에 연결한 뒤 다시 시도해 주세요.');
    const stored=s.cache;
    if(missingTrips(JSON.parse(s.verifiedText),JSON.parse(stored.serialized)).length) throw new Error('기존 서버 여행 누락을 차단했어요. 복구 기록을 확인해 주세요.');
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
      verified(s,{revision:id,shares},stored.serialized);s.saveError='';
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
    if(!s?.ready||!s.cache?.dirty||s.saving||s.loading||s.conflict||s.tabConflict||s.permissionDenied||s.serverPhase!=='ready'||!navigator.onLine) return;
    try{await write(s);}
    catch(error){
      if(s!==session) return;
      console.error('Firestore sync failed',error);
      s.permissionDenied=error.code==='permission-denied';s.saveErrorCode=String(error.code||error.name||'unknown');
      if(error.code==='unavailable'||error.code==='deadline-exceeded'){s.serverPhase='error';s.loadError='서버 연결이 끊겼어요. 다시 연결하면 동기화해요.';s.saveError='';}
      else if(s.refresh||s.conflict||s.tabConflict) s.saveError='';
      else s.saveError=error.code==='permission-denied'?'Firestore 저장 권한을 확인해 주세요.':error.message||'서버에 저장하지 못했어요.';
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
  function watchAdmin(s){
    s.unsubscribe?.();s.listenerFailed=false;
    s.unsubscribe=services.dbApi.onSnapshot(manifest(s),{includeMetadataChanges:true},snapshot=>{
      if(s!==session||snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites) return;
      try{void receive(s,metadata(snapshot));}catch(error){s.serverPhase='error';s.loadError=error.message;update(true);}
    },error=>{
      if(s===session){s.listenerFailed=true;s.serverPhase='error';s.loadError=error?.code==='permission-denied'?'Firestore 조회 권한을 확인해 주세요.':'Firestore에 연결하지 못했어요. 다시 연결해 주세요.';update(true);}
    });
  }
  async function authChanged(user){
    const prior=session;
    document.getElementById('recovery-dialog')?.close();document.getElementById('sync-dialog')?.close();document.getElementById('restore-preview-dialog')?.close();
    prior?.unsubscribe?.();session=null;authError='';authResolved=true;
    publicPhase='loading';publicError='';
    if(!user||!adminEmail||String(user.email||'').trim().toLowerCase()!==adminEmail){
      app.setReadOnly(true);
      if(prior){publicLoaded=false;app.loadSnapshot(JSON.parse(empty()),true);}
      document.getElementById('companion-preview-dialog')?.close();
      if(user) authError='이 계정은 관리자 계정이 아니에요.';
      void watchPublished();update(true);return;
    }
    publicUnsubscribe?.();publicUnsubscribe=null;
    const key='danyeo-cloud:'+config.projectId+':'+user.uid;
    const s={key,user,ready:false,serverPhase:'loading',cache:readCache(key),shares:{},conflict:null};
    session=s;app.setReadOnly(true);
    if((prior?.ready&&prior.user.uid!==user.uid)||publicLoaded) app.loadSnapshot(JSON.parse(empty()),true);
    publicLoaded=false;
    const local=validCache(s.cache)?s.cache:null;
    const records=await history(key);
    if(s!==session) return;
    s.backupOK=!!records?.length;
    const recovered=records?.find(validCache);
    s.cache=local||recovered||null;
    if(!local&&recovered){
      if(recovered.basis) s.basis={revision:recovered.base,text:recovered.basis};
      try{cache(s,recovered);}catch{s.cache=null;s.loadError='복구 기록은 있지만 이 기기에 저장할 수 없어요.';}
    }
    if(s.cache){
      try{
        if(local&&!records?.length) void checkpoint(key,local);
        if(!s.cache.dirty) rememberBasis(s,s.cache.base,s.cache.serialized);
        else if(s.cache.basis) s.basis={revision:s.cache.base,text:s.cache.basis};
        app.loadSnapshot(JSON.parse(s.cache.serialized),true);
        s.ready=true;app.setReadOnly(false);
      }catch{s.cache=null;}
    }
    watchAdmin(s);update(true);
    void refresh(s); // Explicit server read: an offline/cached listener is not proof of an empty server.
  }
  function watchAuth(){
    authUnsubscribe?.();clearTimeout(authTimer);
    authUnsubscribe=services.authApi.onAuthStateChanged(services.auth,user=>{
      clearTimeout(authTimer);void authChanged(user).catch(error=>{
        if(session){session.serverPhase='error';session.loadError=error.message||'여행을 불러오지 못했어요.';}
        else{publicPhase='error';publicError=error.message||'로그인 상태를 확인하지 못했어요.';}update(true);
      });
    },()=>{clearTimeout(authTimer);publicPhase='error';publicError='로그인 상태를 확인하지 못했어요.';update(true);});
    authTimer=setTimeout(()=>{if(!authResolved){publicPhase='error';publicError='로그인 상태 확인 시간이 초과됐어요. 다시 연결해 주세요.';update(true);}},listTimeout);
  }
  async function start(){
    const path='https://www.gstatic.com/firebasejs/13.4.0/';
    const [base,authApi,dbApi]=await withDeadline(Promise.all([import(path+'firebase-app.js'),import(path+'firebase-auth.js'),import(path+'firebase-firestore.js')]));
    const firebase=base.initializeApp(config);
    services={authApi,dbApi,auth:privateEntry?authApi.initializeAuth(firebase,{persistence:authApi.browserSessionPersistence}):authApi.getAuth(firebase),db:dbApi.getFirestore(firebase)};
    if(publicToken){
      if(!/^[a-f0-9]{32}$/.test(publicToken)){
        window.DanyeoExport.showShared(null,'공유 주소를 확인해 주세요.');return;
      }
      dbApi.onSnapshot(publicDoc(publicToken),snapshot=>{
        try{
          if(!snapshot.exists()){window.DanyeoExport.showShared(null,'이 일정의 공유가 종료됐어요.');return;}
          const data=JSON.parse(snapshot.data().payload);
          if(!Array.isArray(data.days)||!data.days.every(day=>/^\d{4}-\d{2}-\d{2}$/.test(day.date)&&Array.isArray(day.rows))) throw Error();
          const updated=snapshot.data().updatedAt?.toDate?.();
          if(updated) data.updatedAt=updated.toLocaleString('ko-KR');
          window.DanyeoExport.showShared(data);
        }catch{window.DanyeoExport.showShared(null,'일정을 열 수 없어요.');}
      },()=>window.DanyeoExport.showShared(null,'공유 일정을 불러오지 못했어요.'));
      return;
    }
    watchAuth();
    setInterval(()=>{
      const s=session;
      if(s?.ready&&s.listenerFailed&&navigator.onLine&&!s.loading&&!s.saving&&!s.permissionDenied){watchAdmin(s);}
      if(s?.deferred&&!s.loading&&!s.saving&&!(app.syncEditing?.()??app.editing())){
        s.deferred=false;
        refresh(s);
      }
      if(s?.ready&&s.cache?.dirty&&!s.conflict&&!s.tabConflict&&navigator.onLine&&!s.permissionDenied){if(s.serverPhase==='ready') flush(s);else if(!s.refreshing&&!s.loading&&!s.saving) refresh(s);}
    },8000);
  }
  function showConflicts(s){
    const c=s.conflict;
    const body=c.entries.map((entry,index)=>`<fieldset><legend>${index+1}. ${esc(entry.topic)}</legend>
      <label><input type="radio" name="conflict-${index}" value="local" required><span><strong>이 기기</strong><small>${esc(entry.local)}</small></span></label>
      <label><input type="radio" name="conflict-${index}" value="remote" required><span><strong>공용 서버</strong><small>${esc(entry.remote)}</small></span></label>
    </fieldset>`).join('');
    let dialog=document.getElementById('sync-dialog');
    if(!dialog){
      dialog=document.createElement('dialog');
      dialog.id='sync-dialog';dialog.className='danyeo-dialog danyeo-sheet';
      document.body.append(dialog);
    }
    dialog.setAttribute('aria-labelledby','sync-dialog-title');
    dialog.innerHTML=`<form>
      <h2 id="sync-dialog-title">겹치는 변경 ${c.entries.length}건</h2>
      <p class="hint">항목마다 남길 내용을 하나씩 골라 주세요. 서로 다른 곳에 입력한 내용은 합치고 두 원본은 이 기기의 복구 기록에 보관해요.</p>
      <div class="flexgap"><button class="btn ghost" type="button" data-conflict-backup="local">이 기기 원본 백업</button><button class="btn ghost" type="button" data-conflict-backup="remote">서버 원본 백업</button></div>
      <div class="sync-conflict-list">${body}</div>
      <div class="dy-sync-footer"><strong data-choice-count>0 / ${c.entries.length} 선택</strong>
      <p class="hint" data-conflict-note role="status"></p>
      <div class="flexgap"><button class="btn ghost" type="button" data-conflict-close>취소</button>
      <button class="btn" type="submit">선택한 내용 저장</button></div></div>
    </form>`;
    const form=dialog.querySelector('form');
    const button=document.querySelector('[data-sync-action=resolve]');
    form.onchange=()=>{
      const count=form.querySelectorAll('input[type=radio]:checked').length;
      form.querySelector('[data-choice-count]').textContent=count+' / '+c.entries.length+' 선택';
    };
    dialog.onclose=()=>{button?.focus({preventScroll:true});resumeAfterEdit();};
    dialog.onclick=event=>{if(event.target.closest('[data-conflict-close]')) dialog.close();const side=event.target.closest('[data-conflict-backup]')?.dataset.conflictBackup;if(side&&s===session&&s.conflict===c)downloadCheckpoint(side==='local'?s.cache:{serialized:c.text},side==='local'?'device':'server');};
    form.onsubmit=async event=>{
      event.preventDefault();
      const note=form.querySelector('[data-conflict-note]');
      if(s.tabConflict||!navigator.onLine){note.textContent='연결 상태와 다른 탭의 변경을 확인한 뒤 다시 시도해 주세요.';return;}
      if(s!==session||s.conflict!==c){note.textContent='겹치는 항목이 바뀌었어요. 창을 닫고 다시 확인해 주세요.';return;}
      const input=new FormData(form);
      const choices=Object.fromEntries(c.entries.map((entry,index)=>[entry.id,input.get('conflict-'+index)]));
      try{
        const draft=s.cache;
        const result=window.DanyeoMerge.merge(c.ancestor,retainTrips(JSON.parse(draft.serialized),c.remote),c.remote,choices,{remoteWins:true});
        if(result.conflicts.length){note.textContent='남길 내용을 고르거나, 창을 닫고 다시 확인해 주세요.';return;}
        const latest=metadata(await serverRead(manifest(s)));
        if(!dialog.open||s!==session||s.conflict!==c||s.cache!==draft||s.tabConflict)return;
        if(latest.revision!==c.m.revision){
          s.deferred=true;update();
          note.textContent='확인 중 서버 내용이 바뀌었어요. 창을 닫으면 최신 내용과 다시 비교해요.';return;
        }
        const durable=await archiveConflict(s,c);
        if(!durable){note.textContent='양쪽 원본을 기기에 보관할 수 없어요. 원본을 백업하고 저장 공간을 확인해 주세요.';return;}
        if(!dialog.open||s.tabConflict||s!==session||s.conflict!==c||s.cache!==draft){note.textContent='변경 내용이 바뀌었어요. 다시 확인해 주세요.';return;}
        const merged=retainTrips(result.data,c.remote);
        const matched=JSON.stringify({...merged,savedAt:c.remote.savedAt})===JSON.stringify(c.remote);
        applyRemote(s,c.m,c.text,matched?c.remote:merged,!matched);
        dialog.close();
        update(true);
      }catch{note.textContent='선택한 내용을 저장하지 못했어요. 이 기기의 저장 공간을 확인해 주세요.';}
    };
    if(!dialog.open) dialog.showModal();
  }
  function ensureStartup(){
    if(!configured) return Promise.resolve();
    if(!startup){
      publicPhase='loading';publicError='';authError='';
      startup=start().catch(error=>{
        startup=null;publicPhase='error';authError='Firebase 연결을 시작하지 못했어요. 설정과 인터넷 연결을 확인해 주세요.';
        if(publicToken) window.DanyeoExport.showShared(null,authError);
        update(true);throw error;
      });
    }
    return startup;
  }
  // Explicit pair recovery. Never accept a full account replacement or a changed input.
  async function pairDigest(data){
    const bytes=utf8.encode(JSON.stringify({...data,savedAt:null}));
    const hash=await crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
  }
  async function applyPair(file,review=false){
    const s=session;
    if(!s?.ready||s.tabConflict||s.saving||s.loading||s.permissionDenied||!navigator.onLine||!app.localSaved())throw new Error('저장과 연결 상태를 먼저 확인해 주세요.');
    const draft=s.cache,conflict=s.conflict;
    const unchanged=()=>session===s&&s.cache===draft&&s.conflict===conflict&&!s.tabConflict&&!s.saving&&!s.loading&&navigator.onLine;
    const fileData=JSON.parse(await file.text());
    const spec=fileData?.pairImport;
    if(spec?.version!==1||typeof spec.tripId!=='string'||!app.validateSnapshot(fileData))throw new Error('지정된 통합 JSON 파일을 선택해 주세요.');
    delete fileData.pairImport;
    const target=fileData.trips.find(t=>t.id===spec.tripId);
    if(!target||await pairDigest(fileData)!==spec.result)throw new Error('통합 파일이 변경됐어요. 원본 파일을 선택해 주세요.');
    const meta=metadata(await serverRead(manifest(s)));
    const text=await loadRemote(s,meta);
    if(!text||!unchanged())throw new Error('확인 중 원본이 바뀌었어요. 다시 시도해 주세요.');
    const remote=JSON.parse(text),local=JSON.parse(draft.serialized);
    const [serverId,localId]=await Promise.all([pairDigest(remote),pairDigest(local)]);
    if(serverId===spec.result&&localId===spec.result&&!draft.dirty)return '이미 같은 통합본을 사용하고 있어요.';
    const stale=serverId!==spec.base&&serverId!==spec.result;
    const unknownLocal=![spec.source,spec.base,spec.result].includes(localId);
    if(!review&&(stale||unknownLocal))throw new Error('공용 데이터가 달라졌어요. 설정에서 JSON 불러오기로 비교해 주세요.');
    const combined=structuredClone(remote),trip=combined.trips.find(t=>t.id===target.id);
    const current=remote.trips.find(t=>t.id===target.id);
    const device=local.trips.find(t=>t.id===target.id);
    if(!trip||trip.start!==target.start||trip.end!==target.end||!Array.isArray(target.itinerary)||!Array.isArray(target.places))throw new Error('여행과 기간이 다릅니다.');
    const ids=new Set(target.places.map(p=>p.id));
    if(ids.size!==target.places.length||target.itinerary.some(r=>r.placeId&&!ids.has(r.placeId)))throw new Error('통합본의 장소 연결을 확인해 주세요.');
    const keys=['itinerary','scheduleDays','places'];
    for(const key of keys)trip[key]=target[key];
    if(!app.validateSnapshot(combined))throw new Error('통합본을 적용할 수 없어요. 여행 정보를 확인해 주세요.');
    const dirty=await pairDigest(combined)!==serverId;
    if(!unchanged())throw new Error('기기 저장본이 바뀌었어요. 다시 확인해 주세요.');
    if(!dirty&&!draft.dirty&&!conflict)return '이미 같은 일정과 장소보관함을 사용하고 있어요.';
    const count=t=>t?'일정 '+t.itinerary.length+'건 · 장소 '+t.places.length+'곳':'없음';
    const msg=[trip.title+' 통합본 적용', '이 기기   '+count(device),'현재 공용   '+count(current),'적용 후   '+count(trip),'',
      '이 여행의 일정과 장소보관함은 JSON을 기준으로 맞춰요. 파일에 없는 새 일정·장소와 수정 내용은 덮어써요.',
      '다른 여행, 항공, 숙박, 설정 등은 현재 공용본을 유지해요.',
      ...(draft.dirty||conflict?['이 기기의 미전송 변경은 따로 합치지 않으며 복구 기록에만 남아요.']:[]),
      '기기와 공용 원본을 이 기기에 백업한 뒤 적용할까요?'].join('\n');
    if(!confirm(msg))return '';
    const archive=makeArchive(s,'sync-conflict',draft,{serialized:text,base:meta.revision,dirty:false});
    if(!await persistArchive(archive))throw new Error('원본을 보관할 수 없어 중단했어요. 저장 공간을 확인해 주세요.');
    const check=metadata(await serverRead(manifest(s)));
    if(check.revision!==meta.revision||!unchanged())throw new Error('확인 중 새 변경이 생겨 중단했어요. 다시 확인해 주세요.');

    if(dirty)combined.savedAt=new Date().toISOString();
    s.deferred=false;
    applyRemote(s,meta,text,combined,dirty);
    update(true);
    if(dirty)await flush(s);
    if(s!==session)return '계정이 바뀌어 공용 저장을 확인하지 못했어요.';
    if(s.cache.dirty||s.conflict||s.tabConflict)return '기기에 적용했지만 서버 반영은 아직 완료되지 않았어요. 설정에서 동기화 상태를 확인해 주세요.';
    return '공용 저장 완료 · '+trip.title+' · '+count(trip);
  }
  async function importPair(file){
    if(userChoices.has('pair-apply'))return '';
    userChoices.add('pair-apply');
    try{return await applyPair(file,true);}
    finally{userChoices.delete('pair-apply');}
  }
  async function retryConnection(){
    await ensureStartup();
    if(!configured||publicToken) return;
    if(!authResolved){publicPhase='loading';publicError='';update(true);watchAuth();return;}
    const s=session;
    if(s){
      if(s.tabConflict){s.error='다른 탭의 변경을 보호하고 있어요. 복구 기록에서 두 원본을 확인한 뒤 이 페이지를 다시 열어 주세요.';update(true);return;}
      s.permissionDenied=false;s.loadError='';s.saveError='';s.saveErrorCode='';s.error='';s.incompleteReads=0;
      s.serverPhase='loading';update(true);watchAdmin(s);await refresh(s);
    }else{publicPhase='loading';publicError='';update(true);await watchPublished();}
  }
  if(configured) void ensureStartup().catch(()=>{});
  if(publicToken) window.DanyeoExport.showShared(null,configured?'공유 일정을 불러오고 있어요.':'이 사이트의 일정 공유가 설정되지 않았어요.');

  document.addEventListener('click',async event=>{
    const button=event.target.closest?.('[data-sync-action]');
    if(!button) return;
    const action=button.dataset.syncAction;
    if(userChoices.has(action)) return;
    userChoices.add(action);button.disabled=true;
    try{
      await ensureStartup();
      const s=session;
      if(action==='sign-in'){
        return;
      }
      if(action==='sign-out'){
        document.getElementById('recovery-dialog')?.close();
        if(s?.cache?.dirty&&!confirm('아직 동기화하지 않은 변경이 있어요. 이 기기에 저장하고 로그아웃할까요?')) return;
        await services.authApi.signOut(services.auth);
      }
      if(action==='retry') await retryConnection();
      if(action==='check'&&s?.ready&&!s.tabConflict){
        if(s.listenerFailed)watchAdmin(s);
        await refresh(s);
      }
      if(action==='reload'&&s?.tabConflict){if(s.rejectedArchive&&!s.rejectedDurable){s.error='아직 충돌 원본을 보관하지 못했어요. 복구 기록 또는 원본 백업을 먼저 확인해 주세요.';update(true);return;}location.reload();}
      if(action==='backup'&&s?.ready) downloadCheckpoint(s.cache);
      if(action==='recover'&&s?.ready){
        const records=(await history(s.key)||[]).filter(validCache);
        const archives=await listArchives(s.key);
        if(s!==session) return;
        const archiveRows=archives.flatMap(r=>[{record:r.local,label:(r.kind==='backup-restore'?'복원 전 현재 데이터':r.kind==='local-save-failure'?'저장 실패 · 입력 원본':'충돌 · 이 기기'),at:r.createdAt},{record:r.remote,label:(r.kind==='backup-restore'?'복원 후보 백업':r.kind==='local-save-failure'?'저장 실패 · 이전 원본':'충돌 · 상대 원본'),at:r.createdAt}]);
        const rows=[...archiveRows,...records.map(r=>({record:r,label:r.dirty?'동기화 전':'서버 반영본',at:r.checkpointAt}))];
        if(!rows.length){s.error='보관된 복구 기록이 없어요.';update(true);return;}
        let dialog=document.getElementById('recovery-dialog');
        if(!dialog){dialog=document.createElement('dialog');dialog.id='recovery-dialog';dialog.className='danyeo-dialog danyeo-sheet';document.body.append(dialog);}
        dialog.innerHTML=`<h2>이 기기의 복구 기록</h2><p class="hint">복구 기록은 기기마다 달라요. 현재 공유 상태는 설정에서 공용 저장본 번호로 확인해 주세요.</p><p class="hint">충돌 양쪽 원본과 이전 저장본을 확인하거나 백업할 수 있어요. 복원은 변경 비교 후 선택한 여행만 적용해요.</p><div class="sync-recovery-list">${rows.map((r,i)=>`<div class="sync-recovery-row"><strong>${esc(r.label)}</strong><small>${esc(r.at?new Date(r.at).toLocaleString('ko-KR'):'이전 기록')}</small><div class="flexgap"><button class="btn ghost" data-recovery-index="${i}">백업</button><button class="btn ghost" data-recovery-preview="${i}">복원 검토</button></div></div>`).join('')}</div><button class="btn ghost" data-recovery-close>닫기</button>`;
        dialog.onclick=e=>{if(e.target.closest('[data-recovery-close]'))dialog.close();const b=e.target.closest('[data-recovery-index]');if(b&&s===session)downloadCheckpoint(rows[Number(b.dataset.recoveryIndex)].record);const preview=e.target.closest('[data-recovery-preview]');if(preview&&s===session){const r=rows[Number(preview.dataset.recoveryPreview)].record;dialog.close();app.previewBackup(JSON.parse(r.serialized));}};
        dialog.showModal();
      }
      if(action==='import'&&s?.ready&&status().canImport){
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
    try{await ensureStartup();await services.authApi.signInWithEmailAndPassword(services.auth,email,password);}
    catch(error){note.textContent=error.code==='auth/invalid-credential'||error.code==='auth/wrong-password'?'관리자 비밀번호를 확인해 주세요.':'로그인하지 못했어요. Firebase 관리자 계정 설정을 확인해 주세요.';}
    finally{submit.disabled=false;}
  });
  window.addEventListener('online',()=>{void retryConnection().catch(()=>{});});
  window.addEventListener('storage',event=>{
    const s=session;if(!s||event.key!==s.key||!s.ready) return;
    const other=readCache(s.key);if(!other) return;
    const sameText=other.serialized===s.cache?.serialized;
    if(sameText&&other.base===s.cache?.base&&other.dirty===s.cache?.dirty) return;
    // A clean, idle tab can safely follow the newer browser cache. Never replace an editing/dirty tab silently.
    if(!s.tabConflict&&!s.conflict&&!s.saving&&!s.loading&&!(app.syncEditing?.()??app.editing())&&(!s.cache.dirty||sameText)){
      s.cache=other;s.serverPhase='loading';s.loadError='';s.error='';s.saveError='';
      if(other.basis) s.basis={revision:other.base,text:other.basis};
      else if(!other.dirty) rememberBasis(s,other.base,other.serialized);
      app.loadSnapshot(JSON.parse(other.serialized),false);update(true);void refresh(s);return;
    }
    s.tabConflict=true;
    if(s.cache?.dirty&&!sameText){
      const record=makeArchive(s,'tab-conflict',s.cache,other);s.rejectedArchive=record;s.rejectedDurable=writeArchiveLocal(record);
      void persistArchive(record).then(ok=>{if(s===session){s.rejectedDurable=ok||s.rejectedDurable;update();}});
    }
    s.error='다른 탭에서 여행을 변경했어요. 현재 탭의 변경은 복구 기록에서 확인하거나 백업 후 다시 열어 주세요.';update(true);
  });
  window.addEventListener('offline',()=>update(true));
  window.DanyeoCloud={status,settings,importPair,notice,resumeAfterEdit,save,link,archiveRestore,viewScope:()=>session?.ready?session.key:null,
    publish:(id,prefs)=>write(session,{id,prefs}),revoke:id=>write(session,{id,remove:true})};
  if(!publicToken) update(true);
})();
