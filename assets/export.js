(() => {
  const logoMarkup='<img src="./assets/danyeo-logo-horizontal.png?v=2" alt="Danyeo" width="1024" height="341">';
  const app=window.DanyeoApp;
  let dialog;
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const dateLabel=(date,data)=>app.formatDate(date,data.dateStyle||'short');
  const formatter=Intl.Segmenter?new Intl.Segmenter('ko',{granularity:'grapheme'}):null;
  const mapHref=value=>{
    try { const url=new URL(value);return ['http:','https:'].includes(url.protocol)?url.href:''; }
    catch { return ''; }
  };
  let sharedDate='all';
  function tableMarkup(data,days=data.days,nav=''){
    return `<header class="export-title">${logoMarkup}<h1>${esc(data.title)}</h1><p>${esc(app.dateRange(data.start,data.end,data.dateStyle||'short'))}</p></header>${nav}<div class="trip-timetable shared-table" tabindex="0" aria-label="전체일정">${days.map(day=>`<section><h3>${esc(dateLabel(day.date,data))}</h3><table><thead><tr><th>시간</th><th>장소</th><th>메모</th></tr></thead><tbody>${day.rows.map(row=>`<tr${row.movement?' class="v51-table-leg"':''}><td>${esc(row.time)}</td><td>${mapHref(row.map)?`<a href="${esc(mapHref(row.map))}" target="_blank" rel="noopener noreferrer">${esc(row.name)}</a>`:esc(row.name)}${row.koreanName&&row.koreanName!==row.name?`<small class="v57-korean">${esc(row.koreanName)}</small>`:''}${row.fixed?'<small class="timetable-fixed">고정</small>':''}</td><td>${esc(row.memo||'—')}</td></tr>`).join('')||'<tr><td colspan="3">일정 없음</td></tr>'}</tbody></table></section>`).join('')}</div>`;
  }
  function scheduleMarkup(data) {
    if(data.table) return tableMarkup(data);
    return `<header class="export-title">${logoMarkup}
      <h1>${esc(data.title)}</h1><p>${esc(app.dateRange(data.days.length===1?data.days[0].date:data.start,data.days.length===1?data.days[0].date:data.end,data.dateStyle||'short'))}</p></header>
      ${data.days.map(day=>`<section class="export-day"><h2>${esc(dateLabel(day.date,data))}</h2>
        ${day.rows.length?`<ol>${day.rows.map(row=>`<li><time>${esc(row.time)}</time>
          <div><strong>${data.journey&&Number.isInteger(row.visit)?`<span class="journey-visit-index">방문 ${row.visit}</span> `:''}${esc(row.name)}</strong>${row.koreanName&&row.koreanName!==row.name?`<small class="v57-korean">${esc(row.koreanName)}</small>`:''}${row.place?`<p>${esc(row.place)}</p>`:''}
          ${data.journey&&row.visited===true?'<p class="journey-visited">✓ 방문 완료</p>':data.journey&&row.skipped===true?'<p class="journey-skipped">건너뜀</p>':''}
          ${mapHref(row.map)?`<a href="${esc(mapHref(row.map))}" target="_blank" rel="noopener noreferrer">${data.journey?'길찾기':'지도 열기'}</a>`:''}
          ${row.cost?`<p>${esc(row.cost)}</p>`:''}${row.memo?`<p class="export-memo">${esc(row.memo)}</p>`:''}</div></li>`).join('')}</ol>`
          :'<p>아직 일정이 없어요.</p>'}</section>`).join('')||'<p>표시할 일정이 없어요.</p>'}`;
  }
  function printSchedule(data) {
    document.getElementById('danyeo-print')?.remove();
    const sheet=document.createElement('section');
    sheet.id='danyeo-print';
    sheet.innerHTML=scheduleMarkup(data);
    document.body.append(sheet);
    window.addEventListener('afterprint',()=>sheet.remove(),{once:true});
    window.print();
  }
  function linesFor(ctx,value,width,font) {
    ctx.font=font;
    const lines=[];
    for(const paragraph of String(value||'').split('\n')){
      let line='';
      const segments=formatter?Array.from(formatter.segment(paragraph),entry=>entry.segment):paragraph;
      for(const segment of segments){
        if(line&&ctx.measureText(line+segment).width>width){
          lines.push(line.trimEnd());
          line=segment.trimStart();
        }else line+=segment;
      }
      lines.push(line);
    }
    return lines;
  }
  async function scheduleImages(data) {
    const wordmark=new Image();
    wordmark.src='./assets/danyeo-wordmark.png';
    const [brand]=await Promise.all([wordmark.decode().then(()=>wordmark,()=>null),document.fonts?.ready]);
    const selected=data.days[0];
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
    if(!ctx) throw new Error('이미지를 만들 수 없어요.');
    const family='"Pretendard Variable", "Noto Sans KR", system-ui, sans-serif';
    const font=(size,weight)=>`${weight} ${size}px ${family}`;
    const width=720,padding=42,column=width-2*padding,header=204,limit=2540;
    const entries=selected.rows.length?selected.rows:[{time:'',name:'아직 일정이 없어요.'}];
    const pages=[[]];
    let used=header;
    for(const row of entries){
      const list=[];
      const fields=[[row.time,font(18,650),'#2555F6',28],
        [row.name,font(28,700),'#0F172A',37],[row.place,font(21,500),'#475569',30],
        [row.cost,font(21,500),'#475569',30],[row.memo,font(21,500),'#475569',30]];
      let headerHeight=0;
      for(const [index,[value,style,color,height]] of fields.entries()){
        if(!value) continue;
        for(const line of linesFor(ctx,value,column,style)){
          list.push({line,style,color,height});
          if(index<3) headerHeight+=height;
        }
      }
      list.push({height:24});
      const height=list.reduce((sum,line)=>sum+line.height,0);
      const capacity=limit-header-padding;
      const reserved=height<=capacity?height:Math.min(headerHeight,capacity);
      if(used>header&&used+reserved+padding>limit){
        pages.push([]);used=header;
      }
      for(const line of list){
        if(used+line.height+padding>limit){pages.push([]);used=header;}
        pages.at(-1).push(line);
        used+=line.height;
      }
    }
    return Promise.all(pages.map(async (page,index)=>{
      const sheet=document.createElement('canvas');
      const drawing=sheet.getContext('2d');
      const height=header+page.reduce((sum,row)=>sum+row.height,0)+padding;
      sheet.width=width*2;sheet.height=height*2;
      drawing.scale(2,2);
      drawing.fillStyle='#F6F8FC';drawing.fillRect(0,0,width,height);
      drawing.fillStyle='#FFFFFF';drawing.fillRect(24,20,width-48,height-40);
      if(brand){
        const brandWidth=110;
        drawing.drawImage(brand,padding,36,brandWidth,brandWidth*brand.naturalHeight/brand.naturalWidth);
      }else{
        drawing.fillStyle='#2555F6';drawing.font=font(20,750);drawing.fillText('Danyeo',padding,61);
      }
      drawing.fillStyle='#0F172A';drawing.font=font(35,750);
      drawing.fillText(data.title,padding,112,column);
      drawing.fillStyle='#475569';drawing.font=font(21,500);
      drawing.fillText(`${dateLabel(selected.date,data)}${pages.length>1?` · ${index+1}/${pages.length}`:''}`,padding,153);
      let y=header;
      for(const row of page){
        if(row.line!==undefined){
          drawing.fillStyle=row.color;drawing.font=row.style;
          drawing.fillText(row.line,padding,y);
        }else{
          drawing.fillStyle='#E5EAF2';drawing.fillRect(padding,y-8,column,1);
        }
        y+=row.height;
      }
      const blob=await new Promise(resolve=>sheet.toBlob(resolve,'image/png'));
      if(!blob) throw new Error('이미지를 만들 수 없어요.');
      return {blob,name:`danyeo-${selected.date}${pages.length>1?`-${index+1}`:''}.png`};
    }));
  }
  async function refreshShare(id,journey) {
    if(!dialog?.open) return;
    const section=dialog.querySelector('[data-share-controls]');
    if(app.isReadOnly?.()){
      section.innerHTML='<p class="hint">공개 사이트는 보기 전용이에요. 링크 관리는 관리자 로그인 후 사용할 수 있어요.</p>';
      return;
    }
    const cloud=window.DanyeoCloud;
    const status=cloud?.status();
    const entry=cloud?.link(id);
    if(!status?.ready){
      section.innerHTML=`<p class="hint">Firebase를 연결하고 Danyeo에 로그인하면 보기 전용 링크를 만들 수 있어요.</p>
        <button type="button" class="btn ghost" data-export-mode="settings">동기화 설정 열기</button>`;
    }else if(entry){
      section.innerHTML=`<p class="hint">${journey?'이 여행의 기존 공유 주소를 사용해요. 링크 설정을 저장하면 이 주소의 날짜 범위와 공개 내용이 바뀌어요.':'주소를 가진 사람이 볼 수 있어요. 날짜 범위나 포함 항목을 바꾸려면 링크 설정을 다시 저장해 주세요.'}</p>
        <label class="share-url">공유 주소<input readonly value="${esc(entry.url)}" data-share-url></label>
        <div class="flexgap"><button type="button" class="btn ghost" data-export-mode="copy">주소 복사</button>
        <a class="btn ghost" href="${esc(entry.url)}" target="_blank" rel="noopener noreferrer">공유 화면 열기</a>
        <button type="button" class="btn ghost" data-export-mode="share">링크 설정 저장</button>
        <button type="button" class="btn ghost" data-export-mode="revoke">공유 끄기</button></div>`;
    }else{
      section.innerHTML='<p class="hint">링크를 받은 일행은 로그인 없이 일정을 볼 수 있어요.</p><button type="button" class="btn soft" data-export-mode="share">보기 전용 링크 만들기</button>';
    }
  }
  function open(id,initial='all',{journey=false}={}){
    const data=app.exportSchedule(id);
    if(!data?.days.length) return;
    const previous=document.activeElement;
    if(!dialog){
      dialog=document.createElement('dialog');
      dialog.id='export-dialog';
      dialog.className='danyeo-dialog';
      dialog.setAttribute('aria-labelledby','danyeo-export-title');
      document.body.append(dialog);
    }
    const links=[];
    const clearDownloads=()=>{links.splice(0).forEach(URL.revokeObjectURL);};
    dialog.innerHTML=`<form id="export-form">
      <header><div><h2 id="danyeo-export-title">${journey?'여행 중 일정 공유':'일정 공유·내보내기'}</h2><p class="hint">${esc(data.title)}</p></div>
      <button class="btn ghost" type="button" data-export-mode="close" aria-label="닫기">×</button></header>
      <label class="export-date">날짜<select name="date">
        <option value="all">전체 일정</option>
        ${data.days.map(day=>`<option value="${esc(day.date)}">${esc(dateLabel(day.date,data))}</option>`).join('')}
      </select></label>
      ${journey?'<p class="hint">날짜별 일정, 방문 순서, 길찾기와 방문 상태가 공개돼요.</p>':`<fieldset class="export-options"><legend>함께 표시할 정보</legend>
        <label><input name="place" type="checkbox" checked> 장소명</label>
        <label><input name="map" type="checkbox"> 지도 링크</label>
        <label><input name="cost" type="checkbox"> 비용</label><label><input name="memo" type="checkbox"> 메모</label></fieldset>
      <div class="flexgap"><button type="button" class="btn" data-export-mode="pdf">PDF 저장</button>
        <button type="button" class="btn ghost" data-export-mode="image">일정 이미지 만들기</button></div>
      <p class="hint">이미지는 날짜를 하나 골라 만들 수 있어요.</p>`}
      <div class="export-downloads" data-export-downloads></div>
      <section class="export-share"><h3>보기 전용 링크</h3>
        <details class="export-share-preview" open><summary>일행에게 보이는 화면</summary>
          <div class="shared-schedule" data-share-preview tabindex="0" aria-label="공유할 일정 미리보기"></div>
        </details>
        <div data-share-controls></div>
      </section>
      <p class="hint" role="status" data-export-message></p>
    </form>`;
    const form=dialog.querySelector('form'),select=form.elements.date;
    if(data.days.some(day=>day.date===initial)) select.value=initial;
    const share=window.DanyeoCloud?.link(id);
    if(share&&!journey){
      form.elements.place.checked=share.place!==false;
      form.elements.map.checked=share.map===true;
      form.elements.cost.checked=share.cost===true;
      form.elements.memo.checked=share.memo===true;
    }
    const status=form.querySelector('[data-export-message]');
    const downloads=form.querySelector('[data-export-downloads]');
    form.onsubmit=event=>event.preventDefault();
    dialog.onclose=()=>{clearDownloads();previous?.focus();};
    const exportOptions=()=>journey?{journey:true}:Object.fromEntries(['place','map','cost','memo'].map(key=>[key,form.elements[key]?.checked??key==='place']));
    const renderPreview=()=>{
      const data=app.exportSchedule(id,select.value,exportOptions());
      const preview=form.querySelector('[data-share-preview]');
      preview.innerHTML=data?scheduleMarkup(data):'<p>표시할 일정이 없어요.</p>';
      preview.scrollTop=0;
    };
    form.onchange=()=>{clearDownloads();downloads.replaceChildren();status.textContent='';renderPreview();};
    dialog.onclick=async event=>{
      const button=event.target.closest('[data-export-mode]');
      if(!button) return;
      const mode=button.dataset.exportMode;
      if(mode==='close'){dialog.close();return;}
      if(mode==='settings'){
        dialog.onclose=clearDownloads;
        dialog.close();
        app.openSettings();
        return;
      }
      status.textContent='';
      const options=exportOptions();
      const selected=select.value;
      const schedule=app.exportSchedule(id,selected,options);
      button.disabled=true;
      try{
        if(mode==='pdf') printSchedule(schedule);
        if(mode==='image'){
          if(selected==='all'){status.textContent='이미지로 저장할 날짜를 선택해 주세요.';select.focus();return;}
          clearDownloads();downloads.replaceChildren();
          status.textContent='일정 이미지를 만들고 있어요.';
          const images=await scheduleImages(schedule);
          if(!dialog.open) return;
          for(const item of images){
            const link=document.createElement('a');
            const url=URL.createObjectURL(item.blob);
            links.push(url);
            link.href=url;link.download=item.name;link.className='btn ghost';
            link.textContent=images.length===1?'PNG 내려받기':`PNG ${downloads.children.length+1}/${images.length} 내려받기`;
            downloads.append(link);
          }
          status.textContent='일정 이미지를 만들었어요.';
        }
        if(mode==='share'){
          await window.DanyeoCloud.publish(id,{date:selected,...options});
          status.textContent='보기 전용 링크를 저장했어요.';
          await refreshShare(id,journey);
        }
        if(mode==='revoke'){
          await window.DanyeoCloud.revoke(id);
          status.textContent='공유를 껐어요.';
          await refreshShare(id,journey);
        }
        if(mode==='copy'){
          const input=form.querySelector('[data-share-url]');
          input.select();
          if(navigator.clipboard?.writeText){
            await navigator.clipboard.writeText(input.value);
            status.textContent='주소를 복사했어요.';
          }else status.textContent='선택한 주소를 복사해 주세요.';
        }
      }catch(error){
        status.textContent=error.message||'다시 시도해 주세요.';
      }finally{button.disabled=false;}
    };
    dialog.showModal();
    if(share&&!journey&&[...select.options].some(option=>option.value===share.date)) select.value=share.date;
    renderPreview();
    refreshShare(id,journey);
  }
  function printTable(id){const data=app.exportSchedule(id,'all',{table:true,memo:!app.isReadOnly?.()});if(data) printSchedule(data);}
  function openTable(id){
    if(app.isReadOnly?.()) return;
    const data=app.exportSchedule(id,'all',{table:true});if(!data) return;
    const previous=document.activeElement;
    if(!dialog){dialog=document.createElement('dialog');dialog.id='export-dialog';dialog.className='danyeo-dialog';document.body.append(dialog);}
    dialog.setAttribute('aria-label','전체일정 공유');dialog.innerHTML=`<form><header><h2>전체일정 공유</h2><button type="button" class="btn ghost" data-mode="close" aria-label="닫기">×</button></header><p class="hint">링크를 가진 사람은 로그인 없이 일정을 확인할 수 있어요. 서버 저장 후 자동 반영돼요.</p><label><input type="checkbox" name="memo"> 메모도 공개하기</label><p class="hint">메모에 개인정보가 없는지 확인해 주세요.</p><div data-controls></div><details><summary>공유 화면 미리보기</summary><div data-preview></div></details><p role="status" data-message></p></form>`;
    const form=dialog.querySelector('form'),memo=form.elements.memo,controls=form.querySelector('[data-controls]'),message=form.querySelector('[data-message]');
    const cloud=window.DanyeoCloud;const existing=cloud?.link(id);memo.checked=existing?.table===true&&existing.memo===true;
    const prefs=()=>({date:'all',table:true,memo:memo.checked});
    const refresh=()=>{const link=cloud?.link(id);controls.innerHTML=!cloud?.status()?.ready?'<button type="button" class="btn ghost" data-mode="settings">동기화 설정 열기</button>':link?`<label>공유 링크<input readonly value="${esc(link.url)}" data-url></label><div class="flexgap"><button type="button" class="btn" data-mode="copy">링크 복사</button><a class="btn ghost" href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">열기</a><button type="button" class="btn ghost" data-mode="publish">공개 설정 저장</button><button type="button" class="btn ghost" data-mode="revoke">공유 끄기</button></div>${link.table!==true?'<p class="hint">기존 링크를 전체일정 표로 변경하려면 공개 설정을 저장하세요.</p>':''}`:'<button type="button" class="btn" data-mode="publish">공유 링크 만들기</button>';form.querySelector('[data-preview]').innerHTML=tableMarkup(app.exportSchedule(id,'all',prefs()));};
    form.onsubmit=e=>e.preventDefault();memo.onchange=refresh;dialog.onclose=()=>previous?.focus();dialog.onclick=async e=>{const b=e.target.closest('[data-mode]');if(!b)return;const mode=b.dataset.mode;if(mode==='close'){dialog.close();return;}if(mode==='settings'){dialog.close();app.openSettings();return;}b.disabled=true;try{if(mode==='publish'){await cloud.publish(id,prefs());message.textContent='공유 링크를 저장했어요.';refresh();}if(mode==='revoke'){await cloud.revoke(id);message.textContent='공유를 껐어요.';refresh();}if(mode==='copy'){const field=form.querySelector('[data-url]');field.select();if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(field.value);message.textContent='링크를 복사했어요.';}else message.textContent='선택한 링크를 복사해 주세요.';}}catch(error){message.textContent=error.message||'다시 시도해 주세요.';}finally{b.disabled=false;}};
    refresh();dialog.showModal();
  }
  function showShared(data,message){
    const root=document.getElementById('root');
    root.className='shared-schedule';
    if(!data){
      root.onclick=null;sharedDate='all';
      root.innerHTML=`<header class="export-title">${logoMarkup}<p role="status">${esc(message)}</p></header>`;
      return;
    }
    if(data.table){
      if(sharedDate!=='all'&&!data.days.some(d=>d.date===sharedDate)) sharedDate='all';
      const draw=()=>{const nav=`<nav class="shared-date-tabs" aria-label="일정 날짜"><button type="button" data-date="all" aria-pressed="${sharedDate==='all'}">전체</button>${data.days.map(d=>`<button type="button" data-date="${esc(d.date)}" aria-pressed="${sharedDate===d.date}">${esc(dateLabel(d.date,data))}</button>`).join('')}</nav>`;root.innerHTML=`${tableMarkup(data,sharedDate==='all'?data.days:data.days.filter(d=>d.date===sharedDate),nav)}<p class="hint">${data.updatedAt?`최근 업데이트 · ${esc(data.updatedAt)}`:'서버 저장 후 일정이 자동 갱신됩니다.'}</p>`;};draw();root.onclick=e=>{const b=e.target.closest('[data-date]');if(b){sharedDate=b.dataset.date;draw();}};return;
    }
    root.onclick=null;
    // Older share links may have a foreign amount after or in place of the won amount.
    const days=data.days.map(day=>({...day,rows:day.rows.map(row=>{
      const cost=typeof row.cost==='string'?row.cost.split(' · ')[0]:'';
      return {...row,cost:/^1인 비용 [\d,]+원$/.test(cost)?cost:''};
    })}));
    if(sharedDate!=='all'&&!days.some(day=>day.date===sharedDate)) sharedDate='all';
    const filter=days.length>1?`<label class="export-date shared-date"><span id="shared-date-label">일정 날짜</span><select id="shared-date" aria-labelledby="shared-date-label">
      <option value="all">전체 일정</option>
      ${days.map(day=>`<option value="${esc(day.date)}" ${day.date===sharedDate?'selected':''}>${esc(dateLabel(day.date,data))}</option>`).join('')}</select></label>`:'';
    root.innerHTML=filter+`<div id="shared-days">${scheduleMarkup({...data,days:sharedDate==='all'?days:days.filter(day=>day.date===sharedDate)})}</div>`;
    const select=filter&&root.querySelector('#shared-date');
    if(select) select.onchange=()=>{
      sharedDate=select.value;
      root.querySelector('#shared-days').innerHTML=scheduleMarkup({...data,days:sharedDate==='all'?days:days.filter(day=>day.date===sharedDate)});
    };
  }
  window.DanyeoExport={open,showShared,openTable,printTable};
})();
