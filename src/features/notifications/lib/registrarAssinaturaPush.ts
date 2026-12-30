import { supabase } from '@/integrations/supabase/client';

// A.10.94: fonte unica da chave publica VAPID do front. O endpoint criado aqui
// e o que o send-push-notification cifra depois; useWebPushNotifications (tela
// de admin) e usePushSubscription importam desta constante em vez de manter
// copias. O fallback continua enquanto VITE_VAPID_PUBLIC_KEY nao estiver no
// Vercel (A.10.89..A.10.95).
export const VAPID_PUBLIC_KEY =
  import.meta.env.VITE_VAPID_PUBLIC_KEY ||
  'BNqegy2GmfICoO05Urf9cuBPcEBFBUXhZSQQbQUvT0xta8hOQU3iZOwUnLh4ahv0qA5hELrJCkPf7xE4B99psuo';

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray.buffer;
}

/**
 * Garante que este aparelho tenha uma inscricao de push salva em
 * push_subscriptions e devolve se o registro no banco deu certo.
 *
 * Existe porque Notification.requestPermission() sozinho apenas libera o
 * navegador: sem o endpoint salvo o send-push-notification nao tem para onde
 * enviar, e o operador fica com um aviso de "ativado" que nunca entrega nada.
 */
export async function registrarAssinaturaPush(userId: string): Promise<boolean> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return false;
  }

  const registration = await navigator.serviceWorker.ready;
  const existente = await registration.pushManager.getSubscription();
  const subscription =
    existente ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    }));

  const subscriptionJson = subscription.toJSON();
  if (!subscriptionJson.endpoint || !subscriptionJson.keys?.p256dh || !subscriptionJson.keys?.auth) {
    throw new Error('Assinatura de push sem endpoint ou sem chaves');
  }

  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      user_id: userId,
      endpoint: subscriptionJson.endpoint,
      p256dh: subscriptionJson.keys.p256dh,
      auth: subscriptionJson.keys.auth,
    },
    { onConflict: 'user_id,endpoint' },
  );

  return !error;
}