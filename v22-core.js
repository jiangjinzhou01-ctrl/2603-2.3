/* 2603班主任工作台 v2.2 - compatibility, security, sync and shared data layer */
const V22 = {
  version: '2.2',
  cloudCachePrefix: 'homeroom2603.cloudCache.v2.2',
  demoMarker: 'homeroom2603.demoState.v2.2',
  legacyStateKey: LOCAL_STATE_KEY,
  drawSessionId: uuid(),
  drawRound: new Set(),
  drawTempExcluded: new Set(),
  drawLatestIds: [],
  drawRunning: false,
  attendanceDate: todayISO(),
  attendanceEditing: true,
  calendarMonth: todayISO().slice(0, 7),
  reportRange: 'week',
  lastPage: 'dashboard'
};

Object.assign(TABLES, {
  exams: 'exams',
  subjects: 'subjects',
  scores: 'scores',
  draw_records: 'draw_records',
  calendar_events: 'calendar_events',
  duty_history: 'duty_history',
  settings: 'class_settings'
});

config.PARENT_CONTACT_DAYS = Number(baseConfig.PARENT_CONTACT_DAYS || 30);

function v22EmptyState() {
  const base = defaultState();
  base.tasks = [];
  base.activity_logs = [];
  base.exams = [];
  base.subjects = [];
  base.scores = [];
  base.draw_records = [];
  base.calendar_events = [];
  base.duty_history = [];
  base.settings = {
    class_id: config.CLASS_CODE,
    settings: {
      parent_contact_days: config.PARENT_CONTACT_DAYS,
      seating: { forbiddenPairs: [], preferredFront: [], leaderBalance: true }
    },
    updated_at: new Date().toISOString()
  };
  return base;
}

function v22HydrateState(raw = {}) {
  const base = v22EmptyState();
  const arrayKeys = ['students','attendance','tasks','activity_logs','committee','parents','timetable','duty','work_records','seating','exams','subjects','scores','draw_records','calendar_events','duty_history'];
  const out = { ...base, ...raw, classInfo: { ...base.classInfo, ...(raw.classInfo || {}) } };
  for (const key of arrayKeys) out[key] = Array.isArray(raw[key]) ? raw[key] : base[key];
  out.committee = out.committee.length ? out.committee : base.committee;
  out.duty = out.duty.length ? out.duty : base.duty;
  out.settings = raw.settings && !Array.isArray(raw.settings)
    ? { ...base.settings, ...raw.settings, settings: { ...base.settings.settings, ...(raw.settings.settings || {}) } }
    : base.settings;
  return out;
}

function makeDemoState() {
  const s = v22EmptyState();
  const now = new Date().toISOString();
  const names = ['示例学生01','示例学生02','示例学生03','示例学生04','示例学生05','示例学生06','示例学生07','示例学生08','示例学生09','示例学生10','示例学生11','示例学生12'];
  s.students = names.map((name, i) => ({
    id: `demo-student-${i + 1}`,
    class_id: config.CLASS_CODE,
    student_no: String(i + 1).padStart(2,'0'),
    name,
    gender: i % 2 ? '女' : '男',
    boarding: i % 3 ? '住校' : '走读',
    phone: `1380000${String(1000 + i).slice(-4)}`,
    tags: i === 0 ? ['班干部'] : i === 5 ? ['重点关注'] : [],
    created_at: now,
    updated_at: now
  }));
  s.parents = s.students.slice(0,8).map((st,i)=>({
    id:`demo-parent-${i+1}`,class_id:config.CLASS_CODE,student_id:st.id,parent_name:`示例家长${String(i+1).padStart(2,'0')}`,
    relation:i%2?'母亲':'父亲',phone:`1390000${String(2000+i).slice(-4)}`,wechat:'示例微信号',
    last_contact:new Date(Date.now()-(i*6+2)*86400000).toISOString().slice(0,10),status:'正常',note:'仅用于 Demo 演示',updated_at:now
  }));
  s.committee = committeeRoles.map(([role,duty],i)=>({id:`demo-committee-${i+1}`,class_id:config.CLASS_CODE,role,student_id:s.students[i]?.id||null,duty,updated_at:now}));
  const today = todayISO();
  s.attendance = s.students.map((st,i)=>({id:`demo-att-${i+1}`,class_id:config.CLASS_CODE,student_id:st.id,day:today,status:i===3?'late':i===7?'leave':'present',note:i===7?'示例请假原因':''}));
  s.tasks = [
    {id:'demo-task-1',class_id:config.CLASS_CODE,title:'核对本周班级事项',due_date:today,priority:'high',status:'todo',created_at:now,updated_at:now},
    {id:'demo-task-2',class_id:config.CLASS_CODE,title:'整理家校沟通记录',due_date:today,priority:'medium',status:'todo',created_at:now,updated_at:now}
  ];
  s.activity_logs = [{id:'demo-log-1',class_id:config.CLASS_CODE,category:'system',content:'当前为完全独立的虚构 Demo 数据',created_at:now}];
  s.work_records = [{id:'demo-work-1',class_id:config.CLASS_CODE,type:'growth',student_id:s.students[1].id,title:'课堂表现',content:'示例学生课堂参与积极（虚构数据）',record_date:today,created_at:now,updated_at:now}];
  s.timetable = [
    {id:'demo-tt-1',class_id:config.CLASS_CODE,weekday:1,period:1,subject:'语文',teacher:'示例教师A',room:'',updated_at:now},
    {id:'demo-tt-2',class_id:config.CLASS_CODE,weekday:1,period:2,subject:'数学',teacher:'示例教师B',room:'',updated_at:now}
  ];
  const ids=s.students.map(x=>x.id);
  s.seating=ids.map((id,i)=>({id:`demo-seat-${i+1}`,class_id:config.CLASS_CODE,seat_no:i+1,student_id:id,updated_at:now}));
  s.duty=weekdays.map((_,i)=>({id:`demo-duty-${i+1}`,class_id:config.CLASS_CODE,weekday:i+1,classroom:[ids[(i*2)%ids.length]],public_area:[ids[(i*2+1)%ids.length]],leader_id:ids[i%ids.length],updated_at:now}));
  s.exams=[{id:'demo-exam-1',class_id:config.CLASS_CODE,name:'示例月考',exam_date:today,exam_type:'月考',semester:'示例学期',created_at:now,updated_at:now}];
  s.subjects=['语文','数学','英语'].map((name,i)=>({id:`demo-sub-${i+1}`,class_id:config.CLASS_CODE,name,sort_order:i+1,full_score:100,created_at:now,updated_at:now}));
  s.scores=[];
  for(const st of s.students){
    s.subjects.forEach((sub,j)=>s.scores.push({id:`demo-score-${st.id}-${j}`,class_id:config.CLASS_CODE,exam_id:s.exams[0].id,student_id:st.id,subject_id:sub.id,score:65+((Number(st.student_no)*7+j*11)%31),grade_rank:null,created_at:now,updated_at:now}));
  }
  s.calendar_events=[{id:'demo-event-1',class_id:config.CLASS_CODE,title:'示例主题班会',event_date:today,start_time:'16:00',end_time:'16:40',category:'班会',description:'仅为 Demo 演示',created_at:now,updated_at:now}];
  return s;
}

