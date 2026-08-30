/* 班主任工作台 v2.3 - multi-user / multi-class platform layer */
const V23 = {
  version: '2.3',
  profile: null,
  classes: [],
  memberships: [],
  activeClassId: null,
  activeMembership: null,
  pendingTransfers: [],
  booted: false,
  dashboardDrawCount: 1,
  importJobs: [],
  classStudentCounts: new Map(),
  authHashHandled: false
};

V22.version = V23.version;
V22.cloudCachePrefix = 'homeroom.workbench.cloudCache.v2.3';
Object.assign(TABLES, {
  profiles: 'profiles',
  class_members: 'class_members',
  class_transfers: 'class_transfers',
  teacher_history: 'class_teacher_history',
  import_jobs: 'import_jobs',
  seating_plans: 'seating_plans'
});

// Auth remains entirely in Supabase Auth. No application table stores passwords.
SupabaseRest.prototype.signUp = async function(email, password, displayName='') {
  const res = await fetch(`${this.url}/auth/v1/signup`, {
    method: 'POST', headers: this.authHeaders(false),
    body: JSON.stringify({ email, password, data: { display_name: displayName } })
  });
  const data = await res.json().catch(()=>({}));
  if (!res.ok) throw new Error(data.msg || data.error_description || data.message || '注册失败');
  if (data.access_token) this.saveSession({ ...data, expires_at_ms: Date.now() + ((data.expires_in || 3600) * 1000) });
  return data;
};
SupabaseRest.prototype.sendPasswordReset = async function(email) {
  const redirect = `${location.origin}${location.pathname}`;
  const res = await fetch(`${this.url}/auth/v1/recover?redirect_to=${encodeURIComponent(redirect)}`, {
    method: 'POST', headers: this.authHeaders(false), body: JSON.stringify({ email })
  });
  const data = await res.json().catch(()=>({}));
  if (!res.ok) throw new Error(data.msg || data.error_description || data.message || '发送失败');
  return data;
};
SupabaseRest.prototype.updatePassword = async function(password) {
  return this.request('/auth/v1/user', { method: 'PUT', body: JSON.stringify({ password }) }, true);
};
SupabaseRest.prototype.rpc = async function(name, args={}) {
  return this.request(`/rest/v1/rpc/${name}`, {
    method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(args)
  }, true);
};
SupabaseRest.prototype.getUser = async function(){const user=await this.request('/auth/v1/user',{method:'GET'},true);if(user){this.session={...(this.session||{}),user};localStorage.setItem(SESSION_KEY,JSON.stringify(this.session))}return user};

function v23EmptyState() {
  const s = v22EmptyState();
  s.import_jobs = [];
  s.seating_plans = [];
  s.classInfo = {
    ...s.classInfo,
    id: config.CLASS_CODE || '',
    name: config.CLASS_NAME || '未选择班级',
    short_name: '', school_name: '', grade: '', admission_year: null,
    semester: '', notes: '', teacher: '', stage: '', current_teacher_id: null,
    updated_at: new Date().toISOString()
  };
  return s;
}

function activeClassName(){ return state?.classInfo?.name || config.CLASS_NAME || '当前班级'; }
function activeTeacherName(){ return V23.profile?.display_name || state?.classInfo?.teacher || '班主任'; }
function profileInitial(){ const n=activeTeacherName().trim(); return n ? [...n][0] : '师'; }
function currentClassId(){ return V23.activeClassId || config.CLASS_CODE; }
function rowWithCurrentClass(row){ return { ...row, class_id: currentClassId() }; }

