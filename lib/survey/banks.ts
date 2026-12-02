export type Question = { id: string; stem: string; options: string[]; specialOptions?: number[] };
export type Bank = { slot: number; name: string; questions: Question[] };
export type Drawn = Question & {slot: number; bank: string};
export type Mode = 'demo' | 'live';
export const letters = ['A', 'B', 'C', 'D'];
export const maxFileBytes = 96 * 1024;

// A pair of double asterisks marks the option; only its plain text is public.
function readOption(text: string) {
  const parts = text.split('**');
  if (parts.length % 2 === 0 || parts.some((part, i) => i % 2 === 1 && !part.trim())) {
    throw Error('请将非空的选项文字放在成对的 ** 之间。');
  }
  return {text: parts.join('').trim(), marked: parts.length > 1};
}

// Older imports stored Markdown literally in the string array.
export function normalizeQuestion<T extends Question>(question: T): T {
  if (question.specialOptions || !question.options.some(text => text.includes('**'))) return question;
  const specialOptions: number[] = [];
  const options = question.options.map((text, index) => {
    try {
      const option = readOption(text);
      if (option.marked) specialOptions.push(index);
      return option.text;
    } catch { return text; }
  });
  return {...question, options, specialOptions};
}

export function publicQuestion({id, stem, options, slot, bank}: Drawn) {
  return {id, stem, options, slot, bank};
}

export function parseBank(source: string): Omit<Bank, 'slot'> {
  if (new TextEncoder().encode(source).length > maxFileBytes) throw Error('文件超过 96 KiB。');
  const lines = source.replace(/^\uFEFF/, '').split(/\r\n?|\n/).map((s, i) => ({s: s.trim(), n: i + 1})).filter(line => line.s);
  let pos = 0;
  let id = '';
  const fail = (message: string): never => { throw Error(`第 ${lines[pos]?.n ?? (lines.at(-1)?.n ?? 0) + 1} 行${id ? ` · ${id}` : ''}：${message}`); };
  const title = /^# (.+)$/.exec(lines[pos]?.s ?? '');
  if (!title) return fail('请用 # 题库名称 开头。');
  pos++;
  const questions: Question[] = [];
  const ids = new Set<string>();
  while (pos < lines.length) {
    const match = /^## (Q[0-9]+)$/.exec(lines[pos].s);
    if (!match) return fail('应为题号，例如 ## Q001。');
    id = match[1];
    if (ids.has(id)) return fail('题号重复。');
    ids.add(id);
    pos++;
    const stemLines: string[] = [];
    while (pos < lines.length && !/^(?:#|[-*] )/.test(lines[pos].s)) {
      stemLines.push(lines[pos].s);
      pos++;
    }
    if (!stemLines.length) return fail('此处应为非空题干。');
    const stem = stemLines.join('\n');
    const specialOptions: number[] = [];
    const options = letters.map((letter, index) => {
      const prefix = `- ${letter}. `;
      const raw = lines[pos]?.s ?? '';
      // Editors can wrap the option letter in the same bold span as its text.
      const line = raw.replace(/^- \*\*([A-D]\. )/, '- $1**');
      if (!line.startsWith(prefix) || !line.slice(prefix.length).trim()) return fail(`需要 ${prefix}选项文字。`);
      try {
        const option = readOption(line.slice(prefix.length).trim());
        if (option.marked) specialOptions.push(index);
        pos++;
        return option.text;
      } catch (error) { return fail((error as Error).message); }
    });
    questions.push({id, stem, options, specialOptions});
  }
  if (!questions.length) return fail('请添加至少一道题。');
  return {name: title[1].trim(), questions};
}

const samples = [
  ['日常出行', ['平时出门前，你最常用哪种方式确认路线？','提前查好地图','出发时打开导航','凭记忆前往','向熟悉路线的人询问'], ['遇到两条用时相近的路线，你更常选择哪一条？','沿途风景更好的','换乘更少的','自己更熟悉的','临时决定']],
  ['时间安排', ['空出半小时，你通常先做什么？','处理一件小事','稍作休息','读点东西','联系朋友'], ['你习惯怎样记录接下来的安排？','写在纸上','记在日历里','设置提醒','记在心里']],
  ['信息获取', ['想了解一个新话题时，你通常从哪里开始？','读一篇介绍','看视频讲解','向别人请教','自己动手试试'], ['遇到想留存的资料，你常怎样处理？','加入收藏','摘录要点','保存截图','整理进文件夹']],
  ['日常交流', ['约朋友见面时，你习惯怎样商定地点？','提出一个地点','列出几个备选','询问对方偏好','一起看附近的地图'], ['想与朋友分享近况时，你最常用哪种方式？','发文字消息','发语音消息','打电话','约见面聊']],
  ['学习习惯', ['学习一项新技能时，你喜欢怎样开始？','读使用说明','跟着示范做','直接试一遍','请人带着练'], ['学习结束后，你习惯怎样回顾？','整理笔记','做一次练习','讲给别人听','隔天再看']],
  ['休闲选择', ['周末有一段空闲时间，你更想怎样度过？','户外散步','在家阅读','与朋友聚会','做一道菜'], ['散步途中，你更容易留意什么？','沿途植物','建筑街景','来往行人','周围声音']],
  ['整理习惯', ['整理桌面时，你通常从哪里开始？','归拢纸张','清理杂物','收好工具','擦拭桌面'], ['给常用物品选择位置时，你更看重什么？','取用方便','分类清楚','外观整齐','节省空间']],
  ['日常回顾', ['一天结束时，你更常回想哪件事？','完成的工作','有趣的见闻','和别人的谈话','明天的安排'], ['想记下一天里的片段，你喜欢哪种方式？','拍一张照片','写几行文字','录一段声音','画一幅速写']],
] as const;
export const demoBanks: Bank[] = samples.map(([name, ...rows], i) => ({slot: i + 1, name, questions: rows.map(([stem, ...options], j) => ({id: `Q00${j + 1}`, stem, options}))}));
