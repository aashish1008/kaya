import { RouterProvider, createBrowserRouter } from 'react-router';
import { routes } from './routes';
import { UpdatePrompt } from '../pwa/UpdatePrompt';

// import.meta.env.BASE_URL is '/kaya/'; the router wants it without the trailing slash.
const router = createBrowserRouter(routes, {
  basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/',
});

export function App() {
  return (
    <>
      <RouterProvider router={router} />
      <UpdatePrompt />
    </>
  );
}