async function ensureProfile() {
  if (!cloud?.user?.id) return null;
  const uid = cloud.user.id;
  let rows = [];
  try { rows = await cloud.select(TABLES.profiles, `id=eq.${uid}&limit=1`); } catch (e) { throw new Error(`个人资料表尚未升级：${e.message}`); }
  if (rows[0]) { V23.profile = rows[0]; return rows[0]; }
  const metaName = cloud.user.user_metadata?.display_name || cloud.user.user_metadata?.name || '';
  const display_name = metaName || String(cloud.user.email || '').split('@')[0] || '班主任';
  const row = { id: uid, display_name, avatar_url: '', contact: '', created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
  const saved = await cloud.upsert(TABLES.profiles, row, 'id');
  V23.profile = saved?.[0] || row;
  return V23.profile;
}

async function loadPlatformContext() {
  if (!cloud?.user?.id) return;
  await ensureProfile();
  let classes = [], memberships = [], pending = [];
  try {
    [classes, memberships, pending] = await Promise.all([
      cloud.select(TABLES.classes, 'order=updated_at.desc'),
      cloud.select(TABLES.class_members, `user_id=eq.${cloud.user.id}&status=eq.active&order=joined_at.asc`),
      cloud.select(TABLES.class_transfers, `to_user_id=eq.${cloud.user.id}&status=eq.pending&order=created_at.desc`)
    ]);
  } catch (e) {
    // Graceful compatibility if SQL 03 has not been applied yet.
    try {
      classes = await cloud.select(TABLES.classes, `owner_id=eq.${cloud.user.id}&order=updated_at.desc`);
      memberships = classes.map(c=>({ id:`legacy-${c.id}`, class_id:c.id, user_id:cloud.user.id, role:'owner', status:'active', joined_at:c.updated_at }));
      pending = [];
    } catch { throw e; }
  }
  V23.classes = classes || [];
  V23.memberships = memberships || [];
  V23.pendingTransfers = pending || [];
  V23.classStudentCounts = new Map();
  try {
    const studentRefs = await cloud.request('/rest/v1/students?select=class_id',{method:'GET'},true);
    (studentRefs||[]).forEach(r=>V23.classStudentCounts.set(r.class_id,(V23.classStudentCounts.get(r.class_id)||0)+1));
  } catch (e) { console.warn('班级人数统计暂不可用', e.message); }
}

function platformClassCardsHtml() {
  return V23.classes.map(c=>{
    const m=V23.memberships.find(x=>x.class_id===c.id);
    if(!m)return '';
    const role=({owner:'班级负责人',homeroom_teacher:'班主任',assistant:'协同教师',viewer:'查看成员'}[m.role]||m.role);
    return `<button class="class-choice-card" data-class-choice="${escapeHtml(c.id)}"><span>${escapeHtml(c.school_name||'')}</span><strong>${escapeHtml(c.name||'未命名班级')}</strong><small>${escapeHtml(c.grade||'年级待设置')} · ${V23.classStudentCounts.get(c.id)??0} 人 · ${escapeHtml(c.semester||'学期待设置')} · ${role}</small></button>`;
  }).filter(Boolean).join('');
}

function hidePlatformGate(){ const root=$('platformGate'); if(root)root.innerHTML=''; }
function showPlatformGate(modeName='classes') {
  const root=$('platformGate'); if(!root)return;
  const pending=V23.pendingTransfers||[];
  root.innerHTML=`<div class="platform-gate-screen"><div class="platform-gate-card">
    <div class="platform-gate-brand"><div class="login-logo">班</div><div><strong>班主任工作台</strong><span>${escapeHtml(V23.profile?.display_name||cloud?.user?.email||'')}</span></div></div>
    ${modeName==='create'?`<div class="gate-title"><h2>创建第一个班级</h2><p>班级名称与学校信息以后都可以修改。新账号不会自动获得任何历史项目班级数据。</p></div>
      <div class="form-grid">
        <div class="form-field full"><label>学校名称</label><input id="newClassSchool" placeholder="例如：长沙市示例学校"></div>
        <div class="form-field"><label>班级名称 *</label><input id="newClassName" placeholder="例如：高一3班"></div>
        <div class="form-field"><label>班级简称</label><input id="newClassShort" placeholder="例如：高一3"></div>
        <div class="form-field"><label>年级</label><input id="newClassGrade" placeholder="例如：高一"></div>
        <div class="form-field"><label>入学年份</label><input id="newClassYear" type="number" min="2000" max="2100" value="${new Date().getFullYear()}"></div>
        <div class="form-field full"><label>学期</label><input id="newClassSemester" placeholder="例如：2026-2027学年第一学期"></div>
      </div>
      <div class="gate-actions"><button class="secondary-btn" id="createClassCancel">返回</button><button class="primary-btn" id="createClassSubmit">创建并进入</button></div>`:
      `<div class="gate-title"><h2>${V23.classes.length?'我的班级':'欢迎使用班主任工作台'}</h2><p>${V23.classes.length?'选择一个班级继续；每个班级的数据通过 class_id 与 RLS 独立隔离。':'先创建你的第一个班级，或接受其他班主任发来的交接。'}</p></div>
       ${pending.length?`<div class="transfer-inbox"><h3>待接受交接</h3>${pending.map(t=>`<div class="transfer-inbox-row"><div><strong>${escapeHtml(t.class_name_snapshot||'班级交接')}</strong><span>来自 ${escapeHtml(t.from_display_name||'原班主任')} · ${formatDateTime(t.created_at)}</span></div><button class="primary-btn" data-accept-transfer="${t.id}">接受交接</button><button class="secondary-btn" data-reject-transfer="${t.id}">拒绝</button></div>`).join('')}</div>`:''}
       <div class="class-choice-grid">${platformClassCardsHtml()||'<div class="empty-state">当前账号还没有可访问班级</div>'}</div>
       <div class="gate-actions"><button class="secondary-btn" id="gateLogout">退出登录</button><button class="primary-btn" id="gateCreateClass">+ 创建班级</button></div>`}
  </div></div>`;
  if(modeName==='create'){
    $('createClassCancel').onclick=()=>showPlatformGate('classes');
    $('createClassSubmit').onclick=createClassFromGate;
  } else {
    root.querySelectorAll('[data-class-choice]').forEach(b=>b.onclick=()=>activateClassById(b.dataset.classChoice));
    root.querySelectorAll('[data-accept-transfer]').forEach(b=>b.onclick=()=>acceptClassTransfer(b.dataset.acceptTransfer));
    root.querySelectorAll('[data-reject-transfer]').forEach(b=>b.onclick=()=>rejectClassTransfer(b.dataset.rejectTransfer));
    $('gateCreateClass').onclick=()=>showPlatformGate('create'); $('gateLogout').onclick=logout;
  }
}

async function createClassFromGate() {
  const name=$('newClassName').value.trim(); if(!name)return toast('请填写班级名称','error');
  const now=new Date().toISOString(), id=uuid();
  const row={ id, name, short_name:$('newClassShort').value.trim(), school_name:$('newClassSchool').value.trim(), grade:$('newClassGrade').value.trim(), admission_year:Number($('newClassYear').value)||null, semester:$('newClassSemester').value.trim(), notes:'', teacher:activeTeacherName(), stage:$('newClassGrade').value.trim(), owner_id:cloud.user.id, current_teacher_id:cloud.user.id, updated_at:now };
  try{
    setSyncStatus('','正在创建班级…');
    await cloud.upsert(TABLES.classes,row,'id');
    await cloud.upsert(TABLES.class_members,{id:uuid(),class_id:id,user_id:cloud.user.id,role:'owner',status:'active',joined_at:now,left_at:null,updated_at:now},'class_id,user_id');
    try{await cloud.upsert(TABLES.teacher_history,{id:uuid(),class_id:id,user_id:cloud.user.id,display_name_snapshot:activeTeacherName(),role:'owner',started_at:now,ended_at:null,created_at:now},'id')}catch(e){console.warn(e)}
    await loadPlatformContext(); await activateClassById(id); toast('班级已创建');
  }catch(e){setSyncStatus('error','创建失败');toast(`创建班级失败：${e.message}`,'error')}
}

function applyClassConfig(c){
  V23.activeClassId=c.id; config.CLASS_CODE=c.id; config.CLASS_NAME=c.name||'班级'; config.TEACHER_NAME=activeTeacherName(); config.SCHOOL_STAGE=c.stage||c.grade||'';
  V23.activeMembership=V23.memberships.find(m=>m.class_id===c.id)||null;
}
async function activateClassById(id){
  const c=V23.classes.find(x=>x.id===id); if(!c)return toast('无法访问该班级','error');
  applyClassConfig(c); V22.drawRound.clear();V22.drawTempExcluded.clear();V22.drawSessionId=uuid();V22.drawLatestIds=[];
  const cached=readCloudCache(); state=cached||v23EmptyState(); state.classInfo={...state.classInfo,...c};
  hidePlatformGate(); $('loginScreen').classList.add('hidden'); mode='cloud'; renderAll();setSyncStatus('','正在同步班级数据…');
  await syncFromCloud(true); startAutoSync();
}

async function choosePostLoginDestination(){
  await loadPlatformContext();
  if(V23.classes.length===1 && V23.pendingTransfers.length===0) return activateClassById(V23.classes[0].id);
  showPlatformGate(V23.classes.length?'classes':'create');
}

async function requestClassTransfer(){
  if(mode!=='cloud'||!V23.activeClassId)return toast('请先进入班级','error');
  if(V23.activeMembership?.role!=='owner')return toast('仅班级负责人可以发起正式交接','error');
  showModal({title:'班级交接',body:`<div class="security-note"><strong>交接不会删除任何班级数据</strong><p>学生、成绩、考勤、座次、家长与历史记录继续保留。新班主任接受后，原负责人将结束访问权限。</p></div><div class="form-field" style="margin-top:14px"><label>接收人的注册邮箱</label><input id="transferEmail" type="email" placeholder="teacher@example.com"></div><p class="helper">接收人必须已经完成注册。系统不会向前端暴露其他用户邮箱列表。</p>`,footer:'<button class="secondary-btn" id="transferCancel">取消</button><button class="primary-btn" id="transferSubmit">发起交接</button>',onReady:()=>{$('transferCancel').onclick=closeModal;$('transferSubmit').onclick=async()=>{const email=$('transferEmail').value.trim();if(!email)return toast('请输入接收邮箱','error');if(!confirm(`确认将 ${activeClassName()} 的负责人权限交接给 ${email}？对方接受前不会发生权限变化。`))return;try{await cloud.rpc('request_class_transfer',{target_class:V23.activeClassId,target_email:email});closeModal();toast('交接申请已发出，等待新班主任接受')}catch(e){toast(`发起失败：${e.message}`,'error')}}}})
}
async function acceptClassTransfer(id){try{await cloud.rpc('accept_class_transfer',{transfer_id:id});clearCurrentCloudCache();await loadPlatformContext();toast('交接已接受，原班级历史数据保持不变');const t=V23.pendingTransfers.find(x=>x.id===id);if(t?.class_id&&V23.classes.some(c=>c.id===t.class_id))await activateClassById(t.class_id);else showPlatformGate('classes')}catch(e){toast(`接受失败：${e.message}`,'error')}}
async function rejectClassTransfer(id){if(!confirm('确认拒绝这次班级交接？'))return;try{await cloud.rpc('reject_class_transfer',{transfer_id:id});await loadPlatformContext();showPlatformGate('classes');toast('已拒绝交接')}catch(e){toast(`操作失败：${e.message}`,'error')}}

function openProfileSettings(){
  const p=V23.profile||{};showModal({title:'个人资料',body:`<div class="form-grid"><div class="form-field full"><label>姓名 / 昵称 *</label><input id="profileName" maxlength="40" value="${escapeHtml(p.display_name||'')}"></div><div class="form-field full"><label>头像 URL（可选）</label><input id="profileAvatar" value="${escapeHtml(p.avatar_url||'')}" placeholder="https://..."></div><div class="form-field full"><label>联系方式（可选）</label><input id="profileContact" value="${escapeHtml(p.contact||'')}" placeholder="工作手机号 / 办公联系方式"></div></div><p class="helper">修改姓名后，当前工作台欢迎语、报告署名以及你负责班级的当前班主任显示会同步更新。密码仍由 Supabase Auth 管理。</p>`,footer:'<button class="secondary-btn" id="profileCancel">取消</button><button class="primary-btn" id="profileSave">保存资料</button>',onReady:()=>{$('profileCancel').onclick=closeModal;$('profileSave').onclick=async()=>{const name=$('profileName').value.trim();if(!name)return toast('姓名不能为空','error');const now=new Date().toISOString(),row={...p,id:cloud.user.id,display_name:name,avatar_url:$('profileAvatar').value.trim(),contact:$('profileContact').value.trim(),created_at:p.created_at||now,updated_at:now};try{await cloud.upsert(TABLES.profiles,row,'id');V23.profile=row;config.TEACHER_NAME=name;if(state?.classInfo&&V23.activeMembership&&['owner','homeroom_teacher'].includes(V23.activeMembership.role)){state.classInfo.teacher=name;state.classInfo.updated_at=now;await cloud.upsert(TABLES.classes,state.classInfo,'id')}closeModal();renderAll();toast('个人资料已更新')}catch(e){toast(`保存失败：${e.message}`,'error')}}}})
}

function openClassSettings(){
  if(mode!=='cloud')return toast('Demo 不修改正式班级资料','error'); const c=state.classInfo||{};
  showModal({title:'班级设置',large:true,body:`<div class="form-grid"><div class="form-field full"><label>学校名称</label><input id="classSchool" value="${escapeHtml(c.school_name||'')}"></div><div class="form-field"><label>班级名称 *</label><input id="className" value="${escapeHtml(c.name||'')}"></div><div class="form-field"><label>班级简称</label><input id="classShort" value="${escapeHtml(c.short_name||'')}"></div><div class="form-field"><label>年级</label><input id="classGrade" value="${escapeHtml(c.grade||'')}"></div><div class="form-field"><label>入学年份</label><input id="classYear" type="number" value="${c.admission_year||''}"></div><div class="form-field full"><label>学期</label><input id="classSemester" value="${escapeHtml(c.semester||'')}"></div><div class="form-field full"><label>当前班主任姓名</label><input id="classTeacherName" value="${escapeHtml(activeTeacherName())}"></div><div class="form-field full"><label>班级备注</label><textarea id="classNotes">${escapeHtml(c.notes||'')}</textarea></div></div><p class="helper">班级 ID 不随名称变化。班级改名不会改变稳定的 class_id，也不会破坏学生、考勤或成绩关联。</p>`,footer:'<button class="secondary-btn" id="classSettingsCancel">取消</button><button class="primary-btn" id="classSettingsSave">保存设置</button>',onReady:()=>{$('classSettingsCancel').onclick=closeModal;$('classSettingsSave').onclick=async()=>{const name=$('className').value.trim(),teacher=$('classTeacherName').value.trim();if(!name)return toast('班级名称不能为空','error');try{const now=new Date().toISOString();const row={...c,id:currentClassId(),name,short_name:$('classShort').value.trim(),school_name:$('classSchool').value.trim(),grade:$('classGrade').value.trim(),stage:$('classGrade').value.trim(),admission_year:Number($('classYear').value)||null,semester:$('classSemester').value.trim(),notes:$('classNotes').value.trim(),teacher:teacher||activeTeacherName(),updated_at:now};await cloud.upsert(TABLES.classes,row,'id');if(teacher&&teacher!==V23.profile?.display_name){const pr={...V23.profile,display_name:teacher,updated_at:now};await cloud.upsert(TABLES.profiles,pr,'id');V23.profile=pr}state.classInfo=row;config.CLASS_NAME=row.name;config.TEACHER_NAME=activeTeacherName();V23.classes=V23.classes.map(x=>x.id===row.id?row:x);saveLocalCache();closeModal();renderAll();toast('班级设置已更新')}catch(e){toast(`保存失败：${e.message}`,'error')}}}})
}

function openClassSwitcher(){ if(mode!=='cloud')return toast('当前为独立 Demo','error'); loadPlatformContext().then(()=>showPlatformGate('classes')).catch(e=>toast(e.message,'error')); }

function renderPlatformChrome(){
  if(!$('brandClass'))return;
  $('brandClass').textContent=activeClassName(); $('teacherName').textContent=activeTeacherName();
  if($('teacherRoleClass'))$('teacherRoleClass').textContent=`${V23.activeMembership?.role==='owner'?'班级负责人':'班主任'} · ${activeClassName()}`;
  if($('teacherAvatar')){const el=$('teacherAvatar');el.textContent=profileInitial();const url=V23.profile?.avatar_url||'';el.style.backgroundImage=url?`url("${url.replace(/["\\]/g,'')}")`:'';el.classList.toggle('has-image',!!url)}
  if($('seatingTitle'))$('seatingTitle').textContent=`${activeClassName()}座次表`;
  document.title=`${activeClassName()} · 班主任工作台 v2.3`;
}

const v22RenderAllForPlatform = renderAll;
renderAll = function renderAllV23(){ v22RenderAllForPlatform(); renderPlatformChrome(); window.renderV23Import?.(); };

setPage = function setPageV23(page){
  if(!$(`${page}-page`))page='dashboard';V22.lastPage=page;
  document.querySelectorAll('.nav-item').forEach(n=>n.classList.toggle('active',n.dataset.page===page));document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));$(`${page}-page`).classList.add('active');
  const meta={dashboard:['班级管理中心','工作台'],attendance:['考勤数据中心','考勤管理'],draw:['课堂辅助工具','课堂点名'],seating:['教室空间管理','座次表'],duty:['班级日常协作','值日表'],scores:['学习数据中心','成绩管理'],roster:['学生信息管理','学生成长档案'],worklog:['班主任事务沉淀','工作日志'],calendar:['班级事务协同','班级日历'],reports:['数据汇总中心','周报 / 月报'],import:['数据录入中心','智能导入'],committee:['班级组织管理','班委名单'],parents:['家校协同中心','家长联系方式'],timetable:['教学安排','课程表']};
  $('pageEyebrow').textContent=meta[page][0];$('pageTitle').textContent=meta[page][1];$('appShell').classList.remove('mobile-open');window.scrollTo({top:0,behavior:globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});window.renderV22Features?.();window.renderV23Import?.();renderPlatformChrome();
};