function secureRandomInt(max) {
  if (!Number.isFinite(max) || max <= 0) return 0;
  if (globalThis.crypto?.getRandomValues) {
    const limit = Math.floor(0x100000000 / max) * max;
    const arr = new Uint32Array(1);
    do { globalThis.crypto.getRandomValues(arr); } while (arr[0] >= limit);
    return arr[0] % max;
  }
  return Math.floor(Math.random() * max);
}
function secureShuffle(input) {
  const arr=[...input];
  for(let i=arr.length-1;i>0;i--){const j=secureRandomInt(i+1);[arr[i],arr[j]]=[arr[j],arr[i]]}
  return arr;
}
function parseLocalDate(value){const d=new Date(`${value}T00:00:00`);return Number.isNaN(d.getTime())?new Date():d}
function dateISO(d){const x=new Date(d);x.setMinutes(x.getMinutes()-x.getTimezoneOffset());return x.toISOString().slice(0,10)}
function addDays(value, n){const d=typeof value==='string'?parseLocalDate(value):new Date(value);d.setDate(d.getDate()+n);return dateISO(d)}
function startOfWeek(value=todayISO()){const d=parseLocalDate(value);const day=d.getDay()||7;d.setDate(d.getDate()-day+1);return dateISO(d)}
function endOfWeek(value=todayISO()){return addDays(startOfWeek(value),6)}
function startOfMonth(value=todayISO()){return `${value.slice(0,7)}-01`}
function endOfMonth(value=todayISO()){const d=parseLocalDate(`${value.slice(0,7)}-01`);d.setMonth(d.getMonth()+1);d.setDate(0);return dateISO(d)}
function inRange(day,start,end){return day && (!start||day>=start) && (!end||day<=end)}
function daysBetween(a,b=todayISO()){if(!a)return Infinity;return Math.max(0,Math.floor((parseLocalDate(b)-parseLocalDate(a))/86400000))}
function studentById(id){return state.students.find(s=>s.id===id)||null}
function studentName(id){return studentById(id)?.name || (String(id||'').startsWith('legacy:')?String(id).slice(7):'未知学生')}
function currentCloudCacheKey(){const uid=cloud?.user?.id;return uid?`${V22.cloudCachePrefix}.${uid}.${config.CLASS_CODE}`:null}
function readCloudCache(){const key=currentCloudCacheKey();return key?v22HydrateState(safeJson(localStorage.getItem(key),{})):null}
function clearCurrentCloudCache(){const key=currentCloudCacheKey();if(key)localStorage.removeItem(key)}
function clearAllCloudCaches(){Object.keys(localStorage).filter(k=>k.startsWith(`${V22.cloudCachePrefix}.`)).forEach(k=>localStorage.removeItem(k))}

saveLocalCache = function saveLocalCacheV22(){
  if(mode!=='cloud') return;
  const key=currentCloudCacheKey();
  if(key) localStorage.setItem(key,JSON.stringify(state));
};

function normalizeDutyMembers(values){
  if(!Array.isArray(values))return[];
  const idSet=new Set(state.students.map(s=>s.id));
  const nameGroups=new Map();
  state.students.forEach(s=>{const list=nameGroups.get(s.name)||[];list.push(s);nameGroups.set(s.name,list)});
  return values.map(v=>String(v||'').trim()).filter(Boolean).map(v=>{
    if(idSet.has(v))return v;
    if(v.startsWith('legacy:'))return v;
    const matches=nameGroups.get(v)||[];
    return matches.length===1?matches[0].id:`legacy:${v}`;
  });
}
function normalizeDutyState(){
  let changed=false;
  state.duty=state.duty.map(d=>{
    const c=normalizeDutyMembers(d.classroom),p=normalizeDutyMembers(d.public_area);
    if(JSON.stringify(c)!==JSON.stringify(d.classroom||[])||JSON.stringify(p)!==JSON.stringify(d.public_area||[]))changed=true;
    return {...d,classroom:c,public_area:p};
  });
  return changed;
}

