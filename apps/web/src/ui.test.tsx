import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { Sheet } from './ui.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function Demo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button id="opener" onClick={() => setOpen(true)}>Open</button>
      <button id="behind">Behind</button>
      {open && (
        <Sheet onClose={() => setOpen(false)} label="Demo">
          <button id="first-inner">A</button>
          <button id="last-inner">B</button>
        </Sheet>
      )}
    </>
  );
}
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const key = (k: string, shiftKey = false) => act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true, cancelable: true })); });

it('traps Tab, closes on Escape and returns focus to the opener', () => {
  act(() => root.render(<Demo />));
  $('opener').focus();
  act(() => $('opener').click());
  const sheet = document.querySelector('[role="dialog"]') as HTMLElement;
  expect(document.activeElement).toBe(sheet);

  // Shift+Tab from the sheet wraps to the last control; Tab from the last wraps to the first (×).
  key('Tab', true);
  expect(document.activeElement).toBe($('last-inner'));
  key('Tab');
  expect(document.activeElement).toBe(sheet.querySelector('.sheet-x'));
  key('Tab', true);
  expect(document.activeElement).toBe($('last-inner'));

  // Focus that lands behind the sheet is pulled back in.
  act(() => $('behind').focus());
  expect(sheet.contains(document.activeElement)).toBe(true);

  key('Escape');
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(document.activeElement).toBe($('opener'));
});

it('names a sheet by its first heading when no label is given', () => {
  act(() => root.render(<Sheet onClose={() => {}}><h2>Swap Goblet Squat</h2><p>Body</p></Sheet>));
  const sheet = document.querySelector('[role="dialog"]') as HTMLElement;
  const id = sheet.getAttribute('aria-labelledby');
  expect(id).toBeTruthy();
  expect(document.getElementById(id!)?.textContent).toBe('Swap Goblet Squat');
});