// v2.3 cloud sync: never auto-creates a hard-coded 2603 class.
syncFromCloud = async function syncFromCloudV23(silent=false){
  if(mode!=='cloud'||!cloud?.accessToken||!currentClassId())return;
  if(!silent)setSyncStatus('','同步中…');
  try{
    const classId=currentClassId();
    const core=await Promise.all([
      cloud.select(TABLES.classes,`id=eq.${encodeURIComponent(classId)}&limit=1`),
      cloud.select(TABLES.students,`class_id=eq.${encodeURIComponent(classId)}&order=student_no.asc`),
      cloud.select(TABLES.attendance,`class_id=eq.${encodeURIComponent(classId)}&order=day.desc&limit=5000`),
      cloud.select(TABLES.tasks,`class_id=eq.${encodeURIComponent(classId)}&order=created_at.desc`),
      cloud.select(TABLES.activity_logs,`class_id=eq.${encodeURIComponent(classId)}&order=created_at.desc&limit=500`),
      cloud.select(TABLES.committee,`class_id=eq.${encodeURIComponent(classId)}`),cloud.select(TABLES.parents,`class_id=eq.${encodeURIComponent(classId)}`),cloud.select(TABLES.timetable,`class_id=eq.${encodeURIComponent(classId)}`),cloud.select(TABLES.duty,`class_id=eq.${encodeURIComponent(classId)}`),cloud.select(TABLES.work_records,`class_id=eq.${encodeURIComponent(classId)}&order=record_date.desc&limit=5000`),cloud.select(TABLES.seating,`class_id=eq.${encodeURIComponent(classId)}&order=seat_no.asc`)
    ]);
    const [classes,students,attendance,tasks,logs,committee,parents,timetable,duty,records,seating]=core;
    if(!classes.length)throw new Error('当前账号无权访问该班级，或班级已被移除');
    state=v23EmptyState();state.classInfo=classes[0];Object.assign(state,{students,attendance,tasks,activity_logs:logs,committee:committee.length?committee:state.committee,parents,timetable,duty:duty.length?duty:state.duty,work_records:records,seating});
    const [exams,subjects,scores,draws,events,dutyHistory,settingsRows,importJobs,seatingPlans]=await Promise.all([
      safeCloudSelect(TABLES.exams,`class_id=eq.${classId}&order=exam_date.asc`),safeCloudSelect(TABLES.subjects,`class_id=eq.${classId}&order=sort_order.asc`),safeCloudSelect(TABLES.scores,`class_id=eq.${classId}`),safeCloudSelect(TABLES.draw_records,`class_id=eq.${classId}&order=drawn_at.desc&limit=5000`),safeCloudSelect(TABLES.calendar_events,`class_id=eq.${classId}&order=event_date.asc`),safeCloudSelect(TABLES.duty_history,`class_id=eq.${classId}&order=week_start.desc`),safeCloudSelect(TABLES.settings,`class_id=eq.${classId}&limit=1`),safeCloudSelect(TABLES.import_jobs,`class_id=eq.${classId}&order=created_at.desc&limit=100`),safeCloudSelect(TABLES.seating_plans,`class_id=eq.${classId}&order=created_at.desc&limit=100`)
    ]);
    Object.assign(state,{exams,subjects,scores,draw_records:draws,calendar_events:events,duty_history:dutyHistory,import_jobs:importJobs,seating_plans:seatingPlans});state.settings=settingsRows[0]||v23EmptyState().settings;state.settings.class_id=classId;
    normalizeDutyState();lastSyncAt=new Date().toISOString();saveLocalCache();renderAll();setSyncStatus('cloud','云端已同步');if(!silent)toast('已获取当前班级最新数据');
  }catch(e){console.error(e);setSyncStatus('error','同步失败');if(!silent)toast(`同步失败：${e.message}`,'error')}
};

