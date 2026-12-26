import { readFile } from 'node:fs/promises';
import { devicePlanGroups } from '../paper-preflight.js';

const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const prompts = await readFile(new URL('../prompts.js', import.meta.url), 'utf8');
const docx = await readFile(new URL('../docx-export.js', import.meta.url), 'utf8');
const styles = await readFile(new URL('../styles.css', import.meta.url), 'utf8');
const storage = await readFile(new URL('../storage.js', import.meta.url), 'utf8');
const referenceLibrary = await readFile(new URL('../cnki-records.js', import.meta.url), 'utf8');
const referenceCatalog = await readFile(new URL('../reference-catalog.js', import.meta.url), 'utf8');
const pdfWorker = await readFile(new URL('../vendor/pdf.worker.min.js', import.meta.url), 'utf8');
const mockServer = await readFile(new URL('./mock-server.mjs', import.meta.url), 'utf8');
const pinData = await readFile(new URL('../pin-data.js', import.meta.url), 'utf8');
const paperQuality = await readFile(new URL('../paper-quality.js', import.meta.url), 'utf8');
const activeRules = await readFile(new URL('../rules.js', import.meta.url), 'utf8');
const referencedIds = [...app.matchAll(/\$\('([^']+)'\)/g)].map(match => match[1]);
const htmlIds = [...html.matchAll(/id="([^"]+)"/g)].map(match => match[1]);
const dynamicIds = new Set(['ack-ai-conflicts']);
const missing = [...new Set(referencedIds.filter(id => !htmlIds.includes(id) && !dynamicIds.has(id)))];
const duplicates = [...new Set(htmlIds.filter((id, index) => htmlIds.indexOf(id) !== index))];
const assertions = [
  ['API无内置Key', /apiKey:\s*''/.test(app) && !/PAGE_CONFIG\.apiKey/.test(app)],
  ['新建项目名称可选', /id="new-project-name"(?![^>]*required)/.test(html)],
  ['屏幕规格统一为1.8寸TFT', html.includes('1.8寸TFT') && !html.includes('2.8寸TFT')],
  ['器件分析使用快速非推理请求', /buildHardwareMessages[\s\S]{0,1200}reasoning:\s*false[\s\S]{0,300}timeoutMs:\s*100000/.test(app)],
  ['空文本与损坏JSON可自动恢复', app.includes('EMPTY_AI_CONTENT') && app.includes('parseAiJson')],
  ['摘要限定300至500字且分段', prompts.includes('300至500字') && prompts.includes('2至3个自然段')],
  ['正文目标可以浮动', app.includes('desiredBodyChars() * .9') && prompts.includes('export const DEFAULT_BODY_CHARS = 15000') && /id="paper-target-chars"[^>]*min="3000"[^>]*value="15000"/.test(html) && html.includes('图表、标题、公式和绘图提示不计入')],
  ['第四章流程图按独立逻辑链自适应', prompts.includes('groupWorkflowFunctions') && prompts.includes('依据独立判断链决定核心流程图数量') && prompts.includes('不设固定数量') && app.includes('应恰好归入一条独立程序逻辑链') && !app.includes('核心功能流程图超过2张')],
  ['第五章展示图按结果场景自适应', prompts.includes('groupResultScenes') && prompts.includes('相同展示场景共用图片') && app.includes('应恰好归入一个可观察展示场景') && !app.includes('功能展示图超过3张')],
  ['目录按项目和参考结构独立规划', prompts.includes('referenceUnits') && prompts.includes('referenceUsage') && !prompts.includes('outlineVariationReference:') && app.includes('Prompts.fixedOutlineIssues') && prompts.includes('fixedOutline:') && app.includes("source='local-fallback'")],
  ['图表之间要求实质正文', prompts.includes('任意两项视觉内容之间') && prompts.includes('图与图、图与表、表与图、表与表均不得连续出现') && app.includes('consecutiveVisualIssues')],
  ['插图任务保留在网页，论文不含插图提示', prompts.includes('【非正文·插图位置：图x-x 图名】') && docx.includes('onFigureTask') && !docx.includes('ThesisFigurePlaceholder')],
  ['引脚表不含信号方向列', prompts.includes('外设信号、主控引脚、连接说明') && prompts.includes('禁止“信号方向”列')],
  ['按项目核对硬件约束',prompts.includes('核对电平、电源、引脚冲突') && !app.includes('上拉电阻统一采用10 kΩ')],
  ['区分传感器原理', activeRules.includes('不能混淆不同原理') && prompts.includes('不得把反射式避障模块写成热释电人体传感器')],
  ['方案功能排除工程配套项', prompts.includes('功能边界是硬性规则') && prompts.includes('不得把工程配套、连接条件或元件作用当成功能') && app.includes('normalizeSchemeFunctions') && app.includes('SCHEME_SUPPORT_ONLY_START_PATTERN') && app.includes('方案功能校验')],
  ['方案保留指定型号', app.includes('normalizeSchemeModelText') && !app.includes("gi, 'TCRT5000'") && !app.includes("gi, '1.8寸TFT'")],
  ['9898中转站专用预设', app.includes('newapi9898') && app.includes('gpt-5.5') && html.includes('9898.ai 中转站（GPT）') && app.includes('https://www.9898.ai/v1')],
  ['PDF原理图读取入口', html.includes('id="paper-schematic-file"') && app.includes('extractPdfTextFallback') && prompts.includes('schematicText')],
  ['STM32F103完整I2C复用脚', /i2c_scl:\s*\['PB6','PB8','PB10'\]/.test(pinData) && /i2c_sda:\s*\['PB7','PB9','PB11'\]/.test(pinData)],
  ['程序文件显示具体名称', html.includes('id="code-file-list"') && app.includes('renderCodeFileList')],
  ['程序支持多选追加和整个文件夹', html.includes('id="paper-code-folder"') && html.includes('webkitdirectory') && html.includes('paper-project-folder') && !html.includes('id="program-picker-dialog"') && !app.includes('selectProgramDirectory') && html.includes('.ino,.pde,.s,.asm,.a51') && app.includes('PROGRAM_FILE_EXTENSIONS') && app.includes('data-remove-code-file') && app.includes('MAX_PROGRAM_TOTAL_CHARS')],
  ['多程序文件按重要度与上下文预算送入AI', prompts.includes('function buildSourceCodeExcerpt') && prompts.includes('extractProgram(codeFiles') && app.includes('Prompts.buildSourceCodeExcerpt(materials.codeFiles')],
  ['任务书和开题报告只提取背景方向', html.includes('id="paper-source-file"') && html.includes('id="btn-clear-source-file"') && app.includes('readSourceDocumentFile') && app.includes('clearSourceDocument') && app.includes('sourceDocumentText') && prompts.includes('不得从该文档提取、补充或覆盖器件清单、功能要求、引脚和测试结果') && prompts.includes('backgroundNotes')],
  ['主控开发软件自动匹配', app.includes("if (/STM32/.test(value)) return ['Keil 5', 'STM32CubeMX']") && app.includes("if (is51Controller(value)) return ['Keil 5']") && app.includes("/ARDUINO|ATMEGA328|ESP32/.test(value)") && prompts.includes('developmentTools')],
  ['自动开发软件可随主控替换', app.includes('autoDevelopmentTools') && app.includes('previousAutoTools') && app.includes('materials.autoDevelopmentTools = mergedTools.automaticTools')],
  ['多主控引脚库按具体系列区分', pinData.includes('stm32f407zg') && pinData.includes('stm32f407ve') && pinData.includes('rp2040') && pinData.includes("'D0','D1','D2'") && pinData.includes("'GPIO0','GPIO1','GPIO2','GPIO3'") && pinData.includes('未识别到具体STM32封装时不套用其他型号的GPIO')],
  ['主控特有限制写入确认事实', app.includes('function controllerPinNotes') && app.includes('P0口作通用I/O') && app.includes('GPIO34、GPIO35、GPIO36和GPIO39仅作输入') && app.includes('A4/A5用于I2C总线')],
  ['品牌名称更新为雄鸡工作室', html.includes('<strong>雄鸡工作室</strong>') && app.includes("APP_TITLE = '雄鸡工作室｜单片机方案与论文'")],
  ['PDF worker已内置', html.includes('vendor/pdf.worker.min.js') && pdfWorker.includes('WorkerMessageHandler')],
  ['真实引脚优先保留', app.includes('allPins(controller)') && app.includes('真实GPIO优先保留')],
  ['原理图引脚按板卡及局部连接归属', app.includes('schematicPinLookup(materials,boards)') && app.includes('schematicPinsByBoard(mapping)') && !app.includes('allSchematicPins.has(proposed)') && app.includes('原理图识别')],
  ['旧版项目只迁移一次', storage.includes('LEGACY_MIGRATION_KEY') && storage.includes('hasMigratedLegacyProject') && app.includes('!Store.hasMigratedLegacyProject()')],
  ['删除最后项目清理旧版来源', app.includes('if (!projects.length) Store.clearLegacyProject()')],
  ['表格超长触发自动修复', app.includes('rows.length>limit+2') && app.includes('table.length > limit+2') && prompts.includes('引脚、测试表最多8行数据') && prompts.includes('deviceMappings.slice(offset,offset+8)')],
  ['公式按实际计算小节定位', prompts.includes('formula') && app.includes('!Prompts.canHostFormula') && prompts.includes('canHostFormula(c)') && !prompts.includes("makeArtifact('formula', test")],
  ['第二章按器件拆分选型表', prompts.includes('选型对比表') && prompts.includes('selectionSection') && prompts.includes('选型所在小节仅为选型清单中的关键器件分别生成专用对比表')],
  ['摘要中英文分别成段', docx.includes('function abstractParagraphs') && prompts.includes('中文摘要和英文摘要都必须分为2至3个自然段')],
  ['正文引用导出为上标', docx.includes('superScript') && docx.includes('const citation')],
  ['多路继电器按对象保留', prompts.includes('多路继电器处理规则') && prompts.includes('按被控对象分别建立功能') && prompts.includes('多路继电器按被控对象分别写控制通道')],
  ['独立文献题目可清空并持久化', app.includes("standalone-reference-title', 'standalone-reference-notes'") && app.includes('standaloneReferenceState.title = event.target.value')],
  ['重复型号只建立一套器件计划', app.includes('devicePlanGroups(') && prompts.includes('devicePlanGroups(') && devicePlanGroups([{id:'a',model:'有源蜂鸣器'},{id:'b',model:'有源蜂鸣器（SD1209T5-A1）'}]).length === 1],
  ['励志语去除今日并偏向逆风名句', html.includes('长风破浪会有时') && !html.includes('今日</span>') && prompts.includes('逆风翻盘风格')],
  ['正文只绑定WPS内置正文样式', docx.includes("options.style || 'Normal'") && docx.includes('正文的字号、缩进、行距和对齐完全由段落样式控制') && docx.includes("{ from: 'Normal', to: '1', name: 'Normal' }") && docx.includes('packWpsCompatibleDocx') && !docx.includes('ThesisBodyNoIndent') && !docx.includes('ThesisBodyEnglish') && !/function bodyParagraph[\s\S]{0,700}spacing:\s*\{/.test(docx)],
  ['标题题注及表格均绑定WPS真实内置样式', docx.includes("{ from: 'Heading1', to: '2', name: 'heading 1' }") && docx.includes("{ from: 'Heading2', to: '3', name: 'heading 2' }") && docx.includes("{ from: 'Heading3', to: '4', name: 'heading 3' }") && docx.includes("{ from: 'Caption', to: '5', name: 'caption' }") && docx.includes("style: 'Heading'+level") && docx.includes("{ from: 'Heading4', to: '6', name: 'heading 4' }") && docx.includes("style: separate && caption.kind === '表' ? 'ThesisTableCaption' : 'Caption'") && docx.includes("new SimpleField(target.code,target.number)") && docx.includes("style: rowIndex === 0 ? 'ThesisTableHeader' : 'ThesisTableText'")],
  ['最终检查只显示当前遗留问题', app.includes('normalized.paper.quality.issues = mergeFinalQualityIssues') && app.includes('论文最终检查通过') && app.includes('最终仍有') && paperQuality.includes('isResolvedQualityConclusion') && prompts.includes('如果没有遗留问题，必须返回空数组')],
  ['正文长段生成与导出均受控', prompts.includes('单段不得超过380个中文字符') && prompts.includes('段落之间使用一个空行分隔') && app.includes('function longProseParagraphIssues') && app.includes('paragraph-length-') && docx.includes('function splitLongBodyParagraph')],
  ['内置知网文献',referenceLibrary.includes('CNKI_RECORDS') && (referenceLibrary.match(/"id":\s*"cnki-/g)||[]).length>=200],
  ['独立文献工具入口完整', ['view-tools', 'standalone-reference-form', 'standalone-reference-title', 'standalone-reference-count', 'standalone-reference-list', 'btn-copy-standalone-references'].every(id => html.includes(`id="${id}"`)) && app.includes("currentRoute === 'tools'")],
  ['独立文献结果可清除', html.includes('id="btn-standalone-clear-results"') && app.includes('function clearStandaloneReferenceResults') && app.includes("btn-standalone-clear-results').addEventListener")],
  ['励志语有本地回退并定期调用AI补充', html.includes('id="daily-motivation-text"') && app.includes('function refreshDailyMotivation') && app.includes('MOTIVATION_AI_INTERVAL = 4') && prompts.includes('buildDailyMotivationMessages')],
  ['励志语按随机间隔刷新并横向滚动', app.includes('MOTIVATION_REFRESH_MIN_MS = 90 * 1000') && app.includes('MOTIVATION_REFRESH_MAX_MS = 4 * 60 * 1000') && app.includes('function randomMotivationDelay') && app.includes('nextRefreshAt: updatedAt + randomMotivationDelay()') && app.includes('restartMotivationTicker') && html.includes('daily-motivation-viewport') && styles.includes('daily-motivation-marquee')],
  ['励志语按绝对时间补更新并迁移旧缓存', app.includes('function motivationRefreshDue') && app.includes('MOTIVATION_SCHEDULE_VERSION = 2') && app.includes('needsScheduleMigration') && app.includes("document.visibilityState === 'visible'") && app.includes("window.addEventListener('focus'")],
  ['励志语更新保证可见变化', app.includes('const previousText = rotateFallbackMotivation()') && app.includes('text !== previousText') && prompts.includes('avoidTexts')],
  ['重复标题与视觉内容可拦截', app.includes('function duplicateHeadingIssues') && app.includes('function duplicateVisualIssues') && app.includes('duplicate-heading-') && app.includes('duplicate-visual-')],
  ['器件图位绑定目录小节', app.includes('artifact.sectionId') && app.includes('没有放在${artifact.sectionId}对应正文之后')],
  ['质量修复失败不丢失已生成章节', app.includes('自动修复阶段暂未完成') && app.includes('保留当前稿并可下载') && app.includes('已保存已完成章节，可以继续生成或下载当前稿')],
  ['章节图表补强失败仍保存正文', app.includes('图表补强暂未完成') && app.includes('章正文已保存，图表补强稍后自动处理')],
  ['正文补写失败不阻断后续阶段', app.includes('字数补写请求未完成，继续进行摘要和检查')],
  ['论文参考文献开关与自定义篇数', html.includes('id="paper-use-references"') && html.includes('id="paper-reference-count"') && app.includes('useReferencesInPaper') && app.includes('referenceRecommendationCount')],
  ['空白文献按开关自动推荐', app.includes("project.paper.materials.useReferencesInPaper !== false && !project.paper.materials.referencesText.trim()") && app.includes("recommendReferences({ automatic: true") && app.includes("generation.phase = 'references'")],
  ['语言配额尊重可核验数量', app.includes('REFERENCE_LIBRARY_META.foreignCount') && app.includes('balanceReferenceSelection') && prompts.includes('languageTargets') && prompts.includes('以候选库实际语种为限')],
  ['用户文献优先保留并顺序编号', app.includes('const existing = referenceTextEntries(materials.referencesText)') && app.includes('existing.map((item, index) => `[${index + 1}] ${item}`)') && app.includes("keys.add(`title:${titleKey}`)")],
  ['推荐请求总会恢复按钮状态', /async function recommendReferences[\s\S]+?finally\s*\{[\s\S]+?button\.disabled = false/.test(app)],
  ['第三章不再生成重复硬件框架图', !prompts.includes("makeArtifact('hardware-block'") && app.includes('硬件电路小节不应重复总体框架图')],
  ['引脚表按器件拆分', prompts.includes('deviceMappings') && prompts.includes('引脚连接关系表') && prompts.includes('不与其他器件合并')],
  ['每张图表公式固定编号且只引用一次', app.includes('FIGURE_ARTIFACT_TYPES') && app.includes('figureNumber') && app.includes('formulaNumber') && prompts.includes('如表x-x所示') && prompts.includes('如式（x-x）所示') && paperQuality.includes('artifact-raw-reference-count-')],
  ['全文图表公式台账校验', app.includes('function artifactCitationLedgerIssues') && app.includes('artifactCitationLedgerIssues().forEach') && paperQuality.includes('validateArtifactLedger') && paperQuality.includes('artifact-figure-caption-') && paperQuality.includes('artifact-table-caption-') && paperQuality.includes('artifact-formula-display-') && paperQuality.includes('artifact-reference-unnumbered-')],
  ['修复后重新复检并只发布最终问题', /runFinalAudit\(requestController\.signal, \{ allowRepairs: true, publishAsFinal: false \}\)[\s\S]+autoRepairImportantQuality[\s\S]+runFinalAudit\(requestController\.signal, \{ allowRepairs: false, publishAsFinal: true \}\)/.test(app) && app.includes('currentQualityReport') && paperQuality.includes('!record.autoRepaired') && paperQuality.includes('修改后尚待最终复核') && html.includes('最终稿检查结果')],
  ['重新生成会清空旧检查结果', app.includes('project.paper.quality = freshQuality()') && app.includes('QUALITY_ENGINE_VERSION') && app.includes('Number(loadedQuality.engineVersion) === QUALITY_ENGINE_VERSION')],
  ['参考文献按正文首次引用重排', app.includes('function synchronizeReferenceOrder') && app.includes('firstSeen') && app.includes('{{REF_')],
  ['DOCX参考文献使用SEQ与REF交叉引用', docx.includes('NumberedItemReference') && docx.includes('referenceField') && docx.includes('SimpleField') && docx.includes('new Bookmark') && docx.includes('SEQ ThesisReference')],
  ['参考文献编号字号继承正文样式', docx.includes('字号继承正文样式') && !docx.includes("bodyRun(String(number), { size: 24 })") && !docx.includes('citation ? 24')],
  ['流程图终止节点与复杂度受控', prompts.includes('A([开始])') && prompts.includes('最多2个判断节点') && app.includes('开始和结束必须使用圆角终止节点') && app.includes('精简到9个节点以内')],
  ['系统框架与软件模块图职责分离', prompts.includes('系统软件功能模块图') && prompts.includes('用5至9个节点表达主程序') && prompts.includes('程序任务划分与调用层级') && prompts.includes('不得照搬总体方案小节的系统总体功能框架图') && app.includes('系统总体功能框架图使用flowchart LR表达硬件组成及信息流')],
  ['下载页准确说明WPS样式绑定', html.includes('正文、标题 1/2/3、题注、表格文字') && html.includes('修改对应样式即可统一更新同类内容格式')],
  ['时序图固定横向绘制', prompts.includes('时序图必须使用flowchart LR') && prompts.includes('禁止使用sequenceDiagram') && app.includes('必须使用flowchart LR按时间从左向右横向绘制') && app.includes('severity: \'blocking\'')],
  ['无摘要文献禁止虚构结论', prompts.includes('abstract为空') && prompts.includes('实验数据、性能提升和研究结论')],
  ['不再使用固定默认文献', !app.includes('DEFAULT_REFERENCES')],
  ['推荐候选排除出版信息不完整条目', referenceCatalog.includes('function referencePublicationReady') && app.includes('REFERENCE_LIBRARY.filter(referencePublicationReady)')],
  ['库内文献使用结构化出版信息', app.includes('const libraryByCitation = new Map') && app.includes("region: library.language === '中文' ? 'domestic'")],
  ['模拟服务覆盖AI文献筛选', mockServer.includes("system.includes('参考文献筛选员')") && mockServer.includes('parsed.candidateReferences')],
];
const failedAssertions = assertions.filter(([, passed]) => !passed).map(([name]) => name);

if (missing.length || duplicates.length || failedAssertions.length) {
  console.error(JSON.stringify({ missing, duplicates, failedAssertions }, null, 2));
  process.exitCode = 1;
} else {
  console.log(JSON.stringify({ referencedIds: new Set(referencedIds).size, htmlIds: htmlIds.length, assertions: assertions.length, missing, duplicates, failedAssertions }));
}
