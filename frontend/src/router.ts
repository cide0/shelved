import { watch } from 'vue'
import { createRouter, type Router, type RouterHistory } from 'vue-router'
import LoginPage from './LoginPage.vue'
import { loadUser, user } from './session.ts'
import SignUpPage from './SignUpPage.vue'
import StartPage from './StartPage.vue'

export function createAppRouter(history: RouterHistory): Router {
  const router = createRouter({
    history,
    // All pages need a login, apart from those marked with withoutLogin.
    routes: [
      { path: '/', component: StartPage },
      { path: '/login', component: LoginPage, meta: { withoutLogin: true } },
      { path: '/sign-up', component: SignUpPage, meta: { withoutLogin: true } },
      { path: '/:other(.*)*', redirect: '/' },
    ],
  })

  router.beforeEach(async (to) => {
    await loadUser()
    if (!user.value && !to.meta.withoutLogin) return '/login'
    if (user.value && to.meta.withoutLogin) return '/'
  })

  // After a login or logout, and when the session ends while the app is open.
  watch(user, (now, before) => {
    if (before !== undefined && Boolean(now) !== Boolean(before)) void router.replace(now ? '/' : '/login')
  })

  return router
}