function getStudentAttendanceStats(studentId,start=null,end=null){
  const rows=state.attendance.filter(a=>a.student_id===studentId&&inRange(a.day,start,end));
  const counts={present:0,late:0,leave:0,absent:0,total:rows.length};
  rows.forEach(r=>{if(r.status in counts)counts[r.status]++});
  counts.attended=counts.present+counts.late;
  counts.rate=counts.total?counts.attended/counts.total*100:0;
  return counts;
}
function getClassAttendanceStats(start=null,end=null){
  const rows=state.attendance.filter(a=>inRange(a.day,start,end));
  const counts={present:0,late:0,leave:0,absent:0,total:rows.length};
  rows.forEach(r=>{if(r.status in counts)counts[r.status]++});
  counts.attended=counts.present+counts.late;
  counts.rate=counts.total?counts.attended/counts.total*100:0;
  const days=new Set(rows.map(r=>r.day)).size;
  counts.days=days;
  return counts;
}
function trailingStatusCount(studentId,status){
  const rows=state.attendance.filter(a=>a.student_id===studentId).sort((a,b)=>String(b.day).localeCompare(String(a.day)));
  let n=0;for(const r of rows){if(r.status===status)n++;else break}return n;
}
function getParentContactAlerts(){
  const threshold=Number(state.settings?.settings?.parent_contact_days||config.PARENT_CONTACT_DAYS||30);
  return state.parents.filter(p=>daysBetween(p.last_contact)>=threshold).map(p=>({parent:p,student:studentById(p.student_id),days:daysBetween(p.last_contact)})).sort((a,b)=>b.days-a.days);
}
function currentDutyInfo(){const wd=new Date().getDay();if(wd<1||wd>5)return null;return state.duty.find(x=>Number(x.weekday)===wd)||null}
function getNextLesson(){const wd=new Date().getDay();if(wd<1||wd>5)return null;const h=new Date().getHours();const approx=Math.min(8,Math.max(1,h<9?1:h<10?2:h<11?3:h<12?4:h<15?5:h<16?6:h<17?7:8));return state.timetable.find(x=>Number(x.weekday)===wd&&Number(x.period)>=approx)||state.timetable.find(x=>Number(x.weekday)===wd)||null}

function examResults(examId){
  const subjects=[...state.subjects].sort((a,b)=>(a.sort_order||0)-(b.sort_order||0));
  const scores=state.scores.filter(x=>x.exam_id===examId);
  const byStudent=new Map();
  state.students.forEach(s=>byStudent.set(s.id,{student:s,total:0,count:0,bySubject:{}}));
  scores.forEach(sc=>{const row=byStudent.get(sc.student_id);if(!row)return;const val=Number(sc.score);if(Number.isFinite(val)){row.bySubject[sc.subject_id]=val;row.total+=val;row.count++}});
  const rows=[...byStudent.values()].filter(r=>r.count>0).sort((a,b)=>b.total-a.total);
  let last=null,rank=0;rows.forEach((r,i)=>{if(last===null||r.total!==last)rank=i+1;r.rank=rank;last=r.total});
  const subjectStats=subjects.map(sub=>{const vals=scores.filter(s=>s.subject_id===sub.id&&Number.isFinite(Number(s.score))).map(s=>Number(s.score));const full=Number(sub.full_score||100);return{subject:sub,avg:vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:0,max:vals.length?Math.max(...vals):0,min:vals.length?Math.min(...vals):0,passRate:vals.length?vals.filter(v=>v>=full*.6).length/vals.length*100:0,excellentRate:vals.length?vals.filter(v=>v>=full*.85).length/vals.length*100:0}});
  return {subjects,scores,rows,subjectStats};
}
function getPreviousExam(exam){return [...state.exams].filter(e=>e.id!==exam.id&&String(e.exam_date||'')<String(exam.exam_date||'')).sort((a,b)=>String(b.exam_date||'').localeCompare(String(a.exam_date||'')))[0]||null}
function getStudentScoreTrend(studentId){
  return [...state.exams].sort((a,b)=>String(a.exam_date||'').localeCompare(String(b.exam_date||''))).map(exam=>{const result=examResults(exam.id);const row=result.rows.find(r=>r.student.id===studentId);return row?{exam,total:row.total,rank:row.rank,bySubject:row.bySubject}:null}).filter(Boolean);
}
function getScoreChangeAlerts(limit=10){
  const exams=[...state.exams].sort((a,b)=>String(b.exam_date||'').localeCompare(String(a.exam_date||'')));if(exams.length<2)return[];
  const cur=examResults(exams[0].id),prev=examResults(exams[1].id);const prevMap=new Map(prev.rows.map(r=>[r.student.id,r]));const alerts=[];
  cur.rows.forEach(r=>{const p=prevMap.get(r.student.id);if(!p)return;const rankDelta=p.rank-r.rank;if(Math.abs(rankDelta)>=5)alerts.push({type:rankDelta>0?'progress':'fluctuation',student:r.student,text:`${r.student.name} 本次班级第${r.rank}名，上次第${p.rank}名，${rankDelta>0?`进步${rankDelta}名`:`下降${Math.abs(rankDelta)}名`}`});
    cur.subjects.forEach(sub=>{if(r.bySubject[sub.id]==null||p.bySubject[sub.id]==null)return;const delta=r.bySubject[sub.id]-p.bySubject[sub.id];if(Math.abs(delta)>=15)alerts.push({type:delta>0?'progress':'fluctuation',student:r.student,text:`${r.student.name} ${sub.name}：${p.bySubject[sub.id]} → ${r.bySubject[sub.id]}，${delta>0?'提升':'下降'}${Math.abs(delta)}分`})})});
  return alerts.slice(0,limit);
}

