package com.vaultpace.app.paymentlistener

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationCompat
import java.util.Locale

class PaymentNotificationListenerService : NotificationListenerService() {

    companion object {
        const val CHANNEL_ID = "vaultpace_payment_detector"
        const val CHANNEL_NAME = "VaultPace Payment Detector"

        fun ensureNotificationChannel(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                val existing = manager.getNotificationChannel(CHANNEL_ID)
                if (existing == null) {
                    val channel = NotificationChannel(
                        CHANNEL_ID,
                        CHANNEL_NAME,
                        NotificationManager.IMPORTANCE_HIGH
                    ).apply {
                        description = "Instant notifications for detected UPI and bank payments"
                        enableLights(true)
                        enableVibration(true)
                    }
                    manager.createNotificationChannel(channel)
                }
            }
        }

        fun postActionableNotification(context: Context, item: QueueItem, maskAmounts: Boolean) {
            ensureNotificationChannel(context)
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

            val formattedAmount = if (item.amount % 1.0 == 0.0) {
                item.amount.toLong().toString()
            } else {
                String.format(Locale.US, "%.2f", item.amount)
            }

            val title: String
            val body: String
            val visibility: Int

            if (maskAmounts) {
                title = "VaultPace • New Payment Detected"
                body = "Tap Quick Save or Edit to log securely"
                visibility = NotificationCompat.VISIBILITY_PRIVATE
            } else {
                title = if (item.type == "income") {
                    "Income Detected • +₹$formattedAmount"
                } else {
                    "Expense Detected • ₹$formattedAmount"
                }
                body = "${item.merchant} • Tap Quick Save or Edit"
                visibility = NotificationCompat.VISIBILITY_PUBLIC
            }

            val notifId = item.id.hashCode()

            // Action 1: Quick Save (BroadcastReceiver)
            val quickSaveIntent = Intent(context, PaymentActionReceiver::class.java).apply {
                action = PaymentActionReceiver.ACTION_QUICK_SAVE
                putExtra("pendingId", item.id)
            }
            val quickSavePending = PendingIntent.getBroadcast(
                context,
                notifId * 3 + 1,
                quickSaveIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            // Action 2: Edit & Add (Deep Link Activity)
            val editUri = Uri.parse(
                "vaultpace://add?mode=${item.type}&amount=${item.amount}&note=${Uri.encode(item.merchant)}&bankHint=${Uri.encode(item.bankHint)}&pendingId=${item.id}"
            )
            val editIntent = Intent(Intent.ACTION_VIEW, editUri).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val editPending = PendingIntent.getActivity(
                context,
                notifId * 3 + 2,
                editIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            // Action 3: Ignore (BroadcastReceiver)
            val ignoreIntent = Intent(context, PaymentActionReceiver::class.java).apply {
                action = PaymentActionReceiver.ACTION_IGNORE
                putExtra("pendingId", item.id)
            }
            val ignorePending = PendingIntent.getBroadcast(
                context,
                notifId * 3 + 3,
                ignoreIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            // Content Click: Opens Pending Review Inbox
            val contentUri = Uri.parse("vaultpace://pending")
            val contentIntent = Intent(Intent.ACTION_VIEW, contentUri).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val contentPending = PendingIntent.getActivity(
                context,
                notifId * 3 + 4,
                contentIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val smallIcon = context.applicationInfo.icon.let {
                if (it != 0) it else android.R.drawable.ic_dialog_info
            }

            val builder = NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(smallIcon)
                .setContentTitle(title)
                .setContentText(body)
                .setContentIntent(contentPending)
                .setAutoCancel(true)
                .setVisibility(visibility)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_EVENT)
                .addAction(0, "Quick Save", quickSavePending)
                .addAction(0, "Edit & Add", editPending)
                .addAction(0, "Ignore", ignorePending)

            manager.notify(notifId, builder.build())
        }
    }

    /**
     * Layer 1: Native Android Promo Metadata Filter
     * Inspects sbn.notification and its extras Bundle before any text parsing.
     * Returns true if promotional/marketing metadata signals are detected.
     */
    private fun isPromotionalNotification(sbn: StatusBarNotification): Boolean {
        val notification = sbn.notification ?: return false

        // 1. Promo Category
        if (notification.category == Notification.CATEGORY_PROMO || notification.category == "promo") {
            return true
        }

        val extras = notification.extras
        if (extras != null) {
            // 2. Banner / BigPicture Image Attached
            val hasPicture = extras.containsKey(Notification.EXTRA_PICTURE)
            val hasPictureIcon = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                extras.containsKey(Notification.EXTRA_PICTURE_ICON)
            } else {
                extras.containsKey("android.pictureIcon")
            }
            val isBigPictureTemplate = extras.getString(Notification.EXTRA_TEMPLATE)
                ?.contains("BigPictureStyle", ignoreCase = true) == true

            if (hasPicture || hasPictureIcon || isBigPictureTemplate) {
                return true
            }

            // 3. Countdown Timer / Chronometer
            val showChronometer = extras.getBoolean(Notification.EXTRA_SHOW_CHRONOMETER, false)
            val chronometerCountDown = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                extras.getBoolean(Notification.EXTRA_CHRONOMETER_COUNT_DOWN, false)
            } else {
                extras.getBoolean("android.chronometerCountDown", false)
            }

            if (showChronometer || chronometerCountDown) {
                return true
            }
        }

        // 4. Promotional Channel ID (API 26+)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channelId = notification.channelId?.lowercase(Locale.ROOT)
            if (channelId != null) {
                val promoChannelTerms = listOf(
                    "promo", "promotion", "marketing", "offer", "campaign",
                    "reward", "deal", "engagement", "clevertap", "moengage",
                    "webengage", "onesignal", "braze"
                )
                if (promoChannelTerms.any { channelId.contains(it) }) {
                    return true
                }
            }
        }

