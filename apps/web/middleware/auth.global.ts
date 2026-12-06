import { useAuthStore } from '~/stores/auth';
import {
  inferWorkspaceFromPath,
  parseWorkspaceId,
  resolveWorkspaceHome,
  useWorkspaceStore
} from '~/stores/workspace';

export default defineNuxtRouteMiddleware(async (to) => {
  const auth = useAuthStore();
  const workspaceStore = useWorkspaceStore();

  workspaceStore.hydrate();
  await auth.hydrate();

  const queryWorkspace = parseWorkspaceId(to.query.workspace);
  const pathWorkspace = inferWorkspaceFromPath(to.path);

  if (queryWorkspace) {
    workspaceStore.setWorkspace(queryWorkspace);
  } else if (pathWorkspace) {
    workspaceStore.setWorkspace(pathWorkspace);
  }

  const isPublicLanding = to.path === '/';
  const isLoginPage = to.path === '/login';

  if (!auth.isAuthenticated) {
    if (isPublicLanding || isLoginPage) {
      return;
    }
    const targetWorkspace = queryWorkspace ?? pathWorkspace ?? workspaceStore.current;
    return navigateTo(`/login?workspace=${targetWorkspace}`);
  }

  // Izinkan user yang sudah login (termasuk Remember Me 30 hari) tetap membuka halaman Company Profile (/)
  if (isPublicLanding) {
    return;
  }

  if (isLoginPage) {
    const targetWorkspace = queryWorkspace ?? workspaceStore.current;
    workspaceStore.setWorkspace(targetWorkspace);
    return navigateTo(resolveWorkspaceHome(targetWorkspace));
  }
});
