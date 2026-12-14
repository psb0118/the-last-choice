export type ActiveModal = 'none' | 'intro' | 'inspect' | 'puzzle' | 'sleep' | 'dialogue' | 'notebook' | 'choice' | 'pause' | 'story';
export function createModalController(panels: Record<Exclude<ActiveModal, 'none'>, HTMLElement>) {
  let active: ActiveModal = 'none';
  function setModal(target: ActiveModal) {
    for (const panel of Object.values(panels)) panel.classList.add('hidden');
    if (target !== 'none') panels[target].classList.remove('hidden');
    active = target;
  }
  function close(target: Exclude<ActiveModal, 'none'>) {
    if (active === target) setModal('none');
  }
  return { setModal, close, getActive: () => active };
}