pushAllToCloud = async function pushAllToCloudV23(){
  if(mode!=='cloud'||!cloud?.accessToken||!currentClassId())return; const id=currentClassId();
  state.classInfo={...state.classInfo,id};await cloud.upsert(TABLES.classes,state.classInfo,'id');
  const jobs=[['students',state.students,'id'],['attendance',state.attendance,'student_id,day'],['tasks',state.tasks,'id'],['activity_logs',state.activity_logs,'id'],['committee',state.committee,'class_id,role'],['parents',state.parents,'student_id'],['timetable',state.timetable,'class_id,weekday,period'],['duty',state.duty,'class_id,weekday'],['work_records',state.work_records,'id'],['seating',state.seating,'class_id,seat_no'],['exams',state.exams,'id'],['subjects',state.subjects,'id'],['scores',state.scores,'exam_id,student_id,subject_id'],['draw_records',state.draw_records,'id'],['calendar_events',state.calendar_events,'id'],['duty_history',state.duty_history,'class_id,week_start'],['import_jobs',state.import_jobs||[],'id'],['seating_plans',state.seating_plans||[],'id']];
  for(const [key,rows,conflict] of jobs)if(rows?.length)await cloud.upsert(TABLES[key],rows.map(r=>({...r,class_id:id})),conflict);if(state.settings)await cloud.upsert(TABLES.settings,{...state.settings,class_id:id},'class_id');lastSyncAt=new Date().toISOString();saveLocalCache();setSyncStatus('cloud','云端已同步');
};

