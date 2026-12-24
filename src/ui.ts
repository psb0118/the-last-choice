export type ActiveModal = 'none' | 'intro' | 'inspect' | 'puzzle' | 'sleep' | 'dialogue' | 'notebook' | 'choice' | 'pause' | 'settings' | 'story';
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

export function mountGameUI(app: HTMLElement, debugMarkup: string): void {
  app.innerHTML = `
  <div id="game">
    <div id="vignette"></div>
    <div id="topline"><span>THE LAST CHOICE</span><span id="day-hud">DAY 01 / 10</span></div><div id="mission-hud">오늘의 임무를 확인하라</div>
    <div id="crosshair"></div>
    <div id="prompt"></div>
    <div id="message" aria-live="polite"></div>
    ${debugMarkup}
    <div id="intro" class="panel">
      <p class="eyebrow">A PSYCHOLOGICAL HORROR EXPERIENCE</p>
      <h1>THE LAST<br><em>CHOICE</em></h1>
      <p class="intro-copy">모든 선택에는 흔적이 남는다.</p>
      <p class="intro-details">열흘 동안 방과 복도, 기록실을 조사해. 매일 임무를 완료하고 마지막 날엔 여덟 가지 핵심 흔적을 모아.</p>
      <button id="start">게임 시작</button>
      <p class="controls">WASD 이동 <span>·</span> 마우스 시점 <span>·</span> E 조사 <span>·</span> N 진행도 <span>·</span> ESC 일시정지</p>
      <p class="platform-note">키보드와 마우스가 필요한 PC 브라우저 게임입니다. 모바일 조작은 지원하지 않습니다. 진행 상황은 현재 브라우저에 저장됩니다.</p>
    </div>
    <div id="inspect" class="panel hidden"><p class="eyebrow">OBSERVATION</p><h2 id="inspect-title"></h2><p id="inspect-copy"></p><button id="close-inspect">닫기</button></div>
    <div id="puzzle" class="panel hidden"><p class="eyebrow">OBSERVATION / LOCK</p><h2>세 자리 숫자를 입력하라</h2><p>방에서 찾은 단서를 조합해 문을 열어야 한다.</p><input id="puzzle-code" inputmode="numeric" maxlength="3" autocomplete="off" placeholder="___" /><p id="puzzle-feedback" aria-live="polite"></p><div class="choice-buttons"><button id="puzzle-submit">확인</button><button id="puzzle-close" class="secondary">돌아가기</button></div></div>
    <div id="sleep" class="panel hidden"><p class="eyebrow">NIGHT CHECK</p><h2 id="sleep-title"></h2><p id="sleep-copy"></p><div id="anomaly-report" class="anomaly-report hidden"><p class="eyebrow">NIGHT REPORT</p><p id="anomaly-report-copy">오늘 공간에서 평소와 다른 물리적 변화를 보았는가?</p><div class="choice-buttons" role="group" aria-label="오늘의 이상 보고"><button id="anomaly-clear" class="secondary" type="button" aria-pressed="false">이상 없음</button><button id="anomaly-flagged" type="button" aria-pressed="false">이상 있음</button></div><p id="anomaly-report-status" class="anomaly-report-status" aria-live="polite"></p></div><div id="day-choice-options" class="choice-buttons"></div><button id="sleep-action">잠들기</button></div>
    <div id="dialogue" class="panel hidden"><p class="eyebrow">A VOICE OUTSIDE</p><h2 id="dialogue-speaker">문밖의 사람</h2><p id="dialogue-copy" aria-live="polite"></p><button id="dialogue-next">다음</button></div>
    <div id="notebook" class="panel hidden"><p class="eyebrow">PROGRESS</p><h2>진행도</h2><p id="notebook-progress">오늘 임무 0/2 · 핵심 흔적 0/8</p><div class="progress-track" aria-hidden="true"><div id="notebook-progress-fill"></div></div><ul id="notebook-list"></ul><button id="notebook-close">닫기</button></div>
    <div id="notebook-toggle" class="notebook-toggle" aria-hidden="true">[N] 진행도</div>
    <div id="choice" class="panel hidden"><p class="eyebrow">YOUR DECISION</p><h2>그 사람이 당신을 바라본다.</h2><p>잠깐의 침묵 끝에, 대답을 기다리는 듯하다.</p><p id="choice-hesitation" aria-live="polite"></p><div class="choice-buttons"><button id="choose-help">무슨 일이 있었는지 묻는다</button><button id="choose-leave" class="secondary">문을 닫고 물러난다</button></div></div>
    <div id="pause" class="panel hidden"><p class="eyebrow">PAUSED</p><h2>잠시 멈춤</h2><p id="pause-whisper" class="pause-whisper">잠깐 멈춰도, 복도는 그대로 있다.</p><div class="choice-buttons"><button id="resume">계속하기</button><button id="settings-open" class="secondary">설정</button></div></div>
    <div id="settings" class="panel hidden"><p class="eyebrow">GAME SETTINGS</p><h2>게임 설정</h2><div class="settings-row"><label for="settings-quality">그래픽 품질</label><select id="settings-quality"><option value="performance">저사양 · 성능 우선</option><option value="balanced">균형 · 그림자 켜기</option></select></div><div class="settings-row"><label for="settings-sensitivity">마우스 감도 <output id="settings-sensitivity-value">0.0022</output></label><input id="settings-sensitivity" type="range" min="0.001" max="0.004" step="0.0001" value="0.0022" /></div><div class="settings-row"><label for="settings-fov">시야각 <output id="settings-fov-value">58°</output></label><input id="settings-fov" type="range" min="50" max="72" step="1" value="58" /></div><p class="settings-note">설정은 자동 저장되며 다음 방문에도 유지된다. 저사양 모드는 그림자를 끄고 렌더링 해상도를 낮춰 프레임을 확보한다.</p><button id="settings-back" class="secondary">뒤로</button></div>
    <div id="story" class="panel hidden"><p class="eyebrow" id="story-eyebrow">THE LAST CHOICE</p><h2 id="story-title"></h2><p id="story-copy"></p><div class="choice-buttons" id="story-options"></div><button id="story-next" class="hidden">계속</button></div>
    <div id="footer"><span>W A S D 이동</span><span>E 조사</span><span>N 진행도</span></div>
  </div>`;
}
