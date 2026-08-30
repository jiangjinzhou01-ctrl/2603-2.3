/* 班主任工作台 v2.3 - platform bootstrap */
signIn = async function signInV23(){
  const email=$('loginEmail').value.trim(),password=$('loginPassword').value;if(!email||!password)return toast('请输入邮箱和密码','error');if(!cloudConfigured())return toast('请先在 config.js 配置 Supabase Project URL 与 Publishable key','error');
  $('loginBtn').disabled=true;$('loginBtn').textContent='登录中…';
  try{await cloud.signIn(email,password);mode='cloud';await cloud.getUser().catch(()=>{});$('loginScreen').classList.add('hidden');setSyncStatus('','正在读取班级权限…');await window.V23Platform.choosePostLoginDestination();toast('登录成功')}
  catch(e){state=v23EmptyState();$('loginScreen').classList.remove('hidden');toast(`登录失败：${e.message}`,'error')}
  finally{$('loginBtn').disabled=false;$('loginBtn').textContent='登录工作台'}
};

localPreview = function localPreviewV23(){
  mode='demo';V23.activeClassId='demo-class';V23.profile={id:'demo-user',display_name:'示例班主任',avatar_url:'',contact:''};V23.activeMembership={role:'owner'};config.CLASS_CODE='demo-class';config.CLASS_NAME='示例班';config.TEACHER_NAME='示例班主任';config.SCHOOL_STAGE='示例年级';V22.drawRound.clear();V22.drawTempExcluded.clear();V22.drawSessionId=uuid();state=makeDemoState();state.classInfo={...state.classInfo,id:'demo-class',name:'示例班',short_name:'Demo',school_name:'示例学校',grade:'示例年级',semester:'示例学期',teacher:'示例班主任',owner_id:null,current_teacher_id:null,updated_at:new Date().toISOString()};
  const classKeys=['students','attendance','tasks','activity_logs','committee','parents','timetable','duty','work_records','seating','exams','subjects','scores','draw_records','calendar_events','duty_history'];classKeys.forEach(k=>{if(Array.isArray(state[k]))state[k]=state[k].map(r=>({...r,class_id:'demo-class'}))});state.import_jobs=[];state.seating_plans=[];if(state.settings)state.settings.class_id='demo-class';hidePlatformGate();$('loginScreen').classList.add('hidden');setSyncStatus('','独立 Demo');renderAll();toast('已进入独立 Demo：不会读取任何正式账号缓存')
};

logout = async function logoutV23(){
  const uid=cloud?.user?.id;try{localStorage.removeItem(V22.legacyStateKey);if(uid)Object.keys(localStorage).filter(k=>k.startsWith(`${V22.cloudCachePrefix}.${uid}.`)).forEach(k=>localStorage.removeItem(k));if(mode==='cloud'&&cloud)await cloud.signOut()}finally{state=v23EmptyState();location.reload()}
};

boot = async function bootV23(){
  state=v23EmptyState();mode='safe';installEvents();window.V23Platform.installV23PlatformEvents();window.V23Platform.installEqualRollCallEvents();window.V23Import.installV23ImportEvents();
  const d=new Date();$('todayDate').textContent=`${d.getMonth()+1}月${d.getDate()}日`;$('todayWeek').textContent=['星期日','星期一','星期二','星期三','星期四','星期五','星期六'][d.getDay()];V22.attendanceDate=todayISO();V22.calendarMonth=todayISO().slice(0,7);renderAll();
  const hashParams=new URLSearchParams(location.hash.slice(1)),hashType=hashParams.get('type');
  if(cloudConfigured()){
    $('loginIntro').textContent='登录后进入自己的班级数据空间。账号认证、密码与 Session 全部由 Supabase Auth 管理。';setSyncStatus('','等待登录');
    if(location.hash.includes('access_token=')){consumeAuthHash();if(hashType==='recovery'){$('loginScreen').classList.remove('hidden');return}}
    if(cloud.session?.access_token){
      try{await cloud.refreshIfNeeded();if(!cloud.user)await cloud.getUser();mode='cloud';$('loginScreen').classList.add('hidden');setSyncStatus('','正在读取班级权限…');await window.V23Platform.choosePostLoginDestination()}
      catch(e){console.warn(e);if(cloud?.user?.id)Object.keys(localStorage).filter(k=>k.startsWith(`${V22.cloudCachePrefix}.${cloud.user.id}.`)).forEach(k=>localStorage.removeItem(k));cloud.clearSession();state=v23EmptyState();renderAll();$('loginScreen').classList.remove('hidden');setSyncStatus('error','需要登录');toast(`登录状态恢复失败：${e.message}`,'error')}
    }else if(config.REQUIRE_LOGIN)$('loginScreen').classList.remove('hidden')
  }else{
    $('loginIntro').textContent='尚未配置 Supabase。可以进入独立 Demo；正式注册、多班级与云端数据需要先配置 Project URL 与 Publishable key。';$('loginHint').textContent='Demo 只使用虚构数据。Excel / Word / 文本 PDF 可在配置后由浏览器解析；图片 OCR 需要部署 Edge Function。';setSyncStatus('','安全待配置');$('loginScreen').classList.remove('hidden')
  }
};

boot().catch(e=>{console.error(e);setSyncStatus('error','启动失败');toast(`启动失败：${e.message}`,'error')});
