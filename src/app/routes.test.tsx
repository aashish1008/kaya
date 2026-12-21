import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { routes } from './routes';

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

describe('tab routes', () => {
  it.each([
    ['/', 'Today', 'Today'],
    ['/plan', 'Your plan', 'Plan'],
    ['/food', 'Food', 'Food'],
    ['/progress', 'Progress', 'Progress'],
    ['/me', 'Goals', 'Me'],
  ])('%s shows header "%s" with the %s tab active', (path, header, tab) => {
    renderAt(path);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(header);
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: tab })).toHaveAttribute('aria-current', 'page');
  });

  it('shows the five tabs in order', () => {
    renderAt('/');
    const links = within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['Today', 'Plan', 'Food', 'Progress', 'Me']);
  });

  it('navigates between tabs', async () => {
    const router = renderAt('/');
    await userEvent.click(screen.getByRole('link', { name: 'Food' }));
    expect(router.state.location.pathname).toBe('/food');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Food');
  });

  it('redirects unknown paths to Today', () => {
    const router = renderAt('/nope');
    expect(router.state.location.pathname).toBe('/');
  });
});
