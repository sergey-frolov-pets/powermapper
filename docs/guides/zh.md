!! 清除网站数据会抹掉资料库：请把 JSON 或 ZIP 保存在浏览器之外。

# PowerMap Studio — 指南

浏览器里的影响力地图编辑器：[powermap.code2graph.ru](https://powermap.code2graph.ru)。
人物卡片和连线用鼠标移动。文档留在浏览器里，不会发到服务器。

本页从版本号旁的「?」图标打开。

下面的截图是英文界面。

![英文侧栏](/guide/sidebar.png)

---

## 地图

侧栏「地图」一组按钮。

- ![新建](/guide/btn-new.png) **新建地图。** 空白文档。资料库为空时，画布上还有同样的操作，以及「打开示例」。
- ![导入](/guide/btn-import.png) **导入。** Mermaid（`.mmd` 文本）、Excel 或 CSV、照片文件夹、JSON（`.powermap.json`）、资料库的 ZIP 备份。

![导入菜单](/guide/menu-import.png)

- ![导出](/guide/btn-export.png) **导出。** 图片尺寸（自动，或宽度/高度和透明背景；另一边按比例计算）、SVG、PNG、`.mmd`、JSON、含照片的整个资料库 ZIP。

![导出菜单](/guide/menu-export.png)

- ![属性](/guide/btn-props.png) **地图属性。** 名称、公司、版本、主题和其他字段。设置可以单独存成 JSON。
- ![Mermaid](/guide/btn-mermaid.png) **Mermaid 文本。** 在窗口里看图的源码。
- ![撤销](/guide/btn-undo.png) ![重做](/guide/btn-redo.png) **撤销和重做。** 在侧栏里；宽屏时画布右上角还有半透明按钮。提示会写出上一个操作。
- ![SVG](/guide/btn-svg.png) ![PNG](/guide/btn-png.png) ![复制 PNG](/guide/btn-copy.png) ![尺寸](/guide/btn-size.png) **撤销旁边的图片。** 下载 SVG、下载 PNG、复制 PNG、打开尺寸和透明度。

地图会自己写入这个浏览器的 IndexedDB。清除网站数据会抹掉资料库：请把 JSON 或 ZIP 留在外面。

---

## 资料库

保存在「地图」下面的地图列表。截图里是 Library。

- 文件夹：新建、重命名、嵌套、删除。文件夹可以设密码：展开并看到里面的地图之前要输入密码。折叠之后要再次输入。
- 把地图拖进文件夹。可以一次选中多张来移动或删除。
- 名称就地修改。打开地图会把它放到画布上。

---

## 画布

![英文画布](/guide/canvas.png)

- 拖动卡片或一组。移动时可能吸附到相邻卡片，画布上会出现辅助线。
- 图钉固定卡片：保留图钉的自动排版不会移动它。
- 单击选中。追加单击（或右下角的多选）组成一组。
- 鼠标框选多张卡片。
- 双击或检查器打开右侧属性：人物字段、照片、连线、线上的点。
- 按钮面板：在卡片、连线或空白画布上右键。触摸屏用长按。短按只选中。顶部六个点是把手，按住它们拖动面板。面板上有：新卡片、分组、粘贴、连线和所选对象的属性。
- 连线从一张卡片拖到另一张。可以弯曲、移动标签、增减点。线型在「工具」里设定。
- 滚轮缩放。空格加左键，或中键，平移。方向键移动 8 像素，按住 Shift 移动 40 像素。
- 右下角面板：防误移的锁、多选、适应地图、百分比缩放、小地图。概览按钮打开缩小的地图；按钮文字跟随界面语言。

![缩放条](/guide/canvas-tools.png)
- Delete 或 Backspace 在确认后删除所选。Enter 确认，Esc 取消。

空画布会提供新建地图、资料库或示例，以及导入。

---

## 视图和工具

- ![完整卡片](/guide/btn-full.png) ![紧凑](/guide/btn-compact.png) **卡片。** 完整（照片、职务、色条）或紧凑行。
- ![图例](/guide/btn-legend.png) **图例。** 在完整卡片视图里打开。
- ![沟通表](/guide/btn-comms.png) **沟通表。** 画布上人物的单独表格。
- ![对齐](/guide/btn-align.png) **对齐。** 收紧排版，不去掉图钉。
- ![自动排版](/guide/btn-layout.png) **自动排版**（`L`）。重新排列；第二个按钮可以去掉图钉。
- ![色条](/guide/btn-chips.png) **色条。** 卡片上的条（影响力、行动、态度和自定义）。
- **连线类型。** 名称、颜色、线、箭头。新建、修改、删除。

---

## Excel 和照片

1. 导入 → Excel。工作簿或 CSV。至少要有 **name** 列（或 **id** 和 **name**）。
2. 对应表头。「ФИО」「влияние」这类名字会自动填上。属性列的名字是区段的 **id**，或是它的标题（`role` 或 `Роль`，`budget` 或 `Бюджет`）。
3. 策略：替换地图、按 id 合并，或按姓名合并。
4. 导入 → 照片。文件夹或 ZIP。JPG、PNG、WebP、HEIC（HEIC 会转换）。文件名最好对应 `photo` 列或姓名（`ivanov.jpg`）。多出来的照片手动关联。

| 列 | 含义 |
|---|---|
| `id`, `name`, `title` | 标识、姓名、职务 |
| `role`, `influence`, `action`, `attitude` | 角色和色条代码 |
| `team`, `reports_to` | 团队和汇报关系 |
| `link_to`, `link_type`, `link_label` | 影响力连线 |
| `photo` | 照片文件名 |
| `notes`, `counterpart`, `gender` | 备注、对方、性别 |

---

## 演示

地图打开时，侧栏里的「演示」。

- ![开始](/guide/btn-present.png) **开始**（`P`）生成场景：总览、团队、人物、连线。再按一次关闭播放器。
- ![编辑](/guide/btn-present-edit.png) **编辑**打开场景以便修改，不只是观看。
- ![重建](/guide/btn-rebuild.png) **重新生成场景**重建轨道。播放时画布上有同一个按钮。
- ![GIF](/guide/btn-gif.png) ![HTML](/guide/btn-html.png) 已有轨道时才能用 **GIF** 和 **HTML**。HTML 是带贴纸和注释的独立播放器。
- 画布上：空格开始和暂停，左右箭头换帧，`F` 全屏。编辑模式下可以移动贴纸、箭头和标签。
- 场景存在文档里，随 `.powermap.json` 一起带走。

---

## 文件

- **JSON** — 完整文档 `.powermap.json`。
- **.mmd** — Mermaid 图。不含坐标的 code2graph，或带 `x`、`y` 和图钉的 powermap。
- **ZIP** — 整个资料库和照片。恢复会用压缩包替换本地资料库。
- **SVG 和 PNG** — 用于打印和粘贴的图片。透明背景和尺寸在导出里设置。

复制：Ctrl+C 把选中的卡片（以及它们之间的连线）放进剪贴板。Ctrl+V 粘贴。点空白处可以粘贴、新建卡片、分组或插入 `.mmd`。

---

## 快捷键

| 组合 | 动作 |
|---|---|
| Ctrl+Z / Ctrl+Shift+Z 或 Ctrl+Y | 撤销 / 重做 |
| Delete / Backspace | 删除所选 |
| Enter / Esc | 确认 / 取消删除 |
| Ctrl+C / Ctrl+V | 复制 / 粘贴 |
| `L` | 保留图钉的自动排版 |
| `P` | 演示 |
| Esc | 取消选择、关闭窗口或退出播放 |
| 方向键 / Shift+方向键 | 移动 8 像素 / 40 像素 |
| 空格 + 左键，中键 | 平移 |
| 滚轮 | 缩放 |
| 播放中：空格、←/→、`F` | 暂停、换帧、全屏 |

同一份列表在侧栏底部「快捷键」里。窄屏上，按钮名称在长按提示里。

![英文快捷键](/guide/shortcuts.png)
