# 班主任工作台 v2.3

> 基于原 `2603班主任工作台 v2.1` 直接升级。保留原生 HTML / CSS / JavaScript、Supabase、GitHub Pages、PWA 与原有数据兼容路线，不需要 Node.js 服务端。

## 版本定位

v2.3 把“2603班专用工作台”进一步平台化为可供多个班主任、多个班级分别使用的班级管理平台：

**注册 / 登录 → 个人资料 → 创建或加入班级 → 班级工作台 → 数据持续沉淀**

“2603班”现在只是历史项目与升级来源，不再是程序身份。新注册用户不会自动进入任何 2603 班数据。

## v2.3 主要新增

### 1. 多用户 / 多班级

- 继续使用 Supabase Auth，密码、Session、邮箱验证、密码重置均由 Supabase Auth 负责。
- 登录页新增“登录 / 注册”。注册支持邮箱、密码、确认密码、姓名/昵称。
- 新增 `profiles`，`profiles.id = auth.users.id`，不建立第二套账号 ID。
- 新用户首次进入会创建第一个班级，不会加载项目原始班级。
- 一个账号可以管理多个班级；只有一个班级时直接进入，多个班级时显示“我的班级”。
- 班级名称、简称、学校、年级、入学年份、学期、备注均可修改，`class_id` 不随名称改变。
- 顶部、欢迎语、报告署名、班主任显示从用户资料/当前班级动态读取，不再写死姓名。

### 2. 班主任身份与交接

新增：

- `class_members`
- `class_teacher_history`
- `class_transfers`

角色数据结构预留：

- `owner`
- `homeroom_teacher`
- `assistant`
- `viewer`

当前界面主要开放负责人/班主任路径。

正式班级交接流程：

1. 原负责人输入已注册的新班主任邮箱并确认。
2. 系统只创建待接受交接，不立即改变权限。
3. 新班主任登录后在“我的班级”接受。
4. 接受后 `class_id` 不变，学生、成绩、考勤、座次、家长、工作记录等历史数据原样保留。
5. 原负责人对应成员状态变为 `left`，不再拥有该班读取权限。
6. `class_teacher_history` 保留前后负责人历史。

交接查询目标邮箱在数据库 RPC 内完成，不向浏览器暴露用户目录。

### 3. 主工作台「课堂点名」

本次将课堂随机功能正式命名为 **课堂点名**，并直接放到主工作台核心区域。

- 首页直接支持 1 / 2 / 3 / 5 人快速点名。
- 完整页面仍支持考勤联动、本轮不重复、临时排除、历史记录、回答状态。
- 今日 `请假 / 缺勤` 默认排除；未登记考勤时默认全班参与。
- **不使用均衡权重，不根据历史次数调整概率。**
- 每一次正式取样都使用 `secureRandomInt()`；浏览器支持时基于 `crypto.getRandomValues()` + rejection sampling，避免直接取模造成偏差。
- 对当前候选集合中的每名学生，单次被选概率完全相同；多人点名使用无放回等概率抽样。
- 历史点名次数只用于统计，不影响未来概率。

### 4. 智能导入中心

统一入口：**智能导入**。

支持：

- JPG / JPEG / PNG / WebP：云端 OCR
- PDF：优先读取文本层；扫描 PDF 逐页转图片后 OCR
- DOCX：浏览器提取文字和表格
- XLS / XLSX：浏览器读取工作表
- CSV / TXT：浏览器直接解析
- 复制粘贴文本

统一流程：

**文件读取 / OCR → 内容识别 → 用途判断 → 字段映射 → 错误检查 → 预览 → 人工确认 → 写入数据库**

OCR 结果绝不会直接写库。

当前可映射到：

- 花名册
- 家长通讯录
- 成绩
- 座次表
- 课程表
- 值日表
- 班委表
- 普通文档 / 学校通知

#### 字段映射

系统会识别常见同义列名，例如：

- 学生姓名 / 姓名 / 名字 → `name`
- 学号 / 序号 / 编号 → `student_no`
- 住宿情况 / 住校 → `boarding`
- 联系电话 / 手机号 → `phone`

不确定字段可手动指定。

#### 导入前检查

按“错误 / 警告 / 提示”处理，包括：

- 空姓名
- 重复学号/序号
- 同名学生
- 手机格式异常
- 找不到学生
- 成绩非数字
- 成绩超过科目满分
- 座次学生未唯一匹配
- 重复座位/重复学生

存在关键错误时不能确认写入。

### 5. 图片花名册

图片经过 OCR 后进入字段映射和表格预览；教师可以直接修改识别错误再确认。

OCR 识别陌生姓名时不会自动创造正式学生档案，只有在明确选择“花名册导入”并通过确认流程后才按花名册规则新增/更新学生。

### 6. 图片座次表

“智能导入 → 座次表”支持：

- 根据 OCR 文字坐标推断布局。
- 优先匹配现有 `students`。
- 精确姓名/学号匹配。
- 对相近错字提供候选。
- 同名或无法唯一匹配时必须人工选择。
- 可删除误识别、补充漏识别、修改讲台方向。
- 可“保存为新座次方案”或“覆盖当前座次”。
- 不会因 OCR 中出现陌生姓名而自动创建学生。

### 7. 文档事项提取

DOCX / 文本 PDF / TXT / 粘贴文本在预览后可用规则提取日期事项，例如：

- 截止日期 → 待办
- 家长会 / 班会 / 活动日期 → 班级日历
- 其他内容 → 工作记录

每条建议均由用户勾选和选择去向后才写入。

