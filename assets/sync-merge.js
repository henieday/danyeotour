(() => {
  const unknown=Symbol('unknown baseline');
  const labels={trips:'여행',itinerary:'일정',places:'장소',extras:'예산',flights:'항공권',hotels:'숙소',
    flightGroups:'출발 그룹',staySegments:'숙소 그룹',tasks:'할 일',packing:'준비물',entryPrep:'입국 준비',
    settings:'설정',scheduleDays:'하루 시작 시간',title:'여행 이름',start:'출발일',end:'종료일',
    country:'국가',cities:'도시',people:'인원',name:'이름',memo:'메모',total:'금액',done:'완료 상태',
    durationMinutes:'체류 시간(분)',travelMinutes:'이동 시간(분)',place:'장소',status:'상태',
    updatedAt:'수정 시각',koreanName:'한글 이름',localName:'현지 이름',area:'지역',category:'분류',travelMemo:'이동 메모',fixed:'시간 고정',priority:'우선순위',actualTotal:'실제 지출',review:'여행 후기',itineraryOrder:'일정 순서',flightSelection:'선택한 항공권',hotelSelection:'선택한 숙소'};
  const record=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
  const own=(value,key)=>Object.hasOwn(value||{},key);
  function equal(a,b){
    if(a===b) return true;
    if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b)) return false;
    const keys=Object.keys(a);
    return keys.length===Object.keys(b).length&&keys.every(key=>own(b,key)&&equal(a[key],b[key]));
  }
  const listed=keys=>[...new Set(keys)];
  const values=value=>Array.isArray(value)?value:[];
  const mapById=value=>new Map(values(value).map(row=>[row.id,row]));
  const rowLabel=(...items)=>items.find(row=>row?.name||row?.title||row?.carrier||row?.text);
  const minute=value=>{
    const match=/^(\d{2}):([0-5]\d)$/.exec(value||'');
    return match&&Number(match[1])<24?Number(match[1])*60+Number(match[2]):null;
  };
  function caption(value){
    if(value===undefined) return '삭제됨';
    if(value===true||value===false) return value?'예':'아니요';
    if(value===null||value==='') return '미입력';
    return typeof value==='object'?'내용이 바뀌었어요':String(value);
  }
  function preview(value,other,base){
    if(!record(value)) return caption(value);
    const keys=Object.keys(value).filter(key=>!equal(value[key],other?.[key])&&(!record(base)||!equal(value[key],base[key])));
    const fields=keys.filter(key=>!['id','scheduleOrder','inboundFromId'].includes(key)).slice(0,5);
    return fields.length?fields.map(key=>(labels[key]||key)+' '+caption(value[key])).join(' · '):caption(value);
  }
  function valueAt(base,key){return base===unknown?unknown:base?.[key];}
  function setOfOrders(rows){
    const orders=new Map();
    const ordered=values(rows).map((row,index)=>({row,index})).sort((a,b)=>
      a.row.date.localeCompare(b.row.date)||
      (Number.isInteger(a.row.scheduleOrder)&&Number.isInteger(b.row.scheduleOrder)?a.row.scheduleOrder-b.row.scheduleOrder:
        Number.isInteger(a.row.scheduleOrder)!==Number.isInteger(b.row.scheduleOrder)?Number.isInteger(a.row.scheduleOrder)?-1:1:
          String(a.row.start).localeCompare(String(b.row.start)))||a.index-b.index);
    for(const {row} of ordered){
      if(!orders.has(row.date)) orders.set(row.date,[]);
      orders.get(row.date).push(row.id);
    }
    return orders;
  }
  function intent(row){
    const {scheduleOrder,end,scheduleEndOffset,inboundFromId,...rest}=row;
    const fixed=rest.fixed===true;
    rest.fixed=fixed;
    if(!Number.isInteger(rest.durationMinutes)){
      const start=minute(rest.start),finish=minute(end);
      rest.durationMinutes=start!==null&&finish!==null?(finish-start+1440)%1440:30;
    }
    if(!fixed){
      delete rest.start;
      delete rest.scheduleStartOffset;
    }else rest.scheduleStartOffset??=0;
    if((Number.isInteger(rest.travelMinutes)||rest.inboundWindowMinutes>0||Number.isInteger(rest.manualGapMinutes))&&inboundFromId!==undefined){
      rest.inboundFromId=inboundFromId;
    }
    return rest;
  }
  function weaveOrder(primary,secondary,ids){
    const result=primary.filter(id=>ids.includes(id));
    for(const order of [secondary,ids]){
      order.forEach((id,index)=>{
        if(!ids.includes(id)||result.includes(id)) return;
        const after=order.slice(0,index).findLast(candidate=>result.includes(candidate));
        const before=order.slice(index+1).find(candidate=>result.includes(candidate));
        if(after!==undefined) result.splice(result.indexOf(after)+1,0,id);
        else if(before!==undefined) result.splice(result.indexOf(before),0,id);
        else result.push(id);
      });
    }
    return result;
  }
  function merge(base,local,remote,choices={},options={}){
    const conflicts=[],automatic=[];
    const safeFields=new Set(["name","durationMinutes","travelMinutes","manualGapMinutes","area","category","localName","localAddress","koreanName","priority","tags","link","mapLink","text"]);
    const priority=(ancestor,here,there)=>equal(here,there)?0:
      ancestor!==unknown&&equal(ancestor,here)?1:ancestor!==unknown&&equal(ancestor,there)?0:-1;
    function conflict(path,topic,ancestor,here,there,localText,remoteText){
      const id=JSON.stringify(path);
      const choice=choices[id];
      if(choice===undefined&&options.remoteWins&&ancestor!==unknown&&ancestor!==undefined&&here!==undefined&&there!==undefined&&safeFields.has(path.at(-1))){automatic.push({id,topic,local:localText??preview(here,there,ancestor),remote:remoteText??preview(there,here,ancestor)});return there;}
      if(choice!=='local'&&choice!=='remote'){
        conflicts.push({id,topic,local:localText??preview(here,there,ancestor),remote:remoteText??preview(there,here,ancestor)});
      }
      return choice==='remote'?there:here;
    }
    function unit(ancestor,here,there,path,topic,details){
      const state=priority(ancestor,here,there);
      return state===0?here:state===1?there:conflict(path,topic,ancestor,here,there,details?.[0],details?.[1]);
    }
    function fields(ancestor,here,there,path,topic,skip=[]){
      const keys=listed([...Object.keys(here),...Object.keys(there)]).filter(key=>!skip.includes(key));
      return Object.fromEntries(keys.map(key=>[key,unit(valueAt(ancestor,key),here[key],there[key],[...path,key],topic+' · '+(labels[key]||key))]).filter(([,v])=>v!==undefined));
    }
    function mergeRow(ancestor,here,there,path,topic){
      const state=priority(ancestor,here,there);
      if(state>=0)return state===1?there:here;
      if(!record(ancestor)||!record(here)||!record(there))return conflict(path,topic,ancestor,here,there);
      if([ancestor,here,there].some(r=>r.fixed||r.visited||r.reservationStatus||r.reservationLink||r.bookingEventRef||r.paymentTracked||Number.isFinite(r.actualTotal))&&path.includes('itinerary'))return conflict(path,topic,ancestor,here,there);
      // A place form stamps every edit. The stamp must never decide which content survives.
      if(path.at(-2)==='places'){
        const row=fields(ancestor,here,there,path,topic,['updatedAt']);
        const times=[ancestor.updatedAt,here.updatedAt,there.updatedAt].filter(t=>typeof t==='string'&&Number.isFinite(Date.parse(t)));
        if(times.length)row.updatedAt=times.sort((a,b)=>Date.parse(b)-Date.parse(a))[0];
        else if(here.updatedAt!=null||there.updatedAt!=null)row.updatedAt=there.updatedAt??here.updatedAt;
        return row;
      }
      return fields(ancestor,here,there,path,topic);
    }
    function byItem(ancestor,here,there,path,topic,apply){
      const a=mapById(ancestor),l=mapById(here),r=mapById(there);
      const ids=listed([...l.keys(),...r.keys()]);
      return ids.map(id=>{
        const before=ancestor===unknown?unknown:a.get(id),left=l.get(id),right=r.get(id);
        const item=rowLabel(left,right,before);
        const name=typeof topic==='function'?topic(item):`${topic}${item?' · '+(item.name||item.title||item.carrier||item.text):''}`;
        return apply?apply(before,left,right,[...path,id],name):options.remoteWins?mergeRow(before,left,right,[...path,id],name):unit(before,left,right,[...path,id],name);
      }).filter(value=>value!==undefined);
    }
    function timeOrder(before,here,there,ids,path,topic,names){
      const l=here.filter(id=>ids.includes(id)),r=there.filter(id=>ids.includes(id));
      const a=before===unknown?unknown:before.filter(id=>ids.includes(id));
      const common=ids.filter(id=>l.includes(id)&&r.includes(id)&&(a===unknown||a.includes(id)));
      const relative=order=>order.filter(id=>common.includes(id));
      const left=relative(l),right=relative(r),old=a===unknown?unknown:relative(a);
      const state=priority(old,left,right);
      if(state>=0) return state===1?weaveOrder(r,l,ids):weaveOrder(l,r,ids);
      const positions=order=>new Map(order.map((id,index)=>[id,index]));
      if(old!==unknown){
        const idx=positions(old),li=positions(left),ri=positions(right);
        const graph=new Map(common.map(id=>[id,[]])),degree=new Map(common.map(id=>[id,0]));
        for(let i=0;i<common.length;i++){
          for(let j=i+1;j<common.length;j++){
            const x=common[i],y=common[j],before=idx.get(x)<idx.get(y),mine=li.get(x)<li.get(y),theirs=ri.get(x)<ri.get(y);
            const xFirst=mine===before?theirs:mine;
            const [first,last]=xFirst?[x,y]:[y,x];
            graph.get(first).push(last);degree.set(last,degree.get(last)+1);
          }
        }
        const ordered=[],ready=common.filter(id=>degree.get(id)===0);
        while(ready.length){
          const id=ready.shift();ordered.push(id);
          for(const next of graph.get(id)){
            degree.set(next,degree.get(next)-1);
            if(degree.get(next)===0) ready.push(next);
          }
        }
        if(ordered.length===common.length) return weaveOrder(weaveOrder(ordered,l,ids.filter(id=>!r.includes(id)||common.includes(id))),r,ids);
      }
      const text=ids=>ids.slice(0,6).map(id=>names.get(id)).join(' → ')+(ids.length>6?' …':'');
      const order=conflict(path,topic,a,l,r,text(l),text(r));
      return weaveOrder(order,order===l?r:l,ids);
    }
    function itinerary(ancestor,here,there,trip,path,topic){
      const ar=ancestor===unknown?unknown:values(ancestor?.itinerary);
      const lr=values(here.itinerary),rr=values(there.itinerary);
      const originals=[mapById(lr),mapById(rr),mapById(ar)];
      const l=lr.map(intent),r=rr.map(intent),a=ar===unknown?unknown:ar.map(intent);
      const merged=byItem(a,l,r,[...path,'itinerary'],topic+' · 일정');
      const orders=[setOfOrders(ar),setOfOrders(lr),setOfOrders(rr)];
      const names=new Map(merged.map(row=>[row.id,row.name||'일정']));
      const byDate=new Map();
      for(const item of merged){
        if(!byDate.has(item.date)) byDate.set(item.date,[]);
        byDate.get(item.date).push(item);
      }
      const rows=[];
      const rebuild=[];
      for(const [date,items] of byDate){
        const [before,left,right]=orders.map(order=>order.get(date)||[]);
        const lookup=mapById(items);
        const order=timeOrder(ar===unknown?unknown:before,left,right,[...lookup.keys()],[...path,'itineraryOrder',date],
          topic+' · '+date+' 일정 순서',names);
        const exact=([ids,source,sourceTrip])=>equal(order,ids)&&equal(trip.scheduleDays?.[date],sourceTrip?.scheduleDays?.[date])
          &&order.every(id=>equal(intent(source.get(id)),lookup.get(id)));
        const matched=[[left,originals[0],here],[right,originals[1],there],[before,originals[2],ancestor]].find(exact);
        if(matched){rows.push(...order.map(id=>matched[1].get(id)));continue;}
        rebuild.push({date,origin:originals[2].get(before[0])?.start||originals[0].get(left[0])?.start||originals[1].get(right[0])?.start});
        rows.push(...order.map((id,index)=>{
          const item=lookup.get(id);
          const fallback=originals.map(source=>source.get(id)).find(Boolean);
          return {...item,start:item.start??fallback?.start??'',end:item.end??fallback?.end??'',scheduleOrder:index};
        }));
      }
      if(rebuild.length&&window.DanyeoApp?.rebuildSchedules) return window.DanyeoApp.rebuildSchedules({...trip,itinerary:rows},rebuild);
      return rows;
    }
    function selections(ancestor,here,there,rows,key,path,topic){
      const selected=(items,group)=>values(items).filter(item=>item.groupId===group&&item.selected).map(item=>item.id).sort();
      const groups=listed(rows.map(row=>row.groupId));
      const chosen=new Set();
      for(const group of groups){
        const choice=unit(ancestor===unknown?unknown:selected(ancestor,group),selected(here,group),selected(there,group),
          [...path,key,group??''],topic+' · '+labels[key],
          [here,there].map(items=>values(items).filter(item=>item.groupId===group&&item.selected)
            .map(item=>item.name||item.carrier||'후보').join(', ')||'선택 없음'));
        choice.forEach(id=>chosen.add(id));
      }
      return rows.map(row=>({...row,selected:chosen.has(row.id)}));
    }
    const collections=['places','extras','flights','hotels','flightGroups','staySegments','tasks','packing','entryPrep','checks','scenarios'];
    function trip(ancestor,here,there,path,topic){
      const state=priority(ancestor,here,there);
      if(state>=0) return state===1?there:here;
      if(!here||!there||ancestor===undefined) return conflict(path,topic,ancestor,here,there);
      const skip=[...collections,'itinerary','scheduleDays'];
      const result=fields(ancestor,here,there,path,topic,skip);
      if(result.start&&result.end&&result.start>result.end){
        const span=trip=>({start:trip?.start||'',end:trip?.end||''});
        Object.assign(result,conflict([...path,'travelDates'],topic+' · 여행 기간',span(ancestor),span(here),span(there),
          [here.start,here.end].filter(Boolean).join(' ~ '),[there.start,there.end].filter(Boolean).join(' ~ ')));
      }
      const scheduleA=valueAt(ancestor,'scheduleDays');
      if(here.scheduleDays||there.scheduleDays){
        result.scheduleDays=fields(scheduleA,here.scheduleDays||{},there.scheduleDays||{},[...path,'scheduleDays'],topic+' · 하루 시작 시간');
      }
      for(const key of collections){
        const l=here[key],r=there[key],a=valueAt(ancestor,key);
        if(!l&&!r) continue;
        const context=topic+' · '+(labels[key]||key);
        if([a,l,r].some(rows=>rows!==unknown&&Array.isArray(rows)&&(rows.some(x=>!x?.id)||new Set(rows.map(x=>x.id)).size!==rows.length))){
          const picked=unit(a,l,r,[...path,key],context);
          if(picked!==undefined)result[key]=picked;
          continue;
        }
        if(key==='flights'||key==='hotels'){
          const quotes=rows=>rows===unknown?unknown:values(rows).map(({selected,...row})=>row);
          const rows=byItem(quotes(a),quotes(l),quotes(r),[...path,key],context);
          result[key]=selections(a,l,r,rows,key==='flights'?'flightSelection':'hotelSelection',path,topic);
        }else result[key]=byItem(a,l,r,[...path,key],context);
      }
      result.itinerary=itinerary(ancestor,here,there,result,path,topic);
      return result;
    }
    const ancestor=base??unknown;
    const metadata=fields(ancestor,local,remote,[],'계정',['trips','settings','savedAt']);
    return {data:{...metadata,version:6,
      settings:fields(valueAt(ancestor,'settings'),local.settings||{},remote.settings||{},['settings'],'설정'),
      trips:byItem(valueAt(ancestor,'trips'),local.trips,remote.trips,['trips'],item=>item?.title||'여행',trip),
      savedAt:local.savedAt||remote.savedAt},conflicts,automatic};
  }
  window.DanyeoMerge={merge};
})();
