export type NpcDialogueBodyInput = {
 step:number; baseBody:string; branchLine:string; conversationLine?:string; patternLine?:string; repetitionLine?:string;
 previousRunLine?:string; replyLine?:string; consistencyLine?:string; claimLine?:string; orderLine?:string; habitLine?:string; maintenanceLine?:string;
 openingLine?:string; choiceLine?:string; attentionLine?:string; lastChoiceLine?:string; recordLine?:string; actionLine?:string; finalLine?:string;
};
/** Keeps each NPC exchange focused on a small number of relevant memories. */
export function composeNpcDialogueBody(input:NpcDialogueBodyInput):string {
 const lines:string[]=[];
 const add=(value:string|undefined)=>{if(value?.trim()) lines.push(value.trim());};
 add(input.baseBody); add(input.branchLine);
 if(input.step===0) { add(input.previousRunLine || input.replyLine); add(input.openingLine); add(input.choiceLine); }
 else if(input.step===1) { add(input.repetitionLine || input.patternLine || input.conversationLine); add(input.consistencyLine || input.claimLine || input.orderLine || input.habitLine || input.actionLine || input.recordLine || input.attentionLine); }
 else { add(input.repetitionLine || input.patternLine || input.conversationLine); add(input.claimLine || input.orderLine || input.maintenanceLine || input.consistencyLine || input.habitLine); add(input.finalLine); }
 return lines.join('\n\n');
}
