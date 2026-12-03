
const STORE='my-trips-preview-v1';
const V6_STORE = 'my-trips-v6';
const prefDefaults = {dateStyle:'short', timeStyle:'24'};
const travelStatuses = [
  ['planning','계획 중 여행'],
  ['done','다녀온 여행'],
  ['wishlist','가고 싶은 여행']
];
const travelStatusLabel = Object.fromEntries(travelStatuses);
const routeOptions = [['walking','도보'],['transit','대중교통'],['driving','자동차']];
const costOptions = [['person','1인'],['total','참여자 전체']];
const photoPositions = [['center','가운데'],['top','위쪽'],['bottom','아래쪽']];
const validCoverPhoto = value => typeof value === 'string' && value.length <= 285000
  && /^data:image\/(?:jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);

function pairsOptions(pairs,current) {
  return pairs.map(([value,label]) =>
    `<option value="${E(value)}" ${value===current?'selected':''}>${E(label)}</option>`
  ).join('');
}
function tripPhoto(t) {
  return validCoverPhoto(t.coverPhoto)
    ? `<img class="trip-photo" src="${t.coverPhoto}" alt="" loading="lazy" style="object-position:center ${coverPosition(t.coverPosition)}">`
    : '';
}
function coverPosition(position) {
  return photoPositions.some(([value])=> value===position) ? position : 'center';
}
function tripDisplayInfo(trip) {
  const destination=trip.cities.trim() || trip.country.trim();
  if(trip.status==='wishlist' || !hasTravelDates(trip)) {
    return {destination,year:'',facts:[trip.wishNote?.trim() || '날짜 미정']};
  }
  const nights=W.days(trip.start,trip.end);
  const facts=[dateRange(trip.start,trip.end),`${nights}박 ${nights+1}일`,`${trip.people}명`];
  return {destination,year:trip.start.slice(0,4),facts};
}
function tripFacts(facts) {
  return facts.map(text=>`<span class="trip-fact">${E(text)}</span>`).join('');
}
function tripCard(t,highlight=false,today=localToday()) {
  const {destination,year,facts}=tripDisplayInfo(t);
  const badge=highlight?tripCountdown(t,today):'';
  const ongoing=t.status==='planning'&&t.start<=today&&today<=t.end;
  return `<article class="trip-card-shell">
    <button class="tripcard travel-cover-card" data-act="open" data-id="${E(t.id)}">
      <div class="tripcover ${E(t.cover)}">
        ${tripPhoto(t)}<span class="cover-gradient"></span>
        <div class="cover-top">${badge}${year?`<span class="cover-year">${E(year)}</span>`:''}</div>
        <div class="cover-content">${destination?`<span class="cover-kicker">${E(destination)}</span>`:''}<h3>${E(t.title)}</h3>
          <div class="cover-meta ${year?'':'cover-wish-note'}">${tripFacts(facts)}</div>
        </div>
        <div class="cover-arrow" aria-hidden="true">↗</div>
      </div>
    </button>
    <button class="cover-edit" type="button" data-act="edit-cover" data-id="${E(t.id)}" aria-label="${E(t.title)} 커버 편집">
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m14 6 4 4M5 19l4-.8L20 7l-3-3L6 15z"/></svg>커버 편집
    </button>
    ${ongoing?`<button class="btn soft trip-today-link" type="button" data-act="open-today" data-id="${E(t.id)}" aria-label="${E(t.title)} 오늘 일정 보기">오늘 일정 보기</button>`:''}
  </article>`;
}
function home() {
  const localDays=new Map(state.trips.map(t=>[t.id,plannerLocalClock(t).date]));
  const grouped=Object.fromEntries(travelStatuses.map(([id])=>[id,[]]));
  for(const trip of state.trips) grouped[effectiveTripStatus(trip,localDays.get(trip.id))].push(trip);
  const active=grouped[statusFilter];
  if(statusFilter==='planning') active.sort((a,b)=>{
    const priority=trip=>!hasTravelDates(trip)?2:trip.start<=localDays.get(trip.id)?0:1;
    const order=priority(a)-priority(b);
    if(order) return order;
    return priority(a)===0?b.start.localeCompare(a.start):(a.start||'9999').localeCompare(b.start||'9999');
  });
  if(statusFilter==='done') active.sort((a,b)=>(b.end||'').localeCompare(a.end||''));
  const isWish = statusFilter==='wishlist';
  const createLabel = isWish?'가고 싶은 여행 추가':statusFilter==='done'?'다녀온 여행 추가':'여행 만들기';
  const counts=Object.fromEntries(travelStatuses.map(([id])=>[id,grouped[id].length]));
  const empty = {planning:'계획 중인 여행이 없어요.',done:'다녀온 여행이 없어요.',wishlist:'가고 싶은 여행이 아직 없어요.'};
  const selected=trip();
  return `<div class="intro home-intro collection-intro"><h1 class="h1">내 여행</h1>
    <button type="button" class="btn ghost" data-act="calendar">캘린더</button>
  </div>
  ${selected&&selected.status!=='wishlist'?homeJourney(selected):''}
  <div class="home-overview collection-counts">${travelStatuses.map(([id,label])=>`<button class="overview-item ${statusFilter===id?'is-current':''}" data-act="filter" data-id="${id}" aria-pressed="${statusFilter===id}"><span>${label}</span><strong>${counts[id]}</strong></button>`).join('')}</div>
  <section aria-labelledby="travel-list-title">
    <h2 class="visually-hidden" id="travel-list-title">여행 목록</h2>
    <div class="cards travel-list">${active.map((trip,index)=>tripCard(trip,statusFilter==='planning'&&index===0,localDays.get(trip.id))).join('')}</div>
    ${active.length?'':`<div class="empty collection-empty"><img src="${DANYEO_SYMBOL}" alt="" width="443" height="539"><p>${empty[statusFilter]}</p></div>`}
    <div class="list-actions" data-edit-only><button class="btn create-trip journey-add" data-act="add-trip"><span class="plus-symbol" aria-hidden="true">＋</span> ${createLabel}</button></div>
  </section>`;
}
function wishDetail(t) {
  return `<div class="intro"><div><h1 class="h1">${E(t.title)}</h1><p class="sub">${E([t.country,t.cities].filter(Boolean).join(' · '))}</p></div><button class="btn ghost" data-act="home">← 여행 목록</button></div>
  <div class="panel wish-detail"><h2 class="heading">위시리스트 메모</h2><p>${E(t.wishNote || '아직 남긴 메모가 없어요.')}</p>
  <div class="flexgap"><button class="btn" data-act="plan-wish">여행 계획 시작</button><button class="btn ghost" data-act="edit-trip">여행 정보 수정</button></div></div>`;
}
function tripForm(data) {
  const status = data.status || 'planning';
  const wish = status==='wishlist';
  const field = (id,label,type,value,required=false)=>`<div class="fgroup"><label for="trip-${id}">${label}</label><input id="trip-${id}" name="${id}" type="${type}" value="${E(value)}" ${required?'required':''}></div>`;
  return `<div class="fgroup trip-status-field"><label for="trip-status">여행 상태</label><select id="trip-status" name="status" aria-describedby="trip-status-hint">${pairsOptions(travelStatuses,status)}</select><small class="hint" id="trip-status-hint">종료일이 지나면 다녀온 여행으로 자동 이동해요.</small></div>
  ${field('title','여행 이름','text',data.title,true)}
  ${field('country','국가','text',data.country)}
  ${field('cities','도시','text',data.cities)}
  <fieldset id="trip-dates" class="trip-form-dates" ${wish?'hidden disabled':''}><legend class="visually-hidden">여행 날짜</legend>
    ${field('start','출발일','date',data.start,true)}${field('end','종료일','date',data.end,true)}
  </fieldset>
  ${field('people','여행 인원','number',data.people ?? 2,true)}
  <div class="fgroup trip-wish-note" id="trip-wish-note" ${!wish&&!data.wishNote?'hidden':''}><label for="wish-note">위시리스트 메모</label><textarea id="wish-note" name="wishNote" maxlength="1500" placeholder="가보고 싶은 곳, 먹어보고 싶은 것 등을 적어보세요.">${E(data.wishNote)}</textarea></div>`;
}
function toggleTripStatusForm(status) {
  const dates = document.getElementById('trip-dates');
  const wishNote = document.getElementById('trip-wish-note');
  const wish = status==='wishlist';
  dates.hidden = wish;
  dates.disabled = wish;
  wishNote.hidden = !wish && !document.getElementById('wish-note').value.trim();
}
function saveTripForm(t,obj,id) {
  const oldStatus = t?.status;
  if (obj.status==='wishlist') {
    obj.start = t?.start || '';
    obj.end = t?.end || '';
  }
  obj.title = obj.title.trim();
  obj.country = obj.country.trim();
  obj.cities = obj.cities.trim();
  obj.wishNote = obj.wishNote?.trim() || '';
  const previous=state.trips;
  if (id) {
    t={...structuredClone(t),...obj};
    if (oldStatus==='wishlist' && t.status!=='wishlist' && !t.staySegments.length && t.start<t.end) {
      t.staySegments.push(defaultBookingGroup(t,'hotel'));
    }
    updateDefaultBookingGroups(t);
    state.trips=previous.map(travel=>travel.id===id?t:travel);
  } else {
    t={id:newId('trip-'),...obj,cover:'',flights:[],hotels:[],itinerary:[],places:[],extras:[],scenarios:[],checks:[]};
    initTrip(t);
    state.trips=[t,...previous];
  }
  if(!save()){
    state.trips=previous;
    return false;
  }
  if (id) {
    if (oldStatus==='wishlist' && t.status!=='wishlist') {
      tab='plan';
      day=t.start;
    }
  } else {
    selectedPlannerPlaces.clear();
    placePickupDate=t.start;
    current=t.id;
    resetBudgetDetails();
    page='detail';
    tab='summary';
    prepView='entry';
    day=t.start;
  }
  statusFilter=effectiveTripStatus(t);
  if(statusFilter==='done' && (!id || oldStatus==='wishlist')) tab='review';
  return true;
}

function localToday() {
  const now = new Date();
  const two = number=>String(number).padStart(2,'0');
  return now.getFullYear()+'-'+two(now.getMonth()+1)+'-'+two(now.getDate());
}
function hasTravelDates(trip) {
  return isDate(trip.start) && isDate(trip.end) && trip.start<=trip.end;
}
function effectiveTripStatus(trip,today=localToday()) {
  return trip.status==='planning' && hasTravelDates(trip) && today>trip.end ? 'done' : trip.status;
}
function isActiveTravel(trip,today) {
  return hasTravelDates(trip) && effectiveTripStatus(trip,today)==='planning';
}
function tripCountdown(trip,today=localToday()) {
  if (!isActiveTravel(trip,today)) return '';
  const remaining=dateDifference(today,trip.start);
  const [label,description,style]=remaining>0 ? ['D-'+remaining,'출발까지 '+remaining+'일','']
    : remaining===0 ? ['D-Day','오늘 출발',' is-today'] : ['여행 중','여행 중',' is-underway'];
  return `<span class="trip-countdown${style}" title="${description}"><span aria-hidden="true">${label}</span><span class="visually-hidden">${description}</span></span>`;
}
function visitCalendar() {
  page='calendar';
  calendarMonth=localToday().slice(0,7);
  calendarDay='';
  modal=null;
  window.scrollTo(0,0);
}
function shiftCalendar(month,offset) {
  const [year,m] = month.split('-').map(Number);
  const shifted = year*12+m-1+offset;
  return String(Math.floor(shifted/12)).padStart(4,'0')+'-'+String(shifted%12+1).padStart(2,'0');
}
function monthDays(month) {
  const first=Date.parse(month+'-01');
  const offset=new Date(first).getUTCDay();
  const last=Date.parse(shiftCalendar(month,1)+'-01');
  const count=Math.ceil((offset+(last-first)/86400000)/7)*7;
  return Array.from({length:count},(_,i)=>new Date(first+(i-offset)*86400000).toISOString().slice(0,10));
}
function compareTripDates(a,b) {
  return a.start.localeCompare(b.start)||a.title.localeCompare(b.title,'ko');
}
function calendarTrips(month) {
  const first=month+'-01', after=shiftCalendar(month,1)+'-01';
  return state.trips
    .filter(t=>t.status!=='wishlist' && hasTravelDates(t) && t.start<after && t.end>=first)
    .sort(compareTripDates);
}
function calendarCell(date,month,trips,today) {
  const sameMonth=date.startsWith(month+'-');
  if (!sameMonth) return `<div class="calendar-day outside" aria-hidden="true"><span>${+date.slice(-2)}</span></div>`;
  const active=date===calendarDay;
  const list=trips.filter(t=>t.start<=date&&t.end>=date);
  return `<button type="button" class="calendar-day ${active?'is-selected':''} ${date===today?'is-today':''}" data-act="calendar-day" data-id="${date}" aria-pressed="${active}" ${date===today?'aria-current="date"':''} aria-label="${date}${list.length?', 여행 '+list.length+'개':''}">
    <span class="calendar-number">${+date.slice(-2)}</span>
    ${list.slice(0,2).map(t=>`<span class="calendar-trip ${effectiveTripStatus(t,today)==='done'?'calendar-done':''}" title="${E(t.title)}">${E(t.title)}</span>`).join('')}
    ${list.length>2?`<span class="calendar-more">+${list.length-2}</span>`:''}
  </button>`;
}
function calendarAgendaRow(trip,today) {
  return `<button type="button" class="calendar-agenda-trip" data-act="open" data-id="${E(trip.id)}">
    <span class="calendar-agenda-copy"><strong>${E(trip.title)}</strong><small>${W.date(trip.start)} — ${W.date(trip.end)}</small></span>
    <span class="calendar-agenda-action">${tripCountdown(trip,today)}<span aria-hidden="true">↗</span></span>
  </button>`;
}
function calendarAgenda(monthTrips,today) {
  const upcoming=state.trips.filter(trip=>isActiveTravel(trip,today)).sort(compareTripDates);
  const others=monthTrips.filter(trip=>!isActiveTravel(trip,today)
    && (!calendarDay || (trip.start<=calendarDay && trip.end>=calendarDay)));
  const contextLabel=calendarDay ? W.date(calendarDay)+' 여행' : '보고 있는 달의 다른 여행';
  return `<section class="panel calendar-agenda" aria-labelledby="calendar-agenda-title">
    <div class="space-between"><h2 class="heading" id="calendar-agenda-title">여행 일정</h2>
      ${calendarDay?`<button class="edit-text" data-act="calendar-clear">날짜 선택 해제</button>`:''}</div>
    ${upcoming.map(trip=>calendarAgendaRow(trip,today)).join('')}
    ${others.length?`<div class="calendar-agenda-history"><h3>${contextLabel}</h3>${others.map(trip=>calendarAgendaRow(trip,today)).join('')}</div>`:''}
    ${upcoming.length||others.length?'':'<p class="hint calendar-empty">표시할 여행 일정이 없어요.</p>'}
  </section>`;
}
function calendarPage() {
  const month=calendarMonth, [year,n]=month.split('-');
  const trips=calendarTrips(month), today=localToday();
  return `<div class="intro calendar-intro"><h1 class="h1">캘린더</h1><button class="btn ghost" data-act="calendar-today">이번 달</button></div>
    <section class="panel calendar-panel" aria-label="월간 여행 캘린더">
      <div class="calendar-header"><button class="btn ghost calendar-nav" data-act="calendar-prev" aria-label="이전 달">‹</button>
      <h2 class="heading" aria-live="polite">${+year}년 ${+n}월</h2><button class="btn ghost calendar-nav" data-act="calendar-next" aria-label="다음 달">›</button></div>
      <div class="calendar-grid">${[...'일월화수목금토'].map(d=>`<div class="calendar-weekday">${d}</div>`).join('')}${monthDays(month).map(date=>calendarCell(date,month,trips,today)).join('')}</div>
      <div class="calendar-legend"><span>계획 중 여행</span><span>다녀온 여행</span></div>
    </section>
    ${calendarAgenda(trips,today)}`;
}

function tripReview(trip) {
  return trip.review || {rating:0,text:'',restaurants:[]};
}
function validTripReview(review) {
  return isRecord(review) && Number.isInteger(review.rating) && review.rating>=0 && review.rating<=5
    && typeof review.text==='string' && review.text.length<=2500
    && validRows(review.restaurants,r=>typeof r.id==='string' && typeof r.name==='string'
      && typeof r.note==='string' && typeof r.link==='string' && typeof r.revisit==='boolean')
    && new Set(review.restaurants.map(r=>r.id)).size===review.restaurants.length;
}
function reviewPage(trip) {
  const review=tripReview(trip);
  const hasReview=review.rating || review.text;
  return `<div class="review-layout">
    <section class="panel review-panel" aria-labelledby="review-heading">
      <div class="space-between review-heading"><h2 class="heading" id="review-heading">여행 후기</h2>
        </div>
      ${review.rating?`<span class="review-rating" aria-label="만족도 5점 중 ${review.rating}점"><span aria-hidden="true">★</span> ${review.rating} / 5</span>`:''}
      ${review.text?`<p class="review-text">${E(review.text)}</p>`:''}
      ${hasReview?'':'<p class="hint review-empty">기억에 남는 순간이나 다음 여행에 참고할 점을 적어보세요.</p>'}
    <div class="list-actions" data-edit-only><button class="btn soft" data-act="edit-review">${hasReview?'후기 수정':'후기 남기기'}</button></div>
    </section>
    <section class="panel review-panel" aria-labelledby="restaurant-heading">
      <div class="space-between review-heading"><h2 class="heading" id="restaurant-heading">좋았던 맛집</h2>
        </div>
      ${review.restaurants.length?`<ul class="review-restaurants">${review.restaurants.map(r=>`
        <li><div class="space-between review-heading"><h3>${E(r.name)}</h3>
          <button class="edit-text" data-act="edit-food-note" data-id="${E(r.id)}" aria-label="${E(r.name)} 기록 수정">수정</button></div>
          ${r.note?`<p class="review-text">${E(r.note)}</p>`:''}
          <div class="review-restaurant-actions">
            <label><input type="checkbox" data-review-revisit="${E(r.id)}" ${r.revisit?'checked':''}> 다시 가고 싶어요</label>
            ${extLink(r.link,'지도 열기')}
          </div>
        </li>`).join('')}</ul>`:'<p class="hint review-empty">좋았던 식당과 추천 메뉴를 남겨두세요.</p>'}
    <div class="list-actions" data-edit-only><button class="btn soft" data-act="add-food-note">＋ 맛집 추가</button></div>
    </section>
  </div>`;
}
function reviewFields(data) {
  return `<div class="fgroup"><label for="review-rating">만족도 (선택)</label>
    <select id="review-rating" name="rating">${pairsOptions([['0','선택 안 함'],...['1','2','3','4','5'].map(n=>[n,n+'점'])],String(data.rating||0))}</select></div>
    <div class="fgroup review-wide"><label for="review-text">후기</label>
    <textarea id="review-text" name="text" rows="6" maxlength="2500" placeholder="가장 좋았던 순간, 다음에 바꾸고 싶은 점">${E(data.text)}</textarea></div>`;
}
function restaurantFields(trip,data) {
  const names=[...new Set([
    ...(trip.mobileData?.imported||[]).filter(x=>/식사|식당|점심|저녁|조식|브런치|카페/.test(x.title)).map(x=>x.title),
    ...trip.itinerary.filter(x=>x.category==='식비').map(x=>x.name),
    ...trip.places.filter(x=>['식당','카페','식비'].includes(x.category)).map(x=>x.name)
  ].filter(Boolean))];
  return `<div class="fgroup review-wide"><label for="review-food-name">가게 이름</label>
    <input id="review-food-name" name="name" list="review-food-options" value="${E(data.name)}" required maxlength="100" placeholder="직접 입력하거나 일정에서 선택">
    <datalist id="review-food-options">${names.map(name=>`<option value="${E(name)}"></option>`).join('')}</datalist></div>
    <div class="fgroup review-wide"><label for="review-food-link">지도 링크 (선택)</label>
    <input id="review-food-link" name="link" value="${E(data.link)}" maxlength="2048" placeholder="https://"></div>
    <div class="fgroup review-wide"><label for="review-food-note">추천 메뉴나 좋았던 점</label>
    <textarea id="review-food-note" name="note" rows="4" maxlength="1000" placeholder="다음에 다시 주문하고 싶은 메뉴">${E(data.note)}</textarea></div>
    <label class="review-wide review-revisit-field"><input type="checkbox" name="revisit" ${data.revisit?'checked':''}> 다시 가고 싶어요</label>`;
}
function storeTripReview(trip,review) {
  const previous=trip.review;
  trip.review=review;
  if (save()) return true;
  if (previous===undefined) delete trip.review;
  else trip.review=previous;
  return false;
}
function submitTripReview(form,trip,draft) {
  const fields=new FormData(form);
  const previous=tripReview(trip);
  let next;
  if(draft.kind==='review'){
    next={...previous,rating:Number(fields.get('rating')),text:fields.get('text').trim()};
  }else{
    const name=fields.get('name').trim(), link=fields.get('link').trim();
    if(!name) return '가게 이름을 입력해 주세요.';
    if(link&&!safeUrl(link)) return '지도 링크를 확인해 주세요.';
    const food={id:draft.id||newId('food-'),name,note:fields.get('note').trim(),link:safeUrl(link),revisit:fields.has('revisit')};
    const restaurants=draft.id ? previous.restaurants.map(r=>r.id===draft.id?food:r) : [...previous.restaurants,food];
    next={...previous,restaurants};
  }
  return storeTripReview(trip,next)?'':'브라우저에 저장하지 못했어요. 저장 공간을 확인해 주세요.';
}
function openTripReviewEditor(trip,kind,id) {
  if (!trip || effectiveTripStatus(trip,plannerLocalClock(trip).date)!=='done') return;
  const review=tripReview(trip);
  const data=kind==='review' ? review : id ? review.restaurants.find(r=>r.id===id) : {revisit:true};
  if (!data) return;
  modal={kind,id,data};
  render();
}
function deleteFoodNote(trip,id) {
  const review=tripReview(trip);
  if(!storeTripReview(trip,{...review,restaurants:review.restaurants.filter(r=>r.id!==id)})){
    document.getElementById('form-error').textContent='브라우저에 저장하지 못했어요.';
    return;
  }
  modal=null;
  render();
  toast('맛집 기록을 삭제했어요.');
}

function openCover(id) {
  const t = state.trips.find(x=>x.id===id);
  if (!t) return;
  modal={kind:'cover',id,photo:t.coverPhoto || '',position:coverPosition(t.coverPosition)};
  render();
}
function coverDialog() {
  const t=state.trips.find(x=>x.id===modal.id);
  return `<div class="modal-cover"><div class="modal cover-dialog" role="dialog" aria-modal="true" aria-labelledby="cover-title">
    <button class="close" type="button" data-act="close" aria-label="닫기">×</button>
    <h3 id="cover-title" tabindex="-1">커버 편집</h3><p>${E(t.title)}</p>
    <form id="cover-form">
      <div class="cover-preview tripcover ${E(t.cover)}">
        <img id="cover-preview-photo" class="trip-photo" alt="커버 이미지 미리보기" ${modal.photo?`src="${modal.photo}"`:'hidden'} style="object-position:center ${modal.position}">
        <span class="cover-gradient"></span><strong>${E(t.title)}</strong>
      </div>
      <div class="cover-fields"><label class="fgroup" for="cover-file">이미지 파일 <input id="cover-file" type="file" accept="image/jpeg,image/png,image/webp"></label>
        <label class="fgroup" for="cover-position">사진 위치 <select id="cover-position" ${modal.photo?'':'disabled'}>${pairsOptions(photoPositions,modal.position)}</select></label></div>
      <p id="cover-feedback" class="hint" role="status">JPG, PNG, WebP · 최대 20MB</p>
      <div class="modalactions"><button class="btn ghost cover-reset" type="button" data-act="reset-cover" ${modal.photo?'':'hidden'}>기본 커버로</button><button class="btn ghost" type="button" data-act="close">취소</button><button class="btn" type="submit">저장</button></div>
    </form></div></div>`;
}
function updateCoverPreview() {
  const preview=document.getElementById('cover-preview-photo');
  preview.hidden=!modal.photo;
  if (modal.photo) preview.src=modal.photo;
  else preview.removeAttribute('src');
  preview.style.objectPosition='center '+modal.position;
  document.getElementById('cover-position').disabled=!modal.photo;
  document.querySelector('.cover-reset').hidden=!modal.photo;
}
async function compressCover(file) {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>20*1024*1024) {
    throw new Error('20MB 이하의 JPG, PNG, WebP 파일을 선택해 주세요.');
  }
  const url=URL.createObjectURL(file);
  try {
    const img=new Image();
    img.src=url;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('이미지 크기를 확인할 수 없어요.');
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d',{alpha:false});
    let scale=Math.min(1,1200/Math.max(img.naturalWidth,img.naturalHeight));
    for (let pass=0;pass<5;pass++) {
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      ctx.fillStyle='#1b326c';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const encoded=canvas.toDataURL('image/jpeg',0.82);
      if (validCoverPhoto(encoded)) return encoded;
      scale*=0.78;
    }
    throw new Error('이미지 파일이 너무 커요. 더 작은 이미지를 선택해 주세요.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
async function chooseCoverFile(input) {
  const file=input.files?.[0], active=modal;
  if (!file || active?.kind!=='cover') return;
  const form=input.form, feedback=document.getElementById('cover-feedback');
  const submit=form.querySelector('[type="submit"]');
  const attempt=Symbol();
  active.attempt=attempt;
  submit.disabled=true;
  feedback.textContent='이미지를 불러오는 중이에요.';
  try {
    const photo=await compressCover(file);
    if (modal!==active || active.attempt!==attempt) return;
    active.photo=photo;
    updateCoverPreview();
    feedback.textContent='사진 위치를 선택하고 저장할 수 있어요.';
  } catch (error) {
    if (modal!==active || active.attempt!==attempt) return;
    feedback.textContent=error.message || '이미지를 열 수 없어요.';
  } finally {
    if (modal===active && active.attempt===attempt) submit.disabled=false;
    input.value='';
  }
}
function saveCover() {
  const t=state.trips.find(x=>x.id===modal.id);
  if (!t) return;
  const previous={photo:t.coverPhoto,position:t.coverPosition};
  t.coverPhoto=modal.photo;
  t.coverPosition=modal.position;
  if (!save()) {
    t.coverPhoto=previous.photo;
    t.coverPosition=previous.position;
    document.getElementById('cover-feedback').textContent='브라우저에 이미지를 저장하지 못했어요. 저장 공간을 확인해 주세요.';
    return;
  }
  modal=null;
  render();
  toast('커버를 저장했어요.');
}

const checklistTypes = {
  task: ['항공·숙박','출입국','이동·예약','안전·통신','출발 직전','기타'],
  pack: ['서류·결제','전자기기','의류·가방','세면·화장','건강·의약','기타']
};
const entryTypes = ['전자 입국 신고','비자·전자여행허가','세관 신고','입국 서류','기타'];
const entryStates = ['확인 전','준비 필요','완료','해당 없음'];
const entryImageLimit = 5;
const entryImageDataLimit = 460000;
const entryImageTypes = ['image/png','image/jpeg','image/webp'];

function validEntryImageSource(src) {
  return typeof src==='string' && src.length<=entryImageDataLimit
    && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(src);
}
function validEntryImages(images) {
  return Array.isArray(images) && images.length<=entryImageLimit
    && images.every(image=>isRecord(image) && typeof image.id==='string'
      && typeof image.name==='string' && image.name.length<=140 && validEntryImageSource(image.src))
    && new Set(images.map(image=>image.id)).size===images.length;
}
function entryImageMarkup(images,editable) {
  return images.map(image=>editable
    ? `<li><img src="${image.src}" alt="" loading="lazy"><span title="${E(image.name)}">${E(image.name)}</span><button class="edit-text" type="button" data-act="remove-entry-image" data-id="${E(image.id)}" aria-label="${E(image.name)} 삭제">삭제</button></li>`
    : `<li><button type="button" data-act="open-entry-image" data-id="${E(image.id)}" aria-label="${E(image.name)} 크게 보기"><img src="${image.src}" alt="" loading="lazy"><span>${E(image.name)}</span></button></li>`
  ).join('');
}
function entryAttachmentsField(item) {
  const images=item.images || [];
  return `<fieldset class="entry-attachments">
    <legend>이미지 첨부 <span>선택</span></legend>
    <p class="entry-attachment-hint" id="entry-image-hint">QR 코드, 입국 신고 확인서 등을 현재 브라우저에 보관할 수 있어요.</p>
    <ul class="entry-image-edit-list" id="entry-image-edit-list" ${images.length?'':'hidden'}>${entryImageMarkup(images,true)}</ul>
    <label class="entry-image-picker">
      <span aria-hidden="true">＋</span> 이미지 추가
      <input type="file" id="entry-image-input" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" multiple aria-label="이미지 추가" aria-describedby="entry-image-hint entry-image-count" ${images.length>=entryImageLimit?'disabled':''}>
    </label>
    <span class="entry-attachment-hint" id="entry-image-count">${images.length}/${entryImageLimit}장 · PNG, JPG, WebP · 파일당 15MB</span>
    <div id="entry-image-feedback" class="entry-attachment-feedback" role="status"></div>
  </fieldset>`;
}
function readEntryImage(file) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(new Error('파일을 읽을 수 없어요.'));
    reader.onabort=reader.onerror;
    reader.readAsDataURL(file);
  });
}
async function prepareEntryImage(file) {
  const typeByExtension={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'};
  const type=file.type || typeByExtension[/\.[a-z]+$/i.exec(file.name)?.[0].toLowerCase()];
  if (!entryImageTypes.includes(type)) throw new Error('PNG, JPG, WebP 이미지를 선택해 주세요.');
  if (!file.size || file.size>15*1024*1024) throw new Error('15MB 이하의 이미지를 선택해 주세요.');
  const url=URL.createObjectURL(file);
  try {
    const img=new Image();
    img.src=url;
    try { await img.decode(); }
    catch { throw new Error('손상되었거나 읽을 수 없는 이미지예요.'); }
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('이미지 크기를 확인할 수 없어요.');
    if (file.size<=330000) {
      const src=(await readEntryImage(file)).replace(/^data:[^,]+,/, `data:${type};base64,`);
      if (validEntryImageSource(src)) return src;
    }
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d',{alpha:false});
    if (!ctx) throw new Error('이 브라우저에서 이미지를 저장할 수 없어요.');
    const limit=Math.max(img.naturalWidth,img.naturalHeight);
    for (const edge of [1800,1400,1050]) {
      const scale=Math.min(1,edge/limit);
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const encoded=type==='image/png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg',0.9);
      if (validEntryImageSource(encoded)) return encoded;
    }
    const smallerPhoto=canvas.toDataURL('image/jpeg',0.86);
    if (validEntryImageSource(smallerPhoto)) return smallerPhoto;
    throw new Error('저장할 수 있는 크기로 줄이지 못했어요. 이미지에서 필요한 부분만 잘라 다시 추가해 주세요.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
function refreshEntryAttachments(message='') {
  const images=modal.data.images || [];
  const list=document.getElementById('entry-image-edit-list');
  list.innerHTML=entryImageMarkup(images,true);
  list.hidden=!images.length;
  const input=document.getElementById('entry-image-input');
  input.disabled=modal.loadingImages || images.length>=entryImageLimit;
  input.form.querySelector('[type="submit"]').disabled=!!modal.loadingImages;
  input.closest('.entry-image-picker').classList.toggle('is-disabled',input.disabled);
  document.getElementById('entry-image-count').textContent=`${images.length}/${entryImageLimit}장 · PNG, JPG, WebP · 파일당 15MB`;
  document.getElementById('entry-image-feedback').textContent=message;
}
async function addEntryImages(input) {
  const active=modal;
  if (active?.kind!=='entry' || active.loadingImages || !input.files.length) return;
  const files=Array.from(input.files);
  input.value='';
  const images=active.data.images ||= [];
  active.loadingImages=true;
  refreshEntryAttachments('이미지를 불러오는 중이에요.');
  const errors=new Set();
  try {
    for (const file of files) {
      if (images.length>=entryImageLimit) {
        errors.add(`최대 ${entryImageLimit}장까지 첨부할 수 있어요.`);
        break;
      }
      try {
        const src=await prepareEntryImage(file);
        if (modal!==active) return;
        images.push({id:newId('entry-image-'),name:(file.name||'첨부 이미지').slice(0,140),src});
      } catch (error) {
        if (modal!==active) return;
        errors.add(error.message || '이미지를 추가할 수 없어요.');
      }
    }
  } finally {
    active.loadingImages=false;
    if (modal===active) refreshEntryAttachments([...errors].join(' '));
  }
}
function removeEntryImage(id) {
  const images=modal?.kind==='entry' && modal.data.images;
  if (!images || modal.loadingImages) return;
  const index=images.findIndex(image=>image.id===id);
  if (index<0) return;
  images.splice(index,1);
  refreshEntryAttachments('이미지를 첨부 목록에서 뺐어요.');
  if (images.length<entryImageLimit) document.getElementById('entry-image-input').focus({preventScroll:true});
}
function findEntryImage(id) {
  for (const item of trip()?.entryPrep || []) {
    const index=item.images?.findIndex(image=>image.id===id) ?? -1;
    if (index>=0) return {item,index};
  }
  return null;
}
function entryImageDialog() {
  const {item,index}=findEntryImage(modal.id);
  const image=item.images[index];
  const nav=(offset,label)=>item.images[index+offset]
    ? `<button class="btn ghost" type="button" data-act="open-entry-image" data-id="${E(item.images[index+offset].id)}">${label}</button>` : '';
  return `<div class="modal-cover"><div class="modal entry-image-viewer" role="dialog" aria-modal="true" aria-labelledby="entry-image-title">
    <button class="close" type="button" data-act="close" aria-label="닫기">×</button>
    <h3 id="entry-image-title">${E(item.name)}</h3>
    <div class="entry-image-stage"><img src="${image.src}" alt="${E(image.name)}"></div>
    <div class="entry-image-viewer-footer"><span title="${E(image.name)}">${index+1}/${item.images.length} · ${E(image.name)}</span><div>${nav(-1,'이전')}${nav(1,'다음')}</div></div>
  </div></div>`;
}
function entryBackup(includeImages,data=state) {
  const backup={...data,entryImagesIncluded:includeImages};
  if (!includeImages) {
    backup.trips=data.trips.map(t=>({...t,entryPrep:prepItems(t).map(({images,...item})=>item)}));
  }
  return backup;
}
function downloadTravelBackup(data,name='my-trips-backup.json') {
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;link.download=name;
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function preserveEntryImages(backup) {
  if (backup.entryImagesIncluded!==true) {
    for (const t of backup.trips) {
      const current=state.trips.find(trip=>trip.id===t.id);
      const imagesById=new Map((current?.entryPrep || []).map(item=>[item.id,item.images]));
      for (const item of t.entryPrep || []) {
        const images=imagesById.get(item.id);
        if (item.images===undefined && images) item.images=images;
      }
    }
  }
  delete backup.entryImagesIncluded;
}

const mobileKeys = {
  imported: 'fukuoka-import-v7',
  alternatives: 'fukuoka-alternative-picks-v7',
  reservations: 'fukuoka-event-reservations-v1',
  todos: 'fukuoka-trip-unified-todos-v1',
  packing: 'fukuoka-packing-v1'
};
const isRecord = value => !!value && typeof value === 'object' && !Array.isArray(value);
const newId = prefix => prefix + (globalThis.crypto?.randomUUID?.() || Date.now()+'-'+Math.random().toString(36).slice(2));
const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
function readStore(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function validRows(rows, test) {
  return Array.isArray(rows) && rows.every(row => isRecord(row) && test(row));
}
function validMobile(key, value) {
  if (key === 'imported') return validRows(value, x => ['day','time','title','place'].every(k => typeof x[k] === 'string'));
  if (key === 'todos') return validRows(value, x => ['id','text','category'].every(k => typeof x[k] === 'string'));
  if (!isRecord(value)) return false;
  if (key === 'alternatives') return Object.entries(value).every(([k,v]) => /^\d+$/.test(k) && Number.isInteger(v) && v >= 0);
  if (key === 'reservations') return Object.entries(value).every(([k,v]) => k.startsWith('item-') && isRecord(v));
  if (key === 'packing') return isRecord(value.checks) && Array.isArray(value.custom) && Array.isArray(value.deleted)
    && isRecord(value.extras) && Object.values(value.extras).every(x => Array.isArray(x));
  return false;
}
function validTrip(t) {
  if (!isRecord(t) || !['id','title','country','cities'].every(k => typeof t[k] === 'string')) return false;
  if (typeof t.people !== 'number' || !Number.isFinite(t.people)) return false;
  if (!(t.status==='wishlist' && !t.start && !t.end) && (!isDate(t.start) || !isDate(t.end) || t.start > t.end)) return false;
  if (t.coverPhoto && !validCoverPhoto(t.coverPhoto)) return false;
  if (t.wishNote!==undefined && typeof t.wishNote!=='string') return false;
  if (t.review!==undefined && !validTripReview(t.review)) return false;
  const byId = x => typeof x.id === 'string';
  for (const key of ['flights','hotels','itinerary','places','extras','scenarios','tasks','packing','entryPrep']) {
    if (t[key] !== undefined && !validRows(t[key], byId)) return false;
  }
  if(t.flightGroups!==undefined&&!validRows(t.flightGroups,x=>byId(x)&&typeof x.name==='string'&&Number.isInteger(x.people)&&x.people>0)) return false;
  if(t.staySegments!==undefined&&!validRows(t.staySegments,x=>byId(x)&&typeof x.name==='string'&&typeof x.checkin==='string'&&typeof x.checkout==='string')) return false;
  const numericFields = {flights:['people','total','actualTotal','outDuration','backDuration'], hotels:['stars','area','rooms','total','actualTotal','distanceMeters','walkingMinutes'], itinerary:['people','per','actualTotal'], extras:['total','actualTotal'], scenarios:['total','people']};
  for (const [key, fields] of Object.entries(numericFields)) {
    if (t[key]?.some(row => fields.some(k => row[k] !== undefined && (typeof row[k] !== 'number' || !Number.isFinite(row[k]))))) return false;
  }
  if (t.itinerary?.some(x => !isDate(x.date) || !['start','end','name','place'].every(k=>typeof x[k]==='string'))) return false;
  if (t.entryPrep?.some(x => !['name','country','entryType','status','due','link','memo'].every(k=>typeof x[k]==='string')
    || !validRows(x.personStates,p=>typeof p.name==='string' && entryStates.includes(p.status) && typeof p.enabled==='boolean')
    || (x.images!==undefined && !validEntryImages(x.images)))) return false;
  if (t.places?.some(x => typeof x.name !== 'string')) return false;
  if (t.checks !== undefined && !validRows(t.checks, x => typeof x.text === 'string')) return false;
  if(t.scheduleDays!==undefined&&(!isRecord(t.scheduleDays)
    ||Object.entries(t.scheduleDays).some(([date,time])=>!isDate(date)||itineraryMinute(time)===null))) return false;
  if(t.prepLinks!==undefined&&!validRows(t.prepLinks,x=>typeof x.label==='string'&&typeof x.url==='string')) return false;
  if (t.mobileData !== undefined && (!isRecord(t.mobileData)
    || Object.entries(t.mobileData).some(([k,v]) => !Object.hasOwn(mobileKeys,k) || !validMobile(k,v)))) return false;
  return true;
}
function normalizeState(data) {
  if (!isRecord(data) || (data.version !== undefined && data.version !== 6)
    || !Array.isArray(data.trips) || !data.trips.every(validTrip)
    || new Set(data.trips.map(t => t.id)).size !== data.trips.length) return null;
  const previous = isRecord(data.settings) ? data.settings : {};
  data.settings = {
    dateStyle: ['short','iso'].includes(previous.dateStyle) ? previous.dateStyle : prefDefaults.dateStyle,
    timeStyle: ['12','24'].includes(previous.timeStyle) ? previous.timeStyle : prefDefaults.timeStyle
  };
  for (const t of data.trips) {
    if (!Object.hasOwn(travelStatusLabel,t.status)) t.status='planning';
    const route=t.planOptions?.route ?? previous.route;
    const cost=t.planOptions?.cost ?? previous.cost;
    t.planOptions={
      route:routeOptions.some(([value])=>value===route)?route:'walking',
      cost:costOptions.some(([value])=>value===cost)?cost:'person'
    };
  }
  data.version = 6;
  return data;
}
function loadV6() {
  const currentData = normalizeState(readStore(V6_STORE));
  if (currentData) return currentData;
  const old = normalizeState(readStore(STORE)) || normalizeState(structuredClone(seed));
  const f = old.trips.find(t => t.id === 'fukuoka');
  if (f) {
    f.mobileData = {};
    for (const [key, oldKey] of Object.entries(mobileKeys)) {
      const value = readStore(oldKey);
      if (validMobile(key,value)) f.mobileData[key] = value;
    }
  }
  return old;
}
function localTravelText() {
  try { return localStorage.getItem(V6_STORE); }
  catch { return null; }
}
function plannerRememberedDay(t) {
  try {
    const date=localStorage.getItem('danyeo-last-day:'+t.id);
    return isDate(date)&&date>=t.start&&date<=t.end?date:'';
  } catch { return ''; }
}
function rememberPlannerDay(t,date) {
  try { if(plannerRememberedDay(t)!==date) localStorage.setItem('danyeo-last-day:'+t.id,date); }
  catch { /* The schedule stays usable when preferences cannot be saved. */ }
}
function withTravelWrite(work) {
  if(cloudReadOnly) return;
  const locks=window.navigator?.locks;
  if(!locks?.request) return work();
  let started=false;
  return locks.request(V6_STORE,()=>{
    started=true;
    return work();
  }).catch(error=>{
    if(!started&&error.name==='SecurityError') return work();
    console.error(error);
    toast('변경 내용을 저장하지 못했어요. 다시 시도해 주세요.','error');
  });
}
function mergeBrowserTravel(next,latestText) {
  const latest=normalizeState(JSON.parse(latestText));
  if(!latest||!window.DanyeoMerge||!localTravelBase) throw new Error('저장된 여행을 확인할 수 없어요. 새로고침한 뒤 다시 시도해 주세요.');
  latest.trips.forEach(initTrip);
  const {merge}=window.DanyeoMerge;
  const comparison=merge(localTravelBase,next,latest);
  if(!comparison.conflicts.length) return comparison.data;
  const labels=comparison.conflicts.slice(0,4).map(entry=>'• '+entry.topic);
  if(comparison.conflicts.length>labels.length) labels.push('외 '+(comparison.conflicts.length-labels.length)+'개');
  if(!confirm('다른 탭에서도 같은 항목을 바꿨어요.\n'+labels.join('\n')+'\n\n겹치는 항목에 이 탭의 변경을 저장할까요?')){
    throw new Error('겹치는 변경을 저장하지 않았어요. 내용을 확인하고 다시 저장할 수 있어요.');
  }
  const choices=Object.fromEntries(comparison.conflicts.map(entry=>[entry.id,'local']));
  return merge(localTravelBase,next,latest,choices).data;
}
function applyMergedTravel(target,data) {
  const currentById=new Map(target.trips.map(t=>[t.id,t]));
  const trips=data.trips.map(travel=>{
    const current=currentById.get(travel.id);
    if(!current) return travel;
    for(const key of Object.keys(current)) if(!Object.hasOwn(travel,key)) delete current[key];
    return Object.assign(current,travel);
  });
  Object.assign(target,data,{trips});
}
function storeV6(next = state) {
  if(cloudReadOnly) {
    saveIssue='공개 여행은 관리자만 수정할 수 있어요.';
    return false;
  }
  const savedAt = new Date().toISOString();
  let draftText;
  saveIssue='';failedTravelDraft=null;
  try {
    const serialized=JSON.stringify({...next,savedAt});
    draftText=serialized;
    const cloud=window.DanyeoCloud;
    if(!cloud?.save(serialized)){
      const latestText=localStorage.getItem(V6_STORE);
      let merged,writeText=serialized;
      try {
        if(latestText!==localStoredText){
          if(next!==state||!latestText) throw new Error('다른 탭에서 저장 데이터가 바뀌었어요. 확인한 뒤 다시 시도해 주세요.');
          merged=mergeBrowserTravel(next,latestText);
          const hidesSchedule=merged.trips.some(t=>{
            if(t.status==='wishlist') return false;
            const existing=new Set(outsideItinerary(localTravelBase.trips.find(travel=>travel.id===t.id)).map(item=>item.id));
            return outsideItinerary(t).some(item=>!existing.has(item.id));
          });
          if(hidesSchedule) throw new Error('다른 탭에서 바뀐 여행 기간과 일정이 겹쳐요. 백업을 내려받고 날짜를 확인해 주세요.');
          writeText=JSON.stringify({...merged,savedAt});
        }
      }catch(error){
        saveIssue=error.message;
        failedTravelDraft=serialized;
        return false;
      }
      draftText=writeText;
      localStorage.setItem(V6_STORE,writeText);
      if(merged) applyMergedTravel(next,merged);
      localStoredText=writeText;
      localTravelBase=JSON.parse(writeText);
    }
    next.savedAt = savedAt;
    storageFailed = false;
    if(!cloud?.status().ready) document.querySelectorAll('[data-sync-badge]').forEach(updateSyncBadge);
    return true;
  } catch {
    storageFailed = true;
    saveIssue='이 브라우저에 저장하지 못했어요. 다시 시도해 주세요.';
    failedTravelDraft=draftText;
    document.querySelectorAll('[data-sync-badge]').forEach(updateSyncBadge);
    return false;
  }
}
function showTravelSaveError(feedback) {
  feedback.textContent=saveIssue||'변경 내용을 저장하지 못했어요. 다시 시도해 주세요.';
  if(!failedTravelDraft) return;
  const draft=failedTravelDraft;
  const button=document.createElement('button');
  button.type='button';
  button.className='btn tiny ghost draft-backup';
  button.textContent='입력 내용 백업';
  button.addEventListener('click',()=>downloadTravelBackup(entryBackup(true,JSON.parse(draft)),'my-trips-unsaved-backup.json'));
  feedback.append(' ',button);
}
function formatDate(date,style=state.settings.dateStyle,fullYear=false) {
  if(!isDate(date)) return '—';
  if(style==='iso') return date.replaceAll('-','.');
  const d=new Date(date+'T12:00:00Z');
  const month=d.getUTCMonth()+1,day=d.getUTCDate();
  const dayLabel=['일','월','화','수','목','금','토'][d.getUTCDay()];
  return fullYear?`${d.getUTCFullYear()}.${month}.${day}(${dayLabel})`:`${month}/${day}(${dayLabel})`;
}
function dateRange(start,end,style=state.settings.dateStyle) {
  if(!isDate(start)||!isDate(end)) return '날짜 미정';
  const years=start.slice(0,4)!==end.slice(0,4);
  const first=formatDate(start,style,years);
  return start===end?first:first+' – '+formatDate(end,style,years);
}
function showTime(time) {
  if (!/^\d{2}:\d{2}$/.test(time || '')) return '—';
  if (state.settings.timeStyle === '24') return time;
  const [hour, min] = time.split(':');
  return (+hour < 12 ? '오전 ' : '오후 ')+(+hour % 12 || 12)+':'+min;
}
const numberFormatter=new Intl.NumberFormat('ko-KR');
function formatNumber(amount) {
  const value=Number(amount);
  return numberFormatter.format(Number.isFinite(value)?Math.round(value):0);
}
function formatAmount(amount) {
  return formatNumber(amount)+'원';
}
function activeItineraryCount(t) {
  return t.itinerary.length;
}
function prepItems(t) {
  return t.entryPrep ?? [];
}
function travelerLabels(t) {
  return Array.from({length:Math.max(0,Math.min(100,Number(t.people)||0))},(_,i) => '여행자 '+(i+1));
}
function entryStatus(item) {
  if (!item.personStates?.length) return item.status;
  const states = item.personStates.map(x => x.status);
  if (states.every(x => x === '해당 없음')) return '해당 없음';
  if (states.every(x => ['완료','해당 없음'].includes(x))) return '완료';
  return states.some(x => x === '준비 필요' || x === '완료') ? '준비 필요' : '확인 전';
}
function options(values, value) {
  return values.map(item => `<option ${item===value?'selected':''}>${E(item)}</option>`).join('');
}
function entryForm(t,item) {
  const personStates = Array.isArray(item.personStates) ? item.personStates : [];
  return `<div class="fgroup"><label for="entry-name">항목 이름</label><input id="entry-name" name="name" required maxlength="90" value="${E(item.name)}" placeholder="예: 전자 입국 신고 확인"></div>
  <div class="fgroup"><label for="entry-country">국가 또는 경유지</label><input id="entry-country" name="country" required maxlength="60" value="${E(item.country ?? t.country)}"></div>
  <div class="fgroup"><label for="entry-type">유형</label><select id="entry-type" name="entryType">${options(entryTypes,item.entryType)}</select></div>
  <div class="fgroup"><label for="entry-due">마감일</label><input id="entry-due" type="date" name="due" value="${E(item.due)}"></div>
  <div class="fgroup"><label for="entry-scope">대상</label><select id="entry-scope" name="scope"><option value="all">전원</option><option value="individual" ${personStates.length?'selected':''}>여행자별</option></select></div>
  <div class="fgroup" id="entry-all" ${personStates.length?'hidden':''}><label for="entry-status">진행 상태</label><select name="status" id="entry-status">${options(entryStates,item.status)}</select></div>
  <fieldset class="prep-people" id="entry-people" ${personStates.length?'':'hidden'}><legend>대상 여행자와 진행 상태</legend>
    ${(personStates.length > travelerLabels(t).length ? personStates.map((_,i)=>'여행자 '+(i+1)) : travelerLabels(t)).map((label,i)=>{
      const existing=personStates[i];
      return `<div class="prep-person"><label><input type="checkbox" name="personEnabled" value="${i}" ${existing?.enabled?'checked':''}> ${label}</label><input name="personName" maxlength="40" aria-label="${label} 이름" placeholder="${label}" value="${E(existing?.name)}"><select aria-label="${label} 진행 상태" name="personStatus">${options(entryStates,existing?.status)}</select></div>`;
    }).join('')}
  </fieldset>
  <div class="fgroup"><label for="entry-link">공식 사이트 링크</label><input id="entry-link" name="link" type="url" value="${E(item.link)}" placeholder="https://"></div>
  <div class="fgroup"><label for="entry-memo">메모</label><textarea id="entry-memo" name="memo" maxlength="800" placeholder="확인한 조건이나 준비할 서류">${E(item.memo)}</textarea></div>
  ${entryAttachmentsField(item)}`;
}
function prepPage(t) {
  const tabs = [['entry','입국 준비'],['tasks','할 일'],['packing','준비물']];
  const controls = tabs.map(([id,label]) => `<button class="subtab ${prepView===id?'active':''}" data-act="prep-view" data-id="${id}" aria-pressed="${prepView===id}"><span class="tab-selection" aria-hidden="true"></span><span>${label}</span></button>`).join('');
  let body;
  if (prepView === 'entry') {
    const list = prepItems(t);
    body = `<div class="info-row"><div><h3 class="heading">입국 준비</h3><p class="hint">공식 안내를 확인한 뒤 여행에 필요한 항목을 등록하세요.</p></div></div>
      ${list.length? `<div class="prep-list">${list.map(entryCard).join('')}</div>` : '<div class="empty">아직 등록한 입국 준비 항목이 없어요.</div>'}`;
  } else {
    const isTask = prepView === 'tasks';
    const kind = isTask ? 'task' : 'pack', label = isTask ? '할 일' : '준비물', rows = isTask ? t.tasks : t.packing;
    body = `<div class="info-row"><div><h3 class="heading">${label}</h3><p class="hint">${rows.filter(x=>x.done).length} / ${rows.length} 완료</p></div></div>
      <div class="panel prep-checklist">${rows.map(x=>`<div class="prep-check"><label><input type="checkbox" data-${kind}="${E(x.id)}" ${x.done?'checked':''}> <span><b>${E(x.text)}</b><small>${E([x.category,x.due&&W.date(x.due),x.memo].filter(Boolean).join(' · '))}</small></span></label><button class="edit-text" data-act="edit-${kind}" data-id="${E(x.id)}">수정</button></div>`).join('') || '<div class="empty">아직 등록한 항목이 없어요.</div>'}</div>
    `;
  }
  const links=(t.prepLinks||[]).map(link=>extLink(link.url,link.label,'btn tiny ghost')).filter(Boolean);
  return `<h2 class="heading">여행 준비</h2><div class="subtabs prep-tabs">${controls}</div>${body}
    ${links.length&&prepView==='entry'?`<div class="planner-actions prep-reference-links">${links.join('')}</div>`:''}`;
}
function entryCard(item) {
  const status = entryStatus({...item,personStates:item.personStates?.filter(x => x.enabled)});
  const people = item.personStates?.filter(x => x.enabled) || [];
  return `<article class="panel prep-card"><div class="space-between"><span class="tag blue">${E(item.country)} · ${E(item.entryType)}</span><span class="tag">${E(status || '확인 전')}</span></div>
    <h4>${E(item.name)}</h4><p>${people.length ? people.map((x,i)=>E((x.name||'여행자 '+(i+1))+' · '+x.status)).join(' / ') : '전원'}${item.due?' · 마감 '+W.date(item.due):''}</p>
    ${item.memo?`<p class="note-detail">${E(item.memo)}</p>`:''}
    ${item.images?.length?`<ul class="entry-image-card-list" aria-label="첨부 이미지">${entryImageMarkup(item.images,false)}</ul>`:''}
    <div class="space-between"><div>${extLink(item.link,'공식 사이트 열기')}</div><button class="edit-text" data-act="edit-entry" data-id="${E(item.id)}">수정</button></div></article>`;
}
function saveEntry(form,t,id,images) {
  const data = new FormData(form);
  const name = data.get('name').trim(), country = data.get('country').trim(), link = data.get('link').trim();
  if (!name || !country || (link && !safeUrl(link))) return '항목 이름과 국가, 공식 사이트 주소를 확인해 주세요.';
  const enabled = data.getAll('personEnabled');
  const statuses = data.getAll('personStatus');
  const people = data.getAll('personName');
  if (data.get('scope') === 'individual' && !enabled.length) return '대상 여행자를 한 명 이상 선택해 주세요.';
  const personStates = data.get('scope') === 'individual' ? people.map((name,i)=>({
    enabled:enabled.includes(String(i)),name:name.trim() || '여행자 '+(i+1),status:statuses[i]
  })) : [];
  const item = {id:id||newId('entry-'),name,country,entryType:data.get('entryType'),status:data.get('status'),
    due:data.get('due'),link,memo:data.get('memo').trim(),personStates};
  const attachments=images ?? prepItems(t).find(x=>x.id===id)?.images;
  if (attachments?.length) item.images=[...attachments];
  t.entryPrep=id ? prepItems(t).map(x=>x.id===id?item:x) : [...prepItems(t),item];
  return '';
}
const splashPreferenceKey = 'danyeo-splash-enabled';
function splashEnabled() {
  try { return localStorage.getItem(splashPreferenceKey) !== '0'; }
  catch { return true; }
}
function toggleSplashPreference(button) {
  const enabled = !splashEnabled();
  try { localStorage.setItem(splashPreferenceKey, enabled ? '1' : '0'); }
  catch {
    toast('시작 애니메이션 설정을 저장하지 못했어요.','error');
    return;
  }
  button.setAttribute('aria-pressed', String(enabled));
  button.classList.toggle('soft', enabled);
  button.classList.toggle('ghost', !enabled);
  button.textContent = enabled ? '켜짐' : '꺼짐';
}
function companionSettings(){
  return `<section class="panel"><h2 class="heading">동행자 공개 범위</h2>
    <p class="hint">여행 이름과 날짜, 일정, 장소, 항공·숙소 정보를 공유해요. 입국 QR, 개인 메모, 예약 링크는 관리자만 볼 수 있어요.</p>
    ${state.trips.map(t=>`<label class="settings-field"><span>${E(t.title)} · 경비 공유</span><input type="checkbox" data-companion-budget="${E(t.id)}" ${t.companionBudget===true?'checked':''}></label>`).join('')}
    <button class="btn soft" data-act="companion-preview">동행자 화면 미리보기</button></section>`;
}
function openCompanionPreview(){
  const dialog=helperDialog('companion-preview-dialog','동행자 화면 미리보기','<div class="info-row"><h2>동행자 화면 미리보기</h2><button type="button" aria-label="닫기" class="btn ghost">닫기</button></div>');
  const frame=document.createElement('iframe');
  frame.title='동행자에게 보이는 여행';
  const url=new URL(location.href);
  url.hash='';url.search='?companion-preview=1';
  frame.onload=()=>frame.contentWindow.postMessage({type:'danyeo-companion-preview',data:companionData(state)},location.protocol==='file:'?'*':location.origin);
  frame.src=url.href;dialog.append(frame);
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.onclose=()=>{dialog.remove();document.querySelector('[data-act="companion-preview"]')?.focus();};
}
function settingsPage() {
  const {dateStyle,timeStyle} = state.settings;
  const startAnimation = splashEnabled();
  const field = (key,label,choices,value) => `<label class="settings-field"><span>${label}</span><select name="${key}">${choices.map(([id,name])=>`<option value="${id}" ${id===value?'selected':''}>${name}</option>`).join('')}</select></label>`;
  if(companionPreview) return '<h1 class="h1">동행자 화면 미리보기</h1>';
  return `<div class="intro"><div><h1 class="h1">설정</h1></div></div>${window.DanyeoCloud?.settings()||''}${cloudReadOnly?'':companionSettings()}<form id="settings-form" class="settings-stack">
    <section class="panel"><h2 class="heading">화면 표시</h2>
      ${field('dateStyle','날짜 형식',[['short','12/30(수)'],['iso','2026.12.30']],dateStyle)}
      ${field('timeStyle','시간 형식',[['24','14:30'],['12','오후 2:30']],timeStyle)}
      <div class="settings-field">
        <div><span id="splash-setting-label">시작 애니메이션</span><p class="hint" id="splash-setting-hint">이 브라우저에서 사이트를 열 때 표시해요.</p></div>
        <button type="button" class="btn ${startAnimation?'soft':'ghost'}" data-act="toggle-splash" aria-pressed="${startAnimation}" aria-labelledby="splash-setting-label" aria-describedby="splash-setting-hint">${startAnimation?'켜짐':'꺼짐'}</button>
      </div>
      <button class="btn" type="submit">저장</button><p id="settings-save-error" class="form-error" role="alert"></p></section>
    <section class="panel"><h2 class="heading">저장 정보</h2><p>${storageFailed?'브라우저 저장을 사용할 수 없어요. 변경 내용을 백업으로 내려받을 수 있어요.':window.DanyeoCloud?.status().ready?'이 계정의 여행을 클라우드와 동기화해요.':'변경 사항은 현재 브라우저에 저장돼요.'}</p><p class="muted">마지막 저장 ${state.savedAt && Number.isFinite(Date.parse(state.savedAt)) ? E(new Date(state.savedAt).toLocaleString('ko-KR')) : '기록 없음'}</p></section>
    <section class="panel"><h2 class="heading">데이터 관리</h2><p class="hint">여행, 일정, 예약 메모, 준비물과 설정을 백업하거나 복원해요.</p><label class="entry-backup-choice"><input type="checkbox" id="entry-backup-images"> 입국 준비 이미지도 백업에 포함</label><div class="flexgap"><button class="btn ghost" type="button" data-act="export">백업 내보내기</button><button class="btn ghost" type="button" data-act="restore">백업에서 복원</button></div><input id="backup-file" type="file" accept=".json,application/json" hidden><p class="hint" id="backup-feedback" role="status"></p></section></form>`;
}
async function restoreBackup(file) {
  if (!file) return;
  const notice = document.getElementById('backup-feedback');
  try {
    const backup = normalizeState(JSON.parse(await file.text()));
    if (!backup) throw new Error('지원하는 여행 백업 파일이 아니에요.');
    backup.trips.forEach(initTrip);
    await withTravelWrite(()=>{
      if (!notice?.isConnected || !confirm(`여행 ${backup.trips.length}개의 데이터로 현재 데이터를 교체할까요?`)) return;
      preserveEntryImages(backup);
      if (!storeV6(backup)) {
        notice.textContent=saveIssue||'브라우저에 저장할 수 없어요.';
        return;
      }
      state = backup;
      selectedPlannerPlaces.clear();
      placePickupDate='';
      resetBudgetDetails();
      current = state.trips[0]?.id || '';
      modal = null;
      render();
      toast('백업을 복원했어요.');
    });
  } catch (error) {
    if (notice?.isConnected) notice.textContent = error instanceof SyntaxError?'읽을 수 없는 JSON 파일이에요.':error.message;
  }
}
function outsideItinerary(t,start=t?.start,end=t?.end) {
  return (t?.itinerary||[]).filter(item=>item.date<start||item.date>end);
}
function validateForm(t,kind,obj) {
  if (['trip','itinerary','place','extra'].includes(kind) && !(obj.name||obj.title||'').trim()) return ({trip:'여행',itinerary:'일정',place:'장소',extra:'항목'}[kind])+' 이름을 입력해 주세요.';
  if (['task','pack'].includes(kind) && !obj.text.trim()) return '내용을 입력해 주세요.';
  if (kind==='extra' && !Number.isSafeInteger(obj.total)) return '전체 금액을 원 단위 숫자로 입력해 주세요.';
  if ('people' in obj && (!Number.isInteger(obj.people) || obj.people < 1 || obj.people > 100)) return '인원은 1명부터 100명까지 입력해 주세요.';
  if (['total','per'].some(k => k in obj && (!Number.isFinite(obj[k]) || obj[k]<0))) return '금액은 0 이상으로 입력해 주세요.';
  if (kind==='itinerary' && 'per' in obj && !Number.isSafeInteger(obj.per)) return '1인 비용을 원 단위 숫자로 입력해 주세요.';
  if (kind === 'itinerary' && (obj.date < t.start || obj.date > t.end)) return '여행 기간 안에서 일정 날짜를 선택해 주세요.';
  if (kind === 'trip' && obj.status!=='wishlist') {
    if (!isDate(obj.start) || !isDate(obj.end)) return '출발일과 종료일을 입력해 주세요.';
    if (obj.start>obj.end) return '종료일은 출발일과 같거나 이후여야 해요.';
    if (dateDifference(obj.start,obj.end)>44) return '여행 기간은 최대 45일까지 등록할 수 있어요.';
    if (t&&(obj.start!==t.start||obj.end!==t.end||t.status==='wishlist')) {
      const hidden=outsideItinerary(t,obj.start,obj.end);
      const alreadyHidden=outsideItinerary(t);
      if(hidden.some(item=>!alreadyHidden.includes(item)) || t.status==='wishlist'&&hidden.length){
        const days=[...new Set(hidden.map(item=>item.date))].sort();
        const span=days.length===1?W.date(days[0]):dateRange(days[0],days.at(-1));
        return `${span}의 일정 ${hidden.length}개가 여행 기간을 벗어나요. 먼저 일정을 옮기거나 기간을 다시 선택해 주세요.`;
      }
    }
  }
  return '';
}
function dateDifference(start,end) {
  return Math.round((Date.parse(end)-Date.parse(start))/86400000);
}
function settingsAction() {
  page = 'settings';
  modal = null;
  window.scrollTo(0,0);
}
const seed={trips:[]};
let storageFailed=false;
let saveIssue='',failedTravelDraft=null;
const companionPreview=new URLSearchParams(location.search).has('companion-preview');
let cloudReadOnly=companionPreview||!!window.DANYEO_FIREBASE_CONFIG?.projectId;
let localStoredText=localTravelText(),localTravelBase;
let state=cloudReadOnly?{version:6,trips:[],settings:{...prefDefaults}}:loadV6();
let page='home',current=state.trips[0]?.id||'',tab='summary',day='',scheduleView='board',plannerEditing=false,
  statusFilter='planning',modal=null,placeQuery='',tableDayFilter='all',prepView='entry';
let initialSnapshotLoaded=false;
let placeSort='saved';
let calendarMonth=localToday().slice(0,7),calendarDay='';

// Travel prep master data; edited per-trip copies are persisted in localStorage.
const TASK_TEMPLATE=[
{category:'항공·숙박',text:'항공권 예약 및 결제 확정',memo:'출발 그룹별 항공편과 예약번호 확인'},
{category:'항공·숙박',text:'호텔 예약 및 결제 확정',memo:'객실 수·투숙인원·체크인 날짜 확인'},
{category:'출입국',text:'여권 유효기간·훼손 상태 확인',memo:'방문 국가별 필요한 잔여 유효기간을 확인'},
{category:'출입국',text:'비자·전자입국신고 등 입국 요건 확인',memo:'국가별 공식 입국 조건 확인'},
{category:'이동·예약',text:'공항 왕복 이동편 예약 또는 동선 확인',memo:'버스, 주차, 철도, 택시 등'},
{category:'이동·예약',text:'필수 교통패스·관광지·식당 사전예약 확인',memo:'예약 필요 일정만 확인'},
{category:'안전·통신',text:'여행자보험 가입 확인',memo:'보장 기간과 긴급 연락처 확인'},
{category:'안전·통신',text:'로밍·eSIM·유심 등 데이터 준비',memo:'기기 호환 여부 및 개통 일정 확인'},
{category:'안전·통신',text:'해외 안전·감염병·예방접종 정보 확인',memo:'외교부·질병관리청 공식 안내'},
{category:'출발 직전',text:'항공편 체크인·좌석·수하물 규정 재확인',memo:'항공사별 체크인 가능 시점 확인'},
{category:'출발 직전',text:'예약 바우처·호텔 주소·항공권 오프라인 저장',memo:'휴대폰과 별도 저장 장소 모두 확인'},
{category:'출발 직전',text:'환전·해외결제 카드·현지 교통카드 준비',memo:'카드 해외결제 가능 여부 확인'}
];
const PACKING_TEMPLATE=[
{category:'서류·결제',text:'여권 원본'},{category:'서류·결제',text:'항공권 및 예약 바우처(전자·오프라인)'},{category:'서류·결제',text:'비자·전자입국 관련 확인 자료(해당 시)'},{category:'서류·결제',text:'신용/체크카드 및 소액 현지 통화'},{category:'서류·결제',text:'여행자보험 증서·긴급 연락처'},
{category:'전자기기',text:'휴대전화 및 충전기'},{category:'전자기기',text:'보조배터리(항공사 반입 규정 확인)'},{category:'전자기기',text:'국가별 플러그 어댑터·멀티충전기'},{category:'전자기기',text:'이어폰·카메라·메모리카드(필요 시)'},{category:'전자기기',text:'eSIM/유심 또는 로밍 설정 확인'},
{category:'의류·가방',text:'날씨에 맞는 상·하의'},{category:'의류·가방',text:'속옷·양말·잠옷'},{category:'의류·가방',text:'걷기 편한 신발'},{category:'의류·가방',text:'겉옷·우산 또는 우비'},{category:'의류·가방',text:'접이식 에코백·세탁물 주머니'},
{category:'세면·화장',text:'칫솔·치약·클렌저'},{category:'세면·화장',text:'기초 화장품·자외선차단제'},{category:'세면·화장',text:'화장품·면도기·헤어용품'},{category:'세면·화장',text:'렌즈·안경 및 관리용품(필요 시)'},{category:'세면·화장',text:'손소독제·휴지·물티슈'},
{category:'건강·의약',text:'평소 복용하는 의약품·처방 관련 서류'},{category:'건강·의약',text:'기본 상비약(진통제·지사제·소화제 등)'},{category:'건강·의약',text:'밴드·마스크'},{category:'건강·의약',text:'모기 기피제(여행지에 따라)'},
{category:'기타',text:'캐리어 이름표·자물쇠'},{category:'기타',text:'목베개·수면안대(장거리 이동 시)'},{category:'기타',text:'간단한 간식·물병(보안검색 규정 확인)'},{category:'기타',text:'여행 일정표·저장한 구글 지도 링크'}
];
function safeUrl(v){try{let s=String(v||'').trim();if(!s)return '';if(!/^https?:\/\//i.test(s)){if(/^[a-z\d][\w.-]*\.[a-z]{2,}(?:\/|$)/i.test(s))s='https://'+s;else return ''}const u=new URL(s);return /^https?:$/.test(u.protocol)?u.href:''}catch{return ''}}
function extLink(href,label,cls='text-link'){const u=safeUrl(href);return u?`<a class="${cls}" href="${E(u)}" target="_blank" rel="noopener noreferrer">${E(label)} ↗</a>`:''}
function mapSearch(name,t,area=''){return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([name,area,t.cities,t.country].filter(Boolean).join(' '))}`}
function findPlace(t,i){return t.places.find(p=>p.id===i.placeId) || t.places.find(p=>p.name.trim().toLowerCase()===String(i.place||'').trim().toLowerCase())}
function itineraryMap(t,i,stop=itineraryRoutePlace(t,i)){
  const place=stop&&stop.name!==i.place?t.places.find(row=>row.name===stop.name):findPlace(t,i);
  const query=stop?.query||i.mobileMapQuery;
  return stop?.mapLink||safeUrl(i.mapLink)||safeUrl(place?.mapLink)
    ||(/google\.com\/maps|maps\.app\.goo\.gl/.test(place?.link||'')?safeUrl(place.link):'')
    ||(query?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(query):mapSearch(place?.name||i.place,t,place?.area));
}
function nights(h){return Math.max(0,dateDifference(h.checkin,h.checkout)||0)}
function itineraryMinute(value) {
  const match=/^(\d{2}):([0-5]\d)$/.exec(value||'');
  return match&&Number(match[1])<24?Number(match[1])*60+Number(match[2]):null;
}
function itineraryClock(value) {
  const local=Math.max(0,value)%1440;
  return String(Math.floor(local/60)).padStart(2,'0')+':'+String(local%60).padStart(2,'0');
}
function itineraryDuration(item) {
  if(Number.isInteger(item.durationMinutes)&&item.durationMinutes>=0) return item.durationMinutes;
  const start=itineraryMinute(item.start),finish=itineraryMinute(item.end);
  return start!==null&&finish!==null?(finish-start+1440)%1440:30;
}
function itineraryFixed(item) {
  return item.fixed===true;
}
function scheduleGroup(t,date) {
  return t.itinerary.filter(item=>item.date===date).sort((a,b)=>{
    if(Number.isInteger(a.scheduleOrder)&&Number.isInteger(b.scheduleOrder)) return a.scheduleOrder-b.scheduleOrder;
    if(Number.isInteger(a.scheduleOrder)!==Number.isInteger(b.scheduleOrder)) return Number.isInteger(a.scheduleOrder)?-1:1;
    return (itineraryMinute(a.start)??1440)-(itineraryMinute(b.start)??1440);
  });
}
function itineraryDayStart(t,date) {
  const first=scheduleGroup(t,date)[0];
  return itineraryMinute(t.scheduleDays?.[date])??itineraryMinute(first?.start)??540;
}
function itineraryLeg(item,previous) {
  if(!previous||item.inboundFromId!==undefined&&item.inboundFromId!==previous.id) return {travelMinutes:null,windowMinutes:0};
  return {
    travelMinutes:Number.isInteger(item.travelMinutes)&&item.travelMinutes>=0?item.travelMinutes:null,
    windowMinutes:Number.isInteger(item.inboundWindowMinutes)&&item.inboundWindowMinutes>=0?item.inboundWindowMinutes:0
  };
}
function recalculateItineraryDay(t,date,ordered,start=itineraryDayStart(t,date),fromIndex=-1,keepStart=false) {
  let cursor=start;
  const adjusted=ordered.map((item,index)=>{
    const duration=itineraryDuration(item),fixed=itineraryFixed(item);
    if(index<fromIndex){
      const existing=itineraryStartMinute(item);
      if(existing!==null) cursor=Math.max(cursor,existing+duration);
      return {...item,scheduleOrder:index};
    }
    const previous=ordered[index-1],leg=itineraryLeg(item,previous);
    const earliest=cursor+(leg.travelMinutes??0);
    const planned=cursor+Math.max(leg.windowMinutes,leg.travelMinutes??0);
    const from=index===fromIndex&&keepStart?(itineraryStartMinute(item)??earliest):
      fixed?(itineraryStartMinute(item)??earliest):planned;
    const to=from+duration;
    cursor=Math.max(cursor,to);
    return {...item,date,fixed,durationMinutes:duration,scheduleOrder:index,start:itineraryClock(from),end:itineraryClock(to),
      inboundFromId:item.inboundFromId===undefined?previous?.id??null:item.inboundFromId,
      scheduleStartOffset:Math.floor(from/1440),scheduleEndOffset:Math.floor(to/1440)};
  });
  const other=t.itinerary.filter(item=>item.date!==date);
  return [...other,...adjusted];
}
function itineraryStartMinute(item) {
  const value=itineraryMinute(item.start);
  return value===null?null:value+1440*(item.scheduleStartOffset||0);
}
function itineraryTimes(rows,start) {
  let cursor=start;
  return rows.map((item,index)=>{
    const from=itineraryStartMinute(item);
    const travelStart=index?cursor:null;
    const {travelMinutes}=itineraryLeg(item,rows[index-1]);
    const earliest=cursor===null?null:cursor+(travelMinutes??0);
    const finish=from===null?null:from+itineraryDuration(item);
    const overlapMinutes=from!==null&&earliest!==null?Math.max(0,earliest-from):0;
    const waitMinutes=from!==null&&earliest!==null?Math.max(0,from-earliest):0;
    if(finish!==null) cursor=cursor===null?finish:Math.max(cursor,finish);
    return {from,finish,travelStart,travelMinutes,earliest,waitMinutes,overlap:overlapMinutes>0,overlapMinutes,overnight:finish!==null&&finish>=1440};
  });
}
function normalizePlannerTimes(t) {
  for(const date of new Set(t.itinerary.map(item=>item.date))){
    const ordered=scheduleGroup(t,date),start=itineraryDayStart(t,date);
    let cursor=start,unlocked=-1;
    ordered.forEach((item,index)=>{
      const from=itineraryStartMinute(item),previous=ordered[index-1];
      const sampleLock=t.id==='osaka'&&item.id==='i2'&&item.name==='JR 하루카 탑승'&&item.start==='10:44'
        &&!item.fixedExplicit&&!/완료|확정/.test(item.reservationStatus||'');
      if(item.inboundFromId===undefined){
        const {travelMinutes}=itineraryLeg(item,previous);
        const window=from===null?0:Math.max(0,from-cursor);
        item.inboundFromId=previous?.id??null;
        item.inboundWindowMinutes=previous&&!itineraryFixed(item)&&window>(travelMinutes??0)?window:0;
      }
      if(sampleLock){
        item.fixed=false;
        item.fixedExplicit=true;
        item.inboundWindowMinutes=0;
        unlocked=index;
      }
      if(from!==null) cursor=Math.max(cursor,from+itineraryDuration(item));
    });
    if(unlocked>=0) t.itinerary=recalculateItineraryDay(t,date,ordered,start,unlocked);
  }
}
function commitItinerary(t,rows,scheduleDays=t.scheduleDays,places=t.places) {
  const prior={itinerary:t.itinerary,scheduleDays:t.scheduleDays,places:t.places};
  Object.assign(t,{itinerary:rows,scheduleDays,places});
  if(save()) return true;
  Object.assign(t,prior);
  return false;
}
function commitPlannerDay(t,date,rows,days,places) {
  const prior=scheduleGroup(t,date);
  const previous=new Map(itineraryTimes(prior,itineraryDayStart(t,date)).map((time,index)=>[prior[index].id,time.overlapMinutes]));
  if(!commitItinerary(t,rows,days,places)) return false;
  const ordered=scheduleGroup(t,date),times=itineraryTimes(ordered,itineraryDayStart(t,date));
  const index=times.findIndex((time,index)=>time.overlapMinutes>(previous.get(ordered[index].id)??0));
  if(index>=0) showPlannerConflict(t,ordered[index],times[index].overlapMinutes);
  else if(plannerConflict?.tripId===t.id&&plannerConflict.date===date
    &&!times.some((time,index)=>time.overlap&&ordered[index].id===plannerConflict.id)) dismissPlannerConflict();
  return true;
}
function planGroupForTime(t,date,rows,days,changedId,keepStart=false) {
  const working={...t,itinerary:rows};
  const ordered=scheduleGroup(working,date);
  return recalculateItineraryDay(working,date,ordered,itineraryMinute(days[date])??540,ordered.findIndex(item=>item.id===changedId),keepStart);
}
function appendPlannerItems(t,date,newItems,start) {
  const existing=scheduleGroup(t,date);
  let cursor=Math.max(start,...existing.map(item=>(itineraryStartMinute(item)??start)+itineraryDuration(item)));
  const appended=newItems.map((item,index)=>{
    const previous=index?newItems[index-1]:existing.at(-1);
    const leg=itineraryLeg(item,previous);
    const from=cursor+Math.max(leg.travelMinutes??0,leg.windowMinutes);
    const to=from+itineraryDuration(item);
    cursor=to;
    return {...item,start:itineraryClock(from),end:itineraryClock(to),scheduleOrder:existing.length+index,inboundFromId:previous?.id??null,
      scheduleStartOffset:Math.floor(from/1440),scheduleEndOffset:Math.floor(to/1440)};
  });
  return [...t.itinerary.filter(item=>item.date!==date),...existing.map((item,index)=>({...item,scheduleOrder:index})),...appended];
}
function savePlannerItem(t,fields,id,insert=null) {
  const previous=t.itinerary.find(item=>item.id===id);
  if(id&&!previous) return '저장된 일정을 찾지 못했어요.';
  const duration=fields.durationMinutes===''||fields.durationMinutes===undefined
    ?itineraryDuration(previous||fields):Number(fields.durationMinutes);
  const travel=fields.travelMinutes===undefined?previous?.travelMinutes??null:
    fields.travelMinutes===''?null:Number(fields.travelMinutes);
  if(!Number.isInteger(duration)||duration<0||duration>1440) return '체류 시간을 0~1,440분 사이로 입력해 주세요.';
  if(fields.travelMinutes!==undefined&&travel!==null&&(!Number.isInteger(travel)||travel<0||travel>1440)) return '이동 시간을 0~1,440분 사이로 입력해 주세요.';
  if(!isDate(fields.date)||fields.date<t.start||fields.date>t.end) return '여행 기간 안에서 날짜를 골라 주세요.';
  const fixed=fields.fixed==='on'||fields.fixed==='true';
  if(fixed&&itineraryMinute(fields.start)===null) return '고정할 시작 시간을 선택해 주세요.';
  if(fields.mapLink&&!safeUrl(fields.mapLink)) return '지도 링크의 주소를 확인해 주세요.';
  const mode=routeOptions.some(([value])=>value===fields.travelMode)?fields.travelMode:'';
  const keepStart=previous&&previous.date===fields.date&&(!fixed||previous.start===fields.start);
  const item={...previous,...fields,id:id||newId('itinerary-'),fixed,fixedExplicit:true,
    group:fields.group??previous?.group??'전체',
    durationMinutes:duration,travelMinutes:travel,travelMode:mode,start:fixed?fields.start:keepStart?previous.start:'',
    end:previous?.end||'',scheduleStartOffset:keepStart?(previous.scheduleStartOffset??0):0};
  if(fields.actualTotal===null) delete item.actualTotal;
  if(insert){
    const rows=scheduleGroup(t,fields.date);
    const index=rows.findIndex(row=>row.id===insert.after);
    if(index<0) return '앞 일정이 이동했어요. 창을 닫고 위치를 다시 선택해 주세요.';
    const anchor=rows[index],end=itineraryStartMinute(anchor)+itineraryDuration(anchor);
    if(end!==insert.at) return '앞 일정 시간이 바뀌었어요. 창을 닫고 다시 확인해 주세요.';
    const places=t.places.map(row=>({...row}));
    ensureItineraryPlace({places},item);
    let from=end+(travel??0);
    if(fixed){
      from=itineraryMinute(fields.start)+1440*Math.floor(end/1440);
      if(from<end+(travel??0)) return '앞 일정 종료와 이동 시간을 고려해 시작 시간을 선택해 주세요.';
    }
    Object.assign(item,{start:itineraryClock(from),scheduleStartOffset:Math.floor(from/1440),inboundFromId:anchor.id});
    const following=rows[index+1],outbound=fields.followingTravel;
    if((following?.id)!==insert.budget.following) return '다음 일정이 바뀌었어요. 창을 다시 열어 주세요.';
    if(following){
      const minutes=outbound===''||outbound==null?null:Number(outbound);
      if(minutes!==null&&(!Number.isInteger(minutes)||minutes<0||minutes>1440)) return '다음 일정까지의 이동 시간을 확인해 주세요.';
      const wait=insert.budget.carriedWait;
      rows[index+1]={...following,inboundFromId:item.id,travelMinutes:minutes,inboundWindowMinutes:wait?wait+(minutes??0):0};
    }
    delete item.followingTravel;
    rows.splice(index+1,0,item);
    const days={...t.scheduleDays,[fields.date]:itineraryClock(itineraryDayStart(t,fields.date))};
    const next=recalculateItineraryDay(t,fields.date,rows,itineraryDayStart(t,fields.date),index+1,true);
    if(!commitPlannerDay(t,fields.date,next,days,places)) return saveIssue||'일정을 저장하지 못했어요.';
    day=fields.date;
    return '';
  }
  if(!previous||previous.date!==fields.date){
    const target=scheduleGroup(t,fields.date);
    const start=itineraryMinute(item.start);
    const before=fixed&&start!==null?target.findIndex(row=>(itineraryMinute(row.start)??1440)>start):-1;
    target.splice(before<0?target.length:before,0,item);
    target.forEach((row,index)=>{target[index]={...row,scheduleOrder:index};});
    item.scheduleOrder=target.find(row=>row.id===item.id).scheduleOrder;
    const remaining=t.itinerary.filter(entry=>entry.date!==fields.date&&entry.id!==item.id);
    return savePlannerRows(t,item,previous,[...remaining,...target]);
  }
  return savePlannerRows(t,item,previous,t.itinerary.map(row=>row.id===id?item:row));
}
function savePlannerRows(t,item,previous,rows) {
  const initialFixed=item.fixed&&!t.scheduleDays?.[item.date]&&!scheduleGroup(t,item.date).length?itineraryMinute(item.start):null;
  const days={...t.scheduleDays,[item.date]:itineraryClock(initialFixed??itineraryDayStart(t,item.date))};
  const places=t.places.map(place=>({...place}));
  if(previous?.place!==item.place){
    delete item.placeId;
    delete item.routeStop;
    if(previous?.mobileMapQuery) delete item.mobileMapQuery;
  }
  ensureItineraryPlace({places},item);
  const linked=rows.map(row=>row.id===item.id?item:row);
  const start=itineraryMinute(days[item.date]);
  const timingChanged=!previous||item.date!==previous.date||item.fixed!==itineraryFixed(previous)
    ||item.durationMinutes!==itineraryDuration(previous)||item.travelMinutes!==(previous.travelMinutes??null)
    ||item.fixed&&item.start!==previous.start;
  let next;
  if(!previous&&!item.fixed) next=appendPlannerItems(t,item.date,[item],start);
  else if(timingChanged){
    const keepStart=previous?.date===item.date&&item.fixed===itineraryFixed(previous)
      &&item.start===previous.start&&item.travelMinutes===(previous.travelMinutes??null);
    next=planGroupForTime(t,item.date,linked,days,item.id,keepStart);
  }
  else next=linked.map(row=>row.id===item.id?{...item,start:previous.start,end:previous.end,
    scheduleStartOffset:previous.scheduleStartOffset,scheduleEndOffset:previous.scheduleEndOffset}:row);
  if(previous&&previous.date!==item.date){
    days[previous.date]=itineraryClock(itineraryDayStart(t,previous.date));
    next=planGroupForTime(t,previous.date,next,days);
  }
  if(!commitPlannerDay(t,item.date,next,days,places)) return '브라우저에 일정을 저장하지 못했어요.';
  day=item.date;
  if(scheduleView==='places') scheduleView='schedule';
  return '';
}
function resizeItinerary(t,date,id,duration,focusId='planner-duration-'+id) {
  if(!Number.isInteger(duration)||duration<0||duration>1440) return false;
  const ordered=scheduleGroup(t,date),index=ordered.findIndex(item=>item.id===id);
  if(index<0||itineraryDuration(ordered[index])===duration) return false;
  ordered[index]={...ordered[index],durationMinutes:duration};
  const start=itineraryDayStart(t,date),days={...t.scheduleDays,[date]:itineraryClock(start)};
  if(!commitPlannerDay(t,date,recalculateItineraryDay(t,date,ordered,start,index,true),days)){
    toast('브라우저에 일정을 저장하지 못했어요.','error');return false;
  }
  render();
  document.getElementById(focusId)?.focus({preventScroll:true});
  return true;
}
function setPlannerTravelMinutes(t,date,id,minutes,clearWindow=false) {
  if(minutes!==null&&(!Number.isInteger(minutes)||minutes<0||minutes>1440)) return false;
  const rows=scheduleGroup(t,date),index=rows.findIndex(item=>item.id===id);
  if(index<1) return false;
  const previous=rows[index-1],leg=itineraryLeg(rows[index],previous);
  if(clearWindow) minutes=leg.travelMinutes;
  if(leg.travelMinutes!==minutes||clearWindow&&leg.windowMinutes){
    rows[index]={...rows[index],travelMinutes:minutes,inboundFromId:previous.id,inboundWindowMinutes:clearWindow?0:leg.windowMinutes};
    const start=itineraryDayStart(t,date),days={...t.scheduleDays,[date]:itineraryClock(start)};
    if(!commitPlannerDay(t,date,recalculateItineraryDay(t,date,rows,start,index),days)){
      toast('브라우저에 일정을 저장하지 못했어요.','error');
      return false;
    }
  }
  render();
  document.getElementById('planner-transfer-'+id)?.focus({preventScroll:true});
  return true;
}
function reorderItinerary(t,date,id,targetId,after) {
  const ordered=scheduleGroup(t,date);
  const source=ordered.findIndex(item=>item.id===id),target=ordered.findIndex(item=>item.id===targetId);
  if(source<0||target<0||source===target) return false;
  const [item]=ordered.splice(source,1);
  const index=ordered.findIndex(row=>row.id===targetId);
  ordered.splice(index+(after?1:0),0,item);
  if(source===ordered.indexOf(item)) return false;
  const start=itineraryDayStart(t,date),days={...t.scheduleDays,[date]:itineraryClock(start)};
  if(!commitPlannerDay(t,date,recalculateItineraryDay(t,date,ordered,start),days)){
    toast('브라우저에 일정을 저장하지 못했어요.','error');return false;
  }
  render();
  document.getElementById('planner-handle-'+id)?.focus({preventScroll:true});
  return true;
}
function deletePlannerItem(t,id) {
  const item=t.itinerary.find(row=>row.id===id);
  if(!item) return;
  const start=itineraryDayStart(t,item.date),days={...t.scheduleDays,[item.date]:itineraryClock(start)};
  const result=recalculateItineraryDay(t,item.date,scheduleGroup(t,item.date).filter(row=>row.id!==id),start);
  const kept=hasPayment(item)&&item.paymentTracked?carriedItineraryPayment(t,item,'삭제 전 일정'):null;
  const committed=kept?commitReplacement(t,result,[...t.extras,kept],days):commitPlannerDay(t,item.date,result,days);
  if(!committed){
    const error=modal?.kind==='itinerary'?document.getElementById('form-error'):null;
    if(error) error.textContent='브라우저에 일정을 저장하지 못했어요.';
    else toast('브라우저에 일정을 저장하지 못했어요.','error');
    return;
  }
  modal=null;render();toast('일정을 삭제했어요.');
}

function itineraryPlaceCategory(place) {
  return ['식당','카페'].includes(place.category)?'식비':['쇼핑','교통'].includes(place.category)?place.category:'관광';
}
function replacementChoice(key,label,original,unit,max,originalUnit=unit){
  return `<fieldset class="fgroup full replacement-choice"><legend>${label} · ${original.toLocaleString('ko-KR')}${originalUnit}</legend>
    <label><input type="radio" name="${key}Mode" value="keep" checked> 유지</label>
    <label><input type="radio" name="${key}Mode" value="edit"> 다시 입력</label>
    <input type="number" name="${key}" aria-label="새 ${label}" placeholder="${unit}" min="0" max="${max}" step="1" inputmode="numeric" disabled hidden></fieldset>`;
}
function commitReplacement(t,rows,extras,scheduleDays=t.scheduleDays){
  const prior={itinerary:t.itinerary,extras:t.extras,scheduleDays:t.scheduleDays};
  Object.assign(t,{itinerary:rows,extras,scheduleDays});
  if(save()) return true;
  Object.assign(t,prior);return false;
}
function carriedItineraryPayment(t,item,reason) {
  const baseId='payment-'+item.id;
  let id=baseId;
  for(let n=2;t.extras.some(expense=>expense.id===id);n++) id=baseId+'-'+n;
  return {id,carriedPayment:true,people:item.people||t.people,name:item.place||item.name,category:item.category||'기타',
    total:0,actualTotal:item.actualTotal,payer:item.payer||'',participants:item.participants||[],
    date:item.date,status:'결제 완료',memo:W.date(item.date)+' · '+reason+' '+item.name};
}
function replaceItineraryPlace(t,item,place,form,errorNode) {
  const next={...item,name:place.name,place:place.name,placeId:place.id,mapLink:safeUrl(place.mapLink),
    category:itineraryPlaceCategory(place),memo:place.memo||''};
  for(const key of ['routeStop','routeArea','mobileMapQuery','reservationStatus','reservationLink','actualTotal','visited','paymentTracked','payer','participants']) delete next[key];
  const values=new FormData(form);
  for(const [key,max] of [['per',Number.MAX_SAFE_INTEGER],['travelMinutes',1440]]){
    if(values.get(key+'Mode')!=='edit') continue;
    const raw=String(values.get(key)??'').trim(),value=Number(raw);
    if(!raw||!Number.isSafeInteger(value)||value<0||value>max){
      errorNode.textContent=key==='per'?'새 1인 예상 비용을 원 단위로 입력해 주세요.':'새 이동 시간을 0~1,440분으로 입력해 주세요.';return;
    }
    next[key]=value;
    if(key==='per'){delete next.mobileCost;delete next.foreignCost;}
  }
  const payment=hasPayment(item)?carriedItineraryPayment(t,item,'교체 전 일정'):null;
  const rows=t.itinerary.map(row=>row.id===item.id?next:row);
  if(!commitReplacement(t,rows,payment?[...t.extras,payment]:t.extras)){errorNode.textContent=saveIssue||'일정을 저장하지 못했어요.';return;}
  modal=null;render();
  toast('같은 시간에 '+place.name+' 일정을 넣었어요.','success',()=>withTravelWrite(()=>{
    const owner=trip(),current=owner?.itinerary.find(row=>row.id===item.id);
    const paymentUnchanged=!payment||JSON.stringify(owner?.extras.find(row=>row.id===payment.id))===JSON.stringify(payment);
    if(owner?.id!==t.id||JSON.stringify(current)!==JSON.stringify(next)||!paymentUnchanged){
      toast('일정이나 결제 내역이 변경되어 되돌릴 수 없어요.','error');return;
    }
    if(!commitReplacement(owner,owner.itinerary.map(row=>row.id===item.id?item:row),
      payment?owner.extras.filter(row=>row.id!==payment.id):owner.extras)){
      toast(saveIssue||'일정을 복원하지 못했어요.','error');return;
    }
    render();toast('이전 일정으로 되돌렸어요.');
  }));
}
function plannerPlaceBatch(t,date,ids) {
  const present=new Set(scheduleGroup(t,date).map(item=>findPlace(t,item)?.id));
  const picked=[...new Set(ids)].map(id=>t.places.find(place=>place.id===id)).filter(Boolean);
  return {pending:picked.filter(place=>!present.has(place.id)),duplicates:picked.filter(place=>present.has(place.id))};
}
function addPlacesToItinerary(t,date,ids) {
  if(!isDate(date)||date<t.start||date>t.end){toast('여행 기간 안에서 날짜를 골라 주세요.','error');return;}
  const {pending:locations,duplicates}=plannerPlaceBatch(t,date,ids);
  if(!locations.length){toast(duplicates.length?'이 날짜에 이미 담은 장소예요.':'담을 장소를 선택해 주세요.','error');return;}
  if(!schedulePlaces(t,date,locations)){
    toast(saveIssue||'일정을 저장하지 못했어요.','error');return;
  }
  for(const id of ids) selectedPlannerPlaces.delete(id);
  if(scheduleView==='board'){day=date;placePickupDate=date;}
  modal=null;
  render();
  if(scheduleView==='board') document.getElementById('board-date-'+date)?.focus({preventScroll:true});
  toast(locations.length+'곳을 '+W.date(date)+' 일정에 담았어요.'+(duplicates.length?' 이미 담긴 '+duplicates.length+'곳은 그대로예요.':''));
}
function schedulePlaces(t,date,locations,places=t.places) {
  const more=locations.map(place=>({id:newId('itinerary-'),date,name:place.name,place:place.name,placeId:place.id,
    mapLink:safeUrl(place.mapLink),category:itineraryPlaceCategory(place),per:0,people:t.people,group:'전체',memo:place.memo||'',
    fixed:false,durationMinutes:30,travelMinutes:null,start:'',end:''}));
  const start=itineraryDayStart(t,date),days={...t.scheduleDays,[date]:itineraryClock(start)};
  return commitPlannerDay(t,date,appendPlannerItems(t,date,more,start),days,places);
}

function taskMatch(a,b){const x=String(a||'');const y=String(b||'');return x===y||(x.includes('여권')&&y.includes('여권'))||(x.includes('보험')&&y.includes('보험'))||(x.includes('호텔')&&y.includes('호텔'))||(x.includes('숙소')&&y.includes('숙소'))||(x.includes('로밍')&&y.includes('로밍'))||(x.includes('공항버스')&&y.includes('공항'))||(x.includes('교통/숙소')&&y.includes('호텔'))||(x.includes('하루카')&&y.includes('교통패스'))||(x.includes('환전')&&y.includes('환전'))}
function initTrip(t){
  if (!Array.isArray(t.entryPrep)) t.entryPrep = t.id==='fukuoka' ? [{
    id:'fukuoka-entry-check',name:'Visit Japan Web 확인',country:'일본',entryType:'전자 입국 신고',status:'확인 전',
    due:'',link:'https://services.digital.go.jp/ko/visit-japan-web/guide/',memo:'공식 안내에서 내 여행에 적용되는 절차를 확인하세요.',personStates:[]
  }] : [];
t.flights||=[];t.hotels||=[];t.itinerary||=[];t.places||=[];t.extras||=[];t.scenarios||=[];t.checks||=[];
 initBookings(t);
 if(!Array.isArray(t.tasks)){t.tasks=TASK_TEMPLATE.map((it,i)=>{const old=t.checks.find(c=>taskMatch(c.text,it.text));return {...it,id:'task_base_'+i,done:!!old?.done}});t.checks.filter(c=>!TASK_TEMPLATE.some(x=>taskMatch(c.text,x.text))).forEach((c,i)=>t.tasks.push({id:'task_old_'+i,category:'기타',text:c.text,memo:'기존 시안에서 가져온 할 일',done:!!c.done}));}
 if(!Array.isArray(t.packing)){t.packing=PACKING_TEMPLATE.map((it,i)=>({...it,id:'pack_base_'+i,done:false}));}
 normalizePlannerTimes(t);
 t.itinerary.forEach(i=>ensureItineraryPlace(t,i));
}
function ensureItineraryPlace(t,i){const name=String(i.place||'').trim();if(!name||/[→➜>]/.test(name))return;let p=t.places.find(p=>p.id===i.placeId)||t.places.find(p=>p.name.trim().toLowerCase()===name.toLowerCase());if(!p){p={id:'auto_'+(i.id||Date.now()),name,area:'',category:i.category==='식비'?'식당':i.category||'관광',memo:i.memo||'',link:'',mapLink:safeUrl(i.mapLink)};t.places.push(p)}i.placeId=p.id;if(i.mapLink&&!p.mapLink)p.mapLink=safeUrl(i.mapLink)}
function progress(items){return items.length?Math.round(items.filter(x=>x.done).length/items.length*100):0}
function progressBar(items){return `<div class="progress-track"><div class="progress-fill" style="width:${progress(items)}%"></div></div>`}
// Compatible with previously saved prototype data.
state.trips.forEach(initTrip);
localTravelBase=structuredClone(state);

const W={fmt:formatNumber,date:formatDate, days:(start,end)=>Math.max(0,Math.round((new Date(end+'T12:00:00')-new Date(start+'T12:00:00'))/86400000)), money:formatAmount, esc:s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))};
function save(){return storeV6()}
function trip(){return state.trips.find(x=>x.id===current)||state.trips[0]}
const hasPayment=item=>Number.isSafeInteger(item?.actualTotal)&&item.actualTotal>=0;
const plannedItemCost=(t,item)=>{
  const value=item.per*(Number.isInteger(item.people)&&item.people>0?item.people:t.people);
  return Number.isSafeInteger(value)&&value>0?value:0;
};
function itineraryExpenses(t,mode){
  return t.itinerary.filter(item=>mode==='paid'?hasPayment(item)&&(item.budgetIncluded||item.paymentTracked):item.budgetIncluded&&plannedItemCost(t,item)>0).map(item=>({
    id:item.id,name:item.name,people:item.people,category:item.category,status:mode==='paid'?'결제 완료':'',
    total:mode==='paid'?item.actualTotal:plannedItemCost(t,item),memo:'일정 · '+W.date(item.date),itinerary:true
  }));
}
function sums(t,mode='planned'){
  const booked=items=>items.reduce((sum,item)=>sum+(mode==='paid'?(hasPayment(item)?item.actualTotal:0):item.selected&&bookingPriceKnown(item)?item.total:0),0);
  const flight=booked(t.flights),hotel=booked(t.hotels);
  const extras=t.extras.reduce((sum,item)=>sum+(mode==='paid'?(hasPayment(item)?item.actualTotal:0):+item.total||0),0)
    +itineraryExpenses(t,mode).reduce((sum,item)=>sum+item.total,0);
  return {flight,hotel,extras,total:flight+hotel+extras};
}
function dates(start,end){
  const result=[];
  for(let day=Date.parse(start), last=Date.parse(end); Number.isFinite(day)&&day<=last&&result.length<45; day+=86400000){
    result.push(new Date(day).toISOString().slice(0,10));
  }
  return result;
}
const E=(txt)=>W.esc(txt);
const journeyStages=[
  ['home','홈','⌂'],['before','여행 전','▤'],['during','여행 중','⌖'],
  ['after','여행 후','◇'],['settings','설정','⚙']
];
function journeyStage() {
  if(page==='settings') return 'settings';
  if(page!=='stage'&&(page!=='detail'||trip()?.status==='wishlist')) return 'home';
  if(tab==='today') return 'during';
  if(tab==='settlement'||tab==='review') return 'after';
  return 'before';
}
function tripDetailTabs(t,stage=journeyStage()) {
  const budget=!cloudReadOnly||t.companionBudget===true;
  if(stage==='during') return [['today','현지 일정']];
  if(stage==='after') return [
    ['settlement','정산'],
    ...(!cloudReadOnly&&effectiveTripStatus(t,plannerLocalClock(t).date)==='done'?[['review','여행 후기']]:[])
  ];
  return [
    ...(budget?[['summary','예산']]:[]),
    ['flight','항공'],['hotel','숙박'],['plan','일정·장소'],
    ...(budget?managedExpenseTabs.map(({id,label})=>[id,label]):[]),
    ...(!cloudReadOnly?[['prep','여행 준비']]:[])
  ];
}
function activeTripDetailTab(views) {
  return views.find(([id])=>id===tab)||views[0];
}
function journeyButton(stage,label,style='btn ghost') {
  return `<button type="button" class="${style}" data-act="journey-stage" data-id="${stage}">${label}</button>`;
}
function homeJourney(t) {
  const {date}=plannerLocalClock(t);
  const finished=effectiveTripStatus(t,date)==='done';
  const underway=!finished&&t.start<=date&&date<=t.end;
  const budget=!cloudReadOnly||t.companionBudget===true;
  const nextTask=!cloudReadOnly&&t.tasks.find(task=>!task.done);
  const prep=[...t.tasks,...t.packing];
  const booked=[...t.flights,...t.hotels].filter(item=>item.selected&&reservationState(item).confirmed).length;
  const status=finished?'여행 완료':underway?'여행 중':date<t.start?'D-'+dateDifference(date,t.start):'여행 전';
  let description;
  if(finished) description=budget?'실제 결제 '+W.money(sums(t,'paid').total):'여행 기간 '+dateRange(t.start,t.end);
  else if(underway) {
    const {item}=journeyDay(t,date);
    description=item?`${itineraryTimeLabel(item,'start')} · ${item.name}`:'오늘 등록된 다음 일정이 없어요.';
  } else {
    description=nextTask?'다음 할 일 · '+nextTask.text:dateRange(t.start,t.end);
  }
  return `<section class="journey-home" aria-label="선택한 여행">
    <div><span class="journey-label">${E(status)}</span><h2>${E(t.title)}</h2><p>${E(description)}</p>
    ${!finished&&!underway&&!cloudReadOnly&&prep.length?`<p class="journey-progress">여행 준비 ${progress(prep)}% · 확정 예약 ${booked}건 · 예상 경비 ${W.money(sums(t).total)}</p>`:''}</div>
    ${journeyButton(finished?'after':underway?'during':'before',finished?'여행 정산 보기':underway?'오늘 일정 보기':'여행 계획 열기','btn')}
  </section>`;
}
function journeyDay(t,date) {
  const rows=scheduleGroup(t,date);
  const pending=rows.filter(row=>!row.visited);
  const now=new Date();
  const clock=plannerLocalClock(t,now);
  const minute=clock.minute+1440*dateDifference(date,clock.date);
  const live=plannerLiveState(t,date,rows,now);
  const upcoming=pending.find(row=>{
    const start=itineraryStartMinute(row);
    return start!==null&&start>=minute;
  });
  const current=live?.kind==='card'&&!rows[live.index]?.visited?rows[live.index]:null;
  const transfer=live?.kind==='transfer'&&!rows[live.index]?.visited?rows[live.index]:null;
  const item=current||transfer||upcoming;
  return {rows,item,current,upcoming};
}
function journeyDirectionsUrl(item,stop) {
  if(!stop) return '';
  const params=new URLSearchParams({api:'1',destination:stop.query});
  if(stop.id) params.set('destination_place_id',stop.id);
  if(item.travelMode) params.set('travelmode',item.travelMode);
  return 'https://www.google.com/maps/dir/?'+params.toString();
}
function journeyDirections(t,item,style='btn tiny ghost') {
  return extLink(journeyDirectionsUrl(item,itineraryRoutePlace(t,item)),'길찾기',style);
}
function journeyReservations(t) {
  return ['flight','hotel'].map(kind=>{
    const confirmed=getBookingGroups(t,kind).flatMap(group=>bookingItems(t,kind,group.id)
      .filter(item=>item.selected&&reservationState(item).confirmed).map(item=>({group,item})));
    return `<section class="panel journey-reservations"><h3 class="heading">${kind==='flight'?'확정 항공':'확정 숙박'}</h3>
      ${confirmed.length?`<ul>${confirmed.map(({group,item})=>`<li><strong>${E(bookingName(item,kind))}</strong>
        <span>${E(bookingGroupName(group,kind))}</span>
        ${kind==='flight'?`<dl class="flight-schedule"><div><dt>가는 편</dt><dd>${flightLegMarkup(flightLeg(item))}</dd></div>
          <div><dt>오는 편</dt><dd>${flightLegMarkup(flightLeg(item,true))}</dd></div></dl>`
          :`<span>${E(dateRange(group.checkin,group.checkout))}</span>`}
        ${cloudReadOnly?'':extLink(item.link,'예약 사이트','btn tiny ghost')}</li>`).join('')}</ul>`
        :'<p class="hint">확정된 예약이 없어요.</p>'}</section>`;
  }).join('');
}
function journeyTodayContent(t,date) {
  const {rows,item,current,upcoming}=journeyDay(t,date);
  return `<section class="journey-next ds-card ds-card--action">
    <div><h3>${item?(item===current?'진행 중인 일정':'다음 목적지'):'다음 일정'}</h3>
    ${item?`<strong>${E(item.name)}</strong><p>${E([itineraryTimeLabel(item,'start'),item.place].filter(Boolean).join(' · '))}</p>`
      :`<p>${rows.length?'남은 시간 지정 일정이 없어요.':'이 날짜에 등록된 일정이 없어요.'}</p>`}
    ${current&&upcoming&&upcoming!==current?`<p class="hint">다음 · ${E(itineraryTimeLabel(upcoming,'start'))} ${E(upcoming.name)}</p>`:''}</div>
    ${item?`<div class="journey-quick-actions">${journeyDirections(t,item,'btn')}${journeyQuickActions(t,item)}</div>`:''}
  </section>`;
}
function journeyToday(t) {
  const clock=plannerLocalClock(t),choices=dates(t.start,t.end);
  if(!choices.includes(day)) day=choices.includes(clock.date)?clock.date:t.start;
  const rows=scheduleGroup(t,day);
  return `<section class="journey-today">
    <header class="journey-today-header"><div><h2 class="heading">현지 일정</h2>
      <p class="hint" id="journey-clock" data-date="${clock.date}">${E(journeyClockLabel(t,clock))}</p></div>
      <div class="flexgap"><label for="journey-date">DAY ${dateDifference(t.start,day)+1}</label>
      <select class="field" id="journey-date">${pairsOptions(choices.map(date=>[date,W.date(date)+(date===clock.date?' · 오늘':'')]),day)}</select>
      ${cloudReadOnly?'':'<button type="button" class="btn ghost" data-act="journey-share">일정 공유</button>'}
      <button type="button" class="btn tiny ghost" id="journey-return-today" data-act="journey-day" data-id="${clock.date}" ${!choices.includes(clock.date)||day===clock.date?'hidden':''}>오늘</button></div>
    </header>
    <div id="journey-live">${journeyTodayContent(t,day)}</div>
    <div class="journey-today-grid"><section class="panel"><div class="info-row">
      <h3 class="heading">하루 일정</h3><div class="flexgap">
      ${plannerRoute(t,rows).length?`<button type="button" class="btn tiny ghost" id="journey-route" data-act="plan-open-route" data-id="${E(day)}">하루 동선</button>`:''}
      <button type="button" class="btn tiny ghost" data-act="journey-planner">${cloudReadOnly?'일정 자세히':'일정 편집'}</button></div></div>
      ${rows.length?`<ol class="journey-timeline">${(()=>{const visitNumbers=itineraryVisitNumbers(t,rows);return rows.map(row=>`<li id="today-item-${E(row.id)}" tabindex="-1">
        <time>${E(itineraryTimeLabel(row,'start'))}</time><div><strong>${visitNumbers.has(row.id)?`<span class="journey-visit-index">방문 ${visitNumbers.get(row.id)}</span>`:'<span class="journey-schedule-label">일정</span>'}${E(row.name)}</strong>
        ${row.place&&row.place!==row.name?`<span>${E(row.place)}</span>`:''}
        ${row.visited?'<span class="journey-visited">방문 완료</span>':''}
        ${row.reservationStatus&&!cloudReadOnly?`<span>${E(row.reservationStatus)}</span>`:''}
        <div class="journey-quick-actions">${journeyDirections(t,row)}${journeyQuickActions(t,row)}</div>
        </div></li>`).join('')})()}</ol>`:'<p class="hint">아직 일정이 없어요.</p>'}
    </section><div class="journey-reservation-stack">${journeyRoutePanel(t,rows,'today-item-')}${journeyReservations(t)}</div></div>
  </section>`;
}
function journeyClockLabel(t,clock) {
  return `${plannerTimeZone(t)?'현지':'기기'} 시간 · ${W.date(clock.date)} ${showTime(itineraryClock(clock.minute))}`;
}
function journeySettlement(t,totals) {
  if(cloudReadOnly&&t.companionBudget!==true) return '<section class="panel"><h2 class="heading">정산</h2><p class="hint">이 여행의 경비 공유가 꺼져 있어요.</p></section>';
  const finished=effectiveTripStatus(t,plannerLocalClock(t).date)==='done';
  return `${!cloudReadOnly&&!finished?'<p class="journey-notice">여행 중에도 실제 경비를 기록할 수 있어요. 후기는 여행을 마친 뒤 열려요.</p>':''}
    ${journeyReport(t)}${summary(t,totals,{settlement:true})}`;
}
function journeyAdd(t,activeTab) {
  if(cloudReadOnly) return '';
  const floating=(action,id,label)=>`<button type="button" class="btn journey-add" data-act="${action}"${id?` data-id="${E(id)}"`:''}><span aria-hidden="true">＋</span> ${label}</button>`;
  if(activeTab==='plan') return scheduleView==='places'?floating('add-place','','장소 추가')
    :day?floating('add-itinerary-day',day,'일정 추가'):'';
  if(activeTab==='settlement') return effectiveTripStatus(t,plannerLocalClock(t).date)==='done'
    ?floating('edit-review','','여행 기록'):floating('add-extra','actual','실제 지출');
  if(activeTab==='summary'||managedExpenseTabs.some(category=>category.id===activeTab)) {
    return floating('add-extra',activeTab,'비용 추가');
  }
  if(activeTab==='prep') {
    const [action,label]={entry:['add-entry','입국 준비 추가'],tasks:['add-task','할 일 추가'],packing:['add-pack','준비물 추가']}[prepView];
    return floating(action,'',label);
  }
  if(activeTab==='review') return floating('add-food-note','','맛집 기록 추가');
  if(activeTab==='flight'||activeTab==='hotel') {
    const groups=getBookingGroups(t,activeTab),add='add-'+activeTab;
    if(!groups.length) return floating(add+'-group','','그룹 추가');
    const label=activeTab==='flight'?'항공 추가':'숙소 추가';
    if(groups.length===1) return floating(add,groups[0].id,label);
    return `<details class="journey-add-menu"><summary class="btn"><span aria-hidden="true">＋</span> ${label}</summary>
      <div class="panel">${groups.map(group=>`<button type="button" class="btn ghost" data-act="${add}" data-id="${E(group.id)}">${E(bookingGroupName(group,activeTab))}</button>`).join('')}</div>
    </details>`;
  }
  return '';
}
function tripBreadcrumbs() {
  const items=[{label:'내 여행',action:'home'}];
  const t=page==='detail'?trip():null;
  if(t){
    const [active,label]=activeTripDetailTab(tripDetailTabs(t));
    items.push({label:t.title,action:'journey-stage',id:journeyStage()==='home'?'before':journeyStage()});
    if(t.status!=='wishlist'&&active!=='summary') items.push({label,action:'breadcrumb-tab',id:active});
  }else if(page==='calendar') items.push({label:'캘린더',action:'calendar'});
  else if(page==='settings') items.push({label:'설정',action:'settings'});
  return `<nav class="breadcrumbs" aria-label="현재 위치"><ol>${items.map(({label,action,id},index)=>{
    const current=index===items.length-1;
    return `<li>${index?'<span class="breadcrumb-separator" aria-hidden="true">/</span>':''}
      <button type="button" data-act="${action}" ${id?`data-id="${id}"`:''}
        ${current?'id="active-breadcrumb" aria-current="page"':''}>${E(label)}</button></li>`;
  }).join('')}</ol></nav>`;
}

const DANYEO_LOGO='./assets/danyeo-logo-horizontal.png?v=2';
const DANYEO_SYMBOL='./assets/danyeo-symbol.png?v=2';
function danyeoNavigation() {
  const stage=journeyStage();
  return `<nav class="danyeo-nav" aria-label="주요 메뉴">
    ${journeyStages.map(([id,label,icon])=>`<button type="button" class="navbtn ${stage===id?'active':''}" id="journey-nav-${id}" data-act="journey-stage" data-id="${id}" ${stage===id?'aria-current="page"':''}>
        <span class="nav-ico" aria-hidden="true">${icon}</span><span>${label}</span>
      </button>`).join('')}
  </nav>`;
}
function syncBadge() {
  if(companionPreview) return '동행자 미리보기';
  return storageFailed?'이 기기 저장 실패':window.DanyeoCloud?.status().badge||'이 기기에 저장했어요';
}
function updateSyncBadge(node) {
  node.textContent=syncBadge();
  node.dataset.syncState=storageFailed?'error':companionPreview?'neutral':window.DanyeoCloud?.status().tone||'neutral';
}
function shell(content) {
  return `<div class="app"${modal&&modal.kind!=='planner-route'?' inert':''}>
    <aside class="sidebar">
      <button class="danyeo-brand" type="button" data-act="home" aria-label="Danyeo 내 여행으로">
        <img class="danyeo-brand-horizontal" src="${DANYEO_LOGO}" alt="Danyeo" width="1024" height="341">
      </button>
      <span class="danyeo-sync-mobile" data-sync-badge role="status">${E(syncBadge())}</span>
      ${danyeoNavigation()}
    </aside>
    <main class="main">
      <div class="topbar danyeo-page-topbar">${page==='home'?'':tripBreadcrumbs()}<span class="danyeo-sync-desktop" data-sync-badge role="status">${E(syncBadge())}</span></div>
      <div class="content">${content}</div>
    </main>
  </div>${modal?(modal.kind==='cover'?coverDialog():modal.kind==='entry-image'?entryImageDialog():modal.kind==='planner-route'?plannerRouteDialog(trip(),modal.date):renderModal()):''}`;
}
const motionTabRows=['.detail-tabs','.planner-view-tabs','.prep-tabs'];
function tabSelectionSnapshot() {
  return motionTabRows.map(selector=>{
    const row=document.querySelector(selector);
    const tab=row?.querySelector('button[aria-pressed="true"]');
    return {id:tab?.dataset?.id,rect:tab?.getBoundingClientRect(),scroll:row?.scrollLeft};
  });
}
function restoreTabSelection(previous) {
  const reduceMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  motionTabRows.forEach((selector,index)=>{
    const row=document.querySelector(selector),tab=row?.querySelector('button[aria-pressed="true"]');
    if(!tab) return;
    const prior=previous[index];
    if(Number.isFinite(prior.scroll)) row.scrollLeft=prior.scroll;
    const bounds=row.getBoundingClientRect();
    let rect=tab.getBoundingClientRect();
    if(rect.right>bounds.right) row.scrollLeft+=rect.right-bounds.right+4;
    else if(rect.left<bounds.left) row.scrollLeft+=rect.left-bounds.left-4;
    rect=tab.getBoundingClientRect();
    if(reduceMotion||!prior.id||prior.id===tab.dataset.id||!rect.width||!prior.rect?.width) return;
    const from=prior.rect.left-rect.left;
    const scale=prior.rect.width/rect.width;
    tab.querySelector('.tab-selection')?.animate?.(
      [{transform:`translateX(${from}px) scaleX(${scale})`},{transform:'none'}],
      {duration:170,easing:'cubic-bezier(.2,.7,.2,1)'}
    );
  });
}
let lastTravelDay;
let modalTrigger,restoreModalFocus;
function rememberModalFocus() {
  const origin=modalTrigger||document.activeElement;
  const menu=origin?.closest?.('.booking-card-menu');
  const trigger=menu?.querySelector('summary')||origin;
  if(!trigger) return ()=>null;
  const {id}=trigger;
  const act=trigger.dataset?.act, item=trigger.dataset?.id;
  const label=menu&&trigger.getAttribute('aria-label');
  return ()=>{
    if(id) return document.getElementById(id);
    if(label) return Array.from(document.querySelectorAll('.booking-card-menu > summary')).find(node=>node.getAttribute('aria-label')===label);
    if(act) return Array.from(document.querySelectorAll('[data-act]')).find(node=>node.dataset.act===act&&node.dataset.id===item);
    return null;
  };
}
const isReadOnlySchedule=!!new URLSearchParams(window.location?.hash?.slice(1)||'').get('share');
function render(){
  if(isReadOnlySchedule) return;
  const boardScroll=document.querySelector('.journey-board-columns')?.scrollLeft||0;
  const previousList=document.querySelector('.journey-board-library ul');
  const libraryScroll=previousList?.scrollTop||0;
  const customModal=modal&&modal.kind!=='planner-route';
  if(customModal&&!restoreModalFocus) restoreModalFocus=rememberModalFocus();
  const previousBudgetChart=budgetChartSnapshot();
  const tabSelection=tabSelectionSnapshot();
  lastTravelDay=localToday();
  const body = page==='settings' ? settingsPage() : page==='calendar' ? calendarPage()
    : page==='stage' ? journeyEmpty()
    : page==='detail'&&trip() ? (trip().status==='wishlist'?wishDetail(trip()):detail()) : home();
  document.getElementById('root').classList.toggle('cloud-readonly',cloudReadOnly);
  document.getElementById('root').innerHTML=shell(body);
  document.querySelectorAll('[data-sync-badge]').forEach(updateSyncBadge);
  const board=document.querySelector('.journey-board-columns');
  if(board) board.scrollLeft=boardScroll;
  const library=document.querySelector('.journey-board-library ul');
  if(library) library.scrollTop=libraryScroll;
  if(cloudReadOnly) applyCloudReadOnlyView();
  if(modal?.after) refreshInsertionBudget();
  restoreTabSelection(tabSelection);
  if(plannerConflict&&(page!=='detail'||tab!=='plan'||trip()?.id!==plannerConflict.tripId)) dismissPlannerConflict();
  refreshPlannerClock();
  animateBudgetChart(previousBudgetChart);
  if(modal?.kind==='planner-route'){
    const dialog=document.getElementById('planner-route-dialog');
    dialog?.showModal?.();
  }else if(modal){
    const target=window.matchMedia?.('(pointer:coarse)').matches?'#modal-title, #cover-title, .entry-image-viewer .close'
      :'#data-form input:not([type=hidden]), #data-form select, #cover-form input, .entry-image-viewer .close';
    (document.querySelector(target)||document.getElementById('modal-title'))?.focus({preventScroll:true});
  }else if(restoreModalFocus){
    const trigger=restoreModalFocus();
    restoreModalFocus=null;
    if(trigger) trigger.focus({preventScroll:true});
    else {
      const heading=document.querySelector('main h1');
      if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
    }
  }
}
const cloudReadActions=new Set(['journey-route-stop','journey-copy','board-date','journey-stage','journey-day','journey-planner','home','settings','calendar','calendar-today','calendar-prev','calendar-next','calendar-day','open','open-today','tab','breadcrumb-tab','overview-booking','compare-flight','compare-hotel','overview-today','booking-summary','jump-booking-section','flight-priority','stay-priority','stay-distance','prep-view','open-entry-image','filter','plan-close-start','plan-open-route','plan-mobile-day','plan-jump-item','open-budget-itinerary','budget-full-view','budget-unit','budget-mode','budget-category','plan-place-filter','schedule-view','day','table-day','export','plan-export','print','close']);
cloudReadActions.add('place-details');
function applyCloudReadOnlyView(){
  const root=document.getElementById('root');
  root?.querySelectorAll('.card-management-menu').forEach(menu=>menu.remove());
  root?.querySelectorAll('[data-act]').forEach(node=>{if(!cloudReadActions.has(node.dataset.act)) node.hidden=true;});
  root?.querySelectorAll('[data-plan-duration],[data-plan-handle],.planner-edit-toggle').forEach(node=>{node.hidden=true;});
  root?.querySelectorAll('.settings-stack,.cover-edit,[data-edit-only],.create-trip').forEach(node=>node.remove());
  root?.querySelectorAll('input,select,textarea').forEach(node=>{if(!node.closest('[data-sync-login]')&&!node.matches('#planner-mobile-date,#place-search,#place-sort,#booking-compare-group,#journey-date,#journey-board-day,#journey-trip')) node.disabled=true;});
}

function journeyEmpty() {
  const label=journeyStages.find(([id])=>id===journeyStage())?.[1];
  return `<div class="intro"><h1 class="h1">${label}</h1></div>
    <section class="panel journey-empty"><h2 class="heading">여행을 선택해 주세요</h2>
    <p class="hint">홈에서 여행을 선택하면 이 화면에서 일정을 볼 수 있어요.</p>
    ${journeyButton('home','내 여행 보기','btn')}</section>`;
}
function detail(){
  const t=trip(),totals=sums(t);
  const {destination,year,facts}=tripDisplayInfo(t);
  const stage=journeyStage();
  const views=tripDetailTabs(t,stage);
  const [activeTab]=activeTripDetailTab(views);
  const expenseTab=managedExpenseTabs.find(category=>category.id===activeTab);
  let body;
  if(activeTab==='today') body=journeyToday(t);
  else if(activeTab==='settlement') body=journeySettlement(t,totals);
  else if(activeTab==='review') body=reviewPage(t);
  else if(activeTab==='flight'||activeTab==='hotel') body=bookingPage(t,activeTab,totals[activeTab]);
  else if(expenseTab) body=expenseTabPage(t,totals,expenseTab);
  else if(activeTab==='plan') body=plans(t);
  else if(activeTab==='prep') body=prepPage(t);
  else body=summary(t,totals);
  return `<div class="journey-detail" data-stage="${stage}">
    <header class="journey-detail-header">
      <div><span class="journey-label">${E([year,destination].filter(Boolean).join(' · '))}</span>
      <h1 class="h1">${E(t.title)}</h1><div class="detail-meta">${tripFacts(facts)}${tripCountdown(t,plannerLocalClock(t).date)}</div></div>
      <div class="journey-detail-controls">
        ${state.trips.length>1?`<label><span class="visually-hidden">여행 전환</span><select class="field" id="journey-trip">${pairsOptions(state.trips.map(row=>[row.id,row.title]),t.id)}</select></label>`:''}
        <button class="btn ghost" data-act="edit-trip">여행 정보 수정</button>
      </div>
    </header>
    ${views.length>1?`<div class="tabs detail-tabs" aria-label="여행 상세 메뉴">${views.map(([id,label])=>`<button class="tab ${activeTab===id?'active':''}" data-act="tab" data-id="${id}" aria-pressed="${activeTab===id}"><span class="tab-selection" aria-hidden="true"></span><span>${label}</span></button>`).join('')}</div>`:''}
    ${body}${journeyAdd(t,activeTab)}
  </div>`;
}
function bookingKeys(kind) {
  return kind==='flight'?['flightGroups','flights']:['staySegments','hotels'];
}
function defaultBookingGroup(t,kind) {
  const base={id:newId(kind+'-group-'),name:'',automatic:true};
  return kind==='flight'?{...base,name:'함께 출발',people:Math.max(1,t.people)}
    :{...base,checkin:t.start,checkout:t.end,audience:''};
}
function stayAudience(value) {
  return String(value||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase().replace(/^(전체|전원|전체 일행)$/,'');
}
function initBookings(t) {
  for(const kind of ['flight','hotel']){
    const [groupKey,itemsKey]=bookingKeys(kind);
    const needsDefaults=!Array.isArray(t[groupKey]);
    const groups=t[groupKey]||=[];
    if(kind==='hotel'&&t.id==='osaka'){
      // Update the two original Kyoto labels in data saved by older files.
      const oldKyotoLabel=/^교토 1박 · 2\/[78]$/;
      for(const group of groups) if(oldKyotoLabel.test(group.name)) group.name='교토 1박';
      for(const item of t[itemsKey]) if(oldKyotoLabel.test(item.segment)) item.segment='교토 1박';
    }
    const legacy=new Map();
    for(const item of t[itemsKey]){
      if(groups.some(group=>group.id===item.groupId)) continue;
      const label=String((kind==='flight'?item.group:item.segment)||'').trim();
      const datesKnown=isDate(item.checkin)&&isDate(item.checkout)&&item.checkin<item.checkout;
      const key=kind==='flight'?label.normalize('NFKC').replace(/\s+/g,' ').toLowerCase()
        :datesKnown?item.checkin+'|'+item.checkout+'|'+stayAudience(item.audience):'legacy|'+label;
      let group=legacy.get(key);
      if(!group){
        group=kind==='flight'
          ?{id:newId('flight-group-'),name:label||'함께 출발',people:Number.isInteger(item.people)&&item.people>0?item.people:Math.max(1,t.people)}
          :{id:newId('hotel-group-'),name:label,checkin:item.checkin||'',checkout:item.checkout||'',audience:String(item.audience||'').trim()};
        groups.push(group);
        legacy.set(key,group);
      }
      item.groupId=group.id;
      if(kind==='flight'&&item.selected&&Number.isInteger(item.people)&&item.people>0) group.people=item.people;
    }
    if(!groups.length&&needsDefaults&&(kind==='flight'||(isDate(t.start)&&isDate(t.end)&&t.start<t.end))) groups.push(defaultBookingGroup(t,kind));
    for(const group of groups){
      const chosen=t[itemsKey].filter(item=>item.groupId===group.id&&item.selected);
      if(chosen.length>1||group.archived){
        if(chosen.length>1&&!group.archived) group.needsReview=true;
        chosen.forEach(item=>item.selected=false);
      }
    }
  }
}
function updateDefaultBookingGroups(t) {
  for(const kind of ['flight','hotel']){
    const [groupKey,itemsKey]=bookingKeys(kind);
    t[groupKey]=t[groupKey].filter(group=>{
      if(!group.automatic||t[itemsKey].some(item=>item.groupId===group.id)) return true;
      if(kind==='flight'){group.people=t.people;return true}
      if(!isDate(t.start)||!isDate(t.end)||t.start>=t.end) return false;
      group.checkin=t.start;
      group.checkout=t.end;
      return true;
    });
  }
  initBookings(t);
}
function getBookingGroups(t,kind) {
  const [groupKey]=bookingKeys(kind);
  const groups=t[groupKey].filter(group=>!group.archived);
  return kind==='hotel'?groups.sort((a,b)=>(a.checkin||'9999').localeCompare(b.checkin||'9999')):groups;
}
function bookingItems(t,kind,groupId) {
  const [,itemsKey]=bookingKeys(kind);
  return t[itemsKey].filter(item=>item.groupId===groupId);
}
function bookingGroupName(group,kind) {
  if(kind==='flight') return group.name;
  return group.name||[group.city,dateRange(group.checkin,group.checkout),nights(group)?nights(group)+'박':''].filter(Boolean).join(' · ');
}
function bookingName(item,kind) {
  return (kind==='flight'?item.carrier:item.name)||(kind==='flight'?'항공편':'숙소');
}
function bookingPriceKnown(item) {
  return Number.isFinite(item?.total)&&item.total>=0;
}
function bookingPrice(item) {
  return bookingPriceKnown(item)?W.money(item.total):'가격 미입력';
}
function stayOverlap(a,b) {
  if(![a.checkin,a.checkout,b.checkin,b.checkout].every(isDate)) return false;
  if(a.checkin>=a.checkout||b.checkin>=b.checkout) return false;
  const first=stayAudience(a.audience),second=stayAudience(b.audience);
  return (!first||!second||first===second)&&a.checkin<b.checkout&&b.checkin<a.checkout;
}
function bookingProgress(t,kind) {
  const groups=getBookingGroups(t,kind);
  const entries=groups.map(group=>{
    const candidates=bookingItems(t,kind,group.id);
    return {group,chosen:candidates.find(item=>item.selected)};
  });
  return {
    entries,
    selected:entries.filter(entry=>entry.chosen).length,
    missingPrices:entries.filter(entry=>entry.chosen&&!bookingPriceKnown(entry.chosen)).length,
    overlaps:kind==='hotel'&&entries.some(({group,chosen},index)=>chosen&&entries.slice(index+1).some(other=>other.chosen&&stayOverlap(group,other.group)))
  };
}

const bookingCompareGroup={flight:'',hotel:''};
const bookingPicks={flight:new Map(),hotel:new Map()};
const openCompareControls=new Set();
const activeFlightPriorities=new Set(['price','stay']);
const activeStayPriorities=new Set(['price','area','breakfast','cancel','distance']);
const stayDistanceFilters=new Map();
const distanceFilters=[1000,5000,10000];
const flightPriorities=[['price','가격'],['stay','현지 체류 시간'],['duration','비행시간'],['late','출발·도착 시각']];
const stayPriorities=[['price','가격'],['area','객실 크기'],['breakfast','조식'],['cancel','무료 취소'],['distance','거리']];

function flightLeg(item,returning=false) {
  const [date,time,arrivalDate,arrivalTime,from,to]=returning
    ?[item.back,item.backTime,item.homeDate,item.homeTime,item.to,item.from]
    :[item.out,item.outTime,item.arrDate,item.arrTime,item.from,item.to];
  const arrivalNote=isDate(arrivalDate)&&arrivalDate!==date
    ?(isDate(date)&&dateDifference(date,arrivalDate)===1?'다음 날 도착':W.date(arrivalDate)+' 도착'):'';
  return {
    time:time||arrivalTime?(time?showTime(time):'미확인')+' → '+(arrivalTime?showTime(arrivalTime):'미확인'):'시간 미확인',
    departure:time?showTime(time):'미확인',
    arrival:arrivalTime?showTime(arrivalTime):'미확인',
    route:[from,to].filter(Boolean).join(' → '),
    date:isDate(date)?W.date(date):'',
    arrivalNote
  };
}
function flightLegMarkup(leg,mark) {
  const dateAndRoute=[leg.date,leg.route].filter(Boolean).join(' · ');
  const time=mark?`${bookingMark(leg.departure,mark.departure)} → ${bookingMark(leg.arrival,mark.arrival)}`:E(leg.time);
  return `<strong class="flight-leg-time">${time}</strong>
    ${dateAndRoute?`<span class="flight-leg-context">${E(dateAndRoute)}</span>`:''}
    ${leg.arrivalNote?`<span class="flight-leg-arrival">${E(leg.arrivalNote)}</span>`:''}`;
}
function flightBaggageKg(item) {
  if(Number.isFinite(item.baggageKg)&&item.baggageKg>=0) return item.baggageKg;
  const legacy=String(item.baggage||'').trim();
  if(legacy==='없음'||legacy==='미포함') return 0;
  const match=legacy.match(/^(?:1\s*인(?:당)?\s*)?(\d+(?:\.\d+)?)\s*kg(?:\s*포함)?$/i);
  return match&&Number.isFinite(Number(match[1]))?Number(match[1]):null;
}
function flightBaggageLabel(item) {
  const weight=flightBaggageKg(item);
  if(weight===null) return item.baggage||'미확인';
  return weight===0?'미포함':`1인 ${weight}kg 포함`;
}
function flightBaggageMark(item){
  const weight=flightBaggageKg(item);
  return weight===null?null:{tone:weight===0?'worse':'better'};
}
function flightBaggageField(data) {
  const weight=flightBaggageKg(data);
  return `<div class="fgroup"><label for="booking-form-baggageKg">위탁수하물</label>
    <div class="booking-baggage-input">
      <span aria-hidden="true">1인</span>
      <input id="booking-form-baggageKg" name="baggageKg" type="number" inputmode="decimal" min="0" step="any"
        value="${weight??''}" aria-describedby="booking-baggage-help">
      <span aria-hidden="true">kg 포함</span>
    </div>
    <small class="hint" id="booking-baggage-help">1인 기준 포함 무게(kg). 미포함이면 0을 입력해 주세요.</small>
    ${weight===null&&data.baggage?`<small class="hint">기존 입력 · ${E(data.baggage)}</small>`:''}
  </div>`;
}
function flightConditionFacts(item) {
  return [
    ['취소·환불 조건',item.cancel||'미확인'],
    ['예약처',item.platform||'미확인']
  ];
}
function bookingFees(item) {
  const labels={included:'포함',partial:'일부 포함',excluded:'별도'};
  return (labels[item.feeIncluded]||'미확인')+(item.feeNote?' · '+item.feeNote:'');
}
function stayCancellation(item) {
  if(item.cancelType==='nonrefundable') return '환불 불가';
  if(isDate(item.freeCancel)&&item.freeCancel<localToday()) return '무료 취소 기한 지남';
  if(isDate(item.freeCancel)) return W.date(item.freeCancel)+'까지 무료 취소';
  return item.cancelType==='free'?'가능 · 기한 미확인':'미확인';
}
function bookingMark(value,mark){
  if(!mark) return ['미확인','미입력','가격 미입력','비교할 금액 없음'].includes(value)
    ?`<span class="booking-compare-unknown">${E(value)}</span>`:E(value);
  return `<span class="booking-compare-mark is-${mark.tone}">${E(value)}${mark.label?`<small>${E(mark.label)}</small>`:''}</span>`;
}
function bookingRanks(items,valueFor,best,worst,higher=false){
  const known=items.map(item=>[item.id,valueFor(item)]).filter(([,value])=>Number.isFinite(value));
  const values=[...new Set(known.map(([,value])=>value))];
  if(values.length<2) return new Map();
  const min=Math.min(...values),max=Math.max(...values);
  return new Map(known.flatMap(([id,value])=>value===(higher?max:min)?[[id,{tone:'better',label:best}]]:
    value===(higher?min:max)?[[id,{tone:'worse',label:worst}]]:[]));
}
function sameQuoteBasis(kind,items,group){
  if(kind==='flight') return new Set(items.map(item=>item.people||group.people)).size===1;
  return items.every(item=>Number.isInteger(item.rooms)&&item.rooms>0)&&new Set(items.map(item=>item.rooms)).size===1;
}
function stayDistance(item,group){
  return group.distanceReference&&item.distanceGroupId===group.id&&item.distanceReference===group.distanceReference&&Number.isInteger(item.distanceMeters)&&item.distanceMeters>=0
    ?item.distanceMeters:null;
}
function stayDistanceLabel(item,group){
  const distance=stayDistance(item,group);
  if(distance===null) return '미확인';
  const length=distance<1000?W.fmt(distance)+'m':Number((distance/1000).toFixed(3))+'km';
  return Number.isInteger(item.walkingMinutes)&&item.walkingMinutes>=0
    ?`도보 ${item.walkingMinutes}분 · ${length}`:length;
}
function stayFactMark(item,label,candidates){
  const expired=isDate(item.freeCancel)&&item.freeCancel<localToday();
  const positive=label==='조식'?item.breakfast==='included':stayFreeCancellation(item);
  const negative=label==='조식'?item.breakfast==='excluded':expired||item.cancelType==='nonrefundable';
  const hasOpposing=candidates.some(other=>other.id!==item.id&&(label==='조식'
    ?(positive?other.breakfast==='excluded':negative&&other.breakfast==='included')
    :(positive?(isDate(other.freeCancel)&&other.freeCancel<localToday())||other.cancelType==='nonrefundable'
      :negative&&stayFreeCancellation(other))));
  if(!hasOpposing) return null;
  if(positive) return {tone:'better',label:label==='조식'?'조식 포함':'무료 취소 가능'};
  if(negative) return {tone:'worse',label:label==='조식'?'조식 미포함':'환불 불가'};
  return null;
}
function flightAirportKey(value){
  return String(value||'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
}
function sameClockAirports(from,to){
  const airports=/서울|인천|김포|부산|김해|제주|도쿄|하네다|나리타|간사이|오사카|후쿠오카|나고야|삿포로|\b(?:icn|gmp|pus|cju|hnd|nrt|kix|itm|fuk|ngo|cts|seoul|incheon|tokyo|osaka|fukuoka)\b/i;
  return airports.test(from)&&airports.test(to);
}
function flightTimestamp(item,back,arrival){
  const departureDate=back?item.back:item.out;
  const departure=itineraryMinute(back?item.backTime:item.outTime);
  const arrivalDate=back?item.homeDate:item.arrDate;
  const landing=itineraryMinute(back?item.homeTime:item.arrTime);
  if(!arrival) return isDate(departureDate)&&departure!==null?Date.parse(departureDate)/60000+departure:null;
  if(landing===null) return null;
  if(isDate(arrivalDate)) return Date.parse(arrivalDate)/60000+landing;
  if(isDate(departureDate)&&departure!==null&&sameClockAirports(item.from||'',item.to||'')){
    return Date.parse(departureDate)/60000+landing+(landing<departure?1440:0);
  }
  return null;
}
function flightDuration(item,back){
  const minutes=back?item.backDuration:item.outDuration;
  if(Number.isInteger(minutes)&&minutes>0) return minutes;
  if(!sameClockAirports(item.from||'',item.to||'')) return null;
  const start=flightTimestamp(item,back,false),end=flightTimestamp(item,back,true);
  return start!==null&&end!==null&&end>start?end-start:null;
}
function durationLabel(minutes){
  if(minutes===null) return '미확인';
  const hours=Math.floor(minutes/60),rest=minutes%60;
  return [hours?hours+'시간':'',rest||!hours?rest+'분':''].filter(Boolean).join(' ');
}
function comparableFlightTimes(items,back,arrival){
  const airport=item=>flightAirportKey((back===arrival?item.from:item.to));
  return new Set(items.map(airport)).size===1&&!!airport(items[0]);
}
function bookingSecondaryPrice(item,kind,group) {
  if(!bookingPriceKnown(item)) return '';
  // Legacy quotes can represent different traveler counts. Preserve their actual quote basis.
  if(kind==='flight') {
    const people=item.people||group.people;
    return people>0?people+'명 기준 · 1인 평균 '+W.money(item.total/people):'';
  }
  const roomNights=item.rooms*nights(group);
  return roomNights>0?'객실 1실·1박 평균 '+W.money(item.total/roomNights):'';
}
function bookingFacts(item,group) {
  const rooms=[item.rooms?item.rooms+'실':'',item.roomType].filter(Boolean).join(' · ');
  return [['위치',item.location||'미확인'],
    ...(group?.distanceReference?[[group.distanceReference+'까지',stayDistanceLabel(item,group)]]:[]),
    ['객실',rooms||'미확인'],['객실 면적',item.area>0?item.area+'㎡':'미확인'],
    ['조식',({included:'포함',excluded:'미포함',partial:'일부 포함'})[item.breakfast]||'미확인'],['무료 취소',stayCancellation(item)]];
}
function bookingDefinitionList(facts,extraClass='',marks=new Map()) {
  return `<dl class="booking-facts${extraClass?' '+extraClass:''}">${facts.map(([label,value])=>`<div><dt>${E(label)}</dt><dd>${bookingMark(value,marks.get(label))}</dd></div>`).join('')}</dl>`;
}
function hotelConditionFacts(item) {
  return [
    ['예약처',item.platform||'미확인'],
    ['취소·환불 조건',item.cancel||'미확인'],
    ['추가 비용',bookingFees(item)]
  ];
}
function bookingCardDetails(t,item,kind,group,managed) {
  const flight=kind==='flight';
  const details=flight?flightConditionFacts(item):hotelConditionFacts(item);
  if(isDate(item.quoteDate)) details.push(['가격 확인일',W.date(item.quoteDate)]);
  if(!flight){
    const roomFacts=[item.stars?item.stars+'성':'',item.area?item.area+'㎡':''].filter(Boolean).join(' · ');
    if(roomFacts) details.push(['성급·면적',roomFacts]);
    const facts=bookingFacts(item,group);
    details.push(...facts.filter(([label])=>['객실','조식'].includes(label)));
    if(bookingPriceKnown(item)&&item.rooms&&nights(group)) details.push(['객실 1실 평균',W.money(item.total/item.rooms)+' · 전체 기간']);
  }
  if(item.memo) details.push(['메모',item.memo]);
  const link=managed?'':extLink(item.link,'예약 사이트 열기');
  const map=flight?'':extLink(safeUrl(item.mapLink)||(item.location?mapSearch(item.name,t,item.location):''),'지도 보기');
  return `<details class="booking-card-details"><summary>상세 조건</summary><div class="booking-details-body">${bookingDefinitionList(details)}
    ${link||map?`<div class="booking-links">${link}${map}</div>`:''}</div></details>`;
}
function bookingChoiceButton(kind,item,fromCard=false) {
  const actionLabel='이 후보 선택';
  const name=E(bookingName(item,kind));
  if(item.selected) return fromCard?'':`<span class="booking-picked" aria-label="${name} 예상 예산에 반영됨">✓ 예산 반영됨</span>`;
  return `<button type="button" class="btn tiny booking-choice${fromCard?' booking-choice-quick':''}" data-act="select-${kind}" data-id="${E(item.id)}"
    aria-label="${name} ${actionLabel}">${actionLabel}</button>`;
}
function reservationState(item){
  return item?.bookingStatus==='booked'
    ?{confirmed:true,tone:'green',label:'예약 확정'}
    :{confirmed:false,tone:'red',label:'예약 진행 중'};
}
function statusTag(label,tone,extra=''){
  const icon={green:'✓',red:'!',orange:'!',blue:'●'}[tone]||'–';
  return `<span class="tag state-tag ${tone}${extra?' '+extra:''}"><span aria-hidden="true">${icon}</span> ${E(label)}</span>`;
}
function bookingCardTags(item) {
  const tags=[
    !item.selected&&!reservationState(item).confirmed?statusTag('후보','neutral'):'',
    item.selected?statusTag('예산 반영됨','blue','booking-selected-tag'):'',
    reservationState(item).confirmed?statusTag('예약 확정','green'):'',
    item.quoteReview?statusTag('가격 재확인','orange'):''
  ].filter(Boolean);
  return tags.length?`<div class="booking-card-tags">${tags.join('')}</div>`:'';
}
function bookingConfirmationAction(kind,item) {
  const state=reservationState(item);
  const label=state.confirmed?'확정 해제':'예약 확정';
  return `<div class="booking-confirmation">
    ${statusTag(state.label,state.tone)}
    <div class="booking-confirmation-actions">
      <button id="booking-confirm-selected-${E(item.id)}" type="button" class="btn${state.confirmed?' ghost':''}"
        data-act="toggle-booking-confirmation" data-id="${E(item.id)}"
        aria-label="${E(bookingName(item,kind))} ${label}">${label}</button>
      <button type="button" class="btn ghost" data-act="select-${kind}" data-id="${E(item.id)}"
        aria-label="${E(bookingName(item,kind))} 예산 반영 해제">예산 반영 해제</button>
    </div>
  </div>`;
}
function bookingCompareButton(kind,group,item,inComparison=false) {
  const compared=bookingPicks[kind].get(group.id)?.has(item.id)||false;
  const id=E(item.id);
  return `<button type="button" id="${inComparison?'booking-picked-toggle-':'booking-compare-'}${id}" class="btn tiny ghost booking-toggle" data-act="compare-${kind}" data-id="${id}" aria-pressed="${compared}" aria-label="${E(bookingName(item,kind))} ${compared?'비교에서 빼기':'비교에 담기'}">${compared?'✓ 비교에 담김':'비교에 담기'}</button>`;
}
function bookingComparePreview(item,kind,group){
  const facts=kind==='flight'
    ?[flightLeg(item),flightLeg(item,true)].map(leg=>[leg.route,leg.date,leg.time].filter(Boolean).join(' · '))
      .concat(flightBaggageLabel(item))
    :[dateRange(group.checkin,group.checkout),item.location||group.city||'위치 미입력',
      stayDistance(item,group)!==null?stayDistanceLabel(item,group):'거리 미입력',stayCancellation(item)];
  return facts.filter(Boolean).map(value=>`<small>${E(value)}</small>`).join('');
}
function bookingCardPrice(item,kind,group,expected=false) {
  const basis=kind==='flight'
    ?(item.people||group.people)+'명 기준'
    :[nights(group)?nights(group)+'박':'',item.rooms?item.rooms+'실':''].filter(Boolean).join(' · ');
  return `<div class="booking-card-price"><span class="booking-price-label">${expected?'예상 총액':'전체 금액'}</span><strong>${bookingMark(bookingPrice(item))}</strong>
    ${basis?`<small>${E(basis)}</small>`:''}</div>`;
}
function bookingCardContent(t,kind,group,item,managed=false) {
  const facts=kind==='flight'
    ?`<dl class="flight-schedule">
        <div><dt>가는 편</dt><dd>${flightLegMarkup(flightLeg(item))}</dd></div>
        <div><dt>오는 편</dt><dd>${flightLegMarkup(flightLeg(item,true))}</dd></div>
        <div><dt>위탁수하물</dt><dd>${bookingMark(flightBaggageLabel(item))}</dd></div>
      </dl>`
    :bookingDefinitionList([
      ['숙박',isDate(group.checkin)&&isDate(group.checkout)?dateRange(group.checkin,group.checkout):'미확인'],
      stayDistance(item,group)!==null?[group.distanceReference+'까지',stayDistanceLabel(item,group)]:['위치',item.location||group.city||'미확인'],
      ['무료 취소',stayCancellation(item)]
    ],'stay-card-facts');
  return facts+bookingCardDetails(t,item,kind,group,managed);
}
function cardActions(name,actions,addedClass=''){
  return `<details class="booking-card-menu card-management-menu${addedClass?' '+addedClass:''}">
    <summary aria-label="${E(name)} 관리 메뉴">⋯</summary>
    <div class="booking-card-menu-options">${actions.map(([label,action,id,extra={}] )=>
      `<button type="button" id="card-action-${extra.scope||'card'}-${E(action)}-${E(id)}" ${extra.danger?'class="booking-delete"':''} data-act="${E(action)}" data-id="${E(id)}"
        aria-label="${E(name)} ${label}">${label}</button>`).join('')}</div>
  </details>`;
}
function bookingCandidateActions(kind,item,scope='candidate'){
  const name=bookingName(item,kind);
  return cardActions(name,[['수정','edit-'+kind,item.id,{scope}],['복제','copy-'+kind,item.id,{scope}],
    ['삭제','delete-'+kind,item.id,{scope,danger:true}]]);
}
function itineraryActions(item,count,scope='day'){
  const movable=count>1;
  return cardActions(item.name,[['수정','edit-itinerary',item.id,{scope}],['이 일정 다음에 추가','insert-itinerary',item.id,{scope}],['이 시간의 일정 교체','replace-itinerary',item.id,{scope}],['복제','copy-itinerary',item.id,{scope}],
    ...(movable?[['순서 이동','plan-position',item.id,{scope}]]:[]),
    ['삭제','delete-itinerary',item.id,{scope,danger:true}]],'planner-mobile-control');
}
function candidatePriceChange(kind,group,item,selected) {
  if(!selected||selected.id===item.id||!bookingPriceKnown(selected)||!bookingPriceKnown(item)) return '';
  const pair=[selected,item];
  const stayFields=['people','checkin','checkout'];
  const sameStay=kind!=='hotel'||stayFields.every(key=>(item[key]||group[key])===(selected[key]||group[key]));
  if(item.quoteReview||selected.quoteReview||!sameStay||!sameQuoteBasis(kind,pair,group)){
    return '<p class="price-change">비교 조건 다름</p>';
  }
  const delta=item.total-selected.total;
  const text=delta?W.money(Math.abs(delta))+(delta>0?' 증가':' 절약'):'동일 금액';
  return `<p class="price-change ${delta>0?'increase':delta<0?'decrease':''}">현재 선택 대비 · ${text}</p>`;
}
function bookingCard(t,kind,group,item,selected,priceRank) {
  const id=E(item.id),name=E(bookingName(item,kind));
  return `<article class="booking-card ds-card ds-card--standard${item.selected?' is-selected':''}" id="booking-card-${id}">
    <header class="booking-candidate-heading"><div><h4>${name}</h4>
      ${kind==='hotel'&&item.location?`<p class="hint">${E(item.location)}</p>`:''}
      ${bookingCardTags(item)}</div>${bookingCandidateActions(kind,item)}</header>
    ${bookingCardPrice(item,kind,group)}
    ${!selected&&priceRank?.tone==='better'?'<p class="price-change decrease">그룹 내 최저가</p>':candidatePriceChange(kind,group,item,selected)}
    ${bookingCardContent(t,kind,group,item)}
    ${group.archived?'':`<div class="booking-card-actions booking-card-primary-actions">
      ${bookingCompareButton(kind,group,item)}${bookingChoiceButton(kind,item,true)}</div>`}
  </article>`;
}
function bookingPriceRanks(kind,items,group){
  const priced=items.filter(item=>bookingPriceKnown(item)&&!item.quoteReview);
  return sameQuoteBasis(kind,priced,group)?bookingRanks(priced,item=>item.total,'최저가','최고가'):new Map();
}
function stayAreaRanks(items,group){
  const measured=items.filter(item=>item.area>0&&item.rooms>0);
  return sameQuoteBasis('hotel',measured,group)?bookingRanks(measured,item=>item.area,'가장 넓어요','가장 좁아요',true):new Map();
}
function stayDistanceRanks(items,group){
  return bookingRanks(items,item=>stayDistance(item,group),'가장 가까워요','가장 멀어요');
}
function stayBookingMarks(item,group,candidates,priceRanks,areaRanks,distanceRanks){
  return new Map([
    ['전체 숙박비',activeStayPriorities.has('price')?priceRanks.get(item.id):null],
    ['객실 면적',activeStayPriorities.has('area')?areaRanks.get(item.id):null],
    [group.distanceReference+'까지',activeStayPriorities.has('distance')?distanceRanks.get(item.id):null],
    ['조식',activeStayPriorities.has('breakfast')?stayFactMark(item,'조식',candidates):null],
    ['무료 취소',activeStayPriorities.has('cancel')?stayFactMark(item,'무료 취소',candidates):null]
  ]);
}
function bookingComparisonMatches(value,other) {
  return typeof value==='object'&&value!==null&&other!==null&&typeof other==='object'
    ?Object.keys(value).every(key=>value[key]===other[key]):value===other;
}
function bookingComparisonFacts(sets,marks=[]) {
  return sets[0].map(([label],index)=>{
    const values=sets.map(facts=>facts[index][1]);
    return {label,values,marks:marks.map(row=>row.get(label)),same:values.every(value=>bookingComparisonMatches(values[0],value))};
  });
}
function bookingComparisonValue(value,mark) {
  return typeof value==='object'&&value!==null?flightLegMarkup(value,mark):bookingMark(value,mark);
}
function bookingComparisonRows(facts) {
  return facts.map(({label,values,marks,same})=>`<tr${same?'':' class="is-different"'}>
    <th scope="row">${E(label)}</th>${values.map((value,index)=>`<td>${bookingComparisonValue(value,marks?.[index])}</td>`).join('')}</tr>`).join('');
}
function bookingComparisonMobile(kind,candidates,primary,conditions){
  const flight=kind==='flight';
  const wide=candidates.length>2;
  const choose=candidates.map(item=>bookingChoiceButton(kind,item)).join('');
  const names=candidates.map(item=>E(bookingName(item,kind)));
  const sections=[
    ['금액',primary.slice(0,2)],
    [flight?'비행 시간':'위치와 객실',primary.slice(2).filter(row=>!['무료 취소','위탁수하물'].includes(row.label))],
    [flight?'수하물과 예약 조건':'취소와 예약 조건',[
      ...primary.slice(2).filter(row=>['무료 취소','위탁수하물'].includes(row.label)),
      ...conditions.sort((a,b)=>Number(b.label==='취소·환불 조건')-Number(a.label==='취소·환불 조건'))
    ]]
  ];
  const rows=facts=>facts.map(({label,values,marks})=>`<div class="booking-mobile-fact"><dt>${E(label)}</dt>
    ${values.map((value,index)=>`<dd><span class="visually-hidden">${names[index]} </span>${bookingComparisonValue(value,marks?.[index])}</dd>`).join('')}</div>`).join('');
  const showFirst=row=>row===primary[0]||row.label==='위탁수하물'||!row.same;
  const same=sections.flatMap(([,facts])=>facts.filter(row=>!showFirst(row)));
  const different=sections.map(([label,facts])=>[label,facts.filter(showFirst)]).filter(([,facts])=>facts.length);
  return `<div class="booking-compare-mobile${wide?' is-wide':''}">
    ${wide?'<p class="hint">옆으로 밀어서 후보를 더 볼 수 있어요.</p>':''}
    <div class="booking-mobile-scroll" ${wide?'tabindex="0" role="region" aria-label="후보 비교표"':''}>
    <div class="booking-mobile-grid" style="--booking-columns:${names.length}">
    <div class="booking-mobile-candidates">${names.map(name=>`<strong>${name}</strong>`).join('')}</div>
    ${different.map(([label,facts])=>`<section><h5>${label}</h5><dl>${rows(facts)}</dl></section>`).join('')}
    ${same.length?`<details><summary>같은 조건 ${same.length}개</summary><dl>${rows(same)}</dl></details>`:''}
    <div class="booking-mobile-picks">${choose}</div>
  </div></div></div>`;
}
function flightComparisonMarks(candidates){
  const ranks=new Map();
  if(activeFlightPriorities.has('duration')){
    for(const [label,back] of [['가는 편 소요 시간',false],['오는 편 소요 시간',true]]){
      ranks.set(label,bookingRanks(candidates,item=>flightDuration(item,back),'최단','최장'));
    }
  }
  for(const criterion of ['stay','late'].filter(key=>activeFlightPriorities.has(key))){
    const stay=criterion==='stay';
    for(const [label,back,arrival,later] of [['가는 편',false,stay,false],['오는 편',true,!stay,true]]){
      if(!comparableFlightTimes(candidates,back,arrival)) continue;
      const event=arrival?'도착':'출발';
      const order=bookingRanks(candidates,item=>flightTimestamp(item,back,arrival),
        (later?'가장 늦은 ':'가장 이른 ')+event,(later?'가장 이른 ':'가장 늦은 ')+event,later);
      const combined=ranks.get(label)||new Map();
      for(const [id,mark] of order) combined.set(id,{...combined.get(id),[arrival?'arrival':'departure']:mark});
      ranks.set(label,combined);
    }
  }
  return ranks;
}
function bookingComparisonTable(kind,group,candidates) {
  const count=candidates.length,id=E(group.id);
  if(count<2) return '';
  const flight=kind==='flight';
  const priceLabel=flight?'전체 금액':'전체 숙박비';
  const priceRanks=flight?activeFlightPriorities.has('price')?bookingPriceRanks(kind,candidates,group):null
    :activeStayPriorities.has('price')?bookingPriceRanks(kind,candidates,group):null;
  const areaRanks=flight||!activeStayPriorities.has('area')?null:stayAreaRanks(candidates,group);
  const distanceRanks=flight||!activeStayPriorities.has('distance')?null:stayDistanceRanks(candidates,group);
  const flightRanks=flight?flightComparisonMarks(candidates):null;
  const marks=candidates.map(item=>{
    const values=flight?new Map([...flightRanks].map(([label,ranks])=>[label,ranks.get(item.id)]))
      :stayBookingMarks(item,group,candidates,priceRanks||new Map(),areaRanks||new Map(),distanceRanks||new Map());
    if(flight) values.set(priceLabel,priceRanks?.get(item.id));
    if(flight) values.set('위탁수하물',flightBaggageMark(item));
    return values;
  });
  const primary=bookingComparisonFacts(candidates.map(item=>[
    [priceLabel,bookingPrice(item)],
    [flight?'1인 평균':'1실·1박 평균',bookingSecondaryPrice(item,kind,group)||'비교할 금액 없음'],
    ...(flight?[['가는 편',flightLeg(item)],['오는 편',flightLeg(item,true)],['위탁수하물',flightBaggageLabel(item)],
      ...(activeFlightPriorities.has('duration')?[['가는 편 소요 시간',durationLabel(flightDuration(item,false))],
        ['오는 편 소요 시간',durationLabel(flightDuration(item,true))]]:[])]
      :bookingFacts(item,group))
  ]),marks);
  const conditions=bookingComparisonFacts(candidates.map(item=>flight?flightConditionFacts(item):hotelConditionFacts(item)));
  const different=primary.filter((row,index)=>index===0||row.label==='위탁수하물'||!row.same);
  const other=primary.filter(row=>!different.includes(row)).concat(conditions);
  const sameBasis=sameQuoteBasis(kind,candidates,group);
  const first=candidates[0],second=candidates[1];
  const difference=count===2&&sameBasis&&bookingPriceKnown(first)&&bookingPriceKnown(second)?Math.abs(first.total-second.total):null;
  const basisNote=flight?'탑승 인원이 달라요. 1인 평균을 확인해 주세요.'
    :candidates.some(item=>!(item.rooms>0))?'객실 수를 입력하면 전체 숙박비를 비교할 수 있어요.':'객실 수가 달라요. 1실·1박 평균을 확인해 주세요.';
  const note=!sameBasis?basisNote:difference===null?'':difference===0?'두 후보의 총액이 같아요.'
    :bookingName(first.total<second.total?first:second,kind)+' 총액이 '+W.money(difference)+' 더 낮아요.';
  const header=`<thead><tr><th scope="col">조건</th>${candidates.map(item=>`<th scope="col">${E(bookingName(item,kind))}</th>`).join('')}</tr></thead>`;
  return `<div class="booking-compare" id="booking-pair-${id}" tabindex="-1" style="--booking-columns:${count}">
    <h4 id="booking-pair-title-${id}">후보 비교</h4>
    ${note?`<p class="hint">${E(note)}</p>`:''}
    <p class="hint booking-pick-hint">선택한 후보는 예상 예산에 반영돼요.</p>
    ${bookingComparisonMobile(kind,candidates,primary,conditions)}
    <div class="booking-compare-desktop"><div class="booking-table-scroll" tabindex="0" role="region" aria-label="후보 비교표"><table class="booking-table" aria-labelledby="booking-pair-title-${id}">
      ${header}
      <tbody>${bookingComparisonRows(different)}</tbody>
      <tfoot><tr><td></td>${candidates.map(item=>`<td>${bookingChoiceButton(kind,item)}</td>`).join('')}</tr></tfoot>
    </table></div>
    <details class="booking-compare-details"><summary id="booking-compare-conditions-${id}">상세 조건 비교</summary>
      <div class="booking-table-scroll" tabindex="0" role="region" aria-label="상세 조건 비교표"><table class="booking-table" aria-labelledby="booking-compare-conditions-${id}">${header}
        <tbody>${bookingComparisonRows(other)}</tbody></table></div>
    </details></div>
  </div>`;
}
function bookingGroupSection(t,kind,group) {
  const flight=kind==='flight';
  const allItems=bookingItems(t,kind,group.id).sort((left,right)=>{
    const leftPrice=bookingPriceKnown(left)?left.total:Infinity;
    const rightPrice=bookingPriceKnown(right)?right.total:Infinity;
    return leftPrice===rightPrice?0:leftPrice-rightPrice;
  });
  const distanceLimit=!flight&&group.distanceReference?stayDistanceFilters.get(group.id)||0:0;
  const picked=bookingPicks[kind].get(group.id);
  const items=distanceLimit?allItems.filter(item=>item.selected||picked?.has(item.id)||
    (stayDistance(item,group)!==null&&stayDistance(item,group)<=distanceLimit)):allItems;
  const id=E(group.id),name=bookingGroupName(group,kind);
  const range=dateRange(group.checkin,group.checkout);
  const context=flight?group.people+'명':[
    group.name&&group.city&&!group.name.includes(group.city)?group.city:'',
    group.name?range+' · '+nights(group)+'박':'',group.audience||'전체 일행'
  ].filter(Boolean).join(' · ');
  const selected=allItems.find(item=>item.selected);
  const clash=!flight&&!group.archived&&!selected&&allItems.length&&selectedStayConflict(t,group);
  const priceRanks=selected?new Map():bookingPriceRanks(kind,allItems,group);
  const count=items.length+'개 후보';
  const groupActions=cardActions(name,[
    ...(group.archived?[]:[['그룹 수정',`edit-${kind}-group`,group.id,{scope:'group'}]]),
    ['그룹 삭제',`delete-${kind}-group`,group.id,{scope:'group',danger:true}]
  ],'booking-group-menu');
  return `<section class="panel booking-section" aria-labelledby="booking-group-${id}">
    <header class="booking-section-head">
      <div><h3 id="booking-group-${id}" tabindex="-1">${E(name)}</h3><p class="hint">${E(context)} · ${count}</p></div>
      <div class="booking-section-actions">${groupActions}</div>
    </header>
    ${clash?`<div class="booking-notice stay-selection-notice"><p>${E(staySelectionMessage(group,clash))}</p>
      <button type="button" class="btn tiny ghost" data-act="edit-hotel-group" data-booking-mode="group" data-id="${id}">투숙 대상 수정</button>
      <button type="button" class="btn tiny ghost" data-act="edit-hotel-group" data-booking-mode="group" data-id="${E(clash.id)}">겹치는 그룹 수정</button>
    </div>`:''}
    ${group.needsReview?'<p class="booking-notice">이 그룹의 기존 선택이 여러 개였어요. 예산에 반영할 후보 하나를 다시 골라 주세요.</p>':''}
    ${items.length?`<div class="booking-cards">${items.map(item=>bookingCard(t,kind,group,item,selected,priceRanks.get(item.id))).join('')}</div>`
      :allItems.length?'<p class="hint booking-empty">이 거리 범위에 해당하는 후보가 없어요. 거리 필터를 넓히거나 전체를 선택해 주세요.</p>'
      :'<p class="hint booking-empty">후보를 추가해 주세요.</p>'}
    ${group.archived?'':`<div class="list-actions" data-edit-only><button type="button" class="btn soft" data-act="add-${kind}" data-id="${id}">＋ 후보 추가</button></div>`}
  </section>`;
}
function selectedFlightSeats(item) {
  const hasSeats=!!(item.outSeat||item.backSeat||item.seat);
  return `<section class="selected-flight-seats" aria-label="좌석">
    <div><h5>좌석</h5>
      ${hasSeats?bookingDefinitionList([['가는 편',item.outSeat||'미입력'],['오는 편',item.backSeat||'미입력'],
        ...(item.seat?[['기존 좌석 메모',item.seat]]:[])]):'<p class="hint">아직 입력한 좌석이 없어요.</p>'}</div>
    <button type="button" class="btn tiny ghost" data-act="edit-flight-seats" data-id="${E(item.id)}" aria-label="${E(bookingName(item,'flight'))} 좌석 ${hasSeats?'수정':'추가'}">좌석 ${hasSeats?'수정':'추가'}</button>
  </section>`;
}
function selectedBookingSummary(t,kind,group,item) {
  const flight=kind==='flight';
  const groupName=bookingGroupName(group,kind);
  const stayDates=`체크인 ${W.date(group.checkin)} · 체크아웃 ${W.date(group.checkout)}`
    +(nights(group)?' · '+nights(group)+'박':'')+' · '+(group.audience||'전체 일행');
  return `<li class="selected-booking" id="selected-${kind}-${E(item.id)}" tabindex="-1">
    <header class="booking-card-heading">
      <div><p class="selected-booking-group">${E(flight?groupName:group.name||group.city||'숙소')}</p>
        <h4>${E(bookingName(item,kind))}</h4>
        ${flight?'':`<p class="selected-stay-dates">${E(stayDates)}</p>`}</div>
      ${bookingCandidateActions(kind,item,'selected')}
    </header>
    ${bookingConfirmationAction(kind,item)}
    <div class="reservation-money">
      ${bookingCardPrice(item,kind,group,true)}
      <div class="booking-payment-line"><span>실제 결제 금액</span><strong>${hasPayment(item)?W.money(item.actualTotal):'미입력'}</strong>
        <button type="button" class="btn tiny ghost" data-act="edit-booking-payment" data-id="${E(item.id)}">${hasPayment(item)?'수정':'입력'}</button></div>
    </div>
    ${extLink(item.link,'예약 사이트 열기','btn tiny ghost booking-provider-link')}
    ${bookingCardContent(t,kind,group,item,true)}
    ${flight?selectedFlightSeats(item):''}
  </li>`;
}
function selectedStayCoverage(t,entries){
  const stays=entries.filter(({chosen})=>chosen);
  const audiences=[...new Set(stays.map(({group})=>stayAudience(group.audience)))];
  if(!stays.length||!isDate(t.start)||!isDate(t.end)) return '';
  const results=[];
  for(const audience of audiences){
    const periods=entries.filter(({group})=>stayAudience(group.audience)===audience&&isDate(group.checkin)&&isDate(group.checkout));
    const start=audience&&periods.length?[t.start,periods.map(({group})=>group.checkin).sort()[0]].sort().at(-1):t.start;
    const end=audience&&periods.length?[t.end,periods.map(({group})=>group.checkout).sort().at(-1)].sort()[0]:t.end;
    const days=dates(start,end).slice(0,-1);
    const ranges=[];
    for(const date of days){
      const count=stays.filter(({group})=>(!stayAudience(group.audience)||stayAudience(group.audience)===audience)
        &&group.checkin<=date&&date<group.checkout).length;
      const type=count===0?'비는 숙박 날짜':count>1?'겹치는 숙박 날짜':'';
      const previous=ranges.at(-1);
      if(type&&previous?.type===type&&dateDifference(previous.last,date)===1) previous.last=date;
      else if(type) ranges.push({type,first:date,last:date});
    }
    const label=stays.find(({group})=>stayAudience(group.audience)===audience)?.group.audience||'전체 일행';
    for(const {type,first,last} of ranges) results.push(`${audiences.length>1?label+' · ':''}${type} ${first===last?W.date(first):dateRange(first,last)}`);
  }
  return results.length?`<ul class="booking-coverage booking-notice">${results.map(issue=>`<li>${E(issue)}</li>`).join('')}</ul>`:'';
}
function bookingTabSummary(t,kind,total) {
  const label=kind==='flight'?'항공권':'숙소';
  const {entries,selected,missingPrices,overlaps}=bookingProgress(t,kind);
  const amount=`<div class="booking-summary-total"><span>예상 예산에 반영된 금액</span><strong>${selected>missingPrices?W.money(total):'—'}</strong><small>전체 금액</small></div>`;
  const summaryButton='<button type="button" class="btn ghost" data-act="booking-summary">여행 요약 보기 →</button>';
  return `<section class="panel booking-summary" aria-labelledby="booking-summary-title">
    <header class="booking-summary-head"><div>
      <h3 id="booking-summary-title" tabindex="-1">선택한 ${label}</h3>
      <p class="hint">${selected?`${entries.length}개 그룹 중 ${selected}개 선택 · 예약 사이트에서 예약을 마친 뒤 확정해 주세요.`:'비교 화면에서 후보를 선택하면 여기에 모여요.'}</p>
    </div></header>
    ${missingPrices?`<p class="booking-notice">가격을 입력하지 않은 ${missingPrices}개 후보는 합계에서 빼고 계산해요.</p>`:''}
    ${overlaps?'<p class="booking-notice">날짜가 겹치는 숙소가 예산에 함께 반영되어 있어요. 선택을 확인해 주세요.</p>':''}
    ${kind==='hotel'?selectedStayCoverage(t,entries):''}
    ${selected?`<ul class="booking-summary-list">${entries.filter(({chosen})=>chosen).map(({group,chosen})=>selectedBookingSummary(t,kind,group,chosen)).join('')}</ul>
    <div class="booking-summary-actions">${amount}${summaryButton}</div>`
      :'<button type="button" class="btn soft" data-act="jump-booking-section" data-id="booking-page-title">후보 보기</button>'}
  </section>`;
}
let stayComboView;
const stayPlanPageSize=8;
const stayOptionPageSize=6;

function tripStayCities(t) {
  return [...new Set(String(t.cities||'').split(/[,，、·ㆍ/→;\n]/).map(city=>city.trim()).filter(Boolean))];
}
function stayGroupCity(t,group) {
  const city=String(group.city||'').trim();
  if(city) return city;
  const cities=tripStayCities(t);
  if(cities.length===1) return cities[0];
  const name=String(group.name||'').normalize('NFKC').toLowerCase();
  return cities.sort((a,b)=>b.length-a.length).find(value=>name.includes(value.normalize('NFKC').toLowerCase()))||'';
}
function stayCityKey(t,group) {
  return stayCityNameKey(stayGroupCity(t,group));
}
function stayCityNameKey(city) {
  return city.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
}
function stayPriceReady(hotel) {
  return bookingPriceKnown(hotel)&&!hotel.quoteReview;
}
function stayOptionScore(hotel) {
  return stayPriceReady(hotel)?[0,hotel.total]:[1,0];
}
function stayFreeCancellation(hotel) {
  if(hotel.cancelType==='nonrefundable') return false;
  if(isDate(hotel.freeCancel)) return hotel.freeCancel>=localToday();
  return hotel.cancelType==='free';
}
function stayScoreOrder(a,b) {
  return a[0]-b[0]||a[1]-b[1];
}
function stayScorePlus(a,b) {
  return [a[0]+b[0],a[1]+b[1]];
}

function makeStayQueue(earlier) {
  const heap=[];
  return {
    get length(){return heap.length;},
    push(value){
      let index=heap.length;
      heap.push(value);
      while(index){
        const parent=Math.floor((index-1)/2);
        if(!earlier(value,heap[parent])) break;
        heap[index]=heap[parent];
        index=parent;
      }
      heap[index]=value;
    },
    pop(){
      const first=heap[0],last=heap.pop();
      if(!heap.length) return first;
      let index=0;
      while(index*2+1<heap.length){
        const left=index*2+1,right=left+1;
        const child=right<heap.length&&earlier(heap[right],heap[left])?right:left;
        if(!earlier(heap[child],last)) break;
        heap[index]=heap[child];
        index=child;
      }
      heap[index]=last;
      return first;
    }
  };
}

// Edges always move forward. Count paths and compute the best remaining cost once,
// then expand only enough paths to fill the requested page.
function rankedStayPaths(graph,start,end,limit) {
  const bestFrom=new Map([[end,{score:[0,0],count:1n}]]);
  const nodes=[...graph.keys()].sort((a,b)=>a<b?1:a>b?-1:0);
  for(const node of nodes){
    if(node===end) continue;
    let count=0n,best;
    for(const edge of graph.get(node)){
      const tail=bestFrom.get(edge.to);
      if(!tail) continue;
      const score=stayScorePlus(edge.score,tail.score);
      if(!best||stayScoreOrder(score,best)<0) best=score;
      count+=tail.count;
    }
    if(count) bestFrom.set(node,{score:best,count});
  }
  const root=bestFrom.get(start);
  if(!root) return {count:0n,paths:[]};
  const queue=makeStayQueue((a,b)=>stayScoreOrder(a.estimate,b.estimate)<0
    ||(stayScoreOrder(a.estimate,b.estimate)===0&&a.edges.length>b.edges.length));
  queue.push({node:start,score:[0,0],estimate:root.score,edges:[]});
  const paths=[];
  while(queue.length&&paths.length<limit){
    const current=queue.pop();
    if(current.node===end){paths.push(current);continue;}
    for(const edge of graph.get(current.node)||[]){
      const next=bestFrom.get(edge.to);
      if(!next) continue;
      const score=stayScorePlus(current.score,edge.score);
      queue.push({node:edge.to,score,estimate:stayScorePlus(score,next.score),edges:[...current.edges,edge]});
    }
  }
  return {count:root.count,paths};
}
function bookingStayGraph(t,groups,audience,filter) {
  const graph=new Map(),itemsByGroup=new Map();
  for(const item of t.hotels){
    if(!itemsByGroup.has(item.groupId)) itemsByGroup.set(item.groupId,[]);
    itemsByGroup.get(item.groupId).push(item);
  }
  for(const group of groups){
    if(stayAudience(group.audience)!==audience||!isDate(group.checkin)||!isDate(group.checkout)
      ||group.checkin<t.start||group.checkout>t.end||group.checkin>=group.checkout) continue;
    const candidates=(itemsByGroup.get(group.id)||[]).filter(item=>filter==='all'||stayFreeCancellation(item))
      .sort((a,b)=>stayScoreOrder(stayOptionScore(a),stayOptionScore(b)));
    if(filter==='free'&&!candidates.length) continue;
    const edge={to:group.checkout,group,city:stayGroupCity(t,group),candidates,score:stayOptionScore(candidates[0])};
    if(!graph.has(group.checkin)) graph.set(group.checkin,[]);
    graph.get(group.checkin).push(edge);
  }
  return graph;
}
function stayRoutes(t,groups,audience,filter,cityKeys,limit) {
  const graph=bookingStayGraph(t,groups,audience,filter);
  if(!cityKeys.length) return rankedStayPaths(graph,t.start,t.end,limit);
  const bits=new Map(cityKeys.map((city,index)=>[city,1n<<BigInt(index)]));
  const full=(1n<<BigInt(bits.size))-1n;
  const expanded=new Map(),masksByDate=new Map([[t.start,new Set([0n])]]);
  const start=t.start+'|0',end=t.end+'|end';
  for(const date of [...graph.keys()].sort()){
    for(const mask of masksByDate.get(date)||[]){
      const edges=[];
      for(const edge of graph.get(date)){
        const cityKey=stayCityNameKey(edge.city);
        if(cityKey&&!bits.has(cityKey)) continue;
        const visited=mask|(bits.get(cityKey)||0n);
        if(edge.to===t.end){
          if(visited===full) edges.push({...edge,to:end});
        }else{
          if(!masksByDate.has(edge.to)) masksByDate.set(edge.to,new Set());
          masksByDate.get(edge.to).add(visited);
          edges.push({...edge,to:edge.to+'|'+visited});
        }
      }
      expanded.set(date+'|'+mask,edges);
    }
  }
  return rankedStayPaths(expanded,start,end,limit);
}
function stayHotelVariants(path,limit) {
  const graph=new Map(path.edges.map(({group,candidates},index)=>[
    index,(candidates.length?candidates:[null]).map(hotel=>({hotel,group,to:index+1,score:stayOptionScore(hotel)}))
  ]));
  return rankedStayPaths(graph,0,path.edges.length,limit);
}
function stayComboScope(t,groups) {
  const audiences=new Map([['','전체 일행']]);
  for(const group of groups){
    const key=stayAudience(group.audience);
    if(key&&!audiences.has(key)) audiences.set(key,group.audience);
  }
  if(stayComboView?.tripId!==t.id||!audiences.has(stayComboView.audience)){
    stayComboView={tripId:t.id,audience:[...audiences.keys()].find(key=>groups.some(group=>stayAudience(group.audience)===key))||'',
      filter:'all',cities:null,routeLimit:stayPlanPageSize,pathKey:'',optionLimit:stayOptionPageSize};
  }
  return audiences;
}
function stayCityOptions(t,groups,audience) {
  const cities=new Map();
  for(const group of groups){
    if(stayAudience(group.audience)!==audience||!isDate(group.checkin)||!isDate(group.checkout)
      ||group.checkin<t.start||group.checkout>t.end||group.checkin>=group.checkout) continue;
    const city=stayGroupCity(t,group);
    if(city) cities.set(stayCityNameKey(city),city);
  }
  return cities;
}
function activeStayCities(t,options) {
  const preferred=(stayComboView.cities||tripStayCities(t).map(stayCityNameKey)).filter(city=>options.has(city));
  return preferred.length?[...new Set(preferred)]:[...options.keys()];
}
function stayRouteLabel(path) {
  const stops=[];
  for(const {city,group} of path.edges){
    const previous=stops.at(-1);
    if(city&&previous?.city===city) previous.nights+=nights(group);
    else stops.push({city,label:city||group.name||'숙소',nights:nights(group)});
  }
  return stops.map(stop=>!stop.city&&/\d+\s*박/.test(stop.label)?stop.label:stop.label+' '+stop.nights+'박').join(' → ');
}
function stayPlanKey(path) {
  return JSON.stringify(path.edges.map(edge=>edge.group.id));
}
function stayVariantPrice(variant) {
  if(!variant.score[0]) return W.money(variant.score[1]);
  return variant.edges.some(edge=>edge.hotel?.quoteReview)?'견적 재확인 필요':'견적 미입력';
}
function stayVariantIsApplied(t,variant) {
  return variant.edges.every(edge=>edge.hotel?.selected)
    &&!t.hotels.some(hotel=>hotel.selected&&!variant.edges.some(edge=>edge.hotel===hotel)
      &&t.staySegments.some(group=>group.id===hotel.groupId&&variant.edges.some(edge=>stayOverlap(edge.group,group))));
}
function stayVariantCard(t,variant,index) {
  const ready=variant.score[0]===0;
  const applied=ready&&stayVariantIsApplied(t,variant);
  const optionId=ready?E(JSON.stringify(variant.edges.map(edge=>[edge.group.id,edge.hotel.id]))):'';
  return `<li class="stay-variant">
    <ul class="stay-variant-legs">${variant.edges.map(({group,hotel})=>`<li>
      <div><span>${E(W.date(group.checkin)+'–'+W.date(group.checkout))} · ${E(bookingGroupName(group,'hotel'))}</span>
      <strong>${hotel?E(bookingName(hotel,'hotel')):'숙소 후보 추가 필요'}</strong></div>
      <b>${stayPriceReady(hotel)?bookingPrice(hotel):hotel?.quoteReview?'견적 재확인':'견적 미입력'}</b>
    </li>`).join('')}</ul>
    <div class="stay-variant-end">
      <div><span class="hint">${index===0&&ready?'추천 조합 · ':''}숙박비 합계</span><strong>${stayVariantPrice(variant)}</strong></div>
      ${ready?`<button class="btn tiny ${applied?'ghost':'soft'}" type="button" data-act="stay-combo-apply" data-id="${optionId}" ${applied?'disabled':''}>${applied?'적용됨':'이 조합 적용'}</button>`:''}
    </div>
  </li>`;
}
function stayRouteCard(t,path,index) {
  const key=stayPlanKey(path),isOpen=stayComboView.pathKey===key;
  const priced=path.score[0]===0;
  const hotels=path.edges.map(edge=>edge.candidates[0]?bookingName(edge.candidates[0],'hotel'):'후보 미등록').join(' · ');
  const dates=path.edges.map(({group})=>W.date(group.checkin)+'–'+W.date(group.checkout)).join(' / ');
  const variants=isOpen?stayHotelVariants(path,stayComboView.optionLimit):null;
  return `<article class="stay-route">
    <button class="stay-route-toggle" id="stay-route-${index}" type="button" data-act="stay-combo-route" data-id="${E(key)}"
      aria-expanded="${isOpen}" aria-controls="stay-options-${index}">
      <span class="stay-route-description"><strong>${E(stayRouteLabel(path))}</strong><small>${E(dates)}</small><small>${E(hotels)}</small></span>
      <span class="stay-route-price"><small>${priced?(index===0?'등록 견적 중 최저가':'조합 최저가'):''}</small>
        <strong>${priced?W.money(path.score[1]):path.edges.some(edge=>edge.candidates[0]?.quoteReview)?'견적 재확인 필요':'견적 미입력'}</strong></span>
      <span class="stay-route-arrow" aria-hidden="true">⌄</span>
    </button>
    <div id="stay-options-${index}" ${isOpen?'':'hidden'}>
      ${variants?`<div class="stay-route-options">
        <p class="hint">${path.edges.every(edge=>edge.candidates.length)?'호텔 조합 '+variants.count.toLocaleString('ko-KR')+'개 · 숙박비 낮은 순':'후보를 등록하면 호텔 조합을 비교할 수 있어요.'}</p>
        <ol class="stay-variant-list">${variants.paths.map((option,optionIndex)=>stayVariantCard(t,option,optionIndex)).join('')}</ol>
        ${variants.count>BigInt(variants.paths.length)?`<button id="stay-options-more" type="button" class="btn tiny ghost" data-act="stay-combo-more-options">호텔 조합 더 보기</button>`:''}
      </div>`:''}
    </div>
  </article>`;
}
function bookingStayRecommendations(t,groups) {
  const audiences=stayComboScope(t,groups);
  const {audience,filter,routeLimit}=stayComboView;
  const hasNights=isDate(t.start)&&isDate(t.end)&&t.start<t.end;
  const cities=stayCityOptions(t,groups,audience),activeCities=activeStayCities(t,cities);
  const {count,paths}=hasNights?stayRoutes(t,groups,audience,filter,activeCities,routeLimit):{count:0n,paths:[]};
  const empty=hasNights
    ?filter==='free'?'전체 날짜에 무료 취소 조건이 있는 후보를 연결할 수 없어요.'
      :`선택한 도시에서 ${W.date(t.start)}부터 ${W.date(t.end)}까지 하루도 빠짐없이 이어지는 숙소 그룹을 추가해 주세요.`
    :'여행 날짜를 정하면 숙박 조합을 비교할 수 있어요.';
  return `<section class="panel stay-combo-panel" aria-labelledby="stay-combo-title">
    <header class="stay-combo-title"><h3 id="stay-combo-title">여행 순서와 숙박 조합</h3>
      <p class="hint">저장한 숙소 그룹으로 여행 전체를 채우는 조합을 찾아요. 합계는 등록한 숙박비 기준이에요.</p></header>
    <div class="stay-combo-controls">
      <div class="stay-combo-filters" role="group" aria-label="숙박 조합 조건">${[['all','전체'],['free','무료 취소 조건']].map(([id,label])=>`
        <button id="stay-combo-filter-${id}" type="button" class="btn tiny ghost" data-act="stay-combo-filter" data-id="${id}" aria-pressed="${filter===id}">${label}</button>`).join('')}</div>
      ${audiences.size>1?`<label class="stay-combo-scope">투숙 대상 <select id="stay-combo-audience">${pairsOptions([...audiences],audience)}</select></label>`:''}
    </div>
    ${cities.size>1?`<div class="stay-city-filters" role="group" aria-label="숙박할 도시"><span>숙박할 도시</span>
      ${[...cities].map(([id,city],index)=>`<button id="stay-combo-city-${index}" class="btn tiny ghost" type="button" data-act="stay-combo-city" data-id="${E(id)}"
        aria-pressed="${activeCities.includes(id)}" ${activeCities.length===1&&activeCities[0]===id?'disabled':''}>${E(city)}</button>`).join('')}
    </div>`:''}
    ${paths.length?`<p class="hint stay-route-count">가능한 숙박 일정 ${count.toLocaleString('ko-KR')}개 · 숙박비 낮은 순</p>
      <div class="stay-route-list">${paths.map((path,index)=>stayRouteCard(t,path,index)).join('')}</div>
      ${count>BigInt(paths.length)?'<button id="stay-routes-more" type="button" class="btn tiny ghost" data-act="stay-combo-more-routes">숙박 일정 더 보기</button>':''}`
      :`<p class="stay-combo-empty hint">${E(empty)}</p>`}
  </section>`;
}
function updateStayComboView(act,id) {
  if(!stayComboView) return;
  let focusId,routeFocus;
  if(act==='stay-combo-filter'&&(id==='all'||id==='free')){
    stayComboView={...stayComboView,filter:id,routeLimit:stayPlanPageSize,pathKey:'',optionLimit:stayOptionPageSize};
    focusId='stay-combo-filter-'+id;
  }else if(act==='stay-combo-audience'){
    stayComboView={...stayComboView,audience:id,cities:null,routeLimit:stayPlanPageSize,pathKey:'',optionLimit:stayOptionPageSize};
    focusId='stay-combo-audience';
  }else if(act==='stay-combo-city'){
    const t=trip(),groups=getBookingGroups(t,'hotel'),options=stayCityOptions(t,groups,stayComboView.audience);
    if(!options.has(id)) return;
    const active=activeStayCities(t,options);
    const next=active.includes(id)?active.filter(city=>city!==id):[...active,id];
    if(!next.length) return;
    stayComboView={...stayComboView,cities:next,routeLimit:stayPlanPageSize,pathKey:'',optionLimit:stayOptionPageSize};
    focusId='stay-combo-city-'+[...options.keys()].indexOf(id);
  }else if(act==='stay-combo-route'){
    routeFocus=[...document.querySelectorAll('[data-act="stay-combo-route"]')].find(button=>button.dataset.id===id)?.id;
    stayComboView={...stayComboView,pathKey:stayComboView.pathKey===id?'':id,optionLimit:stayOptionPageSize};
    focusId=routeFocus;
  }else if(act==='stay-combo-more-routes'){
    focusId='stay-route-'+stayComboView.routeLimit;
    stayComboView.routeLimit+=stayPlanPageSize;
  }else if(act==='stay-combo-more-options'){
    routeFocus=[...document.querySelectorAll('[data-act="stay-combo-route"]')].find(button=>button.dataset.id===stayComboView.pathKey)?.id;
    stayComboView.optionLimit+=stayOptionPageSize;
    focusId='stay-options-more';
  }
  render();
  (document.getElementById(focusId)||document.getElementById(routeFocus))?.focus({preventScroll:true});
}
function applyStayCombination(t,id) {
  let choices;
  try {choices=JSON.parse(id);} catch {return;}
  if(!Array.isArray(choices)||!choices.length||!choices.every(pair=>Array.isArray(pair)&&pair.length===2)) return;
  const groups=getBookingGroups(t,'hotel');
  const {audience,filter}=stayComboView;
  const cities=new Set(activeStayCities(t,stayCityOptions(t,groups,audience)));
  const coveredCities=new Set();
  let nextDate=t.start;
  const picked=[];
  for(const [groupId,hotelId] of choices){
    const group=groups.find(entry=>entry.id===groupId),hotel=t.hotels.find(entry=>entry.id===hotelId&&entry.groupId===groupId);
    if(!group||group.checkin!==nextDate||!isDate(group.checkout)||group.checkout<=nextDate
      ||stayAudience(group.audience)!==audience||!stayPriceReady(hotel)||(filter==='free'&&!stayFreeCancellation(hotel))){
      toast('숙소 그룹이나 견적이 바뀌었어요. 조합을 다시 확인해 주세요.','error');return;
    }
    const city=stayCityKey(t,group);
    if(city) coveredCities.add(city);
    nextDate=group.checkout;
    picked.push({group,hotel});
  }
  if(nextDate!==t.end){toast('여행 전체 날짜가 이어지는 조합을 골라 주세요.','error');return;}
  if(cities.size&&(coveredCities.size!==cities.size||[...coveredCities].some(city=>!cities.has(city)))){
    toast('숙박할 도시를 모두 포함하는 조합을 골라 주세요.','error');return;
  }
  const ids=new Set(picked.map(edge=>edge.hotel.id)),usedGroups=new Set(picked.map(edge=>edge.group.id));
  const affectedGroups=new Set(groups.filter(group=>picked.some(edge=>stayOverlap(edge.group,group))).map(group=>group.id));
  const replaced=t.hotels.filter(hotel=>hotel.selected&&!ids.has(hotel.id)&&affectedGroups.has(hotel.groupId));
  const total=picked.reduce((sum,edge)=>sum+edge.hotel.total,0);
  if(replaced.length&&!confirm(`기존 숙소 선택 ${replaced.length}건을 바꾸고 숙박비 ${W.money(total)}을 여행 요약에 반영할까요?`)) return;
  const next=t.hotels.map(hotel=>{
    if(ids.has(hotel.id)) return {...hotel,selected:true};
    return hotel.selected&&affectedGroups.has(hotel.groupId)?{...hotel,selected:false}:hotel;
  });
  const nextGroups=t.staySegments.map(group=>group.needsReview&&usedGroups.has(group.id)?{...group,needsReview:false}:group);
  if(!commitBookings(t,'hotel',nextGroups,next)){
    toast('브라우저에 저장하지 못했어요. 다시 시도해 주세요.','error');return;
  }
  render();
  focusTripSection('booking-summary-title');
  toast('숙박 조합을 적용했어요. '+W.money(total)+'을 여행 요약에 반영했어요.');
}

function bookingComparePane(t,kind,groups) {
  const group=groups.find(group=>group.id===bookingCompareGroup[kind])||groups[0];
  if(!group) return `<section class="panel booking-comparison-pane" aria-labelledby="booking-compare-title">
    <h3 id="booking-compare-title" tabindex="-1">후보 비교</h3><p class="hint">후보를 추가하면 여기서 비교할 수 있어요.</p></section>`;
  const id=E(group.id),flight=kind==='flight';
  const items=bookingItems(t,kind,group.id);
  const picked=bookingPicks[kind].get(group.id);
  const limit=!flight&&group.distanceReference?stayDistanceFilters.get(group.id)||0:0;
  const chosen=items.filter(item=>picked?.has(item.id)).sort((a,b)=>
    (bookingPriceKnown(a)?a.total:Infinity)-(bookingPriceKnown(b)?b.total:Infinity)||0);
  const selectedCriteria=flightPriorities.filter(([key])=>activeFlightPriorities.has(key)).map(([,label])=>label);
  const criteriaLabel=selectedCriteria.length>1?`${selectedCriteria.length}개 선택`:selectedCriteria[0]||'선택 안 함';
  const controlKey=kind+'-criteria';
  const filters=flight
    ?`<div class="booking-priorities" role="group" aria-label="항공권 비교 기준">${flightPriorities.map(([key,label])=>
        `<button id="flight-priority-${key}" type="button" class="btn tiny ghost" data-act="flight-priority" data-id="${key}" aria-pressed="${activeFlightPriorities.has(key)}">${label}</button>`).join('')}</div>
      <p class="hint">보고 싶은 기준을 여러 개 선택할 수 있어요.</p>
      ${activeFlightPriorities.has('duration')?'<p class="hint">후보 수정에서 항공권에 표시된 소요 시간을 입력할 수 있어요.</p>':''}`
    :`<div class="booking-priorities" role="group" aria-label="숙소 비교 기준">${stayPriorities.map(([key,label])=>
        `<button id="stay-priority-${key}" type="button" class="btn tiny ghost" data-act="stay-priority" data-id="${key}" aria-pressed="${activeStayPriorities.has(key)}">${label}</button>`).join('')}</div>
      <p class="hint">여러 기준을 선택할 수 있어요. 선택한 기준에서 유리한 값은 표시돼요.</p>
      ${activeStayPriorities.has('area')?'<p class="hint">객실 면적은 후보 수정에서 입력해 주세요.</p>':''}
      ${group.distanceReference?`<div class="stay-distance-filter">
        <span class="hint">${E(group.distanceReference)} 기준으로 찾기</span>
        <div class="booking-priorities" role="group" aria-label="숙소 거리 필터">
          ${[[0,'전체'],...distanceFilters.map(distance=>[distance,distance/1000+'km 이내'])].map(([distance,label])=>
            `<button id="stay-distance-${id}-${distance}" class="btn tiny ghost" type="button" data-act="stay-distance" data-id="${id}" data-distance="${distance}" aria-pressed="${limit===distance}">${label}</button>`).join('')}
        </div>
        <button type="button" class="btn tiny ghost" data-act="edit-hotel-group" data-id="${id}" data-booking-mode="distance-reference">기준 장소 변경</button>
      </div>`:`<button type="button" class="btn tiny ghost" data-act="edit-hotel-group" data-id="${id}" data-booking-mode="distance-reference">거리 기준 설정</button>
        <p class="hint">숙소 그룹에 거리 기준 장소를 설정하면 거리별로 후보를 찾을 수 있어요.</p>`}`;
  return `<section class="panel booking-comparison-pane" aria-labelledby="booking-compare-title">
    <h3 id="booking-compare-title" tabindex="-1">후보 비교</h3>
    ${groups.length>1?`<label class="booking-compare-group">비교할 그룹<select id="booking-compare-group">${pairsOptions(groups.map(row=>
      [row.id,bookingGroupName(row,kind)||(flight?'항공편':'숙박')]),group.id)}</select></label>`:''}
    <details class="booking-view-disclosure" data-compare-panel="${controlKey}" ${openCompareControls.has(controlKey)?'open':''}>
      <summary>비교 기준 <span>${flight?E(criteriaLabel):`${activeStayPriorities.size}개 선택 · ${limit?limit/1000+'km 이내':'전체 거리'}`}</span></summary>
      <div class="booking-view-disclosure-body">${filters}</div>
    </details>
    ${items.length?chosen.length?`<div class="booking-current-picks" aria-live="polite">
      <h4>비교에 담은 후보 <span>${chosen.length}개</span></h4>
      <ul class="booking-compare-pick-list">${chosen.map(item=>`<li>
        <div class="booking-current-pick-copy"><strong>${E(bookingName(item,kind))}</strong><small>${E(bookingPrice(item))}</small>${bookingComparePreview(item,kind,group)}</div>
        ${bookingCompareButton(kind,group,item,true)}
      </li>`).join('')}</ul>
    </div>`:'<p class="hint" aria-live="polite">후보 카드에서 비교할 항목을 담아 주세요.</p>':'<p class="hint">후보를 추가해 주세요.</p>'}
    ${chosen.length===1?'<p class="hint">후보 한 개를 담았어요. 두 개부터 나란히 비교해요.</p>':''}
    ${bookingComparisonTable(kind,group,chosen)}
  </section>`;
}
function companionBookingPage(t,kind){
  const flight=kind==='flight';
  const groups=getBookingGroups(t,kind);
  return `<h2 class="heading">${flight?'항공':'숙박'}</h2>${groups.map(group=>{
    const items=bookingItems(t,kind,group.id);
    return `<section class="panel"><h3>${E(bookingGroupName(group,kind))}</h3>
      ${items.map(item=>`<article class="booking-card"><h4>${E(bookingName(item,kind))}</h4>
        ${item.selected?statusTag('선택한 후보','blue'):''}
        ${flight?`<dl class="flight-schedule"><div><dt>가는 편</dt><dd>${flightLegMarkup(flightLeg(item))}</dd></div>
          <div><dt>오는 편</dt><dd>${flightLegMarkup(flightLeg(item,true))}</dd></div></dl>`
          :`<p>${E(dateRange(group.checkin,group.checkout))} · ${E(item.location||group.city||'')}</p>`}
        </article>`).join('')||'<p class="hint">등록한 후보가 없어요.</p>'}</section>`;
  }).join('')||'<p class="hint">등록한 그룹이 없어요.</p>'}`;
}
function bookingPage(t,kind,total) {
  restoreComparison(t);
  if(cloudReadOnly&&t.companionBudget!==true) return companionBookingPage(t,kind);
  const flight=kind==='flight',groups=getBookingGroups(t,kind);
  const progress=bookingProgress(t,kind);
  const [groupKey]=bookingKeys(kind);
  const archived=t[groupKey].filter(group=>group.archived&&bookingItems(t,kind,group.id).length);
  const partySize=groups.reduce((sum,group)=>sum+(group.people||0),0);
  const candidates=`<section class="booking-candidates" aria-label="${flight?'항공권':'숙박'} 후보">
    ${flight&&groups.length&&partySize!==t.people?`<p class="booking-notice">출발 그룹은 총 ${partySize}명이고 여행 인원은 ${t.people}명이에요. 그룹별 탑승 인원을 확인해 주세요.</p>`:''}
    ${groups.map(group=>bookingGroupSection(t,kind,group)).join('')||`<p class="panel hint">${flight?'출발 그룹':'숙소 그룹'}을 먼저 추가해 주세요.</p>`}
    ${archived.length?`<details class="panel booking-archive"><summary>이전 숙박 견적 ${archived.length}개 그룹</summary>
      <p class="hint">이전 날짜의 견적을 새 숙소 그룹에 복제할 수 있어요.</p>
      ${archived.map(group=>bookingGroupSection(t,kind,group)).join('')}</details>`:''}
  </section>`;
  return `<div class="booking-page" id="booking-page">
    <div class="info-row"><h2 class="heading" id="booking-page-title" tabindex="-1">${flight?'항공권':'숙박'}</h2>
      <div class="flexgap booking-page-actions">
        ${progress.selected?`<button type="button" class="btn tiny ghost" data-act="jump-booking-section" data-id="booking-summary-title">선택한 ${flight?'항공권':'숙소'} 보기</button>`:''}
        
      </div></div>
    ${candidates}
    <div class="list-actions" data-edit-only><button type="button" class="btn soft" data-act="add-${kind}-group">＋ ${flight?'출발 그룹 추가':'숙소 그룹 추가'}</button></div>
    ${bookingComparePane(t,kind,groups)}
    ${!flight&&groups.length>1?`<details class="panel booking-view-disclosure" data-compare-panel="stay-combinations" ${openCompareControls.has('stay-combinations')?'open':''}>
      <summary>숙박 조합</summary><div class="booking-view-disclosure-body">${bookingStayRecommendations(t,groups)}</div></details>`:''}
    ${bookingTabSummary(t,kind,total)}
  </div>`;
}

function bookingField(name,label,type,value='',options={}) {
  const id='booking-form-'+name;
  const picker=type==='time'||type==='duration';
  const control=picker?clockField(name,label,value,{...options,id,duration:type==='duration'}):type==='select'? `<select id="${id}" name="${name}" ${options.required?'required':''}>${pairsOptions(options.choices,value)}</select>`
    :type==='textarea'?`<textarea id="${id}" name="${name}" rows="2">${E(value)}</textarea>`
    :`<input id="${id}" name="${name}" type="${type}" value="${E(value)}"
      ${options.required?'required':''} ${options.min!==undefined?'min="'+options.min+'"':''}
      ${options.max!==undefined?'max="'+options.max+'"':''} ${options.step?'step="'+options.step+'"':''}
      ${options.numeric?'data-money-input inputmode="numeric" autocomplete="off"':''}
      ${options.list?'list="'+options.list+'"':''}
      ${options.placeholder?'placeholder="'+E(options.placeholder)+'"':''}
      ${options.hint?'aria-describedby="'+id+'-help"':''}>`;
  return `<div class="fgroup${options.full?' full':''}">${picker?`<span class="clock-field-name">${label}</span>`:`<label for="${id}">${label}</label>`}${options.unit?`<div class="budget-amount-input">${control}<span class="budget-amount-unit" aria-hidden="true">${options.unit}</span></div>`:control}
    ${options.hint?`<small id="${id}-help" class="hint">${options.hint}</small>`:''}</div>`;
}
function bookingFieldset(title,fields) {
  return `<fieldset class="booking-fieldset"><legend>${title}</legend>${fields}</fieldset>`;
}
function formOptionalSection(title,fields,open=false) {
  return `<details class="form-optional" ${open?'open':''}><summary>${E(title)}</summary>
    <div class="form-optional-fields">${fields}</div></details>`;
}
function bookingDistanceFields(group,data){
  const distance=stayDistance(data,group);
  const meters=bookingField('distanceMeters','도보 거리','number',distance??'',{min:0,max:1000000,step:'1',unit:'m'});
  const minutes=bookingField('walkingMinutes','도보 시간','duration',distance===null?'':data.walkingMinutes??'',{min:0,max:1440,defaultMinute:10});
  return `<div class="fgroup full stay-distance-fields">
    <p id="booking-distance-reference" class="hint">${group.distanceReference?E(group.distanceReference)+' 기준으로 지도에서 확인한 값을 입력해 주세요.':'숙소 그룹에서 거리 기준 장소를 먼저 설정해 주세요.'}</p>
    <fieldset id="booking-distance-fields" class="booking-fieldset" data-group="${E(group.id)}" ${group.distanceReference?'':'disabled inert'}>
      <legend>기준 장소까지</legend><div class="form-optional-fields">${meters+minutes}</div>
    </fieldset></div>`;
}
function updateBookingDistance(t,groupId){
  const fieldset=document.getElementById('booking-distance-fields');
  const group=t.staySegments.find(entry=>entry.id===groupId);
  if(!fieldset||!group||fieldset.dataset.group===groupId||!modal) return;
  const meters=fieldset.querySelector('[name="distanceMeters"]'),minutes=fieldset.querySelector('[name="walkingMinutes"]');
  const values=modal.distanceDraft??=new Map();
  values.set(fieldset.dataset.group,[meters.value,minutes.value]);
  const known=stayDistance(modal.data,group);
  [meters.value,minutes.value]=values.get(groupId)||[known??'',known===null?'':modal.data.walkingMinutes??''];
  setClockField(minutes.closest('[data-clock-picker]'),pickerDuration(minutes.value));
  fieldset.dataset.group=groupId;
  fieldset.disabled=!group.distanceReference;
  fieldset.inert=fieldset.disabled;
  document.getElementById('booking-distance-reference').textContent=group.distanceReference
    ?group.distanceReference+' 기준으로 지도에서 확인한 값을 입력해 주세요.'
    :'숙소 그룹에서 거리 기준 장소를 먼저 설정해 주세요.';
}
function bookingCandidateForm(t,kind,data) {
  const flight=kind==='flight';
  const kindLabel=flight?'출발 그룹':'숙소 그룹',groupText=group=>flight?group.name+' · '+group.people+'명'
    :bookingGroupName(group,kind)+(group.name?' · '+dateRange(group.checkin,group.checkout):'')+' · '+(group.audience||'전체 일행');
  const groups=getBookingGroups(t,kind);
  const [groupKey]=bookingKeys(kind);
  const archived=t[groupKey].find(group=>group.id===data.groupId&&group.archived);
  const currentGroup=t[groupKey].find(group=>group.id===data.groupId)||{};
  const choices=[...groups,...(archived?[archived]:[])].map(group=>[group.id,(group.archived?'이전 견적 · ':'')+groupText(group)]);
  const field=(key,label,type='text',options={})=>bookingField(key,label,type,data[key]??'',options);
  const date=(key,label)=>field(key,label,'date');
  const amount=bookingField('total',flight?'예상 그룹 전체 금액':'예상 숙박비','text',bookingPriceKnown(data)?W.fmt(data.total):'',{
    numeric:true,unit:'원',hint:flight?'이 그룹의 총 항공권 금액을 입력해 주세요.':'모든 객실의 전체 숙박 기간 금액을 입력해 주세요.'
  });
  const feeOptions=[['','미확인'],['included','포함'],['partial','일부 포함'],['excluded','별도']];
  const quoteFields=date('quoteDate','가격 확인일')
    +(flight?'':field('feeIncluded','세금·현장 결제비 포함 여부','select',{choices:feeOptions})
      +field('feeNote','추가 비용 메모','text',{placeholder:'예: 숙박세 현장 결제'}));
  const heading=field(flight?'carrier':'name',flight?'항공사 또는 항공권 이름':'숙소 이름','text',{required:true})
    +field('groupId',kindLabel,'select',{choices,required:true});
  const flightLeg=(returning)=>{
    const [departDate,departTime,arrivalDate,arrivalTime]=returning?['back','backTime','homeDate','homeTime']:['out','outTime','arrDate','arrTime'];
    return bookingFieldset(returning?'오는 편':'가는 편',date(departDate,'출발일')+field(departTime,'출발 시간 (현지)','time')
      +date(arrivalDate,'도착일')+field(arrivalTime,'도착 시간 (현지)','time')
      +field(returning?'backDuration':'outDuration','항공권 소요 시간','duration',{min:1,max:4320,defaultMinute:60}));
  };
  const conditions=flight
    ?bookingFieldset('공항',field('from','가는 편 출발 공항')+field('to','가는 편 도착 공항'))
      +flightLeg(false)+flightLeg(true)+bookingFieldset('수하물',flightBaggageField(data))
    :bookingFieldset('객실과 위치',field('location','지역 / 역 이름')+field('roomType','객실 구성','text',{placeholder:'예: 트윈 · 2인 1실'})
      +field('rooms','객실 수','number',{min:1})+field('area','객실 면적 (㎡)','number',{min:0,step:'any'})
      +field('stars','등급 (성급)','number',{min:0,max:5,step:'any'})
      +field('breakfast','조식','select',{choices:[['','미확인'],['included','포함'],['excluded','미포함'],['partial','일부 포함']]}))
      +bookingDistanceFields(currentGroup,data)
      +bookingFieldset('취소와 환불',field('cancelType','무료 취소','select',{choices:[['','미확인'],['free','가능'],['nonrefundable','환불 불가']]}));
  const reservation=field('platform','예약처')+field('link','예약 링크','text',{full:true,placeholder:'https://'})
    +(flight?'':field('mapLink','지도 링크 (선택)','text',{full:true,placeholder:'https://'}))
    +field('memo','메모','textarea',{full:true});
  const priceDetails=quoteFields+(flight?'':date('freeCancel','무료 취소 기한'))+field('cancel','취소·환불 조건','textarea',{full:true});
  return heading+bookingFieldset('가격',amount)
    +formOptionalSection('일정과 상세 조건',conditions,flight&&!!(data.out||data.back))
    +formOptionalSection('결제·예약 정보',actualAmountField(data.actualTotal)+reservation+priceDetails);
}
function bookingEditorContent(t,draft) {
  const {bookingKind:kind,bookingMode:mode,data,id}=draft,flight=kind==='flight';
  const label=flight?'출발 그룹':'숙소 그룹';
  if(mode==='distance-reference') return {
    title:'거리 기준 장소',fields:bookingField('distanceReference','기준 장소','text',data.distanceReference,{placeholder:'예: 중앙역',hint:'같은 기준 장소까지의 도보 거리를 비교해요.',full:true}),canDelete:false
  };
  if(mode==='distance-measure') return {
    title:'도보 거리 입력',description:bookingName(data,kind),fields:bookingDistanceFields(t.staySegments.find(group=>group.id===data.groupId)||{},data),canDelete:false
  };
  if(mode==='payment') return {title:'실제 결제 금액',description:bookingName(data,kind),fields:actualAmountField(data.actualTotal),canDelete:false};
  if(mode==='seats'){
    return {title:'좌석 정보',
      description:bookingName(data,'flight'),
      fields:bookingField('outSeat','가는 편 좌석','text',data.outSeat,{placeholder:'예: 34D, 34E'})
        +bookingField('backSeat','오는 편 좌석','text',data.backSeat,{placeholder:'예: 31D, 31E'})
        +(data.seat?bookingField('seat','기존 좌석 메모','textarea',data.seat,{full:true}):'')};
  }
  if(mode==='group'){
    const fields=flight?bookingField('name','그룹 이름','text',data.name,{required:true,placeholder:'예: 오전 출발'})
      +bookingField('people','탑승 인원','number',data.people,{required:true,min:1,max:100})
      :bookingField('city','도시','text',stayGroupCity(t,data),{list:'booking-stay-cities'})
      +`<datalist id="booking-stay-cities">${tripStayCities(t).map(city=>`<option value="${E(city)}"></option>`).join('')}</datalist>`
      +bookingField('name','숙박 구간 이름 (선택)','text',data.name,{placeholder:'예: 하카타 첫 숙소'})
      +bookingField('checkin','체크인','date',data.checkin,{required:true})+bookingField('checkout','체크아웃','date',data.checkout,{required:true})
      +bookingField('audience','투숙 대상 (선택)','text',data.audience,{placeholder:'예: 선발팀, 후발팀',hint:'한 그룹에 한 팀 이름을 입력해 주세요. 같은 날짜에 팀별 숙소를 고르려면 각 그룹에 다른 투숙 대상을 지정하세요. 비워두면 전체 일행으로 적용돼요.'})
      +bookingField('distanceReference','거리 비교 기준 (선택)','text',data.distanceReference,{placeholder:'예: 중앙역',hint:'같은 기준 장소까지의 도보 거리를 비교해요.',full:true});
    return {title:label+(id?' 수정':' 추가'),fields,
      canDelete:!!id};
  }
  return {title:(flight?'항공권':'숙소')+(draft.copied?' 후보 복제':id?' 후보 수정':' 후보 추가'),
    description:data.quoteReview?'날짜 또는 인원이 바뀌었어요. 조건과 새 견적을 확인한 뒤 저장해 주세요.':'',
    fields:bookingCandidateForm(t,kind,data),canDelete:!!id};
}
function unusedDefaultStayGroup(t) {
  const groups=getBookingGroups(t,'hotel');
  const group=groups[0];
  return groups.length===1&&group.automatic&&!bookingItems(t,'hotel',group.id).length?group:null;
}
function openBookingEditor(t,kind,mode,id) {
  const [groupKey,itemsKey]=bookingKeys(kind);
  const flight=kind==='flight',groups=getBookingGroups(t,kind);
  const group=t[groupKey].find(entry=>entry.id===id);
  if(mode==='distance-reference'||mode==='distance-measure'){
    const data=mode==='distance-reference'?group:t[itemsKey].find(item=>item.id===id);
    if(!data) return;
    modal={kind:'booking',bookingKind:kind,bookingMode:mode,id,data:structuredClone(data)};
    render();
    return;
  }
  if(mode==='group'){
    const last=groups.at(-1);
    const defaultStay=!flight&&!id&&unusedDefaultStayGroup(t);
    const data=group?structuredClone(group):flight?{name:'',people:Math.max(1,t.people-groups.reduce((sum,entry)=>sum+entry.people,0))}
      :{name:'',audience:'',checkin:defaultStay?.checkin||(last?(last.checkout<t.end?last.checkout:''):t.start),checkout:t.end};
    modal={kind:'booking',bookingKind:kind,bookingMode:mode,id:group?.id,data};
  }else{
    const item=t[itemsKey].find(entry=>entry.id===id);
    const sourceGroup=t[groupKey].find(entry=>entry.id===item?.groupId);
    const copying=mode==='copy';
    if(mode!=='add'&&!item) return;
    const target=copying&&sourceGroup?.archived?groups[0]:sourceGroup||group||groups[0];
    if(!target||(!item&&target.archived)){toast(flight?'출발 그룹을 먼저 추가해 주세요.':'숙소 그룹을 먼저 추가해 주세요.','error');return;}
    const data=item?structuredClone(item):{};
    data.groupId=target.id;
    if(copying){
      data.bookingStatus='';
      delete data.actualTotal;
      if(sourceGroup?.archived){delete data.total;delete data.quoteDate;data.quoteReview=true;}
    }
    modal={kind:'booking',bookingKind:kind,bookingMode:'candidate',id:mode==='edit'?item.id:null,data,copied:copying};
  }
  render();
}
function bookingSelectionImpact(item,kind) {
  if(!item?.selected) return '';
  return bookingPriceKnown(item)?'예상 경비에서 '+W.money(item.total)+'이 빠져요.'
    :(kind==='flight'?'항공권':'숙소')+' 선택이 해제돼요.';
}
function bookingFormError(text) {
  document.getElementById('form-error').textContent=text;
}
function commitBookings(t,kind,groups,items) {
  const [groupKey,itemsKey]=bookingKeys(kind);
  const previousGroups=t[groupKey],previousItems=t[itemsKey];
  t[groupKey]=groups;
  t[itemsKey]=items;
  if(save()) return true;
  t[groupKey]=previousGroups;
  t[itemsKey]=previousItems;
  return false;
}
function finishBookingEditor(t,kind,groups,items,message,afterCommit) {
  if(!commitBookings(t,kind,groups,items)){bookingFormError('브라우저에 저장하지 못했어요. 다시 시도해 주세요.');return false;}
  afterCommit?.();
  modal=null;
  render();
  toast(message);
  return true;
}
function submitBookingEditor(t,form) {
  const {bookingKind:kind,bookingMode:mode,id}=modal;
  const [groupKey,itemsKey]=bookingKeys(kind),groups=t[groupKey],items=t[itemsKey];
  const fields=Object.fromEntries(new FormData(form).entries());
  for(const key of Object.keys(fields)) fields[key]=fields[key].trim();
  if(mode==='distance-reference'){
    const group=groups.find(entry=>entry.id===id);
    if(!group){bookingFormError('숙소 그룹을 찾을 수 없어요.');return;}
    if((group.distanceReference||'')!==fields.distanceReference) stayDistanceFilters.delete(id);
    finishBookingEditor(t,kind,groups.map(entry=>entry===group?{...entry,distanceReference:fields.distanceReference}:entry),items,'거리 기준 장소를 저장했어요.');
    return;
  }
  if(mode==='distance-measure'){
    const item=items.find(entry=>entry.id===id);
    const group=item&&groups.find(entry=>entry.id===item.groupId);
    if(!group?.distanceReference){bookingFormError('먼저 거리 기준 장소를 설정해 주세요.');return;}
    const rawMeters=fields.distanceMeters||'',rawTime=fields.walkingMinutes||'';
    const meters=Number(rawMeters),minutes=Number(rawTime);
    if((rawMeters&&(!Number.isInteger(meters)||meters<0||meters>1000000))||(rawTime&&(!rawMeters||!Number.isInteger(minutes)||minutes<0||minutes>1440))){
      bookingFormError('도보 거리와 시간을 확인해 주세요.');return;
    }
    const updated={...item};
    for(const key of ['distanceMeters','walkingMinutes','distanceReference','distanceGroupId']) delete updated[key];
    if(rawMeters) Object.assign(updated,{distanceMeters:meters,distanceReference:group.distanceReference,distanceGroupId:group.id,
      ...(rawTime?{walkingMinutes:minutes}:{})});
    finishBookingEditor(t,kind,groups,items.map(entry=>entry===item?updated:entry),'도보 거리를 저장했어요.');
    return;
  }
  if(mode==='payment'){
    const item=items.find(candidate=>candidate.id===id&&candidate.selected);
    if(!item){bookingFormError('선택한 예약에서 결제 금액을 입력해 주세요.');return;}
    const total=fields.actualTotal?parseBudgetAmount(fields.actualTotal):null;
    if(total!==null&&!Number.isSafeInteger(total)){bookingFormError('실제 결제 금액을 원 단위 숫자로 입력해 주세요.');return;}
    const updated={...item};
    if(total===null) delete updated.actualTotal;
    else updated.actualTotal=total;
    finishBookingEditor(t,kind,groups,items.map(candidate=>candidate===item?updated:candidate),'결제 금액을 저장했어요.');
    return;
  }
  if(mode==='seats'){
    const item=items.find(candidate=>candidate.id===id&&candidate.selected);
    if(!item){bookingFormError('선택한 항공권에서 좌석을 입력해 주세요.');return;}
    const updated={...item,outSeat:fields.outSeat||'',backSeat:fields.backSeat||''};
    if('seat' in fields) updated.seat=fields.seat;
    finishBookingEditor(t,kind,groups,items.map(candidate=>candidate.id===id?updated:candidate),'좌석을 저장했어요.');
    document.getElementById('selected-flight-'+id)?.querySelector('[data-act="edit-flight-seats"]')?.focus({preventScroll:true});
    return;
  }
  if(mode==='group'){
    const flight=kind==='flight';
    const oldGroup=groups.find(group=>group.id===id)||(!flight&&!id?unusedDefaultStayGroup(t):null);
    const groupId=oldGroup?.id||newId(kind+'-group-');
    const group={...oldGroup,...fields,id:groupId,automatic:false};
    if(flight){
      group.people=Number(group.people);
      if(!group.name||!Number.isInteger(group.people)||group.people<1||group.people>100){
        bookingFormError('그룹 이름과 탑승 인원을 확인해 주세요.');return;
      }
    }else{
      if(!isDate(group.checkin)||!isDate(group.checkout)||group.checkin>=group.checkout){
        bookingFormError('체크아웃은 체크인 이후 날짜로 선택해 주세요.');return;
      }
      const city=stayGroupCity(t,group),cityKey=stayCityKey(t,group);
      const sameDates=groups.filter(other=>other.id!==groupId&&!other.archived
        &&other.checkin===group.checkin&&other.checkout===group.checkout&&stayAudience(other.audience)===stayAudience(group.audience));
      if(sameDates.some(other=>!cityKey||!stayCityKey(t,other)||stayCityKey(t,other)===cityKey)){
        bookingFormError('같은 날짜와 투숙 대상의 그룹이 있어요. 팀별로 묵는다면 다른 투숙 대상을 입력해 주세요. 같은 팀이라면 기존 그룹에 후보를 추가해 주세요.');return;
      }
      group.city=city;
    }
    const oldCity=!flight&&oldGroup&&stayCityKey(t,oldGroup);
    const cityChanged=oldCity&&oldCity!==stayCityKey(t,group);
    const changed=!!oldGroup&&(flight?oldGroup.people!==group.people
      :oldGroup.checkin!==group.checkin||oldGroup.checkout!==group.checkout||cityChanged);
    const audienceChanged=oldGroup&&!flight&&stayAudience(oldGroup.audience)!==stayAudience(group.audience);
    if(audienceChanged&&!changed&&items.some(item=>item.groupId===id&&item.selected)){
      const clash=selectedStayConflict(t,group);
      if(clash){bookingFormError(staySelectionMessage(group,clash));return;}
    }
    const chosen=changed&&items.find(item=>item.groupId===id&&item.selected);
    if(chosen&&!confirm('그룹의 조건을 바꿀까요? '+bookingSelectionImpact(chosen,kind))) return;
    const nextItems=items.map(item=>{
      if(item.groupId!==id) return item;
      const context=flight?{group:group.name}:{segment:group.name,checkin:group.checkin,checkout:group.checkout,audience:group.audience};
      return {...item,...context,...(changed?{selected:false,quoteReview:true,bookingStatus:''}:{})};
    });
    const nextGroups=oldGroup?groups.map(entry=>entry.id===groupId?group:entry):[...groups,group];
    if(!flight&&(oldGroup?.distanceReference||'')!==(group.distanceReference||'')) stayDistanceFilters.delete(groupId);
    finishBookingEditor(t,kind,nextGroups,nextItems,flight?'출발 그룹을 저장했어요.':'숙소 그룹을 저장했어요.');
    return;
  }
  const target=groups.find(group=>group.id===fields.groupId);
  const old=items.find(item=>item.id===id);
  const flight=kind==='flight';
  const name=flight?fields.carrier:fields.name;
  if(!target||(target.archived&&target.id!==old?.groupId)||!name){
    bookingFormError('후보 이름과 '+(flight?'출발 그룹':'숙소 그룹')+'을 확인해 주세요.');return;
  }
  if(fields.total){
    fields.total=parseBudgetAmount(fields.total);
    if(!Number.isSafeInteger(fields.total)){bookingFormError('전체 금액을 원 단위 숫자로 입력해 주세요.');return;}
  }else delete fields.total;
  if(fields.actualTotal){
    fields.actualTotal=parseBudgetAmount(fields.actualTotal);
    if(!Number.isSafeInteger(fields.actualTotal)){bookingFormError('실제 결제 금액을 원 단위 숫자로 입력해 주세요.');return;}
  }else delete fields.actualTotal;
  if(!flight){
    for(const key of ['rooms','stars','area']){
      if(!fields[key]) delete fields[key];
      else fields[key]=Number(fields[key]);
    }
    if(('rooms' in fields&&(!Number.isInteger(fields.rooms)||fields.rooms<1))||
      ('stars' in fields&&(!Number.isFinite(fields.stars)||fields.stars<0||fields.stars>5))||
      ('area' in fields&&(!Number.isFinite(fields.area)||fields.area<0))){
      bookingFormError('객실 수, 성급, 면적을 확인해 주세요.');return;
    }
  }
  if(flight&&fields.baggageKg){
    fields.baggageKg=Number(fields.baggageKg);
    if(!Number.isFinite(fields.baggageKg)||fields.baggageKg<0){
      bookingFormError('위탁수하물 무게는 0kg 이상으로 입력해 주세요.');return;
    }
  }
  if(flight&&isDate(fields.out)&&isDate(fields.back)&&fields.back<fields.out){
    bookingFormError('오는 편 출발일을 가는 편 출발일 이후로 선택해 주세요.');return;
  }
  const ranges=flight?[['outDuration',1,4320],['backDuration',1,4320]]:[['distanceMeters',0,1000000],['walkingMinutes',0,1440]];
  for(const [key,min,max] of ranges){
    if(!fields[key]){delete fields[key];continue;}
    const amount=Number(fields[key]);
    if(!Number.isInteger(amount)||amount<min||amount>max){
      bookingFormError(flight?'항공권 소요 시간을 분 단위로 확인해 주세요.':'도보 거리와 시간을 확인해 주세요.');return;
    }
    fields[key]=amount;
  }
  if(!flight&&'walkingMinutes' in fields&&!('distanceMeters' in fields)){
    bookingFormError('도보 시간과 함께 기준 장소까지의 거리를 입력해 주세요.');return;
  }
  if(fields.link){
    const link=safeUrl(fields.link);
    if(!link){bookingFormError('예약 링크의 주소를 확인해 주세요.');return;}
    fields.link=link;
  }
  if(!flight&&fields.mapLink){
    const mapLink=safeUrl(fields.mapLink);
    if(!mapLink){bookingFormError('지도 링크의 주소를 확인해 주세요.');return;}
    fields.mapLink=mapLink;
  }
  const moved=!!old&&old.groupId!==target.id;
  if(old?.selected&&moved&&!confirm('선택한 후보를 다른 '+(flight?'출발 그룹':'숙소 그룹')+'으로 옮길까요? '+bookingSelectionImpact(old,kind))) return;
  if(moved&&flight&&old.people!==target.people&&fields.total===old.total){
    if(!confirm('탑승 인원이 달라져요. 입력한 금액이 새 그룹의 전체 금액인지 확인했나요?')) return;
  }
  if(moved&&!flight&&fields.total!==undefined&&fields.total===old.total&&(old.checkin!==target.checkin||old.checkout!==target.checkout)){
    if(!confirm('숙박 날짜가 달라져요. 입력한 금액이 새 그룹의 전체 금액인지 확인했나요?')) return;
  }
  const context=flight?{group:target.name,people:old&&!moved&&!old.quoteReview?(old.people||target.people):target.people}
    :{segment:target.name,checkin:target.checkin,checkout:target.checkout,audience:target.audience};
  const candidate={...old,...fields,...context,id:id||newId(kind+'-'),selected:!!old?.selected&&!moved};
  const reservationFields=flight
    ?['carrier','from','to','out','outTime','arrDate','arrTime','back','backTime','homeDate','homeTime']
    :['name','location','roomType','rooms'];
  if(old?.bookingStatus==='booked'&&!moved&&reservationFields.some(key=>(candidate[key]??'')!==(old[key]??''))){
    if(!confirm('예약 정보가 바뀌었어요. 확정을 풀고 변경 내용을 저장할까요?')) return;
    candidate.bookingStatus='';
  }
  if(moved) candidate.bookingStatus='';
  delete candidate.quoteReview;
  if(flight&&'baggageKg' in fields){
    const previous=old||modal.data;
    if(fields.baggageKg==='') delete candidate.baggageKg;
    if(fields.baggageKg!==''||flightBaggageKg(previous)!==null) delete candidate.baggage;
    else if(previous.baggage) candidate.baggage=previous.baggage;
  }
  if(!('total' in fields)) delete candidate.total;
  if(!('actualTotal' in fields)) delete candidate.actualTotal;
  if(!flight) for(const key of ['rooms','stars','area']) if(!(key in fields)) delete candidate[key];
  if(flight){
    for(const key of ['outDuration','backDuration']) if(!(key in fields)) delete candidate[key];
  }else if(target.distanceReference&&'distanceMeters' in fields){
    candidate.distanceReference=target.distanceReference;
    candidate.distanceGroupId=target.id;
    if(!('walkingMinutes' in fields)) delete candidate.walkingMinutes;
  }else{
    for(const key of ['distanceMeters','walkingMinutes','distanceReference','distanceGroupId']) delete candidate[key];
  }
  const nextItems=id?items.map(item=>item.id===id?candidate:item):[...items,candidate];
  const wasPriced=bookingPriceKnown(old),isPriced=bookingPriceKnown(candidate);
  let message='후보를 저장했어요.';
  if(moved&&old.selected) message='후보를 옮겼어요. 예산에 넣을 후보를 다시 선택해 주세요.';
  else if(candidate.selected&&old.total!==candidate.total){
    message=!isPriced?'가격을 비웠어요. 이 후보를 합계에서 뺐어요.':!wasPriced?bookingPrice(candidate)+'을 예산에 반영했어요.'
      :'예상 경비가 '+W.money(Math.abs(candidate.total-old.total))+(candidate.total>old.total?' 늘었어요.':' 줄었어요.');
  }
  finishBookingEditor(t,kind,groups,nextItems,message,moved?()=>{
    for(const picked of bookingPicks[kind].values()) picked.delete(id);
    rememberComparison(t);
  }:undefined);
}
function deleteBooking(t,kind,id,removeGroup=false) {
  const [groupKey,itemsKey]=bookingKeys(kind),groups=t[groupKey],items=t[itemsKey];
  const target=removeGroup?groups.find(group=>group.id===id):items.find(item=>item.id===id);
  if(!target) return;
  const removed=removeGroup?items.filter(item=>item.groupId===id):[target];
  const name=removeGroup?bookingGroupName(target,kind):bookingName(target,kind);
  const confirmation=[`‘${name}’${removeGroup?' 그룹을':' 후보를'} 삭제할까요?`];
  if(removeGroup&&removed.length) confirmation.push(`그룹 안의 후보 ${removed.length}개도 삭제돼요.`);
  const chosen=removed.filter(item=>item.selected);
  if(chosen.length===1) confirmation.push(bookingSelectionImpact(chosen[0],kind));
  else if(chosen.length>1){
    const total=chosen.filter(bookingPriceKnown).reduce((sum,item)=>sum+item.total,0);
    confirmation.push(`선택한 후보 ${chosen.length}개의 예상 경비 ${W.money(total)}이 빠져요.`);
  }
  if(!confirm(confirmation.join(' '))) return;
  const removedIds=new Set(removed.map(item=>item.id));
  const nextGroups=removeGroup?groups.filter(group=>group.id!==id):groups;
  const nextItems=items.filter(item=>!removedIds.has(item.id));
  if(!commitBookings(t,kind,nextGroups,nextItems)){
    const message='브라우저에 저장하지 못했어요. 다시 시도해 주세요.';
    if(modal?.kind==='booking') bookingFormError(message);
    else toast(message,'error');
    return;
  }
  for(const [groupId,picked] of bookingPicks[kind]){
    if(removeGroup&&groupId===id) bookingPicks[kind].delete(groupId);
    else for(const removedId of removedIds) picked.delete(removedId);
  }
  rememberComparison(t);
  modal=null;
  render();
  const heading=removeGroup?'booking-page-title':'booking-group-'+target.groupId;
  document.getElementById(heading)?.focus({preventScroll:true});
  toast(removeGroup?'그룹을 삭제했어요.':'후보를 삭제했어요.');
}
function deleteBookingEditor(t) {
  const {bookingKind:kind,bookingMode:mode,id}=modal;
  if(id&&['group','candidate'].includes(mode)) deleteBooking(t,kind,id,mode==='group');
}
function selectedStayConflict(t,group) {
  return getBookingGroups(t,'hotel').find(other=>other.id!==group.id&&stayOverlap(group,other)
    &&t.hotels.some(stay=>stay.groupId===other.id&&stay.selected));
}
function staySelectionMessage(group,other) {
  const name=bookingGroupName(other,'hotel');
  const overlap=dateRange(group.checkin>other.checkin?group.checkin:other.checkin,
    group.checkout<other.checkout?group.checkout:other.checkout);
  return `${overlap}에 ‘${name}’(${other.audience||'전체 일행'}) 숙소가 선택돼 있어요. 팀별로 묵는다면 각 그룹의 투숙 대상을 지정해 주세요.`;
}
function selectBooking(t,kind,id) {
  const [groupKey,itemsKey]=bookingKeys(kind),groups=t[groupKey],items=t[itemsKey];
  const item=items.find(candidate=>candidate.id===id);
  if(!item) return;
  const group=getBookingGroups(t,kind).find(entry=>entry.id===item.groupId);
  if(!group) return;
  const choosing=!item.selected;
  if(!choosing&&!confirm('‘'+bookingName(item,kind)+'’ 예산 반영을 해제할까요? '+bookingSelectionImpact(item,kind)
    +(reservationState(item).confirmed?' 예약 확정 기록은 후보 카드에 남아요.':''))) return;
  if(choosing&&item.quoteReview){toast('후보 수정에서 현재 조건과 가격을 확인한 뒤 선택해 주세요.','error');return;}
  if(choosing&&kind==='hotel'){
    const clash=selectedStayConflict(t,group);
    if(clash){toast(staySelectionMessage(group,clash),'error');return;}
  }
  const prior=items.find(candidate=>candidate.groupId===group.id&&candidate.selected);
  if(choosing&&reservationState(prior).confirmed&&!confirm('이미 확정한 예약이 있어요. 이 후보로 선택을 바꾸면 예상 예산도 바뀌어요. 계속할까요?')) return;
  const nextItems=items.map(candidate=>candidate.groupId===group.id?{...candidate,selected:choosing&&candidate.id===id}:candidate);
  const nextGroups=choosing&&group.needsReview?groups.map(entry=>entry.id===group.id?{...entry,needsReview:false}:entry):groups;
  if(!commitBookings(t,kind,nextGroups,nextItems)){toast('브라우저에 저장하지 못했어요. 다시 시도해 주세요.','error');return;}
  let tone='success';
  let message=choosing?'예산에 반영했어요.':(bookingSelectionImpact(item,kind)||'선택을 해제했어요.');
  if(choosing&&!bookingPriceKnown(item)) message='후보를 선택했어요. 가격을 입력하면 합계에 반영돼요.';
  if(choosing&&bookingPriceKnown(prior)&&bookingPriceKnown(item)){
    const delta=item.total-prior.total;
    tone=delta>0?'increase':delta<0?'success':'neutral';
    message=delta===0?'후보를 바꿨어요. 예상 경비는 같아요.':'후보를 바꿨어요. 예상 경비가 '+W.money(Math.abs(delta))+(delta<0?' 줄었어요.':' 늘었어요.');
  }
  render();
  focusTripSection(choosing?'selected-'+kind+'-'+id:'booking-summary-title');
  toast(message,tone);
}
function toggleBookingConfirmation(t,kind,id) {
  if(!t||(kind!=='flight'&&kind!=='hotel')) return;
  const [groupKey,itemsKey]=bookingKeys(kind);
  const item=t[itemsKey].find(candidate=>candidate.id===id&&candidate.selected);
  if(!item||!getBookingGroups(t,kind).some(group=>group.id===item.groupId)) return;
  const confirmed=!reservationState(item).confirmed;
  if(!confirmed&&!confirm('예약 확정을 해제할까요? Danyeo에서 상태만 바뀌어요. 실제 예약 취소는 예약 사이트에서 해 주세요.')) return;
  const updated={...item,bookingStatus:confirmed?'booked':''};
  const items=t[itemsKey].map(candidate=>candidate===item?updated:candidate);
  if(!commitBookings(t,kind,t[groupKey],items)){
    toast('브라우저에 저장하지 못했어요. 다시 시도해 주세요.','error');
    return;
  }
  render();
  document.getElementById('booking-confirm-selected-'+id)?.focus({preventScroll:true});
  toast(confirmed?'예약을 확정했어요.':'예약 진행 중으로 바꿨어요.');
}
function compareBooking(t,kind,id,trigger) {
  const [,itemsKey]=bookingKeys(kind),item=t[itemsKey].find(candidate=>candidate.id===id);
  if(!item||!getBookingGroups(t,kind).some(group=>group.id===item.groupId)) return;
  const picks=bookingPicks[kind];
  const selected=picks.get(item.groupId)||new Set();
  if(selected.has(id)) selected.delete(id);
  else selected.add(id);
  picks.set(item.groupId,selected);
  bookingCompareGroup[kind]=item.groupId;
  rememberComparison(t);
  render();
  document.getElementById('booking-compare-'+id)?.focus({preventScroll:true});
}
let comparisonOwner='';
function comparisonKey(t){return 'danyeo-compare:'+encodeURIComponent(t.id);}
function rememberComparison(t){
  if(comparisonOwner!==t.id) return;
  const saved={};
  for(const kind of ['flight','hotel']){
    saved[kind]={group:bookingCompareGroup[kind],picks:[...bookingPicks[kind]].map(([group,ids])=>[group,[...ids]])};
  }
  try{localStorage.setItem(comparisonKey(t),JSON.stringify(saved));}catch{}
}
function restoreComparison(t){
  if(comparisonOwner===t.id) return;
  resetBookingComparison();
  comparisonOwner=t.id;
  let data;
  try{data=JSON.parse(localStorage.getItem(comparisonKey(t)));}catch{return;}
  for(const kind of ['flight','hotel']){
    const saved=data?.[kind];
    if(!Array.isArray(saved?.picks)) continue;
    const groups=getBookingGroups(t,kind);
    if(groups.some(row=>row.id===saved.group)) bookingCompareGroup[kind]=saved.group;
    for(const entry of saved.picks){
      if(!Array.isArray(entry)) continue;
      const [group,ids]=entry;
      if(!Array.isArray(ids)||!groups.some(row=>row.id===group)) continue;
      const valid=new Set(bookingItems(t,kind,group).map(row=>row.id));
      bookingPicks[kind].set(group,new Set(ids.filter(id=>valid.has(id))));
    }
  }
}
function resetBookingComparison(){
  comparisonOwner='';
  for(const kind of ['flight','hotel']){
    bookingCompareGroup[kind]='';
    bookingPicks[kind].clear();
  }
  openCompareControls.clear();
  stayDistanceFilters.clear();
  stayComboView=null;
}

const selectedPlannerPlaces=new Set();
const boardPicks=new Set();
let boardDrag=null;
let boardDropMarker=null;
let placePickupDate='',plannerDrag=null;
let plannerPlaceFilter='all';
const plannerPlaceCategories=[
  ['restaurant','식당'],['cafe','카페'],['sight','관광'],['shopping','쇼핑'],['transport','교통'],['other','기타']
];
function plannerPlaceCategoryKey(place) {
  if(place.category==='식비') return 'restaurant';
  return plannerPlaceCategories.find(([,label])=>label===place.category)?.[0]||'other';
}
function openPlannerPlaceDate(t,ids) {
  const choices=dates(t.start,t.end);
  if(!choices.length||!ids.length) return;
  const date=choices.includes(placePickupDate)?placePickupDate:choices[0];
  modal={kind:'planner-place-date',ids,date};
  render();
}
function plannerPlaceDateForm(t) {
  const {pending,duplicates}=plannerPlaceBatch(t,modal.date,modal.ids);
  const options=pairsOptions(dates(t.start,t.end).map(date=>[date,W.date(date)]),modal.date);
  return {
    canSave:pending.length>0,
    fields:`<div class="fgroup full">
      <label for="planner-pick-date">담을 날짜</label><select id="planner-pick-date" name="date">${options}</select>
      ${pending.length?`<p class="hint planner-date-preview">${E(pending.map(place=>place.name).join(' · '))}</p>`:''}
      ${duplicates.length?`<p class="hint planner-date-preview" role="status">이미 담긴 ${duplicates.length}곳 · ${E(duplicates.map(place=>place.name).join(' · '))}</p>`:''}
    </div>`
  };
}
let plannerConflict=null;
const plannerZones=[
  ['Asia/Seoul','서울','한국|대한민국|south korea|korea'],
  ['Asia/Tokyo','도쿄','일본|japan|日本'],
  ['Asia/Shanghai','상하이','중국|china|中国'],
  ['Asia/Hong_Kong','홍콩','홍콩|hong kong'],
  ['Asia/Taipei','타이베이','대만|taiwan'],
  ['Asia/Bangkok','방콕','태국|thailand'],
  ['Asia/Ho_Chi_Minh','호찌민','베트남|vietnam'],
  ['Asia/Singapore','싱가포르','싱가포르|singapore'],
  ['Europe/London','런던','영국|uk|united kingdom'],
  ['Europe/Paris','파리','프랑스|france'],
  ['Europe/Rome','로마','이탈리아|italy'],
  ['Europe/Berlin','베를린','독일|germany'],
  ['America/New_York','뉴욕','','new york|nyc|맨해튼|manhattan|보스턴|boston|마이애미|miami|워싱턴|washington dc'],
  ['America/Los_Angeles','로스앤젤레스','','los angeles|la|샌프란시스코|san francisco|라스베이거스|라스베가스|las vegas|시애틀|seattle'],
  ['America/Chicago','시카고','','chicago|댈러스|dallas|휴스턴|houston'],
  ['America/Denver','덴버','','denver'],
  ['America/Phoenix','피닉스','','phoenix'],
  ['America/Toronto','토론토','','toronto|몬트리올|montreal|montréal'],
  ['America/Vancouver','밴쿠버','','vancouver'],
  ['Pacific/Honolulu','호놀룰루','','honolulu|하와이|hawaii'],
  ['America/Anchorage','앵커리지','','anchorage'],
  ['Australia/Sydney','시드니','','sydney|멜버른|melbourne'],
  ['Australia/Brisbane','브리즈번','','brisbane'],
  ['Australia/Perth','퍼스','','perth'],
  ['Pacific/Auckland','오클랜드','뉴질랜드|new zealand','auckland|웰링턴|wellington']
];
const plannerClockFormatters=new Map();
function plannerClockFormatter(zone) {
  if(!plannerClockFormatters.has(zone)){
    plannerClockFormatters.set(zone,new Intl.DateTimeFormat('en-GB',{
      ...(zone?{timeZone:zone}:{}),year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
    }));
  }
  return plannerClockFormatters.get(zone);
}
function plannerValidZone(zone) {
  if(typeof zone!=='string'||!zone||zone.length>64) return false;
  try{plannerClockFormatter(zone);return true;}catch{return false;}
}
function plannerTimeZone(t) {
  if(plannerValidZone(t.scheduleTimeZone)) return t.scheduleTimeZone;
  const normalize=value=>String(value||'').normalize('NFKC').trim().toLowerCase();
  const country=normalize(t.country);
  const byCountry=plannerZones.find(([, ,names])=>names?.split('|').includes(country));
  if(byCountry) return byCountry[0];
  const cities=normalize(t.cities).split(/[,·/;→\n]+/u).map(city=>city.trim());
  const matches=plannerZones.filter(([,label,,aliases])=>cities.some(city=>
    city===normalize(label)||aliases?.split('|').includes(city)));
  return matches.length===1?matches[0][0]:'';
}
function plannerLocalClock(t,now=new Date()) {
  const fields=Object.fromEntries(plannerClockFormatter(plannerTimeZone(t)).formatToParts(now).map(part=>[part.type,part.value]));
  return {date:[fields.year,fields.month,fields.day].join('-'),minute:Number(fields.hour)*60+Number(fields.minute)};
}
function plannerZoneEditor(t) {
  const zone=plannerTimeZone(t),label=plannerZones.find(([id])=>id===zone)?.[1]||zone;
  return `<details class="planner-zone"><summary>${zone?'현지 시간 · '+E(label):'기기 시간 · 시간대 설정'}</summary>
    <form data-plan-zone-form><input name="zone" list="planner-zone-list" value="${E(t.scheduleTimeZone||'')}" maxlength="64" placeholder="${E(zone||'시간대 선택 또는 입력')}" aria-label="여행지 시간대">
      <datalist id="planner-zone-list">${plannerZones.map(([id,name])=>`<option value="${id}" label="${name}"></option>`).join('')}</datalist>
      <button class="btn tiny soft" type="submit">저장</button>
    </form></details>`;
}
function plannerLiveState(t,date,rows,now=new Date()) {
  const clock=plannerLocalClock(t,now);
  const offset=dateDifference(date,clock.date);
  if(!Number.isFinite(offset)||offset<0) return null;
  const times=itineraryTimes(rows,itineraryDayStart(t,date)),minute=clock.minute+1440*offset;
  let index=times.findLastIndex(time=>time.from!==null&&time.from<=minute&&minute<time.finish);
  if(index>=0) return {index,kind:'card',minute,caption:`종료까지 ${times[index].finish-minute}분`};
  index=times.findIndex(time=>time.travelStart!==null&&time.travelStart<=minute&&minute<time.earliest);
  if(index>=0) return {index,kind:'transfer',minute,caption:`도착까지 ${times[index].earliest-minute}분`};
  return offset?null:{index:-1,kind:'idle',minute,caption:''};
}
function refreshPlannerClock() {
  const panel=document.querySelector('.planner-day[data-planner-date]');
  if(panel?.dataset?.plannerDate!==day||!trip()) return;
  const t=trip(),rows=scheduleGroup(t,day),live=plannerLiveState(t,day,rows);
  const moment=document.getElementById('planner-moment');
  if(moment){
    const markup=plannerMoment(t,day,rows,live);
    if(moment.dataset.content!==markup&&!moment.contains(document.activeElement)){
      moment.innerHTML=markup;
      moment.dataset.content=markup;
    }
  }
  const show=(node,value)=>{
    if(!node) return;
    node.hidden=!value;
    if(value&&node.textContent!==value) node.textContent=value;
  };
  const now=live?'지금 '+itineraryClock(live.minute):'';
  const carryover=document.getElementById('planner-carryover');
  if(carryover) {
    const today=plannerLocalClock(t).date;
    const previous=day===today&&dates(t.start,day).slice(0,-1).reverse().find(date=>
      plannerLiveState(t,date,scheduleGroup(t,date)));
    if(previous) carryover.dataset.id=previous;
    show(carryover,previous?W.date(previous)+'에 시작한 일정이 진행 중이에요.':'');
  }
  show(panel.querySelector('[data-live-idle]'),live?.kind==='idle'?now:'');
  panel.querySelectorAll('.planner-timeline > .planner-item').forEach((row,index)=>{
    const card=row.querySelector('.planner-card'),transfer=row.querySelector('[data-live-transfer]');
    const active=live?.index===index,cardActive=active&&live.kind==='card',transferActive=active&&live.kind==='transfer';
    card.classList.toggle('is-live',cardActive);
    show(row.querySelector('.planner-time [data-live-marker]'),cardActive?now:'');
    show(card.querySelector('[data-live-caption]'),cardActive?live.caption:'');
    show(transfer?.querySelector('[data-live-marker]'),transferActive?now:'');
    show(transfer?.querySelector('[data-live-caption]'),transferActive?live.caption:'');
  });
}
function refreshJourneyClock() {
  const clock=document.getElementById('journey-clock');
  const live=document.getElementById('journey-live');
  if(!clock||!live||!trip()) return;
  const now=plannerLocalClock(trip());
  const dateControl=document.getElementById('journey-date');
  if(now.date!==clock.dataset.date){
    for(const option of dateControl.options) option.textContent=W.date(option.value)+(option.value===now.date?' · 오늘':'');
    const today=document.getElementById('journey-return-today');
    today.dataset.id=now.date;
    today.hidden=day===now.date||!dates(trip().start,trip().end).includes(now.date);
    clock.dataset.date=now.date;
  }
  clock.textContent=journeyClockLabel(trip(),now);
  const content=journeyTodayContent(trip(),day);
  if(live.innerHTML!==content&&live.dataset.content!==content&&!live.contains(document.activeElement)){
    live.innerHTML=content;
    live.dataset.content=content;
  }
}
function schedulePlannerClock() {
  setTimeout(()=>{
    if(!document.hidden){
      refreshPlannerClock();
      refreshJourneyClock();
    }
    schedulePlannerClock();
  },60000-Date.now()%60000+50);
}
function dismissPlannerConflict() {
  plannerConflict?.node.remove();
  plannerConflict=null;
}
function showPlannerConflict(t,item,minutes) {
  dismissPlannerConflict();
  activeToast?.remove();
  activeToast=null;
  const node=makeToast(`‘${item.name}’ 일정이 ${minutes}분 겹쳐요. 시작 시간이나 체류 시간을 조정해 주세요.`,'error');
  const button=document.createElement('button');
  button.type='button';
  button.textContent='일정 보기';
  button.dataset.act='plan-view-conflict';
  button.dataset.id=item.id;
  node.append(button);
  toastStack().append(node);
  plannerConflict={node,tripId:t.id,date:item.date,id:item.id};
  setTimeout(()=>{if(plannerConflict?.node===node) dismissPlannerConflict()},9000);
}
function updatePlannerWheel(wheel,center) {
  const cells=wheel.children;
  const index=Math.max(0,Math.min(cells.length-1,center??Math.round(wheel.scrollTop/40)));
  if(center!==undefined) wheel.scrollTop=index*40;
  const previous=Number(wheel.dataset.wheelIndex);
  if(previous!==index){
    const prior=cells[previous];
    if(prior){prior.tabIndex=-1;prior.setAttribute('aria-pressed','false');}
    const next=cells[index];
    if(next){next.tabIndex=0;next.setAttribute('aria-pressed','true');}
    wheel.dataset.wheelIndex=String(index);
  }
  return cells[index];
}

function placeMapHref(place,t) {
  return safeUrl(place.mapLink)||(/google\.com\/maps|maps\.app\.goo\.gl/.test(place.link||'')?safeUrl(place.link):'')
    || mapSearch(place.name,t,place.area);
}
function mapsLocationId(link) {
  try{
    const url=new URL(link);
    return /(^|\.)google\.(?:com|co\.kr|co\.jp)$/.test(url.hostname)&&url.pathname.startsWith('/maps')
      ?url.searchParams.get('query_place_id')||url.searchParams.get('place_id')||'':'';
  }catch{return '';}
}
function fukuokaRouteArea(t,item) {
  if(t.id!=='fukuoka'||!item.routeStop||!/^fukuoka_\d+$/.test(item.id)) return '';
  const address=String(item.place||'').split(/→|➜/).at(-1).trim();
  const aliases=[['나카스카와바타',/나카스카와바타|Nakasu Kawabata/iu],['다이묘',/다이묘|Daimyo|大名/iu],
    ['이마이즈미',/이마이즈미|Imaizumi|今泉/iu],['텐진',/텐진|Tenjin|天神/iu],['하카타',/하카타|Hakata|博多/iu],
    ['다자이후',/다자이후|Dazaifu|太宰府/iu],['유후인',/유후인|Yufuin|湯布院|由布院/iu]];
  return aliases.find(([,pattern])=>pattern.test(address))?.[0]||'';
}
function itineraryRoutePlace(t,item) {
  if(item.routeStop===null) return null;
  const typed=String(item.place||'').trim();
  const isLodging=/^(?:호텔|숙소)(?:\s로비)?$/.test(typed);
  const hotels=isLodging&&!item.routeStop?(t.hotels||[]).filter(hotel=>hotel.selected&&hotel.name
    &&(!hotel.checkin||hotel.checkin<=item.date)&&(!hotel.checkout||item.date<=hotel.checkout)):[];
  const hotelNames=[...new Set(hotels.map(hotel=>hotel.name))];
  const lodging=hotelNames.length===1?hotelNames[0]:'';
  const lodgingLink=lodging&&safeUrl(hotels.find(hotel=>hotel.name===lodging)?.mapLink);
  if(!item.routeStop&&!lodging&&(!typed||isLodging||/[→➜>]/.test(typed)
    ||/^(?:미정|미확정|장소\s*미정|식사\s*장소|식당|카페|숙소|호텔|아침(?:식사)?|점심(?:식사)?|저녁(?:식사)?|짐\s*정리|대기|자유\s*시간|tbd|자택)$/i.test(typed)
    ||/(?:\s미정|\s주변|\s인근|\s일대|자택)$/.test(typed))) return null;
  const original=findPlace(t,item);
  const name=item.routeStop?.name||lodging||original?.name||typed;
  const place=(item.routeStop||lodging)&&original?.name!==name
    ?t.places.find(row=>row.name===name):original;
  const area=String(item.routeArea||item.routeStop?.area||place?.area||fukuokaRouteArea(t,item)||'').trim();
  const query=item.routeStop?.query||(!lodging&&item.mobileMapQuery)||[name,area||t.cities,t.country].filter(Boolean).join(' ');
  const mapLink=lodgingLink||safeUrl(item.mapLink)||safeUrl(place?.mapLink);
  return {item,name,query,area,mapLink,placeKey:place?.id,id:mapsLocationId(mapLink)||mapsLocationId(place?.link)};
}
function plannerRoute(t,rows,visitNumbers) {
  const stops=[];
  for(const item of rows){
    const current=itineraryRoutePlace(t,item);
    if(!current) continue;
    const previous=stops.at(-1);
    if(!sameRoutePlace(previous,current)) stops.push(current);
    visitNumbers?.set(item.id,stops.length);
  }
  return stops;
}
function sameRoutePlace(previous,current) {
  return !!(previous&&current&&(current.id&&previous.id?previous.id===current.id:
    current.placeKey&&previous.placeKey?previous.placeKey===current.placeKey:
    current.query===previous.query||current.name.toLowerCase()===previous.name.toLowerCase()&&current.area===previous.area));
}
function itineraryVisitNumbers(t,rows) {
  const numbers=new Map();
  plannerRoute(t,rows,numbers);
  return numbers;
}
function itineraryRouteLink(stops,mode='walking') {
  if(stops.length<2) return '';
  const params=new URLSearchParams({api:'1',origin:stops[0].query,destination:stops.at(-1).query});
  if(mode) params.set('travelmode',mode);
  if(stops[0].id) params.set('origin_place_id',stops[0].id);
  if(stops.at(-1).id) params.set('destination_place_id',stops.at(-1).id);
  const mid=stops.slice(1,-1);
  if(mid.length){
    params.set('waypoints',mid.map(stop=>stop.query).join('|'));
    if(mid.every(stop=>stop.id)) params.set('waypoint_place_ids',mid.map(stop=>stop.id).join('|'));
  }
  const url='https://www.google.com/maps/dir/?'+params.toString();
  return url.length<=2048?url:'';
}
function itineraryRouteLinks(t,rows) {
  const stops=plannerRoute(t,rows),links=[];
  let from=0;
  while(from<stops.length-1){
    const mode=stops[from+1].item.travelMode||'walking';
    let end=from+1;
    if(mode!=='transit'){
      while(end+1<stops.length&&end-from<4
        &&(stops[end+1].item.travelMode||'walking')===mode
        &&itineraryRouteLink(stops.slice(from,end+2),mode)) end++;
    }
    const url=itineraryRouteLink(stops.slice(from,end+1),mode);
    if(url) links.push({url,from:stops[from].name,to:stops[end].name});
    from=end;
  }
  return {stops,links};
}
function plannerRouteGroups(stops) {
  const groups=[];
  for(const stop of stops){
    const group=groups.at(-1);
    if(group&&group.area===stop.area) group.stops.push(stop);
    else groups.push({area:stop.area,stops:[stop]});
  }
  return groups;
}
function plannerRoutePreview(stops) {
  const labels=plannerRouteGroups(stops).flatMap(({area,stops})=>{
    if(area) return [area];
    return stops.map(stop=>stop.name);
  });
  return labels.length>4?[...labels.slice(0,2),'…',...labels.slice(-1)]:labels;
}
function plannerRoutePanel(t,date,rows,stops=plannerRoute(t,rows)) {
  if(!stops.length) return '';
  const preview=plannerRoutePreview(stops).map(label=>`<span>${E(label)}</span>`).join('');
  return `<button type="button" class="planner-route-preview" id="planner-route-${E(date)}" data-act="plan-open-route" data-id="${E(date)}"
    aria-haspopup="dialog" aria-label="${W.date(date)} 하루 동선 보기, ${stops.length}곳">
    <span class="planner-route-preview-copy">
      <span class="planner-route-preview-title">하루 동선 <small>${stops.length}곳</small></span>
      <span class="planner-route-preview-path">${preview}</span>
    </span>
    <span class="planner-route-preview-action" aria-hidden="true">동선 보기 <span>›</span></span>
  </button>`;
}
function plannerRouteDialog(t,date) {
  const stops=plannerRoute(t,scheduleGroup(t,date));
  const groups=plannerRouteGroups(stops);
  let order=0;
  const listing=groups.map(group=>{
    const {area,stops}=group;
    const rows=`<ol start="${order+1}">
      ${stops.map(stop=>`<li>
        <span class="planner-route-index" aria-hidden="true">${++order}</span>
        <strong>${E(stop.name)}</strong>
        ${extLink(itineraryMap(t,stop.item,stop),'지도','planner-route-map')}
      </li>`).join('')}
    </ol>`;
    return `<section class="planner-route-region">${area?`<h3>${E(area)}</h3>`:''}${rows}</section>`;
  }).join('');
  return `<dialog id="planner-route-dialog" class="planner-route-dialog" aria-labelledby="planner-route-title">
    <div class="planner-route-sheet">
      <header>
        <div><h2 id="planner-route-title">하루 동선</h2><p>${W.date(date)} · ${stops.length}곳</p></div>
        <button type="button" class="close planner-route-close" data-act="close" aria-label="하루 동선 닫기">×</button>
      </header>
      <div class="planner-route-list" tabindex="0" role="region" aria-label="방문 순서">${listing}</div>
    </div>
  </dialog>`;
}
function itineraryTimeLabel(item,key) {
  const offset=key==='start'?item.scheduleStartOffset:item.scheduleEndOffset??(item.end&&item.start&&item.end<item.start?1:0);
  const value=item[key]?showTime(item[key]):'시간 미정';
  return (offset?'+'+offset+'일 ':'')+value;
}
function itineraryDisplayTime(item,key){
  return E(itineraryTimeLabel(item,key));
}
function plannerMoney(item) {
  return item.per>0?'1인 비용 '+W.money(item.per):'';
}
function plannerDurationSpace(duration) {
  return Math.min(duration,120)+Math.max(0,Math.min(duration,1440)-120)/12;
}
function plannerTimelineTime(minute) {
  const offset=Math.floor(minute/1440);
  return (offset?'+'+offset+'일 ':'')+showTime(itineraryClock(minute));
}
function plannerTransfer(item,status) {
  const id=E(item.id),minutes=status.travelMinutes,fixed=itineraryFixed(item);
  const wait=status.waitMinutes;
  const waitLabel=wait>=60?`${Math.floor(wait/60)}시간${wait%60?' '+wait%60+'분':''}`:`${wait}분`;
  const arrival=minutes!==null&&status.earliest!==null
    ?`<small class="${status.overlap?'planner-conflict-reason':'hint planner-transfer-note'}">${plannerTimelineTime(status.earliest)} 도착 예정</small>`:'';
  const transferLabel=minutes==null?'＋ 이동 시간':`이동 ${minutes}분`;
  const gap=minutes!==null&&fixed
    ?status.overlap?`<span class="transfer-late">${status.overlapMinutes}분 늦어요</span>`
      :wait>0?`<span class="transfer-buffer">여유 ${waitLabel}</span>`:''
    :'';
  const transferText=transferLabel+(gap?' · '+gap:'');
  return `<div class="planner-transfer${minutes===null?' planner-transfer-unscheduled':''}" data-live-transfer>
    <div class="planner-transfer-rail"><span class="planner-now" data-live-marker hidden></span></div>
    <div class="planner-transfer-body">
      ${minutes===null?'':`<span class="planner-transfer-mobile">${transferText}</span>`}
      <details class="planner-mobile-control">
      <summary id="planner-transfer-${id}">${transferText}</summary>
      ${wait>0&&!fixed?`<small class="hint">여유 ${waitLabel}</small>`:''}
      <form data-plan-travel-form><span class="clock-field-name">이동 시간</span>
        ${clockField('travelMinutes',item.name+'까지 이동 시간',minutes??'',{duration:true,defaultMinute:15})}
        <button class="btn tiny soft" type="submit">저장</button>
        ${minutes!=null?'<button class="btn tiny ghost" type="submit" name="clear" value="yes" formnovalidate>지우기</button>':''}
        ${wait>0&&!fixed?'<button class="btn tiny ghost" type="submit" name="clear-wait" value="yes" formnovalidate>여유 시간 지우기</button>':''}
      </form></details>${arrival}
      <small class="planner-live-note" data-live-caption hidden></small>
    </div></div>`;
}
function plannerDayCard(t,item,index,rows,status) {
  const id=E(item.id),name=E(item.name);
  const duration=itineraryDuration(item),cost=plannerMoney(item);
  const map=item.place&&!/[→➜>]/.test(item.place)?extLink(itineraryMap(t,item),'지도','text-link'):'';
  const notes=`${item.reservationStatus?`<p class="hint">예약 · ${E(item.reservationStatus)} ${extLink(item.reservationLink,'예약 열기')}</p>`:''}
      ${item.memo?`<p class="note-detail">${E(item.memo)}</p>`:''}`.trim();
  return `<li class="planner-item" data-plan-id="${id}" data-plan-date="${E(item.date)}">
    ${index>0?plannerTransfer(item,status):''}
    <div class="planner-time"><strong>${itineraryDisplayTime(item,'start')}</strong><span class="planner-now" data-live-marker hidden></span></div>
    <article class="planner-card" style="--planner-duration-space:${plannerDurationSpace(duration)}px">
      <header class="planner-heading"><div><div class="planner-title-row"><h4 id="planner-item-title-${id}" tabindex="-1">${name}</h4>
        ${itineraryFixed(item)?'<span class="tag blue">시간 고정</span>':''}
        ${status.overnight?'<span class="tag orange">자정 이후</span>':''}
        ${status.overlap?`<span class="tag orange">${status.overlapMinutes}분 겹침</span>`:''}</div>
        ${index===0&&status.overlap?`<small class="planner-conflict-reason">하루 시작 시간 ${plannerTimelineTime(status.earliest)} · ${plannerTimelineTime(status.from)} 일정 시작</small>`:''}
        <small class="planner-live-note" data-live-caption hidden></small></div>
      <div class="card-trailing planner-mobile-control">
        <button type="button" class="planner-handle" id="planner-handle-${id}" data-plan-handle aria-label="${name} 순서 이동. 방향키도 사용할 수 있어요." ${rows.length<2?'disabled':''}>⠿</button>
        ${itineraryActions(item,rows.length)}</div></header>
      ${item.place||map?`<div class="planner-card-mobile-location"><span>${E(item.place)}</span>${map}</div>`:''}
      ${notes?`<details class="planner-card-mobile-notes"><summary>${item.reservationStatus?'예약·메모':'메모'}</summary>${notes}</details>`:''}
      <div class="planner-card-desktop-context">
        ${item.place||cost?`<p class="hint">${E([item.place,cost].filter(Boolean).join(' · '))}</p>`:''}${notes}
      </div>
      ${map?`<footer class="planner-card-actions">${map}</footer>`:''}
      ${(cost||hasPayment(item)||item.budgetIncluded)?`<div class="planner-item-budget planner-mobile-control">
        <span class="hint">${E(cost)}${cost&&hasPayment(item)?' · ':''}${hasPayment(item)?'실제 결제 '+W.money(item.actualTotal):''}</span>
        <button type="button" class="btn tiny ghost" id="planner-budget-${id}" data-act="plan-budget" data-id="${id}" aria-pressed="${!!item.budgetIncluded}">${item.budgetIncluded?'예산 반영 해제':'예산에 반영'}</button>
      </div>`:''}
      <form class="planner-duration-form planner-mobile-control" data-plan-duration-form>
        <span class="clock-field-name">체류 시간</span>
        ${clockField('durationMinutes',item.name+' 체류 시간',duration,{id:'planner-duration-input-'+item.id,duration:true,required:true})}
        <button class="btn tiny soft" type="submit">저장</button>
      </form>
      <div class="planner-duration-space planner-mobile-control" aria-hidden="true"></div>
      <button type="button" class="planner-duration-handle planner-mobile-control" id="planner-duration-${id}" data-plan-duration="${duration}" role="slider" aria-label="${name} 체류 시간" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="${Math.max(1440,duration)}" aria-valuenow="${duration}" aria-valuetext="${duration}분">
        <span aria-hidden="true">↕</span> <span data-duration-label>${duration}분</span>
      </button>
    </article>
  </li>`;
}
const plannerStartInterval=15;
function clockWheels(start,step,max=1439,min=0,elapsed=false) {
  const wheel=(name,label,count,interval,selected)=>`<div><span>${label}</span><div class="planner-wheel" data-wheel="${name}" data-wheel-index="${selected}" role="group" aria-label="${label}">
    ${Array.from({length:count},(_,index)=>`<button type="button" data-wheel-value="${index*interval}" aria-label="${index*interval}${label}" aria-pressed="${index===selected}" tabindex="${index===selected?0:-1}">${String(index*interval).padStart(2,'0')}</button>`).join('')}
    </div></div>`;
  const value=Math.max(min,Math.min(start,max));
  return `<div class="planner-start-wheels" data-wheel-min="${min}" data-wheel-max="${max}" data-wheel-step="${step}">
    ${wheel('hour',elapsed?'시간':'시',Math.floor(max/60)+1,1,Math.floor(value/60))}
    ${wheel('minute','분',60/step,step,Math.floor(value%60/step))}
  </div>`;
}
function updateClockRange(wheel) {
  const group=wheel.closest?.('[data-wheel-max]');
  if(!group) return;
  const hours=group.querySelector('[data-wheel=hour]'),minutes=group.querySelector('[data-wheel=minute]');
  const hour=Number(updatePlannerWheel(hours)?.dataset.wheelValue);
  const minute=Number(updatePlannerWheel(minutes)?.dataset.wheelValue);
  const max=Number(group.dataset.wheelMax),min=Number(group.dataset.wheelMin);
  const first=Math.max(0,min-hour*60),last=Math.min(59,max-hour*60);
  const range=first+':'+last;
  if(minutes.dataset.wheelRange!==range){
    minutes.dataset.wheelRange=range;
    for(const option of minutes.children){
      const value=Number(option.dataset.wheelValue);
      option.disabled=value<first||value>last;
    }
  }
  if(minute<first||minute>last){
    const step=Number(group.dataset.wheelStep);
    return updatePlannerWheel(minutes,minute<first?Math.ceil(first/step):Math.floor(last/step));
  }
}
function positionClockWheels(picker) {
  for(const wheel of picker.querySelectorAll('[data-wheel]')) updatePlannerWheel(wheel,Number(wheel.dataset.wheelIndex));
  const hours=picker.querySelector('[data-wheel=hour]');
  if(hours) updateClockRange(hours);
}
function readClockWheels(picker) {
  const hours=picker.querySelector('[data-wheel=hour]'),minutes=picker.querySelector('[data-wheel=minute]');
  if(!hours||!minutes) return null;
  updateClockRange(hours);
  const hour=updatePlannerWheel(hours)?.dataset.wheelValue;
  const minute=updatePlannerWheel(minutes)?.dataset.wheelValue;
  return hour===undefined||minute===undefined?null:Number(hour)*60+Number(minute);
}
function savePlannerStart(start) {
  if(!Number.isInteger(start)||start<0||start>=1440||start%plannerStartInterval) return false;
  const t=trip();
  if(!t) return false;
  if(start!==itineraryDayStart(t,day)){
    const days={...t.scheduleDays,[day]:itineraryClock(start)};
    if(!commitPlannerDay(t,day,recalculateItineraryDay(t,day,scheduleGroup(t,day),start),days)){
      toast('이 기기에 일정을 저장하지 못했어요.','error');
      return false;
    }
    render();
  }
  return true;
}
function pickerDuration(value) {
  const number=String(value??'').trim();
  const minutes=Number(number);
  return /^\d+$/.test(number)&&Number.isSafeInteger(minutes)?minutes:null;
}
function clockLabel(value,elapsed){
  if(value===''||value===null||value===undefined) return '시간 선택';
  return elapsed?durationLabel(Number(value)):showTime(value);
}
function clockValueWheels(clock) {
  const elapsed=clock.hasAttribute('data-clock-max');
  const value=clock.querySelector('[data-clock-value]').value;
  const initial=(elapsed?pickerDuration(value):itineraryMinute(value))??Number(clock.dataset.initialMinute);
  return clockWheels(initial,1,elapsed?Number(clock.dataset.clockMax):1439,elapsed?Number(clock.dataset.clockMin):0,elapsed);
}
function setClockField(clock,value){
  const input=clock.querySelector('[data-clock-value]');
  const elapsed=clock.hasAttribute('data-clock-max');
  const nextValue=value===null?'':elapsed?String(value):itineraryClock(value);
  if(modal&&input.value!==nextValue&&clock.closest('#data-form')) modal.dirty=true;
  input.value=nextValue;
  const text=clockLabel(input.value,elapsed);
  clock.querySelector('[data-clock-label]').textContent=text;
  clock.querySelector('summary')?.setAttribute('aria-label',clock.dataset.clockName+', '+text);
  if(modal?.after) refreshInsertionBudget();
}
function closeClockField(clock){
  clock.open=false;
  clock.querySelector('[data-clock-wheels]')?.replaceChildren();
}
function openMobileClock(clock,trigger) {
  const daily=clock.id==='planner-start-picker';
  const label=daily?'하루 시작 시간':clock.dataset.clockName;
  const clearable=!daily&&clock.dataset.clockRequired!=='true';
  const wheels=daily?clockWheels(itineraryDayStart(trip(),day),plannerStartInterval):clockValueWheels(clock);
  const dialog=helperDialog('mobile-clock-dialog',label,`<h2>${E(label)}</h2>
    ${wheels}
    <p class="hint" data-clock-error role="status"></p>
    <div class="flexgap"><button class="btn ghost" type="button" data-mobile-clock="cancel">취소</button>
      ${clearable?'<button class="btn ghost" type="button" data-mobile-clock="clear">지우기</button>':''}
      <button class="btn" type="button" data-mobile-clock="accept">적용</button></div>`);
  positionClockWheels(dialog);
  dialog.onclose=()=>{(daily?document.getElementById('planner-start-time'):trigger)?.focus({preventScroll:true});};
  dialog.onclick=event=>{
    const action=event.target.closest('[data-mobile-clock]')?.dataset.mobileClock;
    if(action==='cancel'){dialog.close();return;}
    if(!action) return;
    const value=action==='clear'?null:readClockWheels(dialog);
    if(daily){
      withTravelWrite(()=>{
        if(!dialog.open) return;
        if(!savePlannerStart(value)){
          dialog.querySelector('[data-clock-error]').textContent=saveIssue||'시간을 저장하지 못했어요. 다시 시도해 주세요.';
          return;
        }
        dialog.close();
      });
      return;
    }
    setClockField(clock,value);
    dialog.close();
  };
}
function clockField(name,label,value,{id,duration=false,min=0,max=1440,defaultMinute=duration?30:540,required=false}={}) {
  const text=clockLabel(value,duration);
  return `<details class="clock-field" data-clock-picker data-clock-name="${E(label)}" data-initial-minute="${defaultMinute}" data-clock-required="${required}" ${duration?`data-clock-max="${max}" data-clock-min="${min}"`:''}>
    <summary ${id?`id="${E(id)}"`:''} aria-label="${E(label+', '+text)}"><span data-clock-label>${E(text)}</span><span aria-hidden="true">⌄</span></summary>
    <input type="hidden" name="${E(name)}" value="${E(value)}" data-clock-value>
    <div class="clock-field-body"><div data-clock-wheels></div>
      <div class="planner-actions"><button type="button" class="btn ghost" data-clock-action="cancel">취소</button>
        ${required?'':'<button type="button" class="btn ghost" data-clock-action="clear">지우기</button>'}
        <button type="button" class="btn soft" data-clock-action="accept">적용</button></div>
    </div>
  </details>`;
}
function plannerStartPicker(start) {
  return `<div class="planner-start"><span>하루 시작 시간</span>
    <details class="planner-start-picker" id="planner-start-picker" data-clock-picker><summary id="planner-start-time" aria-label="하루 시작 시간 ${itineraryClock(start)}">${itineraryClock(start)} <span aria-hidden="true">⌄</span></summary>
      <form class="planner-start-popover" data-plan-start-form>
        ${clockWheels(start,plannerStartInterval)}
        <div class="planner-actions"><button type="button" class="btn tiny ghost" data-act="plan-close-start">취소</button><button type="submit" class="btn tiny soft">적용</button></div>
      </form>
    </details></div>`;
}
function plannerEditToggle() {
  return `<button id="planner-mobile-edit" class="btn ${plannerEditing?'soft':'ghost'}" type="button" data-act="planner-edit-toggle">${plannerEditing?'편집 완료':'편집'}</button>`;
}
function plannerMobileBar(t,dd,hasStops) {
  const today=plannerLocalClock(t).date;
  return `<div class="planner-mobile-bar" role="group" aria-label="날짜별 일정 도구">
    ${dd.includes(today)?`<button id="planner-mobile-today" class="btn ${day===today?'soft':'ghost'}" type="button" data-act="plan-mobile-day" data-id="${today}" ${day===today?'aria-current="date"':''}>오늘</button>`:''}
    <label class="planner-mobile-date" for="planner-mobile-date"><span class="visually-hidden">일정 날짜 선택</span>
      <select id="planner-mobile-date">${dd.map(date=>`<option value="${date}" ${date===day?'selected':''}>${W.date(date)}</option>`).join('')}</select>
    </label>
    <button id="planner-mobile-route" class="btn soft" type="button" data-act="plan-open-route" data-id="${day}" aria-haspopup="dialog" ${hasStops?'':'disabled'}>하루 동선</button>
    ${plannerEditToggle()}
  </div>`;
}
function plannerMoment(t,date,rows,live=plannerLiveState(t,date,rows)){
  if(!rows.length) return '';
  const clock=plannerLocalClock(t),times=itineraryTimes(rows,itineraryDayStart(t,date));
  const current=live?.kind==='card'?rows[live.index]:null;
  const minute=clock.minute+1440*dateDifference(date,clock.date);
  const nextIndex=live?.kind==='transfer'?live.index:times.reduce((nearest,time,index)=>
    index!==live?.index&&time.from!==null&&time.from>=minute&&(nearest<0||time.from<times[nearest].from)?index:nearest,-1);
  const next=rows[nextIndex],stop=next&&itineraryRoutePlace(t,next);
  if(!current&&!next&&date!==clock.date) return '';
  const block=(label,item,empty)=>`<div><span>${label}</span>${item?
    `<button type="button" class="planner-item-link" data-act="plan-jump-item" data-id="${E(item.id)}">${E(item.name)}</button>`:
    `<strong>${empty}</strong>`}</div>`;
  return block('지금 일정',current,live?.kind==='transfer'?'이동 중이에요.':'진행 중인 일정이 없어요.')
    +block('다음 일정',next,'예정된 일정이 없어요.')
    +(stop?extLink(itineraryMap(t,next,stop),'다음 장소 지도','btn tiny soft'):'');
}
function plannerDaily(t,dd) {
  const rows=scheduleGroup(t,day),start=itineraryDayStart(t,day),statuses=itineraryTimes(rows,start);
  rememberPlannerDay(t,day);
  const stops=plannerRoute(t,rows);
  const overlapping=rows.filter((_,index)=>statuses[index].overlap);
  return `${plannerMobileBar(t,dd,stops.length>0)}
    <button type="button" id="planner-carryover" class="btn soft" data-act="plan-carryover" hidden></button>
    <div class="daynav" aria-label="일정 날짜">${dd.map((date,index)=>`<button type="button" class="daybtn ${date===day?'active':''}" data-act="day" data-id="${date}" aria-pressed="${date===day}">${index+1}일차<strong>${W.date(date)}</strong></button>`).join('')}</div>
    <section class="panel planner-day" data-planner-date="${day}" aria-labelledby="plan-day-heading">
      <header class="planner-heading"><div><h3 id="plan-day-heading" tabindex="-1">${W.date(day)} 일정</h3><span class="hint">${rows.length}개 일정</span></div>
        </header>
      <section id="planner-moment" class="planner-moment" aria-label="지금과 다음 일정">${plannerMoment(t,day,rows)}</section>
      ${overlapping.length?`<details class="planner-overlap-list"><summary>겹치는 일정 ${overlapping.length}개</summary>
        <ul>${overlapping.map(item=>`<li><button class="planner-item-link" type="button" data-act="plan-jump-item" data-id="${E(item.id)}">${E(item.name)}</button></li>`).join('')}</ul></details>`:''}
      <div class="planner-desktop-route">${plannerRoutePanel(t,day,rows,stops)}</div>
      <div class="planner-time-origin">
        <div class="planner-mobile-control">${plannerStartPicker(start)}</div>
        <div class="planner-time-info">
          <div class="planner-mobile-control">${plannerZoneEditor(t)}</div>
          <span class="planner-now" data-live-idle hidden></span>
        </div>
      </div>
      ${rows.length?`<ol class="planner-timeline">${rows.map((item,index)=>plannerDayCard(t,item,index,rows,statuses[index])).join('')}</ol>`
      :'<p class="hint planner-empty">이 날짜에 담은 일정이 없어요.</p>'}
      <div class="list-actions planner-mobile-control" data-edit-only><button type="button" class="btn soft planner-mobile-control" data-act="add-itinerary-day" data-id="${day}">${rows.length?'＋ 일정 추가':'＋ 첫 일정 추가'}</button><button class="btn tiny ghost planner-mobile-control" type="button" data-act="plan-pick-places" data-id="${day}">＋ 보관함에서 담기</button></div>
    </section>`;
}
function plannerTable(t,dd) {
  const visible=tableDayFilter==='all'?dd:dd.filter(date=>date===tableDayFilter);
  return `<div class="planner-table-mobile-edit">${plannerEditToggle()}</div>
    <div class="table-filter" aria-label="전체 일정 날짜 선택">
    ${[['all','전체 날짜'],...dd.map(date=>[date,W.date(date)])].map(([id,label])=>`<button type="button" class="filter ${tableDayFilter===id?'active':''}" data-act="table-day" data-id="${id}" aria-pressed="${tableDayFilter===id}">${label}</button>`).join('')}</div>
    ${visible.map(date=>{
      const rows=scheduleGroup(t,date);
      return `<section class="panel planner-table" aria-label="${W.date(date)} 일정">
        <div class="planner-heading"><h3>${W.date(date)} <span class="hint">${rows.length}개 일정</span></h3></div>
        ${plannerRoutePanel(t,date,rows)}
        ${rows.length?`<table><thead><tr><th scope="col">시간</th><th scope="col">일정</th><th scope="col">장소</th><th scope="col">비용</th><th scope="col" class="planner-mobile-control">수정</th></tr></thead>
          <tbody>${rows.map(item=>`<tr>
            <td class="planner-table-time">${itineraryDisplayTime(item,'start')} – ${itineraryDisplayTime(item,'end')}</td>
            <td><strong>${E(item.name)}</strong>${itineraryFixed(item)?'<small>시간 고정</small>':''}</td>
            <td>${E(item.place)} ${item.place&&!/[→➜>]/.test(item.place)?extLink(itineraryMap(t,item),'지도'):''}</td>
            <td>${E(plannerMoney(item)||'—')}</td><td class="planner-mobile-control">${itineraryActions(item,rows.length,'table')}</td>
          </tr>`).join('')}</tbody></table>`:'<p class="hint planner-empty">아직 일정이 없어요.</p>'}
    <div class="list-actions planner-mobile-control" data-edit-only><button type="button" class="btn soft planner-mobile-control" data-act="add-itinerary-day" data-id="${date}">＋ 일정 추가</button></div>
      </section>`;
    }).join('')}`;
}
function visiblePlannerPlaces(t) {
  const query=placeQuery.trim().toLowerCase();
  const places=t.places.filter(place=>(plannerPlaceFilter==='all'||plannerPlaceCategoryKey(place)===plannerPlaceFilter)
    &&[place.name,place.area,place.category].join(' ').toLowerCase().includes(query));
  if(placeSort==='name') places.sort((a,b)=>a.name.localeCompare(b.name,'ko'));
  if(placeSort==='category') places.sort((a,b)=>(a.category||'').localeCompare(b.category||'','ko')||a.name.localeCompare(b.name,'ko'));
  return places;
}
function placeNameKey(value) {
  return String(value||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
}
const placeEditorCategories=['식당','카페','쇼핑','관광','교통','기타'];
function selectionBar(count,action,label,clear,secondary='') {
  return count?`<div class="ds-selection" role="group" aria-label="일괄 편집"><span role="status">${count}개 선택</span>
    ${secondary}
    <button type="button" class="btn ghost" data-act="${clear}">선택 해제</button>
    <button type="button" class="btn" data-act="${action}">${label}</button></div>`:'';
}
function placeSelectionBar() {
  const categoryAction='<button type="button" class="btn ghost" data-act="plan-category-batch">카테고리 변경</button>';
  return selectionBar(selectedPlannerPlaces.size,'plan-add-selected','일정에 담기','plan-clear-places',categoryAction);
}
function plannerPlaces(t) {
  const available=new Set(t.places.map(place=>place.id));
  for(const id of selectedPlannerPlaces) if(!available.has(id)) selectedPlannerPlaces.delete(id);
  const filters=[['all','전체'],...plannerPlaceCategories.filter(([key])=>key!=='other'||t.places.some(place=>plannerPlaceCategoryKey(place)===key))];
  if(!filters.some(([key])=>key===plannerPlaceFilter)) plannerPlaceFilter='all';
  const options=visiblePlannerPlaces(t);
  return `<section class="planner-place-toolbar" aria-label="장소 보관함에서 일정에 추가">
    <input type="search" class="field" id="place-search" aria-label="장소 검색" placeholder="장소·지역 검색" value="${E(placeQuery)}">
    <select id="place-sort" class="field" aria-label="장소 정렬">
      ${pairsOptions([['saved','저장 순'],['name','이름 순'],['category','카테고리 순']],placeSort)}</select>
    ${!cloudReadOnly&&options.length?`<button type="button" id="place-select-visible" class="btn ghost" data-act="plan-select-visible" aria-pressed="${options.every(place=>selectedPlannerPlaces.has(place.id))}">검색 결과 전체 선택</button>`:''}
  </section>
    <div class="planner-place-filters" aria-label="장소 카테고리">
      ${filters.map(([key,label])=>`<button id="planner-category-${key}" class="planner-place-category" type="button" data-category="${key}" data-act="plan-place-filter" data-id="${key}" aria-pressed="${plannerPlaceFilter===key}">${label}</button>`).join('')}
    </div>
    <div class="placegrid planner-places">${options.map(place=>{
      const id=E(place.id),selected=selectedPlannerPlaces.has(place.id),category=plannerPlaceCategoryKey(place);
      return `<article class="placecard ds-card ds-card--compact${selected?' is-picked':''}" data-category="${category}">
        <div class="placecard-heading">
          <${cloudReadOnly?'div':'button type="button"'} id="planner-place-${id}" class="planner-place-choice" ${cloudReadOnly?'':'data-act="plan-toggle-place"'} data-id="${id}" aria-label="${E(place.name)} 선택" aria-pressed="${selected}">
            <strong>${E(place.name)}</strong><span class="placecard-meta">
              <span class="tag place-category-tag">${E(place.category||'기타')}</span>${place.area?`<span class="hint">${E(place.area)}</span>`:''}
              ${selected?'<span class="tag state-tag blue">선택됨</span>':''}</span>
          </${cloudReadOnly?'div':'button'}>
          ${cardActions(place.name,[['수정','edit-place',place.id],['복제','copy-place',place.id],['삭제','delete-place',place.id,{danger:true}]])}
        </div>
        ${place.memo?`<p class="note-detail placecard-memo">${E(place.memo)}</p>`:''}
        <div class="planner-card-actions"><button type="button" class="btn ds-text" data-act="place-details" data-id="${id}">상세 보기</button>
          <button type="button" class="btn tiny soft" data-act="place-to-plan" data-id="${id}">일정에 담기</button></div>
      </article>`;
    }).join('')}</div>${options.length?'':'<p class="hint planner-empty">표시할 장소가 없어요.</p>'}
    ${cloudReadOnly?'':placeSelectionBar()}`;
}
function journeyPaymentButton(source,row,label='실제 지출') {
  return `<button type="button" class="btn tiny ghost" data-act="journey-payment" data-id="${E(row.id)}" data-payment-source="${source}">${label}</button>`;
}
function journeyQuickActions(t,row) {
  const place=findPlace(t,row),local=place?.localAddress||place?.localName;
  const localDetails=local?`<details class="journey-local"><summary>현지어 보기</summary>
    <div>${place.localName?`<p>${E(place.localName)}</p>`:''}${place.localAddress?`<p>${E(place.localAddress)}</p>`:''}
    <div class="journey-quick-actions">${[['localName','이름'],['localAddress','주소']].filter(([key])=>place[key]).map(([key,label])=>`
      <button type="button" class="btn tiny ghost" data-act="journey-copy" data-id="${E(row.id)}" data-copy-field="${key}">${label} 복사</button>`).join('')}</div></div></details>`:'';
  return localDetails+(cloudReadOnly?'':`
    ${extLink(row.reservationLink,'예약 확인','btn tiny ghost')}
    <button type="button" class="btn tiny ghost" data-act="journey-visit" data-id="${E(row.id)}" aria-pressed="${!!row.visited}">${row.visited?'방문 완료 취소':'방문 완료'}</button>
    ${journeyPaymentButton('itinerary',row,hasPayment(row)?'지출 수정':'지출 기록')}`);
}
function journeyRoutePanel(t,rows,targetPrefix) {
  const {stops,links}=itineraryRouteLinks(t,rows);
  return `<section class="panel journey-route-panel"><h3 class="heading">하루 동선</h3><p class="journey-route-caption">아래 번호를 하루 일정의 방문 번호와 동일하게 표시해요.</p>
    ${stops.length?`<ol>${stops.map((stop,index)=>`<li><button type="button" class="journey-stop" data-act="journey-route-stop" data-id="${E(targetPrefix+stop.item.id)}">
      <b aria-label="방문 ${index+1}">${index+1}</b><span>${E(stop.name)}</span></button></li>`).join('')}</ol>`
      :'<p class="hint">장소가 지정된 일정을 담으면 방문 순서를 볼 수 있어요.</p>'}
    ${links.length?`<div class="journey-map-links">${links.map(({url,from,to})=>extLink(url,from+' → '+to,'btn tiny ghost')).join('')}</div>`
      :stops.length===1?extLink(itineraryMap(t,stops[0].item,stops[0]),'지도 열기','btn tiny ghost'):''}
  </section>`;
}
function boardCanMove(row) {
  return !itineraryFixed(row)&&!row.visited&&!hasPayment(row)&&!row.reservationStatus&&!row.reservationLink;
}
function journeyBoard(t,days) {
  const valid=new Set(t.itinerary.filter(row=>days.includes(row.date)&&boardCanMove(row)).map(row=>row.id));
  for(const id of boardPicks) if(!valid.has(id)) boardPicks.delete(id);
  return `<div class="journey-workspace">
    ${cloudReadOnly?'':`<aside class="panel journey-board-library"><h3 class="heading">가고 싶은 곳</h3>
      ${t.places.length?`<ul>${t.places.map(place=>`<li><button type="button" class="journey-library-choice" id="planner-place-${E(place.id)}"
        data-act="plan-toggle-place" data-id="${E(place.id)}" aria-pressed="${selectedPlannerPlaces.has(place.id)}">
        <span>${E(place.name)}</span><small>${E(place.category||'기타')}</small></button></li>`).join('')}</ul>`
        :'<p class="hint">날짜를 정하기 전에 장소를 저장해 보세요.</p>'}
      <div class="flexgap"><button type="button" class="btn tiny ghost" data-act="add-place">장소 추가</button>
        <button type="button" class="btn tiny ghost" data-act="board-import">여러 곳 붙여넣기</button></div>
      ${selectedPlannerPlaces.size?`<button type="button" class="btn" data-act="board-add-places" data-id="${E(day)}">${W.date(day)}에 ${selectedPlannerPlaces.size}곳 담기</button>`:''}
      ${selectedPlannerPlaces.size?'<button type="button" class="btn ds-text" data-act="plan-clear-places">선택 해제</button>':''}
    </aside>`}
    <section class="journey-board-main" aria-label="일정 보드">
      <div class="journey-board-toolbar">
        <label class="visually-hidden" for="journey-board-day">동선을 볼 날짜</label>
        <select class="field" id="journey-board-day">${pairsOptions(days.map((date,index)=>[date,'DAY '+(index+1)+' · '+W.date(date)]),day)}</select>
      </div>
      <div class="journey-board-columns">
      ${days.map((date,index)=>{
        const items=scheduleGroup(t,date);
        const times=itineraryTimes(items,itineraryDayStart(t,date));
        const visitNumbers=itineraryVisitNumbers(t,items);
        return `<section class="journey-board-day${date===day?' is-current':''}" aria-label="DAY ${index+1}" data-board-date="${date}">
          <button type="button" id="board-date-${date}" data-act="board-date" data-id="${date}" aria-pressed="${date===day}"><b>DAY ${index+1}</b><span>${W.date(date)}</span></button>
          ${items.length?items.map((row,i)=>`<article class="journey-board-card" id="board-item-${E(row.id)}" data-board-item="${E(row.id)}" tabindex="-1" ${!cloudReadOnly&&boardCanMove(row)?`draggable="true" data-board-drag="${E(row.id)}"`:''}>
            <small>${visitNumbers.has(row.id)?`방문 ${visitNumbers.get(row.id)}`:'일정'}${itineraryFixed(row)?` · ${E(itineraryTimeLabel(row,'start'))} 고정`:''}</small>
            <strong>${E(row.name)}</strong>
            ${times[i].overlap?`<small class="journey-overlap">${times[i].overlapMinutes}분 겹침</small>`:''}
            ${cloudReadOnly?'':`<div class="flexgap">
              ${boardCanMove(row)?`<button type="button" class="btn tiny ghost" data-act="board-reorder" data-direction="-1" data-id="${E(row.id)}" aria-label="${E(row.name)} 위로" ${i===0?'disabled':''}>↑</button>
              <button type="button" class="btn tiny ghost" data-act="board-reorder" data-direction="1" data-id="${E(row.id)}" aria-label="${E(row.name)} 아래로" ${i===items.length-1?'disabled':''}>↓</button>`:''}
              ${boardCanMove(row)?`<button type="button" class="btn tiny ghost" id="board-pick-${E(row.id)}" data-act="board-pick" data-id="${E(row.id)}" aria-pressed="${boardPicks.has(row.id)}">${boardPicks.has(row.id)?'선택 해제':'이동 선택'}</button>`:''}
            </div>`}
          </article>`).join(''):'<p class="hint">등록한 일정이 없어요.</p>'}
          ${cloudReadOnly?'':selectedPlannerPlaces.size?`<button type="button" class="btn tiny soft" data-act="board-add-places" data-id="${date}">선택 장소 담기</button>`:`<button type="button" class="btn tiny soft" data-act="add-itinerary-day" data-id="${date}">＋ 일정</button>`}
        </section>`;
      }).join('')}
      </div>
    </section>
    ${journeyRoutePanel(t,scheduleGroup(t,day),'board-item-')}
  </div>${cloudReadOnly?'':selectionBar(boardPicks.size,'board-move','날짜 이동','board-clear')}`;
}
function importBoardPlaces(t,text) {
  const names=String(text||'').split(/\r?\n/).map(name=>name.trim()).filter(Boolean);
  if(!names.length) return '한 줄에 한 곳씩 입력해 주세요.';
  if(names.length>50||names.some(name=>name.length>120)) return '한 번에 50곳, 장소 이름은 120자까지 담을 수 있어요.';
  const seen=new Set(t.places.map(place=>placeNameKey(place.name)));
  const additions=[];
  for(const name of names){
    if(seen.has(placeNameKey(name))) continue;
    seen.add(placeNameKey(name));
    additions.push({id:newId('place-'),name,area:'',category:'기타'});
  }
  if(!additions.length) return '이름이 같은 장소는 이미 보관함에 있어요.';
  const previous=t.places;
  t.places=[...previous,...additions];
  if(save()) return '';
  t.places=previous;
  return saveIssue||'장소를 저장하지 못했어요.';
}
function moveBoardItems(t,ids,targetDate,targetId='',after=false) {
  const days=dates(t.start,t.end);
  if(!days.includes(targetDate)) return '여행 기간 안에서 날짜를 선택해 주세요.';
  const selected=new Set(ids),eligible=days.flatMap(date=>scheduleGroup(t,date)).filter(row=>selected.has(row.id));
  if(eligible.length!==selected.size||eligible.some(row=>!boardCanMove(row))) return '일정이 바뀌었어요. 다시 선택해 주세요.';
  const moving=eligible.filter(row=>row.date!==targetDate);
  if(!moving.length) return '현재와 다른 날짜를 선택해 주세요.';
  const movingIds=new Set(moving.map(row=>row.id));
  let working={...t,itinerary:t.itinerary.filter(row=>!movingIds.has(row.id))};
  for(const date of new Set(moving.map(row=>row.date))){
    working={...working,itinerary:recalculateItineraryDay(working,date,scheduleGroup(working,date),itineraryDayStart(t,date))};
  }
  const entries=moving.map(row=>({...row,date:targetDate,travelMinutes:null,inboundFromId:null,inboundWindowMinutes:0}));
  const start=itineraryDayStart(t,targetDate),ordered=scheduleGroup(working,targetDate);
  let index=ordered.length;
  if(targetId){
    const target=ordered.findIndex(row=>row.id===targetId);
    if(target<0) return '놓을 위치가 바뀌었어요. 다시 시도해 주세요.';
    index=target+(after?1:0);
  }
  ordered.splice(index,0,...entries);
  const rows=recalculateItineraryDay(working,targetDate,ordered,start,index);
  if(!commitPlannerDay(t,targetDate,rows,t.scheduleDays)) return saveIssue||'일정을 저장하지 못했어요.';
  boardPicks.clear();
  day=targetDate;
  return '';
}
function placeBoardCard(t,id,date,targetId,after){
  const row=t.itinerary.find(item=>item.id===id);
  if(!row||!boardCanMove(row)||id===targetId) return;
  const before=structuredClone(t.itinerary),beforeDays=structuredClone(t.scheduleDays),originalDay=day;
  if(row.date===date){
    const last=scheduleGroup(t,date).at(-1)?.id;
    if(!reorderItinerary(t,date,id,targetId||last,targetId?after:true)) return;
  }else{
    const problem=moveBoardItems(t,[id],date,targetId,after);
    if(problem){toast(problem,'error');return;}
    render();
  }
  document.getElementById('board-item-'+id)?.focus({preventScroll:true});
  toast('일정 위치를 바꿨어요.','success',undoBoardMove(t,before,beforeDays,originalDay));
}
function undoBoardMove(t,before,beforeDays,originalDay){
  const saved=JSON.stringify([t.itinerary,t.scheduleDays,t.start,t.end]);
  return ()=>withTravelWrite(()=>{
    const currentTrip=trip();
    if(currentTrip?.id!==t.id||JSON.stringify([currentTrip.itinerary,currentTrip.scheduleDays,currentTrip.start,currentTrip.end])!==saved){
      toast('일정이 바뀌어 이동을 되돌릴 수 없어요.','error');return;
    }
    if(!commitItinerary(currentTrip,before,beforeDays)){toast(saveIssue,'error');return;}
    day=originalDay;render();toast('일정 이동을 되돌렸어요.');
  });
}
function saveJourneyPayment(t,key,id,values) {
  const source=t[key],row=source?.find(item=>item.id===id);
  if(!row) return '지출을 연결할 항목을 찾지 못했어요.';
  const raw=String(values.get('actualTotal')||'').trim();
  const amount=parseBudgetAmount(raw),payer=String(values.get('payer')||'').trim();
  const participants=[...new Set(String(values.get('participants')||'').split(/[,，]/).map(name=>name.trim()).filter(Boolean))];
  if(raw&&!Number.isSafeInteger(amount)) return '실제 지출을 원 단위 숫자로 입력해 주세요.';
  if(participants.length>100||[payer,...participants].some(name=>name.length>60)) return '이름은 60자, 참여자는 100명까지 입력해 주세요.';
  const next={...row};
  if(raw){
    Object.assign(next,{actualTotal:amount,payer,participants});
    if(key==='itinerary') next.paymentTracked=true;
  }else{
    for(const field of ['actualTotal','payer','participants','paymentTracked']) delete next[field];
  }
  t[key]=source.map(item=>item===row?next:item);
  if(save()) return '';
  t[key]=source;
  return saveIssue||'지출을 저장하지 못했어요.';
}
function journeyPaymentRows(t) {
  return ['flights','hotels','extras','itinerary'].flatMap(key=>t[key]
    .filter(row=>hasPayment(row)&&(key!=='itinerary'||row.budgetIncluded||row.paymentTracked))
    .map(row=>({key,row})));
}
function journeyShares(payments) {
  const balances=new Map();
  let missing=0;
  for(const {row} of payments) {
    const payer=typeof row.payer==='string'&&row.payer.trim();
    const people=Array.isArray(row.participants)?[...new Set(row.participants.filter(name=>typeof name==='string'&&name.trim()).map(name=>name.trim()))]:[];
    if(!payer||!people.length){missing++;continue;}
    const base=Math.floor(row.actualTotal/people.length),remainder=row.actualTotal%people.length;
    balances.set(payer,(balances.get(payer)||0)+row.actualTotal);
    people.forEach((name,index)=>balances.set(name,(balances.get(name)||0)-base-(index<remainder?1:0)));
  }
  return {balances,missing};
}
function journeyReport(t) {
  if(cloudReadOnly) return '';
  const visits=t.itinerary.filter(row=>row.visited).sort((a,b)=>a.date.localeCompare(b.date)||(a.scheduleOrder??0)-(b.scheduleOrder??0));
  const payments=journeyPaymentRows(t);
  const {balances,missing}=journeyShares(payments);
  return `<div class="journey-report-grid">
    <section class="panel"><h3 class="heading">실제 지출과 분담</h3>
      ${payments.length?`<ul class="journey-report-list">${payments.map(({key,row})=>`<li>
        <div><strong>${E(row.name||row.carrier||'지출')}</strong>
        <span>${W.money(row.actualTotal)}${row.payer?' · '+E(row.payer):''}</span></div>
        ${journeyPaymentButton(key,row,'분담 수정')}</li>`).join('')}</ul>`:'<p class="hint">기록한 실제 지출이 없어요.</p>'}
      ${missing?`<p class="hint">결제자 또는 참여자를 입력하면 분담을 계산해요. 입력 대기 ${missing}건</p>`:''}
      ${balances.size?`<dl class="journey-balances">${[...balances].map(([name,balance])=>`<div><dt>${E(name)}</dt><dd>${balance>0?'받을 금액':balance<0?'보낼 금액':'차액 없음'} ${W.money(Math.abs(balance))}</dd></div>`).join('')}</dl>`:''}
    </section>
    <section class="panel"><h3 class="heading">방문 기록 <small>${visits.length}곳</small></h3>
      ${visits.length?`<ul class="journey-report-list">${visits.map(row=>`<li><div><strong>${E(row.name)}</strong>
        <span>${W.date(row.date)}${row.place&&row.place!==row.name?' · '+E(row.place):''}</span></div>
        ${journeyDirections(t,row)}</li>`).join('')}</ul>`:'<p class="hint">여행 중 방문 완료를 누르면 여기에 기록돼요.</p>'}
    </section>
  </div>`;
}

function plans(t) {
  const dd=dates(t.start,t.end);
  const hidden=outsideItinerary(t);
  if(!dd.includes(day)) day=dd[0];
  if(!dd.includes(placePickupDate)) placePickupDate=day;
  if(tableDayFilter!=='all'&&!dd.includes(tableDayFilter)) tableDayFilter='all';
  return `<div class="planner${plannerEditing?' is-editing':''}">
    <header class="info-row"><div><h2 class="heading">여행 일정</h2></div>
      <div class="flexgap"><button class="btn ghost" type="button" data-act="plan-export">공유·내보내기</button>
      </div></header>
    <div class="subtabs planner-view-tabs" aria-label="일정 보기">${[['board','일정 보드'],['schedule','타임라인'],['table','전체 일정'],['places','장소 보관함']].map(([id,label])=>`<button type="button" class="subtab ${scheduleView===id?'active':''}" data-act="schedule-view" data-id="${id}" aria-pressed="${scheduleView===id}"><span class="tab-selection" aria-hidden="true"></span><span>${label}</span></button>`).join('')}</div>
    ${scheduleView==='board'?'<p class="hint">장소를 날짜에 담고 카드를 옮겨 방문 순서를 정하세요.</p>':scheduleView==='schedule'?'<p class="hint">시작 시각과 체류·이동 시간을 조정하세요.</p>':''}
    ${hidden.length?`<div class="info-row"><p class="hint">여행 기간 밖에 일정 ${hidden.length}개가 있어요. 기간을 늘리면 다시 볼 수 있어요.</p><button class="btn tiny ghost" type="button" data-act="edit-trip">여행 기간 수정</button></div>`:''}
    ${dd.length?scheduleView==='board'?journeyBoard(t,dd):scheduleView==='places'?plannerPlaces(t):scheduleView==='table'?plannerTable(t,dd):plannerDaily(t,dd):'<p class="hint planner-empty">여행 날짜를 먼저 정해 주세요.</p>'}
  </div>`;
}
function insertionBudget(t,anchor){
  const rows=scheduleGroup(t,anchor.date),index=rows.findIndex(row=>row.id===anchor.id);
  const fixed=rows.findIndex((row,i)=>i>index&&itineraryFixed(row));
  const next=rows[index+1],oldLeg=next&&itineraryLeg(next,anchor);
  const end=itineraryStartMinute(anchor)+itineraryDuration(anchor);
  let occupied=0,travel=0,waiting=0,unknown=0;
  for(let i=index+1;i<=fixed;i++){
    const leg=itineraryLeg(rows[i],rows[i-1]);
    if(i>index+1){
      travel+=leg.travelMinutes??0;
      if(leg.travelMinutes===null) unknown++;
    }
    if(i<fixed){
      occupied+=itineraryDuration(rows[i]);
      waiting+=Math.max(0,leg.windowMinutes-(leg.travelMinutes??0));
    }
  }
  return {at:end,until:fixed<0?null:itineraryStartMinute(rows[fixed]),occupied,travel,waiting,unknown,
    following:next?.id,outbound:oldLeg?.travelMinutes??null,
    carriedWait:next&&!itineraryFixed(next)?Math.max(0,oldLeg.windowMinutes-(oldLeg.travelMinutes??0)):0};
}
function insertTimeFields(b){
  const minutes=(key,label,value)=>`<div class="fgroup"><label for="insert-${key}">${label} (분)</label><input type="number" id="insert-${key}" name="${key}" min="0" max="1440" step="1" value="${value??''}" placeholder="미입력"></div>`;
  return minutes('travelMinutes','앞 일정 → 새 일정',null)+(b.following?minutes('followingTravel','새 일정 → 다음 일정',b.outbound):'')
    +(b.outbound!==null?'<small class="hint full">다음 일정까지는 기존 이동 시간을 넣었어요. 새 장소에 맞게 바꿀 수 있어요.</small>':'')
    +'<div class="insert-budget full" id="insert-budget" role="status" aria-live="polite"></div>';
}
function refreshInsertionBudget(){
  const box=document.getElementById('insert-budget'),form=box?.closest('form');
  if(!form||!modal?.after) return;
  const b=modal.budget,values=form.elements;
  if(b.until===null){box.textContent='이후에 시간이 고정된 일정이 없어요.';return;}
  const inbound=values.travelMinutes.value,outbound=values.followingTravel.value;
  const travel=b.travel+Number(inbound)+Number(outbound);
  const start=values.fixed.checked?itineraryMinute(values.start.value):null;
  const startDelay=start===null?0:Math.max(0,start+1440*Math.floor(b.at/1440)-b.at-Number(inbound));
  const waiting=b.waiting+startDelay;
  const gap=b.until-b.at,free=gap-b.occupied-travel-waiting,over=Number(values.durationMinutes.value)-free;
  const missing=b.unknown+(inbound===''?1:0)+(outbound===''?1:0);
  const parts=['기존 일정 '+b.occupied+'분','이동 '+travel+'분'];
  if(waiting) parts.push('대기 '+waiting+'분');
  box.innerHTML=`<small>다음 고정 일정까지 ${gap}분 · ${parts.join(' · ')}</small>
    <strong>추가 가능한 체류 시간 ${missing?'최대 ':''}${Math.max(0,free)}분</strong>
    ${missing?`<small>이동 시간 미입력 ${missing}구간 · 입력하면 다시 계산해요.</small>`:''}
    ${over>0?`<small class="insert-overlap">지금 입력한 체류 시간으로는 다음 고정 일정과 ${over}분 겹쳐요.</small>`:''}`;
}
function plannerItemForm(t,data) {
  const fixed=itineraryFixed(data);
  const anchor=itineraryClock(itineraryDayStart(t,data.date||day));
  const duration=itineraryDuration(data);
  const category=data.category||'관광';
  const categories=[...new Set(['관광','식비','교통','쇼핑','기타',category])];
  const cost=data.per||'';
  const needsWonCost=!cost&&(data.mobileCost>0||data.foreignCost>0);
  return `<div class="fgroup full"><label for="planner-item-title">일정 이름</label>
      <input id="planner-item-title" type="text" name="name" value="${E(data.name||'')}" required></div>
    <div class="fgroup"><label for="planner-item-date">날짜</label>
      <input id="planner-item-date" type="date" name="date" ${modal?.after?'readonly':''} value="${E(data.date||day)}" min="${E(t.start)}" max="${E(t.end)}" required></div>
    <div class="fgroup"><label for="planner-item-place">장소</label>
      <input id="planner-item-place" type="text" name="place" value="${E(data.place||'')}"></div>
    <div class="fgroup"><span class="clock-field-name">체류 시간</span>
      ${clockField('durationMinutes','체류 시간',duration,{id:'planner-item-duration',duration:true,required:true})}</div>
    ${modal?.after?insertTimeFields(modal.budget):''}
    <div class="fgroup"><label for="planner-item-category">카테고리</label>
      <select id="planner-item-category" name="category">${pairsOptions(categories.map(value=>[value,value]),category)}</select></div>
    <div class="fgroup full planner-fixed-field"><label class="planner-inline">
      <input type="checkbox" name="fixed" id="planner-fixed" ${fixed?'checked':''}> 시작 시간 고정</label>
      <fieldset id="planner-fixed-time" class="planner-exact-time" ${fixed?'':'hidden disabled'}>
        <legend class="visually-hidden">고정 시작 시간</legend>
        ${clockField('start','고정 시작 시간',data.start||anchor,{required:true})}
      </fieldset></div>
    ${formOptionalSection('메모',`<div class="fgroup full"><label for="planner-item-memo">메모</label>
      <textarea id="planner-item-memo" name="memo">${E(data.memo||'')}</textarea></div>`,!!data.memo)}
    ${formOptionalSection('비용·지도',`
      <div class="fgroup"><label for="form-per">1인 비용 (원)</label>
        <input id="form-per" type="number" inputmode="numeric" name="per" min="0" step="1" value="${E(cost)}" ${needsWonCost?'aria-describedby="planner-money-hint"':''}>
        ${needsWonCost?'<small id="planner-money-hint" class="hint">원화 금액을 직접 입력해 주세요.</small>':''}</div>
      ${formField('people','참여 인원','number',data.people??t.people)}
      ${actualAmountField(data.actualTotal)}
      ${formField('mapLink','구글 지도 링크','text',data.mapLink||'')}
      ${formField('routeArea','방문 지역','text',data.routeArea||'')}
      <div class="fgroup"><label for="planner-mode">이동 수단</label>
        <select id="planner-mode" name="travelMode">${pairsOptions([['','기본 도보'],...routeOptions],data.travelMode||'')}</select></div>
    `,!!(cost||hasPayment(data)||needsWonCost||data.mapLink||data.routeArea||data.travelMode&&data.travelMode!=='walking'||data.people&&data.people!==t.people))}`;
}
function checklistItemForm(kind,data) {
  const task=kind==='task',label=task?'할 일':'챙길 물건';
  const categories=[...new Set([...checklistTypes[kind],data.category||'기타'])];
  return formField('text',label,'text',data.text||'')
    +`<div class="fgroup"><label for="prep-check-category">분류</label>
      <select id="prep-check-category" name="category">${pairsOptions(categories.map(value=>[value,value]),data.category||'기타')}</select></div>`
    +(task?formField('due','마감일 (선택)','date',data.due||''):'')
    +formField('memo','메모','textarea',data.memo||'');
}
function movePlannerItem(t,id,delta) {
  const item=t.itinerary.find(row=>row.id===id);
  if(!item) return;
  const rows=scheduleGroup(t,item.date),target=rows[rows.findIndex(row=>row.id===id)+delta];
  if(target) reorderItinerary(t,item.date,id,target.id,delta>0);
}
function beginPlannerDrag(e) {
  if(cloudReadOnly) return;
  if(plannerDrag||e.button!==0) return;
  const handle=e.target.closest('[data-plan-handle],[data-plan-duration]');
  if(!handle||handle.disabled) return;
  const row=handle.closest('[data-plan-id]');
  if(!row) return;
  plannerDrag={pointer:e.pointerId,source:row,id:row.dataset.planId,date:row.dataset.planDate,x:e.clientX,y:e.clientY,target:null,active:false};
  if(handle.dataset?.planDuration!==undefined){
    const card=handle.closest('.planner-card'),duration=Number(handle.dataset.planDuration);
    const input=card.querySelector('input[name="durationMinutes"]');
    plannerDrag.resize={card,handle,label:handle.querySelector('[data-duration-label]'),input,originalInput:input?.value,
      duration,draft:duration,scrollTop:window.scrollY};
    document.documentElement.classList.add('is-resizing-itinerary');
  }
  handle.setPointerCapture?.(e.pointerId);
}
function plannerDurationFromPointer(drag,clientY) {
  const {duration,scrollTop}=drag.resize;
  // Use pointer and scroll coordinates so the growing card cannot affect the next step.
  const steps=Math.trunc((clientY-drag.y+window.scrollY-scrollTop)/5);
  if(!steps) return duration;
  const start=steps>0?Math.floor(duration/5):Math.ceil(duration/5);
  return Math.max(0,Math.min(1440,(start+steps)*5));
}
function previewPlannerDuration(resize,duration) {
  resize.draft=duration;
  resize.card.style.setProperty('--planner-duration-space',plannerDurationSpace(duration)+'px');
  resize.handle.setAttribute('aria-valuenow',duration);
  resize.handle.setAttribute('aria-valuetext',duration+'분');
  resize.label.textContent=duration+'분';
  if(resize.input){
    const value=duration===resize.duration?resize.originalInput:String(duration);
    const picker=resize.input.closest?.('[data-clock-picker]');
    if(picker) setClockField(picker,pickerDuration(value));
    else resize.input.value=value;
  }
}
function updatePlannerDrag(e) {
  const drag=plannerDrag;
  if(!drag||drag.pointer!==e.pointerId) return;
  if(drag.resize){
    const resize=drag.resize;
    const duration=plannerDurationFromPointer(drag,e.clientY);
    resize.card.classList.toggle('is-resizing',duration!==resize.duration);
    if(duration!==resize.draft) previewPlannerDuration(resize,duration);
    return;
  }
  if(!drag.active&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<7) return;
  drag.active=true;
  drag.source.classList.add('is-dragging');
  if(e.clientY<65) window.scrollBy?.(0,-22);
  else if(e.clientY>window.innerHeight-65) window.scrollBy?.(0,22);
  drag.target?.classList.remove('drop-before','drop-after');
  const row=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-plan-id]');
  drag.target=row&&row.dataset.planDate===drag.date&&row!==drag.source?row:null;
  if(!drag.target) return;
  const bounds=drag.target.getBoundingClientRect();
  drag.after=e.clientY>bounds.top+bounds.height/2;
  drag.target.classList.add(drag.after?'drop-after':'drop-before');
}
function endPlannerDrag(e) {
  const drag=plannerDrag;
  if(!drag||drag.pointer!==e.pointerId) return;
  plannerDrag=null;
  if(drag.resize){
    const resize=drag.resize;
    resize.card.classList.remove('is-resizing');
    try{
      if(e.type==='pointerup'&&drag.source.isConnected){
        const duration=plannerDurationFromPointer(drag,e.clientY);
        if(duration!==resize.duration){
          withTravelWrite(()=>{
            if(drag.source.isConnected&&!resizeItinerary(trip(),drag.date,drag.id,duration)) previewPlannerDuration(resize,resize.duration);
          });
          return;
        }
      }
      if(resize.draft!==resize.duration) previewPlannerDuration(resize,resize.duration);
      if(!e.type&&resize.handle.hasPointerCapture?.(e.pointerId)) resize.handle.releasePointerCapture(e.pointerId);
    }finally{
      document.documentElement.classList.remove('is-resizing-itinerary');
    }
    return;
  }
  drag.source.classList.remove('is-dragging');
  drag.target?.classList.remove('drop-before','drop-after');
  if(e.type==='pointerup'&&drag.active&&drag.target&&drag.source.isConnected){
    withTravelWrite(()=>{
      if(drag.source.isConnected) reorderItinerary(trip(),drag.date,drag.id,drag.target.dataset.planId,drag.after);
    });
  }
}

const managedExpenseTabs=[
  {id:'food',label:'식비',color:'#FF8024'},
  {id:'transport',label:'교통',color:'#00A897'}
];
const otherExpenseCategory={id:'other',label:'기타',color:'#E83D94'};
const otherExpenseLabels=['관광','쇼핑','보험','통신',otherExpenseCategory.label];
const tabExpenseCategory=label=>managedExpenseTabs.find(category=>category.label===label);
const otherExpenseLabel=label=>otherExpenseLabels.includes(label)?label:otherExpenseCategory.label;
const budgetPalette=[
  {id:'flight',label:'항공',color:'#265BFF'},
  {id:'hotel',label:'숙박',color:'#803EFF'},
  ...managedExpenseTabs,
  otherExpenseCategory
];
let budgetUnit='total';
let budgetMode='planned';
const selectedBudgetCategories=new Set();
let showAllBudgetDetails=false;
function resetBudgetDetails(mode='planned'){
  budgetMode=mode;
  selectedBudgetCategories.clear();
  showAllBudgetDetails=false;
}
function expenseGroupId(label) {
  return tabExpenseCategory(label)?.id||otherExpenseCategory.id;
}
function expenseSum(items) {
  return items.reduce((sum,item)=>sum+(+item.total||0),0);
}
function budgetGroups(trip,totals,mode='planned') {
  const paid=mode==='paid';
  const selectedEntries=kind=>{
    if(!paid) return bookingProgress(trip,kind).entries.filter(entry=>entry.chosen);
    const [key,items]=bookingKeys(kind);
    return trip[items].filter(hasPayment).map(chosen=>({chosen,group:trip[key].find(group=>group.id===chosen.groupId)||{name:''}}));
  };
  const flightItems=selectedEntries('flight').map(({group,chosen:item})=>({
    id:item.id,title:bookingName(item,'flight'),people:item.people||group.people||trip.people,note:[group.name,[item.from,item.to].filter(Boolean).join(' → ')].filter(Boolean).join(' · '),
    total:paid?item.actualTotal:item.total,missingPrice:!paid&&!bookingPriceKnown(item)
  }));
  const hotelItems=selectedEntries('hotel').map(({group,chosen:item})=>({
    id:item.id,title:bookingName(item,'hotel'),people:item.people||group.people||null,note:[bookingGroupName(group,'hotel'),item.location].filter(Boolean).join(' · '),
    total:paid?item.actualTotal:item.total,missingPrice:!paid&&!bookingPriceKnown(item)
  }));
  const groups=[
    {...budgetPalette[0],items:flightItems,total:totals.flight,empty:paid?'결제 금액 미입력':'선택된 항공권 없음'},
    {...budgetPalette[1],items:hotelItems,total:totals.hotel,empty:paid?'결제 금액 미입력':'선택된 숙소 없음'}
  ];
  const groupedExpenses=new Map(budgetPalette.slice(2).map(category=>[category.id,[]]));
  const expenses=paid?trip.extras.filter(hasPayment).map(item=>({...item,total:item.actualTotal})):trip.extras.filter(item=>!item.carriedPayment||item.total>0);
  for(const expense of [...expenses,...itineraryExpenses(trip,mode)]) {
    groupedExpenses.get(expenseGroupId(expense.category)).push({
      id:expense.id,title:expense.name,status:expense.status,total:expense.total,category:expense.category,note:expense.memo,
      editable:!expense.itinerary,itinerary:expense.itinerary,people:expense.people||trip.people,assumedPeople:!expense.people
    });
  }
  for(const category of budgetPalette.slice(2)){
    const items=groupedExpenses.get(category.id);
    groups.push({...category,total:expenseSum(items),items});
  }
  return groups;
}
function budgetMoney(amount,trip,unit=budgetUnit) {
  const people=Math.max(1,trip.people);
  return W.money((+amount||0)/(unit==='person'?people:1));
}
function budgetChartArcs(groups) {
  const amounts=new Map(groups.map(group=>[group.id,Math.max(0,group.total)]));
  const total=[...amounts.values()].reduce((sum,amount)=>sum+amount,0);
  let start=0;
  return budgetPalette.map(category=>{
    const length=total?(amounts.get(category.id)||0)/total*100:0;
    const arc={...category,start,length};
    start+=length;
    return arc;
  });
}
function budgetChart(trip,total,groups,selectedCount,priceUnknown=false) {
  const arcs=budgetChartArcs(groups);
  return `<div class="budget-chart-visual">
    <svg id="budget-chart" data-trip="${E(trip.id)}" viewBox="0 0 180 180" aria-hidden="true">
      <circle class="budget-chart-track" cx="90" cy="90" r="72"/>
      <g transform="rotate(-90 90 90)">
        ${arcs.map(arc=>`<circle class="budget-arc" cx="90" cy="90" r="72" pathLength="100" stroke="${arc.color}"
          stroke-dasharray="${arc.length} ${100-arc.length}" stroke-dashoffset="${-arc.start}" pointer-events="${arc.length?'stroke':'none'}"
          data-act="budget-category" data-id="${arc.id}" data-budget-arc="${arc.id}" data-length="${arc.length}"/>`).join('')}
      </g>
    </svg>
    <div class="budget-chart-center" aria-live="polite"><span>${selectedCount?`선택 ${selectedCount}개 합계`:budgetUnit==='person'?`전체 ${trip.people}명 기준 평균`:'전체 합계'}</span><strong>${priceUnknown?'가격 미입력':budgetMoney(total,trip)}</strong></div>
  </div>`;
}
let budgetAnimationFrame=null;
function budgetChartSnapshot() {
  const chart=document.querySelector('#budget-chart');
  if(!chart?.dataset?.trip) return null;
  return {trip:chart.dataset.trip,lengths:new Map([...chart.querySelectorAll('[data-budget-arc]')].map(arc=>[
    arc.dataset.budgetArc, Number.parseFloat(arc.getAttribute('stroke-dasharray'))||0
  ]))};
}
function animateBudgetChart(previous) {
  if(budgetAnimationFrame!==null){
    window.cancelAnimationFrame(budgetAnimationFrame);
    budgetAnimationFrame=null;
  }
  const chart=document.querySelector('#budget-chart');
  if(!chart?.dataset?.trip || !window.requestAnimationFrame || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const from=previous?.trip===chart.dataset.trip?previous.lengths:new Map();
  const arcs=[...chart.querySelectorAll('[data-budget-arc]')].map(node=>({
    node,from:from.get(node.dataset.budgetArc)||0,to:Number(node.dataset.length)
  }));
  if(!arcs.some(arc=>Math.abs(arc.to-arc.from)>0.001)) return;
  // Calculate each start from the preceding lengths at every frame so the colors stay joined.
  const draw=progress=>{
    let start=0;
    for(const arc of arcs){
      const length=Math.min(100,Math.max(0,arc.from+(arc.to-arc.from)*progress));
      arc.node.setAttribute('stroke-dasharray',`${length.toFixed(5)} ${(100-length).toFixed(5)}`);
      arc.node.setAttribute('stroke-dashoffset',(-start).toFixed(5));
      arc.node.setAttribute('pointer-events',length>0.001&&arc.to>0?'stroke':'none');
      start+=length;
    }
  };
  draw(0);
  const started=performance.now();
  const duration=previous?.trip===chart.dataset.trip?480:620;
  const frame=now=>{
    budgetAnimationFrame=null;
    const progress=Math.min(1,(now-started)/duration);
    draw(1-Math.pow(1-progress,3));
    if(progress<1) budgetAnimationFrame=window.requestAnimationFrame(frame);
  };
  budgetAnimationFrame=window.requestAnimationFrame(frame);
}
function budgetGroupPriceUnknown(group) {
  return group.items.length>0&&group.items.every(item=>item.missingPrice);
}
function budgetCategoryDetails(trip,group) {
  const isOther=group.id===otherExpenseCategory.id;
  return `<section class="budget-details" aria-labelledby="budget-details-${group.id}">
    <div class="budget-details-header">
      <div><h4 id="budget-details-${group.id}">${group.label} 상세</h4><span class="hint budget-details-subtotal">${budgetUnit==='person'?`전체 ${trip.people}명 기준 평균`:'전체 인원 소계'} · ${budgetGroupPriceUnknown(group)?'가격 미입력':budgetMoney(group.total,trip)}</span></div>
      ${isOther?'':`<button class="btn tiny soft" data-act="tab" data-id="${group.id}">${group.label} 탭으로 →</button>`}
    </div>
    ${isOther&&group.items.length?otherBudgetDetails(trip,group.items):budgetEntryList(trip,group,budgetUnit,false)}
    ${(isOther||managedExpenseTabs.some(category=>category.id===group.id))?`<div class="list-actions" data-edit-only>
      <button class="btn soft" data-act="add-extra" data-id="${group.id}">＋ ${isOther?'기타 예산':group.label} 추가</button></div>`:''}
  </section>`;
}
function otherBudgetDetails(trip,items) {
  return otherExpenseLabels.map(label=>{
    const entries=items.filter(item=>otherExpenseLabel(item.category)===label);
    if(!entries.length) return '';
    return `<div class="budget-subcategory">
      <div class="budget-subcategory-header"><h5>${label}</h5><span class="hint">${budgetMoney(expenseSum(entries),trip)}</span></div>
      ${budgetEntryList(trip,{items:entries})}
    </div>`;
  }).join('');
}
function budgetEntryList(trip,group,unit=budgetUnit,allowEdit=true) {
  return group.items.length?`<ul class="budget-entry-list">${group.items.map(item=>`
      <li><div class="budget-entry-copy"><strong>${E(item.title)}</strong>
        ${item.status?statusTag(item.status,['예약 완료','결제 완료'].includes(item.status)?'green':item.status==='예약 필요'?'orange':'muted-tag'):''}
        ${item.note?`<small>${E(item.note)}</small>`:''}
        ${item.people&&!item.missingPrice?`<small>${item.assumedPeople?'인원 미입력 · 전체':'참여'} ${E(item.people)}명${item.assumedPeople?' 기준':''} · 1인 ${W.money(item.total/item.people)}</small>`:''}</div>
        <div class="budget-entry-end">${unit==='person'?`<small>전체 ${trip.people}명 기준 평균</small>`:''}<strong>${item.missingPrice?'가격 미입력':budgetMoney(item.total,trip,unit)}</strong>
          ${allowEdit&&item.editable&&!cloudReadOnly?`${budgetMode==='planned'||managedExpenseTabs.some(category=>category.id===tab)?`<details class="ds-inline" id="expense-inline-${E(item.id)}"><summary class="btn ds-text">금액 수정</summary>
            <form data-expense-amount="${E(item.id)}"><label class="visually-hidden" for="expense-amount-${E(item.id)}">${E(item.title)} 전체 금액</label>
            <input class="field" id="expense-amount-${E(item.id)}" name="total" type="text" inputmode="numeric" value="${W.fmt(item.total)}" required>
            <button class="btn soft" type="submit">저장</button><p class="form-error" role="alert"></p></form></details>`:''}
            <button class="edit-text" data-act="edit-extra" data-id="${E(item.id)}" aria-label="${E(item.title)} 수정">상세 수정</button>`:''}
          ${item.itinerary?`<button class="edit-text" data-act="open-budget-itinerary" data-id="${E(item.id)}">일정 보기</button>`:''}</div>
      </li>`).join('')}</ul>`:`<p class="hint budget-empty">${group.empty||'등록한 항목이 없어요.'}</p>`;
}
function expenseTabPage(trip,totals,category) {
  const group=budgetGroups(trip,totals).find(item=>item.id===category.id);
  return `<div class="info-row"><div><h2 class="heading">${category.label}</h2>
    <p class="hint">등록한 비용은 여행 요약에 반영돼요.</p></div>
    </div>
  <section class="panel expense-tab-panel" aria-labelledby="expense-tab-title">
    <div class="expense-tab-heading">
      <div><h3 class="heading" id="expense-tab-title">${category.label} 합계</h3>
      <p class="hint">${group.items.length}개 항목 · 전체 ${trip.people}명 기준 평균 ${budgetMoney(group.total,trip,'person')}</p></div>
      <div class="expense-tab-total"><span>전체 금액</span><strong>${budgetMoney(group.total,trip,'total')}</strong></div>
    </div>
    ${budgetEntryList(trip,{...group,empty:`등록한 ${category.label} 항목이 없어요.`},'total')}
  </section>`;
}
function bookingAttention(progress,kind) {
  const count=progress.entries.length;
  const pending=progress.entries.filter(item=>!reservationState(item.chosen).confirmed);
  const booked=count-pending.length;
  const unpriced=progress.entries.filter(item=>item.chosen&&!bookingPriceKnown(item.chosen));
  const tags=[];
  if(booked) tags.push(['예약 확정'+(count>1?` ${booked}개`:''),'green']);
  if(pending.length||!count) tags.push(['예약 진행 중'+(count>1?` ${pending.length}개`:''),'red']);
  if(unpriced.length) tags.push([`가격 미입력 ${unpriced.length}건`,'orange']);
  if(progress.overlaps) tags.push(['투숙 기간 겹침','orange']);
  const group=pending.find(entry=>!entry.chosen)?.group;
  const item=pending.find(entry=>entry.chosen)||unpriced[0];
  const target=progress.overlaps?'booking-summary-title':group?'booking-group-'+group.id
    :item?`selected-${kind}-${item.chosen.id}`:count?'booking-summary-title':'booking-page-title';
  return {text:count>1?`전체 ${count}개 그룹`:count?'':'그룹을 추가해 주세요.',tags,target};
}
function overviewAttention(t,flight,stay) {
  const today=plannerLocalClock(t).date;
  let todayPanel='';
  if(t.status==='planning'&&hasTravelDates(t)&&t.start<=today&&today<=t.end){
    const rows=scheduleGroup(t,today);
    todayPanel=`<section class="panel overview-today" aria-labelledby="overview-today-title">
      <div><h3 id="overview-today-title">오늘 일정</h3><p>${W.date(today)} · ${rows.length?rows.length+'개 일정':'아직 일정이 없어요.'}</p></div>
      <button class="btn" type="button" data-act="overview-today">오늘 일정 보기 <span aria-hidden="true">›</span></button>
    </section>`;
  }
  return `${todayPanel}<section class="panel overview-attention" aria-labelledby="overview-actions-title">
    <h3 id="overview-actions-title">예약 현황</h3>
    <div class="overview-attention-grid">${[['항공','flight',flight],['숙박','hotel',stay]].map(([label,kind,progress])=>{
      const item=bookingAttention(progress,kind);
      return `<button class="overview-check" type="button" data-act="overview-booking" data-id="${kind}">
        <span class="overview-check-head"><strong>${label}</strong><span aria-hidden="true">›</span></span>
        ${item.text?`<span class="overview-check-progress">${E(item.text)}</span>`:''}
        <span class="overview-check-states">${item.tags.map(([text,tone])=>statusTag(text,tone)).join('')}</span>
      </button>`;
    }).join('')}</div>
  </section>`;
}
function focusTripSection(target){
  const node=document.getElementById(target);
  node?.scrollIntoView?.({block:'start'});
  node?.focus({preventScroll:true});
}
function summary(trip,totals,{settlement=false}={}) {
  const expected=totals, paid=sums(trip,'paid');
  const actual=budgetMode==='paid';
  totals=actual?paid:expected;
  const groups=budgetGroups(trip,totals,budgetMode);
  const available=new Set(groups.map(group=>group.id));
  for(const id of selectedBudgetCategories) if(!available.has(id)) selectedBudgetCategories.delete(id);
  const selected=groups.filter(group=>selectedBudgetCategories.has(group.id));
  const details=showAllBudgetDetails?groups:selected;
  const chartGroups=selected.length?selected:groups;
  const chartTotal=selected.length?selected.reduce((sum,group)=>sum+group.total,0):totals.total;
  const personView=budgetUnit==='person';
  const flightProgress=bookingProgress(trip,'flight'),stayProgress=bookingProgress(trip,'hotel');
  const hasMissingBooking=[flightProgress,stayProgress].some(progress=>!progress.entries.length||progress.selected<progress.entries.length);
  const missingBookingPrices=flightProgress.missingPrices+stayProgress.missingPrices;
  return `<div class="info-row"><div><h2 class="heading">${settlement?'여행 정산':'여행 예산'}</h2></div><button class="btn ghost" data-act="print">일정 내보내기</button></div>
  ${settlement?'':overviewAttention(trip,flightProgress,stayProgress)}
  <section class="panel budget-overview" aria-labelledby="budget-total-title">
    <div class="budget-overview-header"><h3 class="heading" id="budget-total-title">${actual?'실제 결제 금액':'예상 여행 경비'}</h3>
      <div class="budget-unit-switch" aria-label="비용 보기" role="group">${[['total','전체'],['person','1인 평균']].map(([id,label])=>`<button type="button" id="budget-unit-${id}" class="${budgetUnit===id?'is-active':''}" data-act="budget-unit" data-id="${id}" aria-pressed="${budgetUnit===id}">${label}</button>`).join('')}</div>
    </div>
    <div class="budget-mode" role="group" aria-label="예산 금액 종류">${[['planned','예상 금액',expected.total],['paid','실제 결제 금액',paid.total]].map(([id,label,value])=>
      `<button type="button" id="budget-mode-${id}" class="btn ${budgetMode===id?'soft':'ghost'}" data-act="budget-mode" data-id="${id}" aria-pressed="${budgetMode===id}"><span>${label}</span><strong>${budgetMoney(value,trip)}</strong></button>`).join('')}</div>
    <div class="budget-total-amount" aria-live="polite"><span class="budget-total-label">${personView?`전체 ${trip.people}명 기준 평균`:'전체 금액 · '+trip.people+'명'}</span><strong>${budgetMoney(totals.total,trip)}</strong></div>
    <p class="budget-secondary">${personView?'전체 금액 · '+trip.people+'명':`전체 ${trip.people}명 기준 평균`} <strong>${budgetMoney(totals.total,trip,personView?'total':'person')}</strong></p>
    ${actual?'<p class="budget-total-hint">직접 입력한 결제 금액만 합산해요.</p>':hasMissingBooking?'<p class="budget-total-hint">아직 선택하지 않은 항공·숙박은 합계에서 제외돼요.</p>':''}
    ${!actual&&missingBookingPrices?`<p class="budget-total-hint">선택한 항공·숙박 중 가격 미입력 ${missingBookingPrices}건은 합계에서 제외돼요.</p>`:''}
    ${stayProgress.overlaps?'<p class="budget-total-hint">선택한 숙박 기간이 겹쳐요. 숙박 탭에서 확인해 주세요.</p>':''}
  </section>
  <section class="panel budget-breakdown" aria-labelledby="budget-breakdown-heading">
    <div class="budget-breakdown-header"><div><h3 class="heading" id="budget-breakdown-heading">${actual?'실제 결제 구성':'예상 비용 구성'}</h3>
      <p class="hint">카테고리를 여러 개 선택하면 합계와 상세를 함께 볼 수 있어요.</p></div>
      <div class="budget-breakdown-actions">
        <button type="button" class="btn tiny ghost" id="budget-full-view" data-act="budget-full-view" aria-expanded="${showAllBudgetDetails}" aria-controls="budget-category-details">${showAllBudgetDetails?'전체 접기':'전체 보기'}</button>
        </div></div>
    <div class="budget-breakdown-body">
      ${budgetChart(trip,chartTotal,chartGroups,selected.length,selected.length>0&&selected.every(budgetGroupPriceUnknown))}
      <div class="budget-categories" role="group" aria-label="비교할 예산 카테고리">${groups.map(group=>`
        <button type="button" class="budget-category ${selectedBudgetCategories.has(group.id)?'is-active':''}" id="budget-category-${group.id}" data-act="budget-category" data-id="${group.id}"
          aria-pressed="${selectedBudgetCategories.has(group.id)}" aria-controls="budget-category-details">
          <span class="budget-category-dot" style="--category-color:${group.color}" aria-hidden="true"></span>
          <span class="budget-category-name"><strong>${group.label}</strong>${!group.items.length&&group.empty?`<small>${group.empty}</small>`:''}</span>
          <span class="budget-category-amount">${budgetGroupPriceUnknown(group)?'가격 미입력':budgetMoney(group.total,trip)}</span>
        </button>`).join('')}</div>
    </div>
    <div id="budget-category-details" ${details.length?'':'hidden'}>${details.map(group=>budgetCategoryDetails(trip,group)).join('')}</div>
  </section>`;
}
function formField(name,label,type='text',value='',options='') {
  const id='form-'+name;
  const required=['title','name','people','start','end','date','out','back','checkin','checkout','total'].includes(name);
  let control;
  if(type==='select'){
    const choices=options.split('|').map(option=>[option,option]);
    control=`<select id="${id}" name="${name}" required>${pairsOptions(choices,String(value))}</select>`;
  }else if(type==='textarea'){
    control=`<textarea id="${id}" name="${name}">${E(value)}</textarea>`;
  }else{
    const step=type==='number'&&['stars','area'].includes(name)?'step="any"':'';
    control=`<input id="${id}" type="${type}" name="${name}" value="${E(value)}" ${step} ${required?'required':''}>`;
  }
  return `<div class="fgroup"><label for="${id}">${label}</label>${control}</div>`;
}
function budgetAmountField(amount) {
  return `<div class="fgroup"><label for="budget-item-total">예상 전체 금액</label>
    <div class="budget-amount-input">
      <input id="budget-item-total" type="text" inputmode="numeric" name="total" autocomplete="off" required
        value="${amount==null?'':W.fmt(amount)}" aria-describedby="budget-amount-unit budget-amount-help">
      <span class="budget-amount-unit" id="budget-amount-unit">원</span>
    </div>
    <small class="budget-amount-help" id="budget-amount-help">이 항목에 드는 전체 비용을 입력해 주세요.</small></div>`;
}
function actualAmountField(amount,required=false) {
  return bookingField('actualTotal','실제 결제 전체 금액','text',amount==null?'':W.fmt(amount),{numeric:true,unit:'원',required});
}
function parseBudgetAmount(value) {
  const digits=value.trim().replaceAll(',','');
  if(!/^\d+$/.test(digits)) return NaN;
  const amount=Number(digits);
  return Number.isSafeInteger(amount)?amount:NaN;
}
function formatBudgetAmountInput(input,inputType) {
  const amount=parseBudgetAmount(input.value);
  if(!Number.isSafeInteger(amount)) return;
  const formatted=W.fmt(amount);
  if(formatted===input.value) return;

  let trailingDigits=input.value.slice(input.selectionStart).replace(/\D/g,'').length;
  let cursor=formatted.length;
  while(cursor>0 && trailingDigits>0){
    cursor--;
    if(formatted[cursor]!==',') trailingDigits--;
  }
  if(inputType==='deleteContentBackward' && formatted[cursor-1]===',') cursor--;
  input.value=formatted;
  input.setSelectionRange(cursor,cursor);
}
function budgetStatusField(status) {
  const choices=[['','선택 안 함'],...['예산','예약 필요','예약 완료','결제 완료'].map(label=>[label,label])];
  return `<div class="fgroup"><label for="budget-item-status">상태</label>
    <select id="budget-item-status" name="status">${pairsOptions(choices,status||'')}</select></div>`;
}
function helperDialog(id,label,body) {
  let dialog=document.getElementById(id);
  if(!dialog){
    dialog=document.createElement('dialog');
    dialog.id=id;
    dialog.className='danyeo-dialog danyeo-sheet';
    document.body.append(dialog);
  }
  dialog.setAttribute('aria-label',label);
  dialog.innerHTML=body;
  if(!dialog.open) dialog.showModal();
  return dialog;
}
function openPlannerPosition(t,id){
  const item=t?.itinerary.find(row=>row.id===id);
  if(!item) return;
  const rows=scheduleGroup(t,item.date);
  const current=rows.findIndex(row=>row.id===id);
  if(current<0||rows.length<2) return;
  const without=rows.filter(row=>row.id!==id);
  const choices=Array.from({length:rows.length},(_,index)=>{
    const label=index===current?`${index+1}번째 · 현재 위치`:without[index]?`${index+1}번째 · ${without[index].name} 앞`:`${index+1}번째 · 맨 끝`;
    return `<option value="${index}" ${index===current?'selected':''}>${E(label)}</option>`;
  }).join('');
  const dialog=helperDialog('planner-position-dialog','일정 순서 이동',`<form>
    <h2>순서 이동</h2><p class="hint">${E(item.name)}</p>
    <label class="export-date">새 위치<select name="position">${choices}</select></label>
    <p class="hint" data-position-message role="status"></p>
    <div class="flexgap"><button class="btn ghost" type="button" data-position-close>취소</button><button class="btn" type="submit">이동</button></div>
  </form>`);
  const form=dialog.querySelector('form');
  const focus=()=>document.getElementById('planner-item-title-'+id)?.focus({preventScroll:true});
  dialog.onclose=focus;
  dialog.onclick=event=>{if(event.target.closest('[data-position-close]')) dialog.close();};
  form.onsubmit=event=>{
    event.preventDefault();
    const destination=Number(form.elements.position.value);
    if(destination===current){dialog.close();return;}
    const after=destination===without.length;
    const target=after?without.at(-1):without[destination];
    withTravelWrite(()=>{
      if(!dialog.open) return;
      if(target&&reorderItinerary(t,item.date,id,target.id,after)) dialog.close();
      else form.querySelector('[data-position-message]').textContent=saveIssue||'일정 순서를 저장하지 못했어요.';
    });
  };
  form.elements.position.focus();
}
function renderModal(){const t=trip(),kind=modal.kind,data=modal.data||{},editing=!!modal.id;let title='',fields='',canDelete=editing,canSave=true,description='';
if(kind==='place-details'){
  const place=t.places.find(row=>row.id===modal.id);
  return `<div class="modal-cover ds-drawer"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
    <button class="close" type="button" data-act="close" aria-label="닫기">×</button>
    <h3 id="modal-title" tabindex="-1">${E(place?.name||'장소 상세')}</h3>
    ${place?`<p class="ds-meta">${E([place.category,place.area].filter(Boolean).join(' · '))}</p>
      ${[place.localName,place.localAddress,!cloudReadOnly&&place.memo].filter(Boolean).map(value=>`<p class="ds-place-copy">${E(value)}</p>`).join('')}
      <div class="modalactions">${extLink(placeMapHref(place,t),'지도 열기','btn ghost')}
        ${cloudReadOnly?'':`<button type="button" class="btn" data-act="edit-place" data-id="${E(place.id)}">수정</button>`}</div>`:'<p>장소를 찾을 수 없어요.</p>'}
  </section></div>`;
}
if(kind==='board-import'){
  title='여러 장소 담기';
  fields=formField('names','한 줄에 장소 이름 한 개씩 붙여넣어 주세요.','textarea','');
  canDelete=false;
}
if(kind==='place-category-batch'){
  title='선택한 장소 카테고리 변경';
  description=modal.ids.length+'개 선택';
  fields=formField('category','카테고리','select','기타',placeEditorCategories.join('|'));
}
if(kind==='board-move'){
  title='선택한 일정 날짜 이동';
  description=modal.ids.length+'개 일정을 선택했어요. 옮긴 일정은 새 날짜의 맨 뒤에 담고 이동 시간을 다시 확인해요.';
  fields=`<label class="fgroup full">이동할 날짜<select name="targetDate">${pairsOptions(dates(t.start,t.end).map(date=>[date,W.date(date)]),modal.targetDate||day)}</select></label>`;
  canDelete=false;
}
if(kind==='journey-payment'){
  title='실제 지출';
  description=data.name||data.carrier||'';
  fields=actualAmountField(data.actualTotal)
    +formField('payer','결제자 (선택)','text',data.payer||'')
    +formField('participants','함께 부담할 사람 (쉼표로 구분)','text',Array.isArray(data.participants)?data.participants.join(', '):'');
  canDelete=false;
}
if(kind==='booking'){
  const booking=bookingEditorContent(t,modal);
  title=booking.title;
  fields=booking.fields;
  canDelete=booking.canDelete;
  description=booking.description||'';
}
if(kind==='trip'){title=modal.promotion?'여행 계획 시작':editing?'여행 정보 수정':data.status==='wishlist'?'가고 싶은 여행 추가':'여행 만들기';fields=tripForm(data)}
if(kind==='itinerary'){title=modal.copied?'일정 복제':editing?'일정 수정':'일정 추가';fields=plannerItemForm(t,data);
  if(modal.after){
    title='이 일정 다음에 추가';
    description=`${modal.anchorName} 종료 · ${plannerTimelineTime(modal.at)}`;

  }}
if(kind==='replace-itinerary'){
  const item=t.itinerary.find(row=>row.id===modal.id);
  const currentPlace=item&&findPlace(t,item);
  const choices=t.places.filter(place=>place.id!==currentPlace?.id);
  title='이 시간의 일정 교체';
  canDelete=false;
  canSave=!!item&&choices.length>0;
  const ordered=item?scheduleGroup(t,item.date):[];
  const leg=item?itineraryLeg(item,ordered[ordered.findIndex(row=>row.id===item.id)-1]):{};
  const oldForeign=Number(item?.foreignCost||item?.mobileCost)||0;
  description=item?`${W.date(item.date)} · ${itineraryTimeLabel(item,'start')}–${itineraryTimeLabel(item,'end')} · ${item.name}`:'일정을 찾지 못했어요.';
  fields=canSave?`<div class="fgroup full"><label for="replacement-place">보관함에서 장소 선택</label>
    <select id="replacement-place" name="placeId" required><option value="">장소 선택</option>${pairsOptions(choices.map(p=>[p.id,[p.name,p.area].filter(Boolean).join(' · ')]),'')}</select>
    <p class="hint">시작과 종료 시간은 유지하고 장소와 메모를 바꿔요.</p>
    ${item.per>0?`<p class="hint">기존 예상 비용 ${W.money(plannedItemCost(t,item))} · ${item.people||t.people}명 기준</p>`:''}
    ${hasPayment(item)?`<p class="hint">결제한 ${W.money(item.actualTotal)}은 ‘${E(item.place||item.name)}’의 실제 지출로 남겨요.</p>`:''}
    ${item.reservationStatus||item.reservationLink?'<p class="hint">이 일정에 기록한 예약 정보는 교체한 장소에서 표시되지 않아요.</p>':''}</div>
    ${item.per>0?replacementChoice('per','1인 예상 비용',item.per,'원',Number.MAX_SAFE_INTEGER):oldForeign>0?replacementChoice('per','기존 외화 비용 · 새 금액은 1인 원화로 입력',oldForeign,'원',Number.MAX_SAFE_INTEGER,' (외화)'):''}
    ${leg.travelMinutes!=null?replacementChoice('travelMinutes','이동 시간',leg.travelMinutes,'분',1440):''}`
    :'<p class="hint">장소 보관함에 다른 장소를 추가하면 교체할 수 있어요.</p>';
}
if(kind==='planner-place-date'){
  title='일정에 담기';description='';
  ({fields,canSave}=plannerPlaceDateForm(t));
}
if(kind==='place'){
  title=modal.copied?'장소 복제':editing?'장소 수정':'장소 추가';
  const category=data.category||'기타';
  fields=formField('name','장소 이름','text',data.name||'')
    +`<fieldset class="ds-choices full"><legend>카테고리</legend>${[...new Set([...placeEditorCategories,category])].map(label=>`<label><input type="radio" name="category" value="${E(label)}" ${label===category?'checked':''}><span>${E(label)}</span></label>`).join('')}</fieldset>`
    +(!editing?`<div class="fgroup full"><label for="form-visitDate">방문 날짜</label><select id="form-visitDate" name="visitDate">
      ${pairsOptions([['','나중에 정할게요'],...dates(t.start,t.end).map(date=>[date,W.date(date)])],'')}</select></div>`:'')
    +formOptionalSection('상세 정보',formField('area','지역','text',data.area||'')
      +formField('localName','현지어 이름 (동행자 공유)','text',data.localName||'')
      +formField('localAddress','현지어 주소 (동행자 공유)','text',data.localAddress||'')
      +formField('mapLink','구글 지도 링크','text',data.mapLink||data.link||'')
      +formField('link','별도 참고 링크','text',data.link||'')+formField('memo','메모','textarea',data.memo||''));
}
if(kind==='extra'){
  const category=tabExpenseCategory(data.category);
  title=modal.actual?'실제 지출':category?`${category.label} ${editing?'수정':'추가'}`:editing?'예산 수정':'예산 항목 추가';
  fields=formField('name','항목 이름','text',data.name||'')
    +(category?`<div class="fgroup"><label for="budget-item-category">카테고리</label>
      <input id="budget-item-category" type="text" name="category" value="${category.label}" readonly></div>`
      :formField('category','카테고리','select',otherExpenseLabel(data.category),otherExpenseLabels.join('|')))
    +(modal.actual?actualAmountField(data.actualTotal,true):budgetAmountField(data.total))
    +formOptionalSection('참여 인원·메모',bookingField('people','이 비용의 참여 인원','number',data.people||t.people,{required:true,min:1,max:Math.max(t.people,data.people||0),step:1,unit:'명'})
      +formField('memo','메모','textarea',data.memo||''),!!data.memo)
    +(modal.actual?'':formOptionalSection('결제 정보',actualAmountField(data.actualTotal)+budgetStatusField(data.status),!!(hasPayment(data)||data.status)));
}
if(kind==='entry'){title=editing?'입국 준비 수정':'입국 준비 추가';fields=entryForm(t,data)}
if(kind==='review'){title='여행 후기';fields=reviewFields(data)}
if(kind==='food-note'){title=editing?'맛집 기록 수정':'맛집 추가';fields=restaurantFields(t,data)}
if(kind==='task'){title=editing?'할 일 수정':'할 일 추가';fields=checklistItemForm('task',data)}
if(kind==='pack'){title=editing?'준비물 수정':'준비물 추가';fields=checklistItemForm('pack',data)}
  const saveLabel=kind==='replace-itinerary'?'이 일정으로 교체':kind==='planner-place-date'?'일정에 담기':modal.promotion?'계획 시작':'저장';
  return `<div class="modal-cover${kind==='booking'||kind==='place'?' ds-drawer':''}"><div class="modal ds-editor${kind==='booking'?' booking-editor-modal':''}" role="dialog" aria-modal="true" aria-labelledby="modal-title"><button class="close" type="button" data-act="close" aria-label="닫기">×</button><h3 id="modal-title" tabindex="-1">${title}</h3>${description?`<p>${E(description)}</p>`:kind==='booking'?'<div class="booking-modal-spacing"></div>':''}<form id="data-form"><div class="formgrid${kind==='itinerary'?' planner-editor':''}">${fields}</div><p class="form-error" id="form-error" role="alert"></p><div class="modalactions">${canDelete?`<button class="btn ghost danyeo-danger" style="margin-right:auto" type="button" data-act="delete-modal">삭제</button>`:''}<button class="btn ghost" type="button" data-act="close">취소</button><button class="btn" type="submit" ${canSave?'':'disabled'}>${saveLabel}</button>${kind==='place'&&!editing?`<button class="btn soft" type="submit" name="addAnother">저장 후 계속 추가</button>`:''}</div></form></div></div>`}
let notificationStack,activeToast;
function toastStack() {
  if(!notificationStack){
    notificationStack=document.createElement('div');
    notificationStack.className='app-toasts';
    document.body.appendChild(notificationStack);
  }
  return notificationStack;
}
function makeToast(message,tone) {
  const node=document.createElement('div'),icon=document.createElement('span'),status=document.createElement('span');
  node.className=`app-toast app-toast--${tone}`;
  icon.className='app-toast-icon';
  icon.setAttribute('aria-hidden','true');
  icon.textContent=tone==='error'?'!':'✓';
  status.setAttribute('role',tone==='error'?'alert':'status');
  status.textContent=message;
  node.append(icon,status);
  return node;
}
function toast(message,tone='success',undo=null) {
  activeToast?.remove();
  const node=activeToast=makeToast(message,tone);
  if(undo){
    const button=document.createElement('button');
    button.type='button';button.textContent='되돌리기';
    button.addEventListener('click',undo);
    node.append(button);
  }
  toastStack().append(node);
  setTimeout(()=>{
    if(activeToast!==node) return;
    node.remove();
    activeToast=null;
  },undo?12000:tone==='error'?6500:4000);
}
function edit(kind,id){let t=trip(),key=({itinerary:'itinerary',place:'places',extra:'extras',task:'tasks',pack:'packing',entry:'entryPrep'})[kind],d=kind==='trip'?t:t[key]?.find(i=>i.id===id);modal={kind,id,data:d?structuredClone(d):{}};render()}
function start(kind){modal={kind,data:{}};render()}
function visitPlannerDate(t,date,control){
  if(!t||!isDate(date)||date<t.start||date>t.end) return;
  day=date;
  render();
  const panel=document.querySelector('.planner-day');
  if(panel?.getBoundingClientRect().top<120) panel.scrollIntoView?.({block:'start'});
  document.getElementById(control)?.focus({preventScroll:true});
}
function handleAction(act,id,trigger){let t=trip();
const bookingAction=act.match(/^(add|edit|copy|select|compare|delete)-(flight|hotel)(-group)?$/);
if(bookingAction){
  const [,mode,kind,group]=bookingAction;
  if(mode==='select') selectBooking(t,kind,id);
  else if(mode==='compare') compareBooking(t,kind,id,trigger);
  else if(mode==='delete') deleteBooking(t,kind,id,!!group);
  else openBookingEditor(t,kind,trigger?.dataset?.bookingMode||(group?'group':mode),id);
  return;
}
switch(act){
case'companion-preview':openCompanionPreview();return;
case'journey-stage':{
  if(id==='home'||id==='settings'){
    handleAction(id);
    if(trigger?.id) document.getElementById(trigger.id)?.focus({preventScroll:true});
    return;
  }
  if(!['before','during','after'].includes(id)) return;
  const chosen=t?.status==='wishlist'?null:t;
  page=chosen?'detail':'stage';
  plannerEditing=false;
  tab=chosen?tripDetailTabs(chosen,id)[0]?.[0]||'plan':id==='during'?'today':id==='after'?'settlement':'summary';
  if(id==='after') resetBudgetDetails('paid');
  else if(id==='before') resetBudgetDetails();
  window.scrollTo(0,0);
  render();
  const target=trigger?.id.startsWith('journey-nav-')?document.getElementById(trigger.id):document.querySelector('main h1');
  if(target){
    if(target.tagName==='H1') target.tabIndex=-1;
    target.focus({preventScroll:true});
  }
  return;
}
case'journey-day':
  if(tab!=='today'||!t||!dates(t.start,t.end).includes(id)) return;
  day=id;
  if(!cloudReadOnly) rememberPlannerDay(t,day);
  render();
  document.getElementById('journey-date')?.focus({preventScroll:true});
  return;
case'board-date':
  if(!dates(t.start,t.end).includes(id)) return;
  day=id;placePickupDate=id;
  render();
  document.getElementById('board-date-'+id)?.focus({preventScroll:true});
  return;
case'board-add-places':
  if(!cloudReadOnly&&scheduleView==='board') addPlacesToItinerary(t,id,[...selectedPlannerPlaces]);
  return;
case'board-reorder':{
  if(cloudReadOnly||scheduleView!=='board') return;
  const row=t.itinerary.find(item=>item.id===id);
  if(!row) return;
  const direction=trigger?.dataset.direction==='-1'?-1:1;
  const ordered=scheduleGroup(t,row.date),index=ordered.indexOf(row);
  const target=ordered[index+direction];
  if(target) placeBoardCard(t,id,row.date,target.id,direction===1);
  return;
}
case'journey-share':
  if(!cloudReadOnly&&t) window.DanyeoExport?.open(t.id,day,{journey:true});
  return;
case'board-pick': {
  const row=t.itinerary.find(item=>item.id===id);
  if(!row||!boardCanMove(row)) return;
  if(boardPicks.has(id)) boardPicks.delete(id);
  else boardPicks.add(id);
  render();
  document.getElementById('board-pick-'+id)?.focus({preventScroll:true});
  return;
}
case'board-import':start('board-import');return;
case'board-move':
  if(boardPicks.size) {modal={kind:'board-move',ids:[...boardPicks]};render();}
  return;
case'journey-route-stop':
  focusTripSection(id);
  return;
case'journey-copy': {
  const row=t.itinerary.find(item=>item.id===id);
  const place=row&&findPlace(t,row);
  const value=trigger?.dataset.copyField==='localName'?place?.localName:place?.localAddress;
  if(!value) return;
  if(navigator.clipboard?.writeText) navigator.clipboard.writeText(value)
    .then(()=>toast('현지어를 복사했어요.'),()=>toast(value,'neutral'));
  else toast(value,'neutral');
  return;
}
case'journey-visit': {
  const row=t.itinerary.find(item=>item.id===id);
  if(!row) return;
  const next={...row,visited:!row.visited};
  if(!commitItinerary(t,t.itinerary.map(item=>item===row?next:item),t.scheduleDays)) {
    toast(saveIssue||'방문 상태를 저장하지 못했어요.','error');return;
  }
  render();
  document.getElementById('today-item-'+id)?.querySelector('[data-act="journey-visit"]')?.focus({preventScroll:true});
  return;
}
case'journey-payment': {
  const allowed=['itinerary','extras','flights','hotels'];
  const key=trigger?.dataset?.paymentSource;
  const row=allowed.includes(key)&&t[key].find(item=>item.id===id);
  if(row){modal={kind:'journey-payment',key,id,data:row};render();}
  return;
}
case'journey-planner':
  tab='plan';scheduleView='schedule';plannerEditing=false;
  window.scrollTo(0,0);
  break;
case'home':page='home';modal=null;window.scrollTo(0,0);break;
case'settings':settingsAction();break;
case'toggle-splash':if(trigger) toggleSplashPreference(trigger);return;
case'calendar':
case'calendar-today':visitCalendar();break;
case'calendar-prev':calendarMonth=shiftCalendar(calendarMonth,-1);calendarDay='';break;
case'calendar-next':calendarMonth=shiftCalendar(calendarMonth,1);calendarDay='';break;
case'calendar-day':calendarDay=calendarDay===id?'':id;break;
case'calendar-clear':calendarDay='';break;
case'edit-cover':openCover(id);return;
case'reset-cover':
  if(modal?.kind==='cover'){
    modal.dirty=true;
    modal.attempt=null;
    modal.photo='';modal.position='center';
    updateCoverPreview();
    document.querySelector('#cover-form [type="submit"]').disabled=false;
    document.getElementById('cover-feedback').textContent='저장하면 기본 커버로 돌아가요.';
  }
  return;
case'plan-wish':
  if(t?.status==='wishlist'){modal={kind:'trip',id:t.id,data:{...t,status:'planning'},promotion:true};render()}
  return;
case'open-today':
case'open':{
if(!state.trips.some(x=>x.id===id))return;
current=id;resetBudgetDetails();resetBookingComparison();page='detail';scheduleView='board';boardPicks.clear();tableDayFilter='all';plannerEditing=false;
const visited=trip(),today=plannerLocalClock(visited).date;
const remembered=plannerRememberedDay(visited);
const inTravel=today>=visited.start&&today<=visited.end;
day=inTravel&&(act==='open-today'||!remembered)?today:remembered||visited.start;
prepView='entry';statusFilter=effectiveTripStatus(visited,today);
tab=act==='open-today'||inTravel&&statusFilter!=='done'?'today'
  :statusFilter==='done'?'settlement':cloudReadOnly&&visited.companionBudget!==true?'plan':'summary';
budgetMode=tab==='settlement'?'paid':'planned';
placeQuery='';placePickupDate=day;plannerPlaceFilter='all';selectedPlannerPlaces.clear();window.scrollTo(0,0);break;
}
case'tab':
case'breadcrumb-tab':
  if(!t||!tripDetailTabs(t).some(([key])=>key===id)) return;
  if(id!==tab) plannerEditing=false;
  if(id==='settlement') budgetMode='paid';
  tab=id;
  if(act==='breadcrumb-tab'){
    render();
    window.scrollTo(0,0);
    document.getElementById('active-breadcrumb')?.focus({preventScroll:true});
    return;
  }
  break;
case'stay-combo-route':
case'stay-combo-filter':
case'stay-combo-city':
case'stay-combo-more-routes':
case'stay-combo-more-options':
  updateStayComboView(act,id);return;
case'stay-combo-apply':
  if(stayComboView?.tripId===t?.id) applyStayCombination(t,id);
  return;
case'overview-booking':
  if(t&&(id==='flight'||id==='hotel')){
    tab=id;
    const destination=bookingAttention(bookingProgress(t,id),id).target;
    render();
    focusTripSection(destination);
  }
  return;
case'overview-today':
  if(t){
    const today=plannerLocalClock(t).date;
    if(today<t.start||today>t.end) return;
    tab='today';day=today;plannerEditing=false;
    render();
    window.scrollTo(0,0);
  }
  return;
case'booking-summary':
  tab='summary';
  render();
  document.getElementById('budget-total-title')?.scrollIntoView?.({block:'start'});
  return;
case'jump-booking-section':{
  if((tab==='flight'||tab==='hotel')&&['booking-page-title','booking-compare-title','booking-summary-title'].includes(id)){
    const group=trigger?.dataset.bookingGroup;
    if(id==='booking-compare-title'&&group&&group!==bookingCompareGroup[tab]&&getBookingGroups(t,tab).some(entry=>entry.id===group)){
      bookingCompareGroup[tab]=group;
      render();
    }
    focusTripSection(id);
  }
  return;
}
case'flight-priority':
  if(tab==='flight'&&flightPriorities.some(([key])=>key===id)){
    if(activeFlightPriorities.has(id)) activeFlightPriorities.delete(id);
    else activeFlightPriorities.add(id);
    render();
    document.getElementById('flight-priority-'+id)?.focus({preventScroll:true});
  }
  return;
case'stay-priority':
  if(tab==='hotel'&&stayPriorities.some(([key])=>key===id)){
    if(activeStayPriorities.has(id)) activeStayPriorities.delete(id);
    else activeStayPriorities.add(id);
    render();
    document.getElementById('stay-priority-'+id)?.focus({preventScroll:true});
  }
  return;
case'stay-distance':{
  const distance=Number(trigger?.dataset.distance);
  if(tab!=='hotel'||![0,...distanceFilters].includes(distance)||!t.staySegments.some(group=>group.id===id&&group.distanceReference)) return;
  if(distance) stayDistanceFilters.set(id,distance);
  else stayDistanceFilters.delete(id);
  render();
  document.getElementById('stay-distance-'+id+'-'+distance)?.focus({preventScroll:true});
  return;
}
case'toggle-booking-confirmation':
  toggleBookingConfirmation(t,tab,id);
  return;
case'edit-booking-payment':{
  if(tab!=='flight'&&tab!=='hotel') return;
  const [,items]=bookingKeys(tab);
  const item=t[items].find(entry=>entry.id===id&&entry.selected);
  if(item){
    modal={kind:'booking',bookingKind:tab,bookingMode:'payment',id,data:item};
    render();
  }
  return;
}
case'edit-flight-seats':{
  const flight=t.flights.find(item=>item.id===id&&item.selected);
  if(flight){
    modal={kind:'booking',bookingKind:'flight',bookingMode:'seats',id,data:structuredClone(flight)};
    render();
  }
  return;
}
case'prep-view':if(['entry','tasks','packing'].includes(id)) prepView=id;break;
case'edit-review':openTripReviewEditor(t,'review');return;
case'add-food-note':openTripReviewEditor(t,'food-note');return;
case'edit-food-note':openTripReviewEditor(t,'food-note',id);return;
case'add-entry':start('entry');return;
case'edit-entry':edit('entry',id);return;
case'open-entry-image':
  if(findEntryImage(id)){modal={kind:'entry-image',id};render()}
  return;
case'remove-entry-image':
  if(modal?.kind==='entry') modal.dirty=true;
  removeEntryImage(id);return;
case'filter':statusFilter=id;break;
case'add-trip':modal={kind:'trip',data:{status:statusFilter}};render();return;case'edit-trip':edit('trip',t.id);return;
case'add-itinerary':start('itinerary');return;
case'add-itinerary-day':day=id;start('itinerary');return;
case'edit-itinerary':edit('itinerary',id);return;
case'plan-close-start':{
  const picker=document.getElementById('planner-start-picker');
  if(picker) picker.open=false;
  document.getElementById('planner-start-time')?.focus({preventScroll:true});
  return;
}
case'plan-view-conflict':{
  if(!plannerConflict||plannerConflict.tripId!==t?.id||plannerConflict.id!==id) return;
  day=plannerConflict.date;
  dismissPlannerConflict();
  scheduleView='schedule';
  render();
  const target=document.getElementById('planner-item-title-'+id);
  target?.scrollIntoView?.({block:'center'});
  target?.focus({preventScroll:true});
  return;
}
case'plan-open-route':
  if(t&&isDate(id)&&id>=t.start&&id<=t.end&&plannerRoute(t,scheduleGroup(t,id)).length){
    modal={kind:'planner-route',date:id,triggerId:trigger?.id};
    render();
  }
  return;
case'planner-edit-toggle':{
  const toolbar=document.querySelector('.planner-mobile-bar');
  const edge=toolbar?.getBoundingClientRect().bottom??0;
  const first=Array.from(document.querySelectorAll('.planner-timeline > .planner-item'))
    .find(item=>item.getBoundingClientRect().bottom>edge);
  const title=first?.querySelector('h4');
  const top=title?.getBoundingClientRect().top;
  plannerEditing=!plannerEditing;
  render();
  if(title?.id&&Number.isFinite(top)){
    const moved=document.getElementById(title.id)?.getBoundingClientRect().top;
    if(Number.isFinite(moved)) window.scrollBy?.(0,moved-top);
  }
  document.getElementById('planner-mobile-edit')?.focus({preventScroll:true});
  return;
}
case'plan-position':
  openPlannerPosition(t,id);
  return;
case'plan-mobile-day':
  visitPlannerDate(t,id,'planner-mobile-today');
  return;
case'plan-carryover':{
  visitPlannerDate(t,id);
  const active=document.querySelector('.planner-card.is-live h4,.planner-transfer:has([data-live-caption]:not([hidden]))');
  if(active){
    active.tabIndex=-1;
    active.scrollIntoView({block:'center'});
    active.focus({preventScroll:true});
  }
  return;
}
case'plan-jump-item':
  focusTripSection('planner-item-title-'+id);
  return;
case'open-budget-itinerary':{
  const item=t.itinerary.find(row=>row.id===id);
  if(!item) return;
  tab='plan';scheduleView='schedule';day=item.date;
  render();
  focusTripSection('planner-item-title-'+id);
  return;
}
case'plan-budget':{
  const item=t.itinerary.find(row=>row.id===id);
  if(!item||(!item.budgetIncluded&&!plannedItemCost(t,item)&&!hasPayment(item))) return;
  const previous=t.itinerary;
  const next={...item,budgetIncluded:!item.budgetIncluded};
  t.itinerary=previous.map(row=>row.id===id?next:row);
  if(!save()){
    t.itinerary=previous;
    toast(saveIssue,'error');
    return;
  }
  render();
  document.getElementById('planner-budget-'+id)?.focus({preventScroll:true});
  toast(next.budgetIncluded?'예산에 반영했어요.':'예산 반영을 해제했어요.');
  return;
}
case'insert-itinerary':{
  const anchor=t.itinerary.find(row=>row.id===id);
  if(!anchor) return;
  const from=itineraryStartMinute(anchor);
  if(from===null){toast('먼저 이 일정의 시작 시간을 입력해 주세요.','error');return;}
  const end=from+itineraryDuration(anchor);
  const budget=insertionBudget(t,anchor);
  modal={kind:'itinerary',after:id,at:end,budget,
    anchorName:anchor.name,data:{date:anchor.date,start:itineraryClock(end)}};
  break;
}
case'replace-itinerary':modal={kind:'replace-itinerary',id};break;
case'plan-pick-places':placePickupDate=id;scheduleView='places';break;
case'plan-add-selected':openPlannerPlaceDate(t,[...selectedPlannerPlaces]);return;
case'plan-category-batch':
  if(selectedPlannerPlaces.size){modal={kind:'place-category-batch',ids:[...selectedPlannerPlaces]};render();}
  return;
case'plan-clear-places':
case'board-clear':
  (act==='board-clear'?boardPicks:selectedPlannerPlaces).clear();
  render();
  document.querySelector(act==='board-clear'?'#journey-board-day':'#place-search,.journey-library-choice')?.focus({preventScroll:true});
  return;
case'plan-select-visible':{
  const places=visiblePlannerPlaces(t);
  const clear=places.every(place=>selectedPlannerPlaces.has(place.id));
  for(const {id} of places) {
    if(clear) selectedPlannerPlaces.delete(id);
    else selectedPlannerPlaces.add(id);
  }
  render();document.getElementById('place-select-visible')?.focus({preventScroll:true});
  return;
}
case'plan-place-filter':
  plannerPlaceFilter=id;render();
  document.getElementById('planner-category-'+id)?.focus({preventScroll:true});
  return;
case'plan-toggle-place':
  if(!t.places.some(place=>place.id===id)) return;
  if(selectedPlannerPlaces.has(id)) selectedPlannerPlaces.delete(id);
  else selectedPlannerPlaces.add(id);
  render();document.getElementById('planner-place-'+id)?.focus({preventScroll:true});
  return;
case'copy-place':
case'copy-itinerary':{
  const key=act==='copy-place'?'places':'itinerary';
  const item=t?.[key].find(row=>row.id===id);
  if(!item) return;
  modal={kind:act==='copy-place'?'place':'itinerary',copied:true,data:{...structuredClone(item),name:item.name+' 복사본'}};
  if(modal.kind==='itinerary'){
    modal.data.fixed=false;
    delete modal.data.actualTotal;
    for(const key of ['budgetIncluded','paymentTracked','payer','participants','visited']) delete modal.data[key];
  }
  render();
  return;
}
case'delete-itinerary':{
  const item=t?.itinerary.find(row=>row.id===id);
  if(item&&confirm(`‘${item.name}’ 일정을 삭제할까요?`)) deletePlannerItem(t,id);
  return;
}
case'delete-place':{
  const item=t?.places.find(row=>row.id===id);
  if(!item||!confirm(`‘${item.name}’을 장소 보관함에서 삭제할까요?`)) return;
  const before=t.places;
  t.places=before.filter(row=>row.id!==id);
  if(!save()){t.places=before;toast('장소를 저장하지 못했어요.','error');return;}
  render();
  document.getElementById('place-search')?.focus({preventScroll:true});
  toast('장소를 삭제했어요.');
  return;
}
case'place-details':
  if(t.places.some(place=>place.id===id)){modal={kind:'place-details',id};render();}
  return;
case'add-place':start('place');return;case'edit-place':edit('place',id);return;
case'budget-unit':
  if(id==='total'||id==='person'){
    budgetUnit=id;
    render();
    document.getElementById('budget-unit-'+id)?.focus({preventScroll:true});
  }
  return;
case'budget-mode':
  if(id==='planned'||id==='paid'){
    budgetMode=id;
    render();
    document.getElementById('budget-mode-'+id)?.focus({preventScroll:true});
  }
  return;
case'budget-category':
  if(!budgetGroups(t,sums(t)).some(group=>group.id===id)) return;
  showAllBudgetDetails=false;
  if(selectedBudgetCategories.has(id)) selectedBudgetCategories.delete(id);
  else selectedBudgetCategories.add(id);
  render();
  document.getElementById('budget-category-'+id)?.focus({preventScroll:true});
  return;
case'budget-full-view':
  selectedBudgetCategories.clear();
  showAllBudgetDetails=!showAllBudgetDetails;
  render();
  document.getElementById('budget-full-view')?.focus({preventScroll:true});
  return;
case'add-extra':{
  const category=managedExpenseTabs.find(item=>item.id===id);
  modal={kind:'extra',actual:id==='actual',data:{category:category?.label||otherExpenseCategory.label}};
  render();
  return;
}
case'edit-extra':edit('extra',id);return;
case'add-task':start('task');return;case'edit-task':edit('task',id);return;
case'add-pack':start('pack');return;case'edit-pack':edit('pack',id);return;
case'close':{
  if(modal?.dirty&&!confirm('저장하지 않은 변경 사항이 있어요. 입력을 취소할까요?')) return;
  const routeTrigger=modal?.kind==='planner-route'?(modal.triggerId||'planner-route-'+modal.date):'';
  modal=null;
  render();
  if(routeTrigger) document.getElementById(routeTrigger)?.focus({preventScroll:true});
  return;
}
case'schedule-view':scheduleView=id;if(id==='places') placePickupDate=day;break;
case'day':day=id;break;
case'table-day':tableDayFilter=id;break;
case'place-to-plan':openPlannerPlaceDate(t,[id]);return;
case'export':{const includeImages=!!document.getElementById('entry-backup-images')?.checked;
downloadTravelBackup(entryBackup(includeImages));toast('백업 파일을 만들었어요.');return}
case'restore':document.getElementById('backup-file')?.click();return;
case'plan-export':
  if(t) window.DanyeoExport?.open(t.id,day);
  return;
case'print':
  if(t) window.DanyeoExport?.open(t.id,'all');
  return;
case'delete-modal':
if(modal?.kind==='booking'){deleteBookingEditor(t);return;}
if(modal&&confirm(modal.kind==='trip'?'이 여행을 삭제할까요?':'이 항목을 삭제할까요?')){
if(modal.kind==='food-note'){deleteFoodNote(t,modal.id);return}
if(modal.kind==='itinerary'){deletePlannerItem(t,modal.id);return}
if(modal.kind==='extra'){
  const prior=t.extras;
  t.extras=prior.filter(item=>item.id!==modal.id);
  if(!save()){
    t.extras=prior;
    showTravelSaveError(document.getElementById('form-error'));
    return;
  }
  modal=null;render();toast('예산 항목을 삭제했어요.');return;
}
const owner=modal.kind==='trip'?state:t;
const key=({trip:'trips',place:'places',task:'tasks',pack:'packing',entry:'entryPrep'})[modal.kind];
if(!key) return;
const before=owner[key];
owner[key]=before.filter(item=>item.id!==modal.id);
if(!save()){
  owner[key]=before;
  showTravelSaveError(document.getElementById('form-error'));
  return;
}
if(modal.kind==='trip') page='home';
modal=null;
toast('삭제했어요.');
}break;
}render()}
function runAppAction(button) {
  modalTrigger=button;
  try { handleAction(button.dataset.act,button.dataset.id,button); }
  finally { modalTrigger=null; }
}
const writeActions=/^(?:board-add-places|board-reorder|journey-visit|(?:select|delete)-(?:flight|hotel)(?:-group)?|stay-combo-apply|toggle-booking-confirmation|plan-budget|delete-(?:itinerary|place|modal))$/;
document.addEventListener('click',e=>{
  if(e.target.closest?.('#export-dialog,#sync-dialog,#planner-position-dialog')) return;
  const trigger=e.target.closest?.('[data-clock-picker] > summary');
  if(trigger?.closest('fieldset:disabled')){e.preventDefault();return;}
  if(trigger&&window.matchMedia?.('(max-width:767px)').matches){
    e.preventDefault();
    openMobileClock(trigger.parentElement,trigger);
    return;
  }
  for(const field of document.querySelectorAll('.clock-field[open]')){
    if(!field.contains(e.target)) closeClockField(field);
  }
  const picker=document.getElementById('planner-start-picker');
  if(picker?.open&&!picker.contains(e.target)) picker.open=false;
  const clockAction=e.target.closest('[data-clock-action]');
  if(clockAction){
    const clock=clockAction.closest('[data-clock-picker]');
    const action=clockAction.dataset.clockAction;
    if(action==='clear') setClockField(clock,null);
    else if(action==='accept'){
      const value=readClockWheels(clock);
      if(value!==null) setClockField(clock,value);
    }
    closeClockField(clock);
    clock.querySelector('summary')?.focus();
    return;
  }
  const option=e.target.closest('[data-wheel-value]');
  if(option){
    const wheel=option.closest('[data-wheel]');
    updatePlannerWheel(wheel,Array.from(wheel.children).indexOf(option));
    updateClockRange(wheel);
    return;
  }
  const menu=e.target.closest('.booking-card-menu');
  for(const openMenu of document.querySelectorAll('.booking-card-menu[open]')) {
    if(openMenu!==menu) openMenu.open=false;
  }
  const btn=e.target.closest('[data-act]');
  if(btn){
    e.preventDefault();
    if(cloudReadOnly&&!cloudReadActions.has(btn.dataset.act)) return;
    const act=()=>{if(btn.isConnected!==false) runAppAction(btn);};
    if(writeActions.test(btn.dataset.act)) withTravelWrite(act);
    else act();
    return;
  }
});
document.addEventListener('cancel',e=>{
  if(e.target.id!=='planner-route-dialog') return;
  e.preventDefault();
  handleAction('close');
},true);
document.addEventListener('toggle',event=>{
  const panel=event.target?.dataset?.comparePanel;
  if(!panel||!event.target.isConnected) return;
  if(event.target.open) openCompareControls.add(panel);
  else openCompareControls.delete(panel);
},true);
document.addEventListener('change',e=>{const el=e.target,t=trip();
if(el.closest('.replacement-choice')&&el.type==='radio'){
  const input=el.closest('.replacement-choice').querySelector('input[type=number]');
  input.hidden=input.disabled=el.value!=='edit';input.required=!input.disabled;
  if(!input.disabled) input.focus();return;
}
if(el.matches('[data-companion-budget]')&&!cloudReadOnly){
  const owner=state.trips.find(row=>row.id===el.dataset.companionBudget),checked=el.checked;
  if(owner) withTravelWrite(()=>{
    const previous=owner.companionBudget;owner.companionBudget=checked;
    if(!save()){owner.companionBudget=previous;toast(saveIssue||'공개 범위를 저장하지 못했어요.','error');}
    else toast('경비 공개 범위를 저장했어요.');
    render();
  });
  return;
}
if(el.id==='journey-board-day'){
  handleAction('board-date',el.value);
  document.getElementById('board-date-'+el.value)?.scrollIntoView({block:'nearest',inline:'nearest'});
  document.getElementById('journey-board-day')?.focus({preventScroll:true});
  return;
}
if(el.id==='place-sort'){
  if(['saved','name','category'].includes(el.value)) placeSort=el.value;
  render();document.getElementById('place-sort')?.focus({preventScroll:true});return;
}
if(el.id==='journey-date'){handleAction('journey-day',el.value);return;}
if(el.id==='journey-trip'){
  const stage=journeyStage();
  handleAction('open',el.value);
  if(trip()?.status!=='wishlist'&&journeyStage()!==stage) handleAction('journey-stage',stage);
  document.getElementById('journey-trip')?.focus({preventScroll:true});
  return;
}
if(el.id==='booking-compare-group'&&(tab==='flight'||tab==='hotel')){
  bookingCompareGroup[tab]=el.value;
  rememberComparison(t);
  render();
  document.getElementById(el.id)?.focus({preventScroll:true});
  return;
}
if(el.id==='booking-form-groupId'&&modal?.bookingKind==='hotel'){updateBookingDistance(t,el.value);return;}
if(el.id==='stay-combo-audience'){updateStayComboView('stay-combo-audience',el.value);return}
if(el.id==='planner-mobile-date'){visitPlannerDate(t,el.value,'planner-mobile-date');return;}
if(el.id==='trip-status'){toggleTripStatusForm(el.value);return}
if(el.id==='cover-file'){chooseCoverFile(el);return}
if(el.id==='cover-position' && modal?.kind==='cover'){modal.position=coverPosition(el.value);updateCoverPreview();return}
if(el.id==='planner-pick-date'&&modal?.kind==='planner-place-date'){
  modal.date=el.value;
  render();
  document.getElementById('planner-pick-date')?.focus({preventScroll:true});
  return;
}
if(el.id==='planner-fixed'){
  const field=document.getElementById('planner-fixed-time');
  field.hidden=!el.checked;
  field.disabled=!el.checked;
  if(el.checked) field.querySelector('summary')?.focus();
  if(modal?.after) refreshInsertionBudget();
  return;
}
if(el.id==='backup-file'){const file=el.files[0];el.value='';restoreBackup(file);return}
if(el.id==='entry-image-input'){addEntryImages(el);return}
if(el.hasAttribute('data-review-revisit')){
  const checked=el.checked;
  withTravelWrite(()=>{
    if(el.isConnected===false) return;
    const review=tripReview(t);
    const restaurants=review.restaurants.map(r=>r.id===el.dataset.reviewRevisit?{...r,revisit:checked}:r);
    if(!storeTripReview(t,{...review,restaurants})){
      el.checked=!checked;
      toast(saveIssue,'error');
    }
  });
  return;
}
if(el.id==='entry-scope'){
  const individual=el.value==='individual';
  document.getElementById('entry-all').hidden=individual;
  document.getElementById('entry-people').hidden=!individual;
  return;
}
const checklist=el.hasAttribute('data-task')?'tasks':el.hasAttribute('data-pack')?'packing':'';
if(checklist){
  const id=el.dataset.task||el.dataset.pack,checked=el.checked;
  withTravelWrite(()=>{
    if(el.isConnected===false) return;
    const item=t[checklist].find(entry=>entry.id===id);
    if(!item) return;
    const before=item.done;
    item.done=checked;
    if(!save()){
      item.done=before;
      el.checked=!!before;
      toast(saveIssue,'error');
      return;
    }
    render();
  });
}});
document.addEventListener('input',e=>{
  if(modal&&e.target.closest?.('#data-form,#cover-form')) modal.dirty=true;
  if(modal?.after&&e.target.closest('#data-form')) refreshInsertionBudget();
  if((e.target.id==='budget-item-total'||e.target.dataset?.moneyInput!==undefined)&&!e.isComposing) formatBudgetAmountInput(e.target,e.inputType);
  if(e.target.id==='place-search'){placeQuery=e.target.value;const pos=e.target.selectionStart;render();const inp=document.getElementById('place-search');if(inp){inp.focus();inp.setSelectionRange(pos,pos)}}
});
window.addEventListener?.('beforeunload',event=>{
  if(!modal?.dirty) return;
  event.preventDefault();
  event.returnValue='';
});
if(window.visualViewport){
  const updateEditorViewport=()=>{
    const viewport=window.visualViewport;
    const style=document.documentElement.style;
    style.setProperty('--ds-visible-height',viewport.height+'px');
    style.setProperty('--ds-keyboard-inset',Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop)+'px');
  };
  window.visualViewport.addEventListener('resize',updateEditorViewport);
  window.visualViewport.addEventListener('scroll',updateEditorViewport);
  updateEditorViewport();
}
document.addEventListener('dragstart',event=>{
  const id=event.target.closest?.('[data-board-drag]')?.dataset.boardDrag;
  if(cloudReadOnly||!id) return;
  boardDrag={tripId:trip().id,id};
  event.dataTransfer.setData('text/plain',id);
  event.dataTransfer.effectAllowed='move';
});
function clearBoardDropMarker(){
  boardDropMarker?.removeAttribute('data-drop-side');
  boardDropMarker=null;
}
function boardDropAfter(card,clientY){
  const bounds=card?.getBoundingClientRect();
  return !!bounds&&clientY>bounds.top+bounds.height/2;
}
document.addEventListener('dragover',event=>{
  if(!boardDrag) return;
  const column=event.target.closest?.('[data-board-date]');
  const card=event.target.closest?.('[data-board-item]');
  clearBoardDropMarker();
  if(!column||card?.dataset.boardItem===boardDrag.id) return;
  event.preventDefault();
  boardDropMarker=card||column;
  boardDropMarker.dataset.dropSide=card&&!boardDropAfter(card,event.clientY)?'before':'after';
});
document.addEventListener('drop',event=>{
  const date=event.target.closest?.('[data-board-date]')?.dataset.boardDate;
  const card=event.target.closest?.('[data-board-item]');
  const source=boardDrag;
  boardDrag=null;
  clearBoardDropMarker();
  if(!source||!date||trip()?.id!==source.tripId||cloudReadOnly) return;
  event.preventDefault();
  const after=boardDropAfter(card,event.clientY);
  withTravelWrite(()=>{
    if(trip()?.id===source.tripId&&scheduleView==='board') placeBoardCard(trip(),source.id,date,card?.dataset.boardItem,after);
  });
});
document.addEventListener('dragend',()=>{boardDrag=null;clearBoardDropMarker();});
document.addEventListener('pointerdown',beginPlannerDrag);
document.addEventListener('pointermove',updatePlannerDrag);
document.addEventListener('pointerup',endPlannerDrag);
document.addEventListener('pointercancel',endPlannerDrag);
document.addEventListener('lostpointercapture',endPlannerDrag);
document.addEventListener('toggle',e=>{
  const picker=e.target;
  if(!picker.hasAttribute?.('data-clock-picker')) return;
  const content=picker.querySelector('[data-clock-wheels]');
  if(!picker.open){content?.replaceChildren();return;}
  if(content) content.innerHTML=clockValueWheels(picker);
  positionClockWheels(picker);
},true);
document.addEventListener('scroll',e=>{
  if(e.target.dataset?.wheel){
    updatePlannerWheel(e.target);
    updateClockRange(e.target);
  }
},true);
document.addEventListener('keydown',e=>{
  if(e.key==='Tab'){
    const dialog=e.target?.closest?.('.modal[aria-modal="true"]');
    if(dialog&&!document.querySelector('dialog[open]')){
      const stops=Array.from(dialog.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex]'))
        .filter(node=>node.tabIndex>=0&&!node.matches(':disabled')&&node.getClientRects().length&&getComputedStyle(node).visibility==='visible');
      if(stops.length){
        const first=stops[0],last=stops.at(-1);
        if((!e.shiftKey&&e.target===last)||(e.shiftKey&&(e.target===first||!stops.includes(e.target)))){
          e.preventDefault();
          (e.shiftKey?last:first).focus();
          return;
        }
      }
    }
  }
  if(e.key==='Escape'&&plannerDrag){endPlannerDrag({pointerId:plannerDrag.pointer});return;}
  const wheel=e.target?.closest('[data-wheel-value]')?.closest('[data-wheel]');
  if(wheel&&['ArrowUp','ArrowDown','Home','End'].includes(e.key)){
    e.preventDefault();
    const index=e.key==='Home'?0:e.key==='End'?wheel.children.length-1:
      Math.round(wheel.scrollTop/40)+(e.key==='ArrowUp'?-1:1);
    const option=updatePlannerWheel(wheel,index);
    const corrected=updateClockRange(wheel);
    (wheel.dataset.wheel==='minute'&&corrected?corrected:option)?.focus({preventScroll:true});
    return;
  }
  const durationHandle=e.target?.closest('[data-plan-duration]');
  if(durationHandle&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
    e.preventDefault();
    if(plannerDrag) return;
    const row=durationHandle.closest('[data-plan-id]'),current=Number(durationHandle.dataset.planDuration);
    const grow=e.key==='ArrowUp'||e.key==='ArrowRight';
    const stepped=grow?(Math.floor(current/5)+1)*5:(Math.ceil(current/5)-1)*5;
    const duration=e.key==='Home'?0:e.key==='End'?1440:Math.max(0,Math.min(1440,stepped));
    if(row) withTravelWrite(()=>{if(row.isConnected!==false) resizeItinerary(trip(),row.dataset.planDate,row.dataset.planId,duration);});
    return;
  }
  const handle=e.target?.closest('[data-plan-handle]');
  if(handle&&(e.key==='ArrowUp'||e.key==='ArrowDown')){
    e.preventDefault();
    const row=handle.closest('[data-plan-id]');
    if(row) withTravelWrite(()=>{if(row.isConnected!==false) movePlannerItem(trip(),row.dataset.planId,e.key==='ArrowUp'?-1:1);});
    return;
  }
  if(e.key!=='Escape'||e.target?.closest?.('#export-dialog,#sync-dialog,#mobile-clock-dialog,#planner-position-dialog')) return;
  const field=e.target?.closest('.clock-field[open]');
  if(field?.open){e.preventDefault();closeClockField(field);field.querySelector('summary')?.focus();return;}
  if(modal){e.preventDefault();handleAction('close');return;}
  if(document.getElementById('planner-start-picker')?.open){handleAction('plan-close-start');return;}
  const menu=document.querySelector('.booking-card-menu[open]');
  if(menu){menu.open=false;menu.querySelector('summary')?.focus();}
});
function submitTravelForm(e) {
if(e.target.dataset?.expenseAmount!==undefined){
  const form=e.target,t=trip(),prior=t.extras;
  const item=prior.find(row=>row.id===form.dataset.expenseAmount);
  const total=parseBudgetAmount(form.elements.total.value);
  const error=form.querySelector('.form-error');
  if(!item||!Number.isSafeInteger(total)){error.textContent='금액을 원 단위 숫자로 입력해 주세요.';return;}
  t.extras=prior.map(row=>row===item?{...row,total}:row);
  if(!save()){t.extras=prior;error.textContent=saveIssue;return;}
  render();
  document.getElementById('expense-inline-'+item.id)?.querySelector('summary')?.focus({preventScroll:true});
  toast('비용을 수정했어요.');
  return;
}
if(e.target.dataset?.planStartForm!==undefined){
  e.preventDefault();
  if(!savePlannerStart(readClockWheels(e.target))) return;
  handleAction('plan-close-start');
  return;
}
if(e.target.dataset?.planTravelForm!==undefined){
  e.preventDefault();
  const form=e.target,row=form.closest('[data-plan-id]'),input=form.elements.namedItem('travelMinutes');
  if(!row) return;
  const clear=e.submitter?.name;
  const raw=clear?'':input.value.trim(),minutes=raw===''?null:Number(raw);
  if(raw!==''&&(!/^[0-9]{1,4}$/.test(raw)||minutes>1440)){
    toast('이동 시간을 0~1,440분 사이로 입력해 주세요.','error');
    input.focus();return;
  }
  setPlannerTravelMinutes(trip(),row.dataset.planDate,row.dataset.planId,minutes,clear==='clear-wait');
  return;
}
if(e.target.dataset?.planZoneForm!==undefined){
  e.preventDefault();
  const t=trip(),input=e.target.elements.namedItem('zone'),zone=input.value.trim();
  if(zone&&!plannerValidZone(zone)){toast('목록에서 시간대를 고르거나 시간대 이름을 입력해 주세요.','error');input.focus();return;}
  const prior=t.scheduleTimeZone;
  if(zone) t.scheduleTimeZone=zone;
  else delete t.scheduleTimeZone;
  if(!save()){
    if(prior===undefined) delete t.scheduleTimeZone;
    else t.scheduleTimeZone=prior;
    toast('브라우저에 시간대를 저장하지 못했어요.','error');return;
  }
  render();
  document.querySelector('.planner-zone summary')?.focus({preventScroll:true});
  return;
}
if(e.target.dataset?.planDurationForm!==undefined){
  e.preventDefault();
  const row=e.target.closest('[data-plan-id]');
  const input=e.target.elements.namedItem('durationMinutes'),duration=Number(input.value);
  if(!row) return;
  if(!/^[0-9]{1,4}$/.test(input.value)||duration>1440){
    toast('체류 시간을 0~1,440분 사이로 입력해 주세요.','error');
    input.focus();
    return;
  }
  resizeItinerary(trip(),row.dataset.planDate,row.dataset.planId,duration,'planner-duration-input-'+row.dataset.planId);
  return;
}
if(e.target.id==='settings-form'){
  e.preventDefault();
  const before=state.settings;
  state.settings={...before,...Object.fromEntries(new FormData(e.target))};
  if(!save()){
    state.settings=before;
    showTravelSaveError(document.getElementById('settings-save-error'));
    return;
  }
  toast('설정을 저장했어요.');render();return;
}
if(e.target.id==='cover-form' && modal?.kind==='cover'){
  e.preventDefault();
  if(!e.target.querySelector('[type="submit"]').disabled)saveCover();
  return;
}
if(e.target.id!=='data-form'||!modal)return;
e.preventDefault();
const formError=document.getElementById('form-error');
if(modal.kind==='replace-itinerary'){
  const t=trip(),item=t.itinerary.find(row=>row.id===modal.id);
  const place=t.places.find(row=>row.id===e.target.elements.placeId?.value);
  if(!item||!place||findPlace(t,item)?.id===place.id){formError.textContent='다른 장소를 선택해 주세요.';return;}
  replaceItineraryPlace(t,item,place,e.target,formError);
  return;
}
if(modal.kind==='planner-place-date'){
  addPlacesToItinerary(trip(),modal.date,modal.ids);
  return;
}
if(modal.kind==='place-category-batch'){
  const t=trip(),prior=t.places,ids=new Set(modal.ids);
  const category=new FormData(e.target).get('category');
  if(!placeEditorCategories.includes(category)||prior.filter(place=>ids.has(place.id)).length!==ids.size){
    formError.textContent='장소와 카테고리를 다시 확인해 주세요.';return;
  }
  t.places=prior.map(place=>ids.has(place.id)?{...place,category}:place);
  if(!save()){t.places=prior;showTravelSaveError(formError);return;}
  modal=null;render();toast(ids.size+'개 장소의 카테고리를 변경했어요.');return;
}
if(['board-move','journey-payment','board-import'].includes(modal.kind)){
  const values=new FormData(e.target);
  let problem;
  let undo=null;
  if(modal.kind==='board-import') problem=importBoardPlaces(trip(),values.get('names'));
  else if(modal.kind==='board-move'){
    const t=trip(),before=structuredClone(t.itinerary),beforeDays=structuredClone(t.scheduleDays),originalDay=day;
    problem=moveBoardItems(t,modal.ids,values.get('targetDate'));
    if(!problem) undo=undoBoardMove(t,before,beforeDays,originalDay);
  }
  else problem=saveJourneyPayment(trip(),modal.key,modal.id,values);
  if(problem){formError.textContent=problem;return;}
  modal=null;render();toast(undo?'선택한 일정을 옮겼어요.':'저장했어요.','success',undo);return;
}
if(modal.kind==='booking'){submitBookingEditor(trip(),e.target);return;}
if(modal.kind==='review'||modal.kind==='food-note'){
  const error=submitTripReview(e.target,trip(),modal);
  if(error){formError.textContent=error;return}
  modal=null;render();toast('여행 기록을 저장했어요.');return;
}
if(modal.kind==='entry'){
  if(modal.loadingImages)return;
  const t=trip(), previous=t.entryPrep;
  const error=saveEntry(e.target,t,modal.id,modal.data.images);
  if(error){formError.textContent=error;return}
  if(!save()){
    t.entryPrep=previous;
    formError.textContent='브라우저에 저장하지 못했어요. 저장 공간이나 첨부 이미지 수를 확인해 주세요.';
    return;
  }
  modal=null;render();toast('입국 준비 항목을 저장했어요.');return;
}
const obj=Object.fromEntries(new FormData(e.target).entries()),kind=modal.kind,t=trip(),id=modal.id;
if(kind==='extra') obj.total=modal.actual?0:parseBudgetAmount(obj.total??'');
if((kind==='extra'||kind==='itinerary')&&typeof obj.actualTotal==='string'){
  const raw=obj.actualTotal.trim();
  obj.actualTotal=raw?parseBudgetAmount(raw):null;
  if(raw&&!Number.isSafeInteger(obj.actualTotal)){
    formError.textContent='실제 결제 금액을 원 단위 숫자로 입력해 주세요.';
    return;
  }
}
if(modal.actual&&obj.actualTotal==null){formError.textContent='실제 결제 금액을 입력해 주세요.';return;}
['people','total','per','area'].forEach(k=>{if(obj[k]!==undefined && !(kind==='place'&&k==='area'))obj[k]=Number(obj[k])});
if(kind==='itinerary'&&obj.fixedHour!==undefined&&obj.fixedMinute!==undefined){
  obj.start=obj.fixedHour+':'+obj.fixedMinute;
  delete obj.fixedHour;
  delete obj.fixedMinute;
}
const error=validateForm(kind==='trip'&&!id?null:t,kind,obj);
if(error){formError.textContent=error;return}
if(kind==='itinerary'){
  const problem=savePlannerItem(t,obj,id,modal.after?modal:null);
  if(problem){formError.textContent=problem;return;}
  modal=null;
  render();
  if(!plannerConflict) toast('일정을 저장했어요.');
  return;
}
if(kind==='trip'){
  if(!saveTripForm(id?t:null,obj,id)){showTravelSaveError(formError);return;}
}
else if(kind==='extra'){
  const prior=t.extras;
  const category=tabExpenseCategory(modal.data?.category)?.label||otherExpenseLabel(obj.category);
  const previous=prior.find(item=>item.id===id);
  const expense={...previous,...obj,category,id:id||newId('extra-')};
  if(obj.actualTotal===null) delete expense.actualTotal;
  if(!expense.memo?.trim()) delete expense.memo;
  t.extras=id?prior.map(item=>item.id===id?expense:item):[...prior,expense];
  if(!save()){
    t.extras=prior;
    formError.textContent='브라우저에 저장하지 못했어요. 저장 공간을 확인해 주세요.';
    return;
  }
  if(tab==='summary' && !showAllBudgetDetails) selectedBudgetCategories.add(expenseGroupId(expense.category));
  const actual=modal.actual;
  modal=null;render();toast(actual?'실제 지출을 기록했어요.':'예산 항목을 저장했어요.');return;
}
else{
  const key=({place:'places',task:'tasks',pack:'packing'})[kind];
  if(!key) return;
  const visitDate=obj.visitDate;
  delete obj.visitDate;
  if(kind==='place') obj.name=obj.name.trim();
  const before=t[key];
  const entry={id:newId(kind+'-'),...obj,...(kind==='task'||kind==='pack'?{done:false}:{})};
  const nextPlace=kind==='place'&&!id&&e.submitter?.name==='addAnother'?{kind:'place',data:{category:entry.category}}:null;
  if(kind==='place'&&!id&&!modal.copied&&before.some(place=>placeNameKey(place.name)===placeNameKey(entry.name)&&placeNameKey(place.area)===placeNameKey(entry.area))){
    formError.textContent='같은 이름과 지역의 장소가 보관함에 있어요. 기존 장소를 일정에 담아 주세요.';return;
  }
  if(kind==='place'&&!id&&visitDate){
    if(!dates(t.start,t.end).includes(visitDate)){formError.textContent='여행 기간 안에서 날짜를 골라 주세요.';return;}
    if(!schedulePlaces(t,visitDate,[entry],[...before,entry])){showTravelSaveError(formError);return;}
    modal=nextPlace;render();toast('장소를 저장하고 '+W.date(visitDate)+' 일정에 담았어요.');return;
  }
  t[key]=id?before.map(item=>item.id===id?{...item,...obj}:item):[...before,entry];
  if(!save()){
    t[key]=before;
    showTravelSaveError(formError);
    return;
  }
  if(nextPlace){modal=nextPlace;render();toast('장소를 저장했어요.');return;}
}
modal=null;
toast(kind==='trip'&&!id?'여행을 만들었어요.':'저장했어요.');
render();
}
document.addEventListener('submit',event=>{
  const form=event.target;
  if(cloudReadOnly) return;
  const plannerForm=['planStartForm','planTravelForm','planZoneForm','planDurationForm','expenseAmount'].some(key=>form.dataset?.[key]!==undefined);
  if(!plannerForm&&!['data-form','settings-form','cover-form'].includes(form.id)) return;
  event.preventDefault();
  withTravelWrite(()=>{if(form.isConnected!==false) submitTravelForm(event);});
});
function refreshTravelDay() {
  if (!modal && (page==='home'||page==='calendar') && lastTravelDay!==localToday()) render();
}
function refreshAtMidnight() {
  const midnight=new Date();
  midnight.setHours(24,0,0,0);
  setTimeout(()=>{refreshTravelDay();refreshAtMidnight()},midnight.getTime()-Date.now()+100);
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){refreshTravelDay();refreshPlannerClock();refreshJourneyClock()}});
function exportSchedule(id,selected='all',options={}) {
  const travel=state.trips.find(item=>item.id===id);
  if(!travel) return null;
  const list=dates(travel.start,travel.end);
  const dateStyle=state.settings.dateStyle;
  const journey=options.journey===true;
  return {title:travel.title,start:travel.start,end:travel.end,dateStyle,...(journey&&{journey:true}),
    days:list.filter(date=>selected==='all'||date===selected).map(date=>{
      const rows=scheduleGroup(travel,date);
      const visits=journey?itineraryVisitNumbers(travel,rows):null;
      return {date,rows:rows.map(item=>{
        const stop=(journey||options.map===true)&&itineraryRoutePlace(travel,item);
        const base={time:itineraryTimeLabel(item,'start')+' – '+itineraryTimeLabel(item,'end'),name:item.name};
        if(journey) return {...base,place:item.place||'',visit:visits.get(item.id),visited:item.visited===true,
          ...(stop&&{map:journeyDirectionsUrl(item,stop)})};
        return {...base,...(options.place!==false&&{place:item.place||''}),...(stop&&{map:itineraryMap(travel,item,stop)}),
          ...options.cost&&{cost:plannerMoney(item)},...options.memo&&{memo:item.memo||''}};
      })};
    })};
}
// Only explicitly listed fields enter the public Firestore document or its preview.
function companionData(source){
  const pick=(row,keys)=>Object.fromEntries(keys.split(' ').filter(k=>['string','number','boolean'].includes(typeof row[k])).map(k=>[k,row[k]]));
  const rows=(list,keys)=>(list||[]).map(row=>pick(row,keys));
  const mapLink=row=>{
    try{
      const u=new URL(row.mapLink||row.link);
      if(u.protocol==='https:'&&(/^(maps\.app\.goo\.gl|goo\.gl)$/.test(u.hostname)||/^(www\.|maps\.)?google\.(com|co\.jp|co\.kr)$/.test(u.hostname)&&u.pathname.startsWith('/maps'))) return u.href;
    }catch{}
    return '';
  };
  return {version:6,settings:pick(source.settings||{},'dateStyle timeStyle'),trips:source.trips.map(t=>{
    const budget=t.companionBudget===true;
    const prices=budget?' total actualTotal':'';
    return {...pick(t,'id title country cities people start end status cover scheduleTimeZone'),companionBudget:budget,
      scheduleDays:Object.fromEntries(Object.entries(t.scheduleDays||{}).filter(([date,time])=>isDate(date)&&itineraryMinute(time)!==null)),
      itinerary:(t.itinerary||[]).map(i=>({...pick(i,'id date start end name place placeId category fixed fixedExplicit durationMinutes travelMinutes travelMode inboundFromId inboundWindowMinutes scheduleOrder scheduleStartOffset scheduleEndOffset visited'+(budget?' per people actualTotal budgetIncluded paymentTracked':'')),mapLink:mapLink(i)})),
      places:(t.places||[]).map(p=>({...pick(p,'id name area category localName localAddress'),mapLink:mapLink(p)})),
      flightGroups:rows(t.flightGroups,'id name people archived'),staySegments:rows(t.staySegments,'id name city checkin checkout audience archived'),
      flights:rows(t.flights,'id groupId carrier from to out outTime back backTime arrDate arrTime homeDate homeTime people selected bookingStatus'+prices),
      hotels:rows(t.hotels,'id groupId name city location checkin checkout rooms people selected bookingStatus'+prices),
      extras:budget?rows(t.extras,'id name category total actualTotal status carriedPayment people'):[],tasks:[],packing:[],entryPrep:[],checks:[]};
  })};
}
window.DanyeoApp={
  updateSyncBadge,
  companionData,
  exportSchedule,
  formatDate,
  dateRange,
  openSettings(){
    settingsAction();
    render();
    const heading=document.querySelector('main h1');
    if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
  },
  snapshot:()=>structuredClone(state),
  localSaved:()=>!storageFailed,
  rebuildSchedules(t,rebuild){
    for(const {date,origin} of rebuild){
      const start=itineraryMinute(t.scheduleDays?.[date])??itineraryMinute(origin)??itineraryDayStart(t,date);
      t.itinerary=recalculateItineraryDay(t,date,scheduleGroup(t,date),start);
    }
    return t.itinerary;
  },
  browserSnapshot:()=>readStore(V6_STORE)||{trips:[]},
  editing:()=>!!(modal||plannerDrag||boardDrag||document.querySelector('#export-dialog[open],#mobile-clock-dialog[open],#planner-position-dialog[open],#sync-dialog[open]')||
    document.activeElement?.closest?.('input,select,textarea,details[open]')),
  loadSnapshot(data,accountChanged=false){
    const incoming=normalizeState(structuredClone(data));
    if(!incoming) throw new Error('저장된 여행 데이터 형식을 확인해 주세요.');
    incoming.trips.forEach(initTrip);
    state=incoming;
    const firstSnapshot=!initialSnapshotLoaded;
    initialSnapshotLoaded=true;
    if(accountChanged||!state.trips.some(travel=>travel.id===current)){
      resetBookingComparison();
      boardPicks.clear();
      current=state.trips[0]?.id||'';
      page=accountChanged&&!firstSnapshot?'settings':'home';
      modal=null;
    }
    render();
  },
  setReadOnly(value){cloudReadOnly=!!value;render();},
  isReadOnly:()=>cloudReadOnly,
  rerender:()=>{if(!window.DanyeoApp.editing()) render();}
};
function showHomeAfterSplash() {
  page='home';
  modal=null;
  window.scrollTo(0,0);
  render();
}
document.addEventListener('danyeo:splashend',showHomeAfterSplash,{once:true});
if(document.documentElement?.dataset?.danyeoSplashEnded==='1') showHomeAfterSplash();
if(companionPreview) window.addEventListener('message',event=>{
  if(event.source===parent&&parent!==window&&event.origin===location.origin&&event.data?.type==='danyeo-companion-preview'){
    window.DanyeoApp.loadSnapshot(event.data.data);
  }
});
render();
refreshAtMidnight();
schedulePlannerClock();
