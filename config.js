// 班主任工作台 v2.3 - Supabase 配置
// 1) 把 SUPABASE_URL 改成你的 Project URL，例如 https://xxxx.supabase.co
// 2) 把 SUPABASE_PUBLISHABLE_KEY 改成 sb_publishable_... 开头的 Publishable key
// 3) 只允许填写 Publishable key。绝对不要把 Secret key / service_role key / OCR Secret 放进网页或 GitHub。
// 4) 班级名称和班主任姓名不再由源码配置；登录后从 classes / profiles / class_members 动态读取。
window.APP_CONFIG = {
  SUPABASE_URL: '',
  SUPABASE_PUBLISHABLE_KEY: '',
  REQUIRE_LOGIN: true,
  AUTO_SYNC_SECONDS: 30,
  PARENT_CONTACT_DAYS: 30
};
