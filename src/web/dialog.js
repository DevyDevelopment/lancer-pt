// Alert.alert for the web: same arguments, drawn as an in-page dialog.
// Alerts queue up, so one opened from another's button isn't lost.
import { COLORS } from '../constants/theme';

const queue = [];
let open = false;

export function showDialog(title, message, buttons, options) {
  queue.push({ title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }], options });
  if (!open) next();
}

function next() {
  const item = queue.shift();
  if (!item) return;
  open = true;
  const returnFocus = document.activeElement;
  const { title, message, buttons, options } = item;

  const backdrop = el('div', {
    position: 'fixed', inset: '0', zIndex: '9999', display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: '24px', background: COLORS.overlay, fontFamily: 'system-ui, -apple-system, sans-serif',
  });
  const box = el('div', {
    width: '100%', maxWidth: '340px', maxHeight: '100%', overflowY: 'auto', boxSizing: 'border-box',
    padding: '20px', borderRadius: '16px', background: COLORS.surfaceAlt, border: `1px solid ${COLORS.border}`,
  });
  box.setAttribute('role', 'alertdialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', String(title || message || 'Alert'));
  if (title) box.append(el('div', { color: COLORS.text, fontSize: '18px', fontWeight: '700' }, title));
  if (message) {
    box.append(el('div', {
      color: COLORS.textMuted, fontSize: '15px', lineHeight: '1.45', marginTop: '8px', whiteSpace: 'pre-wrap',
    }, message));
  }

  const row = el('div', {
    display: 'flex', flexDirection: buttons.length > 2 ? 'column' : 'row', gap: '10px', marginTop: '20px',
  });
  const close = (callback) => {
    document.removeEventListener('keydown', onKey, true);
    backdrop.remove();
    open = false;
    returnFocus?.focus?.();
    callback?.();
    if (!open) next();
  };
  buttons.forEach((b) => {
    const quiet = b.style === 'cancel';
    const button = el('button', {
      flex: '1', minHeight: '46px', padding: '10px 14px', borderRadius: '12px', border: 'none', cursor: 'pointer',
      fontFamily: 'inherit', fontSize: '16px', fontWeight: '600',
      color: quiet ? COLORS.text : COLORS.background,
      background: quiet ? COLORS.border : b.style === 'destructive' ? COLORS.danger : COLORS.primary,
    }, b.text || 'OK');
    button.type = 'button';
    button.addEventListener('click', () => close(b.onPress));
    row.append(button);
  });
  box.append(row);

  // Escape and backdrop taps pick the cancel button, or dismiss when the caller allows it.
  const cancel = buttons.find(b => b.style === 'cancel');
  const dismiss = () => {
    if (cancel) close(cancel.onPress);
    else if (options?.cancelable) close(options.onDismiss);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') dismiss();
    if (e.key === 'Tab') {
      const all = [...row.children];
      const i = all.indexOf(document.activeElement);
      e.preventDefault();
      all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
    }
  };
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) dismiss(); });
  document.addEventListener('keydown', onKey, true);
  backdrop.append(box);
  document.body.append(backdrop);
  row.lastChild.focus({ preventScroll: true });
}

function el(tag, style, text) {
  const node = document.createElement(tag);
  Object.assign(node.style, style);
  if (text != null) node.textContent = String(text);
  return node;
}