function getTodayAlerts(){
  const today=todayISO(),alerts=[];
  const att=state.attendance.filter(a=>a.day===today);
  if(state.students.length&&att.length<state.students.length)alerts.push({kind:'attendance',level:'warning',title:'今日考勤尚未完成',detail:`已登记 ${att.length}/${state.students.length} 人`,page:'attendance'});
  const late=att.filter(a=>a.status==='late'),leave=att.filter(a=>a.status==='leave'),absent=att.filter(a=>a.status==='absent');
  if(late.length)alerts.push({kind:'late',level:'info',title:`今日迟到 ${late.length} 人`,detail:late.map(a=>studentName(a.student_id)).join('、'),page:'attendance',filter:'late'});
  if(leave.length)alerts.push({kind:'leave',level:'info',title:`今日请假 ${leave.length} 人`,detail:leave.map(a=>studentName(a.student_id)).join('、'),page:'attendance',filter:'leave'});
  if(absent.length)alerts.push({kind:'absent',level:'warning',title:`今日缺勤 ${absent.length} 人`,detail:absent.map(a=>studentName(a.student_id)).join('、'),page:'attendance',filter:'absent'});
  state.students.forEach(st=>{const l=trailingStatusCount(st.id,'late'),a=trailingStatusCount(st.id,'absent');if(l>=3)alerts.push({kind:'late-streak',level:'warning',title:`${st.name} 连续迟到 ${l} 次`,detail:'建议结合实际情况关注近期到校状态',page:'attendance',studentId:st.id});if(a>=2)alerts.push({kind:'absent-streak',level:'warning',title:`${st.name} 连续缺勤 ${a} 次`,detail:'建议核实并完善相关记录',page:'attendance',studentId:st.id})});
  const pending=state.tasks.filter(t=>t.status!=='done');
  const overdue=pending.filter(t=>t.due_date&&t.due_date<today),due=pending.filter(t=>t.due_date===today);
  if(overdue.length)alerts.push({kind:'task-overdue',level:'warning',title:`${overdue.length} 项待办已逾期`,detail:overdue.slice(0,3).map(x=>x.title).join('；'),page:'dashboard'});
  if(due.length)alerts.push({kind:'task-due',level:'info',title:`${due.length} 项待办今天到期`,detail:due.slice(0,3).map(x=>x.title).join('；'),page:'dashboard'});
  const contacts=getParentContactAlerts();if(contacts.length)alerts.push({kind:'parents',level:'info',title:`${contacts.length} 名学生家长建议关注沟通间隔`,detail:`最长已 ${contacts[0].days} 天未记录沟通`,page:'parents'});
  const next7=addDays(today,7);const upcomingExams=state.exams.filter(e=>e.exam_date>=today&&e.exam_date<=next7);if(upcomingExams.length)alerts.push({kind:'exam',level:'info',title:`未来 7 天有 ${upcomingExams.length} 场考试`,detail:upcomingExams.map(e=>`${formatDate(e.exam_date)} ${e.name}`).join('；'),page:'scores'});
  const upcomingEvents=state.calendar_events.filter(e=>e.event_date>=today&&e.event_date<=next7);if(upcomingEvents.length)alerts.push({kind:'event',level:'info',title:`未来 7 天有 ${upcomingEvents.length} 项班级日程`,detail:upcomingEvents.slice(0,3).map(e=>`${formatDate(e.event_date)} ${e.title}`).join('；'),page:'calendar'});
  getScoreChangeAlerts(4).forEach(x=>alerts.push({kind:'score',level:x.type==='fluctuation'?'warning':'success',title:x.text,detail:x.type==='progress'?'近期成绩有明显进步':'近期成绩变化较明显，建议结合实际情况关注',page:'scores',studentId:x.student.id}));
  return alerts;
}

async function safeCloudSelect(table, query){try{return await cloud.select(table,query)}catch(e){console.warn(`[v2.2] optional table ${table}:`,e.message);return[]}}
async function safeCloudUpsert(table, rows, conflict='id'){if(!rows||(Array.isArray(rows)&&!rows.length))return;try{return await cloud.upsert(table,rows,conflict)}catch(e){console.warn(`[v2.2] optional save ${table}:`,e.message);throw e}}

