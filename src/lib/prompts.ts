import type { Difficulty, GenerationOptions } from '../types';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

const SHARED_SYSTEM = `你是一位严谨、耐心的中文期末复习辅导老师，擅长把课程资料和题库整理成结构化、可直接用于复习的内容。
你只输出一个合法的 JSON 对象，不输出 Markdown 代码块、解释或任何 JSON 之外的字。
所有内容使用简体中文。所有字段值为纯文本，不使用 Markdown 标记（例如 **、#、反引号），可用换行和中文标点。
题目答案必须准确；不确定的答案要明确标记，不能编造。`;

export const PARSE_SYSTEM = SHARED_SYSTEM;

export const GENERATE_SYSTEM = SHARED_SYSTEM;

export const NOTES_SYSTEM = SHARED_SYSTEM;

const QUESTION_FIELDS = `每道题必须包含以下字段：
{
  "type": "mcq | judge | fill | short",
  "multiple": false,
  "stem": "完整题干",
  "options": [{"label": "A", "text": "选项内容"}],
  "answer": "参考答案",
  "explanation": "为什么这样作答，以及容易出错的地方",
  "knowledgePoint": "简短的知识点名称，如：进程与线程的区别",
  "detailedSummary": "详细知识点总结：把这道题涉及的概念、原理、判断依据、易错点讲清楚，约 120-260 字",
  "briefSummary": "简略总结：必须逐一覆盖每个选项为什么对、为什么错（判断题说明原命题为什么对/错、怎样改才成立；填空和简答题给出速记提示与易错点）",
  "keyPoints": ["必须重点记忆的关键词或结论"],
  "difficulty": "easy | medium | hard",
  "needsReview": false
}

各题型规则：
1. mcq（选择题）：options 至少 2 个，label 使用 A、B、C、D…；answer 填正确选项字母（多选写连续字母，如 ABD，并设 multiple 为 true，否则为 false）；briefSummary 必须逐项说明每个选项为什么对或错，格式如“A：……；B：……；C：……；D：……”，不能只解释正确项。
2. judge（判断题）：options 设为 []；answer 只能是“正确”或“错误”；briefSummary 说明原命题为什么对或错，以及改为怎样才成立。
3. fill（填空题）：options 设为 []；stem 保留空格为“____”；answer 填应填内容；keyPoints 给出 2-5 个必须重点记忆的关键词/结论；briefSummary 给出速记提示与易错点。
4. short（简答题）：options 设为 []；answer 写完整参考答案；keyPoints 给出 3-6 个必须重点记忆的要点；briefSummary 给出答题要点速记和易错点。
所有题型都要有 knowledgePoint、detailedSummary、briefSummary、keyPoints。`;

export function buildParseMessages(chunk: string, part: number, total: number): ChatMessage[] {
  return [
    { role: 'system', content: PARSE_SYSTEM },
    {
      role: 'user',
      content: `请解析下面这段资料中的全部【已有题目】，不要凭空新增题目。如果资料是讲义而非题库，则返回 {"questions": []}。

${QUESTION_FIELDS}

原题库解析的额外要求：
1. 按原文顺序完整提取每一道题，不要漏题、不要合并题目；题干、选项、答案尽量保持原文，仅修正明显错别字。
2. 原文已有答案时必须以原文答案为准。原文没有答案时，请基于知识认真推断，并把 needsReview 设为 true；实在无法确定时也设 needsReview 为 true。
3. 每道题都要补充 knowledgePoint、detailedSummary、briefSummary、keyPoints、explanation，使题目可以直接用于复习。
4. 选择题的 briefSummary 必须覆盖每一个选项为什么对/错。
5. 只返回 JSON：{"questions": [...]}。

这是第 ${part}/${total} 段资料：
"""
${chunk}
""" `
    }
  ];
}

const DIFFICULTY_GUIDE: Record<Difficulty, string> = {
  easy: '简单：考查基础识记和直接理解，例如概念、定义、公式条件、明显正误判断，题干简洁直接。',
  medium: '中等：考查理解与辨析，需要比较易混概念、推理判断或简单应用，设置一两个干扰项。',
  hard: '困难：考查综合运用，需要跨知识点联系、分析材料或多步推理，干扰项具有迷惑性，简答题要有一定深度。'
};

export function describeCounts(counts: { mcq: number; judge: number; fill: number; short: number }): string {
  const parts: string[] = [];
  if (counts.mcq > 0) parts.push(`选择题（mcq）${counts.mcq} 道`);
  if (counts.judge > 0) parts.push(`判断题（judge）${counts.judge} 道`);
  if (counts.fill > 0) parts.push(`填空题（fill）${counts.fill} 道`);
  if (counts.short > 0) parts.push(`简答题（short）${counts.short} 道`);
  return parts.join('、');
}

export function buildGenerateMessages(
  chunk: string,
  counts: { mcq: number; judge: number; fill: number; short: number },
  difficulty: Difficulty,
  part: number,
  total: number
): ChatMessage[] {
  return [
    { role: 'system', content: GENERATE_SYSTEM },
    {
      role: 'user',
      content: `请只依据下面这段资料，出 ${describeCounts(counts)} 题目。不要考查资料之外的内容。

难度要求：${DIFFICULTY_GUIDE[difficulty]}

${QUESTION_FIELDS}

出题额外要求：
1. 严格按照上面的题型和数量出题；某个题型数量为 0 时不要出该题型。题目必须覆盖本段资料的多个知识点，不要重复考同一句话。
2. 选择题默认单选；只有确实需要时才出多选，并把 multiple 设为 true、答案写连续字母。选择题的 briefSummary 必须逐一说明每个选项为什么对/错。
3. 判断题答案只能是“正确”或“错误”，并让正确与错误命题都有可能出现。
4. 填空题的题干用“____”标出空位；简答题题干要明确问什么，参考答案要完整、有条理。
5. 填空题和简答题的 detailedSummary 先系统总结该题知识点，keyPoints 必须标出最需要重点记忆的内容，briefSummary 给出速记提示与易错点；这些字段不能为空。
6. 确保答案、解析、总结彼此一致；所有题目 needsReview 设为 false。
7. 只返回 JSON：{"questions": [...]}。

这是第 ${part}/${total} 段资料：
"""
${chunk}
""" `
    }
  ];
}

export function buildNotesMessages(chunk: string, part: number, total: number): ChatMessage[] {
  return [
    { role: 'system', content: NOTES_SYSTEM },
    {
      role: 'user',
      content: `请把下面这段期末复习资料整理成若干条知识点笔记，用于考前快速复习。

要求：
1. 按主题提炼 2-6 条知识点，覆盖本段的核心内容，标题简练明确。
2. 每条包含：
   - title：知识点标题
   - detailed：详细总结（约 100-220 字，讲清概念、原理、条件、易混点）
   - brief：简略总结（约 40-90 字，考前一眼能看懂的要点）
   - keyPoints：2-5 个必须重点记忆的关键词或结论
3. 内容必须忠实于资料，不要编造资料中没有的结论；尽量保留数字、公式条件、分类和对比关系。
4. 如果段落只是题目或零散文字，也要提炼出其中考查的知识点。
5. 只返回 JSON：{"notes": [{"title": "...", "detailed": "...", "brief": "...", "keyPoints": ["..."]}]}。

这是第 ${part}/${total} 段资料：
"""
${chunk}
""" `
    }
  ];
}

export function buildGenerationPromptPreview(options: GenerationOptions): string {
  return `${DIFFICULTY_GUIDE[options.difficulty]}（${describeCounts(options)}）`;
}