downloadBackup = function downloadBackupV23(){const backup={version:V23.version,exported_at:new Date().toISOString(),class_id:currentClassId(),class_name:activeClassName(),data:state};downloadText(`${activeClassName()}-数据备份-v2.3-${todayISO()}.json`,JSON.stringify(backup,null,2),'application/json;charset=utf-8');toast('v2.3 完整备份已下载')};

const v22MergeState = mergeState;
mergeState = function mergeStateV23(oldState,newState){const out=v22MergeState(oldState,newState);out.import_jobs=mergeRows(oldState.import_jobs||[],newState.import_jobs||[],r=>r.id);out.seating_plans=mergeRows(oldState.seating_plans||[],newState.seating_plans||[],r=>r.id);return out};

const v22NormalizedBackupData=normalizedBackupData;
normalizedBackupData=function normalizedBackupDataV23(data){const out=v22NormalizedBackupData(data);out.import_jobs=Array.isArray(data?.import_jobs)?data.import_jobs.map(r=>({...r,class_id:currentClassId()})):[];out.seating_plans=Array.isArray(data?.seating_plans)?data.seating_plans.map(r=>({...r,class_id:currentClassId()})):[];return out};

const v22DeleteClassRows=deleteClassRows;
deleteClassRows=async function deleteClassRowsV23(table){return cloud.request(`/rest/v1/${table}?class_id=eq.${encodeURIComponent(currentClassId())}`,{method:'DELETE',headers:{Prefer:'return=minimal'}})};