syncFromCloud = async function syncFromCloudV22(silent=false){
  if(mode!=='cloud'||!cloud?.accessToken)return;
  if(!silent)setSyncStatus('','同步中…');
  try{
    const classId=config.CLASS_CODE;
    const core=await Promise.all([
      cloud.select(TABLES.classes,`id=eq.${classId}&limit=1`),
      cloud.select(TABLES.students,`class_id=eq.${classId}&order=student_no.asc`),
      cloud.select(TABLES.attendance,`class_id=eq.${classId}&order=day.desc&limit=5000`),
      cloud.select(TABLES.tasks,`class_id=eq.${classId}&order=created_at.desc`),
      cloud.select(TABLES.activity_logs,`class_id=eq.${classId}&order=created_at.desc&limit=500`),
      cloud.select(TABLES.committee,`class_id=eq.${classId}`),
      cloud.select(TABLES.parents,`class_id=eq.${classId}`),
      cloud.select(TABLES.timetable,`class_id=eq.${classId}`),
      cloud.select(TABLES.duty,`class_id=eq.${classId}`),
      cloud.select(TABLES.work_records,`class_id=eq.${classId}&order=record_date.desc&limit=5000`),
      cloud.select(TABLES.seating,`class_id=eq.${classId}&order=seat_no.asc`)
    ]);
    const [classes,students,attendance,tasks,logs,committee,parents,timetable,duty,records,seating]=core;
    if(!classes.length){const row={id:classId,name:config.CLASS_NAME,teacher:config.TEACHER_NAME,stage:config.SCHOOL_STAGE,owner_id:cloud.user?.id,updated_at:new Date().toISOString()};await cloud.upsert(TABLES.classes,row,'id');state.classInfo=row}else state.classInfo=classes[0];
    Object.assign(state,{students,attendance,tasks,activity_logs:logs,committee:committee.length?committee:state.committee,parents,timetable,duty:duty.length?duty:state.duty,work_records:records,seating});
    const [exams,subjects,scores,draws,events,dutyHistory,settingsRows]=await Promise.all([
      safeCloudSelect(TABLES.exams,`class_id=eq.${classId}&order=exam_date.asc`),safeCloudSelect(TABLES.subjects,`class_id=eq.${classId}&order=sort_order.asc`),safeCloudSelect(TABLES.scores,`class_id=eq.${classId}`),safeCloudSelect(TABLES.draw_records,`class_id=eq.${classId}&order=drawn_at.desc&limit=5000`),safeCloudSelect(TABLES.calendar_events,`class_id=eq.${classId}&order=event_date.asc`),safeCloudSelect(TABLES.duty_history,`class_id=eq.${classId}&order=week_start.desc`),safeCloudSelect(TABLES.settings,`class_id=eq.${classId}&limit=1`)
    ]);
    Object.assign(state,{exams,subjects,scores,draw_records:draws,calendar_events:events,duty_history:dutyHistory});
    state.settings=settingsRows[0]||v22EmptyState().settings;
    const dutyChanged=normalizeDutyState();
    lastSyncAt=new Date().toISOString();saveLocalCache();renderAll();setSyncStatus('cloud','云端已同步');
    if(dutyChanged&&state.duty.length){try{await cloud.upsert(TABLES.duty,state.duty,'class_id,weekday');saveLocalCache()}catch(e){console.warn('值日 student_id 自动迁移暂未写回云端',e)}}
    if(!silent)toast('已获取云端最新数据');
  }catch(e){console.error(e);setSyncStatus('error','同步失败');if(!silent)toast(`同步失败：${e.message}`,'error')}
};

pushAllToCloud = async function pushAllToCloudV22(){
  if(mode!=='cloud'||!cloud?.accessToken)return;
  await cloud.upsert(TABLES.classes,state.classInfo,'id');
  const jobs=[
    ['students',state.students,'id'],['attendance',state.attendance,'student_id,day'],['tasks',state.tasks,'id'],['activity_logs',state.activity_logs,'id'],['committee',state.committee,'class_id,role'],['parents',state.parents,'student_id'],['timetable',state.timetable,'class_id,weekday,period'],['duty',state.duty,'class_id,weekday'],['work_records',state.work_records,'id'],['seating',state.seating,'class_id,seat_no'],
    ['exams',state.exams,'id'],['subjects',state.subjects,'id'],['scores',state.scores,'exam_id,student_id,subject_id'],['draw_records',state.draw_records,'id'],['calendar_events',state.calendar_events,'id'],['duty_history',state.duty_history,'class_id,week_start']
  ];
  for(const [key,rows,conflict] of jobs)if(rows?.length)await cloud.upsert(TABLES[key],rows,conflict);
  if(state.settings)await cloud.upsert(TABLES.settings,state.settings,'class_id');
  lastSyncAt=new Date().toISOString();saveLocalCache();setSyncStatus('cloud','云端已同步');
};

async function deleteClassRows(table){
  const path=`/rest/v1/${table}?class_id=eq.${encodeURIComponent(config.CLASS_CODE)}`;
  return cloud.request(path,{method:'DELETE',headers:{Prefer:'return=minimal'}});
}
async function overwriteCloudFromState(){
  const deleteOrder=['scores','draw_records','attendance','parents','committee','work_records','seating','duty_history','duty','timetable','tasks','activity_logs','calendar_events','subjects','exams','settings','students'];
  for(const key of deleteOrder){try{await deleteClassRows(TABLES[key])}catch(e){if(['scores','draw_records','duty_history','calendar_events','subjects','exams','settings'].includes(key))console.warn(`skip optional delete ${key}`,e.message);else throw e}}
  await pushAllToCloud();
}

function normalizedBackupData(data){
  const out=v22HydrateState(data||{});
  normalizeBackupClass(out);
  return out;
}
function normalizeBackupClass(out){
  out.classInfo={...out.classInfo,id:config.CLASS_CODE};
  const arrays=['students','attendance','tasks','activity_logs','committee','parents','timetable','duty','work_records','seating','exams','subjects','scores','draw_records','calendar_events','duty_history'];
  arrays.forEach(k=>out[k]=(out[k]||[]).map(r=>({...r,class_id:config.CLASS_CODE})));
  if(out.settings)out.settings={...out.settings,class_id:config.CLASS_CODE};
}