        // 5. Promotional Action Buttons
        val actions = notification.actions
        if (actions != null && actions.isNotEmpty()) {
            val promoActionKeywords = listOf(
                "claim", "grab", "avail", "redeem", "shop now", "pay now",
                "buy now", "order now", "book now", "explore", "unlock",
                "spin", "win", "activate", "apply"
            )
            for (action in actions) {
                val actionTitle = action.title?.toString()?.lowercase(Locale.ROOT) ?: continue
                if (promoActionKeywords.any { actionTitle.contains(it) }) {
                    return true
                }
            }
        }

        return false
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        super.onNotificationPosted(sbn)
        if (sbn == null) return

        val pkg = sbn.packageName ?: return
        if (pkg == packageName) return

        // Ignore ongoing notifications or group summaries
        if (sbn.isOngoing || (sbn.notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0) {
            return
        }

        // Check SharedPreferences master toggle & allowed packages
        val prefs = getSharedPreferences("vaultpace_payment_config", Context.MODE_PRIVATE)
        val enabled = prefs.getBoolean("enabled", false)
        if (!enabled) return

        val allowedSet = prefs.getStringSet("allowedPackages", null)
        if (allowedSet != null && allowedSet.isNotEmpty() && !allowedSet.contains(pkg)) {
            return
        }

        // Layer 1: Native Android Promo Metadata Filter (Run BEFORE Parsing Text)
        if (isPromotionalNotification(sbn)) {
            return
        }

        val maskAmounts = prefs.getBoolean("maskLockScreenAmounts", false)

        val extras = sbn.notification.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString() ?: ""
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString() ?: ""

        val parsed = PaymentParser.parse(title, text, bigText, pkg) ?: return

        val store = PendingQueueStore(this)
        val newItem = store.addItem(
            amount = parsed.amount,
            type = parsed.type,
            merchant = parsed.merchant,
            bankHint = parsed.bankHint,
            sourcePackage = pkg,
            rawTitle = title,
            utr = parsed.utr
        ) ?: return // Null returned when duplicate was blocked!

        // Post the 3-Button Actionable Notification
        postActionableNotification(this, newItem, maskAmounts)

        // Notify active React Native context if listening
        PaymentListenerModule.sendEvent("onPaymentDetected", newItem.toJson().toString())
    }
}
