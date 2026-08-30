# CHANGELOG

## v2.3 — 平台化与智能导入升级

### Added

- Supabase Auth 注册界面：邮箱、密码、确认密码、姓名/昵称。
- 邮箱验证兼容与 Supabase Auth Password Recovery。
- `profiles` 个人资料体系，用户 ID 直接使用 `auth.users.id`。
- 个人资料：姓名/昵称、头像 URL、联系方式。
- 多班级“我的班级”入口与首次创建班级引导。
- 班级设置：学校、班级名称、简称、年级、入学年份、学期、备注。
- `class_members` 班级成员/角色体系。
- `class_teacher_history` 班主任历史。
- `class_transfers` 双方确认的班级交接。
- 交接 RPC：发起 / 接受 / 拒绝。
- 主工作台 **课堂点名** 卡片，支持 1/2/3/5 人。
- 严格等概率课堂点名算法。
- 智能导入中心。
- CSV / TXT / 粘贴文本解析。
- XLS / XLSX 按需解析。
- DOCX 文字与表格按需解析。
- 文本 PDF 按需解析。
- 扫描 PDF 逐页 OCR 流程。
- JPG / PNG / WebP OCR 流程。
- 统一字段映射与导入前错误/警告检查。
- 图片座次识别、现有学生匹配、可视化确认、讲台方向。
- `seating_plans` 座次识别方案。
- 文档日期事项提取：待办 / 日历 / 工作记录。
- `import_jobs` 导入审计记录。
- `supabase/functions/ocr` OCR Edge Function 示例实现。
- `supabase/03_v2.3_platform_upgrade.sql`。

### Changed / Improved

- 产品名称从“2603班主任工作台”逐步泛化为“班主任工作台”。
- “2603班”不再是新账号的程序默认班级。
- 班级显示信息从 `classes` 动态读取。
- 班主任显示从 `profiles` / 当前成员身份动态读取。
- `class_id` 成为稳定业务主键；班级改名不影响任何关联数据。
- 课堂功能从“随机抽选”统一命名为“课堂点名”。
- 历史点名次数不再影响概率；取消均衡权重作为正式选择算法。
- XLSX / DOCX / PDF 库改为真正使用时按需加载，避免拖慢首页首次加载。
- PWA Cache 更新为 `homeroom-workbench-v2.3`。
- localStorage 新键使用 `homeroom.workbench.*`；旧 v2.1 Session/配置/隐私值可迁移读取。

### Security

- 密码仍完全由 Supabase Auth 管理，public schema 不保存密码。
- 新增表全部启用 RLS。
- 旧 `owns_class(class_id)` 改为兼容 `class_members` 的成员权限判断。
- 班级交接只允许原 owner 发起、目标账号本人接受。
- 目标邮箱查找在 SECURITY DEFINER RPC 内完成，不暴露用户目录。
- OCR Secret 只保存在 Supabase Edge Function 环境变量。
- OCR Edge Function 要求有效 Supabase Auth Bearer Token。
- 原始 OCR 文件不写入数据库，也不使用 Public Storage。
- OCR / PDF / Word 解析结果未经人工确认不会进入业务数据库。
- 座次 OCR 识别到陌生姓名不会自动创建学生。

### Compatibility

- v2.1 用户：先执行 `02_v2.2_upgrade.sql`，再执行 `03_v2.3_platform_upgrade.sql`。
- v2.2 用户：执行 `03_v2.3_platform_upgrade.sql`。
- 全新部署：只执行更新后的 `01_schema.sql`。
- v2.1 / v2.2 JSON Backup 继续兼容。