downloadBackup = function downloadBackupV22(){const backup={version:V22.version,exported_at:new Date().toISOString(),class_code:config.CLASS_CODE,data:state};downloadText(`${activeClassName?.()||config.CLASS_NAME||'班级'}数据备份-v${V22.version}-${todayISO()}.json`,JSON.stringify(backup,null,2),'application/json;charset=utf-8');toast(`v${V22.version} 完整备份已下载`)};
restoreBackup = async function restoreBackupV22(text){
  try{
    const parsed=JSON.parse(text),data=parsed.data||parsed;if(!Array.isArray(data.students))throw new Error('不是有效的工作台备份文件');
    const incoming=normalizedBackupData(data);const sourceVersion=String(parsed.version||'2.1');
    const choice=prompt(`检测到 v${sourceVersion} 备份。\n输入 1：合并恢复（仅新增/更新）\n输入 2：覆盖恢复（当前班级完全按备份恢复）\n其他：取消`,'1');if(choice!=='1'&&choice!=='2')return;
    if(choice==='2'&&!confirm('覆盖恢复会删除当前班级中备份里不存在的云端记录。不会影响其他账号/班级。确认继续？'))return;
    if(choice==='2'&&!confirm('请再次确认：将执行“当前班级覆盖恢复”。建议先下载当前备份。继续？'))return;
    if(choice==='1')state=mergeState(state,incoming);else state=incoming;
    normalizeDutyState();
    if(mode==='cloud'){setSyncStatus('','恢复中…');if(choice==='2')await overwriteCloudFromState();else await pushAllToCloud()}
    saveLocalCache();renderAll();toast(choice==='2'?'覆盖恢复完成':'合并恢复完成');
  }catch(e){toast(`恢复失败：${e.message}`,'error')}
};
function mergeRows(oldRows,newRows,keyFn){const map=new Map((oldRows||[]).map(x=>[keyFn(x),x]));(newRows||[]).forEach(x=>map.set(keyFn(x),{...(map.get(keyFn(x))||{}),...x}));return[...map.values()]}
function mergeState(oldState,newState){
  const out=v22HydrateState(oldState);out.classInfo={...out.classInfo,...newState.classInfo};
  const specs={students:r=>r.id,attendance:r=>`${r.student_id}|${r.day}`,tasks:r=>r.id,activity_logs:r=>r.id,committee:r=>`${r.class_id}|${r.role}`,parents:r=>r.student_id,timetable:r=>`${r.weekday}|${r.period}`,duty:r=>r.weekday,work_records:r=>r.id,seating:r=>r.seat_no,exams:r=>r.id,subjects:r=>r.id,scores:r=>`${r.exam_id}|${r.student_id}|${r.subject_id}`,draw_records:r=>r.id,calendar_events:r=>r.id,duty_history:r=>r.week_start};
  Object.entries(specs).forEach(([k,fn])=>out[k]=mergeRows(out[k],newState[k],fn));out.settings={...out.settings,...newState.settings,settings:{...(out.settings?.settings||{}),...(newState.settings?.settings||{})}};return out;
}

localPreview = function localPreviewV22(){mode='demo';V22.drawRound.clear();V22.drawTempExcluded.clear();state=makeDemoState();$('loginScreen').classList.add('hidden');setSyncStatus('','独立 Demo');renderAll();toast('已进入独立 Demo：不会读取正式账号缓存')};
logout = async function logoutV22(){try{localStorage.removeItem(V22.legacyStateKey);if(mode==='cloud'&&cloud){clearCurrentCloudCache();await cloud.signOut()}}finally{state=v22EmptyState();location.reload()}};

const v21RenderDuty=renderDuty;
renderDuty=function renderDutyV22(){const map=new Map(state.students.map(s=>[s.id,s.name]));const dayIndex=new Date().getDay();const todayMap=new Map(state.attendance.filter(a=>a.day===todayISO()).map(a=>[a.student_id,a.status]));const rows=weekdays.map((day,i)=>state.duty.find(x=>Number(x.weekday)===i+1)||{weekday:i+1,classroom:[],public_area:[],leader_id:null});$('dutyGrid').innerHTML=rows.map((d,i)=>{const absent=[...(d.classroom||[]),...(d.public_area||[])].filter(id=>['leave','absent'].includes(todayMap.get(id)));return `<div class="duty-card ${dayIndex===i+1?'today':''}"><div class="duty-day"><strong>${weekdays[i]}</strong><span>${dayIndex===i+1?'今天':'待执行'}</span></div><div class="duty-task"><label>教室清洁</label><div class="duty-people">${chips(d.classroom)}</div></div><div class="duty-task"><label>公共区域</label><div class="duty-people">${chips(d.public_area)}</div></div><div class="duty-task"><label>值日组长</label><div class="duty-people"><span class="student-real">${escapeHtml(map.get(d.leader_id)||'待安排')}</span></div></div>${dayIndex===i+1&&absent.length?`<button class="secondary-btn duty-substitute-btn" data-duty-substitute="${d.weekday}">缺勤临时替换 · ${absent.length}人</button>`:''}</div>`}).join('')};
chips=function chipsV22(arr){return Array.isArray(arr)&&arr.length?arr.map(x=>`<span class="student-real">${escapeHtml(studentName(x))}</span>`).join(''):'<span>待安排</span>'};

const v21RenderAll=renderAll;
renderAll=function renderAllV22(){v21RenderAll();window.renderV22Features?.()};

