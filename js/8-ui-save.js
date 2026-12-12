// 8-ui-save.js — export / import de sauvegarde par code court (boîte de dialogue).
import { Storage } from './3-state.js';

const $ = (id) => document.getElementById(id);

export function bindSaveDialog({ onImported }) {
  const dlg = $('dialog-save'), code = $('save-code'), msg = $('save-msg');
  $('btn-save-io').addEventListener('click', () => { code.value = ''; msg.textContent = ''; dlg.hidden = false; });
  $('btn-save-close').addEventListener('click', () => { dlg.hidden = true; });
  $('btn-save-export').addEventListener('click', () => {
    code.value = Storage.exportCode();
    code.select();
    msg.textContent = 'Code généré : copie-le.';
  });
  $('btn-save-import').addEventListener('click', () => {
    if (Storage.importCode(code.value)) {
      Storage.save();
      msg.textContent = 'Sauvegarde importée !';
      onImported();
    } else {
      msg.textContent = 'Code invalide.';
    }
  });
}
