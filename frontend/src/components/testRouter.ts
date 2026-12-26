// Used only by the tests: a router for links, in which every address exists and shows nothing.
import { createMemoryHistory, createRouter } from 'vue-router'

export const createTestRouter = () =>
  createRouter({ history: createMemoryHistory(), routes: [{ path: '/:any(.*)*', component: { render: () => null } }] })