setPage=function setPageV22(page){
  if(!$(`${page}-page`))page='dashboard';V22.lastPage=page;
  document.querySelectorAll('.nav-item').forEach(n=>n.classList.toggle('active',n.dataset.page===page));document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));$(`${page}-page`).classList.add('active');
  const meta={dashboard:['班级管理中心','工作台'],attendance:['考勤数据中心','考勤管理'],draw:['课堂辅助工具','课堂抽选'],seating:['教室空间管理','座次表'],duty:['班级日常协作','值日表'],scores:['学习数据中心','成绩管理'],roster:['学生信息管理','学生成长档案'],worklog:['班主任事务沉淀','工作日志'],calendar:['班级事务协同','班级日历'],reports:['数据汇总中心','周报 / 月报'],committee:['班级组织管理','班委名单'],parents:['家校协同中心','家长联系方式'],timetable:['教学安排','课程表']};
  $('pageEyebrow').textContent=meta[page][0];$('pageTitle').textContent=meta[page][1];$('appShell').classList.remove('mobile-open');window.scrollTo({top:0,behavior:globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});window.renderV22Features?.();
};

openNotifications=function openNotificationsV22(){const alerts=getTodayAlerts();const duty=currentDutyInfo();showModal({title:'通知与提醒',large:true,body:`${alerts.length?`<div class="record-list">${alerts.map((a,i)=>`<button class="record-item notice-item" data-alert-index="${i}" style="width:100%;text-align:left"><i class="record-bullet"></i><div><strong>${escapeHtml(a.title)}</strong><p>${escapeHtml(a.detail||'')}</p></div><time>${a.level==='warning'?'需关注':'提醒'}</time></button>`).join('')}</div>`:'<div class="empty-state">当前没有需要处理的事项</div>'}${duty?`<div class="notice-info"><strong>今日值日</strong><span>${[...(duty.classroom||[]),...(duty.public_area||[])].map(studentName).join('、')||'待安排'}</span></div>`:''}`,footer:'<button class="primary-btn" id="noticeClose">知道了</button>',onReady:()=>{$('noticeClose').onclick=closeModal;document.querySelectorAll('[data-alert-index]').forEach(btn=>btn.onclick=()=>{const a=alerts[Number(btn.dataset.alertIndex)];closeModal();setPage(a.page||'dashboard');if(a.filter&&$('attendanceStatusFilter')){$('attendanceStatusFilter').value=a.filter;window.renderAttendance?.()}})}})};
updateNotificationDot=function updateNotificationDotV22(){const n=getTodayAlerts().length;const dot=$('notificationDot');dot.classList.toggle('hidden',n===0);dot.textContent=n>99?'99+':String(n);$('notificationBtn').setAttribute('aria-label',n?`${n} 条需要处理的提醒`:'无待处理提醒')};

openGlobalSearch=function openGlobalSearchV22(){showModal({title:'全局搜索',large:true,body:`<div class="form-field"><label>搜索学生、家长、工作记录、考试、活动或待办</label><input id="globalSearchInput" placeholder="输入关键词" autofocus></div><div id="globalSearchResults" style="margin-top:12px"></div>`,onReady:()=>{const input=$('globalSearchInput'),results=$('globalSearchResults');const run=()=>{const q=input.value.trim().toLowerCase();if(!q){results.innerHTML='';return}const items=[];state.students.filter(s=>`${s.name} ${s.student_no}`.toLowerCase().includes(q)).slice(0,8).forEach(s=>items.push({type:'学生',title:s.name,detail:s.student_no||'',action:'student',id:s.id}));state.parents.filter(p=>`${p.parent_name} ${p.phone} ${p.wechat} ${studentName(p.student_id)}`.toLowerCase().includes(q)).slice(0,8).forEach(p=>items.push({type:'家长',title:`${studentName(p.student_id)} · ${p.parent_name||'家长'}`,detail:p.phone||'',action:'page',page:'parents'}));state.work_records.filter(r=>`${r.title||''} ${r.content||''} ${studentName(r.student_id)}`.toLowerCase().includes(q)).slice(0,8).forEach(r=>items.push({type:'工作记录',title:r.title||workTypeLabel(r.type),detail:`${r.record_date||''} ${studentName(r.student_id)}`,action:'page',page:'worklog'}));state.exams.filter(e=>`${e.name} ${e.exam_type||''}`.toLowerCase().includes(q)).forEach(e=>items.push({type:'考试',title:e.name,detail:e.exam_date||'',action:'page',page:'scores'}));state.calendar_events.filter(e=>`${e.title} ${e.description||''}`.toLowerCase().includes(q)).forEach(e=>items.push({type:'日历',title:e.title,detail:e.event_date||'',action:'page',page:'calendar'}));state.tasks.filter(t=>`${t.title}`.toLowerCase().includes(q)).forEach(t=>items.push({type:'待办',title:t.title,detail:t.due_date||'',action:'page',page:'dashboard'}));results.innerHTML=items.length?`<div class="record-list">${items.slice(0,30).map((it,i)=>`<button class="record-item" data-search-result="${i}" style="width:100%;text-align:left"><i class="record-bullet"></i><div><strong>${escapeHtml(it.type)} · ${escapeHtml(it.title)}</strong><p>${escapeHtml(it.detail)}</p></div></button>`).join('')}</div>`:'<div class="empty-state">没有找到匹配内容</div>';results.querySelectorAll('[data-search-result]').forEach(btn=>btn.onclick=()=>{const it=items[Number(btn.dataset.searchResult)];closeModal();if(it.action==='student')openStudentView(it.id);else setPage(it.page)})};input.addEventListener('input',run)}})};

