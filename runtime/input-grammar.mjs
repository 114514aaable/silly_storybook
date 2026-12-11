/**
 * 输入语法：用前缀明确"这是命令 / 动作 / 台词"，不靠模型猜。
 *
 *   .go  region.saltport          移动（直接走命令）
 *   .use item.bronze_key on place.bar   使用物品（命令）
 *   .talk npc.innkeeper 今晚不太平？     对话（命令 + 文本）
 *   .do  我推门进去。              明确是动作（交给观察者）
 *   .say 今晚不太平？              明确是台词（交给观察者）
 *   普通文本                      模糊，交给观察者自己判断
 *
 * 目的：常用操作零模型成本；自由输入也带上 mode，减少歧义。
 */

const COMMAND = /^\.(go|use|talk|do|say)\b\s*([\s\S]*)$/i;

export function parseInput(raw) {
  const text = String(raw ?? '').trim();
  if (text === '') return { kind: 'empty' };

  const match = COMMAND.exec(text);
  if (!match) return { kind: 'free', mode: 'auto', text };

  const verb = match[1].toLowerCase();
  const rest = match[2].trim();

  switch (verb) {
    case 'go': {
      if (rest === '') return { kind: 'error', message: '.go 后面要写地点 id，例如 .go region.saltport' };
      return { kind: 'command', command: { kind: 'move', to: rest } };
    }

    case 'use': {
      const parts = rest.split(/\s+on\s+/i);
      const itemId = (parts[0] ?? '').trim();
      if (itemId === '') return { kind: 'error', message: '.use 需要物品 id，例如 .use item.bronze_key on place.bar' };
      const command = { kind: 'use', targetId: itemId };
      return { kind: 'command', command };
    }

    case 'talk': {
      const [npcId, ...tail] = rest.split(/\s+/);
      if (!npcId) return { kind: 'error', message: '.talk 需要 NPC id，例如 .talk npc.innkeeper 今晚不太平？' };
      return { kind: 'command', command: { kind: 'talk', npcId }, text: tail.join(' ') || null };
    }

    case 'do':
      return rest === ''
        ? { kind: 'error', message: '.do 后面写你要做的动作' }
        : { kind: 'free', mode: 'action', text: rest };

    case 'say':
      return rest === ''
        ? { kind: 'error', message: '.say 后面写你要说的话' }
        : { kind: 'free', mode: 'speech', text: rest };

    default:
      return { kind: 'free', mode: 'auto', text };
  }
}