const v22OverwriteCloudFromState=overwriteCloudFromState;
overwriteCloudFromState=async function overwriteCloudFromStateV23(){const deleteOrder=['scores','draw_records','attendance','parents','committee','work_records','seating','duty_history','duty','timetable','tasks','activity_logs','calendar_events','subjects','exams','settings','import_jobs','seating_plans','students'];for(const key of deleteOrder){try{await deleteClassRows(TABLES[key])}catch(e){if(['scores','draw_records','duty_history','calendar_events','subjects','exams','settings','import_jobs','seating_plans'].includes(key))console.warn(`skip optional delete ${key}`,e.message);else throw e}}await pushAllToCloud()};

const v22RenderReports=renderReports;
renderReports=function renderReportsV23(){v22RenderReports();if($('reportText')){let text=$('reportText').value.replace(/^\d+班 /,`${activeClassName()} `);if(!text.includes('\n班主任：'))text+=`\n\n班主任：${activeTeacherName()}`;$('reportText').value=text}};

function showAuthTab(tab){document.querySelectorAll('[data-auth-tab]').forEach(b=>b.classList.toggle('active',b.dataset.authTab===tab));$('loginForm').classList.toggle('active',tab==='login');$('registerForm').classList.toggle('active',tab==='register')}
async function registerAccount(){
  const name=$('registerName').value.trim(),email=$('registerEmail').value.trim(),p1=$('registerPassword').value,p2=$('registerPassword2').value;if(!name||!email||!p1)return toast('请完整填写注册信息','error');if(p1!==p2)return toast('两次输入的密码不一致','error');if(!cloudConfigured())return toast('请先配置 Supabase','error');
  $('registerBtn').disabled=true;$('registerBtn').textContent='创建中…';try{const data=await cloud.signUp(email,p1,name);if(data.access_token){mode='cloud';await ensureProfile();$('loginScreen').classList.add('hidden');await choosePostLoginDestination();toast('注册成功')}else{showAuthTab('login');$('loginEmail').value=email;toast('注册已提交。请先到邮箱完成验证，然后回来登录。')}}catch(e){toast(`注册失败：${e.message}`,'error')}finally{$('registerBtn').disabled=false;$('registerBtn').textContent='创建账号'}
}
async function sendForgotPassword(){const email=$('loginEmail').value.trim()||prompt('请输入注册邮箱');if(!email)return;try{await cloud.sendPasswordReset(email);toast('密码重置邮件已发送，请检查邮箱')}catch(e){toast(`发送失败：${e.message}`,'error')}}
function consumeAuthHash(){
  if(V23.authHashHandled||!location.hash.includes('access_token='))return false;V23.authHashHandled=true;const p=new URLSearchParams(location.hash.slice(1)),token=p.get('access_token'),refresh=p.get('refresh_token'),expires=Number(p.get('expires_in')||3600),type=p.get('type');if(!token)return false;cloud.saveSession({access_token:token,refresh_token:refresh,expires_in:expires,expires_at_ms:Date.now()+expires*1000,token_type:'bearer',user:null});history.replaceState(null,'',location.pathname+location.search);if(type==='recovery'){setTimeout(()=>showModal({title:'设置新密码',body:'<div class="form-field"><label>新密码</label><input id="newRecoveryPassword" type="password" autocomplete="new-password"></div><div class="form-field"><label>确认新密码</label><input id="newRecoveryPassword2" type="password" autocomplete="new-password"></div>',footer:'<button class="primary-btn" id="recoverySave">保存新密码</button>',onReady:()=>{$('recoverySave').onclick=async()=>{const a=$('newRecoveryPassword').value,b=$('newRecoveryPassword2').value;if(!a||a!==b)return toast('两次密码输入不一致','error');try{await cloud.updatePassword(a);closeModal();toast('密码已更新，请重新登录');await cloud.signOut();$('loginScreen').classList.remove('hidden')}catch(e){toast(e.message,'error')}}}}),150)}return true;
}

