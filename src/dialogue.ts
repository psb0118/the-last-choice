export type NpcDialogueBodyInput = {
  baseBody: string;
  branchLine: string;
  memoryLines?: readonly string[];
};

/** Keeps each NPC exchange focused on one branch and at most two unique memory lines. */
export function composeNpcDialogueBody(input: NpcDialogueBodyInput): string {
  const lines: string[] = [];
  const add = (value: string | undefined) => {
    const trimmed = value?.trim();
    if (!trimmed || lines.includes(trimmed)) return;
    lines.push(trimmed);
  };
  add(input.baseBody);
  add(input.branchLine);
  let memoryCount = 0;
  for (const line of input.memoryLines ?? []) {
    const before = lines.length;
    add(line);
    if (lines.length > before) memoryCount += 1;
    if (memoryCount >= 2) break;
  }
  return lines.join('\n\n');
}
