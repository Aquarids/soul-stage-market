# SoulStage Market · v0.1.0

本仓库是 [SoulStage](https://github.com/Aquarids/open-soul-stage) 的官方市场仓库，提供可通过创意工坊安装的技能、基础能力、角色、皮肤、场景、世界和故事等扩展包。

## 如何使用

1. 复制本仓库的 GitHub 地址，打开 SoulStage 的「设置 → 创意工坊 → 在线目录」。
2. 粘贴仓库地址，分支填 `main`，点击「刷新列表」。
3. 选择分类，搜索想用的内容，点击「安装」。如果显示「更新」，点击即可升级。

| 安装内容 | 安装后怎么用 |
| --- | --- |
| 运行环境 | 桌面版首次使用时自动下载，可在创意工坊提前准备。Docker 使用预装环境。 |
| 工坊技能 | 在「本地已安装」里确认技能可用。例如安装「计算器」后，在聊天里问角色「37 × (8 + 4) 等于多少？」 |
| 直播互动 | 只推流无需互动包。安装「B 站直播互动」可在直播时另行连接弹幕、礼物和 SC |
| 互动素材 | 安装五子棋等互动技能时自动补齐，单独安装后由相应技能使用 |
| 基础能力 | 安装后自动生效。需要切回旧版本时，打开「设置 → 基础能力 → 版本管理」 |
| 皮肤 | 安装后进入已有角色的对话页，切到 3D 世界再选人物形象 |
| 整合包 | 选择「大肥鱼完整版」安装全部官方穿搭。使用时可选已有角色，或新建一位。 |
| 服装、配饰 | 选择已有角色加入衣橱，转到对话页邀请换装。 |
| 角色 | 在「本地已安装 → 角色」点击「加入通讯录」，再从通讯录打开对话 |
| 世界 | 安装 Normal 自动补齐依赖，在「世界 → 世界设置」打开存档。更新包保留存档。 |
| 故事 | 在「世界 → 世界设置 → 故事演绎」选择故事并开启自主活动。安装时自动补齐匹配的世界与场景。 |
| 场景 | 安装后在所属世界中使用。同一世界的角色共享场景，每个住户保留自己的住宅。 |

已下载到本地的内容也可以通过「本地安装」导入。分片包请同时选中 `manifest.json` 和全部分片。

## 开发者如何添加内容

技能和基础能力在清单与包体的 `requires` 中声明运行时 ID 和最低版本，例如 `"soulstage.runtime.ffmpeg": "6.0.0"`。运行时包位于 `runtimes/`，记录官方发行文件的下载地址、适用平台和校验值。工作台只接受已随主程序审核的运行时，第三方包不能指定可执行文件。

各包 README 由清单生成。修改使用说明时，请编辑 `manifest.json`。

1. 复制同类型目录作为模板。互动主题素材放在 `assets/`，技能放在 `skills/`，基础补丁放在 `capabilities/`，角色放在 `characters/`，故事放在 `stories/`，场景放在 `scenes/`，世界放在 `worlds/`。
2. 技能目录和文件使用小写英文短名，单词用短横线连接，例如 `skills/weather-radar-guide/weather-radar-guide.addon.json`。中文展示名填在 `name`。改名时更新清单的 `path`，保留原 `id`。放入工作台导出的包和 `manifest.json`。角色和场景请用工坊分享包，勿上传个人备份。
3. 使用 Node.js 22 或更高版本运行 `node build.mjs` 生成目录和各包 README。执行 `node build.mjs --check` 后提交变更。

服装放入 `outfits/`，配饰放入 `accessories/`，用 `characterId` 关联角色，`variants` 按皮肤 ID 指定渲染器与骨架。整合包放入 `collections/`，`requires` 列出同一角色的依赖 ID 和最低版本。

### 世界和场景

复制 `worlds/normal/manifest.json`，设置独立 ID、世界背景 `world.setting`、行为约定 `rules`、住宅 `home`、小镇 `town` 与可选的平面房间 `rooms`。`disabledSkills` 列出禁止调用的技能 ID，`blockedActions` 限制共享世界操作。场景写入对应的 `worldId`。世界的 `requires` 指定随包安装的场景和最低版本，其余场景可单独安装。运行 `node build.mjs` 生成世界包。存档不随包发布。

`world.entry` 默认为 `visitor`，沿用原角色。选 `strict` 时，用 `allowedCharacters` 声明可入住的角色包 ID。选 `native` 时，提供 `origin.hometown` 和 `origin.occupation`。用户选择创建原生身份后，工作台从本地初始角色包建立独立联系人，保留性格，不复制原角色的聊天与记忆。

### 清单规则

角色自带初始形象。附加皮肤放到 skins/，不能新建联系人。皮肤、场景和互动素材每包只支持一个维度。技能和基础能力可同时支持两个维度。清单和包内的 `worlds` 必须一致，依赖必须覆盖调用方支持的所有维度。同一技能依赖不同棋具时，分别打包并使用不同 ID，参见两个五子棋包。


| 字段 | 填写要求 |
| --- | --- |
| `id` | 使用 author.type.name。官方示例 `soulstage.world.normal`、`soulstage.scene.normal.street-3d`、`soulstage.skin.whale.block`，小写字母开头，可含数字和短横线。全库唯一，发布后不改 |
| `type` | `skill`、`asset`、`capability`、`character`、`skin`、`outfit`、`accessory`、`collection`、`world` 或 `scene` |
| `worlds` | 支持的呈现维度，填写 `["2d"]`、`["3d"]` 或 `["2d","3d"]` |
| `worldId` | 场景所属世界的唯一 ID，与包内标识一致 |
| `characterId` | 角色包的唯一 ID。皮肤包填写所属角色 ID，另设自己的包 ID、rigId、renderer 和 worlds。 |
| `name`、`description`、`author` | 名称、简要用途、作者。官方包使用 `soul stage`，第三方填写自己的名称 |
| `version` | 与包内版本一致，首次发布为 `0.1.0`。内容变化必须升版 |
| `minPlatform` | 技能、互动素材或基础补丁需要新平台接口时填写最低工作台版本，清单和包内声明须一致 |
| `path` | 包内相对文件名。大资源按顺序列出分片文件名数组，每片不超过 50 MiB |
| `usage` | 如何触发、操作示例和主要限制。自动生效的包写明触发时机 |
| `models` | 必需和可选的模型配置。无需模型时也请注明 |
| `reads` | 实际读取、保存及发送给外部服务的数据 |
| `menu` | 可选，技能可声明最多 8 个互动按钮。分类为 `character` 角色、`interaction` 互动、`scene` 场景、`audio` 声音 |
| `tags` | 可选，最多 16 个检索词 |
| `scope`、`requires` | 技能作用域与最低依赖版本，和包内声明一致 |
| `kind` | 基础补丁必填。每包只更新一个基础能力，使用对应模板的运行时和数据库版本 |

官方名称与 `soulstage.*` 保留给项目维护者。发布前请检查素材授权和个人信息。只安装来自可信仓库的包。

在 [计算器清单](skills/calculator/manifest.json) 中可以看到按钮示例。`label` 是按钮名称，`request` 是发送给角色的邀请。填写 `input` 后，用户可以先输入内容再发送。角色会自行决定是否回应。

[MIT License](LICENSE)