function installV23PlatformEvents(){
  document.querySelectorAll('[data-auth-tab]').forEach(b=>b.onclick=()=>showAuthTab(b.dataset.authTab));$('registerBtn').onclick=registerAccount;$('forgotPasswordBtn').onclick=sendForgotPassword;
  $('footerMenu').addEventListener('click',e=>{const b=e.target.closest('[data-footer-action]');if(!b)return;const action=b.dataset.footerAction;if(action==='profile')openProfileSettings();if(action==='class-settings')openClassSettings();if(action==='switch-class')openClassSwitcher();if(action==='transfer')requestClassTransfer()});
}

// Public hooks for bootstrap/import layer.
window.V23Platform={loadPlatformContext,choosePostLoginDestination,activateClassById,showPlatformGate,installV23PlatformEvents,renderPlatformChrome};

// Classroom roll call: strict equal probability for every currently eligible student.
// secureRandomInt() uses crypto.getRandomValues() with rejection sampling, avoiding modulo bias.
performDraw = async function performEqualRollCall(countOverride=null, source='page'){
  if(V22.drawRunning)return;const pageCount=Number(document.querySelector('#drawCountTabs .active')?.dataset.drawCount||1),count=Number(countOverride||pageCount),info=getDrawEligibleStudents();
  if(!info.list.length){toast('本轮没有可点名学生，请重置本轮或调整范围','error');return}
  V22.drawRunning=true;if($('drawStartBtn'))$('drawStartBtn').disabled=true;if($('dashboardDrawBtn'))$('dashboardDrawBtn').disabled=true;
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches,duration=reduced?0:900+secureRandomInt(451),pageStage=$('drawResult'),dashStage=$('dashboardDrawResult'),pool=info.list;
  if(duration){const timer=setInterval(()=>{const s=pool[secureRandomInt(pool.length)],html=`<span>正在点名</span><strong>${escapeHtml(s?.student_no||'')}号 ${escapeHtml(s?.name||'')}</strong><small>严格等概率随机</small>`;if(pageStage)pageStage.innerHTML=html;if(dashStage)dashStage.innerHTML=html},65);await new Promise(r=>setTimeout(r,duration));clearInterval(timer)}
  const available=[...info.list],chosen=[];while(chosen.length<Math.min(count,available.length)){const index=secureRandomInt(available.length);chosen.push(available[index]);available.splice(index,1)}
  const now=new Date().toISOString(),records=chosen.map(s=>({id:uuid(),class_id:currentClassId(),student_id:s.id,drawn_at:now,draw_mode:'random',session_id:V22.drawSessionId,answer_status:null,note:''}));if(records.length&&mode==='cloud')await saveRows('draw_records',records,'id');state.draw_records.unshift(...records);if($('drawNoRepeat')?.checked!==false)chosen.forEach(s=>V22.drawRound.add(s.id));V22.drawLatestIds=records.map(r=>r.id);saveLocalCache();
  const resultHtml=`<span>本次点名</span><strong>${chosen.map(s=>`${escapeHtml(s.student_no||'')}号 ${escapeHtml(s.name)}`).join(' · ')}</strong><small>严格等概率 · ${$('drawNoRepeat')?.checked!==false?'本轮不重复':'允许重复'}</small>`;if(pageStage)pageStage.innerHTML=resultHtml;if(dashStage)dashStage.innerHTML=resultHtml;if($('drawAnswerActions'))$('drawAnswerActions').innerHTML='<button class="secondary-btn" data-answer-status="answered">已回答</button><button class="secondary-btn" data-answer-status="excellent">表现良好</button><button class="secondary-btn" data-answer-status="needs_followup">后续关注</button>';
  V22.drawRunning=false;if($('drawStartBtn'))$('drawStartBtn').disabled=false;if($('dashboardDrawBtn'))$('dashboardDrawBtn').disabled=false;renderDraw();renderDashboardV22();
};

