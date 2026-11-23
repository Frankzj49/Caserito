import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const rutaInicio = (rol) => (rol === 'admin' ? '/admin' : rol === 'caja' ? '/caja' : '/login')

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/login' },
    {
      path: '/login',
      name: 'login',
      component: () => import('../views/LoginView.vue'),
      meta: { publica: true },
    },
    {
      path: '/admin',
      component: () => import('../views/admin/AdminLayout.vue'),
      meta: { rol: 'admin' },
      children: [
        {
          path: '',
          name: 'admin-resumen',
          component: () => import('../views/admin/ResumenView.vue'),
        },
        {
          path: 'productos',
          name: 'admin-productos',
          component: () => import('../views/admin/ProductosView.vue'),
        },
        {
          path: 'categorias',
          name: 'admin-categorias',
          component: () => import('../views/admin/CategoriasView.vue'),
        },
        {
          path: 'proveedores',
          name: 'admin-proveedores',
          component: () => import('../views/admin/ProveedoresView.vue'),
        },
        {
          path: 'cajas',
          name: 'admin-cajas',
          component: () => import('../views/admin/CajasView.vue'),
        },
        {
          path: 'empleados',
          name: 'admin-empleados',
          component: () => import('../views/admin/EmpleadosView.vue'),
        },
        {
          path: 'autorizaciones',
          name: 'admin-autorizaciones',
          component: () => import('../views/admin/AutorizacionesView.vue'),
        },
      ],
    },
    {
      path: '/caja',
      name: 'caja',
      component: () => import('../views/CajaView.vue'),
      meta: { rol: 'caja' },
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

// Guardia de navegación: la interfaz solo guía; la seguridad real son las reglas de Firestore.
router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.esperarListo()

  if (to.meta.publica) {
    return auth.perfil ? rutaInicio(auth.rol) : true
  }
  if (!auth.perfil) return '/login'

  const rolRequerido = to.matched.map((r) => r.meta.rol).find(Boolean)
  if (rolRequerido && rolRequerido !== auth.rol) return rutaInicio(auth.rol)
  return true
})

export default router
