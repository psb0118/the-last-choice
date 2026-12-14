import test from 'node:test';
import assert from 'node:assert/strict';
import { createModalController } from '../src/ui.ts';

function fakePanel() {
  const classes = new Set();
  return {
    classes,
    classList: {
      add(name) { classes.add(name); },
      remove(name) { classes.delete(name); }
    }
  };
}

test('opening a modal hides every other modal', () => {
  const names = ['intro','inspect','puzzle','sleep','dialogue','notebook','choice','pause','story'];
  const panels = Object.fromEntries(names.map(name => [name, fakePanel()]));
  const modal = createModalController(panels);
  modal.setModal('notebook');
  assert.equal(panels.notebook.classes.has('hidden'), false);
  for (const name of names.filter(name => name !== 'notebook')) {
    assert.equal(panels[name].classes.has('hidden'), true, `${name} should be hidden`);
  }
  modal.setModal('pause');
  assert.equal(panels.pause.classes.has('hidden'), false);
  assert.equal(panels.notebook.classes.has('hidden'), true);
});

test('closing a stale modal cannot close the currently active modal', () => {
  const names = ['intro','inspect','puzzle','sleep','dialogue','notebook','choice','pause','story'];
  const panels = Object.fromEntries(names.map(name => [name, fakePanel()]));
  const modal = createModalController(panels);
  modal.setModal('choice');
  modal.close('notebook');
  assert.equal(modal.getActive(), 'choice');
  assert.equal(panels.choice.classes.has('hidden'), false);
});
