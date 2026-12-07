import { useState, useEffect, useCallback } from 'react'
import axios from 'axios'

// convierte la clave publica VAPID (base64url) al formato que pide el navegador
const urlBase64ToUint8Array = (base64) => {
  const relleno = '='.repeat((4 - (base64.length % 4)) % 4)
  const b64 = (base64 + relleno).replace(/-/g, '+').replace(/_/g, '/')
  const crudo = atob(b64)
  return Uint8Array.from([...crudo].map((c) => c.charCodeAt(0)))
}

const SOPORTADO =
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window

export default function usePush(habilitado) {
  const [activo, setActivo] = useState(false)
  const [cargando, setCargando] = useState(false)

  // al iniciar, revisa si este navegador ya esta suscrito
  useEffect(() => {
    if (!SOPORTADO || !habilitado) return
    navigator.serviceWorker.getRegistration('/sw.js')
      .then((reg) => (reg ? reg.pushManager.getSubscription() : null))
      .then((sub) => setActivo(Boolean(sub)))
      .catch(() => {})
  }, [habilitado])

  // devuelve un texto de error, o '' si todo salio bien
  const activar = useCallback(async () => {
    setCargando(true)
    try {
      const permiso = await Notification.requestPermission()
      if (permiso !== 'granted') return 'Debes permitir las notificaciones en tu navegador.'
      const reg = await navigator.serviceWorker.register('/sw.js')
      await navigator.serviceWorker.ready
      const { data } = await axios.get('/api/push/public-key')
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(data.publicKey),
      })
      await axios.post('/api/push/subscribe', sub.toJSON())
      setActivo(true)
      return ''
    } catch (err) {
      return err.response?.data?.error || 'No se pudieron activar las notificaciones.'
    } finally {
      setCargando(false)
    }
  }, [])

  const desactivar = useCallback(async () => {
    setCargando(true)
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js')
      const sub = reg ? await reg.pushManager.getSubscription() : null
      if (sub) {
        await axios.delete('/api/push/subscribe', { data: { endpoint: sub.endpoint } })
        await sub.unsubscribe()
      }
      setActivo(false)
      return ''
    } catch (err) {
      return err.response?.data?.error || 'No se pudieron desactivar las notificaciones.'
    } finally {
      setCargando(false)
    }
  }, [])

  return { soportado: SOPORTADO, activo, cargando, activar, desactivar }
}