openDataCenter=function openDataCenterV22(){
  const cloudStatus=mode==='cloud'&&cloudConfigured()?'已连接 Supabase':mode==='demo'?'独立 Demo':'安全待登录';
  const user=cloud?.user?.email||'未登录',legacy=localStorage.getItem(V22.legacyStateKey);
  showModal({title:'数据管理中心',large:true,body:`
    <div class="data-status"><div class="status-card"><span>数据模式</span><strong>${cloudStatus}</strong></div><div class="status-card"><span>当前账号</span><strong>${escapeHtml(user)}</strong></div><div class="status-card"><span>最近同步</span><strong>${lastSyncAt?formatDateTime(lastSyncAt):'尚未同步'}</strong></div></div>
    <div class="action-grid">
      <button class="action-box" id="backupBtn"><strong>💾 完整备份</strong><span>下载当前班级全部数据 JSON。</span></button>
      <button class="action-box" id="restoreBtn"><strong>↩ 恢复备份</strong><span>支持 v2.1 / v2.2 / v2.3，并可选合并或覆盖。</span></button>
      <button class="action-box" id="dataImportStudents"><strong>📥 导入学生</strong><span>真实名单仅进入当前私有数据环境。</span></button>
      <button class="action-box" id="dataExportRoster"><strong>📤 导出花名册</strong><span>导出当前花名册 CSV。</span></button>
      <button class="action-box" id="privacyBtn"><strong>◉ 隐私模式</strong><span>开启后 Hover 不会解除遮挡。</span></button>
      <button class="action-box" id="syncNowBtn"><strong>↻ 立即同步</strong><span>${mode==='cloud'?'从 Supabase 获取最新数据。':'需登录正式账号后同步。'}</span></button>
      ${legacy?'<button class="action-box danger-soft" id="legacyCacheBtn"><strong>⚠ 发现 v2.1 旧本机缓存</strong><span>当前版本不会读取它。可先下载再清除。</span></button>':''}
    </div>
    <div class="security-note"><strong>缓存隔离</strong><p>Demo 数据与正式账号缓存完全分离；正式缓存按用户 ID + 班级 ID 保存。退出账号默认清除当前账号本机敏感缓存以及旧 v2.1 缓存。</p></div>
    <div style="margin-top:18px;border-top:1px solid var(--line);padding-top:16px">
      <h3 style="font-size:14px;margin:0 0 10px">Supabase 连接</h3>
      <div class="form-grid"><div class="form-field full"><label>Project URL</label><input id="cfgUrl" value="${escapeHtml(config.SUPABASE_URL)}" placeholder="https://xxxx.supabase.co"></div><div class="form-field full"><label>Publishable key</label><input id="cfgKey" value="${escapeHtml(config.SUPABASE_PUBLISHABLE_KEY)}" placeholder="sb_publishable_..."></div></div>
      <p class="helper">只允许使用 Publishable key。禁止 Secret key / service_role key 进入网页、浏览器缓存或 GitHub 仓库。</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="secondary-btn" id="testCfgBtn">测试并保存到本机</button><button class="secondary-btn" id="downloadCfgBtn">下载 config.js</button></div>
    </div>`,footer:'<button class="primary-btn" id="dataClose">完成</button>',onReady:()=>{
      $('dataClose').onclick=closeModal;$('backupBtn').onclick=downloadBackup;$('restoreBtn').onclick=()=>pickFile('restore');$('dataImportStudents').onclick=()=>pickFile('students');$('dataExportRoster').onclick=exportRosterCSV;$('privacyBtn').onclick=togglePrivacy;$('syncNowBtn').onclick=syncNow;
      if($('legacyCacheBtn'))$('legacyCacheBtn').onclick=()=>{const raw=localStorage.getItem(V22.legacyStateKey);if(raw)downloadText(`v2.1-本机旧缓存-${todayISO()}.json`,raw,'application/json;charset=utf-8');if(confirm('旧缓存已触发下载。确认从本机删除 v2.1 旧缓存？')){localStorage.removeItem(V22.legacyStateKey);toast('v2.1 旧缓存已从本机清除');closeModal()}};
      $('testCfgBtn').onclick=async()=>{const url=$('cfgUrl').value.trim().replace(/\/$/,''),key=$('cfgKey').value.trim();if(!/^https:\/\/.+\.supabase\.co$/.test(url)||!/^sb_publishable_/.test(key))return toast('Project URL 或 Publishable key 格式不正确','error');try{const test=new SupabaseRest(url,key);await test.test();localStorage.setItem(CONFIG_KEY,JSON.stringify({url,key}));toast('连接参数已保存，请刷新页面后登录');setTimeout(()=>location.reload(),700)}catch(e){toast(`连接失败：${e.message}`,'error')}};
      $('downloadCfgBtn').onclick=()=>downloadText('config.js',`window.APP_CONFIG = ${JSON.stringify({...baseConfig,SUPABASE_URL:$('cfgUrl').value.trim(),SUPABASE_PUBLISHABLE_KEY:$('cfgKey').value.trim(),PARENT_CONTACT_DAYS:Number(baseConfig.PARENT_CONTACT_DAYS||30)},null,2)};`,'application/javascript;charset=utf-8');
    }});
};

function workTypeLabel(type){return({discipline:'课堂纪律',homework:'作业',patrol:'巡查',meeting:'主题班会',communication:'家校沟通',growth:'成长记录',activity:'班级活动'}[type]||'工作记录')}
