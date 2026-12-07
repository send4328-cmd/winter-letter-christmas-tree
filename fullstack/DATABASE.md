# 数据库结构与迁移说明

## 当前数据库

应用使用妙搭平台托管的 PostgreSQL，连接由运行时注入，源码中不保存真实连接串或凭证。

表结构以 `server/database/schema.ts` 为唯一代码快照：

- `share`：分享主记录
  - `id`：UUID 主键
  - `code`：分享码，唯一
  - `edit_token`：更新 / 删除凭证
  - `expires_at`：过期时间
  - `letter_url`、`letter_bucket_id`、`letter_file_path`：信件密文引用，均可空
  - `_created_at`、`_created_by`、`_updated_at`、`_updated_by`：平台审计字段
- `share_photo`：分享照片密文引用
  - `id`：UUID 主键
  - `share_id`：外键关联 `share.id`，级联删除
  - `photo_url`、`bucket_id`、`file_path`
  - `width`、`height`：当前固定写 0，仅作为密文记录占位
  - `sort_order`：照片顺序
  - 审计字段同上
- `share_tombstone`：已删除 / 已过期分享的链接墓碑
  - `id`：UUID 主键
  - `code`：分享码，唯一
  - `state`：`deleted` 或 `expired`
  - 审计字段同上

索引与约束直接以 `schema.ts` 中的 `uniqueIndex`、`index` 和 `foreignKey` 定义为准。

## 迁移说明

本项目没有独立的 SQL migration 目录，数据库结构由妙搭平台管理，`server/database/schema.ts` 是自动生成文件，不应手工编辑。

结构变更流程：

1. 通过妙搭平台的应用数据库能力执行 DDL，而不是手改生成文件。
2. 结构变更完成后重新生成数据库 schema 定义。
3. 重新读取生成后的 `server/database/schema.ts`，再更新服务和 DTO 的字段类型。
4. 新环境按 `schema.ts` 核对表、索引、外键和审计字段是否齐全。
5. 本次导出的源码不包含数据库记录、真实密钥、`.env` 或平台运行时注入的凭证。

上述表定义已通过应用现有接口实际使用；分享内容本身是浏览器端加密后的密文引用，数据库不保存明文照片、信件正文或解密密钥。

## 相关代码

- 分享业务：`server/modules/shares/`
- 数据库定义：`server/database/schema.ts`
- 共享接口类型：`shared/api.interface.ts`
- 架构与数据说明：`AGENTS.md`
