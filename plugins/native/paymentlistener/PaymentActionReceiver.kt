package com.vaultpace.app.paymentlistener

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class PaymentActionReceiver : BroadcastReceiver() {
    companion object {
        const val ACTION_QUICK_SAVE = "com.vaultpace.app.ACTION_QUICK_SAVE"
        const val ACTION_IGNORE = "com.vaultpace.app.ACTION_IGNORE"
    }

    override fun onReceive(context: Context?, intent: Intent?) {
        if (context == null || intent == null) return

        val pendingId = intent.getStringExtra("pendingId") ?: return

        // 1. Cancel Notification immediately
        val notificationManager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        notificationManager.cancel(pendingId.hashCode())

        val store = PendingQueueStore(context)

        when (intent.action) {
            ACTION_QUICK_SAVE -> {
                store.updateStatus(pendingId, "AUTO_APPROVED")
                PaymentListenerModule.sendEvent("onPaymentQuickSaved", pendingId)
            }
            ACTION_IGNORE -> {
                store.updateStatus(pendingId, "DISMISSED")
                PaymentListenerModule.sendEvent("onPaymentDismissed", pendingId)
            }
        }
    }
}
