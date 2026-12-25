import { watch } from 'vue'
import { createRouter, type Router, type RouterHistory } from 'vue-router'
import LoginPage from './LoginPage.vue'
import { loadUser, user } from './session.ts'
import ShelfPage from './ShelfPage.vue'
import SignUpPage from './SignUpPage.vue'

export function createAppRouter(history: RouterHistory): Router {
  const router = createRouter({
    history,
    // All pages need a login, apart from those marked with withoutLogin.
    routes: [
      { path: '/shelf/:id', component: ShelfPage },
      { path: '/login', component: LoginPage, meta: { withoutLogin: true } },
      { path: '/sign-up', component: SignUpPage, meta: { withoutLogin: true } },
      // Never shown itself, as the check below leads all other addresses to the own shelf.
      { path: '/:other(.*)*', component: ShelfPage },
    ],
  })

  router.beforeEach(async (to) => {
    await loadUser()
    if (!user.value) return to.meta.withoutLogin ? true : '/login'
    // The number stays the same when the user gets a new name.
    const ownShelf = `/shelf/${user.value.id}`
    if (to.path !== ownShelf) return ownShelf
  })

  // After a login or logout, and when the session ends while the app is open.
  watch(user, (now, before) => {
    if (before !== undefined && Boolean(now) !== Boolean(before)) void router.replace(now ? '/' : '/login')
  })

  return router
}
