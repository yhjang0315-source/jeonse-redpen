// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { RegistryGuide } from './RegistryGuide';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('explains the size limit without uploading a PDF over 4MB', () => {
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  const { container } = render(<RegistryGuide address="a" contractName="" onDone={() => {}} />);
  const file = new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'r.pdf', { type: 'application/pdf' });
  fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [file] } });
  expect(screen.getByText(/4MB 이하 PDF만/)).toBeTruthy();
  expect(fetchMock).not.toHaveBeenCalled();
});
