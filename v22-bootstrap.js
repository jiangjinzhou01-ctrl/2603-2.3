/* 2603班主任工作台 v2.2 - safe bootstrap */
signIn = async function signInV22(){
  const email=$('loginEmail').value.trim(),password=$('loginPassword').value;if(!email||!password)return toast('请输入邮箱和密码','error');if(!cloudConfigured())return toast('请先在 config.js 配置 Supabase Project URL 与 Publishable key','error');
  $('loginBtn').disabled=true;$('loginBtn').textContent='登录中…';
  try{await cloud.signIn(email,password);mode='cloud';const cached=readCloudCache();state=cached||v22EmptyState();$('loginScreen').classList.add('hidden');setSyncStatus('','同步中…');renderAll();await syncFromCloud(true);startAutoSync();toast('登录成功')}
  catch(e){state=v22EmptyState();toast(`登录失败：${e.message}`,'error')}
  finally{$('loginBtn').disabled=false;$('loginBtn').textContent='登录工作台'}
};

boot = async function bootV22(){
  state=v22EmptyState();mode='safe';installEvents();const d=new Date();$('todayDate').textContent=`${d.getMonth()+1}月${d.getDate()}日`;$('todayWeek').textContent=['星期日','星期一','星期二','星期三','星期四','星期五','星期六'][d.getDay()];V22.attendanceDate=todayISO();V22.calendarMonth=todayISO().slice(0,7);renderAll();
  const loginCopy=document.querySelector('.login-card > p');
  if(cloudConfigured()){
    if(loginCopy)loginCopy.textContent='请输入已在 Supabase Authentication 中创建的账号。正式数据只会进入当前账号与当前班级的隔离缓存。';setSyncStatus('','等待登录');
    if(cloud.session?.access_token){
      try{await cloud.refreshIfNeeded();mode='cloud';const cached=readCloudCache();if(cached){state=cached;normalizeDutyState();renderAll();setSyncStatus('','正在获取云端最新数据…')}setSyncStatus('cloud','云端连接');await syncFromCloud(true);startAutoSync();$('loginScreen').classList.add('hidden')}
      catch(e){console.warn(e);clearCurrentCloudCache();cloud.clearSession();state=v22EmptyState();renderAll();$('loginScreen').classList.remove('hidden');setSyncStatus('error','需要登录')}
    }else if(config.REQUIRE_LOGIN){$('loginScreen').classList.remove('hidden')}
  }else{
    if(loginCopy)loginCopy.textContent='尚未配置 Supabase。可进入独立 Demo 预览；正式部署请在 config.js 中填写 Project URL 与 Publishable key。';$('loginHint').textContent='Demo 使用纯虚构数据，并且不会读取任何 v2.1 正式缓存。';setSyncStatus('','安全待配置');$('loginScreen').classList.remove('hidden')
  }
};

boot().catch(e=>{console.error(e);setSyncStatus('error','启动失败');toast(`启动失败：${e.message}`,'error')});
