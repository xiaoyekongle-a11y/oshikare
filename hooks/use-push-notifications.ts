"use client"

import { useState, useEffect, useCallback } from "react"
import { createClient } from "@/lib/supabase/client"

type PermissionState = "default" | "granted" | "denied"

export function usePushNotifications() {
  const [permission, setPermission] = useState<PermissionState>("default")
  const [isSubscribed, setIsSubscribed] = useState(false)
  const [isSupported, setIsSupported] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    // Check if push notifications are supported
    const supported = 
      typeof window !== "undefined" && 
      "serviceWorker" in navigator && 
      "PushManager" in window &&
      "Notification" in window

    setIsSupported(supported)

    if (supported) {
      setPermission(Notification.permission as PermissionState)
      checkSubscription()
    }
  }, [])

  const checkSubscription = async () => {
    try {
      const registration = await navigator.serviceWorker.ready
      const subscription = await registration.pushManager.getSubscription()
      setIsSubscribed(!!subscription)
    } catch (error) {
      console.error("Error checking subscription:", error)
    }
  }

  const subscribe = useCallback(async () => {
    if (!isSupported) return { success: false, error: "Push notifications not supported" }

    setIsLoading(true)

    try {
      // Request permission
      const result = await Notification.requestPermission()
      setPermission(result as PermissionState)

      if (result !== "granted") {
        return { success: false, error: "Permission denied" }
      }

      // Get service worker registration
      const registration = await navigator.serviceWorker.ready

      // Get VAPID public key from environment
      const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
      if (!vapidPublicKey) {
        return { success: false, error: "VAPID key not configured" }
      }

      // Subscribe to push notifications
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      })

      // Save subscription to database
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()

      if (!user) {
        return { success: false, error: "Not authenticated" }
      }

      const subscriptionJson = subscription.toJSON()
      
      const { error } = await supabase
        .from("push_subscriptions")
        .upsert({
          user_id: user.id,
          endpoint: subscriptionJson.endpoint,
          p256dh: subscriptionJson.keys?.p256dh,
          auth: subscriptionJson.keys?.auth,
        }, {
          onConflict: "user_id,endpoint"
        })

      if (error) throw error

      setIsSubscribed(true)
      return { success: true }
    } catch (error) {
      console.error("Error subscribing to push:", error)
      return { success: false, error: "Failed to subscribe" }
    } finally {
      setIsLoading(false)
    }
  }, [isSupported])

  const unsubscribe = useCallback(async () => {
    if (!isSupported) return { success: false, error: "Push notifications not supported" }

    setIsLoading(true)

    try {
      const registration = await navigator.serviceWorker.ready
      const subscription = await registration.pushManager.getSubscription()

      if (subscription) {
        // Remove from database
        const supabase = createClient()
        const { data: { user } } = await supabase.auth.getUser()

        if (user) {
          await supabase
            .from("push_subscriptions")
            .delete()
            .eq("user_id", user.id)
            .eq("endpoint", subscription.endpoint)
        }

        // Unsubscribe from push
        await subscription.unsubscribe()
      }

      setIsSubscribed(false)
      return { success: true }
    } catch (error) {
      console.error("Error unsubscribing from push:", error)
      return { success: false, error: "Failed to unsubscribe" }
    } finally {
      setIsLoading(false)
    }
  }, [isSupported])

  return {
    permission,
    isSubscribed,
    isSupported,
    isLoading,
    subscribe,
    unsubscribe,
  }
}

// Helper function to convert VAPID key
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/")

  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}