### 8. 导入记录与文件隐私

新增 `import_jobs`，记录：

- 文件名
- 文件类型
- 导入目标
- 识别时间
- 成功数
- 失败数
- 操作者
- 状态 / 错误信息

默认只记录导入元数据，**不永久保存原始学生文件**。

当前 OCR Edge Function 直接接收已登录浏览器临时上传的图片，识别完成即返回结果；工程没有配置 Public Storage。

如以后增加 Supabase Storage，必须使用 Private Bucket + RLS / Signed URL。

## OCR 架构

项目仍然可以部署在 GitHub Pages。任何 OCR Secret 都不能进入前端。

架构：

```text
GitHub Pages 前端
      ↓ Supabase Auth Bearer Token
Supabase Edge Function: /functions/v1/ocr
      ↓ 服务端 Secret
OCR 服务
      ↓ 仅返回识别结果
浏览器预览 / 人工确认
      ↓
Supabase 业务表
```

Edge Function 源码位于：

`supabase/functions/ocr/index.ts`

需要在 Supabase Edge Functions Secrets 配置：

- `BAIDU_OCR_API_KEY`
- `BAIDU_OCR_SECRET_KEY`
- `ALLOWED_ORIGINS`（强烈建议填写 GitHub Pages / 自定义域名，多个域名逗号分隔）

不要把这些 Secret 写入 `config.js`。

若未部署 OCR：

- CSV：可用
- XLS/XLSX：可用
- TXT：可用
- DOCX：可用
- 文本 PDF：可用
- 图片 / 扫描 PDF：界面明确提示 OCR 尚未配置，不会静默失败或写错数据

> XLS/XLSX、DOCX、PDF 解析库按需从 CDN 加载，不参与工作台首次加载；只有真正导入对应格式时才加载。

## 数据库安装 / 升级

### 全新安装

在 Supabase SQL Editor 执行：

```text
supabase/01_schema.sql
```

它已经包含 v2.1、v2.2 与 v2.3 所需完整结构和 RLS。

### 从 v2.1 升级

依次执行：

```text
supabase/02_v2.2_upgrade.sql
supabase/03_v2.3_platform_upgrade.sql
```

然后上传新版网页文件并刷新。

### 从 v2.2 升级

只需执行：

```text
supabase/03_v2.3_platform_upgrade.sql
```

上述迁移不会要求删除原数据库，不会删除原班级业务数据。

## v2.3 权限模型

旧版大量子表策略依赖：

```text
class_id → owns_class(class_id)
```

v2.3 保留这一调用形式，但把 `owns_class()` 内部升级为：

```text
auth.uid()
  ↓
classes.owner_id（兼容）
或
class_members(user_id, class_id, status='active')
  ↓
允许读取对应 class_id
```

因此旧业务表无需全部重写前端查询，而交接后的新班主任能够继续使用同一个 `class_id`。

新增表全部启用 RLS。

## GitHub Pages 部署

1. 将本部署包全部文件上传到 GitHub 仓库。
2. `Settings → Pages` 选择对应 Branch / Root。
3. 在 `config.js` 填写：
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
4. Supabase Auth 中设置正确的 Site URL / Redirect URL，包含你的 GitHub Pages 或自定义域名。
5. 按上面的版本情况执行 SQL。
6. 如需要图片 OCR，再部署 `supabase/functions/ocr` 并配置 Secret。
7. 刷新网页；Service Worker 会升级到 `homeroom-workbench-v2.3` 缓存。

## 注册与邮箱验证

如果 Supabase 开启“Confirm email”：

1. 用户提交注册。
2. Supabase 发送验证邮件。
3. 注册接口不会把未验证账号当作已登录状态。
4. 用户完成邮箱验证后回到登录页登录。

如果关闭邮箱确认并且 Supabase 直接返回 Session，则注册完成后进入首次班级创建引导。

“忘记密码”使用 Supabase Auth Recovery 邮件；回跳后页面会弹出“设置新密码”。

## 配置文件安全

`config.js` 只能放：

- Project URL
- Publishable key

禁止：

- `service_role`
- Secret key
- OCR API Secret
- 任何学生真实数据

## 备份

v2.3 JSON 备份版本号为 `2.3`。

兼容：

- v2.1 备份
- v2.2 备份
- v2.3 备份

旧备份不存在 exams / scores / draw_records / calendar_events / import_jobs / seating_plans 等字段时自动使用空数组。

“覆盖恢复”只覆盖**当前班级 `class_id`** 范围内数据；不会删除其他账号或其他班级。

## 仍保留的 v2.2 功能

- 今日班级驾驶舱 / 今日关注
- 花名册 / 学生成长档案
- 历史考勤、周/月统计、异常关注
- 成绩考试、科目、CSV 导入、班级与个人趋势
- 工作日志 CRUD / 搜索 / 筛选
- 座次、随机排座、手动交换、规则排座
- student_id 化值日、轮换、替换、历史
- 班委、家长、课程表
- 班级日历
- 周报 / 月报
- 全局搜索
- JSON 备份 / 合并恢复 / 覆盖恢复
- 独立 Demo 与正式账号缓存隔离
- 隐私模式 Hover 不泄露
- PWA / 手机响应式

## 重要说明

此部署包已经实现前端、SQL 与 Edge Function 代码，但真实 Supabase 的邮箱发送、RLS A/B 账号隔离、真实 OCR 服务响应仍依赖你自己的 Supabase 项目配置和第三方 OCR 凭据，因此部署后应按 `TEST_REPORT.md` 再做一次真实环境验收。
