package com.vaultpace.app.paymentlistener

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import org.json.JSONObject

class PaymentListenerModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    init {
        companionReactContext = reactContext
    }

    override fun getName(): String = "PaymentListenerModule"

    companion object {
        private var companionReactContext: ReactApplicationContext? = null

        fun sendEvent(eventName: String, params: Any?) {
            try {
                companionReactContext
                    ?.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                    ?.emit(eventName, params)
            } catch (_: Exception) {}
        }
    }

    @ReactMethod
    fun isNotificationAccessGranted(promise: Promise) {
        try {
            val contentResolver = reactApplicationContext.contentResolver
            val enabledListeners = Settings.Secure.getString(contentResolver, "enabled_notification_listeners")
            val packageName = reactApplicationContext.packageName
            val isGranted = enabledListeners != null && enabledListeners.contains(packageName)
            promise.resolve(isGranted)
        } catch (e: Exception) {
            promise.reject("ERR_CHECK_PERMISSION", e.message)
        }
    }

    @ReactMethod
    fun openNotificationAccessSettings() {
        try {
            val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK
            }
            reactApplicationContext.startActivity(intent)
        } catch (_: Exception) {
            openAppDetailsSettings()
        }
    }

    @ReactMethod
    fun openAppDetailsSettings() {
        try {
            val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.parse("package:${reactApplicationContext.packageName}")
                flags = Intent.FLAG_ACTIVITY_NEW_TASK
            }
            reactApplicationContext.startActivity(intent)
        } catch (_: Exception) {}
    }

    @ReactMethod
    fun openBatteryOptimizationSettings() {
        try {
            val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
            } else {
                Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    data = Uri.parse("package:${reactApplicationContext.packageName}")
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
            }
            reactApplicationContext.startActivity(intent)
        } catch (_: Exception) {
            openAppDetailsSettings()
        }
    }

    @ReactMethod
    fun setConfig(configJson: String, promise: Promise) {
        try {
            val json = JSONObject(configJson)
            val prefs = reactApplicationContext.getSharedPreferences("vaultpace_payment_config", Context.MODE_PRIVATE)
            val editor = prefs.edit()

            if (json.has("enabled")) {
                editor.putBoolean("enabled", json.getBoolean("enabled"))
            }
            if (json.has("maskLockScreenAmounts")) {
                editor.putBoolean("maskLockScreenAmounts", json.getBoolean("maskLockScreenAmounts"))
            }
            if (json.has("allowedPackages")) {
                val array = json.getJSONArray("allowedPackages")
                val set = HashSet<String>()
                for (i in 0 until array.length()) {
                    set.add(array.getString(i))
                }
                editor.putStringSet("allowedPackages", set)
            }
            editor.apply()
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("ERR_SET_CONFIG", e.message)
        }
    }

    @ReactMethod
    fun getPendingItems(promise: Promise) {
        try {
            val store = PendingQueueStore(reactApplicationContext)
            val json = store.getActivePendingAndApprovedJson()
            promise.resolve(json)
        } catch (e: Exception) {
            promise.reject("ERR_GET_PENDING", e.message)
        }
    }

    @ReactMethod
    fun removePendingItem(id: String, promise: Promise) {
        try {
            val store = PendingQueueStore(reactApplicationContext)
            val success = store.removeItem(id)
            promise.resolve(success)
        } catch (e: Exception) {
            promise.reject("ERR_REMOVE_PENDING", e.message)
        }
    }

    @ReactMethod
    fun clearAllPending(promise: Promise) {
        try {
            val store = PendingQueueStore(reactApplicationContext)
            val success = store.clearAll()
            promise.resolve(success)
        } catch (e: Exception) {
            promise.reject("ERR_CLEAR_PENDING", e.message)
        }
    }

    @ReactMethod
    fun simulateTestNotification(title: String, text: String, pkg: String, promise: Promise) {
        try {
            val parsed = PaymentParser.parse(title, text, "", pkg)
            if (parsed == null) {
                promise.resolve(false)
                return
            }

            val store = PendingQueueStore(reactApplicationContext)
            val newItem = store.addItem(
                amount = parsed.amount,
                type = parsed.type,
                merchant = parsed.merchant,
                bankHint = parsed.bankHint,
                sourcePackage = pkg,
                rawTitle = title,
                utr = parsed.utr
            )

            if (newItem == null) {
                // Duplicate blocked
                promise.resolve(false)
                return
            }

            val prefs = reactApplicationContext.getSharedPreferences("vaultpace_payment_config", Context.MODE_PRIVATE)
            val maskAmounts = prefs.getBoolean("maskLockScreenAmounts", false)

            PaymentNotificationListenerService.postActionableNotification(
                reactApplicationContext,
                newItem,
                maskAmounts
            )

            sendEvent("onPaymentDetected", newItem.toJson().toString())
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("ERR_SIMULATE", e.message)
        }
    }
}
