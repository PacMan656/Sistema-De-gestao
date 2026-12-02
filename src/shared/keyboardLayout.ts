// Teclado ABNT2. Cada tecla é [KeyboardEvent.code, rótulo, largura relativa].
export type TestKey = [code: string, label: string, width?: number];

const keys = (prefix: string, values: string) => [...values].map((value): TestKey => [`${prefix}${value}`, value]);

export const KEYBOARD_ROWS: TestKey[][] = [
  [['Escape', 'Esc'], ...Array.from({ length: 12 }, (_, index): TestKey => [`F${index + 1}`, `F${index + 1}`]), ['PrintScreen', 'PrtSc'], ['ScrollLock', 'ScrLk'], ['Pause', 'Pause']],
  [['Backquote', '\' "'], ...keys('Digit', '1234567890'), ['Minus', '- _'], ['Equal', '= +'], ['Backspace', 'Backspace', 2]],
  [['Tab', 'Tab', 1.5], ...keys('Key', 'QWERTYUIOP'), ['BracketLeft', '´ `'], ['BracketRight', '[ {'], ['Enter', 'Enter', 1.5]],
  [['CapsLock', 'Caps', 1.8], ...keys('Key', 'ASDFGHJKL'), ['Semicolon', 'Ç'], ['Quote', '~ ^'], ['Backslash', '] }']],
  [['ShiftLeft', 'Shift', 1.5], ['IntlBackslash', '\\ |'], ...keys('Key', 'ZXCVBNM'), ['Comma', ', <'], ['Period', '. >'], ['Slash', '; :'], ['IntlRo', '/ ?'], ['ShiftRight', 'Shift', 2]],
  [['ControlLeft', 'Ctrl', 1.5], ['MetaLeft', 'Win'], ['AltLeft', 'Alt'], ['Space', 'Espaço', 6], ['AltRight', 'AltGr'], ['MetaRight', 'Win'], ['ContextMenu', 'Menu'], ['ControlRight', 'Ctrl', 1.5]],
  [['Insert', 'Ins'], ['Home', 'Home'], ['PageUp', 'PgUp'], ['Delete', 'Del'], ['End', 'End'], ['PageDown', 'PgDn'], ['ArrowLeft', '←'], ['ArrowUp', '↑'], ['ArrowDown', '↓'], ['ArrowRight', '→']],
  [['NumLock', 'Num'], ['NumpadDivide', 'Num /'], ['NumpadMultiply', 'Num *'], ['NumpadSubtract', 'Num -'], ['NumpadAdd', 'Num +'], ['NumpadEnter', 'Num Enter'], ['NumpadComma', 'Num .'], ['NumpadDecimal', 'Num ,']],
  Array.from({ length: 10 }, (_, index): TestKey => [`Numpad${index}`, `Num ${index}`]),
];