const v22RenderDrawForEqual = renderDraw;
renderDraw = function renderDrawEqual(){v22RenderDrawForEqual();if($('drawEligibleText'))$('drawEligibleText').textContent=$('drawEligibleText').textContent.replace('抽选','点名');if($('drawHistoryStats'))$('drawHistoryStats').innerHTML=$('drawHistoryStats').innerHTML.replace(/抽选记录/g,'点名记录')};
const v22RenderDashboardForEqual = renderDashboardV22;
renderDashboardV22 = function renderDashboardEqual(){v22RenderDashboardForEqual();const info=getDrawEligibleStudents();if($('quickDrawHint'))$('quickDrawHint').textContent=`当前可点名 ${info.list.length} 人${info.excluded.length?`，自动排除 ${info.excluded.length} 人`:''}；每名候选学生单次概率完全相同。`};

function installEqualRollCallEvents(){
  if($('quickDrawBtn'))$('quickDrawBtn').onclick=()=>setPage('draw');
  if($('dashboardDrawBtn'))$('dashboardDrawBtn').onclick=()=>performDraw(V23.dashboardDrawCount,'dashboard');document.querySelectorAll('[data-dashboard-draw-count]').forEach(b=>b.onclick=()=>{V23.dashboardDrawCount=Number(b.dataset.dashboardDrawCount||1);document.querySelectorAll('[data-dashboard-draw-count]').forEach(x=>x.classList.toggle('active',x===b))});
  document.addEventListener('keydown',e=>{const target=e.target;if(target&&['INPUT','TEXTAREA','SELECT'].includes(target.tagName))return;if(e.code==='Space'&&$('dashboard-page')?.classList.contains('active')){e.preventDefault();performDraw(V23.dashboardDrawCount,'dashboard')}});
}
window.V23Platform.installEqualRollCallEvents=installEqualRollCallEvents;
