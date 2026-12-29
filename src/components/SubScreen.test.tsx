import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { SubScreen } from './SubScreen';

const toastBottom = () => document.documentElement.style.getPropertyValue('--toast-bottom');

describe('SubScreen bottom actions and the toast', () => {
  it('with bottom buttons, the toast is told to sit above them; cleared on leaving', () => {
    const { unmount } = render(
      <MemoryRouter>
        <SubScreen title="T" actions={<button type="button">Save</button>}>
          <p>body</p>
        </SubScreen>
      </MemoryRouter>,
    );
    expect(toastBottom()).toMatch(/px$/);
    unmount();
    expect(toastBottom()).toBe('');
  });

  it('without bottom buttons nothing is set', () => {
    render(
      <MemoryRouter>
        <SubScreen title="T">
          <p>body</p>
        </SubScreen>
      </MemoryRouter>,
    );
    expect(toastBottom()).toBe('');
  });
});
